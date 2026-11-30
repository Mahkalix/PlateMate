import type pg from "pg";
import type { z } from "zod";
import { mealInput } from "../services/meal.js";
import { AuthError } from "../services/auth.js";

export async function insertMeal(
  db: Pick<pg.PoolClient, "query">,
  host: string,
  meal: z.infer<typeof mealInput>,
  draftId: string | null = null,
) {
  const result = await db.query(
    `WITH ctx AS (
      INSERT INTO contexts(host_id,title,kind,ambience,safe_for,supported_diets,languages,themes,contribution_cents,details,source_draft_id)
      SELECT user_id,$2,$3,$4,$5,$6,$8,$9,$10,$11,$12 FROM host_profiles WHERE user_id=$1 RETURNING id
    ), slots AS (
      INSERT INTO context_slots(context_id,starts_at,capacity)
      SELECT ctx.id,s."startsAt",s.capacity FROM ctx CROSS JOIN jsonb_to_recordset($7::jsonb) AS s("startsAt" timestamptz,capacity integer)
    ) SELECT id FROM ctx`,
    [
      host,
      meal.title,
      meal.kind,
      meal.ambience,
      meal.safeFor,
      meal.supportedDiets,
      JSON.stringify(meal.slots),
      meal.languages,
      meal.themes,
      meal.contributionCents,
      meal.details || {},
      draftId,
    ],
  );
  if (!result.rowCount) throw new AuthError(403, "host_required");
  return result.rows[0];
}

export class MealDrafts {
  constructor(private db: pg.Pool) {}

  async list(host: string) {
    return (
      await this.db.query(
        "SELECT id,payload->>'title' AS title,revision,updated_at AS \"updatedAt\" FROM meal_drafts WHERE host_id=$1 ORDER BY updated_at DESC,id",
        [host],
      )
    ).rows;
  }

  async read(host: string, id: string) {
    const result = await this.db.query(
      "SELECT id,payload,revision FROM meal_drafts WHERE host_id=$1 AND id=$2",
      [host, id],
    );
    if (!result.rowCount) throw new AuthError(404, "not_found");
    return result.rows[0];
  }

  async save(host: string, id: string, payload: unknown, revision: number) {
    if (revision === 0) {
      const result = await this.db.query(
        `INSERT INTO meal_drafts(id,host_id,payload)
        SELECT $2,user_id,$3 FROM host_profiles WHERE user_id=$1 ON CONFLICT DO NOTHING RETURNING id,revision`,
        [host, id, payload],
      );
      if (result.rowCount) return result.rows[0];
      if (
        !(
          await this.db.query("SELECT 1 FROM host_profiles WHERE user_id=$1", [
            host,
          ])
        ).rowCount
      )
        throw new AuthError(403, "host_required");
      const existing = await this.db.query(
        "SELECT 1 FROM contexts WHERE host_id=$1 AND source_draft_id=$2",
        [host, id],
      );
      if (existing.rowCount)
        throw new AuthError(409, "draft_already_published");
    } else {
      const result = await this.db.query(
        `UPDATE meal_drafts SET payload=$3,revision=revision+1,updated_at=now()
        WHERE host_id=$1 AND id=$2 AND revision=$4 RETURNING id,revision`,
        [host, id, payload, revision],
      );
      if (result.rowCount) return result.rows[0];
    }
    const existing = await this.db.query(
      "SELECT 1 FROM meal_drafts WHERE host_id=$1 AND id=$2",
      [host, id],
    );
    throw new AuthError(
      existing.rowCount ? 409 : 404,
      existing.rowCount ? "draft_conflict" : "not_found",
    );
  }

  async publish(host: string, id: string, revision: number, slots: unknown) {
    const client = await this.db.connect();
    try {
      await client.query("BEGIN");
      const row = (
        await client.query(
          "SELECT payload,revision FROM meal_drafts WHERE host_id=$1 AND id=$2 FOR UPDATE",
          [host, id],
        )
      ).rows[0];
      if (!row) {
        const existing = (
          await client.query(
            "SELECT id FROM contexts WHERE host_id=$1 AND source_draft_id=$2",
            [host, id],
          )
        ).rows[0];
        if (!existing) throw new AuthError(404, "not_found");
        await client.query("COMMIT");
        return existing;
      }
      if (row.revision !== revision) throw new AuthError(409, "draft_conflict");
      const payload = { ...row.payload };
      delete payload.date;
      delete payload.time;
      delete payload.capacity;
      const meal = mealInput.parse({ ...payload, slots });
      if (
        !meal.details?.description ||
        !meal.details.menu.length ||
        meal.details.menu.some((dish) => !dish.title) ||
        !meal.details.address?.street ||
        !meal.details.address.postalCode ||
        !meal.details.address.city
      )
        throw new AuthError(422, "invalid_input");
      const result = await insertMeal(client, host, meal, id);
      await client.query("DELETE FROM meal_drafts WHERE id=$1", [id]);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
}
