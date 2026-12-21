import type pg from "pg";
import { AuthError } from "../services/auth.js";
export class SocialRepository {
  constructor(private db: pg.Pool) {}
  async conversations(me: string) {
    return (
      await this.db.query(
        `WITH latest AS (SELECT DISTINCT ON (peer) CASE WHEN sender_id=$1 THEN recipient_id ELSE sender_id END AS peer,id,body,created_at FROM messages WHERE $1 IN(sender_id,recipient_id) ORDER BY peer,id DESC) SELECT peer AS "peerId",p.details->>'firstName' AS "firstName",body AS preview,created_at AS "latestAt",EXISTS(SELECT 1 FROM messages m WHERE m.sender_id=peer AND m.recipient_id=$1) AS "hasReceived",EXISTS(SELECT 1 FROM messages m WHERE m.sender_id=$1 AND m.recipient_id=peer) AS "hasSent" FROM latest JOIN profiles p ON p.user_id=peer ORDER BY id DESC`,
        [me],
      )
    ).rows;
  }
  async peer(me: string, id: string) {
    const result = await this.db.query(
      'SELECT details->>\'firstName\' AS "firstName",is_verified AS "isVerified" FROM profiles WHERE user_id=$1 AND user_id<>$2',
      [id, me],
    );
    if (!result.rows[0]) throw new AuthError(404, "not_found");
    return result.rows[0];
  }
  async thread(me: string, peer: string) {
    const profile = await this.peer(me, peer);
    const [messages, meal] = await Promise.all([
      this.db.query(
        'SELECT id,sender_id AS "senderId",created_at AS "createdAt",read_at AS "readAt",body FROM messages WHERE (sender_id=$1 AND recipient_id=$2) OR (sender_id=$2 AND recipient_id=$1) ORDER BY id',
        [me, peer],
      ),
      this.db.query(
        `SELECT b.id AS "bookingId",c.title,s.starts_at AS "startsAt",b.party_size AS "partySize",b.status,b.payment_intent_status AS "paymentStatus",c.contribution_cents*b.party_size AS "amountCents",c.host_id=$1 AS "isHost"
         FROM bookings b JOIN context_slots s ON s.id=b.slot_id JOIN contexts c ON c.id=s.context_id
         WHERE (b.guest_id=$1 AND c.host_id=$2) OR (b.guest_id=$2 AND c.host_id=$1)
         ORDER BY s.starts_at DESC, (b.status IN ('pending','accepted','completed')) DESC,
           (SELECT min(e.id) FROM booking_status_events e WHERE e.booking_id=b.id) DESC NULLS LAST,
           b.id DESC LIMIT 1`,
        [me, peer],
      ),
    ]);
    return { items: messages.rows, peer: profile, meal: meal.rows[0] ?? null };
  }
  async send(me: string, peer: string, body: string) {
    await this.peer(me, peer);
    const r = await this.db.query(
      "INSERT INTO messages(sender_id,recipient_id,body) SELECT user_id,$2,$3 FROM profiles WHERE user_id=$1 RETURNING id",
      [me, peer, body],
    );
    if (!r.rowCount) throw new AuthError(409, "profile_required");
    return r.rows[0];
  }
  async markRead(me: string, peer: string, through: string) {
    await this.peer(me, peer);
    const result = await this.db.query(
      "UPDATE messages SET read_at=now() WHERE recipient_id=$1 AND sender_id=$2 AND id<=$3 AND read_at IS NULL",
      [me, peer, through],
    );
    return { updated: result.rowCount };
  }
  async review(me: string, id: string, rating: number, comment: string) {
    const { rows } = await this.db.query(
      `WITH eligible AS (SELECT b.status,CASE WHEN b.guest_id=$1 THEN c.host_id ELSE b.guest_id END AS subject FROM bookings b JOIN context_slots s ON s.id=b.slot_id JOIN contexts c ON c.id=s.context_id WHERE b.id=$2 AND $1 IN(b.guest_id,c.host_id)), inserted AS (INSERT INTO reviews(booking_id,author_id,subject_id,rating,comment) SELECT $2,$1,subject,$3,$4 FROM eligible WHERE status='completed' ON CONFLICT DO NOTHING RETURNING rating) SELECT status,(SELECT rating FROM inserted) AS rating FROM eligible`,
      [me, id, rating, comment],
    );
    if (!rows.length) throw new AuthError(404, "not_found");
    if (!rows[0].rating)
      throw new AuthError(409, "completed_unique_review_required");
    return { rating, comment };
  }
  async personal(me: string) {
    const personal = (
      await this.db.query(
        `SELECT u.id,u.email,u.created_at AS "createdAt",p.details AS profile,p.consented_at AS "consentedAt",p.is_verified AS "isVerified",
        EXISTS(SELECT 1 FROM host_profiles WHERE user_id=u.id) AS "isHost",
        ARRAY(SELECT to_jsonb(c) || jsonb_build_object('slots',ARRAY(SELECT to_jsonb(s) FROM context_slots s WHERE s.context_id=c.id)) FROM contexts c WHERE c.host_id=u.id) AS contexts,
        ARRAY(SELECT jsonb_build_object('id',d.id,'payload',d.payload,'revision',d.revision,'updatedAt',d.updated_at)
          FROM meal_drafts d WHERE d.host_id=u.id ORDER BY d.updated_at DESC,d.id) AS "mealDrafts",
        ARRAY(SELECT to_jsonb(b) FROM bookings b WHERE b.guest_id=u.id) AS bookings,
        ARRAY(SELECT to_jsonb(e) FROM booking_status_events e WHERE e.actor_id=u.id) AS events,
        ARRAY(SELECT to_jsonb(m) FROM messages m WHERE m.sender_id=u.id) AS messages,
        ARRAY(SELECT to_jsonb(r) FROM reviews r WHERE r.author_id=u.id) AS reviews,
        ARRAY(SELECT jsonb_build_object('kind',w.kind,'cents',w.cents,'reference',w.reference,'createdAt',w.created_at)
          FROM wallet_entries w WHERE w.user_id=u.id ORDER BY w.id DESC) AS "walletEntries",
        ARRAY(SELECT jsonb_build_object('id',t.id,'cents',t.cents,'paymentFlow',t.payment_flow,'createdAt',t.created_at)
          FROM wallet_topups t WHERE t.user_id=u.id ORDER BY t.created_at DESC,t.id) AS "walletTopups",
        ARRAY(SELECT jsonb_build_object('bookingId',s.booking_id,'cents',s.cents,'state',s.state,'payoutRequested',s.payout_requested)
          FROM settlements s WHERE s.host_id=u.id ORDER BY s.booking_id) AS settlements
        FROM users u LEFT JOIN profiles p ON p.user_id=u.id WHERE u.id=$1`,
        [me],
      )
    ).rows[0];
    if (!personal) return personal;
    personal.table =
      (
        await this.db.query(
          "SELECT details FROM host_profiles WHERE user_id=$1",
          [me],
        )
      ).rows[0]?.details ?? null;
    personal.allergyConsents = (
      await this.db.query(
        'SELECT a.booking_id AS "bookingId",a.allergies,a.granted_at AS "grantedAt" FROM booking_allergy_consents a JOIN bookings b ON b.id=a.booking_id WHERE b.guest_id=$1 ORDER BY a.booking_id',
        [me],
      )
    ).rows;
    personal.mealFeedback = (
      await this.db.query(
        'SELECT booking_id AS "bookingId",payload,created_at AS "createdAt" FROM meal_feedback WHERE author_id=$1',
        [me],
      )
    ).rows;
    personal.mealReports = (
      await this.db.query(
        'SELECT slot_id AS "slotId",reason,created_at AS "createdAt" FROM meal_reports WHERE author_id=$1',
        [me],
      )
    ).rows;
    personal.tips = (
      await this.db.query(
        'SELECT booking_id AS "bookingId",cents,created_at AS "createdAt" FROM meal_tips WHERE guest_id=$1',
        [me],
      )
    ).rows;
    personal.hostApplication =
      (
        await this.db.query(
          "SELECT details,step,submitted_at,terms_version,charter_version,updated_at FROM host_applications WHERE user_id=$1",
          [me],
        )
      ).rows[0] ?? null;
    return personal;
  }
  async erase(me: string) {
    const result = await this.db.query(
      `DELETE FROM users WHERE id=$1
      AND NOT EXISTS (SELECT 1 FROM settlements WHERE host_id=$1 AND state<>'paid')
      AND NOT EXISTS (SELECT 1 FROM bookings b JOIN context_slots s ON s.id=b.slot_id
        JOIN contexts c ON c.id=s.context_id WHERE b.status='accepted'
        AND b.payment_intent_status='paid' AND $1 IN (b.guest_id,c.host_id)) RETURNING id`,
      [me],
    );
    if (!result.rowCount)
      throw new AuthError(409, "financial_operation_pending");
  }
  async reviews(
    subject: string,
    sort: string,
    limit: number,
    offset: number,
    role?: "host",
  ) {
    if (
      !(
        await this.db.query("SELECT 1 FROM profiles WHERE user_id=$1", [
          subject,
        ])
      ).rowCount
    )
      throw new AuthError(404, "not_found");
    return (
      await this.db.query(
        `
      SELECT p.details->>'firstName' AS "authorFirstName",r.rating,r.comment,r.created_at AS "createdAt"
      FROM reviews r JOIN profiles p ON p.user_id=r.author_id WHERE r.subject_id=$1
        AND (NOT $5::boolean OR EXISTS (
          SELECT 1 FROM bookings b JOIN context_slots s ON s.id=b.slot_id JOIN contexts c ON c.id=s.context_id
          WHERE b.id=r.booking_id AND b.status='completed' AND b.guest_id=r.author_id AND c.host_id=$1))
      ORDER BY CASE WHEN $2='highest' THEN r.rating END DESC,
        CASE WHEN $2='lowest' THEN r.rating END ASC,
        r.created_at DESC NULLS LAST,r.booking_id,r.author_id LIMIT $3 OFFSET $4`,
        [subject, sort, limit, offset, role === "host"],
      )
    ).rows;
  }
}
