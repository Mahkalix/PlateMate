import { it, expect, vi, afterEach } from "vitest";
import { randomUUID } from "node:crypto";
import Stripe from "stripe";
import { client, signedIn } from "../auth-fixture.js";
import { profile } from "../profile-fixture.js";
import { pool } from "../../src/pool.js";
import { settleNext } from "../../src/repositories/settlements.js";
import * as gateway from "../../src/stripe.js";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

async function fixture() {
  const api = client();
  const host = await signedIn(api, "group-host@example.org");
  const auth = "Bearer " + host.access;
  await api
    .put("/me/profile")
    .set("Authorization", auth)
    .send(profile)
    .expect(200);
  await api.post("/me/host").set("Authorization", auth).send({}).expect(201);
  await pool.query("INSERT INTO connect_accounts VALUES($1,'acct_group')", [
    host.id,
  ]);
  const stripe = new Stripe("sk_test_fixture");
  vi.spyOn(gateway, "testStripe").mockReturnValue(stripe);
  vi.spyOn(stripe.accounts, "retrieve").mockResolvedValue({
    payouts_enabled: true,
    capabilities: { transfers: "active" },
  } as never);
  vi.spyOn(stripe.balance, "retrieve").mockResolvedValue({
    available: [{ currency: "eur", amount: 1000 }],
  } as never);
  vi.spyOn(stripe.payouts, "retrieve").mockResolvedValue({
    status: "pending",
  } as never);
  const payout = vi
    .spyOn(stripe.payouts, "create")
    .mockResolvedValue({ id: "po_group" } as never);
  async function add(cents = 85) {
    const id = randomUUID();
    await pool.query(
      "INSERT INTO settlements(booking_id,host_id,cents,state) VALUES($1,$2,$3,'transferred')",
      [id, host.id, cents],
    );
    return id;
  }
  const request = () => api.post("/me/host/payouts").set("Authorization", auth);
  const due = () =>
    pool.query(
      "UPDATE settlements SET next_attempt_at=now() WHERE host_id=$1",
      [host.id],
    );
  const rows = async () =>
    (
      await pool.query(
        "SELECT * FROM settlements WHERE host_id=$1 ORDER BY booking_id",
        [host.id],
      )
    ).rows;
  vi.stubEnv("STRIPE_CONNECT_WEBHOOK_SECRET", "whsec_group");
  async function deliver(
    type: string,
    account = "acct_group",
    payoutId = "po_group",
  ) {
    const payload = JSON.stringify({
      type,
      livemode: false,
      account,
      data: { object: { id: payoutId } },
    });
    await api
      .post("/stripe/connect/webhook")
      .set("Content-Type", "application/json")
      .set(
        "Stripe-Signature",
        stripe.webhooks.generateTestHeaderString({
          payload,
          secret: "whsec_group",
        }),
      )
      .send(payload)
      .expect(200);
  }
  return { api, host, auth, stripe, payout, add, request, due, rows, deliver };
}

it("keeps sub-minimum earnings available and groups them into one payout with concurrent requests and workers", async () => {
  const f = await fixture();
  const first = await f.add();
  await f.request().expect(409, { error: "payout_minimum" });
  expect((await f.rows())[0]).toMatchObject({
    payout_requested: false,
    payout_group_id: null,
  });
  const second = await f.add();
  const responses = await Promise.all([f.request(), f.request()]);
  expect(
    responses.map((r) => r.body.queuedCents).sort((a, b) => a - b),
  ).toEqual([0, 170]);
  const group = (await f.rows())[0].payout_group_id;
  expect((await f.rows()).every((r) => r.payout_group_id === group)).toBe(true);
  await Promise.all([settleNext(pool, first), settleNext(pool, second)]);
  await f.due();
  await Promise.all([settleNext(pool, first), settleNext(pool, second)]);
  expect(f.payout).toHaveBeenCalledTimes(1);
  expect(f.payout.mock.calls[0]).toEqual([
    { amount: 170, currency: "eur", metadata: { payoutGroupId: group } },
    { stripeAccount: "acct_group", idempotencyKey: "payout-group-" + group },
  ]);
  expect(
    (await f.rows()).every(
      (r) => r.state === "processing" && r.payout_id === "po_group",
    ),
  ).toBe(true);
  await f.deliver("payout.paid", "acct_other");
  expect((await f.rows()).every((r) => r.state === "processing")).toBe(true);
  await f.deliver("payout.paid");
  await f.deliver("payout.paid");
  expect((await f.rows()).every((r) => r.state === "paid")).toBe(true);
  await f.request().expect(202, { queuedCents: 0 });
  expect(f.payout).toHaveBeenCalledTimes(1);
});

it.each(["payout.failed", "payout.canceled", "poll-canceled"])(
  "allows a single manual retry after %s without repeating transfers",
  async (outcome) => {
    const f = await fixture();
    const first = await f.add();
    const second = await f.add();
    const transfer = vi
      .spyOn(f.stripe.transfers, "create")
      .mockRejectedValue(new Error("unexpected transfer"));
    await pool.query(
      "UPDATE settlements SET transfer_id='tr_' || booking_id::text WHERE host_id=$1",
      [f.host.id],
    );
    await f.request().expect(202, { queuedCents: 170 });
    await settleNext(pool, first);
    await f.due();
    await settleNext(pool, first);
    if (outcome === "poll-canceled") {
      vi.mocked(f.stripe.payouts.retrieve).mockResolvedValue({
        status: "canceled",
      } as never);
      await f.due();
      await settleNext(pool, first);
      await settleNext(pool, second);
    } else {
      if (outcome === "payout.failed") await f.deliver("payout.paid");
      await f.deliver(outcome);
    }
    await f.due();
    await settleNext(pool, first);
    expect((await f.rows()).every((r) => r.state === "failed")).toBe(true);
    expect(f.payout).toHaveBeenCalledTimes(1);
    vi.mocked(f.stripe.balance.retrieve).mockResolvedValueOnce({
      available: [{ currency: "eur", amount: 0 }],
    } as never);
    await f.request().expect(202, { queuedCents: 0 });
    const status = await f.api
      .get("/me/host/payout-account")
      .set("Authorization", f.auth)
      .expect(200);
    expect(status.body.availableCents).toBe(170);
    await f.request().expect(202, { queuedCents: 170 });
    await f.request().expect(202, { queuedCents: 0 });
    f.payout.mockResolvedValueOnce({ id: "po_retry" } as never);
    await settleNext(pool, first);
    await f.due();
    await settleNext(pool, first);
    expect(f.payout).toHaveBeenCalledTimes(2);
    expect(f.payout.mock.calls[1][1]?.idempotencyKey).not.toBe(
      f.payout.mock.calls[0][1]?.idempotencyKey,
    );
    await f.deliver("payout.failed");
    await f.deliver("payout.paid");
    expect(
      (await f.rows()).every(
        (r) =>
          r.state === "processing" &&
          r.payout_id === "po_retry" &&
          r.transfer_id === "tr_" + r.booking_id,
      ),
    ).toBe(true);
    await f.deliver("payout.paid", "acct_group", "po_retry");
    expect((await f.rows()).every((r) => r.state === "paid")).toBe(true);
    expect(transfer).not.toHaveBeenCalled();
  },
);

it.each(["insufficient", "network", "provider"])(
  "recovers transfers after %s while preserving idempotency after uncertain outcomes",
  async (failure) => {
    const f = await fixture();
    const id = await f.add(100);
    await pool.query(
      "UPDATE settlements SET state='pending',attempted_at=now() WHERE booking_id=$1",
      [id],
    );
    const error =
      failure === "insufficient"
        ? new Stripe.errors.StripeInvalidRequestError({
            type: "invalid_request_error",
            statusCode: 400,
            code: "balance_insufficient",
            message: "unavailable funds",
          })
        : failure === "provider"
          ? new Stripe.errors.StripeAPIError({
              type: "api_error",
              statusCode: 500,
              message: "provider unavailable",
            })
          : new Stripe.errors.StripeConnectionError({
              type: "api_error",
              message: "network lost",
            });
    const transfer = vi
      .spyOn(f.stripe.transfers, "create")
      .mockRejectedValueOnce(error)
      .mockResolvedValue({ id: "tr_recovered" } as never);
    if (failure === "insufficient") await settleNext(pool, id);
    else await expect(settleNext(pool, id)).rejects.toThrow();
    expect((await f.rows())[0].transfer_attempt_id !== null).toBe(
      failure === "insufficient",
    );
    await f.due();
    await settleNext(pool, id);
    if (failure === "insufficient") {
      await f.due();
      await settleNext(pool, id);
    }
    const first = transfer.mock.calls[0][1]?.idempotencyKey;
    const second = transfer.mock.calls[1][1]?.idempotencyKey;
    expect(first).toBe("transfer-" + id);
    expect(first === second).toBe(failure !== "insufficient");
    expect((await f.rows())[0]).toMatchObject({
      state: "transferred",
      transfer_id: "tr_recovered",
    });
  },
);

it("waits for account readiness and the full grouped balance before starting a payout", async () => {
  const f = await fixture();
  const id = await f.add();
  await f.add(100);
  await f.request().expect(202, { queuedCents: 185 });
  vi.mocked(f.stripe.accounts.retrieve).mockResolvedValueOnce({
    payouts_enabled: false,
  } as never);
  await settleNext(pool, id);
  expect((await f.rows()).every((r) => !r.attempted_at)).toBe(true);
  vi.mocked(f.stripe.balance.retrieve).mockResolvedValueOnce({
    available: [{ currency: "eur", amount: 100 }],
  } as never);
  await f.due();
  await settleNext(pool, id);
  expect((await f.rows()).every((r) => !r.attempted_at)).toBe(true);
  expect(f.payout).not.toHaveBeenCalled();
  await f.due();
  await settleNext(pool, id);
  expect((await f.rows()).every((r) => r.attempted_at)).toBe(true);
});

it("serializes a new request with an in-flight grouped payout without deadlocks or reserving spent funds", async () => {
  const f = await fixture();
  const id = await f.add();
  await f.add();
  await f.request().expect(202, { queuedCents: 170 });
  await settleNext(pool, id);
  await f.add();
  await f.due();
  let release!: (value: never) => void;
  f.payout.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        release = resolve;
      }),
  );
  const worker = settleNext(pool, id);
  await vi.waitFor(() => expect(f.payout).toHaveBeenCalledTimes(1));
  const request = f.request();
  vi.mocked(f.stripe.balance.retrieve).mockResolvedValue({
    available: [{ currency: "eur", amount: 0 }],
  } as never);
  release({ id: "po_group" } as never);
  const [, response] = await Promise.all([worker, request]);
  expect(response.status).toBe(202);
  expect(response.body.queuedCents).toBe(0);
  expect((await f.rows()).filter((r) => r.payout_requested)).toHaveLength(2);
});

it("retries an uncertain grouped payout with the identical amount and key", async () => {
  const f = await fixture();
  const id = await f.add();
  await f.add(100);
  await f.request().expect(202, { queuedCents: 185 });
  await settleNext(pool, id);
  f.payout.mockRejectedValueOnce(new Error("response lost"));
  await f.due();
  await expect(settleNext(pool, id)).rejects.toThrow("response lost");
  expect(
    (await f.rows()).every(
      (r) => r.payout_requested && r.state === "transferred" && r.attempted_at,
    ),
  ).toBe(true);
  await f.due();
  await settleNext(pool, id);
  expect(f.payout.mock.calls[0]).toEqual(f.payout.mock.calls[1]);
  expect(f.payout.mock.calls[1][0]).toMatchObject({ amount: 185 });
});

it.each(["amount_too_small", "balance_insufficient", "network"])(
  "only a definitive payout rejection releases legacy funds (%s)",
  async (failure) => {
    const definitive = failure !== "network";
    const f = await fixture();
    const id = await f.add();
    await pool.query(
      "UPDATE settlements SET payout_requested=true,attempted_at=now() WHERE booking_id=$1",
      [id],
    );
    f.payout.mockRejectedValueOnce(
      definitive
        ? new Stripe.errors.StripeInvalidRequestError({
            type: "invalid_request_error",
            code: failure,
            statusCode: 400,
            message: "minimum",
          })
        : new Stripe.errors.StripeConnectionError({
            type: "api_error",
            message: "network lost",
          }),
    );
    if (definitive) {
      await settleNext(pool, id);
      expect((await f.rows())[0]).toMatchObject({
        state: "transferred",
        payout_requested: false,
        attempted_at: null,
        payout_group_id: null,
      });
      await f.request().expect(409, { error: "payout_minimum" });
    } else {
      await expect(settleNext(pool, id)).rejects.toThrow("network lost");
      expect((await f.rows())[0]).toMatchObject({
        state: "transferred",
        payout_requested: true,
      });
      expect((await f.rows())[0].attempted_at).not.toBeNull();
    }
    expect(f.payout.mock.calls[0][1]).toMatchObject({
      idempotencyKey: "payout-" + id,
    });
  },
);
