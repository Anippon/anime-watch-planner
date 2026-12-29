import type { LiveCtx } from "./schedule";
import type { Series, UserState } from "./types";
import { pendingItems } from "./schedule";

export const RATING_CATEGORIES = [
  ["general", "General"],
  ["animation", "Animación"],
  ["direction", "Dirección"],
  ["script", "Guion"],
  ["characters", "Personajes"],
  ["ost", "OST"],
  ["voice", "Actuación vocal"],
] as const;

export type RatingCategory = (typeof RATING_CATEGORIES)[number][0];
export type RatingTarget = "series" | "season" | "episode" | "song";

export interface RatingEntry {
  score: number;
  note?: string;
  updatedAt: number;
  categories?: Partial<Record<RatingCategory, number>>;
}

export type RatingMap = Record<string, RatingEntry>;

export function ratingKey(target: RatingTarget, id: string, category: RatingCategory = "general") {
  return `${target}:${id}:${category}`;
}

export function episodeRatingKey(workId: string, episode: number) {
  return `episode:${workId}:${episode}:general`;
}

export function normalizeScore(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const score = Math.round(value * 2) / 2;
  return score >= 0 && score <= 10 ? score : null;
}

export function readRating(state: UserState | null | undefined, target: RatingTarget, id: string, category: RatingCategory = "general") {
  const raw = state?.ratings?.[ratingKey(target, id, category)];
  return raw ? normalizeScore(raw.score) : null;
}

export function readEpisodeRating(state: UserState | null | undefined, workId: string, episode: number) {
  const raw = state?.ratings?.[episodeRatingKey(workId, episode)];
  return raw ? normalizeScore(raw.score) : null;
}

export function writeRating(state: UserState, target: RatingTarget, id: string, score: number, category: RatingCategory = "general", note?: string): UserState {
  const normalized = normalizeScore(score);
  if (normalized == null || normalized === 0) return state;
  const key = ratingKey(target, id, category);
  return {
    ...state,
    ratings: {
      ...(state.ratings ?? {}),
      [key]: { ...(state.ratings?.[key] ?? {}), score: normalized, note: note ?? state.ratings?.[key]?.note, updatedAt: Date.now() },
    },
  };
}

export function removeRating(state: UserState, target: RatingTarget, id: string, category: RatingCategory = "general"): UserState {
  const ratings = { ...(state.ratings ?? {}) };
  delete ratings[ratingKey(target, id, category)];
  return { ...state, ratings };
}

export function removeEpisodeRating(state: UserState, workId: string, episode: number): UserState {
  const ratings = { ...(state.ratings ?? {}) };
  delete ratings[episodeRatingKey(workId, episode)];
  return { ...state, ratings };
}

export function scoreColor(score: number | null | undefined): string {
  if (score == null || score <= 0) return "#9ca3af";
  if (score < 5) return "#ef4444";
  if (score < 7) return "#f59e0b";
  if (score < 8) return "#eab308";
  if (score < 9) return "#22c55e";
  if (score < 9.5) return "#16a34a";
  return "#15803d";
}

export function personalRank(state: UserState, ctx: LiveCtx): Series[] {
  return [...state.series]
    .filter((s) => s.status !== "descartado" && readRating(state, "series", s.id) != null)
    .sort((a, b) => {
      const score = (s: Series) => readRating(state, "series", s.id) ?? -1;
      const byScore = score(b) - score(a);
      if (byScore) return byScore;
      const hype = (s: Series) => ctx.mal[s.malId ?? ctx.live[s.anilistId ?? 0]?.malId ?? -1]?.members ?? s.hype;
      return hype(b) - hype(a);
    });
}

export interface CatchUpItem {
  series: Series;
  watched: number;
  expected: number;
  overdue: number;
}

export function catchUpItems(state: UserState, today: string, ctx: LiveCtx): CatchUpItem[] {
  const pending = pendingItems(state, today, ctx);
  const counts = new Map<string, number>();
  for (const p of pending) counts.set(p.series.id, (counts.get(p.series.id) ?? 0) + 1);
  return state.series
    .filter((s) => s.status === "plan" && (counts.get(s.id) ?? 0) > 0)
    .map((series) => {
      const watched = (state.watched[series.id] ?? []).length;
      return { series, watched, expected: watched + (counts.get(series.id) ?? 0), overdue: counts.get(series.id) ?? 0 };
    })
    .sort((a, b) => b.overdue - a.overdue);
}

