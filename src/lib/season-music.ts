import type { Theme } from "./types";

const FRUITS_SEASONS = ["1st Season", "2nd Season", "The Final"];

/** Conserva solo créditos de la temporada elegida y los temas recuperados para su ID exacto. */
export function filterSeasonTracks(tracks: Theme[], index: number): Theme[] {
  const selected = FRUITS_SEASONS[index];
  if (!selected) return [];
  return tracks.filter(track => track.season === selected || track.season === null && track.kind !== "Tema");
}
