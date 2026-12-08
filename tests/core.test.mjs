import test from 'node:test';
import assert from 'node:assert/strict';
import { dayKey, shiftDay, countLetters, summarize, mergeRecords, ackRecord } from '../src/core.js';

test('day uses configured timezone around midnight',()=>{
 assert.equal(dayKey(new Date('2026-10-29T20:00:00Z'),'Asia/Karachi'),'2026-10-30');
 assert.equal(shiftDay('2024-03-01',-1),'2024-02-29');
});
test('letter estimate excludes diacritics punctuation and numerals',()=>{
 assert.equal(countLetters('بِسْمِ اللَّهِ ١ ۝'),7);
});
const event=(id,day,goal=2)=>({id,kind:'event',data:{day,goal,letters:7,verse:'1:1'},updatedAt:1});
test('deduplicates events and keeps current streak through yesterday',()=>{
 const a=event('a','2026-10-28'),b=event('b','2026-10-28'),c=event('c','2026-10-29'),d=event('d','2026-10-29');
 const s=summarize([a,a,b,c,d], '2026-10-30');
 assert.equal(s.total,4);assert.equal(s.streak,2);assert.equal(s.hasanat,280);
 assert.equal(summarize([a,b,c,d],'2026-10-31').streak,2,'one missed day is forgiven while today can still be read');
 assert.equal(summarize([a,b,c,d],'2026-11-01').streak,0,'two missed days break it');
});
test('goal stored in events preserves historical completion',()=>{
 const s=summarize([event('a','2026-10-29',1)],'2026-10-30');
 assert.equal(s.streak,1);assert.equal(s.days['2026-10-29'].goal,1);
});
test('remote restore keeps dirty local edits and never clears absent local data',()=>{
 const local={id:'n',kind:'note',data:{text:'new'},updatedAt:3,dirty:true};
 const remote={...local,data:{text:'old'},updatedAt:2,dirty:false};
 assert.equal(mergeRecords([local],[remote])[0].data.text,'new');
 assert.equal(mergeRecords([local],[]).length,1);
 assert.equal(mergeRecords([],[remote])[0].dirty,false);
});
test('late acknowledgement cannot discard a newer local edit',()=>{
 const local={id:'n',updatedAt:3,dirty:true};
 assert.equal(ackRecord(local,2).dirty,true);
 assert.equal(ackRecord(local,3).dirty,false);
});

test('cloud event is canonical after reinstall and newer cloud edits win',()=>{
 const local={id:'event:day:1:1',kind:'event',updatedAt:20,dirty:true,data:{letters:7}};
 const remote={...local,updatedAt:10,dirty:false};
 assert.deepEqual(mergeRecords([local],[remote]),[remote]);
 const draft={id:'note:1:1',kind:'note',updatedAt:10,dirty:true,data:{text:'older'}};
 const saved={...draft,updatedAt:20,dirty:false,data:{text:'newer'}};
 assert.deepEqual(mergeRecords([draft],[saved]),[saved]);
});
