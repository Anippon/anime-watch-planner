import type { WorkScope } from "./cast-scope";
import { sameWork } from "./cast-scope";
export type AiringNode={episode:number;airingAt:number};
export type ScheduledMedia=WorkScope & {airingSchedule?:{nodes?:AiringNode[];pageInfo?:{lastPage?:number}}};
export function scheduledEpisodes(work:WorkScope,media:ScheduledMedia,now=Date.now()){
  if(!sameWork(work,media))throw new Error("La emisión no corresponde a la obra seleccionada.");
  const rows=(media.airingSchedule?.nodes??[]).filter(n=>Number.isSafeInteger(n.episode)&&n.episode>0&&Number.isFinite(n.airingAt)&&n.airingAt>0&&n.airingAt*1000<=now);
  return [...new Map(rows.map(n=>[n.episode,n])).values()].sort((a,b)=>b.episode-a.episode).map(n=>({mal_id:n.episode,title:"",aired:new Date(n.airingAt*1000).toISOString()}));
}
