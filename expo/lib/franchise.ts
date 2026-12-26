// Copia de src/lib/franchise.ts: edita ese archivo y vuelve a copiarlo aquí.
import type { Relation } from "./profile";
import { blankSeries } from "./season";
import { FILM_LABEL } from "./schedule";
import { seasons } from "./artwork";
import type { Film, FilmType, Series, UserState, LiveInfo } from "./types";

export const isPrelude = (f:Film) => f.anilistId===136192 || /fruits basket.*prelude/i.test(f.title);
export function connectFilm(f:Film):Film {
  const id = /^al-(\d+)$/.exec(f.id);
  if (!isPrelude(f)) return id && !f.anilistId ? {...f, anilistId:Number(id[1])} : f;
  return { ...f, anilistId:136192, afterId:f.afterId===undefined ? "fruits-basket" : f.afterId,
    director: !f.director || f.director==="Por confirmar" ? "Yoshihide Ibata" : f.director,
    platform:f.platform==="Cines" ? "Crunchyroll" : f.platform,
    url:f.url ?? "https://www.crunchyroll.com/es/series/GMTE00119156/-prelude-",
    notes:f.notes.includes("pestaña") ? "Historia de Kyoko y Katsuya · 88 min" : f.notes,
    releaseDate:f.releaseDate ?? "2022-02-18" };
}

export function asSeries(f:Film, state:UserState, live:Record<number,LiveInfo>):Series {
  const media = f.anilistId ? live[f.anilistId] : undefined;
  const parent = state.series.find(x=>x.id==="fruits-basket");
  const themes = isPrelude(f) ? parent?.themes.filter(t=>t.season==="-prelude-") : f.themes;
  return { ...blankSeries(f.title,"finalizado"), id:f.id, category:FILM_LABEL[f.type],
    director:f.director, studio:f.studio, notes:f.notes, platform:f.platform,
    premiere:f.releaseDate, anilistId:f.anilistId ?? null, malId:f.malId ?? media?.malId ?? null,
    cover:f.cover, streamUrl:f.url, themes:themes ?? [], totalEpisodes:f.episodes ?? media?.episodes ?? 1 };
}

export function potentialParents(state:UserState, id:string) {
  const banned = new Set([id]);
  for(let i=0;i<state.films.length;i++) {
    const n = banned.size;
    for(const f of state.films) if(f.afterId && banned.has(f.afterId)) banned.add(f.id);
    if (n===banned.size) break;
  }
  return [...state.series,...state.films].filter(x=>!banned.has(x.id));
}
export function findWork(state:UserState, ani:number) {
  return state.series.find(s=>s.anilistId===ani || seasons(s).some(p=>p.anilistId===ani)) ??
    state.films.find(f=>f.anilistId===ani);
}
export function extraType(format?:string|null):FilmType|null {
  switch(format) {
    case "MOVIE": return "anime";
    case "OVA": return "ova";
    case "ONA": return "ona";
    case "SPECIAL": case "TV_SPECIAL":return "special";
    default:return null;
  }
}

export function addWork(state:UserState,parent:string,edge:Relation):UserState {
  const n=edge.node;
  if (findWork(state,n.id)) return state;
  const title=n.title.english || n.title.romaji;
  if (!title) return state;
  const id="al-"+n.id;
  const type=extraType(n.format);
  const d=n.startDate;
  const date=d?.year && d.month && d.day ? [d.year,String(d.month).padStart(2,"0"),String(d.day).padStart(2,"0")].join("-") : null;
  const common={ id,title,anilistId:n.id,malId:n.idMal ?? null,cover:n.coverImage?.large ?? null };
  if (!type) {
    const s:Series={...blankSeries(title,n.status==="FINISHED"?"finalizado":"simulcast"),...common,
      totalEpisodes:n.episodes ?? null,relatedTo:parent,premiere:n.status==="FINISHED"?null:date,custom:false};
    return {...state,series:[...state.series,s]};
  }
  const film=connectFilm({...common,type,studio:"",director:"",notes:"",platform:"Otra",url:null,
    episodes:n.episodes ?? null,releaseDate:date,watched:false,date:null,afterId:parent});
  return {...state,films:[...state.films,film]};
}

export function linksFor(state:UserState,id:string) {
  const all=[...state.series,...state.films];
  const parentOf=(item:Series|Film)=>"kind" in item ? item.relatedTo : item.afterId;
  const current=all.find(x=>x.id===id);
  const parent=current && parentOf(current);
  return all.filter(x=>x.id!==id && (x.id===parent || parentOf(x)===id || !!parent && parentOf(x)===parent));
}

export function predecessor(state:UserState, film:Film, media?:LiveInfo):string|null {
  if (film.afterId!==undefined) return film.afterId;
  const ids = [...new Set((media?.prequels ?? []).map(n=>findWork(state,n)?.id).filter((x):x is string=>!!x))];
  const candidate=ids[0];
  if (ids.length!==1 || !candidate || !potentialParents(state,film.id).some(x=>x.id===candidate)) return null;
  return candidate;
}

export function autoConnect(state:UserState,live:Record<number,LiveInfo>):UserState {
  let result=state;
  for (const f of state.films) {
    if(f.afterId!==undefined || !f.anilistId) continue;
    const afterId=predecessor(result,f,live[f.anilistId]);
    if(afterId) result={...result,films:result.films.map(x=>x.id===f.id?{...x,afterId}:x)};
  }
  return result;
}

export function filmProgress(f:Film, total:number, ep:number, today:string):Partial<Film> {
  const seen = new Set(f.watched ? Array.from({length:total},(_,i)=>i+1) : f.seenEpisodes ?? []);
  if (seen.has(ep)) seen.delete(ep); else seen.add(ep);
  return {seenEpisodes:[...seen].sort((a,b)=>a-b), watched:seen.size===total, date:seen.size===total?today:null};
}
