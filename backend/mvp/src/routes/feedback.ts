import { Router, type RequestHandler } from "express";
import type pg from "pg";
import { z } from "zod";
import { Feedback } from "../repositories/feedback.js";
import { feedbackInput } from "../services/feedback.js";

export function feedbackRoutes(db: pg.Pool, auth: RequestHandler) {
  const router = Router();
  const feedback = new Feedback(db);
  router.get("/me/bookings/:id/aftermeal", auth, async (req, res) =>
    res.json(
      await feedback.guest(
        res.locals.identity.user.id,
        z.uuid().parse(req.params.id),
      ),
    ),
  );
  router.get("/me/slots/:id/aftermeal", auth, async (req, res) =>
    res.json(
      await feedback.host(
        res.locals.identity.user.id,
        z.uuid().parse(req.params.id),
      ),
    ),
  );
  router.post("/bookings/:id/feedback", auth, async (req, res) =>
    res
      .status(201)
      .json(
        await feedback.publish(
          res.locals.identity.user.id,
          z.uuid().parse(req.params.id),
          feedbackInput.parse(req.body),
        ),
      ),
  );
  router.post("/me/slots/:id/report", auth, async (req, res) => {
    const { reason } = z
      .object({ reason: z.string().trim().min(10).max(2000) })
      .strict()
      .parse(req.body);
    res
      .status(201)
      .json(
        await feedback.report(
          res.locals.identity.user.id,
          z.uuid().parse(req.params.id),
          reason,
        ),
      );
  });
  return router;
}
