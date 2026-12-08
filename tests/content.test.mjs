import test from 'node:test';
import assert from 'node:assert/strict';
test('bundled Quran is complete, aligned and unmodified',async()=>{await import('../scripts/verify-content.mjs');});

import {splitBismillah,countLetters} from '../src/core.js';
test('Bismillah is separated from ayah 1 and not counted as part of it',async()=>{
 const {readFileSync}=await import('node:fs');
 const q=splitBismillah(JSON.parse(readFileSync(new URL('../public/data/quran.json',import.meta.url))));
 assert.deepEqual(q.surahs.filter(s=>!s.bismillah).map(s=>s.id),[1,9]);
 // Tirmidhi 2910: "Alif is a letter, Lam is a letter and Mim is a letter."
 assert.equal(countLetters(q.surahs[1].verses[0].arabic),3);
 assert.equal(countLetters(q.surahs[0].verses[0].arabic),19);
});
