import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root));
const q = JSON.parse(read('public/data/quran.json'));
const counts = [7,286,200,176,120,165,206,75,129,109,123,111,43,52,99,128,111,110,98,135,112,78,118,64,77,227,93,88,69,60,34,30,73,54,45,83,182,88,75,85,54,53,89,59,37,35,38,29,18,45,60,49,62,55,78,96,29,22,24,13,14,11,11,18,12,12,30,52,52,44,28,28,20,56,40,31,50,40,46,42,29,19,36,25,22,17,19,26,30,20,15,21,11,8,8,19,5,8,8,11,11,8,3,9,5,4,7,3,6,3,5,4,5,6];
assert.equal(q.surahs.length,114);
let total=0;
q.surahs.forEach((s,i)=>{
 assert.equal(s.id,i+1); assert.equal(s.verses.length,counts[i]);
 s.verses.forEach((v,j)=>{assert.equal(v.id,j+1);assert.ok(v.arabic.trim());assert.ok(v.english.trim());total++;});
});
assert.equal(total,6236);
for(const [path,sha] of Object.entries(JSON.parse(read('public/data/checksums.json')))) assert.equal(createHash('sha256').update(read(path)).digest('hex'),sha,path);
console.log('Content verified: 114 surahs, 6236 aligned verses, SHA-256 checksums match.');
