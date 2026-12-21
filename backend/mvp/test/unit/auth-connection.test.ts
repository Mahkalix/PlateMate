import type pg from "pg";
import { afterEach, expect, it, vi } from "vitest";
import { pool } from "../../src/pool.js";
import { AuthRepository } from "../../src/repositories/auth.js";

afterEach(() => {
  vi.restoreAllMocks();
});

function repository() {
  const query = vi.fn();
  return { query, repo: new AuthRepository({ query } as unknown as pg.Pool) };
}

const disconnect = Object.assign(new Error("synthetic"), {
  code: "ECONNRESET",
});

it("absorbe la déconnexion inactive sans journaliser le client", () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const error = Object.assign(new Error("private"), {
    client: { id: "private" },
  });
  expect(() => pool.emit("error", error, error.client)).not.toThrow();
  expect(log).toHaveBeenCalledWith(
    JSON.stringify({ event: "database_idle_error" }),
  );
});

it.each([
  disconnect,
  new Error("Connection terminated unexpectedly"),
  Object.assign(new Error("starting"), { code: "57P03" }),
])("relit la même session après une déconnexion rapide (%s)", async (error) => {
  const { query, repo } = repository();
  const user = { id: "user" };
  query.mockRejectedValueOnce(error).mockResolvedValueOnce({ rows: [user] });
  await expect(repo.identity("session", "user")).resolves.toBe(user);
  expect(query).toHaveBeenCalledTimes(2);
  expect(query.mock.calls[0]).toEqual([
    expect.stringMatching(/^SELECT /),
    ["session", "user"],
  ]);
  expect(query.mock.calls[1]).toEqual(query.mock.calls[0]);
});

it("arrête la lecture après deux déconnexions", async () => {
  const { query, repo } = repository();
  query.mockRejectedValue(disconnect);
  await expect(repo.identity("session", "user")).rejects.toBe(disconnect);
  expect(query).toHaveBeenCalledTimes(2);
});

it.each([
  new Error("Connection terminated due to connection timeout"),
  Object.assign(new Error("timeout"), { code: "ETIMEDOUT" }),
  Object.assign(new Error("SQL"), { code: "23505" }),
])("ne rejoue pas un délai dépassé ou une erreur SQL (%s)", async (error) => {
  const { query, repo } = repository();
  query.mockRejectedValue(error);
  await expect(repo.identity("session", "user")).rejects.toBe(error);
  expect(query).toHaveBeenCalledTimes(1);
});

it("ne rejoue pas une déconnexion tardive", async () => {
  const { query, repo } = repository();
  const clock = vi.spyOn(performance, "now").mockReturnValue(0);
  query.mockImplementation(async () => {
    clock.mockReturnValue(15000);
    throw disconnect;
  });
  await expect(repo.identity("session", "user")).rejects.toBe(disconnect);
  expect(query).toHaveBeenCalledTimes(1);
});

it("ne rejoue jamais la rotation du jeton de session", async () => {
  const { query, repo } = repository();
  query.mockRejectedValue(disconnect);
  await expect(repo.rotate("old", "new")).rejects.toBe(disconnect);
  expect(query).toHaveBeenCalledTimes(1);
});
