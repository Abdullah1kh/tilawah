import {cleanTransliteration} from './reading.js';
// Indo-Pak text and transliteration come from Quran.com's public API on first use; the service worker keeps them offline.
const API='https://api.quran.com/api/v4/quran';
let indopak,translit;
async function get(url){const res=await fetch(url);if(!res.ok)throw new Error(`Quran.com ${res.status}`);return res.json();}
// Pin the source data and its order while allowing changes to API metadata.
async function verifySnapshot(rows, expected) {
 const bytes = new TextEncoder().encode(JSON.stringify(rows));
 const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
 const actual = Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
 if (actual !== expected) throw new Error('Quran source does not match the verified snapshot');
 return rows;
}

export const loadIndopak=()=>indopak??=get(`${API}/verses/indopak_nastaleeq`).then(d => verifySnapshot(
 d.verses.map(v => [v.verse_key, v.text_indopak_nastaleeq]),
 'e9790e68f83ffdf228f82b5338d6ea58e8523bb30cf571b09f41238df53df2ca',
)).then(rows => new Map(rows)).catch(e=>{indopak=null;throw e;});
// Resource 57 is listed in Quran order, so the n-th entry is the n-th ayah of the Quran.
export const loadTranslit=()=>translit??=get(`${API}/translations/57`).then(d => verifySnapshot(
 d.translations.map(t => t.text),
 '7a56b46810745bb0caf13aecc9128312dcc3499e06b1a6ba55a11f99fddccee2',
)).then(rows => rows.map(text => cleanTransliteration(text).replace(/[ʿʾ]/g, "'"))).catch(e=>{translit=null;throw e;});
