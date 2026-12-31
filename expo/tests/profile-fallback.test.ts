import { expect, test } from "bun:test";
import { mergeMedia, type Media } from "../lib/profile";

const media=(over:Partial<Media>):Media=>({
  id:52991,idMal:52991,provider:"AniList",title:{native:"葬送のフリーレン",romaji:"Sousou no Frieren",english:"Frieren: Beyond Journey's End"},...over,
});

test("rellena cada campo vacío desde fuentes con la misma identidad y conserva los datos primarios",()=>{
  const primary=media({description:"Sinopsis primaria",episodes:0,genres:[],studios:{nodes:[]}});
  const mal=media({provider:"MyAnimeList · API oficial/Tenrai",description:"",episodes:28,genres:["Adventure"],studios:{nodes:[{name:"Madhouse"}]},averageScore:8.9});
  const kitsu=media({provider:"Kitsu",description:"Sinopsis Kitsu",episodes:24,duration:23,genres:["Drama"]});
  const result=mergeMedia(primary,[mal,kitsu]);

  expect(result.description).toBe("Sinopsis primaria");
  expect(result.episodes).toBe(28);
  expect(result.duration).toBe(23);
  expect(result.genres).toEqual(["Adventure"]);
  expect(result.studios).toEqual({nodes:[{name:"Madhouse"}]});
  expect(result.averageScore).toBe(8.9);
  expect(result.title.native).toBe("葬送のフリーレン");
  expect(result.provider).toContain("AniList");
  expect(result.provider).toContain("Kitsu");
});

test("no reemplaza valores válidos por ausencia, texto vacío ni listas vacías",()=>{
  const primary=media({description:"Original",episodes:12,duration:24,genres:["Drama"],externalLinks:[{site:"Official Site",url:"https://example.com"}]});
  const fallback=media({provider:"Kitsu",description:"  ",episodes:undefined,duration:undefined,genres:[],externalLinks:[]});
  const result=mergeMedia(primary,[fallback]);

  expect(result.description).toBe("Original");
  expect(result.episodes).toBe(12);
  expect(result.duration).toBe(24);
  expect(result.genres).toEqual(["Drama"]);
  expect(result.externalLinks).toEqual([{site:"Official Site",url:"https://example.com"}]);
});
