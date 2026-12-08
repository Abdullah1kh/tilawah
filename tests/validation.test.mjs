import test from 'node:test';
import assert from 'node:assert/strict';
import {validRecord} from '../src/validation.js';
const quran={surahs:[{verses:[{}]}]};
test('malformed restored data is excluded without mutating the original',()=>{
 const note={id:'note:999:1',kind:'note',updatedAt:1,data:{verse:'999:1',text:'recover me'}};
 assert.equal(validRecord(note,quran),false);assert.equal(note.data.text,'recover me');
 assert.equal(validRecord({...note,data:{verse:'1:1',text:'valid'}},quran),true);
 assert.equal(validRecord({id:'settings',kind:'settings',updatedAt:1,data:{timezone:'invalid'}},quran),false);
 assert.equal(validRecord({id:'event:x',kind:'event',updatedAt:1,data:{verse:'1:1',day:'2026-02-30',goal:5,letters:2}},quran),false);
});
