import test from 'node:test';
import assert from 'node:assert/strict';
import {AGENT_ORIGIN, agentURL, agentToken, validateAgentConfig, validateAgentProposal, agentWorkKey, AGENT_PROBE, createAgentActionGate} from '../lib/agent-protocol.ts';
const stamp='2026-12-27T04:00:00Z';
const model={provider:'cloudflare',id:'@cf/google/gemma-4-26b-a4b-it',label:'Gemma 4',verified:'owner-free-tier'};
const cfg={version:1,mode:'free-only',automaticWrites:false,checkedAt:stamp,dailyLimit:40,openrouterStatus:'not-configured',providers:['cloudflare','openrouter'],models:[model]};
const prop={status:'proposal',reply:'El cielo es azul.',uncertainty:'',model:{provider:model.provider,id:model.id},remaining:39,checkedAt:stamp,sourceStatus:'not-requested',evidenceIndices:[],evidenceLabels:[]};
test('origin is exact: similar hosts, redirects, HTTP, paths and query rejected',()=>{
  assert.equal(agentURL(AGENT_ORIGIN+'/'),AGENT_ORIGIN);
  for(const url of ['https://lookalike.workers.dev',AGENT_ORIGIN+'.example.org',AGENT_ORIGIN+'/evil',AGENT_ORIGIN+'?secret=x',AGENT_ORIGIN.replace('https','http')])assert.throws(()=>agentURL(url));
});
test('token is validated before it can be sent',()=>{
  assert.equal(agentToken(' '+ 'a'.repeat(32)+' '), 'a'.repeat(32));
  for(const token of ['short','a'.repeat(129),'!'.repeat(32)])assert.throws(()=>agentToken(token));
});
test('config accepts expected protocol, refuses malformed model and duplicate/paid router',()=>{
  assert.deepEqual(validateAgentConfig(cfg),cfg);
  for(const c of [{...cfg,automaticWrites:true},{...cfg,dailyLimit:-1},{...cfg,dailyLimit:Number.MAX_SAFE_INTEGER+1},{...cfg,models:[model,model]},{...cfg,models:[{...model,provider:'openrouter',id:'paid/model',verified:'catalogue-zero'}]},{...cfg,models:[{...model,id:''}]}])assert.throws(()=>validateAgentConfig(c));
});
test('proposal validates provider, quota and evidence, rejects arbitrary mutation',()=>{
  assert.deepEqual(validateAgentProposal(prop),prop);
  for(const p of [{...prop,status:'applied'},{...prop,remaining:-1},{...prop,evidenceIndices:[1],evidenceLabels:[]},{...prop,reply:''},{...prop,sourceStatus:'other'}])assert.throws(()=>validateAgentProposal(p));
});
test('adaptations remain separate and invalid/missing IDs never generate cache keys',()=>{
  const one={title:'Steins;Gate',adaptation:'TV 2011',ids:{mal:9253}};
  const two={...one,adaptation:'TV 2018',ids:{mal:30484}};
  assert.notEqual(agentWorkKey(one),agentWorkKey(two));
  assert.notEqual(agentWorkKey(one),agentWorkKey({...one,adaptation:'OVA'}));
  assert.equal(agentWorkKey({...one,ids:{}}),undefined);
  assert.equal(agentWorkKey({...one,ids:{mal:-1}}),undefined);
});
test('connection probe sends only a fixed synthetic translation',()=>{
  assert.deepEqual(AGENT_PROBE,{task:'translate',title:'Prueba de conexión',text:'The sky is blue.',evidence:[]});
  assert(!('ids' in AGENT_PROBE));
});


test('new mobile protocol accepts quotas above 100 and can read old configs',()=>{
  const updated={...cfg,dailyLimit:160,providers:['cloudflare','openrouter','groq'],models:[model,{...model,provider:'groq',id:'model-a'}],quotaByProvider:[{provider:'cloudflare',daily:40,minute:4},{provider:'groq',daily:120,minute:4}],minuteLimit:8,openrouterDiagnostic:'http-401'};
  assert.deepEqual(validateAgentConfig(updated),updated);
  assert.deepEqual(validateAgentConfig(cfg),cfg);
  assert.equal(validateAgentProposal({...prop,remaining:159}).remaining,159);
  for(const bad of [{...updated,dailyLimit:161},{...updated,quotaByProvider:[updated.quotaByProvider[0],updated.quotaByProvider[0]]},{...updated,minuteLimit:-1},{...updated,quotaByProvider:[]}])assert.throws(()=>validateAgentConfig(bad));
  assert.throws(()=>validateAgentProposal({...prop,remaining:Number.MAX_SAFE_INTEGER+1}));
  assert.equal(validateAgentConfig({...cfg,models:[],dailyLimit:0,quotaByProvider:[],minuteLimit:0}).dailyLimit,0);
});

test('agent actions are locked synchronously and stale completions cannot unlock new actions',()=>{
  const gate=createAgentActionGate(),a=gate.start();
  assert(a);assert.equal(gate.start(),undefined);
  assert.equal(gate.finish(Symbol('other')),false);assert.equal(gate.start(),undefined);
  assert.equal(gate.finish(a),true);
  const b=gate.start();assert(b);assert.notEqual(a,b);
  assert.equal(gate.finish(a),false);assert.equal(gate.start(),undefined);
  assert.equal(gate.finish(b),true);assert(gate.start());
});
