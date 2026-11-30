import { it, expect, vi, afterEach } from "vitest";
import Stripe from "stripe";
import { randomUUID } from "node:crypto";
import { client, signedIn } from "../auth-fixture.js";
import { pool } from "../../src/pool.js";
import * as gateway from "../../src/stripe.js";
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

it("creates retry-safe test checkout and credits only one signed payment webhook", async () => {
  const api = client(),
    owner = await signedIn(api, "checkout@example.org"),
    auth = "Bearer " + owner.access;
  const stripe = new Stripe("sk_test_fixture");
  vi.spyOn(gateway, "testStripe").mockReturnValue(stripe);
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec_checkout");
  const session = {
    id: "cs_test_checkout",
    status: "open",
    livemode: false,
    url: "https://checkout.stripe.com/fixture",
  };
  const create = vi
    .spyOn(stripe.checkout.sessions, "create")
    .mockResolvedValue(session as never);
  const retrieve = vi
    .spyOn(stripe.checkout.sessions, "retrieve")
    .mockResolvedValue(session as never);
  const requestId = randomUUID();
  const checkout = () =>
    api
      .post("/me/wallet/checkout")
      .set("Authorization", auth)
      .send({ amountCents: 2550, requestId });
  const results = await Promise.all([checkout(), checkout()]);
  expect(results.map((result) => result.status)).toEqual([201, 201]);
  const topup = (
    await pool.query(
      "SELECT id,checkout_id,payment_flow FROM wallet_topups WHERE user_id=$1",
      [owner.id],
    )
  ).rows;
  expect(topup).toHaveLength(1);
  expect(topup[0]).toMatchObject({
    checkout_id: session.id,
    payment_flow: "checkout",
  });
  expect(
    new Set(
      (
        create.mock.calls as unknown as [
          Stripe.Checkout.SessionCreateParams,
          Stripe.RequestOptions,
        ][]
      ).map((call) => call[1]?.idempotencyKey),
    ).size,
  ).toBe(1);
  expect(create.mock.calls[0][0]).toMatchObject({
    mode: "payment",
    payment_intent_data: { metadata: { topupId: topup[0].id } },
    success_url: `http://localhost:8080/?wallet_topup=success&checkout_request=${requestId}#/portefeuille/invite`,
  });
  const status = () =>
    api.get(`/me/wallet/checkouts/${requestId}`).set("Authorization", auth);
  await status().expect(200, { amountCents: 2550, credited: false });
  const balance = async () =>
    (await api.get("/me/wallet").set("Authorization", auth).expect(200)).body
      .balanceCents;
  expect(await balance()).toBe(0);
  const payload = JSON.stringify({
    type: "payment_intent.succeeded",
    livemode: false,
    data: {
      object: {
        id: "pi_checkout",
        currency: "eur",
        amount_received: 2550,
        metadata: { topupId: topup[0].id },
      },
    },
  });
  const signature = Stripe.webhooks.generateTestHeaderString({
    payload,
    secret: "whsec_checkout",
  });
  await api
    .post("/stripe/webhook")
    .set("content-type", "application/json")
    .send(payload)
    .expect(400);
  expect(await balance()).toBe(0);
  for (let i = 0; i < 2; i++)
    await api
      .post("/stripe/webhook")
      .set("content-type", "application/json")
      .set("stripe-signature", signature)
      .send(payload)
      .expect(200);
  expect(await balance()).toBe(2550);
  await status().expect(200, { amountCents: 2550, credited: true });
  const other =
    "Bearer " + (await signedIn(api, "checkout-other@example.org")).access;
  await api
    .get(`/me/wallet/checkouts/${requestId}`)
    .set("Authorization", other)
    .expect(404);
  await api
    .post("/me/wallet/topups")
    .set("Authorization", auth)
    .send({ amountCents: 2550, requestId })
    .expect(409);
  retrieve.mockResolvedValue({
    ...session,
    status: "complete",
    url: null,
  } as never);
  await checkout().expect(201, { status: "complete" });
  expect(await balance()).toBe(2550);
});

it("rejects expired, live, mismatched and unavailable checkout attempts", async () => {
  const api = client(),
    owner = await signedIn(api, "checkout-expiry@example.org"),
    auth = "Bearer " + owner.access;
  const stripe = new Stripe("sk_test_fixture");
  vi.spyOn(gateway, "testStripe").mockReturnValue(stripe);
  const create = vi
    .spyOn(stripe.checkout.sessions, "create")
    .mockResolvedValue({
      id: "cs_expired",
      status: "expired",
      livemode: false,
      url: null,
    } as never);
  const requestId = randomUUID();
  const post = (id: string, amountCents = 500) =>
    api
      .post("/me/wallet/checkout")
      .set("Authorization", auth)
      .send({ requestId: id, amountCents });
  await post(requestId, 49).expect(422);
  expect(create).not.toHaveBeenCalled();
  await post(requestId).expect(409, { error: "topup_expired" });
  await post(requestId, 501).expect(409, { error: "amount_mismatch" });
  const old = randomUUID();
  await pool.query(
    "INSERT INTO wallet_topups(user_id,request_id,cents,payment_flow,created_at) VALUES($1,$2,500,'checkout',now()-interval '24 hours')",
    [owner.id, old],
  );
  await post(old).expect(409, { error: "topup_expired" });
  create.mockResolvedValue({
    id: "cs_live",
    livemode: true,
    status: "open",
    url: "https://checkout.stripe.com/fixture",
  } as never);
  await post(randomUUID()).expect(503, { error: "stripe_test_unavailable" });
  create.mockResolvedValue({
    id: "cs_missing",
    livemode: false,
    status: "open",
    url: null,
  } as never);
  await post(randomUUID()).expect(503, { error: "checkout_unconfigured" });
  vi.stubEnv("APP_ORIGIN", "");
  await post(randomUUID()).expect(503, { error: "checkout_unconfigured" });
});
