import { z } from "zod";
const rating = z.number().int().min(1).max(5);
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
    comment: z.string().trim().max(500).default(""),
    privateMessage: z.string().trim().max(2000).default(""),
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
