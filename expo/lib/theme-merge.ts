import type { Theme } from "./types";
const clean = (s: string) => s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const japanese=(v:string)=>/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(v);
const latin=(v:string)=>/\p{Script=Latin}/u.test(v);
const variants=(value:string):string[]=>{
  const v=value.normalize("NFKC").trim();
  const m=/^(.+?)\s*\(([^()]+)\)$/.exec(v);
  if(m && japanese(m[1]!)!==japanese(m[2]!) && (latin(m[1]!)||latin(m[2]!)))return [v,m[1]!.trim(),m[2]!.trim()];
  return [v];
};
const overlaps=(a:string,b:string)=>variants(a).some(x=>!!clean(x)&&variants(b).some(y=>clean(x)===clean(y)));
const sequence=(k:string)=>k.slice(0,2).toUpperCase()+String(Number(k.match(/\d+/)?.[0]??1));
const prefer=(a:string,b:string)=>{
  if(!a)return b;
  if(!b)return a;
  const all=[...variants(a),...variants(b)];
  // Prefer a source-supplied Latin spelling, not a guessed transliteration.
  return all.find(v=>latin(v)&&!japanese(v))??a;
};
export function combineTracks(first:Theme[],rest:Theme[]):Theme[] {
  const out:Theme[]=[];
  for(const t of [...first,...rest]){
    const matches=out.map((x,i)=>({x,i})).filter(({x})=>sequence(x.kind)===sequence(t.kind)
      && (!x.season||!t.season||x.season===t.season)
      && [x.title,...(x.ratingAliases??[]).map(a=>a.title)].some(a=>[t.title,...(t.ratingAliases??[]).map(b=>b.title)].some(b=>overlaps(a,b)))
      && (!x.artist||!t.artist||[x.artist,...(x.artistAliases??[])].some(a=>[t.artist,...(t.artistAliases??[])].some(b=>overlaps(a,b)))));
    // Do not collapse two potentially different songs or seasons on an ambiguous match.
    const match=matches.length===1?matches[0]:undefined;
    if(!match){out.push(t);continue;}
    const prev=match.x;
    const ratingAliases=[...new Map([...(prev.ratingAliases??[]),...(t.ratingAliases??[]),{kind:prev.kind,title:prev.title},{kind:t.kind,title:t.title}].map(x=>[x.kind+"|"+x.title,x])).values()];
    out[match.i]={...t,...prev,title:prefer(prev.title,t.title),artist:prefer(prev.artist,t.artist),season:prev.season??t.season,
      ratingAliases,artistAliases:[...new Set([prev.artist,t.artist,...(prev.artistAliases??[]),...(t.artistAliases??[])].filter(Boolean))],tvUrl:prev.tvUrl||t.tvUrl,fullUrl:prev.fullUrl||t.fullUrl,sources:{...t.sources,...prev.sources}};
  }
  return out;
}
