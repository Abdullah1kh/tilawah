import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {countDhikr,doneCount,defaultLibrary,resolve,migrateHidden,upsertItem,addCollection,restoreCollection,suggestedSets} from '../src/azkar.js';
const builtin=JSON.parse(readFileSync(new URL('../src/azkar.json',import.meta.url)));

test('built-in library has every collection, each item with text and a repeat target',()=>{
 assert.deepEqual(builtin.collections.map(c=>c.id),['morning','evening','fajr','dhuhr','asr','maghrib','isha','sleep','tahajjud','waking','everyday','distress','praise','quranic','bukhari-muslim','salah-duas','istikhara','protection','illness','weather','fasting','travel','people','family','ramadan']);
 for(const c of builtin.collections)for(const id of c.items){const i=builtin.items[id];assert.ok(i.arabic,id);assert.ok(Number.isInteger(i.repeat)&&i.repeat>=1);}
 assert.match(builtin.items['q2:201'].english,/Our Lord, give us goodness/);
});
test('counter stops at the repeat target and marks the dhikr done',()=>{
 const counts={},set={id:'fajr',items:[{id:'a',repeat:3},{id:'b',repeat:1}]};
 for(let n=0;n<5;n++)countDhikr(counts,'fajr',set.items[0]);
 assert.equal(counts.fajr.a,3);assert.equal(doneCount(counts,set),1);
});
test('your own dhikr and edits sit on top of the built-in text',()=>{
 const lib=defaultLibrary(builtin);
 assert.ok(JSON.stringify(lib).length<20000,'synced copy stays small');
 upsertItem(lib,'sleep',{arabic:'سبحان الله',english:'Glory be to Allah',repeat:'33'});
 upsertItem(lib,'sleep',{english:'Edited meaning'},'h102');
 const sleep=resolve(builtin,lib).find(c=>c.id==='sleep');
 const mine=sleep.items.at(-1);assert.equal(mine.repeat,33);assert.equal(mine.custom,true);
 const edited=sleep.items.find(i=>i.id==='h102');assert.equal(edited.english,'Edited meaning');assert.equal(edited.arabic,'');
 assert.throws(()=>upsertItem(lib,'sleep',{arabic:' ',english:''}));
 const id=addCollection(lib,'Jumuah','dua');assert.equal(resolve(builtin,lib).find(c=>c.id===id).group,'dua');
 restoreCollection(builtin,lib,'sleep');assert.equal(resolve(builtin,lib).find(c=>c.id==='sleep').items.length,builtin.collections.find(c=>c.id==='sleep').items.length);
});
test('older hidden choices carry over, including the shared after-salah set',()=>{
 const lib=migrateHidden(defaultLibrary(builtin),{salah:[66],sleep:[100]});
 for(const p of ['fajr','isha'])assert.equal(lib.collections.find(c=>c.id===p).items.find(i=>i.ref==='h66').hidden,true);
 assert.equal(lib.collections.find(c=>c.id==='sleep').items.find(i=>i.ref==='h100').hidden,true);
});
test('suggestions follow the prayer times through the day',()=>{
 const t={fajr:5,sunrise:6,dhuhr:12,asr:15,maghrib:17,isha:19,bedtime:22};
 assert.deepEqual([3,5.5,9,13,16,18,20,23].map(h=>suggestedSets(h,t)),[['tahajjud'],['fajr','morning'],['morning'],['dhuhr'],['asr','evening'],['maghrib','evening'],['isha'],['sleep']]);
});
test('new built-in sections appear in an existing library unless deleted, and sources are labelled',async()=>{
 const {withNewCollections}=await import('../src/azkar.js');
 const old={collections:defaultLibrary(builtin).collections.slice(0,3),removed:['istikhara']};
 const ids=withNewCollections(builtin,old).collections.map(c=>c.id);
 assert.ok(ids.includes('bukhari-muslim')&&ids.includes('quranic'));assert.ok(!ids.includes('istikhara'));
 const bm=resolve(builtin,defaultLibrary(builtin)).find(c=>c.id==='bukhari-muslim');
 assert.ok(bm.items.length>100&&bm.items.every(i=>/Bukhari|Muslim/.test(i.source)));
 assert.equal(builtin.items.h79.source,'Bukhari');
 for(const i of Object.values(builtin.items))assert.ok(!/\(\s*\d+\s*\)|times\)/.test(i.english),i.english.slice(0,60));
});
