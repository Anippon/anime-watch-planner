// Node 22.13+ and the Expo project's TypeScript devDependency.
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const ts=require('typescript');
const fs=require('node:fs');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpile(fs.readFileSync(f,'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}),f);
const {CACHE_SCHEMA}=require('../lib/cache-schema.ts');
const {localCatalogQuery}=require('../lib/catalog-query.ts');
const {offlineWork}=require('../lib/catalog-record.ts');
const db=new DatabaseSync(':memory:');
db.exec(CACHE_SCHEMA);
const put=db.prepare('INSERT INTO offline_catalog VALUES (?,?,?,?,?,?,?,?,?)');
const save=db.prepare('INSERT INTO catalog_seen VALUES (?,?,?,?,?,?,?,?)');
function base(mal,ani,year,season,title='Title '+mal){
 const w={malId:mal,anilistId:ani,year,season,title,format:'TV',status:'FINISHED',cover:'https://example.test/cover.jpg',startDate:null,source:'Anime Offline Database'};
 put.run('rev','mal-'+mal,mal,ani,title.toLowerCase(),title.toLowerCase(),'TV','FINISHED',JSON.stringify(w));
}
function seen(mal,ani,extra={}){
 const title='Title '+mal;
 const w={malId:mal,anilistId:ani,title,format:'TV',status:'FINISHED',source:'MyAnimeList',...extra};
 save.run(mal?'mal-'+mal:'al-'+ani,mal,ani,title.toLowerCase(),title.toLowerCase(),'TV','FINISHED',JSON.stringify(w));
}
function query(extra={},rev='rev',size=20){
 const {sql,params}=localCatalogQuery({q:'',page:1,format:'ALL',status:'all',...extra},rev||undefined,size);
 return db.prepare(sql).all(...params).map(row=>JSON.parse(row.payload));
}
base(1,101,2017,'SPRING');base(2,102,2017,'SPRING');base(3,103,2017,'WINTER');
base(4,104,2017,null);base(5,105,2018,'SPRING');base(6,106,2017,'SPRING');
seen(1,101,{score:9.8,votes:100,popularity:1000});
seen(2,null,{score:8.9,votes:500000,popularity:900000,cover:null});
seen(3,103,{score:9,votes:100000}); // legacy follower count
seen(4,104,{score:8.1,votes:15,popularity:30,startDate:'2017-04-02'});
seen(5,555,{score:10,votes:100,popularity:200}); // conflicting AniList ID
seen(null,106,{source:'AniList',score:8.5,votes:null,popularity:250});
assert.deepEqual(query({year:'2017',season:'SPRING',minScore:'8',order:'score'}).map(x=>x.malId),[1,2,4]); // la nota mínima solo usa la nota original de MAL: la obra 6 (AniList 8.5) queda fuera
assert.deepEqual(query({year:'2017',minVotes:'100',order:'popularity'}).map(x=>x.malId),[2,1]);
const legacy=query({q:'title 3'})[0];assert.equal(legacy.votes,null);assert.equal(legacy.popularity,100000);
assert.equal(query({q:'title 2'})[0].cover,'https://example.test/cover.jpg');
assert.equal(query({q:'title 6'})[0].anilistId,106);
assert.equal(query({year:'2018',q:'title 5'})[0].score,undefined);
assert.equal(query({year:'2017',season:'SPRING',order:'score'},'rev',2)[0].malId,1);
assert.equal(query({year:'2017',season:'SPRING',order:'score',page:2},'rev',2)[0].malId,6);
assert.equal(query({q:'title 3'},null)[0].votes,null);
assert.equal(offlineWork({title:'Test',sources:['https://myanimelist.net/anime/10'],animeSeason:{year:2017,season:'UNDEFINED'}}).season,null);
db.exec('BEGIN');
for(let i=1000;i<32000;i++)base(i,i+100000,2000+i%25,['WINTER','SPRING','SUMMER','FALL'][i%4]);
db.exec('COMMIT');
const start=performance.now();
const rows=query({year:'2017',season:'SPRING',order:'alpha'});
assert.equal(rows.length,21);
console.log('PASS: 10 assertions + 31,000 synthetic entries; query '+Math.round(performance.now()-start)+'ms on local host, not Android');
// Género y estudio se filtran en SQL antes de paginar; una obra sin esos datos no coincide.
{
 const w={malId:900,anilistId:9900,year:2011,season:'FALL',title:'Genre Work',format:'TV',status:'FINISHED',cover:null,startDate:null,genres:['action','science fiction'],studios:['madhouse'],source:'Anime Offline Database'};
 put.run('rev','mal-900',900,9900,'genre work','genre work','TV','FINISHED',JSON.stringify(w));
 assert.deepEqual(query({genre:'sci-fi'}).map(x=>x.malId),[900]);
 assert.deepEqual(query({genre:'action',studio:'MadHouse'}).map(x=>x.malId),[900]);
 assert.deepEqual(query({genre:'romance',q:'genre work'}),[]);
 assert.deepEqual(query({studio:'bones',q:'genre work'}),[]);
 const parsed=offlineWork({title:'X',sources:['https://myanimelist.net/anime/77'],tags:['Action','Comedy'],studios:['Bones'],type:'TV',status:'FINISHED'});
 assert.deepEqual(parsed.genres,['action','comedy']);assert.deepEqual(parsed.studios,['bones']);
 console.log('PASS genre/studio');
}
// «En mi lista», «Por descubrir» y «Solo sin nota» se aplican en SQL antes de paginar.
{
 const scored={malId:901,anilistId:9901,year:2012,title:'Library Scored',format:'TV',status:'FINISHED',cover:null,startDate:null,score:8.4,votes:1000,popularity:5000,source:'MyAnimeList'};
 const blank={malId:902,anilistId:9902,year:2012,title:'Library Unscored',format:'TV',status:'NOT_YET_RELEASED',cover:null,startDate:null,source:'Anime Offline Database'};
 put.run('rev','mal-901',901,9901,'library scored','library scored','TV','FINISHED',JSON.stringify(scored));
 put.run('rev','mal-902',902,9902,'library unscored','library unscored','TV','NOT_YET_RELEASED',JSON.stringify(blank));
 assert.deepEqual(query({q:'library',library:'in',libraryMal:[901],libraryAni:[]}).map(x=>x.malId),[901]);
 assert.deepEqual(query({q:'library',library:'in',libraryMal:[],libraryAni:[9902]}).map(x=>x.malId),[902]);
 assert.deepEqual(query({q:'library',library:'out',libraryMal:[901],libraryAni:[]}).map(x=>x.malId),[902]);
 assert.deepEqual(query({q:'library',library:'in',libraryMal:[],libraryAni:[]}),[]);
 assert.deepEqual(query({q:'library',unscored:true}).map(x=>x.malId),[902]);
 console.log('PASS library/unscored');
}
