const assert=require('node:assert/strict'),fs=require('node:fs'),Module=require('node:module'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpile(fs.readFileSync(f,'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}),f);
const schema=require('../lib/api-schemas/issue-report.ts').IssueReport;
let handler;
const load=Module._load;
Module._load=function(id,parent,...rest){
 if(id==='@tanstack/react-router')return {createFileRoute:()=>()=>({})};
 if(id==='@/lib/api-route')return {apiPost:o=>{handler=o.handler;return o},apiHandlers:x=>x,apiError:(status,message)=>Object.assign(Error(message),{status})};
 if(id==='@/lib/api-schemas/issue-report')return require('../lib/api-schemas/issue-report.ts');
 return load.call(this,id,parent,...rest);
};
require('../routes/api/public/report-issues.ts');
(async()=>{
 process.env.GITHUB_ISSUES_TOKEN='test-only-token';
 process.env.GITHUB_ISSUES_REPO='Anippon/anime-watch-planner';
 let privateRepo=true;
 let issue={number:11,title:'[app:cover] Imagen ausente',body:'Informe antiguo',html_url:'https://github.com/x/y/issues/11',updated_at:new Date().toISOString()};
 let writes=[];
 global.fetch=async (url,init)=>{
  const path=url.split('/repos/Anippon/anime-watch-planner')[1];
  if(path==='')return Response.json({private:privateRepo});
  if(path.startsWith('/issues?'))return Response.json([issue]);
  writes.push([path,init.method,JSON.parse(init.body)]);
  if(path==='/issues/11'&&init.method==='PATCH')issue={...issue,...JSON.parse(init.body)};
  return Response.json(issue);
 };
 const raw={issues:[{type:'cover',severity:'warning',title:'Imagen ausente',count:2,cases:[{title:'Exact Anime @everyone',malId:42,anilistId:55,reason:'Ausente',url:'https://s4.anilist.co/file/a_b.jpg?token=secret',attempts:['AniList: HTTP 503','Jikan: en pausa'],result:'Sin portada'},{title:'Exact Movie',reason:'Ausente'}]}],appVersion:'1.0',platform:'android'};
 const input=schema.parse(raw);
 assert.equal(input.issues[0].cases.length,2);
 const result=await handler({input});assert.equal(result.updated,1);assert.equal(result.created,0);
 assert.equal(writes.length,1);assert.equal(writes[0][1],'PATCH');
 const body=writes[0][2].body;
 assert.ok(body.includes('Exact Anime')&&body.includes('Exact Movie')&&body.includes('MAL 42')&&body.includes('HTTP 503')&&body.includes('a_b.jpg'));
 assert.ok(!body.includes('@everyone')&&!body.includes('token=secret'));
 assert.equal((await handler({input})).updated,0);assert.equal(writes.length,1);
 privateRepo=false;await assert.rejects(handler({input}),e=>e.status===403);assert.equal(writes.length,1);
 assert.equal(schema.safeParse({...raw,issues:[{...raw.issues[0],cases:undefined}]}).success,true);
 console.log('PASS: schema compatibility, detailed existing-issue upgrade same day, deduplication, private-only destination, redaction');
})().catch(e=>{console.error(e);process.exitCode=1;});
