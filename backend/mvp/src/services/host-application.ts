import { z } from "zod";
const label = z.string().trim().min(1).max(80);
export const applicationDetails = z
  .object({
    firstName: label,
    lastName: label,
    city: label,
    languages: z
      .array(label.toLowerCase())
      .min(1)
      .max(24)
      .refine((values) => new Set(values).size === values.length),
    description: z.string().trim().min(100).max(1000),
    capacity: z.number().int().min(1).max(100).nullable(),
    priceCents: z.number().int().min(0).max(100000).nullable(),
    days: z
      .array(
        z.enum([
          "lundi",
          "mardi",
          "mercredi",
          "jeudi",
          "vendredi",
          "samedi",
          "dimanche",
        ]),
      )
      .max(7)
      .refine((values) => new Set(values).size === values.length),
    additionalInformation: z.string().trim().max(1000),
  })
  .strict();
export function practicalComplete(details: z.infer<typeof applicationDetails>) {
  return (
    details.capacity !== null &&
    details.priceCents !== null &&
    details.days.length > 0
  );
}
export const applicationDraft = z
  .object({
    details: applicationDetails,
    step: z.union([z.literal(2), z.literal(3)]),
  })
  .strict()
  .refine((value) => value.step !== 3 || practicalComplete(value.details));
export const applicationSubmission = z
  .object({
    details: applicationDetails,
    acceptTerms: z.literal(true),
    acceptCharter: z.literal(true),
  })
  .strict()
  .refine((value) => practicalComplete(value.details));
export type ApplicationDetails = z.infer<typeof applicationDetails>;
export const hostTermsVersion = "2026-11-30";
