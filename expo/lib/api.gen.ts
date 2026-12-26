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

export interface ReportIssuesInput {
  /**
   * @minItems 1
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
  }[];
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
