import {readdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const base=process.env.BASE_PATH||'/';
if(!/^\/[a-zA-Z0-9_/-]*$/.test(base)||!base.endsWith('/'))throw new Error('BASE_PATH must be a slash-delimited URL path');
const names=await readdir('dist',{recursive:true}),assets=[];
for(const name of names){if(name.startsWith('data/academy/')&&name.endsWith('.pdf'))continue;if(!name.includes('.')||name==='sw.js'||name.endsWith('.map')||/Phosphor-[^/]*\.(svg|ttf|woff)$/.test(name))continue;try{await readFile(`dist/${name}`);assets.push(name);}catch{}}
const version=createHash('sha256').update((await Promise.all(assets.map(a=>readFile('dist/'+a)))).map(b=>createHash('sha256').update(b).digest('hex')).join('')).digest('hex').slice(0,12);
const prefix='tilawah-'+base.replaceAll('/','_')+'-';
await writeFile('dist/sw.js',`const BASE=${JSON.stringify(base)},PREFIX=${JSON.stringify(prefix)},CACHE=PREFIX+'${version}';
const ASSETS=${JSON.stringify(assets.map(a=>base+a))};
// Hashed assets and the unchanged Quran file are copied from the previous cache instead of re-downloaded.
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>Promise.all(ASSETS.map(async url=>{const old=(url.includes('/assets/')||url.endsWith('/data/quran.json'))&&await caches.match(url);const res=old||await fetch(url,{cache:'no-cache'});if(!res.ok)throw new Error('Precache failed: '+url);await cache.put(url,res);})))));
self.addEventListener('activate',event=>event.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith(PREFIX)&&key!==CACHE)await caches.delete(key);await self.clients.claim();for(const client of await self.clients.matchAll())client.postMessage({offlineReady:true});})()));
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);
 // Indo-Pak text, transliteration and font from Quran.com: cache-first so reading works offline after the first load.
 if(url.searchParams.get('tilawah-offline')==='1')return;
 if(event.request.method==='GET'&&(url.origin==='https://api.quran.com'||url.origin==='https://verses.quran.foundation')){event.respondWith(caches.open('tilawah-remote-v1').then(async cache=>await cache.match(event.request)||fetch(event.request).then(res=>{if(res.ok)void cache.put(event.request,res.clone());return res;})));return;}
 if(event.request.method!=='GET'||url.origin!==self.location.origin||!url.pathname.startsWith(BASE)||url.pathname.startsWith('/__/'))return;
 if(url.pathname===BASE+'config.json'){event.respondWith(fetch(event.request).catch(async()=>await caches.match(event.request)||Response.error()));return;}
 if(event.request.mode==='navigate'){
  event.respondWith(caches.open(CACHE).then(async cache=>await cache.match(BASE+'index.html')||fetch(event.request)));
  return;
 }
 event.respondWith(caches.open(CACHE).then(async cache=>await cache.match(url.pathname)||fetch(event.request)));
});
self.addEventListener('push',event=>{let m={};try{m=event.data.json();}catch{}event.waitUntil(self.registration.showNotification(m.title||'Tilawah',{body:m.body||'A moment for your azkar.',icon:BASE+'icon-192.png',badge:BASE+'icon-192.png',tag:'tilawah-'+(m.azkar||'daily'),data:{azkar:m.azkar}}));});
self.addEventListener('notificationclick',event=>{event.notification.close();event.waitUntil((async()=>{const list=await self.clients.matchAll({type:'window',includeUncontrolled:true});const existing=list.find(c=>new URL(c.url).origin===self.location.origin&&new URL(c.url).pathname.startsWith(BASE));const azkar=event.notification.data?.azkar;if(existing){if(azkar)existing.postMessage({azkar});return existing.focus();}return self.clients.openWindow(BASE+(azkar?'#azkar='+encodeURIComponent(azkar):''));})());});
`);
console.log(`Offline cache ${version}: ${assets.length} bundled assets at ${base}.`);
