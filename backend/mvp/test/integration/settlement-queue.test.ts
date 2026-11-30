import { it, expect, vi, afterEach } from "vitest";
import { randomUUID } from "node:crypto";
import Stripe from "stripe";
import { pool } from "../../src/pool.js";
import { client, signedIn } from "../auth-fixture.js";
import { profile } from "../profile-fixture.js";
import {
  processSettlement,
  scheduleHostSettlements,
  scheduleSettlement,
  settlementQueue,
} from "../../src/services/settlement-queue.js";
import * as gateway from "../../src/stripe.js";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

it("processes only the queued settlement, waits until due, and stops before an unrequested bank payout", async () => {
  const send = vi
    .spyOn(settlementQueue, "send")
    .mockResolvedValue({ messageId: "fixture" } as never);
  const api = client();
  const host = await signedIn(api, "queue-host@example.org");
  const auth = "Bearer " + host.access;
  await api
    .put("/me/profile")
    .set("Authorization", auth)
    .send(profile)
    .expect(200);
  await api.post("/me/host").set("Authorization", auth).send({}).expect(201);
  vi.stubEnv("VERCEL", "1");
  const id = randomUUID(),
    other = randomUUID();
  await pool.query(
    "INSERT INTO settlements(booking_id,host_id,cents,next_attempt_at) VALUES($1,$2,1000,now()+interval '48 hours'),($3,$2,500,now())",
    [id, host.id, other],
  );
  await processSettlement(pool, { id });
  expect(send).not.toHaveBeenCalled();
  await pool.query("INSERT INTO connect_accounts VALUES($1,'acct_queue')", [
    host.id,
  ]);
  await scheduleHostSettlements(pool, host.id);
  expect(send).toHaveBeenCalledTimes(2);
  send.mockClear();
  await processSettlement(pool, { id });
  expect(send.mock.calls[0][1]).toEqual({ id });
  expect(send.mock.calls[0][2]).toMatchObject({
    delaySeconds: expect.any(Number),
    retentionSeconds: 604800,
  });
  expect(send.mock.calls[0][2]?.delaySeconds).toBeGreaterThan(47 * 3600);
  const stripe = new Stripe("sk_test_fixture");
  vi.spyOn(gateway, "testStripe").mockReturnValue(stripe);
  vi.spyOn(stripe.accounts, "retrieve").mockResolvedValue({
    capabilities: { transfers: "active" },
    payouts_enabled: true,
  } as never);
  const transfer = vi
    .spyOn(stripe.transfers, "create")
    .mockResolvedValue({ id: "tr_queue" } as never);
  for (let i = 0; i < 2; i++) {
    await pool.query(
      "UPDATE settlements SET next_attempt_at=now() WHERE booking_id=$1",
      [id],
    );
    await processSettlement(pool, { id });
  }
  expect(transfer).toHaveBeenCalledTimes(1);
  expect(transfer.mock.calls[0][0]).toMatchObject({
    amount: 1000,
    transfer_group: id,
  });
  expect(
    (
      await pool.query("SELECT state FROM settlements WHERE booking_id=$1", [
        other,
      ])
    ).rows[0].state,
  ).toBe("pending");
  send.mockClear();
  await processSettlement(pool, { id });
  expect(send).not.toHaveBeenCalled();
  await processSettlement(pool, { id: randomUUID() });
  await expect(processSettlement(pool, { id: "invalid" })).rejects.toThrow();
  vi.stubEnv("VERCEL", "0");
  await scheduleSettlement(id, new Date());
  await scheduleHostSettlements(pool, host.id);
  expect(send).not.toHaveBeenCalled();
});

it("does not consume another user's work and preserves a retry after a transient Stripe failure", async () => {
  vi.spyOn(settlementQueue, "send").mockResolvedValue({
    messageId: "retry",
  } as never);
  const api = client(),
    host = await signedIn(api, "queue-retry@example.org"),
    auth = "Bearer " + host.access;
  await api
    .put("/me/profile")
    .set("Authorization", auth)
    .send(profile)
    .expect(200);
  await api.post("/me/host").set("Authorization", auth).send({}).expect(201);
  vi.stubEnv("VERCEL", "1");
  await pool.query("INSERT INTO connect_accounts VALUES($1,'acct_retry')", [
    host.id,
  ]);
  const id = randomUUID();
  await pool.query(
    "INSERT INTO settlements(booking_id,host_id,cents,attempted_at) VALUES($1,$2,1000,now())",
    [id, host.id],
  );
  const stripe = new Stripe("sk_test_fixture");
  vi.spyOn(gateway, "testStripe").mockReturnValue(stripe);
  const transfer = vi
    .spyOn(stripe.transfers, "create")
    .mockRejectedValueOnce(new Error("network lost"))
    .mockResolvedValue({ id: "tr_recovered" } as never);
  await expect(processSettlement(pool, { id })).rejects.toThrow("network lost");
  expect(
    (
      await pool.query("SELECT state FROM settlements WHERE booking_id=$1", [
        id,
      ])
    ).rows[0].state,
  ).toBe("pending");
  await pool.query(
    "UPDATE settlements SET next_attempt_at=now() WHERE booking_id=$1",
    [id],
  );
  await processSettlement(pool, { id });
  expect(transfer.mock.calls[0]).toEqual(transfer.mock.calls[1]);
});
