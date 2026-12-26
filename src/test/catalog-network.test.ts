import { afterEach, describe, expect, it, vi } from "vitest";
import { catalogPage, catalogRelations, crossIds } from "../lib/catalog";
import { publicJson } from "../lib/public-api";
import { profile } from "../lib/profile";
import { blankSeries } from "../lib/season";
import { fetchTracks } from "../lib/sources";
const json=(value:unknown)=>new Response(JSON.stringify(value),{headers:{"content-type":"application/json"}});
afterEach(()=>vi.unstubAllGlobals());
describe("Fuentes alternativas sin depender de red en tests",()=>{
  it("pagina el catálogo y consulta relaciones sin introducir manga",async()=>{
    vi.stubGlobal("fetch",vi.fn(async(input:string)=>input.includes("/relations")?json({data:[{relation:"Sequel",entry:[{mal_id:40417,type:"anime",name:"Fruits Basket 2nd Season"},{mal_id:42,type:"manga",name:"Manga"}]}]}):
      json({data:[{mal_id:38680,title:"Fruits Basket",type:"TV"}],pagination:{has_next_page:true}})));
    const p=await catalogPage("Fruits Basket",2,"TV","MyAnimeList");
    expect(p.page).toBe(2);expect(p.more).toBe(true);expect(p.rows[0]?.malId).toBe(38680);
    const rel=await catalogRelations({malId:38680,anilistId:null});
    expect(rel).toHaveLength(1);expect(rel[0]?.work.malId).toBe(40417);
  });
  it("rechaza un mapeo hacia una temporada incorrecta",async()=>{
    vi.stubGlobal("fetch",vi.fn(async()=>json({myanimelist:1,anilist:1})));
    await expect(crossIds({malId:49310,anilistId:null})).rejects.toThrow("no coinciden");
  });
  it("carga reparto aunque no se consulten las demás secciones",async()=>{
    const fetcher=vi.fn(async(url:string)=>{expect(url).toContain("/38680/characters");return json({data:[{role:"Main",character:{mal_id:1,name:"Tohru"},voice_actors:[{language:"Japanese",person:{mal_id:2,name:"Atsumi"}},{language:"English",person:{mal_id:3,name:"Other"}}]}]});});
    vi.stubGlobal("fetch",fetcher);
    const media=await profile({...blankSeries("Fruits Basket","finalizado"),malId:38680},1,1,undefined,"cast");
    expect(media.characters?.edges[0]?.voiceActors).toHaveLength(1);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("mantiene las canciones de MAL si AnimeThemes falla",async()=>{
    vi.stubGlobal("fetch",vi.fn(async(url:string)=>url.includes("animethemes")?new Response("",{status:503}):json({data:{openings:['1: "Again" by Beverly'],endings:[]}})));
    const m=await fetchTracks(38680,null);
    expect(m.tracks?.[0]?.title).toBe("Again");expect(m.failed).toContain("AnimeThemes");
  });
  it("también limita el tiempo si se cuelga la lectura del cuerpo",async()=>{
    vi.stubGlobal("fetch",vi.fn(async()=>({ok:true,json:()=>new Promise(()=>{})})));
    await expect(publicJson("https://metadata.invalid/test",{},25)).rejects.toThrow("sin respuesta a tiempo");
  });
});
