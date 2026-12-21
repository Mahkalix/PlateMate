import { it, expect } from "vitest";
import { client, signedIn } from "../auth-fixture.js";
import { profile } from "../profile-fixture.js";
import { pool } from "../../src/pool.js";
async function account(api: ReturnType<typeof client>, email: string) {
  const { id, access } = await signedIn(api, email);
  const auth = "Bearer " + access;
  await api
    .put("/me/profile")
    .set("Authorization", auth)
    .send(profile)
    .expect(200);
  return { auth, id };
}
it("US10 US11 US15 / Conversation et Mon compte : fil privé ordonné, export personnel et effacement en base", async () => {
  const api = client(),
    a = await account(api, "a@x.org"),
    b = await account(api, "b@x.org"),
    c = await account(api, "c@x.org");
  const url = (id: string) => "/conversations/" + id + "/messages";
  await api
    .get("/conversations")
    .set("Authorization", a.auth)
    .expect(200, { items: [] });
  await api
    .get(url(b.id))
    .set("Authorization", a.auth)
    .expect(200, {
      items: [],
      peer: { firstName: profile.firstName, isVerified: false },
      meal: null,
    });
  for (const body of ["Bonjour", "À demain"])
    await api
      .post(url(b.id))
      .set("Authorization", a.auth)
      .send({ body })
      .expect(201);
  expect(
    (await api.get("/conversations").set("Authorization", a.auth)).body
      .items[0],
  ).toMatchObject({
    hasReceived: false,
    hasSent: true,
    latestAt: expect.any(String),
  });
  expect(
    (await api.get("/conversations").set("Authorization", b.auth)).body
      .items[0],
  ).toMatchObject({ hasReceived: true, hasSent: false });
  await api
    .post(url(a.id))
    .set("Authorization", b.auth)
    .send({ body: "Merci" })
    .expect(201);
  expect(
    (await api.get(url(b.id)).set("Authorization", a.auth)).body.items.map(
      (x: { body: string }) => x.body,
    ),
  ).toEqual(["Bonjour", "À demain", "Merci"]);
  expect(
    (await api.get("/conversations").set("Authorization", a.auth)).body
      .items[0],
  ).toMatchObject({
    peerId: b.id,
    preview: "Merci",
    hasReceived: true,
    hasSent: true,
  });
  await api
    .get(url(b.id))
    .set("Authorization", c.auth)
    .expect(200, {
      items: [],
      peer: { firstName: profile.firstName, isVerified: false },
      meal: null,
    });
  for (const body of [" ", "Bonjour\0à demain"])
    await api
      .post(url(b.id))
      .set("Authorization", a.auth)
      .send({ body })
      .expect(422);
  const data = (
    await api.get("/me/export").set("Authorization", a.auth).expect(200)
  ).body;
  expect(data.profile.allergies).toEqual(["arachide"]);
  expect(JSON.stringify(data)).not.toContain("password_hash");
  expect(JSON.stringify(data)).not.toContain("b@x.org");
  await api
    .delete("/me/account")
    .set("Authorization", a.auth)
    .send({ confirm: false })
    .expect(422);
  await api
    .delete("/me/account")
    .set("Authorization", a.auth)
    .send({ confirm: true })
    .expect(204);
  const result = await pool.query(
    "SELECT (SELECT count(*) FROM users WHERE id=$1)+(SELECT count(*) FROM profiles WHERE user_id=$1)+(SELECT count(*) FROM sessions WHERE user_id=$1)+(SELECT count(*) FROM messages WHERE $1 IN(sender_id,recipient_id)) AS remaining",
    [a.id],
  );
  expect(Number(result.rows[0].remaining)).toBe(0);
  await api.get("/me").set("Authorization", a.auth).expect(401);
}, 15000);
it("exporte uniquement les brouillons et opérations du titulaire et protège les versements en cours", async () => {
  const api = client(),
    owner = await account(api, "export-owner@example.org"),
    other = await account(api, "export-other@example.org");
  await pool.query("INSERT INTO host_profiles(user_id) VALUES($1)", [owner.id]);
  await pool.query(
    "INSERT INTO meal_drafts(id,host_id,payload) VALUES(gen_random_uuid(),$1,$2)",
    [owner.id, { title: "Menu privé" }],
  );
  await pool.query(
    "WITH topup AS (INSERT INTO wallet_topups(user_id,request_id,cents,intent_id) VALUES($1,gen_random_uuid(),500,'pi_private') RETURNING id,user_id,cents) INSERT INTO wallet_entries(user_id,kind,cents,reference) SELECT user_id,'credit',cents,id::text FROM topup",
    [owner.id],
  );
  await pool.query(
    "INSERT INTO settlements(booking_id,host_id,cents,transfer_id,state) VALUES(gen_random_uuid(),$1,850,'tr_private','transferred')",
    [owner.id],
  );
  const personal = async (auth: string) =>
    (await api.get("/me/export").set("Authorization", auth).expect(200)).body;
  expect(await personal(other.auth)).toMatchObject({
    mealDrafts: [],
    walletEntries: [],
    walletTopups: [],
    settlements: [],
  });
  const data = await personal(owner.auth);
  expect(data).toMatchObject({
    mealDrafts: [{ payload: { title: "Menu privé" }, revision: 1 }],
    walletEntries: [
      { kind: "credit", cents: 500, reference: data.walletTopups[0].id },
    ],
    walletTopups: [{ cents: 500, paymentFlow: "payment_intent" }],
    settlements: [{ cents: 850, state: "transferred" }],
  });
  expect(JSON.stringify(data)).not.toMatch(/pi_private|tr_private/);
  await pool.query(
    "INSERT INTO wallet_entries(user_id,kind,cents,reference) VALUES($1,'payment',-500,gen_random_uuid()::text)",
    [owner.id],
  );
  const erase = () =>
    api
      .delete("/me/account")
      .set("Authorization", owner.auth)
      .send({ confirm: true });
  await erase().expect(409, { error: "financial_operation_pending" });
  expect((await personal(owner.auth)).settlements).toEqual(data.settlements);
  await pool.query("UPDATE settlements SET state='paid' WHERE host_id=$1", [
    owner.id,
  ]);
  await erase().expect(204);
  const { rows } = await pool.query(
    "SELECT 1 FROM meal_drafts WHERE host_id=$1 UNION ALL SELECT 1 FROM wallet_entries WHERE user_id=$1 UNION ALL SELECT 1 FROM wallet_topups WHERE user_id=$1 UNION ALL SELECT 1 FROM settlements WHERE host_id=$1",
    [owner.id],
  );
  expect(rows).toEqual([]);
  await api.get("/me/export").set("Authorization", owner.auth).expect(401);
  await api.get("/me/export").set("Authorization", other.auth).expect(200);
});
it("conversation context includes only the pair's booking and public peer identity", async () => {
  const api = client(),
    host = await account(api, "context-host@example.org"),
    guest = await account(api, "context-guest@example.org"),
    other = await account(api, "context-other@example.org");
  await pool.query("INSERT INTO host_profiles(user_id) VALUES($1)", [host.id]);
  await pool.query("UPDATE profiles SET is_verified=true WHERE user_id=$1", [
    host.id,
  ]);
  const context = (
    await pool.query(
      "INSERT INTO contexts(host_id,title,kind,ambience,contribution_cents,details) VALUES($1,'Repas partagé','française','calme',2000,$2) RETURNING id",
      [host.id, { address: { street: "adresse-secrete" } }],
    )
  ).rows[0];
  const slot = (
    await pool.query(
      "INSERT INTO context_slots(context_id,starts_at,capacity) VALUES($1,now()+interval '1 day',4) RETURNING id",
      [context.id],
    )
  ).rows[0];
  const booking = (
    await pool.query(
      "INSERT INTO bookings(slot_id,guest_id,party_size,status,payment_intent_status) VALUES($1,$2,2,'accepted','paid') RETURNING id",
      [slot.id, guest.id],
    )
  ).rows[0];
  const read = async (actor: { auth: string }, peer: string) =>
    (
      await api
        .get(`/conversations/${peer}/messages`)
        .set("Authorization", actor.auth)
        .expect(200)
    ).body;
  const thread = await read(guest, host.id);
  expect(thread).toMatchObject({
    items: [],
    peer: { firstName: profile.firstName, isVerified: true },
    meal: {
      bookingId: booking.id,
      title: "Repas partagé",
      partySize: 2,
      status: "accepted",
      paymentStatus: "paid",
      amountCents: 4000,
      isHost: false,
    },
  });
  expect(JSON.stringify(thread)).not.toContain("adresse-secrete");
  expect(JSON.stringify(thread)).not.toContain("arachide");
  expect((await read(host, guest.id)).meal.isHost).toBe(true);
  expect((await read(other, host.id)).meal).toBeNull();
  expect((await read(guest, other.id)).meal).toBeNull();
  await api
    .get(`/conversations/${guest.id}/messages`)
    .set("Authorization", guest.auth)
    .expect(404);
});
it("affiche la nouvelle réservation du même créneau même si son UUID est inférieur", async () => {
  const api = client(),
    host = await account(api, "rebook-host@example.org"),
    guest = await account(api, "rebook-guest@example.org");
  await pool.query("INSERT INTO host_profiles(user_id) VALUES($1)", [host.id]);
  const slot = (
    await pool.query(
      `WITH meal AS (
        INSERT INTO contexts(host_id,title,kind,ambience) VALUES($1,'Dîner','repas','calme') RETURNING id
      ) INSERT INTO context_slots(context_id,starts_at,capacity)
        SELECT id,now()+interval '1 day',4 FROM meal RETURNING id`,
      [host.id],
    )
  ).rows[0].id;
  const previous = "ffffffff-ffff-4fff-bfff-ffffffffffff";
  const latest = "00000000-0000-4000-8000-000000000001";
  const reserve = async (id: string) => {
    await pool.query(
      "INSERT INTO bookings(id,slot_id,guest_id,party_size) VALUES($1,$2,$3,1)",
      [id, slot, guest.id],
    );
    await pool.query(
      "INSERT INTO booking_status_events(booking_id,status,actor_id) VALUES($1,'pending',$2)",
      [id, guest.id],
    );
  };
  const cancel = (id: string) =>
    api
      .patch("/bookings/" + id + "/status")
      .set("Authorization", guest.auth)
      .send({ status: "cancelled" })
      .expect(200);
  const meal = async () =>
    (
      await api
        .get("/conversations/" + host.id + "/messages")
        .set("Authorization", guest.auth)
        .expect(200)
    ).body.meal;
  await reserve(previous);
  await cancel(previous);
  await reserve(latest);
  expect(await meal()).toMatchObject({ bookingId: latest, status: "pending" });
  await cancel(latest);
  expect(await meal()).toMatchObject({
    bookingId: latest,
    status: "cancelled",
  });
});
it("read receipts update only received messages through the acknowledged id and remain idempotent", async () => {
  const api = client(),
    a = await account(api, "reader-a@example.org"),
    b = await account(api, "reader-b@example.org"),
    c = await account(api, "reader-c@example.org");
  const send = async (actor: { auth: string }, peer: string, body: string) =>
    (
      await api
        .post(`/conversations/${peer}/messages`)
        .set("Authorization", actor.auth)
        .send({ body })
        .expect(201)
    ).body.id;
  const first = await send(a, b.id, "Premier message"),
    second = await send(a, b.id, "Deuxième message"),
    answer = await send(b, a.id, "Réponse");
  const read = (actor: { auth: string }, peer: string, through: string) =>
    api
      .post(`/conversations/${peer}/read`)
      .set("Authorization", actor.auth)
      .send({ through: String(through) });
  await read(c, a.id, second).expect(200, { updated: 0 });
  await read(b, a.id, first).expect(200, { updated: 1 });
  const stamp = (
    await pool.query("SELECT read_at FROM messages WHERE id=$1", [first])
  ).rows[0].read_at;
  await read(b, a.id, first).expect(200, { updated: 0 });
  expect(
    (await pool.query("SELECT read_at FROM messages WHERE id=$1", [first]))
      .rows[0].read_at,
  ).toEqual(stamp);
  expect(
    (await pool.query("SELECT read_at FROM messages WHERE id=$1", [second]))
      .rows[0].read_at,
  ).toBeNull();
  await read(a, b.id, answer).expect(200, { updated: 1 });
  const thread = (
    await api
      .get(`/conversations/${b.id}/messages`)
      .set("Authorization", a.auth)
  ).body.items;
  expect(
    thread.map((item: { readAt: string | null }) => !!item.readAt),
  ).toEqual([true, false, true]);
  for (const invalid of ["abc", "-1", "0", "9223372036854775808"])
    await read(b, a.id, invalid).expect(422);
  await api
    .post(`/conversations/${a.id}/read`)
    .send({ through: String(first) })
    .expect(401);
});
it("US14 / Après la rencontre : contrôle participant, completed et doublon", async () => {
  const api = client(),
    host = await account(api, "h@x.org"),
    guest = await account(api, "g@x.org"),
    other = await account(api, "o@x.org");
  await pool.query("insert into host_profiles values($1)", [host.id]);
  const ctx = (
    await pool.query(
      "insert into contexts(host_id,title,kind,ambience) values($1,'Balade','marche','calme') returning id",
      [host.id],
    )
  ).rows[0];
  const slot = (
    await pool.query(
      "insert into context_slots(context_id,starts_at,capacity) values($1,now(),2) returning id",
      [ctx.id],
    )
  ).rows[0];
  const b = (
    await pool.query(
      "insert into bookings(slot_id,guest_id,party_size) values($1,$2,1) returning id",
      [slot.id, guest.id],
    )
  ).rows[0];
  const post = (auth: string) =>
    api
      .post("/bookings/" + b.id + "/review")
      .set("Authorization", auth)
      .send({ rating: 5, comment: "Merci pour la rencontre" });
  await post(other.auth).expect(404);
  const roster = "/me/slots/" + slot.id + "/guests";
  await api.get(roster).set("Authorization", other.auth).expect(404);
  await api.get(roster).set("Authorization", guest.auth).expect(404);
  await api.get(roster).set("Authorization", host.auth).expect(200, {
    capacity: 2,
    confirmedPlaces: 0,
    remainingPlaces: 2,
    pendingRequests: 1,
    guests: [],
  });
  await pool.query(
    "update bookings set status='accepted',party_size=2 where id=$1",
    [b.id],
  );
  await api
    .get(roster)
    .set("Authorization", host.auth)
    .expect(200, {
      capacity: 2,
      confirmedPlaces: 2,
      remainingPlaces: 0,
      pendingRequests: 0,
      guests: [{ firstName: profile.firstName, partySize: 2 }],
    });
  const reviews = "/profiles/" + host.id + "/reviews";
  await api
    .get(reviews)
    .set("Authorization", other.auth)
    .expect(200, { items: [], nextOffset: null });
  await post(guest.auth).expect(409);
  await pool.query("update bookings set status='completed' where id=$1", [
    b.id,
  ]);
  await post(guest.auth).expect(201);
  await post(guest.auth).expect(409);
  expect(
    (await pool.query("select subject_id,rating from reviews")).rows,
  ).toEqual([{ subject_id: host.id, rating: 5 }]);
  const page = (
    await api
      .get(reviews + "?sort=highest&limit=1")
      .set("Authorization", other.auth)
      .expect(200)
  ).body;
  expect(page).toEqual({
    items: [
      {
        authorFirstName: profile.firstName,
        rating: 5,
        comment: "Merci pour la rencontre",
        createdAt: expect.any(String),
      },
    ],
    nextOffset: null,
  });
  await api
    .get(reviews + "?sort=invalid")
    .set("Authorization", other.auth)
    .expect(422);
  await api
    .get(reviews + "?sort=highest&limit=1&path=profiles%2Freviews")
    .set("Authorization", other.auth)
    .expect(200, page);
  for (const query of ["limit=51", "offset=-1", "sort=recent&sort=highest"])
    await api
      .get(reviews + "?" + query)
      .set("Authorization", other.auth)
      .expect(422);
  await api
    .get(reviews + "?offset=1")
    .set("Authorization", other.auth)
    .expect(200, { items: [], nextOffset: null });
}, 15000);
