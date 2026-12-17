import {cleanTransliteration} from './reading.js';
// Indo-Pak text and transliteration come from Quran.com's public API on first use; the service worker keeps them offline.
const API='https://api.quran.com/api/v4/quran';
const INDOPAK_URL = `${API}/verses/indopak_nastaleeq`;
const INDOPAK_FONT = 'https://verses.quran.foundation/fonts/quran/hafs/nastaleeq/indopak/indopak-nastaleeq-waqf-lazim-v4.2.1.woff2';
const TRANSLIT_URL = `${API}/translations/57`;
const REMOTE_CACHE = 'tilawah-remote-v1';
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

const verifyIndopak = data => verifySnapshot(
 data.verses.map(verse => [verse.verse_key, verse.text_indopak_nastaleeq]),
 'e9790e68f83ffdf228f82b5338d6ea58e8523bb30cf571b09f41238df53df2ca',
);
export const loadIndopak=()=>indopak??=get(INDOPAK_URL).then(verifyIndopak)
 .then(rows => new Map(rows)).catch(error=>{indopak=null;throw error;});

export async function downloadIndopak(progress){
 const cache = await caches.open(REMOTE_CACHE);
 // Fetch a fresh copy so a bad cached response can be repaired.
 progress?.('Downloading Arabic, font and Simple Roman…');
 const [text, font, roman] = await Promise.all([INDOPAK_URL, INDOPAK_FONT, TRANSLIT_URL].map(url =>
  fetch(url + '?tilawah-offline=1', {cache:'reload'})));
 if ([text, font, roman].some(response => !response.ok)) throw new Error('Could not download the offline reading files');
 progress?.('Verifying the Arabic and Simple Roman…');
 const [rows, romanRows] = await Promise.all([
  text.clone().json().then(verifyIndopak),
  roman.clone().json().then(verifyTransliteration),
 ]);
 const fontBytes = await font.clone().arrayBuffer();
 const face = new FontFace('IndoPakOfflineCheck', fontBytes);
 await face.load();
 progress?.('Saving the verified files…');
 await Promise.all([
  cache.put(INDOPAK_URL,text),
  cache.put(INDOPAK_FONT,font),
  cache.put(TRANSLIT_URL,roman),
 ]);
 indopak = Promise.resolve(new Map(rows));
 translit = Promise.resolve(formatTransliteration(romanRows));
}

// Resource 57 is listed in Quran order, so the n-th entry is the n-th ayah of the Quran.
const verifyTransliteration = d => verifySnapshot(
 d.translations.map(t => t.text),
 '7a56b46810745bb0caf13aecc9128312dcc3499e06b1a6ba55a11f99fddccee2',
);
// Split confirmed word joins in resource 57 against the Arabic ayah.
const wordBoundaries = {
 ibraheemualqawaAAida:'ibraheemu alqawaAAida',
 rabbanataqabbal:'rabbana taqabbal',
 wajAAalnamuslimayni:'wajAAalna muslimayni',
 ommatanmuslimatan:'ommatan muslimatan',
 watubAAalayna:'watub AAalayna',
 atinafee:'aatinaa fee',
 thahabamughadiban:'thahaba mughaadiban',
 AAalayhifanada:'AAalayhi fanaadaa',
 aththulumatian:'aththulumaati an',
 inneekuntu:'innee kuntu',
 'al-akhiratihasanatan':'al-akhirati hasanatan',
};
export const formatSimpleRoman=text=>cleanTransliteration(
 text.replace(/\S+/g,word=>Object.hasOwn(wordBoundaries,word)?wordBoundaries[word]:word),
).replace(/[ʿʾ]/g,"'");
const formatTransliteration = rows => rows.map(formatSimpleRoman);
export const loadTranslit=()=>translit??=downloadTransliteration()
 .catch(error=>{translit=null;throw error;});

export async function hasTransliteration(){
 if(!('caches' in globalThis))return false;
 const cached=await (await caches.open(REMOTE_CACHE)).match(TRANSLIT_URL);
 if(!cached)return false;
 try{await cached.json().then(verifyTransliteration);return true;}catch{return false;}
}

export async function hasIndopakFiles(){
 if(!('caches' in globalThis))return false;
 const cache=await caches.open(REMOTE_CACHE);
 const [text,font]=await Promise.all([cache.match(INDOPAK_URL),cache.match(INDOPAK_FONT)]);
 return Boolean(text&&font);
}

// Both script packs share one copy of the verse-indexed Simple Roman text.
export async function downloadTransliteration(){
 const cache = await caches.open(REMOTE_CACHE);
 const cached = await cache.match(TRANSLIT_URL);
 if (cached) {
  try {
   const rows = await cached.json().then(verifyTransliteration);
   return formatTransliteration(rows);
  } catch {
   // Replace an incomplete or stale copy with a fresh, verified response.
  }
 }
 const response = await fetch(TRANSLIT_URL + '?tilawah-offline=1', {cache:'reload'});
 if (!response.ok) throw new Error('Could not download Simple Roman');
 const rows = await response.clone().json().then(verifyTransliteration);
 await cache.put(TRANSLIT_URL,response);
 const formatted=formatTransliteration(rows);
 translit=Promise.resolve(formatted);
 return formatted;
}
