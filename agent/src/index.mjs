import {accountIdentity,accountStorage,accountOperation,proposalKey,validProposalKey,signedProposal,validateReceipt} from "./account.mjs";
import { VERSION, DIRECT, buildCatalog, chooseModels, validateInput, parseProposal, quotaNextForProvider, quotaPolicy, validQuotaPolicy, providerEndpoint, requestBody } from './core.mjs';
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const error=(code,status)=>json({error:code},status);
async function authorized(req,env) {
  return matchingCode(req.headers.get('Authorization')||'',env);
}
async function matchingCode(provided,env) {
  const expected=env.AGENT_ACCESS_TOKEN;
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
// Only these official OpenRouter HTTPS hosts and API routes may receive its key.
// Never follow implicit redirects, and never forward a key to a login page,
// another provider, a different resource, or arbitrary query parameters.
const ROUTER_ORIGINS=new Set(['https://openrouter.ai','https://www.openrouter.ai']);
const ROUTER_FILTERS=new Map([['min_price','0'],['max_price','0'],['input_modalities','text'],['output_modalities','text']]);
const ROUTER_MODELS='/api/v1/models';
const ROUTER_CHAT='/api/v1/chat/completions';
function routerTarget(target,path){
  if(!ROUTER_ORIGINS.has(target.origin)||target.username||target.password||target.hash||![path,path+'/'].includes(target.pathname))return false;
  const seen=new Set();
  for(const [k,v] of target.searchParams){
    if(path!==ROUTER_MODELS||seen.has(k)||ROUTER_FILTERS.get(k)!==v)return false;
    seen.add(k);
  }
  return true;
}
// Workers needs request-scoped fetch with its global receiver. One deadline
// covers the whole bounded redirect chain and body read.
async function fetchJson(fetcher,url,init,ms,routerPath){
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),ms);
  try{
    let target=new URL(url),r;
    if(routerPath&&!routerTarget(target,routerPath))throw new Error('redirect-refused');
    for(let hops=0;;hops++){
      r=await fetcher(target.href,{...init,redirect:routerPath?'manual':'error',signal:controller.signal});
      if(r.redirected)throw new Error('redirect-refused');
      if(!routerPath||![301,302,303,307,308].includes(r.status))break;
      // GET catalogue: at most two hops. Inference POST: only redirects that
      // preserve method and body. Pricing is still checked locally on every call.
      if(hops>=2||(routerPath===ROUTER_CHAT&&![307,308].includes(r.status)))throw new Error('redirect-refused');
      const location=r.headers.get('Location');
      if(!location)throw new Error('redirect-refused');
      let next;try{next=new URL(location,target);}catch{throw new Error('redirect-refused');}
      if(!routerTarget(next,routerPath))throw new Error('redirect-refused');
      await r.body?.cancel().catch(()=>{});
      target=next;
    }
    if(!r.ok)return {ok:false,status:r.status};
    let data;try{data=await r.json();}catch(e){if(controller.signal.aborted)throw new Error('deadline');throw new Error('invalid-json');}
    return {ok:true,status:r.status,data,origin:target.origin};
  }catch(e){if(controller.signal.aborted)throw new Error('deadline');throw e;}
  finally{clearTimeout(timer);}
}
function safeFetchError(e){
  const m=typeof e?.message==='string'?e.message:'';
  if(m==='deadline'||e?.name==='TimeoutError'||e?.name==='AbortError')return 'timeout';
  if(m==='invalid-json')return 'invalid-json';
  if(/^HTTP_[0-9]{3}$/.test(m))return 'http-'+m.slice(5);
  if(/illegal invocation|incorrect this|incompatible receiver/i.test(m))return 'runtime-invocation';
  if(/redirect/i.test(m))return 'redirect-refused';
  if(/not a function|undefined.*function/i.test(m))return 'runtime-function';
  return e?.name==='TypeError'?'network-type-error':'network-error';
}
async function catalogue(env,fetcher) {
  let remote=[],routerOrigin='https://openrouter.ai',openrouterStatus=env.OPENROUTER_API_KEY?'unavailable':'not-configured';
  let openrouterDiagnostic=env.OPENROUTER_API_KEY?'catalogue-unreachable':'not-configured';
  if(env.OPENROUTER_API_KEY) try {
    // Authenticate catalogue discovery; only the pinned official API may receive the key.
    const r=await fetchJson(fetcher,'https://openrouter.ai/api/v1/models?min_price=0&max_price=0&input_modalities=text&output_modalities=text',{headers:{Authorization:`Bearer ${env.OPENROUTER_API_KEY}`}},8000,ROUTER_MODELS);
    if(r.ok){const d=r.data;if(Array.isArray(d?.data)){remote=d.data;routerOrigin=r.origin;openrouterStatus='catalogue-received';openrouterDiagnostic='catalogue-received';}else openrouterDiagnostic='invalid-catalogue';}
    else openrouterDiagnostic=`http-${r.status}`;
  }catch(e){openrouterDiagnostic=safeFetchError(e);/* fail closed: no stale pricing */}
  const models=buildCatalog(env,remote);
  const openrouterCount=models.filter(m=>m.provider==='openrouter').length;
  if(openrouterStatus==='catalogue-received'&&!openrouterCount)openrouterDiagnostic='no-eligible-free-models';
  // Metadata only, never vendor response bodies, URLs, prompts or secrets.
  if(env.OPENROUTER_API_KEY)console.log('OpenRouter catalogue:',openrouterDiagnostic,'entries:',remote.length,'eligible:',openrouterCount);
  return {models,openrouterStatus,openrouterDiagnostic,routerOrigin};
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
async function invoke(model,input,env,fetcher,routerOrigin) {
  if(model.provider==='cloudflare') {
    const {messages,max_tokens,stream}=requestBody(model,input);
    const data=await env.AI.run(model.id,{messages,max_tokens,stream,...(model.id==="@cf/qwen/qwen3.8-27b"?{reasoning_effort:"low"}:{})});
    return parseProposal(data?.response??data?.choices?.[0]?.message?.content,input.evidence.length);
  }
  const key=model.provider==='openrouter'?env.OPENROUTER_API_KEY:env[DIRECT[model.provider]?.key];
  const isRouter=model.provider==='openrouter';
  const response=await fetchJson(fetcher,isRouter?routerOrigin+ROUTER_CHAT:providerEndpoint(model.provider),{method:'POST',headers:{'Authorization':`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify(requestBody(model,input))},18000,isRouter?ROUTER_CHAT:undefined);
  if(!response.ok) throw new Error(`HTTP_${response.status}`);
  const data=response.data;
  return parseProposal(data?.choices?.[0]?.message?.content,input.evidence.length);
}
export class AgentQuota {
  constructor(ctx,env){this.ctx=ctx;this.env=env;}
  async fetch(req){
    if(req.method!=='POST')return error('METHOD',405);
    const path=new URL(req.url).pathname;
    if(path.startsWith('/account/')){
      try{return json(accountOperation(this.ctx.storage,path.slice(9),await readBounded(req,32000)));}
      catch{return error('INVALID_ACCOUNT_OPERATION',400);}
    }
    let reservation;try{reservation=await readBounded(req,4000);}catch{return error('INVALID_QUOTA',400);}
    const {policy,provider,model}=reservation??{};
    if(!validQuotaPolicy(policy)||!policy.byProvider.some(p=>p.provider===provider))return error('INVALID_QUOTA',400);
    const result=this.ctx.storage.transactionSync(()=>{
      const sql=this.ctx.storage.sql;
      sql.exec('CREATE TABLE IF NOT EXISTS counters (id INTEGER PRIMARY KEY, value TEXT NOT NULL)');
      const row=sql.exec('SELECT value FROM counters WHERE id=1').toArray()[0];
      const next=quotaNextForProvider(row?JSON.parse(row.value):null,Date.now(),policy,provider,model);
      if(next.allowed)sql.exec('INSERT INTO counters(id,value) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET value=excluded.value',JSON.stringify(next.state));
      return {allowed:next.allowed,remaining:next.remaining,reason:next.reason};
    });
    return json(result);
  }
}
// Dependency injection makes tests deterministic and never calls real APIs with secrets.
export function createHandler(fetcher=(url,init)=>globalThis.fetch(url,init)) {
  return async (req,env)=>{
    const url=new URL(req.url),path=url.pathname;
    let identity;
    if(req.headers.get('X-Agent-Auth')==='account'){
      identity=await accountIdentity(req,env,fetcher);
      if(identity.code)return error(identity.code,identity.status);
      try{
        if(path==='/v1/account'&&req.method==='GET')return json(await accountStorage(env,identity,'status'));
        if(path==='/v1/account/link'&&req.method==='POST'){
          let code;try{({code}=await readBounded(req,1000));}catch{return error('INVALID_INPUT',400);}
          if(typeof code!=='string'||!await matchingCode('Bearer '+code,env))return error('UNAUTHORIZED',401);
          return json(await accountStorage(env,identity,'link'));
        }
        if(path==='/v1/account/unlink'&&req.method==='POST')return json(await accountStorage(env,identity,'unlink'));
        if(path==='/v1/account/proposal'){
          const key=url.searchParams.get('key');
          if(!validProposalKey(key))return error('INVALID_INPUT',400);
          if(req.method==='GET')return json(await accountStorage(env,identity,'latest',{key}));
          if(req.method==='DELETE')return json(await accountStorage(env,identity,'delete',{key}));
          if(req.method==='POST'){
            let receipt;try{receipt=await readBounded(req,32000);}catch{return error('INVALID_INPUT',400);}
            if(!await validateReceipt(env,identity.userId,key,receipt))return error('INVALID_INPUT',400);
            return json(await accountStorage(env,identity,'put',{key,id:receipt.id,value:receipt.value}));
          }
          return error('METHOD',405);
        }
        if(path==='/v1/account/history'&&req.method==='GET'){
          const key=url.searchParams.get('key'),before=Number(url.searchParams.get('before')??Number.MAX_SAFE_INTEGER);
          if(!validProposalKey(key)||!Number.isSafeInteger(before)||before<1)return error('INVALID_INPUT',400);
          return json(await accountStorage(env,identity,'history',{key,before}));
        }
        if(!(await accountStorage(env,identity,'status')).linked)return error('ACCOUNT_NOT_LINKED',403);
      }catch{return error('ACCOUNT_NOT_READY',503);}
    }else{
      if(path==='/v1/account'||path.startsWith('/v1/account/'))return error('ACCOUNT_AUTH_REQUIRED',401);
      if(!await authorized(req,env))return error('UNAUTHORIZED',401);
    }
    const modern=req.headers.get('X-Agent-Quota-Protocol')==='2';
    if(path==='/v1/config'&&req.method==='GET'){
      const {routerOrigin:_internal,...cat}=await catalogue(env,fetcher);
      const policy=quotaPolicy(env,cat.models,modern);
      return json({version:VERSION,checkedAt:new Date().toISOString(),...cat,dailyLimit:modern?policy.dailyLimit:Math.max(1,policy.dailyLimit),...(modern?{quotaByProvider:policy.byProvider,quotaByModel:policy.byModel,minuteLimit:policy.minuteLimit}:{}),providers:['openrouter','cloudflare',...Object.keys(DIRECT)],mode:'free-only',automaticWrites:false});
    }
    if(path!=='/v1/review'||req.method!=='POST')return error('NOT_FOUND',404);
    let input;try{input=validateInput(await readBounded(req));}catch{return error('INVALID_INPUT',400);}
    if(!env.QUOTA)return error('QUOTA_NOT_READY',503);
    const {models,routerOrigin}=await catalogue(env,fetcher);
    let candidates;try{candidates=chooseModels(models,input.preferred,input.task,Infinity);}catch{return error('MODEL_NOT_AVAILABLE',409);}
    if(!candidates.length)return error('NO_FREE_MODELS',503);
    const external=await anilistEvidence(input,fetcher);
    if(external.status==='identity-mismatch')return error('IDENTITY_MISMATCH',409);
    input.evidence=[...external.rows,...input.evidence].slice(0,8);
    const quota=env.QUOTA.get(env.QUOTA.idFromName('owner-global'));
    const policy=quotaPolicy(env,models,modern), exhausted=new Set(),exhaustedModels=new Set();
    let attempts=0;const attemptErrors=[];const maxAttempts=Math.min(6,candidates.length);
    for(const model of candidates){
      if(attempts>=maxAttempts)break;
      if(exhausted.has(model.provider)||exhaustedModels.has(`${model.provider}/${model.id}`))continue;
      let count;try{
        const res=await quota.fetch('https://internal/reserve',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({policy,provider:model.provider,model:model.id})});
        if(!res.ok)throw Error();count=await res.json();
        if(typeof count.allowed!=='boolean'||!Number.isSafeInteger(count.remaining)||count.remaining<0||count.remaining>policy.dailyLimit)throw Error();
      }catch{return error('QUOTA_NOT_READY',503);}
      if(!count.allowed){
        if(count.reason==='provider'){exhausted.add(model.provider);continue;}
        if(count.reason==='model'){exhaustedModels.add(`${model.provider}/${model.id}`);continue;}
        return error('FREE_QUOTA_REACHED',429);
      }
      attempts++;
      try{
        const result=await invoke(model,input,env,fetcher,routerOrigin);
        const proposal={...result,model:{provider:model.provider,id:model.id},remaining:count.remaining,sourceStatus:external.status,evidenceLabels:result.evidenceIndices.map(i=>input.evidence[i].source),checkedAt:new Date().toISOString()};
        // Persist once; storage failure must never trigger another paid/quota-consuming inference.
        if(identity){
          const key=proposalKey(input.ids,input.adaptation);
          if(key){
            let persisted=false,receipt;
            const id=crypto.randomUUID(),value={proposal,task:input.task,sourceLabels:proposal.evidenceLabels,adaptation:input.adaptation,question:input.text};
            try{persisted=(await accountStorage(env,identity,'put',{key,id,value})).persisted===true;}catch{/* report explicitly, do not retry a model */}
            if(!persisted)try{receipt=await signedProposal(env,identity.userId,key,id,value);}catch{/* no unsigned imports */}
            return json({...proposal,persisted,...(receipt?{receipt}:{})});
          }
        }
        return json(proposal);
      }catch(e){attemptErrors.push(`${model.provider}/${model.id}: ${safeFetchError(e)}`);}
    }
    return attempts?json({error:'PROVIDERS_UNAVAILABLE',attempted:attemptErrors.slice(0,4)},503):error('FREE_QUOTA_REACHED',429);
  };
}
export default {fetch:createHandler()};

