import test from 'node:test';
import assert from 'node:assert/strict';
import {sessionEvents} from '../src/session.js';
const surah={id:1,verses:[{id:1,arabic:'بسم'},{id:2,arabic:'الله'},{id:3,arabic:'رب'}]};
test('session confirms only its explicit range and deduplicates prior readings',()=>{
 const existing=[{id:'event:2026-12-08:1:2'}];
 const events=sessionEvents(surah,1,3,'2026-12-08',5,existing);
 assert.deepEqual(events.map(e=>e.data.verse),['1:1','1:3']);
 assert.equal(events[0].data.goal,5);assert.equal(events[0].data.letters,3);
});
test('invalid session ranges cannot credit unread or nonexistent verses',()=>{
 for(const [a,b] of [[0,2],[2,1],[1,4],[1,1.5]])assert.throws(()=>sessionEvents(surah,a,b,'2026-12-08',5,[]));
 assert.equal(sessionEvents(surah,2,2,'2026-12-08',5,[]).length,1);
});
