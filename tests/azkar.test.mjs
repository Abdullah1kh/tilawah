import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {suggestedSet,countDhikr,doneCount} from '../src/azkar.js';
const azkar=JSON.parse(readFileSync(new URL('../src/azkar.json',import.meta.url)));

test('azkar data has every set with Arabic, English and a repeat target',()=>{
 assert.deepEqual(azkar.sets.map(s=>s.id),['morning','evening','salah','sleep','waking']);
 for(const s of azkar.sets)for(const i of s.items){assert.ok(i.arabic&&i.english);assert.ok(Number.isInteger(i.repeat)&&i.repeat>=1);}
});
test('suggested set follows the time of day',()=>{
 assert.deepEqual([6,13,17,22,2].map(suggestedSet),['morning','salah','evening','sleep','sleep']);
});
test('counter stops at the repeat target and marks the dhikr done',()=>{
 const counts={},set={id:'salah',items:[{id:1,repeat:3},{id:2,repeat:1}]};
 for(let n=0;n<5;n++)countDhikr(counts,'salah',set.items[0]);
 assert.equal(counts.salah[1],3);assert.equal(doneCount(counts,set),1);
 countDhikr(counts,'salah',set.items[1]);assert.equal(doneCount(counts,set),2);
});
test('switched-off dhikr leave the list and the progress count',async()=>{
 const {shownSet}=await import('../src/azkar.js');
 const set={id:'sleep',items:[{id:1,repeat:1},{id:2,repeat:3}]};
 const mine=shownSet(set,{sleep:[2],morning:[1]});
 assert.deepEqual(mine.items.map(i=>i.id),[1]);
 const counts={sleep:{1:1}};assert.equal(doneCount(counts,mine),1);
 assert.equal(shownSet(set,{}).items.length,2);
});
