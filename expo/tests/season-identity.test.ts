import { test } from "bun:test";
import assert from "node:assert/strict";
import { airedThrough, castFresh, characterKey, portraitFor, sameWork, scopeKey, workPart } from "../lib/cast-scope";
import { scheduledEpisodes } from "../lib/episode-schedule";
import { combineTracks } from "../lib/theme-merge";
import type { Theme } from "../lib/types";

const original={anilistId:100,malId:200}, sequel={anilistId:101,malId:201}; // synthetic IDs, not catalogue data
const person={id:7,siteUrl:"https://anilist.co/character/7",image:{large:"https://example.invalid/global.png"}};
const record={work:original,character:"anilist:7",image:"https://example.invalid/season-one.png",evidence:"https://example.invalid/official-design"};
const late={...record,image:"https://example.invalid/episode-5.png",fromEpisode:5};
test("character design is limited to exact adaptation and watched episode",()=>{
  assert.equal(portraitFor(original,person,0,[record,late]).image,record.image);
  assert.equal(portraitFor(original,person,4,[record,late]).image,record.image);
  assert.equal(portraitFor(original,person,5,[record,late]).image,late.image);
  assert.equal(portraitFor(sequel,person,10,[record,late]).kind,"unverified");
  assert.equal(portraitFor({anilistId:100,malId:201},person,10,[record]).kind,"unverified");
  assert.equal(characterKey({...person,siteUrl:"https://myanimelist.net/character/7"}),"mal:7");
  assert.equal(characterKey({...person,siteUrl:"https://somewhere.invalid/character/7"}),undefined);
});
test("missing season ID never inherits preceding season",()=>{
  assert.deepEqual(workPart(original,[original,{anilistId:101}],1),{anilistId:101});
  assert.deepEqual(workPart(original,[original,{}],1),{});
  assert.notEqual(scopeKey(original),scopeKey(sequel));
  assert.equal(sameWork(original,{anilistId:100,malId:201}),false);
});
test("only aired episodes of the exact work trigger cast refresh",()=>{
  const live={...original,schedule:[{episode:1,at:100},{episode:2,at:200},{episode:3,at:300}]};
  assert.equal(airedThrough(original,live,250000),2);
  assert.equal(airedThrough(sequel,live,250000),0);
  assert.equal(castFresh({hasCast:true,status:"RELEASING",castAiredThrough:1},1000,2),false);
  assert.equal(castFresh({hasCast:true,status:"RELEASING",castAiredThrough:2},1000,2),true);
  assert.equal(castFresh({hasCast:false,status:"FINISHED"},1000,0),false);
  assert.equal(castFresh({hasCast:true,status:"FINISHED"},8*86400000,0),false);
});
test("AniList fallback returns only confirmed past dates and no invented titles or scores",()=>{
  const media={...original,airingSchedule:{nodes:[{episode:1,airingAt:100},{episode:2,airingAt:200},{episode:2,airingAt:200},{episode:3,airingAt:300}]}};
  const rows=scheduledEpisodes(original,media,250000);
  assert.deepEqual(rows.map(x=>x.mal_id),[2,1]);
  assert.equal(rows[0]?.title,"");
  assert.equal("score" in rows[0]!,false);
  assert.throws(()=>scheduledEpisodes(sequel,media,250000));
});
const theme=(title:string,artist:string,kind="OP",season:string|null=null):Theme=>({title,artist,kind,season,tvUrl:null,fullUrl:null});
test("merge explicitly observed Japanese and romanized aliases, keep ratings and links",()=>{
  const a={...theme("溺愛","柴田聡子"),tvUrl:"https://example.invalid/tv",sources:{A:1}};
  const b={...theme("Dekiai (溺愛)","Satoko Shibata (柴田聡子)","OP 1"),fullUrl:"https://example.invalid/full",sources:{B:2}};
  const rows=combineTracks([a],[b,a]);
  assert.equal(rows.length,1);
  assert.equal(rows[0]?.title,"Dekiai");
  assert.equal(rows[0]?.artist,"Satoko Shibata");
  assert.equal(rows[0]?.tvUrl,a.tvUrl);
  assert.equal(rows[0]?.fullUrl,b.fullUrl);
  assert.deepEqual(rows[0]?.sources,{A:1,B:2});
  assert.ok(rows[0]?.ratingAliases?.some(x=>x.kind==="OP"&&x.title==="溺愛"));
});
test("same artist/ordinal alone is not evidence; preserve separate OP/ED, seasons, versions",()=>{
  assert.equal(combineTracks([theme("曲","A")],[theme("Different song","A")]).length,2);
  assert.equal(combineTracks([theme("Song","A","OP","T1")],[theme("Song","A","OP","T2")]).length,2);
  assert.equal(combineTracks([theme("Song","A","OP")],[theme("Song","A","ED")]).length,2);
  assert.equal(combineTracks([theme("Song","A","OP 1")],[theme("Song","A","OP 2")]).length,2);
  assert.equal(combineTracks([theme("Song (acoustic)","A")],[theme("Song","A")]).length,2);
});
