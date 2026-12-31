import type { Media } from "./profile";

export const available = (value:unknown):boolean => {
  if(value===null||value===undefined)return false;
  if(typeof value==="string")return !!value.trim();
  if(Array.isArray(value))return value.length>0;
  if(typeof value==="object"){
    const object=value as Record<string,unknown>;
    if(Array.isArray(object.nodes))return object.nodes.length>0;
    if(Array.isArray(object.edges))return object.edges.length>0;
    return Object.values(object).some(available);
  }
  return true;
};
const positiveId=(n:unknown):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>0;
const availableField=(field:string,value:unknown):boolean => (field==="episodes"||field==="duration")&&value===0 ? false : available(value);
export function mergeMedia(primary:Media, fallbacks:Media[]):Media {
  const merged={...primary};
  const fields=["description","hashtag","countryOfOrigin","format","duration","episodes","source","status","seasonYear","genres","averageScore","popularity","studios","externalLinks","synonyms","characters","staff"] as const;
  for(const field of fields)if(!availableField(field,merged[field])) {
    const backup=fallbacks.find(candidate=>availableField(field,candidate[field]));
    if(backup)Object.assign(merged,{[field]:backup[field]});
  }
  merged.title={
    native:available(primary.title?.native)?primary.title.native:fallbacks.find(x=>available(x.title?.native))?.title.native,
    romaji:available(primary.title?.romaji)?primary.title.romaji:fallbacks.find(x=>available(x.title?.romaji))?.title.romaji,
    english:available(primary.title?.english)?primary.title.english:fallbacks.find(x=>available(x.title?.english))?.title.english,
  };
  if(!primary.idMal)merged.idMal=fallbacks.find(candidate=>positiveId(candidate.idMal))?.idMal??primary.idMal;
  merged.provider=[primary,...fallbacks].map(x=>x.provider).filter((value,index,all)=>!!value&&all.indexOf(value)===index).join(" + ");
  return merged;
}

export type ProfileSection = "all" | "info" | "cast" | "staff";
export type ProfileSources = {
  ani:()=>Promise<Media>;
  mal:()=>Promise<Media>;
  kitsu:()=>Promise<Media>;
};
const infoFields=["description","hashtag","countryOfOrigin","format","duration","episodes","source","status","seasonYear","genres","averageScore","popularity","studios","externalLinks","synonyms"] as const;
const kitsuFields=["description","format","duration","episodes","status","seasonYear"] as const;
/** Resolve info with lazy provider fallbacks; data is only requested when AniList lacks it. */
export async function resolveProfileSources(section:ProfileSection,sources:ProfileSources):Promise<Media>{
  if(section==="cast"||section==="staff"){
    let ani:Media;
    try{ani=await sources.ani();}catch{return sources.mal();}
    const rows=section==="cast"?ani.characters?.edges:ani.staff?.edges;
    if(available(rows))return ani;
    try{return await sources.mal();}catch{return ani;}
  }
  let ani:Media|undefined;
  try{ani=await sources.ani();}catch{/* independently try fallback providers */}
  const missing=(candidate:Media|undefined,keys:readonly string[])=>!candidate||keys.some(key=>!availableField(key,(candidate as unknown as Record<string,unknown>)[key]));
  const needsMal=missing(ani,infoFields)||(section==="all"&&(!available(ani?.characters?.edges)||!available(ani?.staff?.edges)));
  const needsKitsu=missing(ani,kitsuFields);
  const tasks:Promise<{name:"mal"|"kitsu";value:Media}>[]=[];
  if(needsMal)tasks.push(sources.mal().then(value=>({name:"mal" as const,value})));
  if(needsKitsu)tasks.push(sources.kitsu().then(value=>({name:"kitsu" as const,value})));
  const settled=await Promise.allSettled(tasks);
  const values=settled.flatMap(result=>result.status==="fulfilled"?[result.value]:[]);
  const mal=values.find(item=>item.name==="mal")?.value;
  const kitsu=values.find(item=>item.name==="kitsu")?.value;
  if(!ani&&!mal&&!kitsu)throw new Error("No se pudo consultar esta sección. Reintenta; las otras secciones siguen disponibles.");
  const ordered=[ani,mal,kitsu].filter((item):item is Media=>!!item);
  const primary=ani??mal??kitsu!;
  return mergeMedia(primary,ordered.filter(item=>item!==primary));
}
