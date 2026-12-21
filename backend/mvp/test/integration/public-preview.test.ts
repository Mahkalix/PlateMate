import { afterEach, expect, it, vi } from "vitest";
import request from "supertest";
import { createApp } from "../../src/app.js";
import { pool } from "../../src/pool.js";

const origin = "https://stable.example";
function preview() {
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("VERCEL_GIT_COMMIT_REF", "fix/example");
  vi.stubEnv("PREVIEW_AUTH_ORIGIN", origin);
  vi.stubEnv("JWT_SECRET", undefined);
  vi.stubEnv("AUTH0_CLIENT_SECRET", undefined);
}
afterEach(() => vi.unstubAllEnvs());

it("serves the public catalogue without opening private routes on PR previews", async () => {
  preview();
  const api = request(createApp(pool));
  await api
    .get("/health")
    .expect(200, { status: "ready", mode: "public-preview" });
  const { body } = await api.get("/public/explorer").expect(200);
  expect(body).toMatchObject({ total: 8, nextOffset: null });
  expect(body.items).toHaveLength(8);
  for (const item of body.items) {
    expect(item.demo).toBe(true);
    expect(Object.keys(item).sort()).toEqual([
      "ambience",
      "city",
      "contextId",
      "contextTitle",
      "coverImage",
      "demo",
      "firstName",
      "hostId",
      "kind",
      "portrait",
      "publicInterests",
      "score",
    ]);
  }
  const first = body.items[0];
  await api
    .get(`/profiles/${first.hostId}/contexts/${first.contextId}`)
    .expect(404);
  await api
    .get("/public/explorer?city=inconnue")
    .expect(200, { items: [], total: 0, nextOffset: null });
  await api.get("/contexts/invalid/images/cover").expect(422);
  await api.post("/auth/refresh").set("Cookie", "refresh=unused").expect(401);
  await api.get("/me").set("Authorization", "Bearer unused").expect(404);
  await api.get("/auth/callback").expect(404);
  await api.post("/bookings").expect(404);
  await api.post("/stripe/webhook").expect(404);
  await api.post("/stripe/connect/webhook").expect(404);
  for (const path of ["/auth/login", "/auth/register"]) {
    const res = await api
      .get(path + "?next=ignored")
      .set("Host", "other.example")
      .expect(303)
      .expect("Location", origin + path)
      .expect("Cache-Control", "no-store");
    expect(res.headers["set-cookie"]).toBeUndefined();
  }
});

it.each([
  ["VERCEL_ENV", "production"],
  ["VERCEL_GIT_COMMIT_REF", "main"],
  ["VERCEL_GIT_COMMIT_REF", undefined],
  ["PREVIEW_AUTH_ORIGIN", undefined],
  ["PREVIEW_AUTH_ORIGIN", "http://stable.example"],
  ["PREVIEW_AUTH_ORIGIN", "https://stable.example/other"],
  ["AUTH0_CLIENT_SECRET", "partial-config"],
  ["JWT_SECRET", "too-short"],
] as const)(
  "rejects an invalid or incomplete configuration (%s = %s)",
  (key, value) => {
    preview();
    vi.stubEnv(key, value);
    expect(() => createApp(pool)).toThrow(/JWT_SECRET|PREVIEW_AUTH_ORIGIN/);
  },
);

it("keeps configured previews authenticated", async () => {
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("VERCEL_GIT_COMMIT_REF", "main");
  vi.stubEnv("PREVIEW_AUTH_ORIGIN", origin);
  const api = request(createApp(pool));
  await api.get("/health").expect(200, { status: "ready" });
  await api.get("/me").expect(401);
  await api.get("/auth/login").expect(302);
});
