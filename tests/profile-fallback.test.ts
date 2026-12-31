import { expect, test } from "bun:test";
import { mergeMedia } from "../lib/profile-merge";
import type { Media } from "../lib/profile";

const media=(over:Partial<Media>):Media=>({
  id:52991,provider:"AniList",title:{native:"葬送のフリーレン",romaji:"Sousou no Frieren",english:"Frieren: Beyond Journey's End"},...over,
});
const emptyCast={edges:[],pageInfo:{hasNextPage:false}} as Media["characters"];
const emptyStaff={edges:[],pageInfo:{hasNextPage:false}} as Media["staff"];
const oneCast={edges:[{role:"MAIN",node:{id:1,name:{full:"Fern"}},voiceActors:[]}],pageInfo:{hasNextPage:false}} as Media["characters"];
const oneStaff={edges:[{role:"Director",node:{id:2,name:{full:"Keiichiro Saito"}}}],pageInfo:{hasNextPage:false}} as Media["staff"];

test("trata cero en episodios/duración como desconocido y rellena contenedores vacíos",()=>{
  const primary=media({description:"Sinopsis primaria",episodes:0,genres:[],studios:{nodes:[]},characters:emptyCast,staff:emptyStaff,synonyms:[]});
  const mal=media({idMal:52991,provider:"MyAnimeList · API oficial/Tenrai",description:"",episodes:28,genres:["Adventure"],studios:{nodes:[{name:"Madhouse"}]},averageScore:8.9,synonyms:["Frieren"],characters:oneCast,staff:oneStaff});
  const kitsu=media({provider:"Kitsu",description:"Sinopsis Kitsu",episodes:24,duration:23,genres:["Drama"]});
  const result=mergeMedia(primary,[mal,kitsu]);

  expect(result.description).toBe("Sinopsis primaria");
  expect(result.episodes).toBe(28);
  expect(result.duration).toBe(23);
  expect(result.genres).toEqual(["Adventure"]);
  expect(result.studios).toEqual({nodes:[{name:"Madhouse"}]});
  expect(result.averageScore).toBe(8.9);
  expect(result.idMal).toBe(52991);
  expect(result.synonyms).toEqual(["Frieren"]);
  expect(result.characters).toEqual(oneCast);
  expect(result.staff).toEqual(oneStaff);
  expect(result.title.native).toBe("葬送のフリーレン");
});

test("rellena episodios realmente ausentes y no pisa metadatos completos",()=>{
  const primary=media({description:"Original",episodes:undefined,duration:0,genres:["Drama"],externalLinks:[{site:"Official Site",url:"https://example.com"}]});
  const fallback=media({provider:"Kitsu",description:"  ",episodes:28,duration:24,genres:[],externalLinks:[]});
  const result=mergeMedia(primary,[fallback]);

  expect(result.description).toBe("Original");
  expect(result.episodes).toBe(28);
  expect(result.duration).toBe(24);
  expect(result.genres).toEqual(["Drama"]);
  expect(result.externalLinks).toEqual([{site:"Official Site",url:"https://example.com"}]);
});

import { resolveProfileSources } from "../lib/profile-merge";
const completeInfo=()=>media({description:"Primary",hashtag:"#frieren",countryOfOrigin:"JP",format:"TV",duration:24,episodes:12,source:"MANGA",status:"RELEASING",seasonYear:2023,genres:["Adventure"],averageScore:90,popularity:1000,studios:{nodes:[{name:"Madhouse"}]},externalLinks:[{site:"Official Site",url:"https://example.com"}],synonyms:["Frieren"]});

test("fetchProfile resolver simulado no consulta respaldos si AniList tiene datos completos",async()=>{
  let malCalls=0,kitsuCalls=0;
  const result=await resolveProfileSources("info",{
    ani:async()=>completeInfo(),
    mal:async()=>{malCalls++;throw new Error("no debe consultar MAL");},
    kitsu:async()=>{kitsuCalls++;throw new Error("no debe consultar Kitsu");},
  });
  expect(result.episodes).toBe(12);
  expect(malCalls).toBe(0);
  expect(kitsuCalls).toBe(0);
});

test("fetchProfile resolver simulado completa campos y reparto/staff desde respaldos",async()=>{
  let malCalls=0,kitsuCalls=0;
  const primary=completeInfo();
  primary.duration=undefined;
  primary.characters=emptyCast;
  primary.staff={edges:[],pageInfo:{hasNextPage:false}};
  const result=await resolveProfileSources("all",{
    ani:async()=>primary,
    mal:async()=>{malCalls++;return media({provider:"MAL",duration:23,characters:oneCast,staff:oneStaff});},
    kitsu:async()=>{kitsuCalls++;return media({provider:"Kitsu",duration:22});},
  });
  expect(malCalls).toBe(1);
  expect(kitsuCalls).toBe(1);
  expect(result.duration).toBe(23);
  expect(result.characters).toEqual(oneCast);
  expect(result.staff).toEqual(oneStaff);
  expect(result.episodes).toBe(12);
});

test("fetchProfile resolver simulado puede usar respaldos cuando falla la fuente primaria",async()=>{
  const result=await resolveProfileSources("info",{
    ani:async()=>{throw new Error("AniList offline");},
    mal:async()=>media({provider:"MAL",description:"Descripción MAL",episodes:12}),
    kitsu:async()=>media({provider:"Kitsu",description:"",duration:24}),
  });
  expect(result.description).toBe("Descripción MAL");
  expect(result.duration).toBe(24);
});

test("Seiyus y Equipo usan MAL si AniList devuelve listas vacías y conservan AniList si MAL también falla",async()=>{
  for(const section of ["cast","staff"] as const){
    let malCalls=0;
    const ani=media({characters:emptyCast,staff:emptyStaff});
    const fallback=media({provider:"MAL",characters:oneCast,staff:oneStaff});
    const result=await resolveProfileSources(section,{
      ani:async()=>ani,
      mal:async()=>{malCalls++;return fallback;},
      kitsu:async()=>{throw new Error("Kitsu no se usa en estas pestañas");},
    });
    expect(malCalls).toBe(1);
    expect(section==="cast"?result.characters:result.staff).toEqual(section==="cast"?oneCast:oneStaff);

    const preserved=await resolveProfileSources(section,{
      ani:async()=>ani,
      mal:async()=>{throw new Error("MAL/Tenrai no disponible");},
      kitsu:async()=>{throw new Error("Kitsu no se usa en estas pestañas");},
    });
    expect(preserved).toBe(ani);
  }
});

test("AniList zero en episodios y duración se reemplaza con valores conocidos del respaldo",async()=>{
  const ani=completeInfo();ani.episodes=0;ani.duration=0;
  const result=await resolveProfileSources("info",{
    ani:async()=>ani,
    mal:async()=>media({provider:"MAL",episodes:24,duration:0}),
    kitsu:async()=>media({provider:"Kitsu",episodes:0,duration:23}),
  });
  expect(result.episodes).toBe(24);
  expect(result.duration).toBe(23);
});
