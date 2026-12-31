import { test,expect } from "bun:test";
import { Database } from "bun:sqlite";
import { CACHE_SCHEMA } from "../lib/cache-schema";
import { offlineWork,decodeUtf8,catalogWhere,normalizeTitle,searchable } from "../lib/catalog-record";

const sample=(title:string,id:number,type="TV",status="FINISHED")=>({
  title,sources:[`https://myanimelist.net/anime/${id}`,`https://anilist.co/anime/${id+10000}`],
  episodes:12,type,status,animeSeason:{year:2019,season:"SPRING"},synonyms:["フルーツバスケット"],picture:"https://example.org/poster.jpg",
});
test("exact identifiers, historical year, Japanese search, no fabricated day",()=>{
  const w=offlineWork(sample("Fruits Basket",38680))!;
  expect(w.malId).toBe(38680);expect(w.anilistId).toBe(48680);
  expect(w.year).toBe(2019);expect(w.startDate).toBeNull();
  expect(w.source).toBe("Anime Offline Database");
  expect(searchable(w)).toContain("フルーツハスケット".normalize("NFKD").replace(/\p{M}/gu,""));
  expect(normalizeTitle("  Sōma  ")).toBe("soma");
});
test("reject missing and ambiguous identity rather than join by title",()=>{
  expect(offlineWork({title:"Fruits Basket",sources:["https://kitsu.app/anime/1"]})).toBeNull();
  expect(offlineWork({...sample("Fruits Basket",38680),sources:["https://myanimelist.net/anime/38680","https://myanimelist.net/anime/120"]})).toBeNull();
  expect(offlineWork({...sample("preview",12),type:"PV"})).toBeNull();
});
test("complete JSONL lines retain Japanese and accented characters",()=>{
  const line='{"title":"フルーツバスケット — Kyō"}';
  const bytes=new TextEncoder().encode(line);
  const split=bytes.indexOf(0xe3)+1;
  const joined=new Uint8Array(bytes.length);joined.set(bytes.slice(0,split));joined.set(bytes.slice(split),split);
  expect(decodeUtf8(joined)).toBe(line);
});
test("SQLite uses revision isolated rows, safe filters, pagination and cache restart",()=>{
  const path="/tmp/anime-phase1-cache-test-"+Date.now()+".db";
  let db=new Database(path);
  db.exec(CACHE_SCHEMA);
  const insert=db.query("INSERT INTO offline_catalog(revision,key,mal,ani,title,search,format,status,payload) VALUES (?,?,?,?,?,?,?,?,?)");
  for(let i=1;i<=45;i++){
    const w=offlineWork(sample("Anime "+String(i).padStart(2,"0"),i,i===45?"MOVIE":"TV",i>40?"ONGOING":"FINISHED"))!;
    insert.run("current","mal-"+i,w.malId,w.anilistId,normalizeTitle(w.title),searchable(w),w.format,w.status,JSON.stringify(w));
  }
  const old=offlineWork(sample("Old snapshot",500))!;
  insert.run("staged","mal-500",500,10500,"old",searchable(old),old.format,old.status,JSON.stringify(old));
  const {criteria,params}=catalogWhere({q:"anime",format:"TV",status:"all"});
  const sql="SELECT payload FROM offline_catalog WHERE revision=? AND "+criteria.join(" AND ")+" ORDER BY title,key LIMIT ? OFFSET ?";
  expect(db.query(sql).all("current",...params,21,0)).toHaveLength(21);
  expect(db.query(sql).all("current",...params,21,40)).toHaveLength(4);
  const live=catalogWhere({q:"anime",format:"MOVIE",status:"airing"});
  expect(db.query("SELECT key FROM offline_catalog WHERE revision=? AND "+live.criteria.join(" AND ")).all("current",...live.params)).toEqual([{key:"mal-45"}]);
  const injection=catalogWhere({q:"' OR 1=1 --",format:"ALL",status:"all"});
  expect(db.query("SELECT key FROM offline_catalog WHERE "+injection.criteria.join(" AND ")).all(...injection.params)).toHaveLength(0);
  db.query("INSERT INTO cache_entries(key,value) VALUES (?,?)").run("active",JSON.stringify({revision:"current"}));
  db.close();db=new Database(path);
  expect(JSON.parse((db.query("SELECT value FROM cache_entries WHERE key='active'").get() as {value:string}).value)).toEqual({revision:"current"});
  expect(db.query("SELECT key FROM offline_catalog WHERE revision='current'").all()).toHaveLength(45);
  db.close();
  // Bun test can run repeatedly without leaving files.
  require("node:fs").rmSync(path,{force:true});
  require("node:fs").rmSync(path+"-wal",{force:true});
  require("node:fs").rmSync(path+"-shm",{force:true});
});
