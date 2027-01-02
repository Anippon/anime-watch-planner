import test from 'node:test';
import assert from 'node:assert/strict';
import {buildCatalog,chooseModels,freeOpenRouter,validateInput,parseProposal,quotaNext,quotaNextForProvider,quotaPolicy,validQuotaPolicy,requestBody} from '../src/core.mjs';
import {createHandler,AgentQuota} from '../src/index.mjs';
const token='a'.repeat(48);
const free={id:'org/text:free',name:'Text Free',architecture:{input_modalities:['text'],output_modalities:['text']},pricing:{prompt:'0',completion:'0',request:'0'}};
const groq={FREE_CONFIRMED:'groq',GROQ_API_KEY:'fake-key',FREE_GROQ_MODELS:'model-a,model-b'};
const input={task:'audit',title:'Steins;Gate 0',adaptation:'2018 TV',ids:{mal:30484,anilist:21127},text:'Revisa la identidad',evidence:[{source:'local',text:'Steins;Gate 0'}]};
const request=(body=input,path='/v1/review',auth=token)=>new Request('https://test.workers.dev'+path,{method:body?'POST':'GET',headers:{Authorization:`Bearer ${auth}`,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
const env=(extra={})=>({AGENT_ACCESS_TOKEN:token,OPENROUTER_API_KEY:'fake-or',...groq,...extra});
const quota=(allowed=true)=>({idFromName:x=>x,get:()=>({fetch:async()=>Response.json({allowed,remaining:39})})});
const good=()=>Response.json({choices:[{message:{content:JSON.stringify({reply:'Propuesta',uncertainty:'Verificar',evidenceIndices:[0]})}}]});
const anilist=()=>Response.json({data:{Media:{id:21127,idMal:30484,title:{romaji:'Steins;Gate 0'},format:'TV',status:'FINISHED',episodes:23,seasonYear:2018,characters:{edges:[{role:'MAIN',node:{id:1,name:{full:'Mayuri'}}}]}}}});
test('rejects paid routers, image-only and any nonzero cost',()=>{
  assert.equal(freeOpenRouter(free),true);
  for(const m of [{...free,id:'openrouter/auto'},{...free,pricing:{prompt:'0',completion:'0.0001'}},{...free,pricing:{prompt:'0',completion:'0',request:'1'}},{...free,pricing:{prompt:'0'}},{...free,architecture:{input_modalities:['text'],output_modalities:['image']}}])assert.equal(freeOpenRouter(m),false);
});
test('direct provider requires both opt-in and explicit models + key',()=>{
  assert.equal(buildCatalog({GROQ_API_KEY:'key',FREE_GROQ_MODELS:'a'}).length,0);
  assert.equal(buildCatalog({FREE_CONFIRMED:'groq',FREE_GROQ_MODELS:'a'}).length,0);
  assert.equal(buildCatalog(groq).length,2);
});
test('fallback prioritizes another provider and never uses unknown preference',()=>{
  const cat=buildCatalog(env(),[free]);assert.deepEqual(chooseModels(cat).map(m=>m.provider),['openrouter','groq','groq']);assert.throws(()=>chooseModels(cat,'paid/model'));
  assert.equal(requestBody(cat[0],validateInput(input)).provider.max_price.prompt,0);
});
test('Gemini 3.5 Flash-Lite is primary when Gemini 3.1 is enabled, while explicit preferences and other-provider fallback remain available',()=>{
  const cat=buildCatalog(env({FREE_CONFIRMED:'gemini,groq',GEMINI_API_KEY:'fake-gemini',FREE_GEMINI_MODELS:'gemini-3.1-flash-lite',FREE_GROQ_MODELS:'model-a'}),[free]);
  assert.equal(chooseModels(cat,undefined,'question')[0].provider,'gemini');
  assert.equal(chooseModels(cat,undefined,'question')[0].id,'gemini-3.5-flash-lite');
  assert.ok(cat.some(m=>m.provider==='gemini'&&m.id==='gemini-3.1-flash-lite'));
  assert.ok(cat.some(m=>m.provider==='gemini'&&m.id==='gemini-3.5-flash-lite'));
  assert.equal(chooseModels(cat,'groq/model-a','question')[0].provider,'groq');
  assert.equal(chooseModels(cat,undefined,'question')[1].provider,'openrouter');
});
test('audit requires exact ID and adaptation; unsupported tasks blocked',()=>{
  assert.throws(()=>validateInput({...input,ids:{}}));assert.throws(()=>validateInput({...input,adaptation:''}));assert.throws(()=>validateInput({...input,ids:{mal:-1}}));assert.throws(()=>validateInput({...input,task:'write'}));
});
test('proposal rejects invalid JSON/indices and ignores write commands',()=>{
  assert.throws(()=>parseProposal('{"reply":"ok","uncertainty":"","evidenceIndices":[3]}',2));
  const safe=parseProposal('{"reply":"ok","uncertainty":"?","evidenceIndices":[0],"write":true}',1);assert.equal(safe.status,'proposal');assert.equal(safe.write,undefined);
});
test('daily and minute limits persist and reset independently',()=>{
  const a=quotaNext(null,0,2,1);assert.equal(a.remaining,1);assert.equal(quotaNext(a.state,1,2,1).allowed,false);
  const b=quotaNext(a.state,60001,2,1);assert.equal(b.allowed,true);assert.equal(quotaNext(b.state,120001,2,1).allowed,false);assert.equal(quotaNext(b.state,86400000,2,1).remaining,1);
});
test('unauthorized never calls any vendor',async()=>{
  const h=createHandler(()=>{throw Error('unexpected fetch')});assert.equal((await h(request(null,'/v1/config','wrong'),env())).status,401);
});
test('dynamic catalogue skips paid entries; does not expose credentials',async()=>{
  const h=createHandler(async()=>Response.json({data:[free,{...free,id:'org/paid'}]}));const res=await h(request(null,'/v1/config'),env());const data=await res.json();assert.equal(data.models.length,3);assert.equal(JSON.stringify(data).includes('fake-'),false);
});
test('catalogue uses the private OpenRouter credential and bounds the upstream listing, without exposing the credential',async()=>{
  const h=createHandler(async(url,init)=>{
    const endpoint=new URL(url);
    assert.equal(endpoint.origin,'https://openrouter.ai');assert.equal(endpoint.pathname,'/api/v1/models');
    assert.equal(endpoint.searchParams.get('max_price'),'0');assert.equal(endpoint.searchParams.get('input_modalities'),'text');
    assert.equal(init.headers.Authorization,'Bearer fake-or');assert.equal(init.redirect,'manual');
    return Response.json({data:[free,{...free,id:'org/nonfree:free',pricing:{prompt:'0',completion:'0.01'}}]});
  });
  const data=await (await h(request(null,'/v1/config'),env())).json();
  assert.equal(data.openrouterDiagnostic,'catalogue-received');assert.equal(data.models.filter(m=>m.provider==='openrouter').length,1);assert(!JSON.stringify(data).includes('fake-or'));
});
test('catalogue reports safe diagnostic codes and keeps Cloudflare available on OpenRouter failure',async()=>{
  const native={CLOUDFLARE_AI_FREE_CONFIRMED:'true',AI:{run:()=>{}}};
  for(const [response,expected] of [[()=>new Response('',{status:401}),'http-401'],[()=>Response.json({data:[{...free,pricing:{prompt:'0',completion:'0.01'}}]}),'no-eligible-free-models']]){
    const h=createHandler(async()=>response());const d=await (await h(request(null,'/v1/config'),env(native))).json();
    assert.equal(d.openrouterDiagnostic,expected);assert.equal(d.models.filter(m=>m.provider==='cloudflare').length,4);assert.equal(d.models.filter(m=>m.provider==='openrouter').length,0);assert(!JSON.stringify(d).includes('fake-or'));
  }
});
test('default production fetch retains the global receiver and works even without static AbortSignal.timeout',async()=>{
  const oldFetch=globalThis.fetch, oldTimeout=AbortSignal.timeout;
  const calls=[];
  try{
    AbortSignal.timeout=undefined;
    globalThis.fetch=async function(url,init){
      assert.equal(this,globalThis);assert.equal(init.redirect,'manual');assert(init.signal instanceof AbortSignal);
      calls.push(String(url));
      if(String(url).includes('/models'))return Response.json({data:[free]});
      if(String(url).includes('anilist'))return anilist();
      return good();
    };
    const h=createHandler();const r=await h(request(),env({QUOTA:quota()}));const d=await r.json();
    assert.equal(r.status,200);assert.equal(d.sourceStatus,'checked');assert.equal(d.model.provider,'openrouter');assert.equal(calls.length,3);
  }finally{globalThis.fetch=oldFetch;AbortSignal.timeout=oldTimeout;}
});
test('catalogue identifies local invocation and network failures without leaking exception messages',async()=>{
  for(const [message,expected] of [['Illegal invocation: fake-or','runtime-invocation'],['fetch failed fake-or','network-type-error']]){
    const h=createHandler(async()=>{throw new TypeError(message)});const d=await(await h(request(null,'/v1/config'),env())).json();
    assert.equal(d.openrouterDiagnostic,expected);assert(!JSON.stringify(d).includes('fake-or'));
  }
});
test('quota exhaustion refuses inference',async()=>{
  let calls=0;const h=createHandler(async url=>String(url).includes('/models')?Response.json({data:[free]}):String(url).includes('anilist')?anilist():(calls++,good()));const r=await h(request(),env({QUOTA:quota(false)}));assert.equal(r.status,429);assert.equal(calls,0);
});
test('mismatched cross IDs refuse inference',async()=>{
  let calls=0;const h=createHandler(async url=>String(url).includes('/models')?Response.json({data:[free]}):String(url).includes('anilist')?Response.json({data:{Media:{id:21127,idMal:9253}}}):(calls++,good()));const r=await h(request(),env({QUOTA:quota()}));assert.equal(r.status,409);assert.equal(calls,0);
});
test('tries Groq on OpenRouter failure; returns source and not automatic changes',async()=>{
  const calls=[];const h=createHandler(async (url,init)=>{if(String(url).includes('/models'))return Response.json({data:[free]});if(String(url).includes('anilist'))return anilist();calls.push([url,JSON.parse(init.body)]);return String(url).includes('openrouter')?new Response('',{status:429}):good();});const r=await h(request(),env({QUOTA:quota()}));const data=await r.json();assert.equal(r.status,200);assert.equal(data.model.provider,'groq');assert.equal(data.status,'proposal');assert.equal(data.sourceStatus,'checked');assert.match(data.evidenceLabels[0],/AniList 21127/);assert.equal(calls.length,2);assert.equal(calls[0][1].model,free.id);assert.equal(calls[1][1].model,'model-a');
});
test('fails closed when catalogue lookup unavailable and no direct free tier',async()=>{
  const h=createHandler(async()=>new Response('',{status:503}));const r=await h(request(),env({FREE_CONFIRMED:'',QUOTA:quota()}));assert.equal(r.status,503);assert.equal((await r.json()).error,'NO_FREE_MODELS');
});
test('quota binding absent never invokes calls',async()=>{
  const h=createHandler(()=>{throw Error('unexpected fetch')});const r=await h(request(),env());assert.equal(r.status,503);assert.equal((await r.json()).error,'QUOTA_NOT_READY');
});
test('oversized input rejected before remote requests',async()=>{
  const h=createHandler(()=>{throw Error('unexpected fetch')});const r=await h(request({...input,text:'x'.repeat(25000)}),env({QUOTA:quota()}));assert.equal(r.status,400);
});

test('Workers AI requires its binding and positive free-tier confirmation; allowlist only',()=>{
  const binding={run:()=>{}};
  assert.equal(buildCatalog({AI:binding}).length,0);
  assert.equal(buildCatalog({CLOUDFLARE_AI_FREE_CONFIRMED:'true'}).length,0);
  const models=buildCatalog({AI:binding,CLOUDFLARE_AI_FREE_CONFIRMED:'true',FREE_CLOUDFLARE_MODELS:'@cf/paid/model'});
  assert.equal(models.length,4);assert(models.every(m=>m.provider==='cloudflare'&&m.id.startsWith('@cf/')&&!m.id.includes('llama-3.1-8b')));
  assert.equal(chooseModels(models,undefined,'audit')[0].id,'@cf/meta/llama-4-scout-17b-16e-instruct');
  assert.equal(chooseModels(models,undefined,'question')[1].id,'@cf/qwen/qwen3.8-27b');
});
test('Workers AI can work without external vendor keys; quota protects it',async()=>{
  let calls=0;
  const h=createHandler(()=>{throw Error('unexpected external fetch')});
  const nativeEnv={AGENT_ACCESS_TOKEN:token,CLOUDFLARE_AI_FREE_CONFIRMED:'true',AI:{run:async(id,body)=>{
    calls++;assert.equal(id,'@cf/google/gemma-4-26b-a4b-it');assert.equal(body.stream,false);
    return {response:JSON.stringify({reply:'Hola',uncertainty:'',evidenceIndices:[]})};
  }},QUOTA:quota(false)};
  const body={task:'translate',title:'Test',text:'Hello'};
  assert.equal((await h(request(body),nativeEnv)).status,429);assert.equal(calls,0);
  const r=await h(request(body),{...nativeEnv,QUOTA:quota()});
  assert.equal(r.status,200);assert.equal((await r.json()).reply,'Hola');assert.equal(calls,1);
});


test('quota is summed per enabled provider rather than per model, old app retains its maximum',()=>{
  const models=buildCatalog(env({AI:{run(){}},CLOUDFLARE_AI_FREE_CONFIRMED:'true'}),[free]);
  const cfg=quotaPolicy({},models);
  assert.equal(cfg.dailyLimit,130);
  assert.equal(cfg.byProvider.length,3);
  assert.equal(quotaPolicy({},models,false).dailyLimit,100);
  assert.equal(quotaPolicy({DAILY_LIMIT:'110'},models).dailyLimit,110);
  assert.equal(quotaPolicy({FREE_OPENROUTER_DAILY_LIMIT:'1000'},models).dailyLimit,130);
  assert.equal(quotaPolicy({FREE_GROQ_DAILY_LIMIT:'200'},models).dailyLimit,290);
  assert.equal(quotaPolicy({},[]).dailyLimit,0);
  assert(validQuotaPolicy(cfg));
  assert(!validQuotaPolicy({...cfg,dailyLimit:131}));
});
test('Gemini free tier budget is 500 requests per day and 15 per minute',()=>{
  const policy=quotaPolicy({},[{provider:'gemini',id:'free-gemini'}],true);
  assert.deepEqual(policy.byProvider,[{provider:'gemini',daily:500,minute:15}]);
  assert.equal(policy.dailyLimit,500);
  assert.equal(policy.minuteLimit,15);
});
test('provider-specific daily and minute budgets are shared across clients and independent of other providers',()=>{
  const policy={byProvider:[{provider:'cloudflare',daily:2,minute:1},{provider:'openrouter',daily:3,minute:2}],dailyLimit:5,minuteLimit:3};
  const a=quotaNextForProvider(null,0,policy,'cloudflare');
  assert.equal(a.remaining,4);
  assert.equal(quotaNextForProvider(a.state,1,policy,'cloudflare').reason,'provider');
  const b=quotaNextForProvider(a.state,1,policy,'openrouter');
  assert.equal(b.remaining,3);
  const c=quotaNextForProvider(b.state,60000,policy,'cloudflare');
  assert.equal(c.remaining,2);
  assert.equal(quotaNextForProvider(c.state,120000,policy,'cloudflare').reason,'provider');
  const d=quotaNextForProvider(c.state,120000,policy,'openrouter');
  const e=quotaNextForProvider(d.state,120001,policy,'openrouter');
  assert.equal(e.remaining,0);
  assert.equal(quotaNextForProvider(e.state,180000,policy,'openrouter').reason,'global');
  assert.equal(quotaNextForProvider(e.state,86400000,policy,'cloudflare').remaining,4);
});
test('migration preserves consumption across provider and time windows',()=>{
  const policy={byProvider:[{provider:'cloudflare',daily:40,minute:4},{provider:'openrouter',daily:50,minute:4}],dailyLimit:90,minuteLimit:8};
  const old={day:0,minute:0,daily:39,recent:3};
  const a=quotaNextForProvider(old,0,policy,'cloudflare');
  assert.equal(a.remaining,11);
  assert.equal(quotaNextForProvider(a.state,60000,policy,'cloudflare').reason,'provider');
  const b=quotaNextForProvider(a.state,60000,policy,'openrouter');
  assert.equal(b.allowed,true);assert.equal(b.remaining,10);assert.equal(b.state.legacyDaily,39);
  assert.equal(quotaNextForProvider(b.state,86400000,policy,'cloudflare').remaining,89);
});
test('same durable counter preserves quota and rejects untrusted malformed reservation',async()=>{
  let value, writes=0;
  const ctx={storage:{transactionSync:f=>f(),sql:{exec(query,...args){
    if(query.startsWith('SELECT'))return {toArray:()=>value?[{value}]:[]};
    if(query.startsWith('INSERT')){value=args[0];writes++;}
  }}}};
  const obj=new AgentQuota(ctx,{});
  const policy={byProvider:[{provider:'cloudflare',daily:1,minute:1},{provider:'openrouter',daily:2,minute:2}],dailyLimit:3,minuteLimit:3};
  const reserve=(provider,overrides={})=>obj.fetch(new Request('https://internal/reserve',{method:'POST',body:JSON.stringify({provider,policy,...overrides})}));
  assert.equal((await reserve('cloudflare')).status,200);
  assert.equal((await(await reserve('cloudflare')).json()).reason,'provider');
  assert.equal((await(await reserve('openrouter')).json()).remaining,1);
  assert.equal((await reserve('evil')).status,400);
  assert.equal((await reserve('openrouter',{policy:{...policy,dailyLimit:999}})).status,400);
  assert.equal(writes,2);
});
test('v2 config supports expanded quotas while old client sees at most 100',async()=>{
  const h=createHandler(async()=>Response.json({data:[free]}));
  const e=env({AI:{run(){}},CLOUDFLARE_AI_FREE_CONFIRMED:'true'});
  const old=await(await h(request(null,'/v1/config'),e)).json();
  const req=request(null,'/v1/config');req.headers.set('X-Agent-Quota-Protocol','2');
  const modern=await(await h(req,e)).json();
  assert.equal(old.dailyLimit,100);assert.equal(old.quotaByProvider,undefined);
  assert.equal(modern.dailyLimit,130);assert.equal(modern.quotaByProvider.length,3);
});
test('exhausted provider is skipped even past first three models; only actual attempts count',async()=>{
  let reserves=[],calls=0,lastPolicy;
  const h=createHandler(async url=>String(url).includes('/models')?Response.json({data:[free]}):String(url).includes('anilist')?anilist():(calls++,good()));
  const e=env({FREE_CONFIRMED:'groq,gemini,cerebras',GEMINI_API_KEY:'fake',FREE_GEMINI_MODELS:'free-gemini',CEREBRAS_API_KEY:'fake',FREE_CEREBRAS_MODELS:'free-cerebras',QUOTA:{idFromName:x=>x,get:()=>({fetch:async(url,init)=>{
    const {provider,policy}=JSON.parse(init.body);reserves.push(provider);lastPolicy=policy;
    return Response.json({allowed:provider==='cerebras',remaining:0,reason:'provider'});
  }})}});
  const req=request();req.headers.set('X-Agent-Quota-Protocol','2');
  const r=await h(req,e);assert.equal(r.status,200,JSON.stringify({response:await r.clone().text(),lastPolicy}));assert.equal((await r.json()).model.provider,'cerebras');
  assert.deepEqual(reserves,['openrouter','gemini','groq','cerebras']);assert.equal(calls,1);
});
test('new client tries a bounded cross-provider fallback for each question',async()=>{
  let calls=0;
  const h=createHandler(async url=>String(url).includes('/models')?Response.json({data:[free]}):String(url).includes('anilist')?anilist():(calls++,new Response('',{status:503})));
  const e=env({FREE_CONFIRMED:'groq,gemini,cerebras',GEMINI_API_KEY:'fake',FREE_GEMINI_MODELS:'free-gemini',CEREBRAS_API_KEY:'fake',FREE_CEREBRAS_MODELS:'free-cerebras',QUOTA:quota()});
  const req=request();req.headers.set('X-Agent-Quota-Protocol','2');
  assert.equal((await h(req,e)).status,503);assert.equal(calls,4);
});

test('OpenRouter follows a bounded official catalogue redirect and retains zero-price filtering',async()=>{
  const calls=[];
  const h=createHandler(async(url,init)=>{
    calls.push(String(url));assert.equal(init.redirect,'manual');assert.equal(init.headers.Authorization,'Bearer fake-or');
    if(calls.length===1)return new Response(null,{status:308,headers:{Location:'https://www.openrouter.ai/api/v1/models/'}});
    return Response.json({data:[free,{...free,id:'org/not-free:free',pricing:{prompt:'0',completion:'1'}}]});
  });
  const d=await(await h(request(null,'/v1/config'),env())).json();
  assert.equal(calls.length,2);assert.equal(d.openrouterDiagnostic,'catalogue-received');
  assert.equal(d.models.filter(m=>m.provider==='openrouter').length,1);
  assert.equal(d.routerOrigin,undefined);assert(!JSON.stringify(d).includes('fake-or'));
});
test('OpenRouter never forwards credentials to cross-origin, alternate routes, or changed query',async()=>{
  for(const location of ['https://evil.example/api/v1/models','http://openrouter.ai/api/v1/models','https://openrouter.ai.evil.example/api/v1/models','https://openrouter.ai@evil.example/api/v1/models','https://openrouter.ai:8443/api/v1/models','https://openrouter.ai/sign-in','https://openrouter.ai/api/v1/models?max_price=10','https://openrouter.ai/api/v1/models?max_price=0&max_price=0','https://www.openrouter.ai/api/v1/models?redirect=https://evil.example','https://openrouter.ai/api/v1/models#fragment']){
    let calls=0;
    const h=createHandler(async()=>{calls++;return new Response(null,{status:302,headers:{Location:location}});});
    const d=await(await h(request(null,'/v1/config'),env({AI:{run(){}},CLOUDFLARE_AI_FREE_CONFIRMED:'true'}))).json();
    assert.equal(calls,1,location);assert.equal(d.openrouterDiagnostic,'redirect-refused',location);
    assert.equal(d.models.filter(m=>m.provider==='openrouter').length,0);assert.equal(d.models.filter(m=>m.provider==='cloudflare').length,4);
  }
});
test('OpenRouter redirect loop is bounded with no stale catalogue',async()=>{
  let calls=0;const h=createHandler(async()=>{calls++;return new Response(null,{status:307,headers:{Location:'/api/v1/models'}});});
  const d=await(await h(request(null,'/v1/config'),env())).json();
  assert.equal(calls,3);assert.equal(d.openrouterDiagnostic,'redirect-refused');assert.equal(d.models.filter(m=>m.provider==='openrouter').length,0);
});
test('OpenRouter chat uses the catalogue official origin and only preserves POST on 307/308',async()=>{
  const calls=[];let chat=0;
  const h=createHandler(async(url,init)=>{
    calls.push([String(url),init]);
    if(String(url).startsWith('https://openrouter.ai/api/v1/models'))return new Response(null,{status:308,headers:{Location:'https://www.openrouter.ai/api/v1/models'}});
    if(String(url).includes('/models'))return Response.json({data:[free]});
    if(String(url).includes('anilist'))return anilist();
    assert.equal(init.method,'POST');assert.equal(init.headers.Authorization,'Bearer fake-or');
    const body=JSON.parse(init.body);assert.equal(body.model,free.id);assert.equal(body.provider.max_price.prompt,0);
    if(++chat===1)return new Response(null,{status:307,headers:{Location:'/api/v1/chat/completions/'}});
    return good();
  });
  const d=await(await h(request(),env({QUOTA:quota()}))).json();
  assert.equal(d.model.provider,'openrouter');assert.equal(chat,2);
  assert(calls.some(([url])=>url==='https://www.openrouter.ai/api/v1/chat/completions'));
});
test('OpenRouter rejects a POST redirect to an unsafe destination or method-changing status, then falls back',async()=>{
  for(const [status,location] of [[302,'https://www.openrouter.ai/api/v1/chat/completions'],[307,'https://evil.example/api/v1/chat/completions'],[308,'https://openrouter.ai/api/v1/models']]){
    const calls=[];
    const h=createHandler(async(url,init)=>{
      if(String(url).includes('/models'))return Response.json({data:[free]});
      if(String(url).includes('anilist'))return anilist();
      calls.push(String(url));
      return String(url).includes('openrouter.ai')?new Response(null,{status,headers:{Location:location}}):good();
    });
    const d=await(await h(request(),env({QUOTA:quota()}))).json();
    assert.equal(d.model.provider,'groq');assert.equal(calls.length,2);assert(calls[1].includes('groq.com'));
  }
});
