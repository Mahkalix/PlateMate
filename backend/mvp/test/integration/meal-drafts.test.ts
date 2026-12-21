import { it, expect } from "vitest";
import { client, signedIn } from "../auth-fixture.js";
import { profile } from "../profile-fixture.js";
import { randomUUID } from "node:crypto";
import { pool } from "../../src/pool.js";

async function setupHost() {
  const api = client();
  const host = "Bearer " + (await signedIn(api)).access;
  await api
    .put("/me/profile")
    .set("Authorization", host)
    .send(profile)
    .expect(200);
  const hostId = (
    await api.post("/me/host").set("Authorization", host).send({}).expect(201)
  ).body.hostId;
  return { api, host, hostId };
}

it("keeps a cleared draft price unset and requires an explicit price, including zero, to publish", async () => {
  const { api, host } = await setupHost();
  const path = `/me/meal-drafts/${randomUUID()}`;
  const payload = {
    title: "Dîner",
    kind: "française",
    ambience: "calme",
    safeFor: [],
    supportedDiets: [],
    details: {
      description: "Repas partagé",
      menu: [{ id: randomUUID(), course: "main", title: "Gratin" }],
      address: {
        street: "1 rue du Test",
        postalCode: "38000",
        city: "Grenoble",
      },
    },
  };
  const save = (revision: number, contributionCents?: number) =>
    api
      .put(path)
      .set("Authorization", host)
      .send({ revision, payload: { ...payload, contributionCents } })
      .expect(200);
  const read = async () =>
    (await api.get(path).set("Authorization", host).expect(200)).body.payload;
  const publish = (revision: number) =>
    api
      .post(`${path}/publish`)
      .set("Authorization", host)
      .send({
        revision,
        slots: [{ startsAt: "2099-01-01T18:00:00Z", capacity: 4 }],
      });

  await save(0);
  expect(await read()).not.toHaveProperty("contributionCents");
  await save(1, 1250);
  expect((await read()).contributionCents).toBe(1250);
  await save(2);
  await publish(3).expect(422);
  expect(await read()).not.toHaveProperty("contributionCents");
  await save(3, 0);
  expect((await read()).contributionCents).toBe(0);
  const { body } = await publish(4).expect(201);
  const result = await pool.query(
    "SELECT contribution_cents FROM contexts WHERE id=$1",
    [body.id],
  );
  expect(result.rows[0].contribution_cents).toBe(0);
});

it("saves private meal drafts, rejects concurrent changes and publishes once with its menu", async () => {
  const { api, host, hostId } = await setupHost();
  const id = randomUUID();
  const jpeg =
    "data:image/jpeg;base64," +
    Buffer.from([255, 216, 255, 217]).toString("base64");
  const payload = {
    title: "La table du dimanche",
    kind: "française",
    ambience: "calme",
    safeFor: ["arachide"],
    supportedDiets: [],
    languages: ["fr"],
    themes: ["musique"],
    contributionCents: 2000,
    date: "2099-01-01",
    time: "19:00",
    capacity: 4,
    details: {
      description: "Un repas fait maison",
      cover: jpeg,
      menu: [
        {
          id: randomUUID(),
          course: "main",
          title: "Gratin",
          description: "Pommes de terre",
          allergens: ["lait"],
          photo: jpeg,
        },
        {
          id: randomUUID(),
          course: "dessert",
          title: "Salade de fruits",
          diets: [" Vegan ", "Sans gluten"],
        },
      ],
      address: {
        street: "Adresse privée de la table",
        postalCode: "38000",
        city: "Grenoble",
        instructions: "Sonner",
      },
      houseRules: ["accessible"],
    },
  };
  await api
    .put(`/me/meal-drafts/${id}`)
    .send({ revision: 0, payload })
    .expect(401);
  const saved = (
    await api
      .put(`/me/meal-drafts/${id}`)
      .set("Authorization", host)
      .send({ revision: 0, payload })
      .expect(200)
  ).body;
  expect(saved.revision).toBe(1);
  const restored = (
    await api
      .get(`/me/meal-drafts/${id}`)
      .set("Authorization", host)
      .expect(200)
  ).body;
  const expectedMenu = [
    { title: "Gratin", allergens: ["lait"], diets: [] },
    {
      title: "Salade de fruits",
      allergens: [],
      diets: ["vegan", "sans gluten"],
    },
  ];
  expect(restored.payload.details.menu).toMatchObject(expectedMenu);
  const visitor = "Bearer " + (await signedIn(api, "guest@example.org")).access;
  await api
    .get(`/me/meal-drafts/${id}`)
    .set("Authorization", visitor)
    .expect(404);
  await api
    .put(`/me/meal-drafts/${id}`)
    .set("Authorization", host)
    .send({ revision: 1, payload })
    .expect(200, { id, revision: 2 });
  await api
    .put(`/me/meal-drafts/${id}`)
    .set("Authorization", host)
    .send({ revision: 0, payload })
    .expect(409);
  expect(
    (await api.get("/public/explorer").expect(200)).body.items,
  ).toHaveLength(0);
  const slots = [{ startsAt: "2099-01-01T18:00:00.000Z", capacity: 4 }];
  await api
    .post(`/me/meal-drafts/${id}/publish`)
    .set("Authorization", host)
    .send({ revision: 1, slots })
    .expect(409);
  const publish = () =>
    api
      .post(`/me/meal-drafts/${id}/publish`)
      .set("Authorization", host)
      .send({ revision: 2, slots });
  const published = (await publish().expect(201)).body;
  expect((await publish().expect(201)).body.id).toBe(published.id);
  expect(
    (await api.get("/public/explorer").expect(200)).body.items,
  ).toHaveLength(1);
  expect(
    (await api.get("/public/explorer?diet=vegan").expect(200)).body.items,
  ).toHaveLength(0);
  expect(
    (await api.get("/me/meal-drafts").set("Authorization", host).expect(200))
      .body.items,
  ).toEqual([]);
  await api
    .put("/me/profile")
    .set("Authorization", visitor)
    .send(profile)
    .expect(200);
  const detail = (
    await api
      .get(`/profiles/${hostId}/contexts/${published.id}`)
      .set("Authorization", visitor)
      .expect(200)
  ).body;
  expect(detail.mealDescription).toBe("Un repas fait maison");
  expect(detail.contributionCents).toBe(2000);
  expect(detail.menu).toMatchObject(expectedMenu);
  expect(JSON.stringify(detail)).not.toContain("Adresse privée");
  const image = await api
    .get(detail.menu[0].photo.replace(/^\/api/, ""))
    .expect(200);
  expect(image.headers["content-type"]).toContain("image/jpeg");
  await api
    .get(`/me/meal-drafts/${id}`)
    .set("Authorization", visitor)
    .expect(404);
});

it("rejects malformed dish diet tags and unknown dish fields", async () => {
  const api = client();
  const auth = "Bearer " + (await signedIn(api)).access;
  const dish = { id: randomUUID(), course: "main", title: "Gratin" };
  for (const fields of [
    { diets: "vegan" },
    { diets: [" "] },
    { diets: ["a".repeat(81)] },
    { diets: Array(25).fill("vegan") },
    { diets: ["vegan"], safeFor: ["lait"] },
  ]) {
    await api
      .put(`/me/meal-drafts/${randomUUID()}`)
      .set("Authorization", auth)
      .send({
        revision: 0,
        payload: { details: { menu: [{ ...dish, ...fields }] } },
      })
      .expect(422);
  }
});

it("validates publication and rejects script images and oversized photos in drafts", async () => {
  const { api, host: auth } = await setupHost();
  const id = randomUUID();
  await api
    .put(`/me/meal-drafts/${id}`)
    .set("Authorization", auth)
    .send({
      revision: 0,
      payload: { details: { cover: "data:image/svg+xml,<svg/>" } },
    })
    .expect(422);
  await api
    .put(`/me/meal-drafts/${id}`)
    .set("Authorization", auth)
    .send({
      revision: 0,
      payload: {
        details: { cover: "data:image/jpeg;base64," + "A".repeat(300001) },
      },
    })
    .expect(422);
  await api
    .put(`/me/meal-drafts/${id}`)
    .set("Authorization", auth)
    .send({ revision: 0, payload: {} })
    .expect(200);
  await api
    .post(`/me/meal-drafts/${id}/publish`)
    .set("Authorization", auth)
    .send({ revision: 1, slots: [] })
    .expect(422);
  expect(
    (await api.get("/me/meal-drafts").set("Authorization", auth).expect(200))
      .body.items,
  ).toHaveLength(1);
});
