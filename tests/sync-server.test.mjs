import test from 'node:test';
import assert from 'node:assert/strict';
import {applySync} from '../reminders/sync.js';
function memDb(){const rows=new Map();let seq=0;return {rows,body:id=>rows.get(id)?.body,get:id=>{const r=rows.get(id);return r&&{kind:r.kind,updated:r.updated};},put:(id,kind,body,updated)=>rows.set(id,{kind,body,updated,seq:++seq}),since:(after,limit)=>[...rows.values()].filter(r=>r.seq>after).sort((a,b)=>a.seq-b.seq).slice(0,limit)};}
const rec=(id,updatedAt,data={},kind='position')=>({id,kind,data,updatedAt});

test('newest change wins, older pushes are ignored, events never change',()=>{
 const db=memDb();
 applySync(db,[rec('position',10,{surah:2}),rec('event:d:1:1',5,{v:1},'event')],0);
 applySync(db,[rec('position',8,{surah:1}),rec('event:d:1:1',9,{v:2},'event')],0);
 const all=applySync(db,[],0).records;
 assert.deepEqual(all.find(r=>r.id==='position').data,{surah:2});
 assert.deepEqual(all.find(r=>r.id.startsWith('event')).data,{v:1});
 applySync(db,[rec('position',12,{surah:3})],0);
 assert.deepEqual(applySync(db,[],0).records.find(r=>r.id==='position').data,{surah:3});
});
test('a device only pulls what changed after its cursor',()=>{
 const db=memDb();
 const first=applySync(db,[rec('a',1),rec('b',1)],0);
 assert.equal(first.records.length,2);
 const later=applySync(db,[rec('c',1)],first.cursor);
 assert.deepEqual(later.records.map(r=>r.id),['c']);
 assert.equal(applySync(db,[],later.cursor).records.length,0);
});
test('malformed records are skipped',()=>{
 const db=memDb();
 applySync(db,[null,{id:5},{id:'x',kind:'k'},{id:'big',kind:'k',updatedAt:1,data:'x'.repeat(400000)},rec('ok',1)],0);
 assert.deepEqual([...db.rows.keys()],['ok']);
});
test('a rejected older push gets the newer copy back even if already pulled',()=>{
 const db=memDb();
 const c=applySync(db,[rec('position',20,{surah:5})],0).cursor;
 const res=applySync(db,[rec('position',10,{surah:1})],c);
 assert.deepEqual(res.records.map(r=>r.data),[{surah:5}]);
});

test('rotation retains records and revokes the old space, deletion revokes the replacement',async()=>{
 const {DatabaseSync}=await import('node:sqlite');
 const {sqlDb,changeSpace,spaceRevoked}=await import('../reminders/sync.js');
 const sqlite=new DatabaseSync(':memory:');
 const sql={exec(query,...bindings){
  const statement=sqlite.prepare(query);
  if(!statement.columns().length){statement.run(...bindings);return {};}
  return {one:()=>statement.get(...bindings),toArray:()=>statement.all(...bindings)};
 }};
 applySync(sqlDb(sql,'old'),[rec('position',10,{surah:2})],0);
 assert.equal(changeSpace(sql,'old','new'),'ok');
 assert.equal(changeSpace(sql,'old','new'),'ok');
 assert.equal(changeSpace(sql,'old','different'),'revoked');
 assert.equal(spaceRevoked(sql,'old'),true);
 assert.equal(applySync(sqlDb(sql,'new'),[],0).records[0].data.surah,2);
 assert.equal(changeSpace(sql,'new'),'ok');
 assert.equal(changeSpace(sql,'new'),'ok');
 assert.equal(spaceRevoked(sql,'new'),true);
 assert.equal(applySync(sqlDb(sql,'new'),[],0).records.length,0);
 sqlite.close();
});
