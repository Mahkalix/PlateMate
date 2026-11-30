import type pg from "pg";
import {
  type ApplicationDetails,
  hostTermsVersion,
} from "../services/host-application.js";
import { AuthError } from "../services/auth.js";
export class HostApplication {
  constructor(private db: pg.Pool) {}
  async get(actor: string) {
    return (
      (
        await this.db.query(
          'SELECT details,step,submitted_at AS "submittedAt" FROM host_applications WHERE user_id=$1',
          [actor],
        )
      ).rows[0] ?? null
    );
  }
  async save(
    actor: string,
    details: ApplicationDetails,
    step: number,
    submit = false,
  ) {
    const client = await this.db.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT id FROM users WHERE id=$1 FOR UPDATE", [
        actor,
      ]);
      const previous = (
        await client.query(
          "SELECT details FROM profiles WHERE user_id=$1 FOR UPDATE",
          [actor],
        )
      ).rows[0];
      if (!previous) throw new AuthError(409, "profile_required");
      await client.query(
        `INSERT INTO host_applications(user_id,details,step,submitted_at,terms_version,charter_version)
         VALUES($1,$2,$3,CASE WHEN $4 THEN now() END,CASE WHEN $4 THEN $5 END,CASE WHEN $4 THEN $5 END)
         ON CONFLICT(user_id) DO UPDATE SET details=excluded.details,step=excluded.step,
           submitted_at=CASE WHEN $4 AND host_applications.details=excluded.details THEN coalesce(host_applications.submitted_at,now()) ELSE excluded.submitted_at END,
           terms_version=excluded.terms_version,charter_version=excluded.charter_version,updated_at=now()`,
        [actor, details, step, submit, hostTermsVersion],
      );
      if (submit) {
        const {
          firstName,
          lastName,
          city,
          languages,
          description,
          additionalInformation,
        } = details;
        await client.query(
          "UPDATE profiles SET details=details || $2::jsonb WHERE user_id=$1",
          [actor, { firstName, lastName, city, languages, description }],
        );
        await client.query(
          "INSERT INTO host_profiles(user_id) VALUES($1) ON CONFLICT DO NOTHING",
          [actor],
        );
        await client.query(
          "UPDATE host_profiles SET details=details || $2::jsonb WHERE user_id=$1",
          [actor, { languages, additionalInformation }],
        );
      }
      const application = (
        await client.query(
          'SELECT details,step,submitted_at AS "submittedAt" FROM host_applications WHERE user_id=$1',
          [actor],
        )
      ).rows[0];
      await client.query("COMMIT");
      return application;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
}
