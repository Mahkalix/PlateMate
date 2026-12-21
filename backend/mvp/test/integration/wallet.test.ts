import { it, expect } from "vitest";
import { client, signedIn } from "../auth-fixture.js";
it("US18 / Portefeuille : aucun mouvement avant un rechargement confirmé", async () => {
  const api = client(),
    { access } = await signedIn(api);
  await api
    .get("/me/wallet")
    .set("Authorization", "Bearer " + access)
    .expect(200, { currency: "eur", balanceCents: 0, entries: [] });
  const result = await api
    .post("/me/wallet/topups")
    .set("Authorization", "Bearer " + access)
    .send({ amountCents: -1 })
    .expect(422);
  expect(result.body.error).toBe("invalid_input");
});
it("US18 / Portefeuille : un webhook non signé ne crédite rien", async () => {
  const response = await client()
    .post("/stripe/webhook")
    .send({ type: "payment_intent.succeeded" })
    .expect(400);
  expect(response.body.error).toBe("invalid_signature");
});
import { vi, afterEach } from "vitest";
import Stripe from "stripe";
import { randomUUID } from "node:crypto";
import * as gateway from "../../src/stripe.js";
import { pool } from "../../src/pool.js";
import { settleNext } from "../../src/repositories/settlements.js";
import { profile } from "../profile-fixture.js";
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});
it.each([
  {
    failure: () =>
      new Stripe.errors.StripeInvalidRequestError({
        type: "invalid_request_error",
        message: "Account policy disabled",
        statusCode: 400,
      }),
    rotates: true,
    name: "validation rejection",
  },
  {
    failure: () =>
      new Stripe.errors.StripeConnectionError({
        type: "api_error",
        message: "Connection lost",
      }),
    rotates: false,
    name: "uncertain network failure",
  },
  {
    failure: () =>
      new Stripe.errors.StripeAPIError({
        type: "api_error",
        message: "Provider unavailable",
        statusCode: 500,
      }),
    rotates: false,
    name: "uncertain provider failure",
  },
])(
  "host onboarding recovers after $name without duplicating accounts",
  async ({ failure, rotates }) => {
    const api = client();
    const { id, access } = await signedIn(api, "host-recovery@pay.test");
    const auth = "Bearer " + access;
    await api
      .put("/me/profile")
      .set("Authorization", auth)
      .send(profile)
      .expect(200);
    await api.post("/me/host").set("Authorization", auth).send({}).expect(201);
    const stripe = new Stripe("sk_test_fixture");
    vi.spyOn(gateway, "testStripe").mockReturnValue(stripe);
    vi.stubEnv("APP_ORIGIN", "http://localhost:8080");
    const create = vi
      .spyOn(stripe.accounts, "create")
      .mockRejectedValueOnce(failure())
      .mockResolvedValue({ id: "acct_recovered" } as never);
    vi.spyOn(stripe.accountLinks, "create").mockResolvedValue({
      url: "https://connect.stripe.test/start",
    } as never);
    const open = () =>
      api.post("/me/host/onboarding").set("Authorization", auth);
    await open().expect(503, { error: "stripe_onboarding_unavailable" });
    expect(
      (
        await pool.query("SELECT * FROM connect_accounts WHERE host_id=$1", [
          id,
        ])
      ).rowCount,
    ).toBe(0);
    await open().expect(200);
    const calls = create.mock.calls as unknown as [
      Stripe.AccountCreateParams,
      Stripe.RequestOptions,
    ][];
    const firstKey = calls[0][1]?.idempotencyKey;
    const retryKey = calls[1][1]?.idempotencyKey;
    expect(firstKey).toBe(`host-${id}`);
    if (rotates)
      expect(retryKey).toMatch(new RegExp(`^host-${id}-[a-f0-9-]{36}$`));
    expect(firstKey === retryKey).toBe(!rotates);
    await open().expect(200);
    expect(create).toHaveBeenCalledTimes(2);
    expect(
      (
        await pool.query(
          "SELECT account FROM connect_accounts WHERE host_id=$1",
          [id],
        )
      ).rows,
    ).toEqual([{ account: "acct_recovered" }]);
  },
);
it("retries an unavailable onboarding link without creating another account", async () => {
  const api = client();
  const { access } = await signedIn(api, "host-link@pay.test");
  const auth = "Bearer " + access;
  await api
    .put("/me/profile")
    .set("Authorization", auth)
    .send(profile)
    .expect(200);
  await api.post("/me/host").set("Authorization", auth).send({}).expect(201);
  const stripe = new Stripe("sk_test_fixture");
  vi.spyOn(gateway, "testStripe").mockReturnValue(stripe);
  vi.stubEnv("APP_ORIGIN", "https://app.example.org");
  const create = vi
    .spyOn(stripe.accounts, "create")
    .mockResolvedValue({ id: "acct_link" } as never);
  const links = vi
    .spyOn(stripe.accountLinks, "create")
    .mockRejectedValueOnce(
      new Stripe.errors.StripeConnectionError({
        type: "api_error",
        message: "Connection lost",
      }),
    )
    .mockResolvedValue({ url: "https://connect.stripe.test/start" } as never);
  const open = () =>
    api
      .post("/me/host/onboarding")
      .set("Authorization", auth)
      .send({ returnTo: "application" });
  await open().expect(503, { error: "stripe_onboarding_unavailable" });
  await open().expect(200, { url: "https://connect.stripe.test/start" });
  expect(create).toHaveBeenCalledTimes(1);
  expect(links).toHaveBeenLastCalledWith({
    account: "acct_link",
    type: "account_onboarding",
    return_url: "https://app.example.org/#/candidature",
    refresh_url: "https://app.example.org/#/candidature",
  });
});
it("US17 US18 / Portefeuille et Réservations : recharge signée, débit unique, remboursement et virement après le repas", async () => {
  const api = client(),
    stripe = new Stripe("sk_test_fixture");
  vi.spyOn(gateway, "testStripe").mockReturnValue(stripe);
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec_fixture");
  vi.stubEnv("STRIPE_CONNECT_WEBHOOK_SECRET", "whsec_connected");
  vi.stubEnv("APP_ORIGIN", "http://localhost:8080");
  async function account(email: string) {
    const { id, access } = await signedIn(api, email);
    const auth = "Bearer " + access;
    await api
      .put("/me/profile")
      .set("Authorization", auth)
      .send(profile)
      .expect(200);
    return { id, auth };
  }
  const host = await account("host@pay.test"),
    guest = await account("guest@pay.test");
  await api
    .post("/me/host")
    .set("Authorization", host.auth)
    .send({})
    .expect(201);
  vi.spyOn(stripe.accounts, "create").mockResolvedValue({
    id: "acct_test",
  } as never);
  vi.spyOn(stripe.accountLinks, "create").mockResolvedValue({
    url: "https://connect.stripe.test/start",
  } as never);
  await api
    .post("/me/host/onboarding")
    .set("Authorization", guest.auth)
    .expect(403);
  await api
    .post("/me/host/onboarding")
    .set("Authorization", host.auth)
    .expect(200, { url: "https://connect.stripe.test/start" });
  const context = (
    await api
      .post("/me/contexts")
      .set("Authorization", host.auth)
      .send({
        title: "Table",
        kind: "repas",
        ambience: "calme",
        safeFor: ["arachide"],
        supportedDiets: [],
        contributionCents: 1200,
        slots: [
          { capacity: 2, startsAt: "2099-01-01T12:00:00Z" },
          { capacity: 2, startsAt: "2099-01-02T12:00:00Z" },
        ],
      })
      .expect(201)
  ).body.id;
  const slots = (
    await pool.query(
      "SELECT id FROM context_slots WHERE context_id=$1 ORDER BY starts_at",
      [context],
    )
  ).rows;
  const bookings: string[] = [];
  for (const slot of slots) {
    const id = (
      await api
        .post("/bookings")
        .set("Authorization", guest.auth)
        .send({ slotId: slot.id, partySize: 1 })
        .expect(201)
    ).body.id;
    await api
      .patch("/bookings/" + id + "/status")
      .set("Authorization", host.auth)
      .send({ status: "accepted" })
      .expect(200);
    bookings.push(id);
  }
  const pay = (id: string) =>
    api
      .post("/bookings/" + id + "/payment-intent")
      .set("Authorization", guest.auth);
  await pay(bookings[0]).expect(409, { error: "insufficient_balance" });
  const requestId = randomUUID();
  vi.spyOn(stripe.paymentIntents, "create").mockResolvedValue({
    id: "pi_test",
    client_secret: "client_test",
  } as never);
  await api
    .post("/me/wallet/topups")
    .set("Authorization", guest.auth)
    .send({ amountCents: 2000, requestId })
    .expect(201, { clientSecret: "client_test" });
  const topup = (
    await pool.query("SELECT id FROM wallet_topups WHERE request_id=$1", [
      requestId,
    ])
  ).rows[0].id;
  async function hook(type: string, object: object, connected = false) {
    const payload = JSON.stringify({
      type,
      livemode: false,
      ...(connected ? { account: "acct_test" } : {}),
      data: { object },
    });
    const sig = stripe.webhooks.generateTestHeaderString({
      payload,
      secret: connected ? "whsec_connected" : "whsec_fixture",
    });
    await api
      .post(connected ? "/stripe/connect/webhook" : "/stripe/webhook")
      .set("content-type", "application/json")
      .set("stripe-signature", sig)
      .send(payload)
      .expect(200);
  }
  for (let i = 0; i < 2; i++)
    await hook("payment_intent.succeeded", {
      id: "pi_test",
      currency: "eur",
      amount_received: 2000,
      metadata: { topupId: topup },
    });
  const balance = async () =>
    (await api.get("/me/wallet").set("Authorization", guest.auth).expect(200))
      .body.balanceCents;
  expect(await balance()).toBe(2000);
  const attempts = await Promise.all(bookings.map(pay));
  expect(attempts.map((r) => r.status).sort()).toEqual([200, 409]);
  const winner = attempts.findIndex((r) => r.status === 200),
    other = 1 - winner;
  await pay(bookings[winner]).expect(200);
  expect(await balance()).toBe(800);
  const earnings = await api
    .get("/me/host/settlements")
    .set("Authorization", host.auth)
    .expect(200);
  expect(earnings.body.items).toEqual([
    { bookingId: bookings[winner], cents: 1020, state: "awaiting_meal" },
  ]);
  await api
    .delete("/me/account")
    .set("Authorization", host.auth)
    .send({ confirm: true })
    .expect(409, { error: "financial_operation_pending" });
  await api
    .patch("/bookings/" + bookings[winner] + "/status")
    .set("Authorization", guest.auth)
    .send({ status: "cancelled" })
    .expect(200);
  expect(await balance()).toBe(2000);
  await pay(bookings[other]).expect(200);
  await pool.query(
    "UPDATE context_slots SET starts_at=now()-interval '2 hours' WHERE id=$1",
    [slots[other].id],
  );
  await api
    .patch("/bookings/" + bookings[other] + "/status")
    .set("Authorization", host.auth)
    .send({ status: "completed" })
    .expect(200);
  const pendingSettlement = (
    await pool.query(
      "SELECT cents,next_attempt_at FROM settlements WHERE booking_id=$1",
      [bookings[other]],
    )
  ).rows[0];
  expect(pendingSettlement.cents).toBe(1020);
  expect(pendingSettlement.next_attempt_at.getTime()).toBeGreaterThan(
    Date.now() + 45 * 3600000,
  );
  vi.spyOn(stripe.accounts, "retrieve").mockResolvedValue({
    payouts_enabled: true,
    capabilities: { transfers: "active" },
    external_accounts: {
      data: [
        {
          object: "bank_account",
          currency: "eur",
          country: "FR",
          last4: "4821",
          account_holder_name: "Camille",
        },
      ],
    },
  } as never);
  const transfer = vi
    .spyOn(stripe.transfers, "create")
    .mockResolvedValue({ id: "tr_test" } as never);
  vi.spyOn(stripe.balance, "retrieve").mockResolvedValue({
    available: [{ currency: "eur", amount: 1200 }],
  } as never);
  const payout = vi
    .spyOn(stripe.payouts, "create")
    .mockResolvedValue({ id: "po_test" } as never);
  transfer.mockRejectedValueOnce(new Error("response lost"));
  for (let i = 0; i < 3; i++) {
    await pool.query("UPDATE settlements SET next_attempt_at=now()");
    if (i === 1)
      await expect(settleNext(pool)).rejects.toThrow("response lost");
    else await settleNext(pool);
  }
  expect(transfer).toHaveBeenCalledTimes(2);
  expect(transfer.mock.calls[0]).toEqual(transfer.mock.calls[1]);
  await pool.query("UPDATE settlements SET next_attempt_at=now()");
  await settleNext(pool);
  expect(payout).not.toHaveBeenCalled();
  await api
    .get("/me/host/payout-account")
    .set("Authorization", guest.auth)
    .expect(403);
  await api
    .get("/me/host/payout-account")
    .set("Authorization", host.auth)
    .expect(200, {
      configured: true,
      payoutsEnabled: true,
      availableCents: 1020,
      bank: { country: "FR", last4: "4821", holder: "Camille" },
    });
  const request = () =>
    api.post("/me/host/payouts").set("Authorization", host.auth);
  await api
    .post("/me/host/settlements/refresh")
    .set("Authorization", guest.auth)
    .expect(403);
  await api
    .post("/me/host/settlements/refresh")
    .set("Authorization", host.auth)
    .expect(202, { queued: true });
  const requests = await Promise.all([request(), request()]);
  expect(requests.map((r) => r.status)).toEqual([202, 202]);
  expect(requests.map((r) => r.body.queuedCents).sort((a, b) => a - b)).toEqual(
    [0, 1020],
  );
  for (let i = 0; i < 2; i++) {
    await pool.query("UPDATE settlements SET next_attempt_at=now()");
    await settleNext(pool);
  }
  expect(payout).toHaveBeenCalledTimes(1);
  await hook("payout.paid", { id: "po_test" }, true);
  const settlements = (auth: string) =>
    api.get("/me/host/settlements").set("Authorization", auth);
  await settlements(host.auth).expect(200, {
    items: [{ bookingId: bookings[other], cents: 1020, state: "paid" }],
  });
  await settlements(guest.auth).expect(200, { items: [] });
  await hook("payout.failed", { id: "po_test" }, true);
  expect((await settlements(host.auth)).body.items[0].state).toBe("failed");
  expect(await balance()).toBe(800);
}, 30000);
it("US18 / Portefeuille : les clés live sont refusées et les clés de test acceptées", () => {
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_live_fixture");
  expect(() => gateway.testStripe()).toThrow("stripe_test_unavailable");
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_fixture");
  expect(gateway.testStripe()).toBeInstanceOf(Stripe);
});
it("keeps unavailable funds unqueued and refuses payouts from incomplete accounts", async () => {
  const api = client();
  const host = await signedIn(api, "manual-payout@example.org");
  const auth = "Bearer " + host.access;
  await api
    .put("/me/profile")
    .set("Authorization", auth)
    .send(profile)
    .expect(200);
  await api.post("/me/host").set("Authorization", auth).send({}).expect(201);
  await api
    .get("/me/host/payout-account")
    .set("Authorization", auth)
    .expect(200, {
      configured: false,
      payoutsEnabled: false,
      availableCents: 0,
      bank: null,
    });
  await api
    .post("/me/host/payouts")
    .set("Authorization", auth)
    .expect(409, { error: "payout_account_required" });
  await pool.query(
    "INSERT INTO connect_accounts VALUES($1,'acct_unavailable')",
    [host.id],
  );
  const stripe = new Stripe("sk_test_fixture");
  vi.spyOn(gateway, "testStripe").mockReturnValue(stripe);
  const account = vi
    .spyOn(stripe.accounts, "retrieve")
    .mockResolvedValue({ payouts_enabled: true } as never);
  vi.spyOn(stripe.balance, "retrieve").mockResolvedValue({
    available: [{ currency: "eur", amount: 1000 }],
  } as never);
  await pool.query(
    "INSERT INTO settlements(booking_id,host_id,cents,state) VALUES($1,$2,1200,'transferred')",
    [randomUUID(), host.id],
  );
  expect(
    (
      await api
        .get("/me/host/payout-account")
        .set("Authorization", auth)
        .expect(200)
    ).body.availableCents,
  ).toBe(0);
  await api
    .post("/me/host/payouts")
    .set("Authorization", auth)
    .expect(202, { queuedCents: 0 });
  account.mockResolvedValue({ payouts_enabled: false } as never);
  await api
    .post("/me/host/payouts")
    .set("Authorization", auth)
    .expect(409, { error: "payout_account_incomplete" });
  expect(
    (
      await pool.query(
        "SELECT payout_requested FROM settlements WHERE host_id=$1",
        [host.id],
      )
    ).rows[0].payout_requested,
  ).toBe(false);
});
it("US18 / Portefeuille : signature falsifiée, évènement live et confusion de comptes refusés", async () => {
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec_fixture");
  const api = client(),
    route = "/stripe/webhook";
  await api
    .post(route)
    .set("Stripe-Signature", "forged")
    .send({})
    .expect(400, { error: "invalid_signature" });
  for (const envelope of [
    { livemode: true },
    { livemode: false, account: "acct_wrong" },
  ]) {
    const payload = JSON.stringify({
      type: "payment_intent.succeeded",
      ...envelope,
    });
    const sig = Stripe.webhooks.generateTestHeaderString({
      payload,
      secret: "whsec_fixture",
    });
    await api
      .post(route)
      .set("content-type", "application/json")
      .set("Stripe-Signature", sig)
      .send(payload)
      .expect(400, { error: "wrong_event_scope" });
  }
});
