import { it, expect, vi, afterEach } from "vitest";
import Stripe from "stripe";
import { client, signedIn } from "../auth-fixture.js";
import { profile } from "../profile-fixture.js";
import { pool } from "../../src/pool.js";
import * as gateway from "../../src/stripe.js";
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});
const details = {
  firstName: "Camille",
  lastName: "Martin",
  city: "Grenoble",
  languages: ["Français"],
  description:
    "J’aime partager les recettes de ma famille et cuisiner des produits de saison pour rencontrer de nouvelles personnes autour d’une table.",
  capacity: 4,
  priceCents: 2550,
  days: ["samedi"],
  additionalInformation: "Accès par la cour.",
};

it("saves and restores an owner-only application, then atomically submits it without losing sensitive preferences", async () => {
  const api = client(),
    owner = await signedIn(api, "application@example.org"),
    auth = "Bearer " + owner.access;
  await api
    .get("/me/host-application")
    .set("Authorization", auth)
    .expect(200, { application: null });
  const draft = {
    details: { ...details, capacity: null, priceCents: null, days: [] },
    step: 2,
  };
  await api
    .put("/me/host-application")
    .set("Authorization", auth)
    .send(draft)
    .expect(409, { error: "profile_required" });
  await api
    .put("/me/profile")
    .set("Authorization", auth)
    .send(profile)
    .expect(200);
  const saved = (
    await api
      .put("/me/host-application")
      .set("Authorization", auth)
      .send(draft)
      .expect(200)
  ).body.application;
  expect(saved).toMatchObject({
    step: 2,
    submittedAt: null,
    details: { languages: ["français"] },
  });
  expect(
    Number(
      (await pool.query("SELECT count(*) FROM host_profiles")).rows[0].count,
    ),
  ).toBe(0);
  await api
    .get("/me/host-application")
    .set("Authorization", auth)
    .expect(200, { application: saved });
  await api
    .put("/me/host-application")
    .set("Authorization", auth)
    .send({ ...draft, step: 3 })
    .expect(422);
  await api
    .put("/me/host-application")
    .set("Authorization", auth)
    .send({ details, step: 3 })
    .expect(200);
  await api
    .post("/me/host-application/submit")
    .set("Authorization", auth)
    .send({ details, acceptTerms: false, acceptCharter: true })
    .expect(422);
  const submit = () =>
    api
      .post("/me/host-application/submit")
      .set("Authorization", auth)
      .send({ details, acceptTerms: true, acceptCharter: true });
  const result = await Promise.all([submit(), submit()]);
  expect(result.map((item) => item.status)).toEqual([200, 200]);
  expect(result[0].body.application.submittedAt).toBe(
    result[1].body.application.submittedAt,
  );
  expect(
    Number(
      (
        await pool.query(
          "SELECT count(*) FROM host_profiles WHERE user_id=$1",
          [owner.id],
        )
      ).rows[0].count,
    ),
  ).toBe(1);
  const next = (
    await api.get("/me/profile").set("Authorization", auth).expect(200)
  ).body.profile;
  expect(next).toMatchObject({
    ...profile,
    firstName: details.firstName,
    lastName: details.lastName,
    description: details.description,
    languages: ["français"],
  });
  const other =
    "Bearer " + (await signedIn(api, "application-other@example.org")).access;
  await api
    .get("/me/host-application")
    .set("Authorization", other)
    .expect(200, { application: null });
  const exported = (
    await api.get("/me/export").set("Authorization", auth).expect(200)
  ).body;
  expect(exported.hostApplication).toMatchObject({
    terms_version: "2026-11-30",
    charter_version: "2026-11-30",
    details: { capacity: 4, priceCents: 2550 },
  });
  await api
    .put("/me/host-application")
    .set("Authorization", auth)
    .send({ details: { ...details, iban: "FR76 confidential" }, step: 3 })
    .expect(422);
  await api
    .put("/me/host-application")
    .set("Authorization", auth)
    .send({ details: { ...details, days: ["samedi", "samedi"] }, step: 3 })
    .expect(422);
  const reopened = (
    await api
      .put("/me/host-application")
      .set("Authorization", auth)
      .send({ details, step: 2 })
      .expect(200)
  ).body.application;
  expect(reopened.submittedAt).toBe(null);
  await api
    .delete("/me/account")
    .set("Authorization", auth)
    .send({ confirm: true })
    .expect(204);
  expect(
    Number(
      (
        await pool.query(
          "SELECT count(*) FROM host_applications WHERE user_id=$1",
          [owner.id],
        )
      ).rows[0].count,
    ),
  ).toBe(0);
});

it("returns from Stripe to the application only through a fixed allowlisted destination", async () => {
  const api = client(),
    owner = await signedIn(api, "application-stripe@example.org"),
    auth = "Bearer " + owner.access;
  await api
    .put("/me/profile")
    .set("Authorization", auth)
    .send(profile)
    .expect(200);
  await api
    .post("/me/host-application/submit")
    .set("Authorization", auth)
    .send({ details, acceptTerms: true, acceptCharter: true })
    .expect(200);
  const stripe = new Stripe("sk_test_fixture");
  vi.spyOn(gateway, "testStripe").mockReturnValue(stripe);
  vi.spyOn(stripe.accounts, "create").mockResolvedValue({
    id: "acct_application",
  } as never);
  const links = vi
    .spyOn(stripe.accountLinks, "create")
    .mockResolvedValue({ url: "https://connect.stripe.com/fixture" } as never);
  await api
    .post("/me/host/onboarding")
    .set("Authorization", auth)
    .send({ returnTo: "application" })
    .expect(200, { url: "https://connect.stripe.com/fixture" });
  expect(links.mock.calls[0][0]).toMatchObject({
    return_url: "http://localhost:8080/#/candidature",
    refresh_url: "http://localhost:8080/#/candidature",
  });
  await api
    .post("/me/host/onboarding")
    .set("Authorization", auth)
    .send({ returnTo: "https://example.org" })
    .expect(422);
});
