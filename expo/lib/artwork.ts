// Copia de src/lib/artwork.ts: edita ese archivo y vuelve a copiarlo aquí.
import type { Series, LiveInfo, MalInfo } from "./types";
import { displayTracks } from "./credits";
import { savedTracks } from "./sources";
import { workPart, sameWork } from "./cast-scope";

export const fruits = [
  {name:"T1", episodes:25, anilistId:105334, malId:38680},
  {name:"T2", episodes:25, anilistId:111762, malId:40417},
  {name:"Final", episodes:13, anilistId:124194, malId:42938},
];

export function seasons(s: Series) {
  return s.id === "fruits-basket" ? fruits : s.parts;
}

export function seasonFor(s: Series, ep: number) {
  let end = 0;
  const parts = seasons(s);
  const index = parts.findIndex(part => (end += part.episodes) >= Math.max(1, ep));
  return index < 0 ? Math.max(0, parts.length-1) : index;
}

export function seasonMedia(s: Series, live: Record<number, LiveInfo>, index: number) {
  const scope=workPart(s,seasons(s),index);
  const item=scope.anilistId?live[scope.anilistId]:undefined;
  return item&&sameWork(scope,item)?item:undefined;
}
export function poster(s: Series, live: Record<number, LiveInfo>, ep: number) {
  const index=seasonFor(s,ep);
  return seasonMedia(s,live,index)?.cover ?? (!seasons(s).length||sameWork(s,workPart(s,seasons(s),index))?s.cover:null);
}

export function hasMusic(s: Series, cache?: MalInfo) {
  const tracks = displayTracks(s,savedTracks(cache));
  return ["OP","ED"].every(kind => tracks.some(t => t.kind.toUpperCase().startsWith(kind) && t.title.trim()));
}
