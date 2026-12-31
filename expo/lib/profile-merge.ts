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
export function mergeMedia(primary:Media, fallbacks:Media[]):Media {
  const merged={...primary};
  const fields=["description","hashtag","countryOfOrigin","format","duration","episodes","source","status","seasonYear","genres","averageScore","popularity","studios","externalLinks","synonyms","characters","staff"] as const;
  for(const field of fields)if(!available(merged[field])) {
    const backup=fallbacks.find(candidate=>available(candidate[field]));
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
