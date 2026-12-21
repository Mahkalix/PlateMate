import { z } from "zod";

const tag = z.string().trim().min(1).max(80).toLowerCase();
const tags = z.array(tag).max(24);
const image = z
  .string()
  .max(300000)
  .regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/)
  .refine((value) => {
    const bytes = Buffer.from(value.split(",")[1], "base64");
    return (
      bytes.length >= 4 &&
      bytes[0] === 0xff &&
      bytes[1] === 0xd8 &&
      bytes[2] === 0xff
    );
  })
  .nullable();
export const mealDetails = z
  .object({
    description: z.string().trim().max(2000).default(""),
    cover: image.default(null),
    menu: z
      .array(
        z
          .object({
            id: z.uuid(),
            course: z.enum(["starter", "main", "dessert", "drink"]),
            title: z.string().trim().max(120),
            description: z.string().trim().max(500).default(""),
            allergens: tags.default([]),
            diets: tags.default([]),
            photo: image.default(null),
          })
          .strict(),
      )
      .max(6)
      .default([]),
    address: z
      .object({
        street: z.string().trim().max(200),
        postalCode: z.string().trim().max(20),
        city: z.string().trim().max(80),
        instructions: z.string().trim().max(500).default(""),
      })
      .strict()
      .nullable()
      .default(null),
    houseRules: z
      .array(z.enum(["pets", "smoking", "accessible"]))
      .max(3)
      .default([]),
  })
  .strict();

export const mealInput = z
  .object({
    contributionCents: z.number().int().min(0).max(100000),
    title: z.string().trim().min(1).max(120),
    kind: tag,
    ambience: tag,
    safeFor: tags,
    supportedDiets: tags,
    languages: tags.default([]),
    themes: tags.default([]),
    slots: z
      .array(
        z
          .object({
            startsAt: z.iso
              .datetime({ offset: true })
              .refine((value) => Date.parse(value) > Date.now()),
            capacity: z.number().int().min(1).max(100),
          })
          .strict(),
      )
      .min(1)
      .max(100)
      .refine(
        (slots) =>
          new Set(slots.map((slot) => Date.parse(slot.startsAt))).size ===
          slots.length,
      ),
    details: mealDetails.optional(),
  })
  .strict();

// Only direct creation via POST /me/contexts defaults to a free meal.
export const directMealInput = mealInput.extend({
  contributionCents: mealInput.shape.contributionCents.default(0),
});

// A draft accepts incomplete fields. Publication applies the full mealInput schema.
export const mealDraftInput = mealInput
  .omit({ slots: true, title: true, kind: true, ambience: true })
  .partial()
  .extend({
    title: z.string().trim().max(120).optional(),
    kind: z.string().trim().max(80).optional(),
    ambience: z.string().trim().max(80).optional(),
    date: z.string().max(10).optional(),
    time: z.string().max(5).optional(),
    capacity: z.number().int().min(1).max(100).optional(),
  })
  .strict();
