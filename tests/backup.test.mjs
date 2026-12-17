import test from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import {makeBackup,readBackup} from '../src/backup.js';
import {createStore} from '../src/store.js';

test('backup round-trips records and drops device-only bookkeeping',()=>{
 const records=[{id:'position',kind:'position',data:{surah:2,ayah:14},updatedAt:5,dirty:true},{id:'syncmeta',kind:'local',data:{cursor:1},updatedAt:1},{id:'event:2026-12-09:2:1',kind:'event',data:{verse:'2:1',day:'2026-12-09',goal:5,letters:3},updatedAt:6}];
 const {records:back,exportedAt}=readBackup(makeBackup(records,99),()=>true);
 assert.equal(exportedAt,99);
 assert.deepEqual(back.map(r=>r.id),['position','event:2026-12-09:2:1']);
 assert.equal('dirty'in back[0],false);
});
test('foreign or damaged files are refused, invalid records skipped',()=>{
 assert.throws(()=>readBackup('not json',()=>true),/not a Tilawah backup/);
 assert.throws(()=>readBackup('{"app":"other","records":[]}',()=>true),/not a Tilawah backup/);
 const r=readBackup(JSON.stringify({app:'tilawah',version:1,records:[{id:'position'},{id:'settings',ok:1}]}),x=>x.ok===1);
 assert.deepEqual(r.records.map(x=>x.id),['settings']);assert.equal(r.skipped,1);
});
test('restoring merges: newer data on this device is kept, missing data comes back',async()=>{
 const store=await createStore('backup-test');
 await store.putRecord('position','position',{surah:3,ayah:1});
 const now=(await store.getAll())[0].updatedAt;
 await store.restoreBackup([{id:'position',kind:'position',data:{surah:1,ayah:1},updatedAt:now-1000},{id:'event:d:1:1',kind:'event',data:{verse:'1:1'},updatedAt:1}]);
 const all=await store.getAll();
 assert.deepEqual(all.find(r=>r.id==='position').data,{surah:3,ayah:1});
 assert.equal(all.find(r=>r.id==='event:d:1:1').dirty,true);
 store.close();
});

test('legacy backup credentials are excluded on import and export',()=>{
 const records=['sync','sync-state','reminders','coords','dhikr-library'].map(id=>({id,kind:'local',data:{}}));
 assert.deepEqual(JSON.parse(makeBackup(records)).records.map(r=>r.id),['dhikr-library']);
 assert.deepEqual(readBackup(JSON.stringify({app:'tilawah',version:1,records}),()=>true).records.map(r=>r.id),['dhikr-library']);
});
