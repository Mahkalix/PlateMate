import { randomUUID } from "node:crypto";
import Stripe from "stripe";
import { afterEach, expect, it, vi } from "vitest";
import { pool } from "../../src/pool.js";
import * as gateway from "../../src/stripe.js";
import { client, signedIn } from "../auth-fixture.js";
import { profile } from "../profile-fixture.js";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

it("reuses a refunded seat without carrying consent or earnings over to the next booking", async () => {
  const api = client();
  async function account(email: string, allergies: string[]) {
    const { id, access } = await signedIn(api, email);
    const auth = "Bearer " + access;
    await api
      .put("/me/profile")
      .set("Authorization", auth)
      .send({ ...profile, allergies })
      .expect(200);
    return { id, auth };
  }
  const host = await account("host@journey.test", []);
  const guest = await account("guest@journey.test", ["arachide"]);
  await api
    .post("/me/host")
    .set("Authorization", host.auth)
    .send({})
    .expect(201);
  const meal = await api
    .post("/me/contexts")
    .set("Authorization", host.auth)
    .send({
      title: "Table de test",
      kind: "repas",
      ambience: "calme",
      safeFor: ["arachide"],
      supportedDiets: [],
      contributionCents: 200,
      slots: [{ startsAt: "2099-01-01T12:00:00Z", capacity: 1 }],
    })
    .expect(201);
  const detail = await api
    .get(`/profiles/${host.id}/contexts/${meal.body.id}`)
    .set("Authorization", guest.auth)
    .expect(200);
  const slotId = detail.body.slots[0].id;
  const balance = async () =>
    (await api.get("/me/wallet").set("Authorization", guest.auth).expect(200))
      .body.balanceCents;
  const stripe = new Stripe("sk_test_fixture");
  vi.spyOn(gateway, "testStripe").mockReturnValue(stripe);
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec_journey");
  const create = vi
    .spyOn(stripe.checkout.sessions, "create")
    .mockResolvedValue({
      id: "cs_test_journey",
      status: "open",
      livemode: false,
      url: "https://checkout.stripe.com/fixture",
    } as never);
  const requestId = randomUUID();
  await api
    .post("/me/wallet/checkout")
    .set("Authorization", guest.auth)
    .send({ amountCents: 200, requestId })
    .expect(201);
  expect(await balance()).toBe(0);
  await api
    .get(`/me/wallet/checkouts/${requestId}`)
    .set("Authorization", host.auth)
    .expect(404);
  const checkout = create.mock
    .calls[0][0] as Stripe.Checkout.SessionCreateParams;
  const payload = JSON.stringify({
    type: "payment_intent.succeeded",
    livemode: false,
    data: {
      object: {
        id: "pi_journey",
        currency: "eur",
        amount_received: 200,
        metadata: checkout.payment_intent_data?.metadata,
      },
    },
  });
  const signature = Stripe.webhooks.generateTestHeaderString({
    payload,
    secret: "whsec_journey",
  });
  for (let delivery = 0; delivery < 2; delivery++) {
    await api
      .post("/stripe/webhook")
      .set("content-type", "application/json")
      .set("stripe-signature", signature)
      .send(payload)
      .expect(200);
    expect(await balance()).toBe(200);
  }
  const changeStatus = (id: string, status: string, auth: string) =>
    api
      .patch(`/bookings/${id}/status`)
      .set("Authorization", auth)
      .send({ status });
  const share = (id: string, consent: boolean) =>
    api
      .put(`/bookings/${id}/allergy-consent`)
      .set("Authorization", guest.auth)
      .send({ consent })
      .expect(200);
  const hostView = (id: string) =>
    api.get(`/bookings/${id}/shared-allergies`).set("Authorization", host.auth);
  async function reserveAndPay() {
    const { body } = await api
      .post("/bookings")
      .set("Authorization", guest.auth)
      .send({ slotId, partySize: 1 })
      .expect(201);
    await changeStatus(body.id, "accepted", host.auth).expect(200);
    await api
      .post(`/bookings/${body.id}/payment-intent`)
      .set("Authorization", guest.auth)
      .expect(200, { paymentIntentStatus: "paid" });
    expect(await balance()).toBe(0);
    return body.id as string;
  }

  const first = await reserveAndPay();
  await share(first, true);
  await hostView(first).expect(200, { allergies: ["arachide"] });
  await changeStatus(first, "cancelled", guest.auth).expect(200);
  expect(await balance()).toBe(200);
  await hostView(first).expect(200, { allergies: null });

  const second = await reserveAndPay();
  expect(second).not.toBe(first);
  await hostView(second).expect(200, { allergies: null });
  await share(second, true);
  await hostView(second).expect(200, { allergies: ["arachide"] });
  await share(second, false);
  await hostView(second).expect(200, { allergies: null });

  await pool.query(
    "UPDATE context_slots SET starts_at=date_trunc('milliseconds',now())-interval '2 hours' WHERE id=$1",
    [slotId],
  );
  await changeStatus(second, "completed", host.auth).expect(200);
  await api
    .get("/me/host/settlements")
    .set("Authorization", host.auth)
    .expect(200, {
      items: [{ bookingId: second, state: "pending", cents: 170 }],
    });
  const payout = await pool.query(
    `SELECT st.next_attempt_at = s.starts_at + interval '48 hours' AS scheduled
     FROM settlements st JOIN bookings b ON b.id = st.booking_id
     JOIN context_slots s ON s.id = b.slot_id WHERE st.booking_id = $1`,
    [second],
  );
  expect(payout.rows).toEqual([{ scheduled: true }]);
}, 15000);
