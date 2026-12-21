import { EventEmitter } from "node:events";
import type pg from "pg";
import { expect, it, vi } from "vitest";
import { ProfileRepository } from "../../src/repositories/profile.js";
import { profile } from "../profile-fixture.js";

const lost = Object.assign(new Error("disconnected"), { code: "ECONNRESET" });

function connection(failAt?: string) {
  const client = Object.assign(new EventEmitter(), {
    release: vi.fn(),
    query: vi.fn(async (sql: string) => {
      if (failAt && sql.startsWith(failAt)) {
        client.emit("error", lost);
        throw lost;
      }
      if (sql === "ROLLBACK") throw new Error("already disconnected");
      return { rows: [] };
    }),
  });
  return client;
}

it("replaces a broken profile lock connection before writing once", async () => {
  const first = connection("SELECT details");
  const second = connection();
  const connect = vi
    .fn()
    .mockResolvedValueOnce(first)
    .mockResolvedValueOnce(second);
  const repo = new ProfileRepository({ connect } as unknown as pg.Pool);
  await expect(repo.save("id", profile)).resolves.toEqual(profile);
  expect(first.release).toHaveBeenCalledWith(true);
  expect(
    second.query.mock.calls.filter(([sql]) => sql.startsWith("INSERT")),
  ).toHaveLength(1);
  expect(second.release).toHaveBeenCalledWith(false);
  expect(second.listenerCount("error")).toBe(0);
});

it.each(["INSERT", "COMMIT"])(
  "never replays a profile after a lost %s response",
  async (step) => {
    const client = connection(step);
    const connect = vi.fn().mockResolvedValue(client);
    const repo = new ProfileRepository({ connect } as unknown as pg.Pool);
    await expect(repo.save("id", profile)).rejects.toBe(lost);
    expect(connect).toHaveBeenCalledTimes(1);
    expect(client.release).toHaveBeenCalledWith(true);
  },
);
