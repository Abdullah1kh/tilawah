import test from 'node:test';
import assert from 'node:assert/strict';
import {nextMilestone,milestone,readAyah,step,quranProgress,hasanatOn,cleanTransliteration} from '../src/reading.js';

const quran={surahs:[{id:1,verses:[{arabic:'بسم'},{arabic:'الحمد'}]},...Array.from({length:113},(_,i)=>({id:i+2,verses:[{arabic:'الم'}]}))]};

test('timer milestones go 1, 2, 3, 5, 7, 10 minutes, then every 5',()=>{
 assert.deepEqual([0,59,60,130,200,400,500,600,601,900].map(nextMilestone),[60,60,120,180,300,420,600,900,900,1200]);
 assert.equal(milestone(3).icon,'egg-crack');assert.equal(milestone(7).icon,'bird');assert.equal(milestone(10).next,15);assert.equal(milestone(20).next,25);
});
test('Next counts the ayah on screen once per day and moves on',()=>{
 const {event,next}=readAyah(quran,{surah:1,ayah:2},'2026-12-09',5,[]);
 assert.equal(event.id,'event:2026-12-09:1:2');assert.equal(event.data.letters,5);assert.deepEqual(next,{surah:2,ayah:1});
 assert.equal(readAyah(quran,{surah:1,ayah:2},'2026-12-09',5,[event]).event,null);
});
test('stepping crosses surahs and stops at both ends of the Quran',()=>{
 assert.deepEqual(step(quran,{surah:2,ayah:1},-1),{surah:1,ayah:2});
 assert.deepEqual(step(quran,{surah:1,ayah:1},-1),{surah:1,ayah:1});
 assert.deepEqual(step(quran,{surah:114,ayah:1},1),{surah:114,ayah:1});
});
test('progress and daily hasanat',()=>{
 assert.equal(quranProgress(quran,{surah:1,ayah:1}),0);
 assert.equal(quranProgress(quran,{surah:2,ayah:1}),2/115);
 const e=(day,letters)=>({kind:'event',data:{day,letters}});
 assert.equal(hasanatOn([e('a',3),e('a',4),e('b',9),{kind:'note',data:{day:'a'}}],'a'),70);
});
test('transliteration loses ASCII stand-ins',()=>{
 assert.equal(cleanTransliteration('Alhamdu lillahi rabbi alAAalameen'),'Alhamdu lillahi rabbi alʿalameen');
 assert.equal(cleanTransliteration('la ta/khuthuhu <b>x</b>'),'la taʾkhuthuhu x');
});
