// lovable-skill: expo-backend-api@14. Generated from src/routes/api/public/ by `bun run gen:api`; do not edit.
import { api, setTokenProvider } from "./lovable-api";
import { getAccessToken } from "./api-auth";

export { ApiError } from "./lovable-api";

setTokenProvider(getAccessToken);

export interface GetStarterOutput {
  state: {
    [k: string]: unknown | undefined;
  };
}
export function getStarter(): Promise<GetStarterOutput> {
  return api.get<GetStarterOutput>(`/api/public/starter`);
}

export interface GetStateOutput {
  state: {
    [k: string]: unknown | undefined;
  };
}
export function getState(): Promise<GetStateOutput> {
  return api.get<GetStateOutput>(`/api/public/state`);
}

export interface MalAnimeInput {
  /**
   * @minItems 1
   * @maxItems 20
   */
  ids: number[];
}
export interface MalAnimeOutput {
  configured: boolean;
  items: {
    id: number;
    title: string;
    en: string | null;
    ja: string | null;
    synonyms: string[];
    picture: string | null;
    pictures: string[];
    mediaType: string | null;
    status: string | null;
    episodes: number | null;
    startDate: string | null;
    endDate: string | null;
    year: number | null;
    season: string | null;
    synopsis: string | null;
    mean: number | null;
    rank: number | null;
    popularityRank: number | null;
    members: number | null;
    votes: number | null;
    genres: string[];
    studios: string[];
    source: string | null;
    durationMin: number | null;
    openings: string[];
    endings: string[];
    related: {
      id: number;
      title: string;
      relation: string;
      mediaType: string | null;
    }[];
  }[];
  missing: number[];
}
/** Fichas públicas de MyAnimeList por identificador (API oficial). */
export function malAnime(input: MalAnimeInput): Promise<MalAnimeOutput> {
  return api.get<MalAnimeOutput>(`/api/public/mal` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface MalListInput {
  kind: string;
  q?: string;
  ranking?: string;
  year?: number;
  season?: string;
  sort?: string;
  offset?: number;
}
export interface MalListOutput {
  configured: boolean;
  items: {
    id: number;
    title: string;
    en: string | null;
    ja: string | null;
    synonyms: string[];
    picture: string | null;
    pictures: string[];
    mediaType: string | null;
    status: string | null;
    episodes: number | null;
    startDate: string | null;
    endDate: string | null;
    year: number | null;
    season: string | null;
    synopsis: string | null;
    mean: number | null;
    rank: number | null;
    popularityRank: number | null;
    members: number | null;
    votes: number | null;
    genres: string[];
    studios: string[];
    source: string | null;
    durationMin: number | null;
    openings: string[];
    endings: string[];
    related: {
      id: number;
      title: string;
      relation: string;
      mediaType: string | null;
    }[];
  }[];
  more: boolean;
}
/** Búsqueda, rankings y temporadas de MyAnimeList (API oficial). */
export function malList(input: MalListInput): Promise<MalListOutput> {
  return api.get<MalListOutput>(`/api/public/mal-list` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface ReportIssuesInput {
  /**
   * @maxItems 26
   */
  issues: {
    type:
      | "image-cache"
      | "image-film"
      | "cover"
      | "film-cover"
      | "id"
      | "stream"
      | "stream-url"
      | "days"
      | "live-empty"
      | "overflow"
      | "dup-id"
      | "duplicate"
      | "date"
      | "sqlite-integrity"
      | "sqlite-unavailable"
      | "sqlite-check-failed"
      | "catalog-count"
      | "catalog-json"
      | "catalog-covers"
      | "metrics-invalid"
      | "provider"
      | "layout"
      | "sync"
      | "disk"
      | "catchup-stale"
      | "orphan-progress";
    severity: "error" | "warning" | "info";
    title: string;
    count: number;
    evidence?: string;
    /**
     * @maxItems 100
     */
    cases?: {
      title?: string;
      malId?: number;
      anilistId?: number;
      format?: string;
      url?: string;
      reason: string;
      at?: string;
      season?: string;
      screen?: string;
      source?: string;
      first?: string;
      last?: string;
      state?: string;
      /**
       * @maxItems 10
       */
      attempts?: string[];
      result?: string;
    }[];
  }[];
  feedback?: {
    title: string;
    description: string;
    screen?: string;
    runtimeVersion?: string;
    updateId?: string;
    device?: string;
    /**
     * @maxItems 2
     */
    images: {
      name: string;
      contentType: "image/png" | "image/jpeg" | "image/webp";
      base64: string;
    }[];
  };
  appVersion: string;
  platform: string;
  persistent?: boolean;
}
export interface ReportIssuesOutput {
  configured: boolean;
  created: number;
  updated: number;
  url: string | null;
}
export function reportIssues(input: ReportIssuesInput): Promise<ReportIssuesOutput> {
  return api.post<ReportIssuesOutput>(`/api/public/report-issues`, input);
}

export interface SaveStateInput {
  state: {
    [k: string]: unknown | undefined;
  };
}
export interface SaveStateOutput {
  ok: boolean;
}
export function saveState(input: SaveStateInput): Promise<SaveStateOutput> {
  return api.put<SaveStateOutput>(`/api/public/state`, input);
}
