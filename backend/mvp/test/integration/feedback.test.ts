import { it, expect, vi, afterEach } from "vitest";
import { client, signedIn } from "../auth-fixture.js";
import { profile } from "../profile-fixture.js";
import { pool } from "../../src/pool.js";
import { settlementQueue } from "../../src/services/settlement-queue.js";
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

async function meal(contributionCents = 0) {
  const api = client();
  const host = await signedIn(api, "host-feedback@example.org");
  const guest = await signedIn(api, "guest-feedback@example.org");
  const hostAuth = "Bearer " + host.access,
    guestAuth = "Bearer " + guest.access;
  for (const auth of [hostAuth, guestAuth])
    await api
      .put("/me/profile")
      .set("Authorization", auth)
      .send(profile)
      .expect(200);
  await api
    .post("/me/host")
    .set("Authorization", hostAuth)
    .send({})
    .expect(201);
  const context = (
    await api
      .post("/me/contexts")
      .set("Authorization", hostAuth)
      .send({
        title: "Repas test",
        contributionCents,
        kind: "française",
        ambience: "calme",
        safeFor: ["arachide"],
        supportedDiets: [],
        slots: [{ startsAt: "2099-01-01T18:00:00Z", capacity: 4 }],
      })
      .expect(201)
  ).body.id;
  const slot = (
    await pool.query("SELECT id FROM context_slots WHERE context_id=$1", [
      context,
    ])
  ).rows[0].id;
  const booking = (
    await api
      .post("/bookings")
      .set("Authorization", guestAuth)
      .send({ slotId: slot, partySize: 1 })
      .expect(201)
  ).body.id;
  await api
    .patch(`/bookings/${booking}/status`)
    .set("Authorization", hostAuth)
    .send({ status: "accepted" })
    .expect(200);
  return { api, host, guest, hostAuth, guestAuth, slot, booking };
}
const feedback = {
  attendance: "confirmed",
  rating: 4,
  criteria: { cuisine: 5, welcome: 4 },
  comment: "Une très belle soirée.",
  privateMessage: "Merci pour votre accueil.",
  tags: ["Hôte chaleureux"],
  tipCents: 200,
};

it("keeps reviews and completion unavailable until the guest pays for a past meal", async () => {
  const { api, guest, guestAuth, hostAuth, slot, booking } = await meal(500);
  const afterMeal = async () =>
    (
      await api
        .get(`/me/bookings/${booking}/aftermeal`)
        .set("Authorization", guestAuth)
        .expect(200)
    ).body;
  const complete = () =>
    api
      .patch(`/bookings/${booking}/status`)
      .set("Authorization", hostAuth)
      .send({ status: "completed" });
  const review = () =>
    api
      .post(`/bookings/${booking}/feedback`)
      .set("Authorization", guestAuth)
      .send({ ...feedback, tipCents: 0 });
  expect(await afterMeal()).toMatchObject({
    canReview: false,
    paymentRequired: false,
  });
  await pool.query(
    "UPDATE context_slots SET starts_at=now()-interval '1 hour' WHERE id=$1",
    [slot],
  );
  expect(await afterMeal()).toMatchObject({
    canReview: false,
    paymentRequired: true,
  });
  await complete().expect(409, { error: "payment_required" });
  await review().expect(409, { error: "payment_required" });
  await pool.query(
    "INSERT INTO wallet_entries(user_id,kind,cents,reference) VALUES($1,'credit',500,'feedback-credit')",
    [guest.id],
  );
  await api
    .post(`/bookings/${booking}/payment-intent`)
    .set("Authorization", guestAuth)
    .expect(200);
  expect(await afterMeal()).toMatchObject({
    canReview: true,
    paymentRequired: false,
  });
  await complete().expect(200);
  await review().expect(201);
  expect(await afterMeal()).toMatchObject({ canReview: false, rating: 4 });
});

it("keeps completion and feedback uncommitted if durable settlement scheduling fails", async () => {
  const { api, guestAuth, slot, booking } = await meal();
  await pool.query(
    "UPDATE context_slots SET starts_at=now()-interval '1 hour' WHERE id=$1",
    [slot],
  );
  await pool.query(
    "UPDATE bookings SET amount_cents=1000,payment_intent_status='paid' WHERE id=$1",
    [booking],
  );
  vi.stubEnv("VERCEL", "1");
  vi.spyOn(settlementQueue, "send").mockRejectedValue(
    new Error("queue unavailable"),
  );
  await api
    .post(`/bookings/${booking}/feedback`)
    .set("Authorization", guestAuth)
    .send({ ...feedback, tipCents: 0 })
    .expect(500);
  expect(
    (await pool.query("SELECT status FROM bookings WHERE id=$1", [booking]))
      .rows[0].status,
  ).toBe("accepted");
  expect(
    Number(
      (await pool.query("SELECT count(*) FROM settlements")).rows[0].count,
    ),
  ).toBe(0);
  expect(
    Number((await pool.query("SELECT count(*) FROM reviews")).rows[0].count),
  ).toBe(0);
});

it("publishes feedback, a private message and a full-value tip once when submissions race or retry", async () => {
  const { api, host, guest, hostAuth, guestAuth, slot, booking } = await meal();
  expect(
    (
      await api
        .get(`/me/bookings/${booking}/aftermeal`)
        .set("Authorization", guestAuth)
        .expect(200)
    ).body.canReview,
  ).toBe(false);
  await api
    .get(`/me/slots/${slot}/aftermeal`)
    .set("Authorization", hostAuth)
    .expect(409);
  await pool.query(
    "UPDATE context_slots SET starts_at=now()-interval '1 hour' WHERE id=$1",
    [slot],
  );
  await pool.query(
    "INSERT INTO wallet_entries(user_id,kind,cents,reference) VALUES($1,'credit',500,'feedback-credit')",
    [guest.id],
  );
  const submit = () =>
    api
      .post(`/bookings/${booking}/feedback`)
      .set("Authorization", guestAuth)
      .send(feedback);
  const results = await Promise.all([submit(), submit()]);
  expect(results.map((result) => result.status)).toEqual([201, 201]);
  await submit().expect(201);
  expect(
    Number(
      (
        await pool.query(
          "SELECT sum(cents) AS total FROM wallet_entries WHERE user_id=$1",
          [guest.id],
        )
      ).rows[0].total,
    ),
  ).toBe(300);
  expect(
    Number(
      (
        await pool.query("SELECT count(*) FROM reviews WHERE booking_id=$1", [
          booking,
        ])
      ).rows[0].count,
    ),
  ).toBe(1);
  expect(
    Number(
      (
        await pool.query(
          "SELECT count(*) FROM messages WHERE sender_id=$1 AND recipient_id=$2",
          [guest.id, host.id],
        )
      ).rows[0].count,
    ),
  ).toBe(1);
  expect(
    (
      await pool.query("SELECT cents FROM settlements WHERE host_id=$1", [
        host.id,
      ])
    ).rows,
  ).toEqual([{ cents: 200 }]);
  const result = (
    await api
      .get(`/me/bookings/${booking}/aftermeal`)
      .set("Authorization", guestAuth)
      .expect(200)
  ).body;
  expect(result).toMatchObject({
    rating: 4,
    comment: feedback.comment,
    canReview: false,
    status: "completed",
  });
  const summary = (
    await api
      .get(`/me/slots/${slot}/aftermeal`)
      .set("Authorization", hostAuth)
      .expect(200)
  ).body;
  expect(summary).toMatchObject({
    attendedGuests: 1,
    reviewsReceived: 1,
    netCents: 200,
  });
  const settlement = (
    await api
      .get("/me/host/settlements")
      .set("Authorization", hostAuth)
      .expect(200)
  ).body.items[0];
  expect(settlement).toMatchObject({
    sourceBookingId: booking,
    kind: "tip",
    cents: 200,
  });
  await api
    .post(`/bookings/${booking}/feedback`)
    .set("Authorization", guestAuth)
    .send({ ...feedback, rating: 5 })
    .expect(409);
  await api
    .get(`/me/bookings/${booking}/aftermeal`)
    .set("Authorization", hostAuth)
    .expect(404);
  await api
    .get(`/me/slots/${slot}/aftermeal`)
    .set("Authorization", guestAuth)
    .expect(404);
});

it("rejette les caractères nuls des messages privés, avis et signalements avant écriture", async () => {
  const { api, guestAuth, slot, booking } = await meal();
  await pool.query(
    "UPDATE context_slots SET starts_at=now()-interval '1 hour' WHERE id=$1",
    [slot],
  );
  for (const patch of [
    { comment: "Merci\0!" },
    { privateMessage: "Encore\0merci" },
  ]) {
    await api
      .post("/bookings/" + booking + "/feedback")
      .set("Authorization", guestAuth)
      .send({ ...feedback, tipCents: 0, ...patch })
      .expect(422);
  }
  await api
    .post("/me/slots/" + slot + "/report")
    .set("Authorization", guestAuth)
    .send({ reason: "Incident\0pendant le repas." })
    .expect(422);
});

it("rolls back the review and message on insufficient balance and records an owner-only problem report", async () => {
  const { api, guestAuth, hostAuth, slot, booking } = await meal();
  await pool.query(
    "UPDATE context_slots SET starts_at=now()-interval '1 hour' WHERE id=$1",
    [slot],
  );
  await api
    .post(`/bookings/${booking}/feedback`)
    .set("Authorization", guestAuth)
    .send(feedback)
    .expect(409, { error: "insufficient_balance" });
  expect(
    (await pool.query("SELECT status FROM bookings WHERE id=$1", [booking]))
      .rows[0].status,
  ).toBe("accepted");
  expect(
    Number((await pool.query("SELECT count(*) FROM reviews")).rows[0].count),
  ).toBe(0);
  expect(
    Number((await pool.query("SELECT count(*) FROM messages")).rows[0].count),
  ).toBe(0);
  await api
    .post(`/bookings/${booking}/feedback`)
    .set("Authorization", guestAuth)
    .send({ ...feedback, comment: "", tags: [], tipCents: 0 })
    .expect(422);
  await api
    .post(`/bookings/${booking}/feedback`)
    .set("Authorization", guestAuth)
    .send({ ...feedback, comment: "", tipCents: 0 })
    .expect(201);
  const report = () =>
    api
      .post(`/me/slots/${slot}/report`)
      .set("Authorization", hostAuth)
      .send({ reason: "Un problème est survenu pendant le repas." });
  const id = (await report().expect(201)).body.id;
  expect((await report().expect(201)).body.id).toBe(id);
  const reason = "Un autre problème signalé par l’invité.";
  await api
    .post("/me/slots/" + slot + "/report")
    .set("Authorization", guestAuth)
    .send({ reason })
    .expect(201);
  for (const [auth, expected] of [
    [guestAuth, reason],
    [hostAuth, "Un problème est survenu pendant le repas."],
  ]) {
    const data = (
      await api.get("/me/export").set("Authorization", auth).expect(200)
    ).body;
    expect(data.mealReports).toEqual([
      { slotId: slot, reason: expected, createdAt: expect.any(String) },
    ]);
  }
  const other =
    "Bearer " + (await signedIn(api, "outsider-feedback@example.org")).access;
  await api
    .post(`/me/slots/${slot}/report`)
    .set("Authorization", other)
    .send({ reason: "Ce compte ne participe pas à ce repas." })
    .expect(404);
  await api
    .post(`/me/slots/${slot}/report`)
    .set("Authorization", hostAuth)
    .send({ reason: "court" })
    .expect(422);
});
