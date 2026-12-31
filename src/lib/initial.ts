import { normalizeAccountPreferences } from "./account-preferences";
import { connectFilm } from "./franchise";
import { SEED_MOVIES, SEED_SERIES } from "@/data/seed";

import { slug } from "./season";
import { normalizeCatchUp } from "./catchup";
import { normalizeTerritorialLicenses } from "./territorial-licenses";
import { DEFAULT_NOTIFICATION_SETTINGS, DEFAULT_SETTINGS, type Film, type UserState } from "./types";

function isoFromDMY(s: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

export function initialState(): UserState {
  const films: Film[] = SEED_MOVIES.map((m) => connectFilm({
    id: `film-${slug(m.title)}`,
    title: m.title,
    type: "anime",
    studio: m.studio,
    director: m.director,
    notes: m.notes,
    platform: "Cines",
    cover: null,
    releaseDate: isoFromDMY(m.date),
    url: null,
    watched: false,
    date: null,
  }));
  return { version: 1, series: structuredClone(SEED_SERIES), films, watched: {}, settings: { ...DEFAULT_SETTINGS }, lastSeasonCheck: "Invierno 2027" };
}

/** Completa lo que le falte a un estado guardado con una versión anterior. */
export function normalizeState(raw: unknown): UserState {
  const base = initialState();
  if (!raw || typeof raw !== "object" || !Array.isArray((raw as UserState).series)) return base;
  const r = raw as Partial<UserState>;
  return {
    version: 1,
    series: (r.series ?? base.series).map((s) => s.territorialLicenseEvidence === undefined
      ? s
      : { ...s, territorialLicenseEvidence: normalizeTerritorialLicenses(s.territorialLicenseEvidence) }),
    films: Array.isArray(r.films) ? r.films.map(connectFilm) : base.films,
    watched: r.watched ?? {},
    settings: { ...DEFAULT_SETTINGS, ...(r.settings ?? {}) },
    lastSeasonCheck: r.lastSeasonCheck ?? base.lastSeasonCheck,
    // Valoraciones, recordatorios y plan temporal viajan con el calendario: no se descartan al guardar.
    ratings: r.ratings && typeof r.ratings === "object" && !Array.isArray(r.ratings) ? r.ratings : {},
    notificationSettings: { ...DEFAULT_NOTIFICATION_SETTINGS, ...(r.notificationSettings && typeof r.notificationSettings === "object" ? r.notificationSettings : {}) },
    catchUp: normalizeCatchUp(r.catchUp),
    personalPreferences: normalizeAccountPreferences(r.personalPreferences),
  };
}
