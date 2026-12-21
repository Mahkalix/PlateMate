import type pg from "pg";
import { randomUUID } from "node:crypto";
import { testStripe } from "../stripe.js";
import { AuthError } from "../services/auth.js";
import { scheduleSettlement } from "../services/settlement-queue.js";

type Candidate = {
  booking_id: string;
  cents: number;
  payout_requested: boolean;
};
// A confirmed bank payout failure leaves the original transfer intact.
// Only an explicit new request may reserve these funds again.
const candidateQuery = `
  SELECT booking_id, cents, (state='transferred' AND payout_requested) AS payout_requested
  FROM settlements
  WHERE host_id=$1 AND (
    state='transferred'
    OR (state='failed' AND transfer_id IS NOT NULL AND payout_id IS NOT NULL)
  )
  ORDER BY booking_id`;

function eligible(rows: Candidate[], funds: number) {
  let available =
    funds -
    rows
      .filter((row) => row.payout_requested)
      .reduce((sum, row) => sum + row.cents, 0);
  const selected: string[] = [];
  let cents = 0;
  for (const row of rows) {
    if (!row.payout_requested && row.cents <= available) {
      selected.push(row.booking_id);
      available -= row.cents;
      cents += row.cents;
    }
  }
  return { selected, cents };
}

export class Payouts {
  constructor(private db: pg.Pool) {}

  private async account(host: string) {
    const row = (
      await this.db.query(
        "SELECT a.account FROM host_profiles h LEFT JOIN connect_accounts a ON a.host_id=h.user_id WHERE h.user_id=$1",
        [host],
      )
    ).rows[0];
    if (!row) throw new AuthError(403, "host_required");
    return row.account as string | null;
  }

  async status(host: string) {
    const id = await this.account(host);
    if (!id)
      return {
        configured: false,
        payoutsEnabled: false,
        availableCents: 0,
        bank: null,
      };
    const stripe = testStripe();
    const account = await stripe.accounts.retrieve(id);
    const balance = await stripe.balance.retrieve({ stripeAccount: id });
    const rows = (await this.db.query<Candidate>(candidateQuery, [host])).rows;
    const funds =
      balance.available.find((item) => item.currency === "eur")?.amount ?? 0;
    const bank = account.external_accounts?.data.find(
      (item) => item.object === "bank_account" && item.currency === "eur",
    );
    return {
      configured: true,
      payoutsEnabled: account.payouts_enabled,
      availableCents: account.payouts_enabled ? eligible(rows, funds).cents : 0,
      bank:
        bank?.object === "bank_account"
          ? {
              country: bank.country,
              last4: bank.last4,
              holder: bank.account_holder_name,
            }
          : null,
    };
  }

  async request(host: string) {
    const id = await this.account(host);
    if (!id) throw new AuthError(409, "payout_account_required");
    const client = await this.db.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        "SELECT pg_advisory_xact_lock(hashtextextended($1,0))",
        ["host-payout-" + host],
      );
      // Serializes user requests with the worker's settlement transitions.
      const rows = (
        await client.query<Candidate>(candidateQuery + " FOR UPDATE", [host])
      ).rows;
      const stripe = testStripe();
      const account = await stripe.accounts.retrieve(id);
      if (!account.payouts_enabled)
        throw new AuthError(409, "payout_account_incomplete");
      const balance = await stripe.balance.retrieve({ stripeAccount: id });
      const { selected, cents } = eligible(
        rows,
        balance.available.find((item) => item.currency === "eur")?.amount ?? 0,
      );
      if (selected.length && cents < 100)
        throw new AuthError(409, "payout_minimum");
      if (selected.length)
        await client.query(
          `UPDATE settlements SET state='transferred',payout_requested=true,
            payout_group_id=$2,payout_id=NULL,attempted_at=NULL,next_attempt_at=now()
           WHERE booking_id=ANY($1::uuid[])`,
          [selected, randomUUID()],
        );
      for (const reference of selected)
        await scheduleSettlement(reference, new Date());
      await client.query("COMMIT");
      return { queuedCents: cents };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
}
