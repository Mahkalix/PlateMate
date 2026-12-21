import { z } from "zod";
import type { RequestHandler } from "express";
import type pg from "pg";
import { directMealInput } from "../services/meal.js";
import { insertMeal } from "../repositories/meals.js";
export function hostController(db: pg.Pool) {
  const register: RequestHandler = async (req, res) => {
    z.object({})
      .strict()
      .parse(req.body ?? {});
    const result = await db.query(
      "INSERT INTO host_profiles(user_id) SELECT user_id FROM profiles WHERE user_id=$1 ON CONFLICT DO NOTHING RETURNING user_id",
      [res.locals.identity.user.id],
    );
    if (!result.rowCount) {
      res.status(409).json({ error: "profile_required_or_already_host" });
      return;
    }
    res.status(201).json({ hostId: result.rows[0].user_id });
  };
  const publish: RequestHandler = async (req, res) => {
    const p = directMealInput.parse(req.body);
    res.status(201).json(await insertMeal(db, res.locals.identity.user.id, p));
  };
  return { register, publish };
}
