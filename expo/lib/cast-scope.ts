// La identidad global de un personaje no demuestra el diseño de una adaptación.
export type WorkScope = { anilistId?: number | null | undefined; malId?: number | null | undefined };
export type CastLive = WorkScope & { status?: string | null | undefined; schedule: {episode:number;at:number}[] };
export type PortraitSubject = { id:number; siteUrl?:string | undefined; image?:{large?:string | undefined;medium?:string | undefined} | undefined };
export type VerifiedPortrait = {
  work: WorkScope;
  character: string; // anilist:123 o mal:123, nunca coincidencia por nombre
  image: string;
  evidence: string; // publicación oficial de esa adaptación, revisada
  fromEpisode?: number; // solo mostrar si el usuario ya lo vio
};
// Alimentar exclusivamente con referencias de la adaptación revisadas; no copiar
// imágenes globales de AniList/MAL ni inferir diseños a partir de un título.
export const reviewedPortraits: readonly VerifiedPortrait[] = [];
const validId = (x:unknown): x is number => typeof x==="number" && Number.isSafeInteger(x) && x>0;
export const scopeKey = (w:WorkScope) => (validId(w.anilistId)?"al:"+w.anilistId:"")+"|"+(validId(w.malId)?"mal:"+w.malId:"");
export function sameWork(a:WorkScope,b:WorkScope):boolean {
  if (validId(a.anilistId)&&validId(b.anilistId)&&a.anilistId!==b.anilistId || validId(a.malId)&&validId(b.malId)&&a.malId!==b.malId) return false;
  return Boolean(validId(a.anilistId)&&a.anilistId===b.anilistId || validId(a.malId)&&a.malId===b.malId);
}
export function workPart(root:WorkScope, parts:readonly WorkScope[], index:number):WorkScope {
  // Una parte sin ID no hereda los identificadores de la temporada principal.
  if(parts.length) return parts[index]??{};
  return root;
}
export function airedThrough(work:WorkScope, live?:CastLive, now=Date.now()):number {
  if(!live||!sameWork(work,live)) return 0;
  return Math.max(0,...live.schedule.filter(x=>validId(x.episode)&&Number.isFinite(x.at)&&x.at*1000<=now).map(x=>x.episode));
}
export function castFresh(value:{status?:string | null | undefined;castAiredThrough?:number | undefined;hasCast:boolean}, age:number, released:number):boolean {
  if(!value.hasCast || (value.castAiredThrough??0)<released) return false;
  return age<(value.status==="FINISHED"?7*86400000:6*3600000);
}
const https = (s:string|undefined):s is string => !!s&&/^https:\/\//i.test(s);
export function characterKey(p:PortraitSubject):string|undefined {
  const a=p.siteUrl?.match(/^https:\/\/anilist\.co\/character\/(\d+)(?:\/|$)/i);
  const m=p.siteUrl?.match(/^https:\/\/myanimelist\.net\/character\/(\d+)(?:\/|$)/i);
  if(a&&Number(a[1])===p.id)return "anilist:"+p.id;
  if(m&&Number(m[1])===p.id)return "mal:"+p.id;
}
export function portraitFor(work:WorkScope, person:PortraitSubject, watched:number, records:readonly VerifiedPortrait[]=reviewedPortraits) {
  const key=characterKey(person);
  const match=key?records.filter(r=>sameWork(work,r.work)&&r.character===key&&https(r.image)&&https(r.evidence)
    && (r.fromEpisode===undefined||Number.isSafeInteger(r.fromEpisode)&&r.fromEpisode>0&&r.fromEpisode<=watched))
    .sort((a,b)=>(b.fromEpisode??0)-(a.fromEpisode??0))[0]:undefined;
  if(match)return {kind:"verified" as const, image:match.image,evidence:match.evidence};
  const image=person.image?.large??person.image?.medium;
  return {kind:"unverified" as const,image:https(image)?image:undefined,evidence:undefined};
}
