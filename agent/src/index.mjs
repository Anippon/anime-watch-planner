import { VERSION, DIRECT, buildCatalog, chooseModels, validateInput, parseProposal, quotaNextForProvider, quotaPolicy, validQuotaPolicy, providerEndpoint, requestBody } from './core.mjs';
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const error=(code,status)=>json({error:code},status);
async function authorized(req,env) {
  const expected=env.AGENT_ACCESS_TOKEN;
  const provided=req.headers.get('Authorization')||'';
  if(typeof expected!=='string'||expected.length<32||provided.length>300||!provided.startsWith('Bearer '))return false;
  const encoder=new TextEncoder();
  const [a,b]=await Promise.all([crypto.subtle.digest('SHA-256',encoder.encode(provided.slice(7))),crypto.subtle.digest('SHA-256',encoder.encode(expected))]);
  let diff=0;const aa=new Uint8Array(a),bb=new Uint8Array(b);for(let i=0;i<aa.length;i++)diff|=aa[i]^bb[i];return diff===0;
}
async function readBounded(req,max=20000) {
  if(Number(req.headers.get('Content-Length'))>max||!req.body) throw new Error('BODY_LIMIT');
  const reader=req.body.getReader();const chunks=[];let len=0;
  try {while(true){const {done,value}=await reader.read();if(done)break;len+=value.length;if(len>max){await reader.cancel();throw new Error('BODY_LIMIT');}chunks.push(value);}}finally{reader.releaseLock();}
  const buf=new Uint8Array(len);let offset=0;for(const chunk of chunks){buf.set(chunk,offset);offset+=chunk.length;}
  return JSON.parse(new TextDecoder().decode(buf));
}
// Workers requires a request-scoped fetch with the correct global receiver. Keep
// timeouts compatible with its runtime, and clear timers after reading the body.
async function fetchJson(fetcher,url,init,ms){
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),ms);
  try{
    const r=await fetcher(url,{...init,redirect:'error',signal:controller.signal});
    if(!r.ok)return {ok:false,status:r.status};
    let data;try{data=await r.json();}catch(e){if(controller.signal.aborted)throw new Error('deadline');throw new Error('invalid-json');}
    return {ok:true,status:r.status,data};
  }catch(e){if(controller.signal.aborted)throw new Error('deadline');throw e;}
  finally{clearTimeout(timer);}
}
function safeFetchError(e){
  const m=typeof e?.message==='string'?e.message:'';
  if(m==='deadline'||e?.name==='TimeoutError'||e?.name==='AbortError')return 'timeout';
  if(m==='invalid-json')return 'invalid-json';
  if(/illegal invocation|incorrect this|incompatible receiver/i.test(m))return 'runtime-invocation';
  if(/redirect/i.test(m))return 'redirect-refused';
  if(/not a function|undefined.*function/i.test(m))return 'runtime-function';
  return e?.name==='TypeError'?'network-type-error':'network-error';
}
async function catalogue(env,fetcher) {
  let remote=[],openrouterStatus=env.OPENROUTER_API_KEY?'unavailable':'not-configured';
  let openrouterDiagnostic=env.OPENROUTER_API_KEY?'catalogue-unreachable':'not-configured';
  if(env.OPENROUTER_API_KEY) try {
    // Authenticate catalogue discovery, not just inference. Never follow redirects with the key.
    const r=await fetchJson(fetcher,'https://openrouter.ai/api/v1/models?min_price=0&max_price=0&input_modalities=text&output_modalities=text',{headers:{Authorization:`Bearer ${env.OPENROUTER_API_KEY}`}},8000);
    if(r.ok){const d=r.data;if(Array.isArray(d?.data)){remote=d.data;openrouterStatus='catalogue-received';openrouterDiagnostic='catalogue-received';}else openrouterDiagnostic='invalid-catalogue';}
    else openrouterDiagnostic=`http-${r.status}`;
  }catch(e){openrouterDiagnostic=safeFetchError(e);/* fail closed: no stale pricing */}
  const models=buildCatalog(env,remote);
  const openrouterCount=models.filter(m=>m.provider==='openrouter').length;
  if(openrouterStatus==='catalogue-received'&&!openrouterCount)openrouterDiagnostic='no-eligible-free-models';
  // Metadata only, never vendor response bodies, URLs, prompts or secrets.
  if(env.OPENROUTER_API_KEY)console.log('OpenRouter catalogue:',openrouterDiagnostic,'entries:',remote.length,'eligible:',openrouterCount);
  return {models,openrouterStatus,openrouterDiagnostic};
}
// One bounded, keyless lookup by exact ID. Do not use name search or infer other seasons.
async function anilistEvidence(input,fetcher) {
  if(input.task==="translate"||!Object.keys(input.ids).length)return {rows:[],status:"not-requested"};
  try{
    const query=`query($id:Int,$mal:Int){Media(id:$id,idMal:$mal,type:ANIME){id idMal title{romaji english native} format status episodes seasonYear siteUrl characters(page:1,perPage:12,sort:[ROLE,RELEVANCE]){pageInfo{hasNextPage} edges{role node{id name{full}}}}}}`;
    const res=await fetchJson(fetcher,'https://graphql.anilist.co',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query,variables:{id:input.ids.anilist??null,mal:input.ids.anilist?null:input.ids.mal??null}})},7000);
    if(!res.ok)return {rows:[],status:"unavailable"};
    const data=res.data,m=data?.data?.Media;
    if(!m||data.errors?.length)return {rows:[],status:"unavailable"};
    if((input.ids.anilist&&m.id!==input.ids.anilist)||(input.ids.mal&&m.idMal!==input.ids.mal))return {rows:[],status:"identity-mismatch"};
    const identity=[m.title?.romaji,m.format,m.seasonYear,m.status,m.episodes?`${m.episodes} episodios`:null,`AniList ${m.id}`,m.idMal?`MAL ${m.idMal}`:null].filter(Boolean).join(' · ');
    const cast=(m.characters?.edges??[]).map(e=>`${e.role}: ${e.node?.name?.full??''} (ID ${e.node?.id??'?'})`).join('; ');
    return {status:"checked",rows:[{source:`AniList ${m.id} · datos actuales`,text:identity.slice(0,900)},{source:`AniList ${m.id} · reparto parcial`,text:(cast+". Lista parcial; no verifica que el retrato corresponda a esta temporada.").slice(0,900)}]};
  }catch{return {rows:[],status:"unavailable"};}
}
async function invoke(model,input,env,fetcher) {
  if(model.provider==='cloudflare') {
    const {messages,max_tokens,stream}=requestBody(model,input);
    const data=await env.AI.run(model.id,{messages,max_tokens,stream,...(model.id==="@cf/qwen/qwen3.8-27b"?{reasoning_effort:"low"}:{})});
    return parseProposal(data?.response??data?.choices?.[0]?.message?.content,input.evidence.length);
  }
  const key=model.provider==='openrouter'?env.OPENROUTER_API_KEY:env[DIRECT[model.provider]?.key];
  const response=await fetchJson(fetcher,providerEndpoint(model.provider),{method:'POST',headers:{'Authorization':`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify(requestBody(model,input))},18000);
  if(!response.ok) throw new Error(`HTTP_${response.status}`);
  const data=response.data;
  return parseProposal(data?.choices?.[0]?.message?.content,input.evidence.length);
}
export class AgentQuota {
  constructor(ctx,env){this.ctx=ctx;this.env=env;}
  async fetch(req){
    if(req.method!=='POST')return error('METHOD',405);
    let reservation;try{reservation=await readBounded(req,4000);}catch{return error('INVALID_QUOTA',400);}
    const {policy,provider}=reservation??{};
    if(!validQuotaPolicy(policy)||!policy.byProvider.some(p=>p.provider===provider))return error('INVALID_QUOTA',400);
    const result=this.ctx.storage.transactionSync(()=>{
      const sql=this.ctx.storage.sql;
      sql.exec('CREATE TABLE IF NOT EXISTS counters (id INTEGER PRIMARY KEY, value TEXT NOT NULL)');
      const row=sql.exec('SELECT value FROM counters WHERE id=1').toArray()[0];
      const next=quotaNextForProvider(row?JSON.parse(row.value):null,Date.now(),policy,provider);
      if(next.allowed)sql.exec('INSERT INTO counters(id,value) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET value=excluded.value',JSON.stringify(next.state));
      return {allowed:next.allowed,remaining:next.remaining,reason:next.reason};
    });
    return json(result);
  }
}
// Dependency injection makes tests deterministic and never calls real APIs with secrets.
export function createHandler(fetcher=(url,init)=>globalThis.fetch(url,init)) {
  return async (req,env)=>{
    const path=new URL(req.url).pathname;
    if(!await authorized(req,env))return error('UNAUTHORIZED',401);
    const modern=req.headers.get('X-Agent-Quota-Protocol')==='2';
    if(path==='/v1/config'&&req.method==='GET'){
      const cat=await catalogue(env,fetcher);
      const policy=quotaPolicy(env,cat.models,modern);
      return json({version:VERSION,checkedAt:new Date().toISOString(),...cat,dailyLimit:modern?policy.dailyLimit:Math.max(1,policy.dailyLimit),...(modern?{quotaByProvider:policy.byProvider,minuteLimit:policy.minuteLimit}:{}),providers:['openrouter','cloudflare',...Object.keys(DIRECT)],mode:'free-only',automaticWrites:false});
    }
    if(path!=='/v1/review'||req.method!=='POST')return error('NOT_FOUND',404);
    let input;try{input=validateInput(await readBounded(req));}catch{return error('INVALID_INPUT',400);}
    if(!env.QUOTA)return error('QUOTA_NOT_READY',503);
    const {models}=await catalogue(env,fetcher);
    let candidates;try{candidates=chooseModels(models,input.preferred,input.task,Infinity);}catch{return error('MODEL_NOT_AVAILABLE',409);}
    if(!candidates.length)return error('NO_FREE_MODELS',503);
    const external=await anilistEvidence(input,fetcher);
    if(external.status==='identity-mismatch')return error('IDENTITY_MISMATCH',409);
    input.evidence=[...external.rows,...input.evidence].slice(0,8);
    const quota=env.QUOTA.get(env.QUOTA.idFromName('owner-global'));
    const policy=quotaPolicy(env,models,modern), exhausted=new Set();
    let attempts=0;
    for(const model of candidates){
      if(attempts>=3)break;
      if(exhausted.has(model.provider))continue;
      let count;try{
        const res=await quota.fetch('https://internal/reserve',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({policy,provider:model.provider})});
        if(!res.ok)throw Error();count=await res.json();
        if(typeof count.allowed!=='boolean'||!Number.isSafeInteger(count.remaining)||count.remaining<0||count.remaining>policy.dailyLimit)throw Error();
      }catch{return error('QUOTA_NOT_READY',503);}
      if(!count.allowed){
        if(count.reason==='provider'){exhausted.add(model.provider);continue;}
        return error('FREE_QUOTA_REACHED',429);
      }
      attempts++;
      try{const result=await invoke(model,input,env,fetcher);return json({...result,model:{provider:model.provider,id:model.id},remaining:count.remaining,sourceStatus:external.status,evidenceLabels:result.evidenceIndices.map(i=>input.evidence[i].source),checkedAt:new Date().toISOString()});}catch{/* no provider content or secrets in logs; try the next strictly allowed model */}
    }
    return attempts?error('PROVIDERS_UNAVAILABLE',503):error('FREE_QUOTA_REACHED',429);
  };
}
export default {fetch:createHandler()};

