import type pg from "pg";
import { randomUUID } from "node:crypto";
import Stripe from "stripe";
import { testStripe } from "../stripe.js";

type Settlement = {
  booking_id: string;
  host_id: string;
  payout_group_id: string | null;
  transfer_attempt_id: string | null;
  account: string;
  cents: number;
  state: "pending" | "transferred" | "processing";
  payout_id: string;
  attempted_at: Date | null;
};

async function advancePayoutGroup(
  client: pg.PoolClient,
  stripe: Stripe,
  settlement: Settlement,
) {
  const rows = (
    await client.query<Settlement>(
      "SELECT * FROM settlements WHERE payout_group_id=$1 AND host_id=$2 AND state='transferred' AND payout_requested ORDER BY booking_id FOR UPDATE",
      [settlement.payout_group_id, settlement.host_id],
    )
  ).rows;
  if (!rows.length) return;
  const amount = rows.reduce((sum, row) => sum + row.cents, 0);
  if (rows.every((row) => !row.attempted_at)) {
    if (await canStartMovement(stripe, { ...settlement, cents: amount }))
      await client.query(
        "UPDATE settlements SET attempted_at=now(),next_attempt_at=now()+interval '30 seconds' WHERE payout_group_id=$1 AND host_id=$2",
        [settlement.payout_group_id, settlement.host_id],
      );
    return;
  }
  const payout = await stripe.payouts.create(
    {
      amount,
      currency: "eur",
      metadata: { payoutGroupId: settlement.payout_group_id! },
    },
    {
      stripeAccount: settlement.account,
      idempotencyKey: "payout-group-" + settlement.payout_group_id,
    },
  );
  await client.query(
    "UPDATE settlements SET state='processing',payout_id=$3,next_attempt_at=now()+interval '15 minutes' WHERE payout_group_id=$1 AND host_id=$2",
    [settlement.payout_group_id, settlement.host_id, payout.id],
  );
}

async function canStartMovement(stripe: Stripe, settlement: Settlement) {
  const account = await stripe.accounts.retrieve(settlement.account);
  if (settlement.state === "pending")
    return account.capabilities?.transfers === "active";
  if (!account.payouts_enabled) return false;
  const balance = await stripe.balance.retrieve({
    stripeAccount: settlement.account,
  });
  return balance.available.some(
    (funds) => funds.currency === "eur" && funds.amount >= settlement.cents,
  );
}

async function advanceSettlement(
  client: pg.PoolClient,
  settlement: Settlement,
) {
  const stripe = testStripe();
  if (settlement.state === "processing") {
    const payout = await stripe.payouts.retrieve(settlement.payout_id, {
      stripeAccount: settlement.account,
    });
    if (["paid", "failed", "canceled"].includes(payout.status))
      await client.query(
        "UPDATE settlements SET state=$2 WHERE booking_id=$1",
        [settlement.booking_id, payout.status === "paid" ? "paid" : "failed"],
      );
    return;
  }
  if (settlement.state === "transferred" && settlement.payout_group_id) {
    await advancePayoutGroup(client, stripe, settlement);
    return;
  }
  // On enregistre la première tentative avant de contacter Stripe. Si sa réponse
  // se perd, la tentative suivante réutilise la même clé pour éviter un double paiement.
  if (!settlement.attempted_at) {
    if (await canStartMovement(stripe, settlement))
      await client.query(
        "UPDATE settlements SET attempted_at=now() WHERE booking_id=$1",
        [settlement.booking_id],
      );
    return;
  }
  if (settlement.state === "pending") {
    const transfer = await stripe.transfers.create(
      {
        amount: settlement.cents,
        currency: "eur",
        destination: settlement.account,
        transfer_group: settlement.booking_id,
      },
      {
        idempotencyKey:
          "transfer-" +
          settlement.booking_id +
          (settlement.transfer_attempt_id
            ? "-" + settlement.transfer_attempt_id
            : ""),
      },
    );
    await client.query(
      "UPDATE settlements SET state='transferred',transfer_id=$2,attempted_at=NULL WHERE booking_id=$1",
      [settlement.booking_id, transfer.id],
    );
    return;
  }
  const payout = await stripe.payouts.create(
    {
      amount: settlement.cents,
      currency: "eur",
      metadata: { bookingId: settlement.booking_id },
    },
    {
      stripeAccount: settlement.account,
      idempotencyKey: "payout-" + settlement.booking_id,
    },
  );
  await client.query(
    "UPDATE settlements SET state='processing',payout_id=$2 WHERE booking_id=$1",
    [settlement.booking_id, payout.id],
  );
}

export async function settleNext(db: pg.Pool, reference?: string) {
  const client = await db.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query<Settlement>(
      `
      SELECT s.*, a.account
      FROM settlements s
      JOIN connect_accounts a ON a.host_id = s.host_id
      WHERE next_attempt_at <= now()
        AND state IN ('pending', 'transferred', 'processing')
        AND ($1::uuid IS NULL OR s.booking_id=$1)
        AND (state <> 'transferred' OR payout_requested)
        AND (state = 'processing' OR attempted_at IS NULL
             OR attempted_at > now() - interval '23 hours')
      ORDER BY next_attempt_at, booking_id
      LIMIT 1 FOR UPDATE OF s SKIP LOCKED
    `,
      [reference ?? null],
    );
    const settlement = result.rows[0];
    if (settlement) {
      if (
        settlement.state === "transferred" &&
        !(
          await client.query(
            "SELECT pg_try_advisory_xact_lock(hashtextextended($1,0)) AS locked",
            ["host-payout-" + settlement.host_id],
          )
        ).rows[0].locked
      ) {
        await client.query("COMMIT");
        return;
      }
      await client.query(
        "UPDATE settlements SET next_attempt_at=now()+CASE WHEN state='processing' THEN interval '15 minutes' ELSE interval '30 seconds' END WHERE booking_id=$1",
        [settlement.booking_id],
      );
      // En cas d’échec, conserver le délai avant la prochaine tentative.
      await client.query("SAVEPOINT movement");
      try {
        await advanceSettlement(client, settlement);
      } catch (err) {
        await client.query("ROLLBACK TO SAVEPOINT movement");
        if (
          settlement.state === "pending" &&
          err instanceof Stripe.errors.StripeInvalidRequestError &&
          err.statusCode === 400 &&
          err.code === "balance_insufficient"
        ) {
          await client.query(
            "UPDATE settlements SET attempted_at=NULL,transfer_attempt_id=$2 WHERE booking_id=$1",
            [settlement.booking_id, randomUUID()],
          );
          await client.query("COMMIT");
          return;
        }
        if (
          settlement.state === "transferred" &&
          err instanceof Stripe.errors.StripeInvalidRequestError &&
          err.statusCode === 400 &&
          ["amount_too_small", "balance_insufficient"].includes(err.code ?? "")
        ) {
          await client.query(
            "UPDATE settlements SET payout_requested=false,payout_group_id=NULL,attempted_at=NULL WHERE host_id=$1 AND state='transferred' AND (booking_id=$2 OR ($3::uuid IS NOT NULL AND payout_group_id=$3))",
            [
              settlement.host_id,
              settlement.booking_id,
              settlement.payout_group_id,
            ],
          );
          await client.query("COMMIT");
          return;
        }
        await client.query("COMMIT");
        throw err;
      }
    }
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
}
