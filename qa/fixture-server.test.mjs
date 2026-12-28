import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFixtureServer, starter } from './fixture-server.mjs';

test('fixture uses a fictitious work without external IDs, links, or licensing claims', () => {
  const { state }=starter(new Date('2026-12-27T12:00:00Z'));
  assert.equal(state.lastSeasonCheck,"Invierno 2027");
  assert.equal(state.series.length,1); assert.equal(state.series[0].custom,true);
  for(const key of ['malId','anilistId','streamUrl','cover']) assert.equal(state.series[0][key],null);
  assert.equal(state.series[0].territorialLicenseEvidence,undefined);
});
test('fixture is read-only, refuses account and reporting endpoints, tracks only starter reads',async t=>{
  const server=createFixtureServer(); await new Promise(r=>server.listen(0,'127.0.0.1',r));
  t.after(()=>new Promise(r=>server.close(r)));
  const base=`http://127.0.0.1:${server.address().port}`;
  const req=(path,init)=>fetch(base+path,init);
  assert.equal((await req('/api/public/version')).status,200);
  assert.equal((await req('/api/public/starter')).status,200);
  assert.equal((await req('/api/public/state')).status,404);
  assert.equal((await req('/api/public/state',{method:'PUT'})).status,405);
  assert.equal((await req('/api/public/report-issues',{method:'POST'})).status,405);
  assert.deepEqual(await (await req('/health')).json(),{ok:true,starterHits:1});
});
