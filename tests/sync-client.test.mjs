import test from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import {createStore} from '../src/store.js';
import {syncOnce} from '../src/sync.js';
import {applySync} from '../reminders/sync.js';
function memDb(){const rows=new Map();let seq=0;return {get:id=>{const r=rows.get(id);return r&&{kind:r.kind,updated:r.updated};},body:id=>rows.get(id)?.body,put:(id,kind,body,updated)=>rows.set(id,{kind,body,updated,seq:++seq}),since:(after,limit)=>[...rows.values()].filter(r=>r.seq>after).sort((a,b)=>a.seq-b.seq).slice(0,limit)};}

test('phone and Mac converge through the service, and device-only records stay put',async()=>{
 const db=memDb(),call=async b=>applySync(db,JSON.parse(JSON.stringify(b.push)),b.since),ok=()=>true;
 const phone=await createStore('sync-phone'),mac=await createStore('sync-mac');
 await phone.putMany([{id:'position',kind:'position',data:{surah:2,ayah:14}},{id:'event:d:2:13',kind:'event',data:{verse:'2:13'}},{id:'reminders',kind:'local',data:{id:'secret'}}]);
 let p=await syncOnce({store:phone,call,isValid:ok});
 assert.equal(p.pushed,2);
 const m=await syncOnce({store:mac,call,isValid:ok});
 assert.deepEqual(m.changed.sort(),['event:d:2:13','position']);
 assert.equal((await mac.getAll()).some(r=>r.id==='reminders'),false);
 // The Mac moves the place; the phone picks it up on its next sync.
 await mac.putRecord('position','position',{surah:3,ayah:1});
 await syncOnce({store:mac,call,isValid:ok,cursor:m.cursor});
 p=await syncOnce({store:phone,call,isValid:ok,cursor:p.cursor});
 assert.deepEqual((await phone.getAll()).find(r=>r.id==='position').data,{surah:3,ayah:1});
 assert.ok((await phone.getAll()).every(r=>r.id==='reminders'||!r.dirty),'synced records are marked clean');
 phone.close();mac.close();
});

test('independent offline dhikr actions from two devices converge after syncing',async()=>{
 const {dhikrCounts}=await import('../src/azkar.js');
 const db=memDb(),call=async body=>applySync(db,body.push,body.since),isValid=()=>true;
 const phone=await createStore('dhikr-phone'),mac=await createStore('dhikr-mac');
 const day='2026-12-17';
 for(const [store,id] of [[phone,'phone'],[mac,'mac']]){
  await store.putRecord(`dhikr-action:${day}:${id}`,'local',{set:'morning',item:'h83'});
  await syncOnce({store,call,isValid});
 }
 await syncOnce({store:phone,call,isValid});
 for(const store of [phone,mac]){
  assert.equal(dhikrCounts(await store.getAll(),day).morning.h83,2);
  store.close();
 }
});
