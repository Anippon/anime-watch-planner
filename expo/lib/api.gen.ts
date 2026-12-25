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
