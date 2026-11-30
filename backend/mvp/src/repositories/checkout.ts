import type pg from "pg";
import { testStripe } from "../stripe.js";
import { AuthError } from "../services/auth.js";

export async function walletCheckout(
  db: pg.Pool,
  actor: string,
  amountCents: number,
  requestId: string,
) {
  const stripe = testStripe(),
    origin = process.env.APP_ORIGIN;
  if (!origin) throw new AuthError(503, "checkout_unconfigured");
  const row = (
    await db.query(
      `INSERT INTO wallet_topups(user_id,request_id,cents,payment_flow) VALUES($1,$2,$3,'checkout')
     ON CONFLICT(user_id,request_id) DO UPDATE SET request_id=excluded.request_id RETURNING id,cents,checkout_id,payment_flow,created_at`,
      [actor, requestId, amountCents],
    )
  ).rows[0];
  if (row.cents !== amountCents || row.payment_flow !== "checkout")
    throw new AuthError(409, "amount_mismatch");
  if (!row.checkout_id && Date.now() - row.created_at.getTime() > 23 * 3600000)
    throw new AuthError(409, "topup_expired");
  const session = row.checkout_id
    ? await stripe.checkout.sessions.retrieve(row.checkout_id)
    : await stripe.checkout.sessions.create(
        {
          mode: "payment",
          payment_method_types: ["card"],
          locale: "fr",
          line_items: [
            {
              quantity: 1,
              price_data: {
                currency: "eur",
                unit_amount: amountCents,
                product_data: {
                  name: "Rechargement du portefeuille PlateMate (test)",
                },
              },
            },
          ],
          payment_intent_data: { metadata: { topupId: row.id } },
          client_reference_id: row.id,
          success_url: new URL(
            `/?wallet_topup=success&checkout_request=${requestId}#/portefeuille/invite`,
            origin,
          ).href,
          cancel_url: new URL(
            "/?wallet_topup=cancel#/portefeuille/invite",
            origin,
          ).href,
        },
        { idempotencyKey: "wallet-checkout-" + row.id },
      );
  if (session.livemode) throw new AuthError(503, "stripe_test_unavailable");
  await db.query("UPDATE wallet_topups SET checkout_id=$2 WHERE id=$1", [
    row.id,
    session.id,
  ]);
  if (session.status === "complete") return { status: "complete" as const };
  if (session.status === "expired") throw new AuthError(409, "topup_expired");
  if (!session.url) throw new AuthError(503, "checkout_unconfigured");
  return { status: "open" as const, url: session.url };
}
