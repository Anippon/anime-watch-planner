import { describe, expect, it } from "vitest";
import { addCatalogWork, findCatalogWork, fromWorkKey, references, remaining, matchIds, malWork, editorialSynopsis } from "../lib/catalog";
import { blankSeries } from "../lib/season";
import { DEFAULT_SETTINGS, type UserState } from "../lib/types";
import { combineTracks } from "../lib/sources";
import { linkedFridays } from "../lib/schedule";

const makeState=():UserState=>({version:1,series:[],films:[],watched:{},settings:{...DEFAULT_SETTINGS},lastSeasonCheck:null});
const fruits=malWork({mal_id:38680,title:"Fruits Basket 1st Season",type:"TV",status:"Finished Airing",episodes:25});
describe("Catálogo sin efectos sobre el calendario",()=>{
  it("diferencia identificadores incluso si son el mismo número",()=>{
    expect(matchIds({malId:120,anilistId:null},{malId:null,anilistId:120})).toBe(false);
    expect(fromWorkKey("mal-38680")).toEqual({malId:38680,anilistId:null});
    expect(fromWorkKey("al-105334")).toEqual({malId:null,anilistId:105334});
    expect(fromWorkKey("mal-0")).toBeNull();
  });
  it("solo añade a la banca mediante una acción explícita y evita duplicados",()=>{
    const state=makeState();const next=addCatalogWork(state,fruits);
    expect(state.series).toHaveLength(0);
    expect(next.series[0]?.status).toBe("banca");
    expect(next.series[0]?.days).toEqual([]);
    expect(addCatalogWork(next,fruits)).toBe(next);
  });
  it("reconoce las temporadas presentes de Fruits Basket",()=>{
    const state=makeState();
    state.series.push({...blankSeries("Fruits Basket","finalizado"),id:"fruits-basket"});
    expect(findCatalogWork(state,fruits)?.id).toBe("fruits-basket");
  });
  it("la película vinculada sigue en el primer viernes posterior al final",()=>{
    const state=makeState();
    state.series.push({...blankSeries("Fruits Basket","finalizado"),id:"fruits-basket",status:"plan",days:[0,1,2,3,4],premiere:"2027-01-04",totalEpisodes:63});
    state.films.push({id:"prelude",title:"Prelude",type:"anime",studio:"",director:"",notes:"",platform:"Otra",cover:null,releaseDate:"2022-02-18",url:null,watched:false,date:null,afterId:"fruits-basket"});
    expect(linkedFridays(state,{live:{},mal:{}},"2027-01-04").get("prelude")).toBe("2027-04-02");
  });
  it("referencias sin ID no generan enlaces falsos y distingue tipos TMDB",()=>{
    expect(references({malId:38680,anilistId:null},{imdb:"wrong",themoviedb:10,themoviedb_type:"tv",trakt_season:2}).map(x=>x.url))
      .toEqual(["https://myanimelist.net/anime/38680","https://www.themoviedb.org/tv/10/season/2"]);
    expect(editorialSynopsis(49310)).toContain("Kyoko");
    expect(editorialSynopsis(1)).toBeUndefined();
  });
  it("el contador usa segundos UTC sin simular una transmisión",()=>{
    expect(remaining(90061,0)).toBe("1d 01:01:01");
    expect(remaining(1,1000)).toBe("Hora de emisión alcanzada");
  });
  it("prefiere título romanizado con mismo número y artista y conserva enlace",()=>{
    const base={kind:"OP 1",artist:"Beverly",season:null,tvUrl:null,fullUrl:null};
    const out=combineTracks([{...base,title:"アゲイン",fullUrl:"https://example.com/full"}],[{...base,title:"Again"}]);
    expect(out).toHaveLength(1);
    expect(out[0]?.title).toBe("Again");
    expect(out[0]?.fullUrl).toBe("https://example.com/full");
  });
});
