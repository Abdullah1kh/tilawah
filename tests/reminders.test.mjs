import test from 'node:test';
import assert from 'node:assert/strict';
import {isDue,dueDay,fields,unfields} from '../reminders/worker.js';
test('only sends inside a fifteen minute local window',()=>{
 const r={enabled:true,time:'20:00',timezone:'Asia/Karachi',token:'token'};
 assert.equal(isDue(r,new Date('2026-10-30T15:05:00Z')),true);
 assert.equal(isDue(r,new Date('2026-10-30T15:16:00Z')),false);
 assert.equal(isDue({...r,enabled:false},new Date('2026-10-30T15:05:00Z')),false);
});
test('Firestore REST codec preserves nested data',()=>{
 const value={enabled:true,n:5,text:'note',data:{token:'hello'}};
 assert.deepEqual(unfields(fields(value)),value);
});

test('late night reminder uses the scheduled day after midnight',()=>{
 const r={enabled:true,time:'23:58',timezone:'Asia/Karachi',token:'token'};
 assert.equal(dueDay(r,new Date('2026-10-30T19:00:00Z')),'2026-10-30');
 assert.equal(isDue(r,new Date('2026-10-30T19:00:00Z')),true);
});
