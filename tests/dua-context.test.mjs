import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';

const read = name => JSON.parse(readFileSync(new URL('../src/'+name+'.json', import.meta.url), 'utf8'));
const {items} = read('azkar');
const context = read('dua-context');
const roman = read('dua-roman');

test('every built-in entry has context and every recitation has an offline Roman path', () => {
 for (const [id, item] of Object.entries(items)) {
  const entry = context[id];
  assert.ok(entry?.title, id);
  if (id.startsWith('h')) {
   assert.equal(String(entry.hisn), id.slice(1));
   assert.match(entry.slug, /^[a-z0-9-]+$/);
  }
  if (!item.verses && item.arabic) {
   assert.ok(roman[item.arabic] || entry.recitations?.length ||
    ['instruction', 'narration'].includes(entry.type), id);
  }
  if (item.evening?.arabic && !item.evening.verses) {
   assert.ok(roman[item.evening.arabic] || entry.evening?.length, id+' evening');
  }
  for (const part of entry.recitations ?? []) {
   assert.ok(item.arabic.normalize('NFC').includes(part.arabic.normalize('NFC')), id);
   assert.match(part.roman, /[a-z]/i, id);
  }
 }
});
