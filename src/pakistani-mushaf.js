// Read the publisher's pinned HTML directly and keep a verified copy on this device.
import checksums from './pakistani-mushaf-checksums.json';

const source = 'https://raw.githubusercontent.com/lateef-shaikh/pakistani-mushaf/7d5b0bea604148f5657a2e7da18e745f0a56ffe1/';
const fontFile = 'PakTypeNaskhBasicWide.woff2';
const cacheName = 'tilawah-paktype-v1';
let fontPromise;

async function verifiedFile(name) {
 const cache = await caches.open(cacheName);
 const url = source + name;
 const cached = await cache.match(url);
 if(cached){
  const bytes=await cached.arrayBuffer();
  if(await matchesSource(name,bytes))return bytes;
  await cache.delete(url);
 }
 const response = await fetch(url,{cache:'reload'});
 if (!response.ok) throw new Error('Pakistani Mushaf download failed');
 const bytes = await response.arrayBuffer();
 if (!await matchesSource(name,bytes)) throw new Error('Pakistani Mushaf source changed');
 await cache.put(url,new Response(bytes));
 return bytes;
}

async function matchesSource(name,bytes){
 const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
 const hex = Array.from(hash, byte => byte.toString(16).padStart(2, '0')).join('');
 return hex===checksums[name];
}

function markedText(element) {
 return Array.from(element.childNodes, node => {
  if (node.nodeType === 3) return node.textContent;
  if (node.nodeType === 1 && node.matches('[data-type="ra"], [data-type="eoa"]')) return node.textContent.trim();
  return '';
 }).join('').replace(/\s+/g, ' ').trim();
}

export async function loadPakistaniChapter(surah, expectedCount) {
 const name = String(surah).padStart(3, '0') + '.html';
 const bytes = await verifiedFile(name);
 const doc = new DOMParser().parseFromString(new TextDecoder().decode(bytes), 'text/html');
 const section = doc.querySelector(`section[data-sura="${surah}"][data-mushaf="pakistani"]`);
 const ayahs = [...(section?.querySelectorAll('[data-type="aaya"]') ?? [])];
 if (ayahs.length !== expectedCount || ayahs.some((v, i) => Number(v.dataset.aaya) !== i + 1)) {
  throw new Error('Pakistani Mushaf ayah numbering does not match');
 }
 return {
  ayahs: ayahs.map(markedText),
  bismillah: section.querySelector('[data-type="tasmia"]')?.textContent.trim(),
 };
}

export function loadPakistaniFont() {
 return fontPromise ??= verifiedFile(fontFile).then(async bytes => {
  const font = await new FontFace('PakistaniMushaf', bytes).load();
  document.fonts.add(font);
 }).catch(error => {
  fontPromise = undefined;
  throw error;
 });
}

export async function downloadPakistaniMushaf(surahs, progress) {
 await loadPakistaniFont();
 // Limit requests so the offline download stays responsive on mobile.
 for (let start = 0; start < surahs.length; start += 6) {
  const group = surahs.slice(start, start + 6);
  await Promise.all(group.map(s => loadPakistaniChapter(s.id, s.verses.length)));
  progress(start + group.length);
 }
}


export async function hasPakistaniFiles(){
 if(!('caches' in globalThis))return false;
 const cache=await caches.open(cacheName);
 const urls=new Set((await cache.keys()).map(request=>request.url));
 return Object.keys(checksums).every(name=>urls.has(source+name));
}
