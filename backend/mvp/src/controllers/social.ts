import { z } from "zod";
import type { RequestHandler } from "express";
import { SocialRepository } from "../repositories/social.js";
const text = z
  .string()
  .trim()
  .min(1)
  .refine((value) => !value.includes("\0"));

export function socialController(repo: SocialRepository) {
  const conversations: RequestHandler = async (_req, res) => {
    res.json({ items: await repo.conversations(res.locals.identity.user.id) });
  };
  const thread: RequestHandler = async (req, res) => {
    res.json(
      await repo.thread(
        res.locals.identity.user.id,
        z.uuid().parse(req.params.peer),
      ),
    );
  };
  const send: RequestHandler = async (req, res) => {
    const { body } = z
      .object({ body: text.max(4000) })
      .strict()
      .parse(req.body);
    res
      .status(201)
      .json(
        await repo.send(
          res.locals.identity.user.id,
          z.uuid().parse(req.params.peer),
          body,
        ),
      );
  };
  const markRead: RequestHandler = async (req, res) => {
    const { through } = z
      .object({
        through: z
          .string()
          .refine(
            (value) =>
              /^[1-9][0-9]{0,18}$/.test(value) &&
              BigInt(value) <= 9223372036854775807n,
          ),
      })
      .strict()
      .parse(req.body);
    res.json(
      await repo.markRead(
        res.locals.identity.user.id,
        z.uuid().parse(req.params.peer),
        through,
      ),
    );
  };
  const review: RequestHandler = async (req, res) => {
    const p = z
      .object({
        rating: z.number().int().min(1).max(5),
        comment: text.max(1000),
      })
      .strict()
      .parse(req.body);
    res
      .status(201)
      .json(
        await repo.review(
          res.locals.identity.user.id,
          z.uuid().parse(req.params.id),
          p.rating,
          p.comment,
        ),
      );
  };
  const personal: RequestHandler = async (_req, res) => {
    res
      .attachment("platemate.json")
      .json(await repo.personal(res.locals.identity.user.id));
  };
  const erase: RequestHandler = async (req, res) => {
    z.object({ confirm: z.literal(true) })
      .strict()
      .parse(req.body);
    await repo.erase(res.locals.identity.user.id);
    res.clearCookie("refresh", { path: "/auth/refresh" }).sendStatus(204);
  };
  const reviews: RequestHandler = async (req, res) => {
    const { sort, limit, offset, role } = z
      .object({
        role: z.literal("host").optional(),
        sort: z.enum(["recent", "highest", "lowest"]).default("recent"),
        limit: z.coerce.number().int().min(1).max(50).default(20),
        offset: z.coerce.number().int().min(0).default(0),
      })
      .parse(req.query);
    const rows = await repo.reviews(
      z.uuid().parse(req.params.id),
      sort,
      limit + 1,
      offset,
      role,
    );
    res.json({
      items: rows.slice(0, limit),
      nextOffset: rows.length > limit ? offset + limit : null,
    });
  };
  return {
    conversations,
    thread,
    send,
    markRead,
    review,
    personal,
    erase,
    reviews,
  };
}
