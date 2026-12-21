import { stripeWebhook } from "./routes/wallet.js";
import express, { type ErrorRequestHandler } from "express";
import type pg from "pg";
import { isTransientConnectionError, pool } from "./pool.js";
import { authRoutes } from "./routes/auth.js";
import { previewAuthOrigin } from "./config.js";
import { AuthError } from "./services/auth.js";
import { ZodError } from "zod";
export function createApp(db: pg.Pool) {
  const app = express();
  const loginOrigin = previewAuthOrigin(process.env);
  app.disable("x-powered-by");
  app.use((req, res, next) => {
    res.on("finish", () =>
      console.info(
        JSON.stringify({ method: req.method, status: res.statusCode }),
      ),
    );
    next();
  });
  if (!loginOrigin) {
    for (const [path, connect] of [
      ["/stripe/webhook", false],
      ["/stripe/connect/webhook", true],
    ] as const)
      app.post(
        path,
        express.raw({ type: "application/json", limit: "256kb" }),
        stripeWebhook(db, connect),
      );
  }
  app.use(["/me/contexts", "/me/meal-drafts"], express.json({ limit: "3mb" }));
  app.use(express.json({ limit: "16kb" }));
  app.get("/health", async (_req, res) => {
    try {
      await db.query("SELECT 1");
      res.json(
        loginOrigin
          ? { status: "ready", mode: "public-preview" }
          : { status: "ready" },
      );
    } catch {
      res.status(503).json({ error: "database_unavailable" });
    }
  });
  app.use(authRoutes(db, loginOrigin));
  app.use((_req, res) => {
    res.status(404).json({ error: "not_found" });
  });
  const errors: ErrorRequestHandler = (err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (err instanceof AuthError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    if (err instanceof ZodError) {
      res.status(422).json({ error: "invalid_input" });
      return;
    }
    if (err.type === "entity.parse.failed")
      res.status(400).json({ error: "invalid_json" });
    else if (err.type === "entity.too.large")
      res.status(413).json({ error: "too_large" });
    else {
      if (req.path === "/me/profile") {
        // Never log the body, the SQL detail or the raw exception message.
        const timeout =
          err.message === "Connection terminated due to connection timeout" ||
          err.message === "timeout exceeded when trying to connect" ||
          err.code === "ETIMEDOUT";
        const code = timeout
          ? "connection_timeout"
          : err.message === "Connection terminated unexpectedly"
            ? "connection_lost"
            : typeof err.code === "string" &&
                /^(?:[0-9A-Z]{5}|ECONNRESET|ECONNREFUSED|ETIMEDOUT|ENOTFOUND|EPIPE|EAI_AGAIN)$/.test(
                  err.code,
                )
              ? err.code
              : "unknown";
        console.error(
          JSON.stringify({
            event: "profile_error",
            method: req.method,
            stage: res.locals.identity ? "profile" : "before_profile",
            code,
          }),
        );
        if (timeout || isTransientConnectionError(err)) {
          res.status(503).json({ error: "profile_unavailable" });
          return;
        }
      }
      res.status(500).json({ error: "internal_error" });
    }
  };
  app.use(errors);
  return app;
}
export const app = createApp(pool);
