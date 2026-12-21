import type pg from "pg";
import type { z } from "zod";
import type { feedbackInput } from "../services/feedback.js";
import { AuthError } from "../services/auth.js";
import { prepareCompletion } from "./bookings.js";
import { scheduleSettlement } from "../services/settlement-queue.js";

export class Feedback {
  constructor(private db: pg.Pool) {}
  async guest(actor: string, id: string) {
    const row = (
      await this.db.query(
        `SELECT b.id,b.status,b.party_size AS "partySize",s.id AS "slotId",s.starts_at AS "startsAt",
      (b.status='accepted' AND s.starts_at<=now() AND b.amount_cents>0 AND b.payment_intent_status<>'paid') AS "paymentRequired",
      c.title,c.host_id AS "hostId",p.details->>'firstName' AS "hostName",
      r.rating,r.comment,r.details AS criteria,f.payload AS feedback
      FROM bookings b JOIN context_slots s ON s.id=b.slot_id JOIN contexts c ON c.id=s.context_id
      JOIN profiles p ON p.user_id=c.host_id LEFT JOIN reviews r ON r.booking_id=b.id AND r.author_id=$1
      LEFT JOIN meal_feedback f ON f.booking_id=b.id WHERE b.id=$2 AND b.guest_id=$1`,
        [actor, id],
      )
    ).rows[0];
    if (!row) throw new AuthError(404, "not_found");
    row.canReview =
      ["accepted", "completed"].includes(row.status) &&
      !row.paymentRequired &&
      row.startsAt <= new Date() &&
      Date.now() <= row.startsAt.getTime() + 14 * 86400000 &&
      !row.rating;
    return row;
  }
  async host(actor: string, slot: string) {
    const row = (
      await this.db.query(
        `SELECT s.id AS "slotId",s.starts_at AS "startsAt",c.title,
      coalesce(sum(b.party_size) FILTER(WHERE b.status IN ('accepted','completed')),0)::int AS "confirmedGuests",
      coalesce(sum(b.party_size) FILTER(WHERE b.status='completed'),0)::int AS "attendedGuests",
      count(b.id) FILTER(WHERE b.status IN ('accepted','completed'))::int AS reservations,
      count(r.booking_id)::int AS "reviewsReceived",
      coalesce(sum(st.cents),0)::int AS "netCents"
      FROM context_slots s JOIN contexts c ON c.id=s.context_id
      LEFT JOIN bookings b ON b.slot_id=s.id LEFT JOIN reviews r ON r.booking_id=b.id AND r.author_id=b.guest_id
      LEFT JOIN LATERAL (SELECT sum(cents) AS cents FROM settlements st WHERE st.booking_id=b.id OR st.booking_id IN (SELECT id FROM meal_tips WHERE booking_id=b.id)) st ON true WHERE s.id=$2 AND c.host_id=$1 GROUP BY s.id,c.id`,
        [actor, slot],
      )
    ).rows[0];
    if (!row) throw new AuthError(404, "not_found");
    if (row.startsAt > new Date()) throw new AuthError(409, "slot_not_started");
    return row;
  }
  async publish(
    actor: string,
    id: string,
    payload: z.infer<typeof feedbackInput>,
  ) {
    const client = await this.db.connect();
    try {
      await client.query("BEGIN");
      const booking = (
        await client.query(
          `SELECT b.*,s.starts_at,c.host_id FROM bookings b
        JOIN context_slots s ON s.id=b.slot_id JOIN contexts c ON c.id=s.context_id
        WHERE b.id=$2 AND b.guest_id=$1 FOR UPDATE OF s,b`,
          [actor, id],
        )
      ).rows[0];
      if (!booking) throw new AuthError(404, "not_found");
      const existing = (
        await client.query(
          "SELECT payload=$2::jsonb AS same FROM meal_feedback WHERE booking_id=$1",
          [id, payload],
        )
      ).rows[0];
      if (existing) {
        if (!existing.same)
          throw new AuthError(409, "review_already_published");
        await client.query("COMMIT");
        return { id, published: true };
      }
      if (
        !["accepted", "completed"].includes(booking.status) ||
        booking.starts_at > new Date()
      )
        throw new AuthError(409, "meal_not_completed");
      if (Date.now() > booking.starts_at.getTime() + 14 * 86400000)
        throw new AuthError(409, "review_window_closed");
      if (
        (
          await client.query(
            "SELECT 1 FROM reviews WHERE booking_id=$1 AND author_id=$2",
            [id, actor],
          )
        ).rowCount
      )
        throw new AuthError(409, "review_already_published");
      if (booking.status !== "completed") {
        await prepareCompletion(client, booking);
        await client.query(
          "UPDATE bookings SET status='completed' WHERE id=$1",
          [id],
        );
        await client.query(
          "INSERT INTO booking_status_events(booking_id,status,actor_id) VALUES($1,'completed',$2)",
          [id, actor],
        );
      }
      if (payload.tipCents > 0) {
        await client.query(
          "SELECT id FROM users WHERE id=$1 FOR NO KEY UPDATE",
          [actor],
        );
        const balance = Number(
          (
            await client.query(
              "SELECT coalesce(sum(cents),0) AS balance FROM wallet_entries WHERE user_id=$1",
              [actor],
            )
          ).rows[0].balance,
        );
        if (balance < payload.tipCents)
          throw new AuthError(409, "insufficient_balance");
        const tip = (
          await client.query(
            "INSERT INTO meal_tips(booking_id,guest_id,host_id,cents) VALUES($1,$2,$3,$4) RETURNING id",
            [id, actor, booking.host_id, payload.tipCents],
          )
        ).rows[0];
        await client.query(
          "INSERT INTO wallet_entries(user_id,kind,cents,reference) VALUES($1,'tip',$2,$3)",
          [actor, -payload.tipCents, tip.id],
        );
        await client.query(
          "INSERT INTO settlements(booking_id,host_id,cents,next_attempt_at) VALUES($1,$2,$3,greatest(now(),$4::timestamptz+interval '48 hours'))",
          [tip.id, booking.host_id, payload.tipCents, booking.starts_at],
        );
        await scheduleSettlement(
          tip.id,
          new Date(
            Math.max(Date.now(), booking.starts_at.getTime() + 48 * 3600000),
          ),
        );
      }
      await client.query(
        "INSERT INTO reviews(booking_id,author_id,subject_id,rating,comment,details) VALUES($1,$2,$3,$4,$5,$6)",
        [
          id,
          actor,
          booking.host_id,
          payload.rating,
          payload.comment || payload.tags.join(". "),
          { ...payload.criteria, tags: payload.tags },
        ],
      );
      if (payload.privateMessage)
        await client.query(
          "INSERT INTO messages(sender_id,recipient_id,body) VALUES($1,$2,$3)",
          [actor, booking.host_id, payload.privateMessage],
        );
      await client.query(
        "INSERT INTO meal_feedback(booking_id,author_id,payload) VALUES($1,$2,$3)",
        [id, actor, payload],
      );
      await client.query("COMMIT");
      return { id, published: true };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
  async report(actor: string, slot: string, reason: string) {
    const eligible = (
      await this.db.query(
        `SELECT 1 FROM context_slots s JOIN contexts c ON c.id=s.context_id
      WHERE s.id=$2 AND s.starts_at<=now() AND (c.host_id=$1 OR EXISTS(SELECT 1 FROM bookings b WHERE b.slot_id=s.id AND b.guest_id=$1 AND b.status IN ('accepted','completed')))`,
        [actor, slot],
      )
    ).rowCount;
    if (!eligible) throw new AuthError(404, "not_found");
    return (
      await this.db.query(
        "INSERT INTO meal_reports(slot_id,author_id,reason) VALUES($1,$2,$3) ON CONFLICT(slot_id,author_id) DO UPDATE SET reason=excluded.reason RETURNING id",
        [slot, actor, reason],
      )
    ).rows[0];
  }
}
