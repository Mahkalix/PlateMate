import type { RequestHandler } from "express";
import { completeness, profileInput } from "../services/profile.js";
import { ProfileRepository } from "../repositories/profile.js";
import { z } from "zod";
export function profileController(repo: ProfileRepository) {
  const read: RequestHandler = async (_req, res) => {
    res.json(await repo.owner(res.locals.identity.user.id));
  };
  const save: RequestHandler = async (req, res) => {
    const profile = await repo.save(
      res.locals.identity.user.id,
      profileInput.parse(req.body),
    );
    res.json({ profile, badges: { completeness: completeness(profile) } });
  };
  const patch: RequestHandler = async (req, res) => {
    const input = z
      .object(profileInput.shape)
      .partial()
      .extend({
        description: z.string().trim().max(400).optional(),
        affinities: profileInput.shape.affinities
          .refine((v) => v.length >= 3)
          .optional(),
      })
      .strict()
      .refine((p) => Object.keys(p).length > 0)
      .parse(req.body);
    const profile = await repo.save(res.locals.identity.user.id, input, true);
    res.json({ profile, badges: { completeness: completeness(profile) } });
  };
  return { read, save, patch };
}
