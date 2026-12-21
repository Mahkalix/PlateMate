import { z } from "zod";
const rating = z.number().int().min(1).max(5);
const text = z
  .string()
  .trim()
  .refine((value) => !value.includes("\0"));
export const reportInput = z
  .object({ reason: text.min(10).max(2000) })
  .strict();

export const feedbackInput = z
  .object({
    attendance: z.literal("confirmed"),
    rating,
    criteria: z
      .object({
        cuisine: rating.optional(),
        welcome: rating.optional(),
        ambience: rating.optional(),
        accuracy: rating.optional(),
      })
      .strict()
      .default({}),
    comment: text.max(500).default(""),
    privateMessage: text.max(2000).default(""),
    tags: z
      .array(
        z.enum([
          "Cuisine généreuse",
          "Hôte chaleureux",
          "Belles rencontres",
          "J’ai appris des choses",
          "Lieu agréable",
          "Bien adapté à mon régime",
        ]),
      )
      .max(6)
      .default([]),
    tipCents: z.number().int().min(0).max(100000).default(0),
  })
  .strict()
  .refine((value) => value.comment.length > 0 || value.tags.length > 0);
