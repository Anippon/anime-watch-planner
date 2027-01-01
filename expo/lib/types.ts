import type { AccountPreferences } from "./account-preferences";
// Copia de src/lib/types.ts: edita ese archivo y vuelve a copiarlo aquí.
export type Block = "dia" | "manana" | "tarde" | "noche";
export type Status = "plan" | "banca" | "descartado";

export type TerritoryScope = "CHILE" | "LATAM" | "SOUTH_AMERICA" | "AMERICAS" | "GLOBAL";
export type TerritorialLicenseClaim = "licensed" | "not_licensed" | "unknown";
export type TerritorialLicenseExclusion =
  | { kind: "territory"; value: TerritoryScope }
  | { kind: "country"; value: string };

/** A licensing claim with a source reference; the app does not verify its contents or playback availability. */
export interface TerritorialLicenseEvidence {
  service: string;
  /** Free-form edition/variant label; separate records can represent different variants. */
  variant: string | null;
  /** ISO 3166-1 alpha-2 territory when the source identifies one exact country. */
  countryCode?: string | null;
  territory: TerritoryScope | null;
  exclusions: TerritorialLicenseExclusion[];
  /** A claim is retained only with a scoped HTTPS source reference and check date. */
  claim: TerritorialLicenseClaim;
  sourceUrl: string | null;
  checkedAt: string | null;
}

export interface Theme {
  sources?: Record<string, number>;
  kind: string;
  title: string;
  /** Título en escritura japonesa tal como lo entrega la fuente; el título principal va romanizado. */
  original?: string | null;
  /** Nombre japonés del artista cuando la fuente lo entrega junto al romanizado. */
  artistOriginal?: string | null;
  artist: string;
  season: string | null;
  tvUrl: string | null;
  fullUrl: string | null;
  /** Enlace externo de referencia de la canción; no es audio alojado por la app. */
  sourceUrl?: string | null;
}

export interface SeasonPart {
  anilistId?: number;
  malId?: number;
  name: string;
  episodes: number;
  score: number | null;
}

export interface Series {
  relatedTo?: string;
  finishedOn?: string | null;
  id: string;
  title: string;
  kind: "simulcast" | "finalizado" | "liveaction";
  category: string;
  /** Simulcast: fecha de estreno. Finalizado: día en que se empieza a ver. */
  premiere: string | null;
  premiereNote: string | null;
  continuing: boolean;
  airDay: number | null;
  studio: string;
  platform: string;
  director: string;
  notes: string;
  hype: number;
  status: Status;
  /** Días en que se ve (0 = lunes … 6 = domingo). */
  days: number[];
  block: Block;
  totalEpisodes: number | null;
  startEpisode: number;
  themes: Theme[];
  parts: SeasonPart[];
  anilistId: number | null;
  malId: number | null;
  streamUrl: string | null;
  /** URL alternativa editable para títulos HIDIVE sin licencia LATAM confirmada. */
  /** URL alternativa configurable para títulos sin streaming oficial en Chile. */
  regionalAltUrl?: string | null;
  /** Mantiene una nota compacta de estreno cuando se eligió manualmente como reemplazo futuro. */
  manualReplacementWait?: boolean;
  /** Legacy compatibility for previously saved HIDIVE links. */
  hidiveAltUrl?: string | null;
  /** Licensing evidence only; actual catalog availability is modeled separately. */
  territorialLicenseEvidence?: TerritorialLicenseEvidence[];
  cover: string | null;
  /** Lunes (ISO) de las semanas en que se anotó un retraso a mano. */
  delays: string[];
  isNew: boolean;
  discardReason: string | null;
  custom: boolean;
  /** true cuando ya se buscó en AniList y no hubo coincidencia segura. */
  noMatch?: boolean;
  retryLinkAt?: number;
}

export interface Movie {
  date: string;
  title: string;
  studio: string;
  director: string;
  notes: string;
}

export type FilmType = "anime" | "ova" | "live" | "ona" | "special";

/** Película u OVA para la franja de los viernes. */
export interface Film {
  seenEpisodes?: number[];
  afterId?: string | null | undefined;
  anilistId?: number | null;
  malId?: number | null;
  episodes?: number | null;
  themes?: Theme[];
  id: string;
  title: string;
  type: FilmType;
  /** Película estrenada o programada en Cinemark Mallplaza Iquique. */
  cinemarkIquique?: boolean;
  studio: string;
  director: string;
  notes: string;
  platform: string;
  cover: string | null;
  releaseDate: string | null;
  url: string | null;
  watched: boolean;
  /** Viernes (ISO) en que se vio. */
  date: string | null;
}

export interface Settings {
  /** Series por día de lunes a viernes, contando las finalizadas. */
  weekdayTotal: number;
  finishedPerDay: number;
  /** Series por bloque (mañana, tarde, noche) sábado y domingo. */
  weekendPerBlock: number;
  /** Series live action que se suman cada día. */
  liveActionPerDay: number;
}

export interface RatingValue {
  score: number;
  note?: string | undefined;
  updatedAt: number;
  categories?: Record<string, number>;
}

export interface NotificationSettings {
  enabled: boolean;
  beforeMinutes: number;
  afterMinutes: number;
  dailyHour: number;
  dailyMinute: number;
  quietStart: number | null;
  quietEnd: number | null;
}

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  enabled: false,
  beforeMinutes: 30,
  afterMinutes: 15,
  dailyHour: 20,
  dailyMinute: 0,
  quietStart: 23,
  quietEnd: 7,
};

export type CatchUpSlot = "sim" | "fin" | "live" | "manana" | "tarde" | "noche";

/** Un episodio atrasado reubicado, solo por esa fecha, en un cupo libre. No cambia los días habituales de la serie. */
export interface CatchUpExtra {
  seriesId: string;
  episode: number;
  /** Día (ISO) en que se propone verlo. */
  date: string;
  slot: CatchUpSlot;
}

/** Plan temporal de «Ponerme al día»: desaparece al ver los episodios o al deshacerlo. */
export interface CatchUpPlan {
  id: string;
  createdAt: string;
  maxPerDay: number;
  extras: CatchUpExtra[];
}

export interface UserState {
  version: 1;
  series: Series[];
  films: Film[];
  watched: Record<string, number[]>;
  settings: Settings;
  lastSeasonCheck: string | null;
  /** Valoraciones personales locales, separadas de MAL/AniList. */
  ratings?: Record<string, RatingValue>;
  notificationSettings?: NotificationSettings;
  /** Plan temporal de puesta al día; null cuando no hay ninguno activo. */
  catchUp?: CatchUpPlan | null;
  personalPreferences?: AccountPreferences;
}

export interface LiveInfo {
  checkedAtLive?: number;
  prequels?: number[];
  previousCovers?: string[];
  aliases?: string[];
  synopsis?: string;
  anilistId: number;
  malId: number | null;
  title: string;
  titleRomaji?: string | null;
  titleEnglish?: string | null;
  cover: string | null;
  popularity: number;
  score: number | null;
  status: string | null;
  episodes: number | null;
  duration: number | null;
  format: string | null;
  source: string | null;
  genres: string[];
  studio: string | null;
  startDate: string | null;
  season?: "WINTER" | "SPRING" | "SUMMER" | "FALL" | null;
  seasonYear?: number | null;
  /** Episodios con su hora de emisión (segundos Unix). */
  schedule: { episode: number; at: number }[];
  links: { site: string; url: string }[];
  siteUrl: string | null;
}

export interface MalInfo {
  tracks?: Theme[];
  failed?: string[];
  checkedAt?: number;
  animeThemesAt?: number | undefined;
  /** Timestamp of the most recent successful Taizen theme query, including an empty result. */
  taizenAt?: number | undefined;
  members: number | null;
  score: number | null;
  /** Votantes reales de la nota MAL (no seguidores). */
  votes?: number | null | undefined;
  /** Puesto en el ranking MAL por nota. */
  rank?: number | null | undefined;
  /** Fuente de las cifras MAL: API oficial o Jikan (respaldo). */
  via?: string | undefined;
  openings: string[];
  endings: string[];
  url: string | null;
  at: number;
}

export const DEFAULT_SETTINGS: Settings = { weekdayTotal: 4, finishedPerDay: 1, weekendPerBlock: 4, liveActionPerDay: 1 };

