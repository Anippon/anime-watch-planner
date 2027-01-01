import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createHandler,AgentQuota} from '../src/index.mjs';
import {accountIdentity,proposalKey,validProposalKey} from '../src/account.mjs';
import {agentIdentityResponse} from '../../src/lib/agent-identity.server.ts';
const secret='a'.repeat(48);
const identityUrl='https://test-project-dev.lovable.app/api/public/agent-identity';
const work={task:'question',title:'Work',adaptation:'TV 2026',ids:{mal:123},text:'Consulta de prueba'};
const key=proposalKey(work.ids,work.adaptation);
const endpoint='/v1/account/proposal?key='+encodeURIComponent(key);
const request=(id,token,path,body,method=body===undefined?'GET':'POST')=>new Request('https://agent.workers.dev'+path,{method,headers:{'X-Agent-Auth':'account','X-Agent-Account':id,Authorization:'Bearer '+token,'Content-Type':'application/json','X-Agent-Quota-Protocol':'2'},body:body===undefined?undefined:JSON.stringify(body)});
function fixture(){
  const objects=new Map();let inference=0;
  const env={AGENT_ACCESS_TOKEN:secret,LOVABLE_IDENTITY_URL:identityUrl,CLOUDFLARE_AI_FREE_CONFIRMED:'true',
    AI:{run:async()=>{inference++;return {response:JSON.stringify({reply:'Respuesta '+inference,uncertainty:'',evidenceIndices:[]})}}},
    QUOTA:{idFromName:id=>id,get:id=>{
      if(id==='owner-global')return {fetch:async()=>Response.json({allowed:true,remaining:39})};
      if(!objects.has(id)){
        const db=new DatabaseSync(':memory:');
        const storage={transactionSync:fn=>{db.exec('BEGIN');try{const result=fn();db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}},sql:{exec(q,...args){
          const stmt=db.prepare(q);if(q.startsWith('SELECT'))return {toArray:()=>stmt.all(...args)};stmt.run(...args);return {toArray:()=>[]};
        }}};
        const obj=new AgentQuota({storage},env);objects.set(id,{fetch:(url,init)=>obj.fetch(new Request(url,init))});
      }
      return objects.get(id);
    }}
  };
  const handler=createHandler(async(url,opts)=>{
    assert.equal(url,identityUrl);assert.equal(opts.redirect,'manual');
    const id={'Bearer token-a':'id-a','Bearer token-a2':'id-a','Bearer token-b':'id-b'}[opts.headers.Authorization];
    return id?Response.json({userId:id}):new Response('',{status:401});
  });
  return {call:(id,token,path,body,method)=>handler(request(id,token,path,body,method),env),env,handler,count:()=>inference};
}
test('native identity endpoint returns only validated id and refuses anonymous/incorrect methods',async()=>{
  const get=new Request(identityUrl,{headers:{Authorization:'Bearer token-a'}});
  const res=await agentIdentityResponse(get,async()=>({userId:'id-a',email:'private@example.test',token:'secret'}));
  assert.deepEqual(await res.json(),{userId:'id-a'});assert.equal(res.headers.get('Cache-Control'),'no-store');
  assert.equal((await agentIdentityResponse(new Request(identityUrl),async()=>{throw Error('unexpected');})).status,401);
  assert.equal((await agentIdentityResponse(new Request(identityUrl,{method:'POST'}),async()=>{throw Error('unexpected');})).status,405);
  assert.equal((await agentIdentityResponse(get,async()=>({userId:null}))).status,401);
});
test('identity verifier refuses untrusted domains, redirects and header/token mismatches',async()=>{
  const r=request('id-b','token-a','/v1/account');
  assert.equal((await accountIdentity(r,{LOVABLE_IDENTITY_URL:'https://evil.test/api/public/agent-identity'},()=>{throw Error('unexpected')})).code,'ACCOUNT_NOT_CONFIGURED');
  assert.equal((await accountIdentity(r,{LOVABLE_IDENTITY_URL:identityUrl},async()=>Response.json({userId:'id-a'}))).status,401);
  assert.equal((await accountIdentity(r,{LOVABLE_IDENTITY_URL:identityUrl},async()=>({redirected:true}))).status,503);
});
test('durable account link survives new token, history is isolated by owner and adaptation',async()=>{
  const f=fixture(),a=(path,body,method)=>f.call('id-a','token-a',path,body,method);
  assert.deepEqual(await (await a('/v1/account')).json(),{linked:false});
  assert.equal((await a('/v1/review',work)).status,403);assert.equal(f.count(),0);
  assert.equal((await a('/v1/account/link',{code:'incorrect'})).status,401);
  assert.deepEqual(await (await a('/v1/account/link',{code:secret})).json(),{linked:true});
  assert.deepEqual(await (await f.call('id-a','token-a2','/v1/account')).json(),{linked:true});
  assert.equal((await f.call('id-a','token-b',endpoint)).status,401);
  assert.deepEqual(await (await f.call('id-b','token-b',endpoint)).json(),{value:null});
  for(let i=0;i<26;i++){
    const res=await a('/v1/review',work);assert.equal(res.status,200);assert.equal((await res.json()).persisted,true);
  }
  assert.equal(f.count(),26);
  const latest=await (await f.call('id-a','token-a2',endpoint)).json();
  assert.equal(latest.value.proposal.reply,'Respuesta 26');assert.equal(latest.value.question,work.text);
  const history='/v1/account/history?key='+encodeURIComponent(key);
  const page=await (await a(history)).json();assert.equal(page.items.length,25);assert.equal(page.items[0].id,26);
  const older=await (await a(history+'&before='+page.nextBefore)).json();assert.equal(older.items.length,1);assert.equal(older.items[0].id,1);
  assert.deepEqual(await (await f.call('id-b','token-b',history)).json(),{items:[],nextBefore:null});
  const otherKey=proposalKey(work.ids,'Movie');assert.equal(validProposalKey(otherKey),true);
  assert.deepEqual(await (await a('/v1/account/proposal?key='+encodeURIComponent(otherKey))).json(),{value:null});
  assert.deepEqual(await (await a('/v1/account/unlink',{})).json(),{linked:false});
  assert.equal((await a('/v1/review',work)).status,403);
  assert.deepEqual(await (await a(endpoint,undefined,'DELETE')).json(),{deleted:true});
  assert.deepEqual(await (await a(endpoint)).json(),{value:null});assert.equal(f.count(),26);
});
test('guest pairing code alone cannot access account routes',async()=>{
  const f=fixture(),r=new Request('https://agent.workers.dev'+endpoint,{headers:{Authorization:'Bearer '+secret}});
  assert.equal((await f.handler(r,f.env)).status,401);assert.equal(f.count(),0);
});
test('failed save returns signed retry receipt; retries are idempotent and never call an IA',async()=>{
  const f=fixture(),a=(path,body,method)=>f.call('id-a','token-a',path,body,method);
  await a('/v1/account/link',{code:secret});
  const original=f.env.QUOTA.get;
  let fail=true;
  f.env.QUOTA.get=id=>{
    const stub=original(id);
    return {fetch:(url,init)=>{
      if(fail&&String(url).endsWith('/account/put')){fail=false;return Promise.resolve(new Response('',{status:503}));}
      return stub.fetch(url,init);
    }};
  };
  const result=await (await a('/v1/review',work)).json();
  assert.equal(result.persisted,false);assert.ok(result.receipt.signature);assert.equal(f.count(),1);
  assert.equal((await f.call('id-b','token-b',endpoint,result.receipt)).status,400);
  assert.equal((await a(endpoint,{...result.receipt,value:{...result.receipt.value,question:'tampered'}})).status,400);
  assert.equal((await a(endpoint,result.receipt)).status,200);
  assert.equal((await a(endpoint,result.receipt)).status,200);
  const rows=await (await a('/v1/account/history?key='+encodeURIComponent(key))).json();
  assert.equal(rows.items.length,1);assert.equal(f.count(),1);
  await a(endpoint,undefined,'DELETE');
  assert.deepEqual(await (await a(endpoint,result.receipt)).json(),{persisted:false,deleted:true});
  assert.deepEqual(await (await a(endpoint)).json(),{value:null});assert.equal(f.count(),1);
});
