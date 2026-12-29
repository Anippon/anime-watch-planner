// Copia de src/lib/artwork.ts: edita ese archivo y vuelve a copiarlo aquí.
import type { Series, LiveInfo, MalInfo } from "./types";
import { displayTracks } from "./credits";
import { savedTracks } from "./sources";
import { addDays, weekday } from "./schedule";

export const fruits = [
  {name:"T1", episodes:25, anilistId:105334, malId:38680},
  {name:"T2", episodes:25, anilistId:111762, malId:40417},
  {name:"Final", episodes:13, anilistId:124194, malId:42938},
];

export function seasons(s: Series) {
  return s.id === "fruits-basket" ? fruits : s.parts;
}

/** Inicio estimado de cada parte al verla en secuencia, respetando los días asignados. */
export function seasonStartDate(s: Series, index: number): string | null {
  if (!s.premiere) return null;
  const days = s.days.length ? s.days : [0, 1, 2, 3, 4];
  let date = s.premiere;
  for (let part = 0; part < index; part++) {
    let remaining = seasons(s)[part]?.episodes ?? 0;
    while (remaining > 0) {
      if (days.includes(weekday(date))) remaining--;
      if (remaining > 0) date = addDays(date, 1);
    }
    date = addDays(date, 1);
    while (!days.includes(weekday(date))) date = addDays(date, 1);
  }
  return date;
}

export function seasonFor(s: Series, ep: number) {
  let end = 0;
  const parts = seasons(s);
  const index = parts.findIndex(part => (end += part.episodes) >= Math.max(1, ep));
  return index < 0 ? Math.max(0, parts.length-1) : index;
}

// The root is eligible only for the first adaptation, and never where a
// known identifier conflicts. Later seasons without IDs deliberately stay blank.
export function hasExactRootArtwork(s: Series, index: number) {
  if (index !== 0) return false;
  const part=seasons(s)[index];
  if(!part || (!part.anilistId && !part.malId))return true;
  if(part.anilistId && s.anilistId && part.anilistId!==s.anilistId)return false;
  if(part.malId && s.malId && part.malId!==s.malId)return false;
  return !!((part.anilistId && part.anilistId===s.anilistId)||(part.malId && part.malId===s.malId));
}
export function exactArtworkIds(s: Series, live: Record<number, LiveInfo>, index:number) {
  const part=seasons(s)[index], root=hasExactRootArtwork(s,index);
  const anilistId=part?.anilistId??(root?s.anilistId:null)??null;
  const row=anilistId?live[anilistId]:undefined;
  const malId=part?.malId??(row?.anilistId===anilistId?row?.malId:null)??(root?s.malId:null)??null;
  return {anilistId,malId};
}
export function exactSeasonArtwork(s: Series, live: Record<number, LiveInfo>, index:number) {
  const ids=exactArtworkIds(s,live,index), row=ids.anilistId?live[ids.anilistId]:undefined;
  return row && row.anilistId===ids.anilistId && !(ids.malId && row.malId && ids.malId!==row.malId) ? row : undefined;
}

export function seasonMedia(s: Series, live: Record<number, LiveInfo>, index: number) {
  return exactSeasonArtwork(s, live, index);
}
export function poster(s: Series, live: Record<number, LiveInfo>, ep: number) {
  const index = seasonFor(s, ep);
  return seasonMedia(s, live, index)?.cover ?? (hasExactRootArtwork(s, index) ? s.cover : null);
}

export function hasMusic(s: Series, cache?: MalInfo) {
  const tracks = displayTracks(s,savedTracks(cache));
  return ["OP","ED"].every(kind => tracks.some(t => t.kind.toUpperCase().startsWith(kind) && t.title.trim()));
}
