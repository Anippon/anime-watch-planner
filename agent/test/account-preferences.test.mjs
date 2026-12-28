import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeAccountPreferences,mergeAccountPreferences} from '../../src/lib/account-preferences.ts';
import * as phone from '../../expo/lib/account-preferences.ts';
test('only whitelisted preferences sync; credentials, unknown fields and arbitrary URLs discarded',()=>{
  const raw={token:'secret',translation:{auto:false,fallback:'true',queuePaused:true,token:'secret'},artwork:{'ani:123':{favoriteUrl:'https://s4.anilist.co/file/test.jpg',rotateDaily:false},'mal:456':{favoriteUrl:'https://evil.test/test.jpg'},'__proto__':{favoriteUrl:'https://s4.anilist.co/test.jpg'}}};
  const expected={translation:{auto:false,queuePaused:true},artwork:{'ani:123':{favoriteUrl:'https://s4.anilist.co/file/test.jpg',rotateDaily:false}}};
  assert.deepEqual(normalizeAccountPreferences(raw),expected);
  assert.deepEqual(phone.normalizeAccountPreferences(raw),expected);
});
test('merge uses field changes only, including distinct translations and artworks',()=>{
  const base={translation:{auto:true,fallback:true},artwork:{'ani:1':{rotateDaily:true}}};
  const local={translation:{auto:false,fallback:true},artwork:{'ani:1':{rotateDaily:false}}};
  const remote={translation:{auto:true,fallback:false},artwork:{'ani:1':{rotateDaily:true,favoriteUrl:'https://s4.anilist.co/test.jpg'},'mal:2':{rotateDaily:true}}};
  const result={translation:{auto:false,fallback:false},artwork:{'ani:1':{rotateDaily:false,favoriteUrl:'https://s4.anilist.co/test.jpg'},'mal:2':{rotateDaily:true}}};
  assert.deepEqual(mergeAccountPreferences(base,local,remote),result);assert.deepEqual(phone.mergeAccountPreferences(base,local,remote),result);
});
