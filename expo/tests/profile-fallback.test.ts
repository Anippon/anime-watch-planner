import { expect, mock, test } from "bun:test";
const emptyApi={aniQuery:async()=>({}),publicJson:async()=>({}),TENRAI:"https://api.tenrai.org/v1",positiveId:(n:unknown):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>0};
mock.module("../lib/public-api",()=>emptyApi);
mock.module("../lib/catalog",()=>({crossIds:async()=>({}),formatMal:(s?:string|null)=>s?.toUpperCase()??null,statusMal:()=>""}));
mock.module("../lib/mal-source",()=>({officialAnime:async()=>null,malShape:(item:unknown)=>item}));
mock.module("../lib/profile-cache",()=>({readDisk:async()=>undefined,writeDisk:()=>undefined}));
import type { Media } from "../lib/profile";
const { mergeMedia } = await import("../lib/profile");


const media=(over:Partial<Media>):Media=>({
  id:52991,provider:"AniList",title:{native:"葬送のフリーレン",romaji:"Sousou no Frieren",english:"Frieren: Beyond Journey's End"},...over,
});
const emptyCast={edges:[],pageInfo:{hasNextPage:false}} as Media["characters"];
const emptyStaff={edges:[],pageInfo:{hasNextPage:false}} as Media["staff"];
const oneCast={edges:[{role:"MAIN",node:{id:1,name:{full:"Fern"}},voiceActors:[]}],pageInfo:{hasNextPage:false}} as Media["characters"];
const oneStaff={edges:[{role:"Director",node:{id:2,name:{full:"Keiichiro Saito"}}}],pageInfo:{hasNextPage:false}} as Media["staff"];

test("mantiene cero como dato y rellena campos y contenedores realmente vacíos",()=>{
  const primary=media({description:"Sinopsis primaria",episodes:0,genres:[],studios:{nodes:[]},characters:emptyCast,staff:emptyStaff,synonyms:[]});
  const mal=media({idMal:52991,provider:"MyAnimeList · API oficial/Tenrai",description:"",episodes:28,genres:["Adventure"],studios:{nodes:[{name:"Madhouse"}]},averageScore:8.9,synonyms:["Frieren"],characters:oneCast,staff:oneStaff});
  const kitsu=media({provider:"Kitsu",description:"Sinopsis Kitsu",episodes:24,duration:23,genres:["Drama"]});
  const result=mergeMedia(primary,[mal,kitsu]);

  expect(result.description).toBe("Sinopsis primaria");
  expect(result.episodes).toBe(0);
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
  const primary=media({description:"Original",episodes:undefined,duration:24,genres:["Drama"],externalLinks:[{site:"Official Site",url:"https://example.com"}]});
  const fallback=media({provider:"Kitsu",description:"  ",episodes:28,duration:undefined,genres:[],externalLinks:[]});
  const result=mergeMedia(primary,[fallback]);

  expect(result.description).toBe("Original");
  expect(result.episodes).toBe(28);
  expect(result.duration).toBe(24);
  expect(result.genres).toEqual(["Drama"]);
  expect(result.externalLinks).toEqual([{site:"Official Site",url:"https://example.com"}]);
});

