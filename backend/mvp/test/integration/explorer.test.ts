import { it, expect, vi } from "vitest";
import { client, signedIn } from "../auth-fixture.js";
import { profile } from "../profile-fixture.js";
import { pool } from "../../src/pool.js";
it("hides only the three Stripe fixtures from preview lists before pagination", async () => {
  const api = client();
  const auth = "Bearer " + (await signedIn(api)).access;
  const get = (path: string) => api.get(path).set("Authorization", auth);
  await api
    .put("/me/profile")
    .set("Authorization", auth)
    .send({ ...profile, allergies: [] })
    .expect(200);
  const ids = [
    "8e7ec553-c5c5-4a47-8ec7-1b8b0a2176da",
    "e7839821-07f9-43d2-81c0-9efe186fd3ce",
    "eaee6885-96cd-4680-906c-f43559c3a9e1",
  ];
  const host = (
    await pool.query(
      "INSERT INTO users(email) VALUES('host@example.invalid') RETURNING id",
    )
  ).rows[0].id;
  await pool.query("INSERT INTO profiles(user_id, details) VALUES($1,$2)", [
    host,
    profile,
  ]);
  await pool.query("INSERT INTO host_profiles(user_id) VALUES($1)", [host]);
  await pool.query(
    `INSERT INTO contexts(id,host_id,title,kind,ambience)
     SELECT id,$1,'TEST SANDBOX','dîner','calme' FROM unnest($2::uuid[]) AS id`,
    [host, ids],
  );
  try {
    vi.stubEnv("VERCEL_ENV", "preview");
    for (const page of [
      await api.get("/public/explorer?limit=8"),
      await get("/explorer?limit=8"),
    ]) {
      expect(page.body).toMatchObject({ total: 8, nextOffset: null });
      expect(
        page.body.items.filter((item: { demo?: boolean }) => item.demo),
      ).toHaveLength(8);
    }
    await get(`/profiles/${host}/contexts/${ids[0]}`).expect(200);
    await pool.query(
      "INSERT INTO contexts(host_id,title,kind,ambience) VALUES($1,'TEST SANDBOX','dîner','calme')",
      [host],
    );
    expect((await get("/explorer?cuisine=sandbox")).body.total).toBe(1);
    vi.stubEnv("VERCEL_ENV", "production");
    expect((await api.get("/public/explorer")).body.total).toBe(4);
  } finally {
    vi.unstubAllEnvs();
  }
});
it("isolates preview tables, filters them and never offers real slots", async () => {
  const api = client();
  const auth = "Bearer " + (await signedIn(api)).access;
  const get = (path: string) => api.get(path).set("Authorization", auth);
  const save = (allergies: string[]) =>
    api
      .put("/me/profile")
      .set("Authorization", auth)
      .send({ ...profile, allergies })
      .expect(200);
  try {
    vi.stubEnv("VERCEL_ENV", "preview");
    const page = (await api.get("/public/explorer?limit=4").expect(200)).body;
    expect(page).toMatchObject({ total: 8, nextOffset: 4 });
    const [first, second] = page.items;
    expect(first).toMatchObject({
      demo: true,
      firstName: "Amina",
      portrait: "/home/Image25.webp",
      coverImage: "/home/BackgroundImage.webp",
    });
    expect(first).not.toHaveProperty("menu");
    const path = `/profiles/${first.hostId}/contexts/${first.contextId}`;
    await api.get(path).expect(401);
    await save(["arachide"]);
    expect((await get("/explorer")).body.total).toBe(0);
    await get(path).expect(404);
    await save([]);
    expect(
      (await get("/explorer?city=grenoble&cuisine=libanaise&language=ar")).body
        .total,
    ).toBe(1);
    expect((await get("/explorer?diet=vegan")).body.total).toBe(2);
    expect((await get("/explorer?date=2099-01-01")).body.total).toBe(0);
    const detail = (await get(path).expect(200)).body;
    expect(detail.slots).toEqual([]);
    expect(detail.menu).toHaveLength(3);
    await get(`/profiles/${second.hostId}/contexts/${first.contextId}`).expect(
      404,
    );
    vi.stubEnv("VERCEL_ENV", "production");
    await get(path).expect(404);
    expect((await api.get("/public/explorer?preview=1")).body.total).toBe(0);
  } finally {
    vi.unstubAllEnvs();
  }
});
it("US06 US07 US08 US09 / Explorer : tri, filtres, pagination, confidentialité et exclusion dure", async () => {
  const api = client(),
    auth = "Bearer " + (await signedIn(api)).access;
  await api
    .put("/me/profile")
    .set("Authorization", auth)
    .send({ ...profile, publicInterests: ["jazz"] })
    .expect(200);
  for (const [i, lang, safe] of [
    [1, "fr", true],
    [2, "en", true],
    [3, "fr", false],
  ] as const) {
    const user = (
      await pool.query("insert into users(email) values($1) returning id", [
        i + "@x.org",
      ])
    ).rows[0];
    await pool.query("insert into profiles(user_id,details) values($1,$2)", [
      user.id,
      {
        ...profile,
        firstName: "Host" + i,
        publicInterests: ["jazz"],
        languages: [lang],
      },
    ]);
    await pool.query("insert into host_profiles(user_id) values($1)", [
      user.id,
    ]);
    await pool.query(
      "insert into contexts(host_id,title,kind,ambience,supported_diets,safe_for,languages,themes) values($1,$2,$3,$4,$5,$6,$7,$8)",
      [
        user.id,
        "Rencontre",
        "balade",
        "calme",
        ["vegan"],
        safe ? ["arachide"] : [],
        [lang],
        ["jazz"],
      ],
    );
  }
  const publicPage = (await api.get("/public/explorer").expect(200)).body;
  expect(publicPage.total).toBe(3);
  expect(
    publicPage.items.every((item: { score: number }) => item.score === 0),
  ).toBe(true);
  for (const item of publicPage.items) {
    expect(Object.keys(item).sort()).toEqual(
      [
        "hostId",
        "contextId",
        "contextTitle",
        "kind",
        "ambience",
        "firstName",
        "publicInterests",
        "city",
        "coverImage",
        "isVerified",
        "reviewCount",
        "averageRating",
        "completeness",
        "score",
      ].sort(),
    );
    expect(item.publicInterests).toEqual(["jazz"]);
  }
  expect(JSON.stringify(publicPage)).not.toContain("arachide");
  expect(
    (await api.get("/public/explorer?limit=1&offset=1").expect(200)).body.items,
  ).toHaveLength(1);
  expect(
    (await api.get("/public/explorer?language=inconnue").expect(200)).body
      .items,
  ).toEqual([]);
  await api.get("/public/explorer?limit=0").expect(422);
  await api.get("/public/explorer?limit=1&preview=1").expect(200);
  const get = (q: object) =>
    api.get("/explorer").set("Authorization", auth).query(q);
  const secondMeal = await pool.query(
    "insert into contexts(host_id,title,kind,ambience,safe_for,languages,themes) select host_id,'Deuxième repas','dîner','animée',safe_for,ARRAY['it'],ARRAY['cinéma'] from contexts where languages=ARRAY['fr'] and cardinality(safe_for)>0 returning id",
  );
  expect(
    (await get({ language: "it" })).body.items.map(
      (c: { contextId: string }) => c.contextId,
    ),
  ).toEqual([secondMeal.rows[0].id]);
  const page = (await get({ limit: 1 }).expect(200)).body;
  expect(page.total).toBe(3);
  expect(page.items[0].score).toBe(100);
  await pool.query(
    "update profiles set details=details || $1::jsonb where user_id=$2",
    [
      JSON.stringify({ languages: ["de"], affinities: ["danse"] }),
      page.items[0].hostId,
    ],
  );
  expect((await get({ language: "fr" })).body.items[0].score).toBe(100);
  expect(
    (await get({ language: "Français", diet: "Végan" }).expect(200)).body.total,
  ).toBe(1);
  expect(page.items[0].firstName).toBe("Host1");
  const next = (await get({ limit: 1, offset: 1 }).expect(200)).body;
  expect(next.items[0].firstName).toBe("Host2");
  for (const q of [
    { language: "de" },
    { ambience: "inconnue" },
    { diet: "halal" },
    { kind: "atelier" },
    { kind: "' OR 1=1 --" },
  ])
    expect((await get(q).expect(200)).body.items).toEqual([]);
  expect(
    (
      await get({
        city: profile.city.toUpperCase(),
        cuisine: "RENCONTRE",
      }).expect(200)
    ).body.total,
  ).toBe(2);
  expect(
    (await get({ city: "Ville inexistante" }).expect(200)).body.items,
  ).toEqual([]);
  expect(
    (await get({ cuisine: "' OR 1=1 --" }).expect(200)).body.items,
  ).toEqual([]);
  await get({ date: "invalid" }).expect(422);
  await pool.query(
    "insert into context_slots(context_id,starts_at,capacity) values($1,'2099-06-15T18:00:00Z',4)",
    [page.items[0].contextId],
  );
  expect(
    (await get({ date: "2099-06-15" }).expect(200)).body.items.map(
      (item: { contextId: string }) => item.contextId,
    ),
  ).toEqual([page.items[0].contextId]);
  expect((await get({ date: "2099-06-16" }).expect(200)).body.items).toEqual(
    [],
  );
  const card = page.items[0];
  expect(Object.keys(card).sort()).toEqual(
    [
      "ambience",
      "city",
      "contextId",
      "contextTitle",
      "coverImage",
      "firstName",
      "publicInterests",
      "hostId",
      "isVerified",
      "reviewCount",
      "averageRating",
      "completeness",
      "kind",
      "score",
    ].sort(),
  );
  const detail = (
    await api
      .get("/profiles/" + card.hostId + "/contexts/" + card.contextId)
      .set("Authorization", auth)
      .expect(200)
  ).body;
  expect(detail.commonInterests).toEqual(["jazz"]);
  expect(detail).toMatchObject({
    guestsWelcomed: 0,
    mealsHosted: 0,
    supportedDiets: ["vegan"],
    reviewCount: 0,
    averageRating: null,
  });
  expect(detail.reviewAverages).toEqual({});
  expect(JSON.stringify(detail)).not.toContain("arachide");
  await get({ limit: 0 }).expect(422);
  await pool.query(
    "update contexts set languages=ARRAY['français'],supported_diets=ARRAY['végétarien'] where id=$1",
    [card.contextId],
  );
  const translated = await get({ language: "fr", diet: "vegetarian" }).expect(
    200,
  );
  expect(translated.body.items).toMatchObject([
    { contextId: card.contextId, score: 80 },
  ]);
  expect(
    (await get({ language: "fr", diet: "vegan" }).expect(200)).body.total,
  ).toBe(0);
});

it("reports only host reviews across meals and counts each completed slot once", async () => {
  const api = client();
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
  const host = await account("host@example.org");
  const guest = await account("guest@example.org");
  const other = await account("other@example.org");
  await pool.query("INSERT INTO host_profiles(user_id) VALUES ($1), ($2)", [
    host.id,
    guest.id,
  ]);
  const { rows: meals } = await pool.query(
    `INSERT INTO contexts(host_id,title,kind,ambience,safe_for,supported_diets) VALUES
      ($1,'Brunch','brunch','calme','{arachide}','{vegan}'),
      ($1,'Souper','dîner','calme','{arachide}','{}'),
      ($2,'Déjeuner','déjeuner','calme','{arachide}','{}') RETURNING id`,
    [host.id, guest.id],
  );
  const { rows: slots } = await pool.query(
    `INSERT INTO context_slots(context_id,starts_at,capacity) VALUES
      ($1,now()-interval '4 days',4), ($2,now()-interval '3 days',4),
      ($3,now()-interval '2 days',4) RETURNING id`,
    meals.map((m) => m.id),
  );
  const { rows: bookings } = await pool.query(
    `INSERT INTO bookings(slot_id,guest_id,party_size,status) VALUES
      ($1,$4,2,'completed'), ($1,$5,1,'completed'), ($2,$5,1,'completed'),
      ($2,$4,2,'completed'), ($3,$6,1,'completed') RETURNING id`,
    [...slots.map((s) => s.id), guest.id, other.id, host.id],
  );
  await pool.query(
    `INSERT INTO reviews(booking_id,author_id,subject_id,rating,comment,details) VALUES
      ($1,$5,$7,5,'Premier','{"cuisine":5,"welcome":4,"tags":["test"]}'),
      ($2,$6,$7,4,'Deuxième','{}'),
      ($3,$6,$7,3,'Troisième','{"cuisine":4,"accuracy":3}'),
      ($4,$5,$7,1,'En tant qu’invité','{"ambience":1}')`,
    [
      bookings[0].id,
      bookings[1].id,
      bookings[2].id,
      bookings[4].id,
      guest.id,
      other.id,
      host.id,
    ],
  );
  const get = (path: string) =>
    api.get(path).set("Authorization", guest.auth).expect(200);
  const path = `/profiles/${host.id}`;
  const detail = (await get(`${path}/contexts/${meals[0].id}`)).body;
  expect(detail).toMatchObject({
    guestsWelcomed: 6,
    mealsHosted: 2,
    supportedDiets: ["vegan"],
    averageRating: 4,
    reviewCount: 3,
  });
  expect(detail.reviewAverages).toEqual({
    cuisine: 4.5,
    welcome: 4,
    accuracy: 3,
  });
  expect(detail).not.toHaveProperty("lastName");
  expect(detail).not.toHaveProperty("address");
  const summary = await api
    .get("/me/account-summary")
    .set("Authorization", host.auth)
    .expect(200);
  expect(summary.body).toMatchObject({
    averageRating: detail.averageRating,
    mealsHosted: detail.mealsHosted,
  });
  expect((await get("/me/meals?view=guest")).body.sections.past).toMatchObject([
    { hostId: host.id, hostRating: detail.averageRating },
    { hostId: host.id, hostRating: detail.averageRating },
  ]);
  expect((await get("/explorer")).body.items).toMatchObject([
    { reviewCount: 3, averageRating: 4 },
    { reviewCount: 3, averageRating: 4 },
  ]);
  expect((await get(`${path}/reviews`)).body.items).toHaveLength(4);
  const reviews = (await get(`${path}/reviews?role=host&sort=lowest&limit=2`))
    .body;
  expect(reviews.items).toMatchObject([{ rating: 3 }, { rating: 4 }]);
  expect(reviews.nextOffset).toBe(2);
  expect(
    (await get(`${path}/reviews?role=host&sort=lowest&offset=2`)).body.items,
  ).toMatchObject([{ rating: 5 }]);
});
