import type { UserState } from "./types";
import { normalizeTerritorialLicenses } from "./territorial-licenses";

export const BACKUP_VERSION = 1;

export interface BackupDocument {
  app: "anime-watch-planner";
  version: number;
  exportedAt: string;
  state: UserState;
}

export function serializeBackup(state: UserState): string {
  const doc: BackupDocument = { app: "anime-watch-planner", version: BACKUP_VERSION, exportedAt: new Date().toISOString(), state };
  return JSON.stringify(doc, null, 2);
}

export function parseBackup(text: string): UserState {
  const value = JSON.parse(text) as Partial<BackupDocument>;
  if (value.app !== "anime-watch-planner" || value.version !== BACKUP_VERSION || !value.state || typeof value.state !== "object") {
    throw new Error("El respaldo no pertenece a esta app o usa una versión incompatible.");
  }
  const state = value.state as Partial<UserState>;
  if (!Array.isArray(state.series) || !Array.isArray(state.films) || !state.watched || typeof state.watched !== "object") {
    throw new Error("El respaldo no contiene un calendario válido.");
  }
  return {
    ...(state as UserState),
    version: 1,
    series: state.series.map((series) => series.territorialLicenseEvidence === undefined
      ? series
      : { ...series, territorialLicenseEvidence: normalizeTerritorialLicenses(series.territorialLicenseEvidence) }),
  };
}
