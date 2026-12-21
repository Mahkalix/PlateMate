import type pg from "pg";
import { completeness, type Profile } from "../services/profile.js";
import { score, compatible } from "../services/scoring.js";
import { mealTagAliases } from "../services/meal-tags.js";
import { ProfileRepository } from "./profile.js";
import {
  hiddenFromPreviewCatalogue,
  previewTables,
} from "../services/preview-tables.js";
export type Filters = {
  language?: string;
  ambience?: string;
  diet?: string;
  kind?: string;
  city?: string;
  date?: string;
  cuisine?: string;
};
export class ExplorerRepository {
  constructor(private db: pg.Pool) {}
  async candidates(
    userId: string | null,
    filters: Filters,
    detail?: { host: string; context: string },
  ) {
    const viewer: Profile | null = userId
      ? await new ProfileRepository(this.db).get(userId)
      : null;
    if (userId && !viewer) return [];
    const { rows } = await this.db.query(
      `WITH host_stats AS (
         SELECT h.host_id,count(r.rating)::int AS review_count,avg(r.rating)::float AS average_rating,
           count(DISTINCT s.id)::int AS meals_hosted,sum(b.party_size)::int AS guests_welcomed,
           jsonb_strip_nulls(jsonb_build_object(
             'cuisine', avg((r.details->>'cuisine')::int),
             'welcome', avg((r.details->>'welcome')::int),
             'ambience', avg((r.details->>'ambience')::int),
             'accuracy', avg((r.details->>'accuracy')::int)
           )) AS review_averages
         FROM contexts h JOIN context_slots s ON s.context_id=h.id
         JOIN bookings b ON b.slot_id=s.id AND b.status='completed'
         LEFT JOIN reviews r ON r.booking_id=b.id AND r.subject_id=h.host_id AND r.author_id=b.guest_id
         WHERE ($6::uuid IS NULL OR h.host_id=$6)
         GROUP BY h.host_id
       )
       SELECT c.id,c.host_id,c.title,c.kind,c.ambience,c.safe_for,c.supported_diets,c.languages,c.themes,c.contribution_cents,
         CASE WHEN $7::uuid IS NOT NULL THEN c.details ELSE c.details-'cover'-'menu' END AS meal_details,
         (c.details->>'cover') IS NOT NULL AS has_cover,p.details,p.is_verified,
         coalesce(stats.review_count,0) AS review_count,stats.average_rating,stats.review_averages,
         coalesce(stats.guests_welcomed,0) AS guests_welcomed,coalesce(stats.meals_hosted,0) AS meals_hosted
       FROM contexts c JOIN profiles p ON p.user_id=c.host_id
       LEFT JOIN host_stats stats ON stats.host_id=c.host_id
       WHERE ($1::uuid IS NULL OR c.host_id<>$1)
         AND ($2::text[] IS NULL OR c.languages && $2::text[])
         AND ($3::text IS NULL OR c.ambience=$3)
         AND ($4::text[] IS NULL OR c.supported_diets && $4::text[])
         AND ($5::text IS NULL OR c.kind=$5)
         AND ($6::uuid IS NULL OR c.host_id=$6)
         AND ($7::uuid IS NULL OR c.id=$7)
         AND ($8::text IS NULL OR lower(coalesce(nullif(c.details->'address'->>'city',''),p.details->>'city'))=lower($8))
         AND ($9::text IS NULL OR strpos(lower(c.kind || ' ' || c.title),lower($9))>0)
         AND ($10::date IS NULL OR EXISTS (
           SELECT 1 FROM context_slots s WHERE s.context_id=c.id AND (s.starts_at AT TIME ZONE 'Europe/Paris')::date=$10::date
           AND s.starts_at>now() AND s.capacity > coalesce((SELECT sum(b.party_size) FROM bookings b
             WHERE b.slot_id=s.id AND b.status IN ('accepted','completed')),0)))
       ORDER BY c.id`,
      [
        userId,
        filters.language ? mealTagAliases("languages", filters.language) : null,
        filters.ambience,
        filters.diet ? mealTagAliases("diets", filters.diet) : null,
        filters.kind,
        detail?.host,
        detail?.context,
        filters.city,
        filters.cuisine,
        filters.date,
      ],
    );
    const ranked = rows
      .filter(
        (r) =>
          (detail || !hiddenFromPreviewCatalogue(r.id)) &&
          (!viewer ||
            compatible(viewer.allergies, viewer.intolerances, r.safe_for)),
      )
      .map((r) => {
        const p: Profile = r.details;
        const card = {
          hostId: r.host_id,
          contextId: r.id,
          contextTitle: r.title,
          kind: r.kind,
          ambience: r.ambience,
          firstName: p.firstName,
          publicInterests: p.publicInterests || [],
          city: r.meal_details?.address?.city || p.city,
          coverImage: r.has_cover ? `/api/contexts/${r.id}/images/cover` : null,
          isVerified: r.is_verified,
          reviewCount: r.review_count,
          averageRating: r.average_rating,
          completeness: completeness(p),
          score: viewer
            ? score(viewer, {
                languages: r.languages,
                affinities: r.themes,
                diets: r.supported_diets,
              })
            : 0,
        };
        return detail
          ? {
              ...card,
              contributionCents: r.contribution_cents,
              mealDescription: r.meal_details?.description || "",
              menu: (r.meal_details?.menu || []).map(
                (
                  dish: {
                    title: string;
                    description: string;
                    allergens: string[];
                    diets?: string[];
                    course: string;
                    photo: string | null;
                  },
                  index: number,
                ) => ({
                  title: dish.title,
                  description: dish.description,
                  allergens: dish.allergens,
                  diets: dish.diets ?? [],
                  course: dish.course,
                  photo: dish.photo
                    ? `/api/contexts/${r.id}/images/${index}`
                    : null,
                }),
              ),
              houseRules: r.meal_details?.houseRules || [],
              supportedDiets: r.supported_diets,
              reviewAverages: r.review_averages ?? {},
              mealsHosted: r.meals_hosted,
              guestsWelcomed: r.guests_welcomed,
              description: p.description,
              neighborhood: p.neighborhood,
              languages: r.languages,
              themes: r.themes,
              commonInterests: p.publicInterests.filter((i) =>
                viewer?.publicInterests.includes(i),
              ),
            }
          : card;
      })
      .sort((a, b) => b.score - a.score);
    if (viewer && !compatible(viewer.allergies, viewer.intolerances, []))
      return ranked;
    const examples = previewTables(filters, detail);
    if (!examples.length) return ranked;
    // Keep actual meals reachable on the first desktop page during testing.
    return [...examples.slice(0, 4), ...ranked, ...examples.slice(4)];
  }
  async slots(context: string) {
    return (
      await this.db.query(
        `SELECT id,starts_at AS "startsAt",capacity,capacity-coalesce((SELECT sum(party_size)::int FROM bookings WHERE slot_id=context_slots.id AND status IN ('accepted','completed')),0) AS "remainingPlaces" FROM context_slots WHERE context_id=$1 AND starts_at>now() ORDER BY starts_at`,
        [context],
      )
    ).rows;
  }
}
