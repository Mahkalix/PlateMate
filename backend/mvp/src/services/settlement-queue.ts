import { QueueClient } from "@vercel/queue";
import type pg from "pg";
import { z } from "zod";
import { settleNext } from "../repositories/settlements.js";

export const settlementQueue = new QueueClient({ region: "iad1" });
const topic = "platemate-settlements";

export async function scheduleSettlement(id: string, when: Date) {
  if (process.env.VERCEL !== "1") return;
  const delaySeconds = Math.max(
    30,
    Math.min(6 * 86400, Math.ceil((when.getTime() - Date.now()) / 1000)),
  );
  await settlementQueue.send(
    topic,
    { id },
    {
      delaySeconds,
      retentionSeconds: 7 * 86400,
      idempotencyKey: `${id}:${when.toISOString()}`,
    },
  );
}

export async function scheduleHostSettlements(
  db: Pick<pg.Pool, "query">,
  host: string,
) {
  if (process.env.VERCEL !== "1") return;
  const rows = (
    await db.query(
      "SELECT booking_id,next_attempt_at FROM settlements WHERE host_id=$1 AND (state IN ('pending','processing') OR (state='transferred' AND payout_requested))",
      [host],
    )
  ).rows;
  for (const row of rows)
    await scheduleSettlement(row.booking_id, row.next_attempt_at);
}

export async function processSettlement(db: pg.Pool, message: unknown) {
  const { id } = z.object({ id: z.uuid() }).strict().parse(message);
  const read = async () =>
    (
      await db.query(
        "SELECT s.*,a.account,s.next_attempt_at<=now() AS due,(s.attempted_at IS NULL OR s.attempted_at>now()-interval '23 hours') AS fresh FROM settlements s LEFT JOIN connect_accounts a ON a.host_id=s.host_id WHERE s.booking_id=$1",
        [id],
      )
    ).rows[0];
  let row = await read();
  const runnable = () =>
    row &&
    row.account &&
    ["pending", "transferred", "processing"].includes(row.state) &&
    (row.state !== "transferred" || row.payout_requested) &&
    (row.state === "processing" || row.fresh);
  if (!runnable()) return;
  if (row.due) await settleNext(db, id);
  row = await read();
  if (runnable()) await scheduleSettlement(id, row.next_attempt_at);
}
