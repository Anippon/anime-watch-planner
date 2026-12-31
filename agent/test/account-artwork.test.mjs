import test from 'node:test';
import assert from 'node:assert/strict';
import * as media from '../../src/lib/work-media.ts';
import * as phone from '../../expo/lib/work-media.ts';
import {normalizeAccountPreferences,mergeAccountPreferences} from '../../src/lib/account-preferences.ts';
const ids={anilistId:101,malId:202};
const a=media.artworkCandidate('https://cdn.myanimelist.net/images/anime/1.jpg',ids);
const b=media.artworkCandidate('https://s4.anilist.co/file/anilistcdn/media/anime/cover/2.jpg',ids);
test('favorite survives reinstall and same profile on either exact ID alias; another profile or season cannot see it',()=>{
  const saved=media.changePortableArtwork(undefined,ids,[a,b],{favoriteUrl:b.url,rotateDaily:false},100);
  const serialized=JSON.parse(JSON.stringify(saved));
  const recovered=normalizeAccountPreferences(serialized);
  assert.equal(phone.restorePortableArtwork(ids,[],recovered).favoriteUrl,b.url);
  assert.equal(phone.chooseArtwork(ids,phone.restorePortableArtwork(ids,[],recovered).images,phone.restorePortableArtwork(ids,[],recovered),'2026-12-27','another'),b.url);
  assert.equal(phone.restorePortableArtwork({malId:202},[],recovered).favoriteUrl,b.url);
  assert.equal(phone.restorePortableArtwork({anilistId:101,malId:999},[],recovered).favoriteUrl,null);
  assert.equal(phone.restorePortableArtwork({anilistId:102,malId:203},[],recovered).favoriteUrl,null);
  assert.equal(phone.restorePortableArtwork(ids,[],{}).favoriteUrl,null);
});
test('removing a favorite via one alias is visible on the other when both IDs are known',()=>{
  const first=media.changePortableArtwork({},ids,[a],{favoriteUrl:a.url,rotateDaily:false},100);
  const second=media.changePortableArtwork(first,{malId:202},[a],{favoriteUrl:null,rotateDaily:true},200);
  const result=media.restorePortableArtwork(ids,[a,b],mergeAccountPreferences(first,second,first));
  assert.equal(result.favoriteUrl,null);assert.equal(result.rotateDaily,true);
});
test('cannot store unchecked image, malicious HTTPS credentials or a mismatched adaptation',()=>{
  assert.equal(media.artworkCandidate('https://user:secret@cdn.myanimelist.net/1.png',ids),null);
  assert.equal(media.artworkCandidate('https://cdn.myanimelist.net:444/1.png',ids),null);
  assert.equal(media.changePortableArtwork({},ids,[a],{favoriteUrl:b.url}),undefined);
  assert.equal(media.verifiedArtwork({anilistId:102,malId:202},[a]).length,0);
});
test('favorite is retained in a gallery limited to ten verified pictures; titles and countdown are compact',()=>{
  const pics=Array.from({length:15},(_,i)=>media.artworkCandidate('https://s4.anilist.co/image/'+i+'.png',ids));
  const saved=media.changePortableArtwork({},ids,[a,b],{favoriteUrl:b.url,rotateDaily:false},10);
  const restored=media.restorePortableArtwork(ids,pics,saved);
  assert.equal(restored.images.length,10);assert.equal(restored.images[0].url,b.url);
  assert.deepEqual(media.workMediaTitle('Sousou no Frieren','Frieren','unknown'),{primary:'Sousou no Frieren',secondary:'Frieren'});
  assert.equal(media.formatAiringCountdown(90061,0),'01d 01h 01m 01s');
});
