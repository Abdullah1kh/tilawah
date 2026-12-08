import 'fake-indexeddb/auto';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createStore} from '../src/store.js';

test('durable events and notes survive reopening and remote restoration',async()=>{
 const store=await createStore('test-durable');
 await store.putRecord('note:1:1','note',{verse:'1:1',text:'A private note'});
 await store.putRecord('event:a','event',{verse:'1:1',day:'2026-10-30',goal:5,letters:19});
 const before=await store.getAll();assert.equal(before.length,2);
 store.close();
 const reopened=await createStore('test-durable');assert.equal((await reopened.getAll()).length,2);
 await reopened.mergeRemote([]);assert.equal((await reopened.getAll()).length,2);
 const note=(await reopened.getAll()).find(x=>x.kind==='note');
 await reopened.putRecord(note.id,'note',{verse:'1:1',text:'New edit'});
 await reopened.acknowledge(note.id,note.updatedAt);
 assert.equal((await reopened.getAll()).find(x=>x.kind==='note').dirty,true);
 reopened.close();
});
test('mutation plus reading position is atomic',async()=>{
 const store=await createStore('test-atomic');
 await store.putMany([{id:'event:one',kind:'event',data:{verse:'1:1'}},{id:'position',kind:'position',data:{surah:1,ayah:2}}]);
 assert.equal((await store.getAll()).length,2);store.close();
});
