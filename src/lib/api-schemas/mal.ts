import { z } from "zod/v4";

/** Ficha pública de MyAnimeList (API oficial v2), ya normalizada. La nota es la original de MAL, sin ponderar. */
export const MalItem = z.object({
  id: z.number().int(),
  title: z.string(),
  en: z.string().nullable(),
  ja: z.string().nullable(),
  synonyms: z.array(z.string()),
  picture: z.string().nullable(),
  pictures: z.array(z.string()),
  mediaType: z.string().nullable(),
  status: z.string().nullable(),
  episodes: z.number().int().nullable(),
  startDate: z.string().nullable(),
  endDate: z.string().nullable(),
  year: z.number().int().nullable(),
  season: z.string().nullable(),
  synopsis: z.string().nullable(),
  /** Nota original (mean). */
  mean: z.number().nullable(),
  /** Puesto en el ranking por nota. */
  rank: z.number().int().nullable(),
  /** Puesto en el ranking por popularidad (no es una cantidad). */
  popularityRank: z.number().int().nullable(),
  /** Seguidores: usuarios con la obra en su lista. */
  members: z.number().int().nullable(),
  /** Votantes reales de la nota. */
  votes: z.number().int().nullable(),
  genres: z.array(z.string()),
  studios: z.array(z.string()),
  source: z.string().nullable(),
  durationMin: z.number().int().nullable(),
  openings: z.array(z.string()),
  endings: z.array(z.string()),
  related: z.array(z.object({ id: z.number().int(), title: z.string(), relation: z.string(), mediaType: z.string().nullable() })),
});
export type MalItemData = z.infer<typeof MalItem>;

export const MalAnimeInput = z.object({ ids: z.array(z.number().int().positive()).min(1).max(20) });
export const MalAnimeOutput = z.object({ configured: z.boolean(), items: z.array(MalItem), missing: z.array(z.number().int()) });

export const MalListInput = z.object({
  kind: z.string().max(12),
  q: z.string().trim().max(100).optional(),
  ranking: z.string().max(16).optional(),
  year: z.number().int().min(1917).max(2100).optional(),
  season: z.string().max(8).optional(),
  sort: z.string().max(12).optional(),
  offset: z.number().int().min(0).max(5000).optional(),
});
export const MalListOutput = z.object({ configured: z.boolean(), items: z.array(MalItem), more: z.boolean() });
