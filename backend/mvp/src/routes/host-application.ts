import { Router, type RequestHandler } from "express";
import type pg from "pg";
import { HostApplication } from "../repositories/host-application.js";
import {
  applicationDraft,
  applicationSubmission,
} from "../services/host-application.js";
export function hostApplicationRoutes(db: pg.Pool, auth: RequestHandler) {
  const router = Router(),
    repo = new HostApplication(db);
  router.get("/me/host-application", auth, async (_req, res) =>
    res.json({ application: await repo.get(res.locals.identity.user.id) }),
  );
  router.put("/me/host-application", auth, async (req, res) => {
    const input = applicationDraft.parse(req.body);
    res.json({
      application: await repo.save(
        res.locals.identity.user.id,
        input.details,
        input.step,
      ),
    });
  });
  router.post("/me/host-application/submit", auth, async (req, res) => {
    const input = applicationSubmission.parse(req.body);
    res.json({
      application: await repo.save(
        res.locals.identity.user.id,
        input.details,
        3,
        true,
      ),
    });
  });
  return router;
}
