import { Router, type RequestHandler } from "express";
import type pg from "pg";
import { z } from "zod";
import { MealDrafts } from "../repositories/meals.js";
import { mealDraftInput } from "../services/meal.js";
import { AuthError } from "../services/auth.js";

export function mealRoutes(db: pg.Pool, auth: RequestHandler) {
  const router = Router();
  const drafts = new MealDrafts(db);
  router.get("/me/meal-drafts", auth, async (_req, res) => {
    res.json({ items: await drafts.list(res.locals.identity.user.id) });
  });
  router.get("/me/meal-drafts/:id", auth, async (req, res) => {
    res.json(
      await drafts.read(
        res.locals.identity.user.id,
        z.uuid().parse(req.params.id),
      ),
    );
  });
  router.put("/me/meal-drafts/:id", auth, async (req, res) => {
    const input = z
      .object({ revision: z.number().int().min(0), payload: mealDraftInput })
      .strict()
      .parse(req.body);
    res.json(
      await drafts.save(
        res.locals.identity.user.id,
        z.uuid().parse(req.params.id),
        input.payload,
        input.revision,
      ),
    );
  });
  router.post("/me/meal-drafts/:id/publish", auth, async (req, res) => {
    const input = z
      .object({
        revision: z.number().int().min(1),
        slots: z.array(z.unknown()).max(100),
      })
      .strict()
      .parse(req.body);
    res
      .status(201)
      .json(
        await drafts.publish(
          res.locals.identity.user.id,
          z.uuid().parse(req.params.id),
          input.revision,
          input.slots,
        ),
      );
  });
  return router;
}

export function mealImageRoutes(db: pg.Pool) {
  const router = Router();
  router.get("/contexts/:id/images/:image", async (req, res) => {
    const id = z.uuid().parse(req.params.id);
    const image = z
      .union([z.literal("cover"), z.coerce.number().int().min(0).max(5)])
      .parse(req.params.image);
    const row = (
      await db.query("SELECT details FROM contexts WHERE id=$1", [id])
    ).rows[0];
    const data =
      image === "cover"
        ? row?.details.cover
        : row?.details.menu?.[image]?.photo;
    if (typeof data !== "string" || !data.startsWith("data:image/jpeg;base64,"))
      throw new AuthError(404, "not_found");
    res
      .set({
        "Content-Type": "image/jpeg",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "public, max-age=3600",
      })
      .send(Buffer.from(data.split(",")[1], "base64"));
  });
  return router;
}
