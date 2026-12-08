import {cleanTransliteration} from './reading.js';
// Indo-Pak text and transliteration come from Quran.com's public API on first use; the service worker keeps them offline.
const API='https://api.quran.com/api/v4/quran';
let indopak,translit;
async function get(url){const res=await fetch(url);if(!res.ok)throw new Error(`Quran.com ${res.status}`);return res.json();}
export const loadIndopak=()=>indopak??=get(`${API}/verses/indopak_nastaleeq`).then(d=>new Map(d.verses.map(v=>[v.verse_key,v.text_indopak_nastaleeq]))).catch(e=>{indopak=null;throw e;});
// Resource 57 is listed in Quran order, so the n-th entry is the n-th ayah of the Quran.
export const loadTranslit=()=>translit??=get(`${API}/translations/57`).then(d=>d.translations.map(t=>cleanTransliteration(t.text))).catch(e=>{translit=null;throw e;});
