import {readFile} from 'node:fs/promises';
import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import {doc,setDoc,getDoc,deleteDoc,serverTimestamp} from 'firebase/firestore';
import test from 'node:test';
import assert from 'node:assert/strict';
import {syncRecord} from '../src/sync-record.js';
const env=await initializeTestEnvironment({projectId:'demo-tilawah',firestore:{rules:(await readFile('firestore.rules','utf8')).replace('__OWNER_UID__','owner')}});
const own=env.authenticatedContext('owner').firestore();
const stranger=env.authenticatedContext('stranger').firestore();
const anon=env.unauthenticatedContext().firestore();
const note={kind:'note',data:{verse:'1:1',text:'private'},updatedAt:1,syncedAt:serverTimestamp()};
test('owner saves while anonymous users and strangers cannot read or write',async()=>{
 await assertSucceeds(setDoc(doc(own,'users/owner/records/note:1:1'),note));
 await assertFails(getDoc(doc(stranger,'users/owner/records/note:1:1')));
 await assertFails(getDoc(doc(anon,'users/owner/records/note:1:1')));
 await assertFails(setDoc(doc(stranger,'users/stranger/records/note:1:1'),note));
});
test('rejects malformed or oversized records and forged timestamps',async()=>{
 await assertFails(setDoc(doc(own,'users/owner/records/note:1:1'),{...note,data:{verse:'1:1',text:'x'.repeat(10001)}}));
 await assertFails(setDoc(doc(own,'users/owner/records/note:1:1'),{...note,secret:'no'}));
 await assertFails(setDoc(doc(own,'users/owner/records/note:1:1'),{...note,syncedAt:1}));
});
test('events are immutable and clients cannot change delivery state',async()=>{
 const ref=doc(own,'users/owner/records/event:one');
 const e={kind:'event',data:{verse:'1:1',day:'2026-10-30',goal:5,letters:19},updatedAt:1,syncedAt:serverTimestamp()};
 await assertSucceeds(setDoc(ref,e));
 await assertSucceeds(setDoc(ref,e));
 await assertFails(setDoc(ref,{...e,data:{...e.data,letters:200}}));
 await assertFails(deleteDoc(ref));
 await assertFails(setDoc(doc(own,'users/owner/deliveries/2026-10-30'),{status:'sent'}));
});
test('reinstalled event collision does not prevent syncing subsequent notes',async()=>{
 const ref=doc(own,'users/owner/records/event:restore');
 const first={id:'event:restore',kind:'event',data:{verse:'1:1',day:'2026-10-30',goal:5,letters:19},updatedAt:10,dirty:true};
 await syncRecord(own,ref,first);
 const restored=await syncRecord(own,ref,{...first,updatedAt:20});
 assert.equal(restored.updatedAt,10);
 const nr=doc(own,'users/owner/records/note:1:2');
 const newer={id:'note:1:2',kind:'note',data:{verse:'1:2',text:'newer'},updatedAt:30,dirty:true};
 await syncRecord(own,nr,newer);
 const result=await syncRecord(own,nr,{...newer,updatedAt:20,data:{verse:'1:2',text:'older'}});
 assert.equal(result.data.text,'newer');
 assert.equal((await getDoc(nr)).data().data.text,'newer');
});
test.after(()=>env.cleanup());
