import type pg from "pg";
import Stripe from "stripe";
import { AuthError } from "./auth.js";

export async function provisionConnectAccount(
  db: pg.Pool,
  stripe: Stripe,
  host: string,
) {
  const attempt = (
    await db.query<{ request_id: string | null }>(
      `INSERT INTO connect_account_attempts(host_id) VALUES($1)
       ON CONFLICT(host_id) DO UPDATE SET host_id=excluded.host_id RETURNING request_id`,
      [host],
    )
  ).rows[0].request_id;
  let created: Stripe.Account;
  try {
    created = await stripe.accounts.create(
      {
        type: "express",
        country: "FR",
        capabilities: { transfers: { requested: true } },
        settings: { payouts: { schedule: { interval: "manual" } } },
      },
      { idempotencyKey: attempt ? `host-${host}-${attempt}` : `host-${host}` },
    );
  } catch (error) {
    // Keep the key after uncertain failures: the account may already exist.
    if (
      error instanceof Stripe.errors.StripeInvalidRequestError &&
      error.statusCode === 400
    )
      await db.query(
        `UPDATE connect_account_attempts SET request_id=gen_random_uuid()
         WHERE host_id=$1 AND request_id IS NOT DISTINCT FROM $2::uuid`,
        [host, attempt],
      );
    if (error instanceof Stripe.errors.StripeError)
      console.warn("stripe_connect_account_failed", {
        type: error.type,
        code: error.code,
        requestId: error.requestId,
      });
    throw new AuthError(503, "stripe_onboarding_unavailable");
  }
  return (
    await db.query<{ account: string }>(
      `INSERT INTO connect_accounts VALUES($1,$2)
       ON CONFLICT(host_id) DO UPDATE SET host_id=excluded.host_id RETURNING account`,
      [host, created.id],
    )
  ).rows[0].account;
}
