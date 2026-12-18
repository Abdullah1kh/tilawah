import './style.css';
import './design.css';
import {actionIcons} from './action-icons.js';
import {createStore} from './store.js';
import {dayKey,shiftDay,summarize,splitBismillah,escapeHtml as esc} from './core.js';
import {validRecord} from './validation.js';
import juzStarts from './juz.json';
import azkar from './azkar.json';
import {tabIcons} from './tab-icons.js';
import {downloadPakistaniMushaf,hasPakistaniFiles,loadPakistaniChapter,loadPakistaniFont} from './pakistani-mushaf.js';
import {dhikrCounts,countDhikr,doneCount,defaultLibrary,resolve,withNewCollections,migrateHidden,upsertItem,addCollection,restoreCollection,suggestedSets} from './azkar.js';
import {Coordinates,CalculationMethod,PrayerTimes,Madhab} from 'adhan';
import {nextMilestone,milestone,hasanatOf,hasanatOn,readAyah,step,quranProgress} from './reading.js';
import {downloadIndopak,downloadTransliteration,hasTransliteration,hasIndopakFiles,loadIndopak,loadTranslit} from './texts.js';
import {transliterate} from './translit.js';
import duaRoman from './dua-roman.json';
import duaContext from './dua-context.json';
import {fetchWordRoman,plainSpelling} from './word-roman.js';
import {makeBackup,readBackup} from './backup.js';
import {syncOnce} from './sync.js';
import {hijri,hijriLabel,specialDays,weekSummary,nextPrayer} from './islamic.js';

const base=import.meta.env.BASE_URL;
const $=s=>document.querySelector(s);
const allowsMotion=()=>!matchMedia('(prefers-reduced-motion: reduce)').matches;
let collectionQuery='',duaIndex=null,pakFontStatus='idle',romanStatus='idle';
const readingIcons={
 x:'M6 6l12 12M18 6 6 18',
 'arrow-left':'M20 12H4m7-7-7 7 7 7',
 'arrow-right':'M4 12h16m-7-7 7 7-7 7',
};
function icon(name){
 if(Object.hasOwn(readingIcons,name))return `<svg class="ph stroke-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${readingIcons[name]}"/></svg>`;
 const path=Object.hasOwn(actionIcons,name)?actionIcons[name]:actionIcons.info;
 return `<svg class="ph" viewBox="0 0 1024 1024" aria-hidden="true" focusable="false"><path transform="matrix(1 0 0 -1 0 960)" d="${path}"/></svg>`;
}
function hasanatIcon(){
 return `<svg class="ph hasanat-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
  <path d="M12 21c-.35 0-.7-.12-.98-.36l-6.7-5.7C1 12.12 1.27 7.26 4.74 5.03 7.16 3.47 10.15 4 12 6.09c1.85-2.09 4.84-2.62 7.26-1.06 3.47 2.23 3.74 7.09.42 9.91l-6.7 5.7c-.28.24-.63.36-.98.36Z"/>
  <path class="hasanat-leaf" d="M8.7 14.9c.08-3.13 2.44-5.33 6.86-5.74-.17 3.98-2.49 6.22-5.93 6.12l-1.05 1.17-.67-.64 1.05-1.14c1.27-1.36 2.67-2.47 4.14-3.32-1.65.61-3.13 1.8-4.4 3.55Z"/>
 </svg>`;
}
const tabIcon=name=>`<span class="tab-emblem"><svg class="tab-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${tabIcons[name]}"/></svg></span>`;
let store,quran,records=[],config={},cloud,view='today',status={message:'Saved on this device'},busy=false,noticeTimer,syncTimer,azkarSet=null,azkarDay=null,editing=false,dhikrGroup='dhikr';
let pickTab='surah',pickSurah=1,offsets=[],indopakText=null,indopakStatus='idle',translitText=null,session=null,ticker;
const defaults={goal:5,previousGoal:5,goalEffective:'0000-01-01',timezone:Intl.DateTimeFormat().resolvedOptions().timeZone,theme:'light',hijriOffset:0,fontSize:36,script:'indopak',translit:true};
const record=id=>records.find(r=>r.id===id);
const settings=()=>{
 const saved=record('settings')?.data;
 const legacyMode=saved?.translit===false?'off':'simple';
 return {...defaults,quranRoman:legacyMode,duaRoman:legacyMode,...saved};
};
const today=()=>dayKey(new Date(),settings().timezone);
const stats=()=>summarize(records,today());
const goal=()=>stats().days[today()]?.goal||(today()<settings().goalEffective?settings().previousGoal:settings().goal);
const todayCount=()=>stats().days[today()]?.count||0;
const REMINDER_URL=import.meta.env.VITE_REMINDER_URL,VAPID_KEY=import.meta.env.VITE_VAPID_PUBLIC_KEY;
const reminders=()=>{const d=record('reminders')?.data;return d?.id?d:null;};
const position=()=>record('position')?.data||{surah:1,ayah:1};
const juzOf=(s,a)=>juzStarts.findLast(j=>j.surah<s||(j.surah===s&&j.ayah<=a)).id;
const place=({surah,ayah})=>`${quran.surahs[surah-1].englishName} ${surah}:${ayah}`;
const seconds=day=>records.filter(r=>r.id.split(':')[1]===day&&r.id.startsWith('time:')).reduce((sum,r)=>sum+(Number(r.data.seconds)||0),0);
const allSeconds=()=>records.filter(r=>r.id.startsWith('time:')).reduce((n,r)=>n+(Number(r.data.seconds)||0),0);
const backupAge=()=>{const at=record('backup-meta')?.data?.at;return at?Math.floor((Date.now()-at)/86400000):null;};
const clock=t=>`${Math.floor(t/60)}:${String(t%60).padStart(2,'0')}`;
const duration=t=>t<60?`${t} sec`:t<3600?`${Math.round(t/60)} min`:`${Math.floor(t/3600)} h ${Math.round(t%3600/60)} min`;
function toast(message){$('#notice').textContent=message;$('#notice').classList.add('visible');clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('#notice').classList.remove('visible'),5000);}
async function refresh(renderUI=true){records=(await store.getAll()).filter(r=>validRecord(r,quran));if(renderUI)render();}
function queueSync(){clearTimeout(syncTimer);syncTimer=setTimeout(()=>{void cloud?.sync();void runSync();},4000);}
async function save(id,kind,data,renderUI=true){
 try{await store.putRecord(id,kind,data);await refresh(renderUI);queueSync();return true;}
 catch(error){toast('Could not save on this device. Please keep the app open and free some storage.');console.error('Local save failed',error.name);return false;}
}
function updateStatus(s){status=s;const el=$('#sync-status');if(el){el.textContent=s.message;el.title=s.detail||s.message;}const account=$('#account-status');if(account)account.textContent=s.message;}
function render(){
 const set=settings(),dt=set.theme==='auto'?dayTimes():null;document.documentElement.dataset.theme=dt?(Date.now()>=dt.maghrib||Date.now()<dt.fajr?'dark':'light'):set.theme;document.documentElement.style.setProperty('--arabic-size',`${set.fontSize}px`);
 const navigation=[['today','house','Today'],['quran','book-open','Quran'],['azkar','hands-praying','Dhikr'],['profile','user-circle','Profile'],['settings','gear-six','Settings']];
 const tab=view==='read'||view==='academy'?'quran':view==='tasbih'?'azkar':view,reading=view==='read';
 $('#app').innerHTML=`<aside class="sidebar"><a href="#today" class="brand" aria-label="Tilawah home"><img src="${base}icon.svg" alt=""/><span>Tilawah</span></a><nav aria-label="Main navigation">${navigation.map(([id,i,label])=>`<button data-view="${id}" class="nav-item ${tab===id?'active':''}" ${tab===id?'aria-current="page"':''}>${tabIcon(i)}<span>${label}</span></button>`).join('')}</nav></aside>
 <div data-surface="${view}" class="workspace ${reading?'reading':''}">${reading?'':`<header class="topbar"><a href="#today" class="mobile-brand"><img src="${base}icon.svg" alt=""/>Tilawah</a><span class="desktop-kicker" lang="ar" dir="rtl">تلاوة</span><div class="top-actions"><span class="top-chip" title="Day streak">${icon('flame')}${stats().streak}</span><span class="top-chip" title="Estimated hasanat today">${hasanatIcon()}${hasanatOn(records,today()).toLocaleString()}</span></div></header>`}<main id="main" tabindex="-1">${view==='today'?todayPage():reading?readerPage():view==='quran'?quranPage():view==='academy'?academyPage():view==='azkar'?azkarPage():view==='tasbih'?tasbihPage():view==='profile'?profilePage():preferences()}</main>${reading?'':'<footer class="attribution">Arabic: <a href="https://tanzil.net" target="_blank" rel="noopener">Tanzil</a> and <a href="https://quran.com" target="_blank" rel="noopener">Quran.com</a> (Indo-Pak, transliteration) · <a href="https://github.com/lateef-shaikh/pakistani-mushaf" target="_blank" rel="noopener">PakType source</a> · Translation by <a href="https://www.clearquran.com" target="_blank" rel="noopener">Talal Itani, ClearQuran.com</a></footer>'}</div>
 ${reading?'':`<nav class="mobile-nav" aria-label="Mobile navigation">${navigation.map(([id,i,label])=>`<button data-view="${id}" ${tab===id?'aria-current="page"':''} class="${tab===id?'active':''}">${tabIcon(i)}<span>${label}</span></button>`).join('')}</nav>`}<dialog id="move-dialog" aria-labelledby="move-heading"></dialog>`;
 bind();
}
const setIcons={morning:'sun-horizon',evening:'moon',fajr:'sun-horizon',dhuhr:'sun',asr:'cloud-sun',maghrib:'sun-dim',isha:'moon-stars',sleep:'bed',tahajjud:'star',waking:'sun',everyday:'house-line',distress:'heart',praise:'sparkle',quranic:'book-open-text'};
const azkarCounts=()=>{
 const day=today();
 if(azkarDay?.day!==day)azkarDay={day,counts:dhikrCounts(records,day)};
 return azkarDay.counts;
};
async function saveDhikrAction(set,item){
 try{
  await store.putRecord(`dhikr-action:${today()}:${crypto.randomUUID()}`,'local',{set,...(item?{item}:{})});
  await refresh(false);azkarDay=null;queueSync();
 }catch{azkarDay=null;toast('Could not save your count on this device.');render();}
}
// Your library: built-in collections by reference plus your own additions; earlier hide choices carry over.
const syncKey=()=>{const key=record('sync')?.data?.key;return typeof key==='string'&&/^[A-Z2-7]{24}$/.test(key)?key:null;};
const libraryDoc=()=>record('dhikr-library')?.data;
function libraryData(){
 const original=withNewCollections(azkar,structuredClone(libraryDoc()?.library||migrateHidden(defaultLibrary(azkar),record('dhikr-choice')?.data?.hidden)));
 const merged=new Map(original.collections.map(c=>[c.id,c]));
 const removed=new Set(original.removed||[]);
 for(const r of records.filter(r=>r.id.startsWith('dhikr-collection:'))){
  const id=r.id.slice('dhikr-collection:'.length);
  if(r.data.removed){removed.add(id);merged.delete(id);}
  else{removed.delete(id);merged.set(id,structuredClone(r.data.collection));}
 }
 return {collections:[...merged.values()],removed:[...removed]};
}
const collections=()=>resolve(azkar,libraryData());
const shown=c=>({...c,items:c.items.filter(i=>!i.hidden)});
const collection=id=>collections().find(c=>c.id===id);
async function saveLibrary(library){
 try{
  const before=new Map(libraryData().collections.map(c=>[c.id,c]));
  const after=new Map(library.collections.map(c=>[c.id,c]));
  const changes=[...new Set([...before.keys(),...after.keys()])].filter(id=>JSON.stringify(before.get(id))!==JSON.stringify(after.get(id)));
  await store.putMany(changes.map(id=>({id:`dhikr-collection:${id}`,kind:'local',data:after.has(id)?{collection:after.get(id)}:{removed:true}})));
  await refresh(false);queueSync();return true;
 }
 catch{toast('Could not save on this device.');return false;}
}
// Today's prayer times from the location saved when reminders were turned on, else typical times.
function dayTimes(){
 const c=record('coords')?.data,now=new Date(),bed=(reminders()?.bedtime||'22:30').split(':').map(Number);
 const at=(h,m)=>new Date(now.getFullYear(),now.getMonth(),now.getDate(),h,m).getTime();
 let t;
 if(Number.isFinite(c?.lat)){const params=CalculationMethod.Karachi();params.madhab=Madhab.Hanafi;const p=new PrayerTimes(new Coordinates(c.lat,c.lng),now,params);t=Object.fromEntries(['fajr','sunrise','dhuhr','asr','maghrib','isha'].map(k=>[k,p[k].getTime()]));}
 // shortcut: fixed times when no location is saved; turning on reminders saves the real location.
 else t={fajr:at(5,15),sunrise:at(6,40),dhuhr:at(12,15),asr:at(15,30),maghrib:at(17,15),isha:at(18,45)};
 return {...t,bedtime:Math.max(at(...bed),t.isha+30*60000)};
}
const nowSets=()=>suggestedSets(Date.now(),dayTimes()).map(collection).filter(c=>c&&shown(c).items.length);
const verseText=(i,map)=>i.verses.map(k=>{const [s,a]=k.split(':').map(Number);return map instanceof Map?map.get(k):map[offsets[s-1]+a-1];}).join(' ');
// Both word-based views share one request per ayah.
const romanWords=new Map();
function quranRoman(keys,mode){
 if(mode==='off')return '';
 const plain=translitText?keys.map(key=>{
  const [surah,ayah]=key.split(':').map(Number);
  return translitText[offsets[surah-1]+ayah-1];
 }).join(' '):'';
 if(mode==='simple')return plain?`<p class="translit">${esc(plain)}</p>`:romanNotice();
 return wordRoman(keys,mode,plain);
}
function romanNotice(){
 return romanStatus==='failed'
  ?`<p class="content-message">Roman text could not load. <button class="text-link" data-retry-roman>Retry</button></p>`
  :'<p class="content-message" role="status"><span class="busy-mark"></span> Loading Roman text…</p>';
}
function wordRoman(keys,mode,fallback){
 const entries=keys.map(key=>{
  if(!romanWords.has(key)){
   const entry={};
   romanWords.set(key,entry);
   fetchWordRoman(key).then(words=>{entry.words=words;},()=>{entry.failed=true;})
    .finally(()=>{if((view==='read'||view==='azkar'&&azkarSet)&&!$('dialog[open]'))render();});
  }
  return romanWords.get(key);
 });
 if(entries.some(entry=>entry.failed)){
  if(fallback)return `<p class="translit">${esc(fallback)}</p><p class="content-message">Showing offline Simple Roman. <button class="text-link" data-retry-roman>Retry word text</button></p>`;
  return romanNotice();
 }
 if(entries.some(entry=>!entry.words))return '<p class="content-message" role="status"><span class="busy-mark"></span> Loading word transliteration…</p>';
 return entries.map(({words})=>mode==='plain'
  ?`<p class="translit">${esc(words.map(plainSpelling).join(' '))}</p>`
  :`<ol class="roman-words" aria-label="Transliteration, word by word">${words.map(word=>`<li>${esc(word)}</li>`).join('')}</ol>`).join('');
}
function retryWordRoman(){
 for(const [key,entry] of romanWords)if(entry.failed)romanWords.delete(key);
}
function contextFor(item){
 const original=azkar.items[item.ref];
 if(original&&(item.arabic===original.arabic||item.arabic===original.evening?.arabic))return duaContext[item.ref];
}
function dhikrSource(item,context,scriptClass,includeFullText){
 const url=context?.hisn?`https://opendua.org/dua/${context.slug}`:context?.url||
  (item.verses?.length?`https://quran.com/${item.verses[0].replace(':','/')}`:item.sourceUrl);
 const label=context?.hisn?`Hisn al-Muslim ${context.hisn}`:item.source;
 const link=label&&typeof url==='string'&&/^https:\/\/(?:opendua\.org\/dua\/[a-z0-9-]+|quran\.com\/\d+\/\d+|sunnah\.com\/[a-z]+:\d+[a-z]?)$/.test(url)
  ?`<a href="${esc(url)}" rel="noopener" target="_blank">${esc(label)}</a>`:'';
 if(!label&&!item.reference&&!includeFullText)return '';
 return `<details class="dua-reference"><summary>${icon('book-open-text')} Source and context</summary><div class="dua-reference-body">
 ${link||label? `<p>${link||esc(label)}${link&&item.source&&item.source!==label?` · ${esc(item.source)}`:''}</p>`:''}
 ${item.reference?`<p lang="ar" dir="rtl">${esc(item.reference)}</p>`:''}
 ${includeFullText?`<p class="muted">Full Arabic entry</p><p class="arabic ${scriptClass}" lang="ar" dir="rtl">${esc(item.arabic)}</p>`:''}</div></details>`;
}
function duaAudio(context, evening){
 const recordings=evening?context?.eveningAudio:context?.audio;
 if(!recordings?.length)return '';
 return `<details class="dua-audio"><summary>${icon('play')} Listen to Muhammad Jumah <small>Online</small></summary>
 ${recordings.map((url,index)=>`<a href="${esc(url)}" target="_blank" rel="noopener">Open recitation${recordings.length>1?' '+(index+1):''} ${icon('arrow-right')}</a>`).join('')}
 </details>`;
}
function dhikrText(i,full=true){
 const set=settings();
 const indo=set.script==='indopak'&&(i.verses?!!indopakText:document.fonts.check('36px IndoPak','بِسْمِ'));
 const pakChapters=set.script==='paktype'&&i.verses?.map(key=>{
  const [surah,ayah]=key.split(':').map(Number);
  return {state:pakistaniChapter(quran.surahs[surah-1]),ayah};
 });
 const pakVerses=pakChapters&&pakChapters.map(({state,ayah})=>state.chapter?.ayahs[ayah-1]);
 const loading=pakChapters?.some?.(({state})=>state.status==='loading')||(i.verses&&set.script==='indopak'&&indopakStatus==='loading');
 const unavailable=i.verses&&!loading&&((pakChapters&&!pakVerses.every(Boolean))||(set.script==='indopak'&&!indo));
 const pak=Array.isArray(pakVerses)&&pakVerses.length>0&&pakVerses.every(Boolean);
 const arabic=pak?pakVerses.join(' '):i.verses?(indo?verseText(i,indopakText):i.verses.map(key=>{const [s,a]=key.split(':').map(Number);return quran.surahs[s-1].verses[a-1].arabic;}).join(' ')):i.arabic;
 const scriptClass=pak||(!i.verses&&set.script==='paktype'&&pakFontStatus==='ready')?'paktype':indo?'indopak':'';
 const context=contextFor(i),evening=azkarSet==='evening'&&!!(context?.evening||azkar.items[i.ref]?.evening?.arabic===i.arabic),parts=full&&!i.roman&&(azkarSet==='evening'&&context?.evening||context?.recitations);
 const kind=context?.type==='instruction'?'Practice':context?.type==='narration'?'Narration':'';
 const latin=i.roman||duaRoman[i.arabic]||'';
 const roman=i.verses?quranRoman(i.verses,set.duaRoman)
  :set.duaRoman==='off'?'':latin?`<p class="translit">${esc(set.duaRoman==='words'?latin:plainSpelling(latin))}</p>`
  :full&&i.arabic&&!kind&&!parts?`<p class="content-message">${i.custom?'Add Roman spelling in Edit.':'Roman spelling unavailable for this wording.'}</p>`:'';
 const heading=full&&context?.title?`<h2 class="dua-purpose">${kind?`${kind} · `:''}${esc(context.title)}</h2>`:'';
 const recitation=parts?.length?`<div class="dua-recitation"><p class="muted">${azkarSet==='evening'&&context.evening?'Evening wording':'Words to recite'}</p>${parts.map(part=>`${part.label?`<p class="muted">${esc(part.label)}</p>`:''}<p class="arabic ${scriptClass}" lang="ar" dir="rtl">${esc(part.arabic)}</p>${set.duaRoman==='off'?'':`<p class="translit">${esc(set.duaRoman==='words'?part.roman:plainSpelling(part.roman))}</p>`}`).join('')}</div>`:'';
 return `${heading}${i.instruction?`<p class="muted">${esc(i.instruction)}</p>`:''}${loading?'<p class="muted" role="status">Loading selected Quran script…</p>':`${unavailable?'<p class="muted">Showing Uthmani Quran text. Check your offline pack in Settings.</p>':''}${recitation||`<p class="arabic ${scriptClass}" lang="ar" dir="rtl">${esc(arabic)}</p>`}`}${recitation?'':roman}${i.english?`<p class="translation">${esc(i.english)}</p>`:''}${full?`<div class="dua-tools">${i.roman?"":duaAudio(context,evening)}${dhikrSource(i,context,scriptClass,!!recitation)}</div>`:''}`;
}
function loadScripts(targetView){
 if(settings().script==='indopak'&&!indopakText&&indopakStatus!=='loading'){
  indopakStatus='loading';
  Promise.all([loadIndopak(),document.fonts.load('36px IndoPak','بِسْمِ')])
   .then(([verses,faces])=>{
    if(!faces.length)throw new Error('Indo-Pak font unavailable');
    indopakText=verses;
    indopakStatus='ready';
   })
   .catch(()=>{indopakStatus='unavailable';})
   .then(()=>{if((view==='read'||view==='azkar'&&azkarSet)&&!$('dialog[open]'))render();});
 }
 const set=settings();
 if(targetView==='azkar'&&set.script==='paktype'&&pakFontStatus!=='loading'&&pakFontStatus!=='ready'){
  pakFontStatus='loading';
  loadPakistaniFont().then(()=>{pakFontStatus='ready';},()=>{pakFontStatus='failed';})
   .then(()=>{if(view==='azkar'&&azkarSet&&!$('dialog[open]'))render();});
 }
 const mode=targetView==='read'?set.quranRoman:set.duaRoman;
 if(mode!=='off'&&!translitText&&romanStatus!=='loading'){
  romanStatus='loading';
  loadTranslit().then(t=>{translitText=t;romanStatus='ready';},()=>{romanStatus='failed';})
   .then(()=>{if((view==='read'||view==='azkar'&&azkarSet)&&!$('dialog[open]'))render();});
 }
}
function azkarPage(){
 const counts=azkarCounts(),all=collections(),now=nowSets().map(c=>c.id);
 if(!azkarSet){
  const list=all.filter(c=>c.group===dhikrGroup&&!c.hidden),hiddenCols=all.filter(c=>c.group===dhikrGroup&&c.hidden);
  return `<section class="page-wrap collection-library"><header class="library-header"><h1>Dhikr &amp; Duas</h1><button class="secondary" id="new-collection">${icon('plus')} New collection</button></header>
  <div class="tabs library-tabs" role="group" aria-label="Collection type">${[['dhikr','Dhikr'],['dua','Duas']].map(([id,label])=>`<button type="button" aria-pressed="${dhikrGroup===id}" data-group="${id}" class="${dhikrGroup===id?'active':''}">${label}</button>`).join('')}</div>
  <div class="library-tools"><label class="search-field">${icon('magnifying-glass')}<input id="collection-search" type="search" aria-label="Find a collection" placeholder="Find a collection" value="${esc(collectionQuery)}"></label><button class="secondary" data-view="tasbih">${icon('hand-tap')} Tasbih</button></div>
  <section aria-label="Collections" class="collection-grid">${list.map(full=>{
   const c=shown(full),done=doneCount(counts,c),title=c.title.toLowerCase(),due=now.includes(c.id);
   return `<button class="collection-tile" data-azkar="${esc(c.id)}" data-collection-title="${esc(title)}" ${title.includes(collectionQuery.toLowerCase().trim())?'':'hidden'}><span class="routine-icon">${icon(setIcons[c.id]||'list-heart')}</span>${due?'<span class="due-label">Now</span>':''}<strong>${esc(c.title)}</strong><small>${c.items.length?done===c.items.length?'Complete today':`${done} of ${c.items.length} complete`:'Empty collection'}</small></button>`;
  }).join('')}</section>
  <p id="collection-empty" class="content-message" role="status" ${list.some(c=>c.title.toLowerCase().includes(collectionQuery.toLowerCase().trim()))?'hidden':''}>No collections match.</p>
  ${hiddenCols.length?`<details class="panel"><summary>Hidden sections (${hiddenCols.length})</summary><div class="surah-list">${hiddenCols.map(c=>`<button class="surah-row" data-azkar="${c.id}"><span class="surah-number">${icon('eye-slash')}</span><span class="surah-row-title"><strong>${esc(c.title)}</strong><small>Hidden · open to show it again</small></span></button>`).join('')}</div></details>`:''}
  <p class="muted">Built-in text from <a href="${azkar.source.url}" target="_blank" rel="noopener">${esc(azkar.source.name)}</a> and the Quran. Add your own in any collection.</p></section>`;
 }
 const full=collection(azkarSet);
 if(!full){azkarSet=null;return azkarPage();}
 const s=shown(full),c=counts[s.id]||{},builtIn=azkar.collections.some(x=>x.id===full.id);
 const head=`<button class="text-link back" data-azkar-list>${icon('arrow-left')}${full.group==='dua'?'Duas':'Dhikr'}</button><div class="section-heading"><h1>${esc(full.title)}</h1><button class="secondary choose" id="edit-collection">${editing?`${icon('check')}Done`:`${icon('pencil-simple')}Edit`}</button></div>`;
 if(editing)return `<section class="page-wrap azkar">${head}<p class="muted">Add your own, edit the text or count, hide what you don’t read, or delete. Changes save straight away${syncKey()?' and sync to your linked devices':''}.</p>
 <div class="edit-bar"><button class="primary" data-edit-item="">${icon('plus')}Add dhikr</button><button class="secondary" id="rename-collection">${icon('textbox')}Rename</button><button class="secondary" id="hide-collection">${icon(full.hidden?'eye':'eye-slash')}${full.hidden?'Show section':'Hide section'}</button>${builtIn?`<button class="secondary" id="restore-collection">${icon('arrow-counter-clockwise')}Restore original</button>`:''}<button class="secondary danger" id="delete-collection">${icon('trash')}Delete</button></div>
 <ol class="dhikr-list">${full.items.map(i=>`<li class="dhikr choosing ${i.hidden?'off':''}">${dhikrText(i,false)}<p class="muted">${i.repeat}× ${i.source?'· '+esc(i.source):''}${i.custom?' · yours':''}</p><div class="item-actions"><button class="secondary" data-edit-item="${esc(i.id)}">${icon('pencil-simple')}Edit</button><button class="secondary" data-hide-item="${esc(i.id)}">${icon(i.hidden?'eye':'eye-slash')}${i.hidden?'Show':'Hide'}</button><button class="secondary danger" data-delete-item="${esc(i.id)}" aria-label="Delete">${icon('trash')}</button></div></li>`).join('')}</ol></section>`;
 const total=s.items.length,done=doneCount(counts,s),focused=duaIndex!==null;
 const index=Math.min(duaIndex??0,Math.max(0,total-1));
 const visible=focused?s.items.slice(index,index+1):s.items;
 return `<section class="page-wrap azkar ${focused?'dua-focus':''}">${head}
 <div class="dua-session"><div><p><strong id="azkar-done">${done}</strong> of ${total} done today</p><progress id="dua-progress" max="${total||1}" value="${done}" aria-label="Collection progress"></progress></div>
 ${total?`<button class="secondary" id="dua-layout">${focused?'Show list':'Read one at a time'}</button>`:''}</div>
 ${s.note?`<p class="muted">${esc(s.note)}</p>`:''}
 ${total?`<ol class="dhikr-list" start="${index+1}">${visible.map((i,offset)=>{
  const n=Math.min(Number(c[i.id])||0,i.repeat);
  return `<li class="dhikr ${n>=i.repeat?'done':''}" data-dhikr="${esc(i.id)}">${dhikrText(i)}<div class="dua-count-row"><button class="counter" aria-label="${contextFor(i)?.type?'Mark entry read':'Count recitation'} ${index+offset+1} of ${total}">${icon('check')}<span>${n} / ${i.repeat}</span></button></div></li>`;
 }).join('')}</ol>
 ${focused?`<nav class="dua-reader-controls" aria-label="Collection navigation"><button class="secondary" data-dua-step="-1" ${index===0?'disabled':''}>${icon('arrow-left')} Previous</button><span>${index+1} / ${total}</span><button class="primary" data-dua-step="1" ${index===total-1?'disabled':''}>Next ${icon('arrow-right')}</button></nav>`:''}
 <button class="secondary" id="azkar-reset">${icon('arrow-counter-clockwise')}Start again</button>`:`<div class="empty-state">${icon(setIcons[s.id]||'list-heart')}<h2>Nothing here yet.</h2><p>Tap Edit to add your own dhikr or dua.</p></div>`}</section>`;
}

function openAzkar(id){retryWordRoman();clearUnavailableChapters();if(view==='read')endSession();loadScripts('azkar');if(id&&!collection(id))id=null;azkarSet=id;editing=false;view='azkar';
 const selected=id&&collection(id);
 if(selected)dhikrGroup=selected.group;
 const pending=selected?shown(selected).items.findIndex(i=>(azkarCounts()[id]?.[i.id]||0)<i.repeat):-1;
 duaIndex=selected?.group==='dua'?Math.max(0,pending):null;
 render();$('#main').focus({preventScroll:true});window.scrollTo(0,0);}
function tapDhikr(li){
 if(getSelection().toString())return;
 const s=shown(collection(azkarSet)),item=s.items.find(i=>i.id===li.dataset.dhikr),was=li.classList.contains('done');
 const previous=Number(azkarCounts()[s.id]?.[item.id])||0;
 const n=countDhikr(azkarCounts(),s.id,item);
 li.querySelector('.counter span').textContent=`${n} / ${item.repeat}`;
 if(n>=item.repeat&&!was){li.classList.add('done');const done=doneCount(azkarCounts(),s);$('#azkar-done').textContent=done;$('#dua-progress').value=done;li.nextElementSibling?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});}
 if(n!==previous)void saveDhikrAction(s.id,item.id);
}
// One dialog for adding or editing a dhikr; Arabic can be pasted as-is.
function editItem(itemId){
 const item=itemId?collection(azkarSet).items.find(i=>i.id===itemId):{repeat:1},d=$('#move-dialog');
 d.innerHTML=`<h2 id="move-heading">${itemId?'Edit dhikr':'Add dhikr'}</h2><form id="item-form" class="item-form"><label>Arabic<textarea name="arabic" dir="rtl" lang="ar" rows="4" placeholder="Paste or type the Arabic">${esc(item.arabic||'')}</textarea></label><label>Roman spelling (optional)<textarea name="roman" maxlength="5000" rows="2">${esc(item.roman||'')}</textarea></label><label>Translation or note<textarea name="english" rows="3">${esc(item.english||'')}</textarea></label><div class="range"><label>Times to say<input name="repeat" type="number" min="1" max="1000" inputmode="numeric" value="${item.repeat}"/></label><label>Source (optional)<input name="source" value="${esc(item.source||'')}" placeholder="e.g. Bukhari 6306"/></label></div><div class="dialog-actions"><button type="button" class="secondary" id="item-cancel">Cancel</button><button class="primary">Save</button></div></form>`;
 $('#item-cancel').onclick=()=>d.close();
 $('#item-form').onsubmit=async e=>{e.preventDefault();const lib=libraryData();try{upsertItem(lib,azkarSet,Object.fromEntries(new FormData(e.target)),itemId||undefined);}catch(err){toast(err.message);return;}d.close();if(await saveLibrary(lib))render();};
 d.showModal();
}
function editCollection(id){
 const c=id?collection(id):null,d=$('#move-dialog');
 d.innerHTML=`<h2 id="move-heading">${c?'Rename collection':'New collection'}</h2><form id="col-form" class="item-form"><label>Name<input name="title" maxlength="80" required value="${esc(c?.title||'')}" placeholder="e.g. Jumu‘ah duas"/></label>${c?'':`<label>Section<select name="group"><option value="dhikr" ${dhikrGroup==='dhikr'?'selected':''}>Dhikr</option><option value="dua" ${dhikrGroup==='dua'?'selected':''}>Duas</option></select></label>`}<div class="dialog-actions"><button type="button" class="secondary" id="col-cancel">Cancel</button><button class="primary">Save</button></div></form>`;
 $('#col-cancel').onclick=()=>d.close();
 $('#col-form').onsubmit=async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.target)),lib=libraryData();let target=id;
  if(id)lib.collections.find(x=>x.id===id).title=f.title.trim().slice(0,80)||c.title;else target=addCollection(lib,f.title,f.group);
  d.close();if(await saveLibrary(lib)){if(!id){azkarSet=target;editing=true;}render();}};
 d.showModal();
}
async function changeLibrary(fn){const lib=libraryData();fn(lib);if(await saveLibrary(lib))render();}
// Sunnah readings shown on Today at their time. Sources are the strongest commonly cited; weak-hadith readings are left out.
const SUNNAH=[
 {id:'kahf',when:'friday',title:'Surah Al-Kahf',from:[18,1],to:[18,110],why:'“Whoever reads Surah Al-Kahf on Friday, light will shine for him between the two Fridays.” Al-Hakim and al-Bayhaqi; graded sahih by al-Albani. Its first ten ayahs protect from the Dajjal (Muslim 809).'},
 {id:'baqarah',when:'night',title:'Last two ayahs of Al-Baqarah',from:[2,285],to:[2,286],why:'“Whoever recites the last two ayahs of Surah Al-Baqarah at night, they will suffice him.” Bukhari 5009; also in Sahih Muslim.'},
 {id:'kursi',when:'night',title:'Ayat al-Kursi',from:[2,255],to:[2,255],why:'Whoever recites it when going to bed has a guardian from Allah, and no devil comes near him until morning. Bukhari 2311.'},
 {id:'mulk',when:'night',title:'Surah Al-Mulk',from:[67,1],to:[67,30],why:'“A surah of thirty ayahs interceded for a man until he was forgiven.” Tirmidhi 2891 (hasan). The Prophet ﷺ would not sleep until he had recited As-Sajdah and Al-Mulk (Tirmidhi 2892).'},
 {id:'sajdah',when:'night',title:'Surah As-Sajdah',from:[32,1],to:[32,30],why:'The Prophet ﷺ would not sleep until he had recited Alif-Lam-Mim Tanzil (As-Sajdah) and Al-Mulk. Tirmidhi 2892.'},
 {id:'quls',when:'night',title:'Al-Ikhlas, Al-Falaq, An-Nas',from:[112,1],to:[114,6],why:'Each night the Prophet ﷺ joined his palms, blew into them, recited these three surahs and wiped over his body, three times. Bukhari 5017.'},
 {id:'imran',when:'tahajjud',title:'Last ten ayahs of Aal-i-Imran',from:[3,191],to:[3,200],why:'The Prophet ﷺ woke in the night and recited the last ten ayahs of Aal-i-Imran before praying. Bukhari 4569–4572, Muslim 763.'},
];
const sunnahState=id=>record(`sunnah:${id}:${today()}`)?.data||{};
function sunnahDue(){
 const t=dayTimes(),now=Date.now(),friday=new Date(today()+'T12:00:00Z').getUTCDay()===5,evening=now>=t.maghrib,beforeFajr=now<t.fajr;
 return SUNNAH.filter(s=>s.when==='friday'?friday:s.when==='night'?evening||beforeFajr:beforeFajr);
}
// Only what is left to read is listed; finished readings collapse into a count.
function sunnahCards(){
 const due=sunnahDue();if(!due.length)return '';
 const title=due.every(s=>s.when==='friday')?'Jumu‘ah':due.some(s=>s.when==='tahajjud')?'Night & tahajjud':due.some(s=>s.when==='night')?'Night routine':'Sunnah';
 const left=due.filter(s=>!sunnahState(s.id).done),done=due.length-left.length;
 if(!left.length)return `<section class="panel sunnah"><div class="section-heading"><h2>${title}</h2><span class="muted">${icon('check-circle')} all ${due.length} read today</span></div></section>`;
 return `<section class="panel sunnah"><div class="section-heading"><h2>${title}</h2><span class="muted">${done?`${icon('check-circle')} ${done} read · `:''}${left.length} left</span></div>
 ${left.map(s=>{const st=sunnahState(s.id);return `<div class="sunnah-row"><button class="sunnah-start" data-sunnah="${s.id}">${icon('play-circle')}<span><strong>${esc(s.title)}</strong><small>${st.at?`Continue from ${st.at[0]}:${st.at[1]}`:`${s.from[0]}:${s.from[1]}${s.to[0]!==s.from[0]||s.to[1]!==s.from[1]?`–${s.to[0]!==s.from[0]?s.to[0]+':':''}${s.to[1]}`:''}`}</small></span></button><details><summary aria-label="Why read this">${icon('info')}</summary><p>${esc(s.why)}</p></details></div>`;}).join('')}</section>`;
}
// Real prayer times need a saved location; returns null without one.
function prayerTimesOn(date){
 const c=record('coords')?.data;if(!Number.isFinite(c?.lat))return null;
 const params=CalculationMethod.Karachi();params.madhab=Madhab.Hanafi;const p=new PrayerTimes(new Coordinates(c.lat,c.lng),date,params);
 return Object.fromEntries(['fajr','sunrise','dhuhr','asr','maghrib','isha'].map(k=>[k,p[k].getTime()]));
}
const timeOf=ms=>new Date(ms).toLocaleTimeString('en',{hour:'numeric',minute:'2-digit',timeZone:settings().timezone});
const until=ms=>{const m=Math.max(0,Math.round((ms-Date.now())/60000));return m<60?`in ${m} min`:`in ${Math.floor(m/60)} h ${m%60} min`;};
const hijriToday=()=>hijri(today(),settings().hijriOffset);
function prayerCard(){
 const t=prayerTimesOn(new Date());
 if(!t)return `<section class="panel prayer"><div class="section-heading"><h2>Prayer times</h2></div><p class="muted">Allow your location once to see today’s prayer times where you are.</p><button class="secondary" id="set-location">${icon('map-pin')}Use my location</button></section>`;
 const tomorrow=new Date();tomorrow.setDate(tomorrow.getDate()+1);
 const n=nextPrayer(Date.now(),t,prayerTimesOn(tomorrow).fajr);
 return `<details class="panel prayer"><summary>${icon('clock')}<span><strong>Next: ${n.name} ${timeOf(n.at)}</strong><small>${until(n.at)}</small></span>${icon('caret-down')}</summary><div class="prayer-row">${[['Fajr','fajr'],['Sunrise','sunrise'],['Dhuhr','dhuhr'],['Asr','asr'],['Maghrib','maghrib'],['Isha','isha']].map(([l,k])=>`<div class="${l===n.name&&n.at===t[k]?'next':''}"><span>${l}</span><strong>${timeOf(t[k])}</strong></div>`).join('')}</div><p class="muted">Karachi method, Hanafi Asr · from your saved location</p></details>`;
}
function specialCards(){
 const h=hijriToday(),tomorrow=specialDays(hijri(shiftDay(today(),1),settings().hijriOffset)).filter(s=>s.fast);
 const cards=[...specialDays(h).filter(s=>s.id!=='ramadan').map(s=>({...s,when:'Today'})),...tomorrow.map(s=>({...s,when:'Tomorrow'}))];
 return cards.map(s=>`<section class="panel special"><span class="eyebrow">${s.when.toUpperCase()}</span><h2>${esc(s.title)}</h2><p>${esc(s.text)}</p><p class="dhikr-source"><span>${esc(s.source)}</span></p></section>`).join('');
}
function ramadanCard(){
 const h=hijriToday();if(h.month!==9)return '';
 const t=prayerTimesOn(new Date()),khatm=Math.ceil(6236/30);
 return `<section class="panel ramadan"><div class="section-heading"><h2>Ramadan · day ${h.day}</h2>${icon('moon-stars')}</div>${t?`<div class="prayer-row two"><div class="${Date.now()<t.fajr?'next':''}"><span>Suhoor ends</span><strong>${timeOf(t.fajr)}</strong><small>${Date.now()<t.fajr?until(t.fajr):'done'}</small></div><div class="${Date.now()<t.maghrib&&Date.now()>=t.fajr?'next':''}"><span>Iftar</span><strong>${timeOf(t.maghrib)}</strong><small>${Date.now()<t.maghrib?until(t.maghrib):'done'}</small></div></div>`:'<p class="muted">Set your location for suhoor and iftar times.</p>'}
 <p class="muted">Finish the Quran this month: about ${khatm} ayahs a day.</p><div class="edit-bar">${settings().goal===khatm?`<span class="muted">${icon('check-circle')} Your goal is set to the Ramadan khatm.</span>`:`<button class="secondary" id="ramadan-goal">${icon('target')}Set ${khatm} a day as my goal</button>`}<button class="secondary" data-azkar="ramadan">${icon('hands-praying')}Ramadan duas</button></div></section>`;
}
// Tasbih: in-memory counts for today, saved to a local record on every tap.
const TASBIH=[{id:'subhan',ar:'سُبْحَانَ اللَّهِ',target:33,next:'hamd'},{id:'hamd',ar:'الْحَمْدُ لِلَّهِ',target:33,next:'akbar'},{id:'akbar',ar:'اللَّهُ أَكْبَرُ',target:34},{id:'istighfar',ar:'أَسْتَغْفِرُ اللَّهَ',target:100},{id:'tahlil',ar:'لَا إِلَهَ إِلَّا اللَّهُ',target:100},{id:'salawat',ar:'اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ',target:100},{id:'free',ar:'',target:0}];
let tasbihDay=null,tasbihPick='subhan',tasbihRound=null;
const tasbihCounts=()=>{
 const day=today();
 if(tasbihDay?.day!==day){
  const row=records.filter(r=>r.id.startsWith(`tasbih:${day}:${record('device')?.data?.id}:`)).sort((a,b)=>b.updatedAt-a.updatedAt)[0];
  tasbihRound=row?.id.split(':')[3]||crypto.randomUUID();
  tasbihDay={day,counts:structuredClone(row?.data||{})};
 }
 return tasbihDay.counts;
};
const tasbihRecord=()=>`tasbih:${tasbihDay.day}:${record('device').data.id}:${tasbihRound}`;
const tasbihTotal=()=>{
 const other=records.filter(r=>r.id.startsWith(`tasbih:${tasbihDay.day}`)&&r.id!==tasbihRecord());
 return [...other.map(r=>r.data),tasbihDay.counts].reduce((sum,counts)=>sum+Object.values(counts).reduce((n,value)=>n+Number(value),0),0);
};
function saveTasbih(){
 return store.putRecord(tasbihRecord(),'local',structuredClone(tasbihDay.counts))
  .then(()=>refresh(false)).then(queueSync,()=>toast('Could not save your Tasbih count.'));
}
function tasbihPage(){
 const counts=tasbihCounts(),p=TASBIH.find(x=>x.id===tasbihPick),n=counts[p.id]||0,total=tasbihTotal();
 return `<section class="page-wrap tasbih"><button class="text-link back" data-view="azkar">${icon('arrow-left')}Dhikr</button><h1>Tasbih</h1>
 <div class="chips">${TASBIH.map(x=>`<button class="chip ${x.id===tasbihPick?'on':''}" data-tasbih="${x.id}">${x.ar?transliterate(x.ar).replace(/^./,c=>c.toUpperCase()):'Free count'}${x.target?` · ${x.target}`:''}</button>`).join('')}</div>
 <button id="tasbih-tap" class="tasbih-tap ${p.target&&n>=p.target?'done':''}" aria-label="Count">${p.ar?`<span class="tasbih-ar" lang="ar" dir="rtl">${p.ar}</span>${settings().duaRoman!=='off'&&Object.hasOwn(duaRoman,p.ar)?`<span class="translit">${esc(duaRoman[p.ar])}</span>`:''}`:''}<strong id="tasbih-n">${n}</strong><small id="tasbih-of">${p.target?`of ${p.target}`:'tap anywhere here'}</small></button>
 <div class="edit-bar"><button class="secondary" id="tasbih-reset">${icon('arrow-counter-clockwise')}Reset</button><span class="muted">Today: <strong id="tasbih-total">${total}</strong> in all</span></div>
 <p class="muted">After each salah: SubhanAllah 33, Alhamdulillah 33, Allahu Akbar 34; it moves to the next one by itself (<a href="https://sunnah.com/muslim:596a">Muslim 596a</a>).</p></section>`;
}
function tapTasbih(){
 const counts=tasbihCounts(),p=TASBIH.find(x=>x.id===tasbihPick);
 if(p.target&&(counts[p.id]||0)>=p.target)return;
 const n=counts[p.id]=(counts[p.id]||0)+1;
 navigator.vibrate?.(p.target&&n===p.target?[40,60,40]:12);
 $('#tasbih-n').textContent=n;$('#tasbih-total').textContent=tasbihTotal();
 void saveTasbih();
 if(p.target&&n===p.target){$('#tasbih-tap').classList.add('done');if(p.next){toast(`${p.target} done. Next: ${transliterate(TASBIH.find(x=>x.id===p.next).ar)}.`);if(view==='tasbih'&&tasbihPick===p.id){tasbihPick=p.next;render();$('#tasbih-tap')?.focus();}}else toast('Complete. May Allah accept it.');}
}
function weekPanel(st){
 const secs={};
 for(const r of records.filter(r=>r.id.startsWith('time:'))){
  const day=r.id.split(':')[1];
  secs[day]=(secs[day]||0)+(Number(r.data.seconds)||0);
 }
 const {now,before}=weekSummary(st.days,secs,today()),change=before.hasanat?Math.round((now.hasanat-before.hasanat)/before.hasanat*100):null;
 const grace=st.graces.at(-1);
 return `<section class="panel"><div class="section-heading"><h2>This week</h2><span class="muted">${change===null?'':`${change>=0?'▲':'▼'} ${Math.abs(change)}% hasanat vs last week`}</span></div><div class="stat-grid"><div><strong>${now.met}<small> / 7</small></strong><span>Days goal met</span></div><div><strong>${now.hasanat.toLocaleString()}</strong><span>Estimated hasanat</span></div><div><strong>${duration(now.seconds)}</strong><span>Reading time</span></div></div><p class="muted">${now.ayahs} ayahs this week${before.ayahs?`, ${before.ayahs} the week before`:''}.${grace&&shiftDay(grace,7)>today()?` Grace day used on ${new Date(grace+'T12:00:00Z').toLocaleDateString('en',{weekday:'long',timeZone:'UTC'})}: one missed day a week does not break your streak.`:' One missed day a week will not break your streak.'}</p></section>`;
}
function weekStrip(st,days){
 return `<div class="calendar ${days===7?'week':''}">${Array.from({length:days},(_,i)=>shiftDay(today(),i-days+1)).map(d=>{const a=st.days[d],done=a&&a.count>=a.goal;return `<div class="calendar-day ${done?'complete':st.graces.includes(d)?'grace':a?'partial':''} ${d===today()?'today':''}" title="${d}: ${a?.count||0} ayahs${st.graces.includes(d)?' · grace day':''}"><span>${new Date(d+'T12:00:00Z').toLocaleDateString('en',{weekday:'short',timeZone:'UTC'}).slice(0,1)}</span><strong>${Number(d.slice(-2))}</strong><small>${done?'✓':a?.count||'·'}</small></div>`;}).join('')}</div>`;
}
function todayGoal(){
 const g=goal(),n=todayCount(),h=hasanatOn(records,today());
 return `<section class="daily-panel"><div class="daily-line"><h2>Daily goal</h2><strong>${n}<small> / ${g} ayahs</small></strong></div>
 <progress max="${g}" value="${Math.min(n,g)}" aria-label="Today’s ayahs"></progress>
 <p>${n>=g?'Goal complete. MashaAllah.':`${g-n} ${g-n===1?'ayah':'ayahs'} to go`}${h?` <span>${hasanatIcon()} ${h.toLocaleString()} estimated hasanat</span>`:''}</p></section>`;
}
function todayPage(){
 const date=new Date(today()+'T12:00:00Z').toLocaleDateString('en',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'});
 const p=position(),surah=quran.surahs[p.surah-1],fresh=!record('position')&&!records.some(r=>r.kind==='event');
 const routines=nowSets().map(full=>{
  const set=shown(full),done=doneCount(azkarCounts(),set);
  return `<button class="routine-row" data-azkar="${esc(set.id)}"><span class="routine-icon">${icon(setIcons[set.id]||'list-heart')}</span><span><strong>${esc(set.title)}</strong><small>${done===set.items.length?'Complete':`${done} of ${set.items.length} complete`}</small></span>${icon('arrow-right')}</button>`;
 }).join('');
 return `<section class="page-wrap today">
 <header class="today-heading today-date"><p>${esc(date)} <span>·</span> ${esc(hijriLabel(hijriToday()))}</p><h1>Assalamu alaikum.</h1></header>

 <div class="today-primary"><div class="reading-home"><div class="resume-place"><div><h2>${esc(surah.englishName)}</h2><p>Ayah ${p.ayah} · Para ${juzOf(p.surah,p.ayah)}</p></div><span class="resume-script" lang="ar" dir="rtl">${esc(surah.name)}</span></div>
 ${todayGoal()}
 <button class="resume-row" data-start-reading><strong>${fresh?'Start reading':'Continue reading'}</strong><span class="resume-arrow">${icon('arrow-right')}</span></button></div>
 <aside class="today-actions" aria-label="Prayer times">${prayerCard()}</aside></div>
 <section class="today-tools" aria-labelledby="today-tools-label"><h2 id="today-tools-label">Your worship</h2>
 <div class="today-dock">${[
  ['view','quran','book-open','Quran'],
  ['azkar','tahajjud','moon-stars','Night prayers'],
  ['azkar','sleep','bed','Bedtime dhikr'],
  ['view','azkar','hands-praying','Dhikr'],
  ['library','dua','book-open-text','Duas'],
  ['view','tasbih','hand-tap','Tasbih'],
 ].map(([action,id,glyph,label])=>`<button data-${action}="${id}"><span>${icon(glyph)}</span>${label}</button>`).join('')}</div></section>
 <div class="daily-layout"><section class="daily-routines" aria-labelledby="routines-heading"><div class="section-heading"><h2 id="routines-heading">Your routine</h2><button class="text-link" data-view="azkar">All dhikr ${icon('arrow-right')}</button></div>${routines||'<p class="muted">Open Dhikr to choose a collection.</p>'}</section>
 <section class="daily-week" aria-labelledby="week-heading"><div class="section-heading"><h2 id="week-heading">Last 7 days</h2><button class="text-link" data-view="profile">View profile ${icon('arrow-right')}</button></div>${weekStrip(stats(),7)}<p class="muted">A filled day means you reached your goal.</p></section></div>
 ${ramadanCard()}${specialCards()}${sunnahCards()}</section>`;
}
function quranPage(){
 const last=position(),lastSurah=quran.surahs[last.surah-1];
 const s=quran.surahs[pickSurah-1],tabs=[['surah','Surah'],['para','Para'],['ayah','Ayah']];
 return `<section class="page-wrap quran-library"><h1>Quran</h1>
 <button class="reading-journal" data-start-reading>
  <span class="journal-art" aria-hidden="true"><span></span><span></span><span></span></span>
  <span class="journal-copy"><span class="journal-label">${record('position')?'Last read':'Start reading'}</span>
  <strong>${esc(lastSurah.englishName)}</strong><small>Ayah ${last.ayah} · Para ${juzOf(last.surah,last.ayah)}</small></span>
  <span class="journal-arabic" lang="ar" dir="rtl">${esc(lastSurah.name)}</span><span class="journal-open">${icon('arrow-right')}</span>
 </button>
 <div class="quran-browser">
 <div class="quran-index"><header class="quran-index-head"><h2>Browse</h2><div class="tabs library-tabs" role="group" aria-label="Choose where to read">${tabs.map(([id,label])=>`<button type="button" aria-pressed="${pickTab===id}" data-pick="${id}" class="${pickTab===id?'active':''}">${label}</button>`).join('')}</div></header>
 <div class="quran-lookup"><form id="ayah-reference" class="search-field" novalidate><input name="reference" aria-label="Surah and ayah" placeholder="Go to ayah, e.g. 2:255" aria-describedby="ayah-error" required/><button class="primary">Go</button></form><p id="ayah-error" class="content-message field-error" role="status" hidden></p></div>
 ${pickTab==='surah'?`<label class="search-field">${icon('magnifying-glass')}<input id="surah-search" placeholder="Search surahs" aria-label="Search surahs"/></label><div class="surah-list">${quran.surahs.map(x=>`<button class="surah-row" data-place="${x.id}:1" data-find="${esc(`${x.id} ${x.englishName} ${x.meaning} ${x.name}`.toLowerCase())}"><span class="surah-number">${x.id}</span><span class="surah-row-title"><strong>${esc(x.englishName)}</strong><small>${esc(x.meaning||'')} · ${x.verses.length} ayahs</small></span><span class="surah-row-arabic" lang="ar" dir="rtl">${esc(x.name)}</span></button>`).join('')}</div>`
 :pickTab==='para'?`<div class="surah-list">${juzStarts.map(j=>`<button class="surah-row" data-place="${j.surah}:${j.ayah}"><span class="surah-number">${j.id}</span><span class="surah-row-title"><strong>Para ${j.id}</strong><small>Begins ${esc(quran.surahs[j.surah-1].englishName)} ${j.surah}:${j.ayah}</small></span></button>`).join('')}</div>`
 :`<label class="setting-row"><span>Surah</span><select id="ayah-surah">${quran.surahs.map(x=>`<option value="${x.id}" ${x.id===pickSurah?'selected':''}>${x.id}. ${esc(x.englishName)}</option>`).join('')}</select></label><div class="ayah-grid">${s.verses.map((_,i)=>`<button data-place="${s.id}:${i+1}" aria-label="Ayah ${i+1}">${i+1}</button>`).join('')}</div>`}
 </div><aside class="quran-shortcuts"><button class="secondary academy-entry" data-view="academy">${icon('book-open')}<span><strong>Colour Tajweed</strong><small>Her Quran Academy · 15-line Indo-Pak</small></span>${icon('arrow-right')}</button></aside></div></section>`;
}
const here=()=>session?.detour?{surah:session.detour.at[0],ayah:session.detour.at[1]}:position();
const pakistaniChapters = new Map();
function pakistaniChapter(surah) {
 if(pakistaniChapters.has(surah.id))return pakistaniChapters.get(surah.id);
 const state = {status:'loading'};
 pakistaniChapters.set(surah.id,state);
 Promise.all([loadPakistaniChapter(surah.id,surah.verses.length),loadPakistaniFont()])
  .then(([chapter]) => Object.assign(state,{status:'ready',chapter}))
  .catch(() => {state.status='unavailable';})
  .finally(() => {
   if(settings().script==='paktype'&&!$('dialog[open]')&&(view==='azkar'&&azkarSet||view==='read'&&here().surah===surah.id))render();
  });
 return state;
}
function clearUnavailableChapters(){
 for(const [id,state] of pakistaniChapters)if(state.status==='unavailable')pakistaniChapters.delete(id);
}
function readerPage(){
 const p=here(),dt=session?.detour,s=quran.surahs[p.surah-1],v=s.verses[p.ayah-1],key=`${p.surah}:${p.ayah}`,set=settings(),g=goal(),n=todayCount(),t=elapsed();
 const indo=set.script==='indopak'&&indopakText?.get(key);
 const pak=set.script==='paktype'?pakistaniChapter(s):null;
 const pakText=pak?.chapter?.ayahs[p.ayah-1];
 const scriptClass=pakText?'paktype':indo?'indopak':'';
 const loading=pak?.status==='loading'||(set.script==='indopak'&&indopakStatus==='loading');
 const bismillah=pakText?pak.chapter.bismillah:s.bismillah;
 const counted=records.some(r=>r.id===`event:${today()}:${key}`),now=Date.now(),b=session?.banner?.until>now&&session.banner,feedback=session?.feedback;
 return `<div class="reader-toolbar"><div class="read-top"><button id="read-done" class="done-button">${icon('x')}<span>Done</span></button><div class="timer" role="timer" aria-label="Reading time"><strong id="timer">${clock(t)}</strong><small id="next-milestone">Next: ${Math.round(nextMilestone(t)/60)} min</small></div><div class="goal-chip"><small>Daily goal</small><strong>${n} / ${g}</strong></div></div>
 <progress class="reader-progress" max="${g}" value="${Math.min(n,g)}" aria-label="Daily ayah goal"></progress>
 <p class="reader-feedback ${feedback?.error?'field-error':feedback?.goal?'goal-reached':''}">${feedback?.credited?hasanatIcon():icon(feedback&&!feedback.error?'check-circle':'book-open')}<span>${feedback?esc(feedback.text):n>=g?'Daily goal reached':`${g-n} ${g-n===1?'ayah':'ayahs'} to your goal`}</span></p></div>
 <div id="milestone" class="milestone" role="status" aria-live="polite" ${b?'':'hidden'}>${b?`${icon(b.icon)}<span><strong>${esc(b.text)}</strong><small>${esc(b.sub)}</small></span>`:''}</div>
 <article class="ayah-view"><header class="ayah-heading"><p class="ayah-reference">${dt?`${esc(dt.title)} · `:''}${esc(s.englishName)} · ${key} · Para ${juzOf(p.surah,p.ayah)}</p><button id="reader-translation" class="text-link" type="button" aria-pressed="${session?.showTranslation!==false}" aria-controls="reader-translation-text">Translation</button></header>${!loading&&p.ayah===1&&bismillah?`<p class="bismillah ${pakText?'paktype':''}" lang="ar" dir="rtl">${esc(bismillah)}</p>`:''}
 ${set.script==='indopak'&&!indo?`<p class="muted" role="status">${indopakStatus==='loading'?'Loading Pakistani Nastaleeq…':'Showing Uthmani. Reopen the reader online to load the Pakistani script.'}</p>`:''}
 ${pak&&!pakText?`<p class="muted" role="status">${pak.status==='loading'?'Loading PakType…':'Showing Uthmani. Download PakType in Settings to read it offline.'}</p>`:''}
 ${loading?'':`<div class="verse-paper"><p class="arabic ${scriptClass}" lang="ar" dir="rtl">${esc(pakText||indo||v.arabic)}</p></div>`}${quranRoman([key],set.quranRoman)}<p id="reader-translation-text" class="translation" ${session?.showTranslation===false?'hidden':''}>${esc(v.english)}</p>
 <p class="ayah-worth">${counted?`${icon('check-circle')}Counted today`:`${hasanatIcon()}About ${hasanatOf(v).toLocaleString()} hasanat`}</p></article>
 <div class="read-actions"><button id="read-prev" class="secondary" aria-label="Previous ayah">${icon('arrow-left')} Previous</button><button id="read-next" class="primary" ${loading?'disabled':''}>Next ayah ${icon('arrow-right')}</button></div>`;
}
function profilePage(){
 const st=stats(),p=position(),pct=Math.round(quranProgress(quran,p)*1000)/10;
 return `<section class="page-wrap profile"><h1>Profile</h1>
 <div class="journey-hero"><div><h2>Estimated hasanat</h2><strong>${st.hasanat.toLocaleString()}</strong><p>+${hasanatOn(records,today()).toLocaleString()} today · estimate, see below</p></div>${hasanatIcon()}</div>
 <div class="stat-rows"><div>${icon('flame')}<span>Streak</span><strong>${st.streak} ${st.streak===1?'day':'days'}</strong><small>best ${st.best}</small></div><div>${icon('book-open')}<span>Ayahs</span><strong>${todayCount()} / ${goal()} today</strong><small>${st.total.toLocaleString()} in total</small></div><div>${icon('timer')}<span>Reading time</span><strong>${duration(seconds(today()))} today</strong><small>${duration(allSeconds())} in total</small></div></div>
 ${backupAge()===null||backupAge()>=14?`<button class="panel azkar-card" data-view="settings"><span class="surah-number">${icon('cloud-arrow-up')}</span><span class="surah-row-title"><strong>Back up your progress</strong><small>${backupAge()===null?'No backup yet':`Last backup ${backupAge()} days ago`} · keeps everything safe if the app is deleted</small></span>${icon('arrow-right')}</button>`:''}
 ${weekPanel(st)}
 <section class="panel"><div class="section-heading"><h2>Quran position</h2><span class="muted">${pct}%</span></div><div class="goal-bar"><span style="width:${pct}%"></span></div><p class="muted">Your place: ${esc(place(p))} · Para ${juzOf(p.surah,p.ayah)}</p></section>
 <section class="panel"><div class="section-heading"><h2>Last 28 days</h2><span class="muted">${esc(settings().timezone)}</span></div>${weekStrip(st,28)}<p class="muted">A filled day means you reached that day’s goal.</p></section>
 <details class="panel"><summary>How hasanat are counted</summary><p>The Prophet ﷺ said: “Whoever recites a letter from the Book of Allah will have a good deed for it, and a good deed is multiplied by ten. I do not say Alif-Lam-Mim is a letter; rather Alif is a letter, Lam is a letter and Mim is a letter.” (<a href="https://sunnah.com/tirmidhi:2910" target="_blank" rel="noopener">Jami‘ at-Tirmidhi 2910</a>, graded hasan sahih by at-Tirmidhi.)</p><p>Like Quranly and similar apps, Tilawah counts ten for each Arabic letter of every ayah you finish with <strong>Next ayah</strong>, the way الٓمٓ counts as three. Letters are counted on the standard Uthmani text whichever script you read in. Vowel marks, small signs and ayah numbers are not letters. An ayah counts once per day, and the ayah on screen when you tap Done is not counted. Dhikr is not added.</p><p>Ten is the minimum promised; Allah multiplies for whom He wills. This is an encouragement, not a measure of your reward, which only Allah knows.</p><p>Your streak continues each day you reach your goal, until midnight in your timezone.</p></details></section>`;
}
function romanSetting(id,label,mode){
 return `<label class="setting-row"><span>${label}</span><select id="${id}"><option value="plain" ${mode==='plain'?'selected':''}>Plain Roman</option><option value="words" ${mode==='words'?'selected':''}>Word by word</option><option value="simple" ${mode==='simple'?'selected':''}>Simple Roman (offline pack)</option><option value="off" ${mode==='off'?'selected':''}>Off</option></select></label>`;
}
function preferences(){
 const set=settings(),ready=!!config.firebase?.apiKey;
 return `<section class="page-wrap settings"><button class="text-link back" data-view="profile">${icon('arrow-left')}Profile</button><h1>Settings</h1><section class="panel"><h2>Your reading</h2><div class="setting-row goal-row"><span>Daily goal<small>Ayahs to read each day.</small></span><div class="chips">${[3,5,10,15,20].map(n=>`<button class="chip ${set.goal===n?'on':''}" data-goal="${n}" aria-pressed="${set.goal===n}">${n}</button>`).join('')}<input id="daily-goal" type="number" min="1" max="500" value="${set.goal}" aria-label="Custom daily goal"/></div></div><label class="setting-row"><span>Arabic script</span><select id="script"><option value="indopak" ${set.script==='indopak'?'selected':''}>Pakistani Nastaleeq</option><option value="paktype" ${set.script==='paktype'?'selected':''}>Pakistani Mushaf (PakType)</option><option value="uthmani" ${set.script==='uthmani'?'selected':''}>Uthmani</option></select></label><div class="setting-row"><span>Pakistani script offline<small>Save all 114 surahs, the matching font and Simple Roman for Quran and Quranic duas.</small></span><button class="secondary" id="download-indopak" aria-label="Download Pakistani Nastaleeq">${icon('download-simple')}Download</button></div>${packProgress('indopak')}<div class="setting-row"><span>PakType Mushaf offline<small>Save all 114 surahs, the PakType font, and Simple Roman for Quran and Quranic duas. <a href="https://github.com/lateef-shaikh/pakistani-mushaf" target="_blank" rel="noopener">Source</a></small></span><button class="secondary" id="download-paktype" aria-label="Download PakType Mushaf">${icon('download-simple')}Download</button></div>${packProgress('paktype')}${romanSetting('quran-roman','Quran transliteration',set.quranRoman)}${romanSetting('dua-roman','Dua and dhikr transliteration',set.duaRoman)}<p class="muted">Plain Roman and Word by word share Quran Foundation word data. Word by word keeps the source marks. Plain Roman simplifies the spelling. If word data cannot load, the downloaded Simple Roman is shown. Use the Arabic and <a href="https://quran.com/1" target="_blank" rel="noopener">recitation</a> for pronunciation. Quran readings use <a href="https://api-docs.quran.com/docs/content_apis_versioned/4.0.0/verses-by-page-number/" target="_blank" rel="noopener">Quran Foundation</a>. Dua Roman text and context are bundled for offline use. Sources include <a href="https://opendua.org" target="_blank" rel="noopener">OpenDua</a> and <a href="https://github.com/fitrahive/dua-dhikr" target="_blank" rel="noopener">Fitrahive</a>.</p><label class="setting-row"><span>Arabic text size</span><select id="font-size"><option value="30" ${set.fontSize===30?'selected':''}>Comfortable</option><option value="36" ${set.fontSize===36?'selected':''}>Large</option><option value="44" ${set.fontSize===44?'selected':''}>Extra large</option></select></label><label class="setting-row"><span>Appearance</span><select id="theme"><option value="light" ${set.theme==='light'?'selected':''}>Paper</option><option value="dark" ${set.theme==='dark'?'selected':''}>Night</option><option value="auto" ${set.theme==='auto'?'selected':''}>Auto: Night after Maghrib</option></select></label><label class="setting-row"><span>Hijri date adjustment<small>Today: ${esc(hijriLabel(hijriToday()))}. Pakistan is often one day behind Saudi Arabia.</small></span><select id="hijri-offset">${[-2,-1,0,1,2].map(n=>`<option value="${n}" ${set.hijriOffset===n?'selected':''}>${n>0?'+':''}${n} day${Math.abs(n)===1?'':'s'}</option>`).join('')}</select></label><label class="setting-row"><span>Reading timezone<small>Used for streaks and reminders.</small></span><select id="timezone">${[...new Set([set.timezone,Intl.DateTimeFormat().resolvedOptions().timeZone,...Intl.supportedValuesOf('timeZone')])].map(z=>`<option ${z===set.timezone?'selected':''}>${esc(z)}</option>`).join('')}</select></label></section>
 ${ready?`<section class="panel"><h2>Safe with you.</h2><p id="account-status">${esc(status.message)}</p><p class="muted">Your reading saves automatically on this device. Sign in once to keep a private cloud copy.</p>${status.user?'<button id="sign-out" class="secondary">Sign out</button>':`<button id="sign-in" class="primary">${icon('cloud')}Sign in with Google</button>`}${!ready?'<p class="setup-note">Cloud sync is not configured on this installation yet. Reading and local saving work now. The repository’s setup guide connects your own free Firebase project.</p>':''}${status.uid?`<p class="setup-note">Account UID for owner setup: <code>${esc(status.uid)}</code>. No data has been shared with this account.</p>`:''}<p id="offline-status" class="muted"></p></section>`:`<section class="panel"><h2>Your progress</h2><p>Saved automatically on this phone. No account or sign-in is needed.</p><p class="muted">It stays through closing the app, locking and restarting your phone. It is lost only if you delete Tilawah from your Home Screen or clear Safari’s website data.</p><p id="offline-status" class="muted"></p></section>`}
 <section class="panel"><h2>Backup to a file</h2><p class="muted">Save everything (your place, hasanat, streaks, reading time, dhikr counts and your own duas) to one file. Keep it in iCloud Drive or Files. If Tilawah is ever deleted, restore it here and nothing is lost.</p><p class="muted">${backupAge()===null?'No backup saved yet.':`Last backup: ${backupAge()===0?'today':backupAge()===1?'yesterday':backupAge()+' days ago'}.`}</p><div class="edit-bar"><button id="backup-save" class="primary">${icon('download-simple')}Save a backup</button><label class="secondary file-button">${icon('upload-simple')}Restore a backup<input id="backup-restore" type="file" accept="application/json,.json" class="sr-only"></label></div><p class="muted">Restoring adds what is missing; anything newer on this device is kept.</p></section>
 <section class="panel"><h2>Reminders</h2><p class="muted">A notification 20 minutes after each adhan for your after-salah dhikr, and one at bedtime for the before-sleep dhikr. Prayer times come from your location (Karachi method, Hanafi Asr).</p><label class="setting-row"><span>Bedtime</span><input id="bedtime" type="time" value="${esc(reminders()?.bedtime||'22:30')}"/></label><button id="enable-reminders" class="primary">${icon('bell')}${reminders()?'Update location & bedtime':'Turn on reminders'}</button>${reminders()?`<p><button id="test-reminder" class="secondary">${icon('paper-plane-tilt')}Send a test</button> <button id="disable-reminders" class="text-button">Turn off</button></p>`:''}<p id="reminder-status" class="muted"></p>${!REMINDER_URL?'<p class="setup-note">The free reminder service is not connected to this installation yet.</p>':''}</section>
 <section class="panel"><h2>Online sync & backup</h2>${syncKey()?`<p id="sync-line" class="muted">${icon('cloud-check')} ${esc(syncLine())}</p><p class="muted">Progress, preferences and routines save on this device first and sync to the cloud when online. Recover the last synced changes with your recovery code.</p><details><summary>Show recovery code</summary><p><code class="sync-code">${esc(syncKey().match(/.{4}/g).join('-'))}</code></p></details><p class="muted">Save this code in Notes or your password manager. On your Mac or a new phone, open ${esc(location.origin+base)} → Settings → enter it below. Keep it private: anyone with it can see and change your data.</p><div class="edit-bar"><button id="sync-copy" class="secondary">${icon('copy')}Copy code</button><button id="sync-now" class="secondary">${icon('arrows-clockwise')}Sync now</button></div>`:`<p class="muted">Online sync is off on this device. Your data is saved only on this phone.</p><button id="sync-create" class="primary">${icon('cloud-check')}Turn on online sync</button>`}
 <form id="sync-link" class="search-field" onsubmit="event.preventDefault()"><input name="code" placeholder="Use a code from another device" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Recovery code"/><button class="secondary">Link</button></form><p class="muted">Use an existing recovery code to combine local progress with a verified cloud backup.</p>${syncKey()?'<button id="sync-unlink" class="text-button">Turn off online sync on this device</button> <button id="sync-rotate" class="text-button">Rotate recovery code</button> <button id="sync-delete" class="text-button danger">Delete cloud copy</button>':''}</section>
 <section class="panel"><h2>Keep Tilawah close.</h2><h3>Install on iPhone</h3><p>Open this address in Safari. Tap <strong>Share → Add to Home Screen → Add</strong>, then open the Tilawah icon. Let the first download finish before going offline.</p>${config.edition==='private'?'':'<h3>Install on Android</h3><p>Open in Chrome. Tap the browser menu → <strong>Add to Home screen</strong> or <strong>Install app</strong>, then confirm.</p>'}<button id="persist" class="secondary">${icon('device-mobile')}Protect offline storage</button><p class="muted">Normal locking, closing and restarting preserve saved data. Clearing website data removes the phone copy; signed-in users can restore synced progress.</p></section><details class="panel"><summary>About Tilawah & content credits</summary><p>Tilawah · تلاوة — Your daily connection with the Quran.</p><p>Free and open source, shared in the spirit of sadaqah jariyah. No ads, tracking, subscriptions or social feeds. Your notes remain private to your configured account.</p><p>Arabic text from <a href="https://tanzil.net">Tanzil</a>, unchanged. Translation by <a href="https://www.clearquran.com">Talal Itani, ClearQuran.com</a>, unchanged. Dataset compiled by <a href="https://github.com/risan/quran-json">Risan Bagja</a>. Amiri Quran font by Khaled Hosny.</p><p><a href="${base}data/LICENSE.txt">Full content licences</a>. App code: MIT. No affiliation with Quranly.</p></details></section>`;
}
let closeAcademyReader;
function academyPage(){
 return `<section class="page-wrap academy" id="academy-reader">
  <button class="text-link back" data-view="quran">${icon('arrow-left')}Quran</button>
  <h1>Colour Tajweed</h1><p class="muted">Her Quran Academy · 15-line Indo-Pak</p>
  <div class="edit-bar"><label>Para <select id="academy-para">${juzStarts.map(j=>`<option value="${j.id}">${j.id}</option>`).join('')}</select></label>
  <button class="secondary" id="academy-save">${icon('download-simple')}Download all 30</button></div>
  <div class="pack-progress"><progress id="academy-meter" max="30" value="0" aria-label="Colour Tajweed Paras saved"></progress><p id="academy-progress" role="status"></p></div>
  <div class="edit-bar"><button class="secondary" id="academy-prev" disabled>Previous</button>
  <label>PDF page <input id="academy-page" type="number" min="1" value="1" disabled></label>
  <button class="secondary" id="academy-next" disabled>Next</button></div>
  <p class="muted" id="academy-status" role="status">Opening reader…</p><div id="academy-frame"></div>
 </section>`;
}
function go(next){
 if(view==='read'&&next!=='read')endSession();
 if(next==='azkar')loadScripts('azkar');
 if(next==='azkar'){azkarSet=null;editing=false;}
 view=next;render();$('#main')?.focus({preventScroll:true});window.scrollTo(0,0);
}
function bind(){
 $('#reader-translation')?.addEventListener('click',event=>{
  if(!session)return;
  session.showTranslation=session.showTranslation===false;
  event.currentTarget.setAttribute('aria-pressed',String(session.showTranslation));
  $('#reader-translation-text').hidden=!session.showTranslation;
 });
 closeAcademyReader?.();closeAcademyReader=null;
 const academy=$('#academy-reader');
 if(academy){
  let para=juzOf(position().surah,position().ayah);
  try{const last=JSON.parse(localStorage.getItem('tilawah-academy-place')||'null')?.para;if(Number.isInteger(last)&&last>=1&&last<=30)para=last;}catch{}
  import('./academy-reader.js').then(({mountAcademyReader})=>{
   if(academy.isConnected)closeAcademyReader=mountAcademyReader(academy,para);
  }).catch(()=>{if(academy.isConnected)$('#academy-status').textContent='Could not load the Colour Tajweed reader.';});
 }
 document.querySelectorAll('[data-view]').forEach(el=>el.onclick=()=>go(el.dataset.view));
 document.querySelectorAll('a[href="#today"]').forEach(el=>el.onclick=e=>{e.preventDefault();go('today');});
 document.querySelectorAll('[data-start-reading]').forEach(el=>el.onclick=()=>startSession(undefined,el.classList.contains('resume-row')?el.closest('.reading-home').getBoundingClientRect():null));
 document.querySelectorAll('[data-place]').forEach(el=>el.onclick=()=>choosePlace(...el.dataset.place.split(':').map(Number)));
 document.querySelectorAll('[data-pick]').forEach(el=>el.onclick=()=>{pickTab=el.dataset.pick;render();$('[data-pick].active')?.focus();});
 $('#ayah-reference input')?.addEventListener('input',e=>{e.target.removeAttribute('aria-invalid');$('#ayah-error').hidden=true;});
 document.querySelectorAll('[data-retry-roman]').forEach(el=>el.onclick=()=>{retryWordRoman();loadScripts(view);render();});
 $('#ayah-reference')?.addEventListener('submit',e=>{
  e.preventDefault();
  const match=String(new FormData(e.target).get('reference')).trim().match(/^(\d+)\s*:\s*(\d+)$/);
  const [surah,ayah]=match?match.slice(1).map(Number):[];
  if(!quran.surahs[surah-1]?.verses[ayah-1]){
   const input=e.target.elements.reference,error=$('#ayah-error');
   input.setAttribute('aria-invalid','true');
   error.hidden=false;error.textContent='Enter an existing ayah, such as 2:255.';
   input.focus();
   if(allowsMotion())e.target.animate([0,-5,5,-3,3,0].map(x=>({transform:`translateX(${x}px)`})),{duration:240});
   return;
  }
  choosePlace(surah,ayah);
 });
 $('#ayah-surah')?.addEventListener('change',e=>{pickSurah=Number(e.target.value);render();});
 $('#surah-search')?.addEventListener('input',e=>{const q=e.target.value.trim().toLowerCase();document.querySelectorAll('[data-find]').forEach(el=>el.hidden=!el.dataset.find.includes(q));});
 $('#read-next')?.addEventListener('click',nextAyah);
 $('#read-prev')?.addEventListener('click',async()=>{if(busy)return;const d=session?.detour,back=step(quran,here(),-1);if(d){if(back.surah*1000+back.ayah<d.from[0]*1000+d.from[1])return;d.at=[back.surah,back.ayah];await save(`sunnah:${d.id}:${today()}`,'local',{...sunnahState(d.id),at:d.at},false);render();window.scrollTo(0,0);return;}if(await save('position','position',back,false)){render();window.scrollTo(0,0);}});
 $('#read-done')?.addEventListener('click',()=>go('today'));
 // Swipe left for the next ayah, right for the previous; mostly-vertical drags are scrolling.
 const area=$('.ayah-view');if(area){let x0=0,y0=0;area.addEventListener('touchstart',e=>{x0=e.touches[0].clientX;y0=e.touches[0].clientY;},{passive:true});area.addEventListener('touchend',e=>{const dx=e.changedTouches[0].clientX-x0,dy=e.changedTouches[0].clientY-y0;if(Math.abs(dx)>60&&Math.abs(dy)<Math.abs(dx)*.6)(dx<0?$('#read-next'):$('#read-prev'))?.click();},{passive:true});}
 document.querySelectorAll('[data-azkar]').forEach(el=>el.onclick=()=>openAzkar(el.dataset.azkar));
 $('[data-azkar-list]')?.addEventListener('click',()=>openAzkar(null));
 document.querySelectorAll('[data-dhikr]').forEach(li=>li.onclick=e=>{if(!e.target.closest('details,a'))tapDhikr(li);});
 document.querySelectorAll('[data-library]').forEach(el=>el.onclick=()=>{dhikrGroup=el.dataset.library;collectionQuery='';openAzkar(null);});
 document.querySelectorAll('[data-group]').forEach(el=>el.onclick=()=>{dhikrGroup=el.dataset.group;collectionQuery='';render();$('[data-group].active')?.focus();});
 $('#collection-search')?.addEventListener('input',e=>{
  collectionQuery=e.target.value;
  const query=collectionQuery.toLowerCase().trim(),tiles=[...document.querySelectorAll('[data-collection-title]')];
  for(const tile of tiles)tile.hidden=!tile.dataset.collectionTitle.includes(query);
  $('#collection-empty').hidden=tiles.some(tile=>!tile.hidden);
 });
 $('#dua-layout')?.addEventListener('click',()=>{
  const c=shown(collection(azkarSet));
  duaIndex=duaIndex===null?Math.max(0,c.items.findIndex(i=>(azkarCounts()[c.id]?.[i.id]||0)<i.repeat)):null;
  render();$('#dua-layout')?.focus({preventScroll:true});
 });
 document.querySelectorAll('[data-dua-step]').forEach(el=>el.onclick=()=>{
  duaIndex+=Number(el.dataset.duaStep);render();$('#main')?.focus({preventScroll:true});window.scrollTo(0,0);
 });
 $('#new-collection')?.addEventListener('click',()=>editCollection(null));
 $('#edit-collection')?.addEventListener('click',()=>{editing=!editing;render();window.scrollTo(0,0);});
 $('#rename-collection')?.addEventListener('click',()=>editCollection(azkarSet));
 $('#restore-collection')?.addEventListener('click',()=>{if(confirm('Restore this collection to its original dhikr? Your additions and edits in it will be removed.'))void changeLibrary(lib=>restoreCollection(azkar,lib,azkarSet));});
 $('#hide-collection')?.addEventListener('click',()=>changeLibrary(lib=>{const c=lib.collections.find(x=>x.id===azkarSet);c.hidden=!c.hidden;}));
 $('#delete-collection')?.addEventListener('click',()=>{if(confirm('Delete this section and everything in it?'))void changeLibrary(lib=>{lib.collections=lib.collections.filter(c=>c.id!==azkarSet);if(azkar.collections.some(c=>c.id===azkarSet))lib.removed=[...(lib.removed||[]),azkarSet];azkarSet=null;editing=false;});});
 document.querySelectorAll('[data-edit-item]').forEach(el=>el.onclick=()=>editItem(el.dataset.editItem));
 document.querySelectorAll('[data-hide-item]').forEach(el=>el.onclick=()=>changeLibrary(lib=>{const i=lib.collections.find(c=>c.id===azkarSet).items.find(x=>x.id===el.dataset.hideItem);i.hidden=!i.hidden;}));
 document.querySelectorAll('[data-delete-item]').forEach(el=>el.onclick=()=>{if(confirm('Delete this dhikr from the collection?'))void changeLibrary(lib=>{const c=lib.collections.find(x=>x.id===azkarSet);c.items=c.items.filter(x=>x.id!==el.dataset.deleteItem);});});
 document.querySelectorAll('[data-sunnah]').forEach(el=>el.onclick=()=>startSession(SUNNAH.find(x=>x.id===el.dataset.sunnah)));
 $('#backup-save')?.addEventListener('click',saveBackup);
 for(const key of ['indopak','paktype']){
  $('#download-'+key)?.addEventListener('click',()=>void downloadPack(key));
  paintPack(key);
 }
 $('#set-location')?.addEventListener('click',()=>navigator.geolocation.getCurrentPosition(async p=>{if(await save('coords','local',{lat:Math.round(p.coords.latitude*100)/100,lng:Math.round(p.coords.longitude*100)/100},false))render();},e=>toast(e.code===1?'Location is off for Tilawah. Allow it in iPhone Settings → Privacy → Location Services.':'Could not get your location.'),{timeout:20000,maximumAge:86400000}));
 $('#ramadan-goal')?.addEventListener('click',()=>setGoal(Math.ceil(6236/30)));
 document.querySelectorAll('[data-tasbih]').forEach(el=>el.onclick=()=>{tasbihPick=el.dataset.tasbih;render();});
 $('#tasbih-tap')?.addEventListener('click',tapTasbih);
 $('#tasbih-reset')?.addEventListener('click',()=>{delete tasbihCounts()[tasbihPick];void saveTasbih();render();});
 $('#tasbih-round')?.addEventListener('click',async()=>{
  if(!confirm('Start a new salah round? Previous counts stay in today’s total.'))return;
  tasbihCounts();
  tasbihRound=crypto.randomUUID();
  tasbihDay.counts={};
  tasbihPick='subhan';
  await saveTasbih();render();$('#tasbih-tap')?.focus();
 });
 $('#backup-restore')?.addEventListener('change',e=>void restoreBackup(e.target.files[0]));
 $('#sync-create')?.addEventListener('click',createSyncCode);
 $('#sync-link')?.addEventListener('submit',e=>{e.preventDefault();void linkSyncCode(new FormData(e.target).get('code'));});
 $('#sync-now')?.addEventListener('click',()=>runSync(true));
 $('#sync-copy')?.addEventListener('click',()=>navigator.clipboard.writeText(syncKey().match(/.{4}/g).join('-')).then(()=>toast('Recovery code copied.'),()=>toast('Could not copy; select the code and copy it.')));
 $('#sync-rotate')?.addEventListener('click',()=>void changeCloudCopy('rotate'));
 $('#sync-delete')?.addEventListener('click',()=>void changeCloudCopy('delete'));
 $('#sync-unlink')?.addEventListener('click',async()=>{if(!syncing&&!record('sync')?.data?.pending&&confirm('Turn off online sync on this device? Your data stays on this phone, but it will no longer be backed up online.')&&await save('sync','local',{off:true}))render();});
 $('#azkar-reset')?.addEventListener('click',()=>{delete azkarCounts()[azkarSet];void saveDhikrAction(azkarSet);render();window.scrollTo(0,0);});
 document.querySelectorAll('[data-goal]').forEach(el=>el.onclick=()=>setGoal(Number(el.dataset.goal)));
 $('#daily-goal')?.addEventListener('change',e=>setGoal(Number(e.target.value)));
 for(const [id,key,parse] of [['theme','theme',String],['font-size','fontSize',Number],['script','script',String],['quran-roman','quranRoman',String],['dua-roman','duaRoman',String],['hijri-offset','hijriOffset',Number]])$('#'+id)?.addEventListener('change',e=>void save('settings','settings',{...settings(),[key]:parse(e.target.value)}));
 $('#timezone')?.addEventListener('change',async e=>{const timezone=e.target.value;try{const items=[{id:'settings',kind:'settings',data:{...settings(),timezone}}];if(record('reminder'))items.push({id:'reminder',kind:'reminder',data:{...record('reminder').data,timezone}});await store.putMany(items);await refresh();queueSync();}catch{toast('Could not save timezone. Please try again.');}});
 $('#sign-in')?.addEventListener('click',async()=>{try{await cloud.login();render();}catch(e){toast(e.code==='auth/popup-closed-by-user'?'Sign-in cancelled. Your reading is saved here.':e.message);}});
 $('#sign-out')?.addEventListener('click',async()=>{await cloud.logout();render();});
 $('#persist')?.addEventListener('click',async()=>{const granted=await navigator.storage?.persist?.();toast(granted?'Persistent storage enabled.':'Your browser manages storage automatically. Cloud sync remains your recovery copy.');});
 $('#enable-reminders')?.addEventListener('click',enableReminders);
 $('#test-reminder')?.addEventListener('click',()=>reminderCall('/test').then(()=>toast('Test sent. It should arrive in a few seconds.'),e=>toast('Test failed: '+e.message)));
 $('#disable-reminders')?.addEventListener('click',async()=>{try{await reminderCall('/unsubscribe');await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription().then(x=>x?.unsubscribe());await save('reminders','local',{off:true});toast('Reminders are off.');}catch(e){toast('Could not turn off reminders: '+e.message);}});
 if(view==='settings'){void offlineStatus();void reminderStatus();}
}
// A new goal applies today if nothing is read yet; otherwise from tomorrow, so today's progress keeps its target.
function setGoal(n){
 if(!Number.isInteger(n)||n<1||n>500){toast('Choose a daily goal from 1 to 500 ayahs.');render();return;}
 const started=todayCount()>0;
 void save('settings','settings',{...settings(),previousGoal:goal(),goal:n,goalEffective:started?shiftDay(today(),1):today()});
 toast(started?`New goal of ${n} ayahs starts tomorrow; today keeps ${goal()}.`:`Daily goal set to ${n} ayahs.`);
}
// Picking a different place asks first, because it moves where "Continue reading" resumes.
function choosePlace(surah,ayah){
 const p=position(),target={surah,ayah};
 if(p.surah===surah&&p.ayah===ayah){startSession();return;}
 const d=$('#move-dialog');
 d.innerHTML=`<h2 id="move-heading">Move your reading place?</h2><p>You are at <strong>${esc(place(p))}</strong>. Start from <strong>${esc(place(target))}</strong> instead?</p><p class="muted">Ayahs you already read stay counted. “Continue reading” will resume from the new place.</p><div class="dialog-actions"><button class="secondary" id="move-cancel">Keep my place</button><button class="primary" id="move-confirm">Move & read</button></div>`;
 $('#move-cancel').onclick=()=>d.close();
 $('#move-confirm').onclick=async()=>{d.close();if(await save('position','position',target,false))startSession();};
 d.showModal();
}
// A sunnah reading (e.g. Al-Kahf) runs as a detour: it counts like any reading but never moves your main place.
function startSession(sunnah,cover){
 retryWordRoman();
 clearUnavailableChapters();
 const st=sunnah?sunnahState(sunnah.id):{};
 session={id:crypto.randomUUID(),start:Date.now(),carried:0,saved:0,nextAt:60,detour:sunnah?{id:sunnah.id,title:sunnah.title,from:sunnah.from,to:sunnah.to,at:st.done||!st.at?sunnah.from:st.at}:null};
 clearInterval(ticker);ticker=setInterval(tick,1000);void keepAwake();
 loadScripts('read');
 go('read');
 if(cover&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
  const paper=$('.ayah-view'),rect=paper.getBoundingClientRect();
  paper.animate([
   {transform:`translate(${cover.left-rect.left}px,${Math.max(-100,cover.top-rect.top)}px) scale(${Math.min(1,cover.width/rect.width)},.98)`,opacity:.35},
   {transform:'none',opacity:1},
  ],{duration:230,easing:'ease-out'});
 }
}
const elapsed=()=>session?Math.floor((session.carried+(session.start?Date.now()-session.start:0))/1000):0;
function tick(){
 if(view!=='read'||!session?.start)return;
 const t=elapsed();
 if(t>=session.nextAt){const m=milestone(Math.round(session.nextAt/60));session.banner={icon:m.icon,text:m.text,sub:`Next goal: ${m.next} minutes`,until:Date.now()+6000};session.nextAt=nextMilestone(t);showBanner();}
 const el=$('#timer');if(el){el.textContent=clock(t);$('#next-milestone').textContent=`Next: ${Math.round(nextMilestone(t)/60)} min`;}
 if(session.banner&&session.banner.until<Date.now()&&!$('#milestone')?.hidden)$('#milestone').hidden=true;
}
function showBanner(){const b=session.banner,el=$('#milestone');if(!el)return;el.innerHTML=`${icon(b.icon)}<span><strong>${esc(b.text)}</strong><small>${esc(b.sub)}</small></span>`;el.hidden=false;}
// Reading time is added to today's total whenever the reader closes or the app goes to the background.
function pause(){if(!session?.start)return;session.carried+=Date.now()-session.start;session.start=null;saveTime();}
function saveTime(){
 const t=elapsed(),add=t-session.saved;
 if(add<=0)return;
 session.saved=t;
 void save(`time:${today()}:${session.id}:${t}`,'local',{seconds:add},false);
}
// The screen stays on while the reader is open (Screen Wake Lock); iOS 18.4+ supports it in Home Screen apps.
let wake=null;
async function keepAwake(){try{if(session&&document.visibilityState==='visible'&&!wake)wake=await navigator.wakeLock?.request('screen');wake?.addEventListener('release',()=>{wake=null;});}catch{}}
function endSession(){if(!session)return;pause();clearInterval(ticker);session=null;void wake?.release();wake=null;}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')void runSync();if(!session)return;if(document.visibilityState==='hidden')pause();else{session.start=Date.now();void keepAwake();}});
async function nextAyah(){
 const button=$('#read-next');
 if(busy||!session||!button||button.disabled)return;
 const active=session;
 busy=true;
 button.setAttribute('aria-disabled','true');
 button.innerHTML='<span class="busy-mark" aria-hidden="true"></span> Saving…';
 try{
  const g=goal(),before=todayCount(),p=here(),d=active.detour,{event,next}=readAyah(quran,p,today(),g,records);
  const finished=d&&p.surah===d.to[0]&&p.ayah===d.to[1];
  const at=d&&!finished?[next.surah,next.ayah]:d?.at;
  await store.putMany([...(event?[event]:[]),d?{id:`sunnah:${d.id}:${today()}`,kind:'local',data:{at,done:finished||sunnahState(d.id).done||false}}:{id:'position',kind:'position',data:next}]);await refresh(false);queueSync();
  if(session!==active)return;
  if(d)d.at=at;
  const after=todayCount(),now=Date.now();
  const reached=before<g&&after>=g;
  const credit=event?`+${(event.data.letters*10).toLocaleString()} estimated hasanat`:'Already counted today';
  session.feedback={credited:!!event,goal:reached,text:reached?`Daily goal reached · ${credit}`:credit};
  $('#reading-announcement').textContent=`Ayah ${p.surah}:${p.ayah}. ${session.feedback.text}. ${after} of ${g} ayahs today.`;
  if(finished)session.banner={icon:'check-circle',text:`You completed ${d.title}. MashaAllah!`,sub:'Tap Done to go back to Today.',until:now+9000};
  else if(!d&&next.surah===p.surah&&next.ayah===p.ayah)session.banner={icon:'flag-checkered',text:'You reached the end of the Quran.',sub:'May Allah accept it. Choose a place to begin again.',until:now+9000};
 }catch{
  if(session===active){
   session.feedback={error:true,text:'Could not save this ayah. Tap Next ayah to retry.'};
   $('#reading-announcement').textContent=session.feedback.text;
  }
 }
 finally{
  busy=false;
  if(view==='read'&&session===active){
   const focused=document.activeElement?.id==='read-next';
   render();
   if(focused)$('#read-next')?.focus({preventScroll:true});
   if(!session?.feedback?.error)window.scrollTo(0,0);
   if(session?.feedback?.error&&allowsMotion())$('#read-next')?.animate([0,-5,5,-3,3,0].map(x=>({transform:`translateX(${x}px)`})),{duration:240});
   if(session?.feedback?.goal&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
    $('.reader-feedback .hasanat-icon')?.animate([{transform:'scale(1)'},{transform:'scale(1.23)'},{transform:'scale(1)'}],{duration:300,easing:'ease-out'});
   }
  }
 }
}
async function reminderCall(path,body={}){
 const res=await fetch(REMINDER_URL+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,id:reminders()?.id})});
 const data=await res.json().catch(()=>({}));if(!res.ok)throw new Error(data.error||`service error ${res.status}`);return data;
}
async function enableReminders(){
 if(!REMINDER_URL||!VAPID_KEY){toast('The reminder service is not set up yet.');return;}
 if(!('serviceWorker'in navigator)||!('PushManager'in window)){toast('Add Tilawah to your Home Screen, then turn on reminders from there.');return;}
 const bedtime=$('#bedtime').value||'22:30';
 try{
  if(await Notification.requestPermission()!=='granted'){toast('Notifications are off. Allow them in iPhone Settings → Notifications → Tilawah.');return;}
  const pos=await new Promise((ok,fail)=>navigator.geolocation.getCurrentPosition(ok,fail,{maximumAge:86400000,timeout:20000}));
  await save('coords','local',{lat:Math.round(pos.coords.latitude*100)/100,lng:Math.round(pos.coords.longitude*100)/100},false);
  const registration=await navigator.serviceWorker.ready,key=Uint8Array.from(atob(VAPID_KEY.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
  const subscription=await registration.pushManager.getSubscription()||await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
  const {id}=await reminderCall('/subscribe',{subscription:subscription.toJSON(),lat:pos.coords.latitude,lng:pos.coords.longitude,timezone:settings().timezone,bedtime,hijriOffset:settings().hijriOffset});
  if(await save('reminders','local',{id,bedtime}))toast('Reminders are on. Tap “Send a test” to check.');
 }catch(e){toast(e.code===1?'Location is needed for prayer times. Allow it in iPhone Settings → Privacy → Location Services.':'Could not turn on reminders: '+e.message);}
}
// Asks the service whether this phone is the paired one, so the panel shows the real state.
async function reminderStatus(){
 const el=$('#reminder-status');if(!el||!REMINDER_URL)return;
 if(!reminders()){el.textContent='Reminders are off on this phone.';return;}
 try{const {paired}=await reminderCall('/status');el.textContent=paired?'✓ Paired. Reminders will arrive after each salah and at bedtime.':'⚠ Not paired with the reminder service. Tap “Update location & bedtime”.';}
 catch{el.textContent='Could not check reminders (offline?).';}
}
// Online sync: runs in the background after saves, on opening the app, and every couple of minutes; never blocks the UI.
let syncing=false,syncNote='';
function syncLine(){const at=record('sync-state')?.data?.at;return syncNote||(at?`On · last synced ${new Date(at).toLocaleString('en',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})}`:'On · first sync pending');}
function setSyncNote(text){syncNote=text;const el=$('#sync-line');if(el)el.lastChild.textContent=' '+syncLine();}
const newKey=()=>{const a='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';return [...crypto.getRandomValues(new Uint8Array(24))].map(x=>a[x&31]).join('');};
async function runSync(manual=false){
 const key=syncKey();if(!key||!REMINDER_URL||syncing||record('sync')?.data?.pending)return;
 if(!navigator.onLine){setSyncNote('Offline · saved on this phone, will sync when online');if(manual)toast('You are offline. Everything is saved here and will sync later.');return;}
 syncing=true;setSyncNote('Syncing…');
 try{
  const st=record('sync-state')?.data,cursor=st?.key===key?st.cursor:0;
  const {cursor:next,changed}=await syncOnce({store,cursor,isValid:r=>validRecord(r,quran),call:async body=>{const {status,data}=await syncCall('/records/sync',{key,...body});if(status!==200)throw Object.assign(new Error(data.error||`service error ${status}`),{status});return data;}});
  await store.putRecord('sync-state','local',{key,cursor:next,at:Date.now()});await refresh(false);
  if(changed.length){azkarDay=null;if(view!=='tasbih')tasbihDay=null;if(view!=='academy'&&view!=='read'&&!document.querySelector('dialog[open]'))render();}
  setSyncNote('');if(manual)toast(changed.length?`Synced: ${changed.length} updates from your other devices.`:'Synced. Everything is up to date.');
 }catch(e){setSyncNote(e.status===410?'Recovery code inactive · link a current code':'Sync paused · your data is safe on this phone');if(manual)toast('Could not sync: '+e.message);}
 finally{syncing=false;}
}
async function syncCall(path,body){const res=await fetch(REMINDER_URL+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return {status:res.status,data:await res.json().catch(()=>({}))};}
async function createSyncCode(){if(await save('sync','local',{key:newKey()},false)){render();void runSync(true);}}
async function changeCloudCopy(action){
 const key=syncKey(),saved=record('sync')?.data?.pending;
 if(!key||syncing||!navigator.onLine){toast('Wait for sync to finish and connect to the internet.');return;}
 if(saved&&saved.action!==action){toast('Retry the pending cloud change before starting another.');return;}
 const prompt=action==='rotate'
  ?'Replace the recovery code? Relink your other devices using the new code.'
  :'Permanently delete the cloud copy and revoke this code? Data already on your devices will stay there.';
 if(!saved&&!confirm(prompt))return;
 const pending=saved||{action,...(action==='rotate'?{next:newKey()}:{})};
 syncing=true;
 try{
  if(!saved&&!await save('sync','local',{key,pending},false))return;
  const {status,data}=await syncCall(`/records/${action}`,{key,next:pending.next});
  if(status!==200||data.ok!==true){
   if(status===409||status===410)await save('sync','local',{key},false);
   throw new Error(data.error||'The service could not confirm the change.');
  }
  if(!await save('sync','local',action==='rotate'?{key:pending.next}:{off:true},false))return;
  syncNote='';render();
  toast(action==='rotate'?'Recovery code changed. Copy the new code from Settings.':'Cloud copy deleted. This device keeps its local data.');
 }catch(error){toast(error.message+' Check the connection and retry the same action.');}
 finally{syncing=false;}
 if(action==='rotate')void runSync();
}
async function linkSyncCode(code){
 const key=String(code||'').toUpperCase().replace(/[^A-Z2-7]/g,'');
 if(key.length!==24){toast('A code has 24 letters and numbers.');return;}
 if(key===syncKey()){toast('This device already uses that code.');return;}
 if(syncing||record('sync')?.data?.pending){toast('Sync or a cloud change is in progress. Wait for it to finish before linking.');return;}
 syncing=true;
 try{
  const {status,data}=await syncCall('/records/sync',{key,since:0,push:[]});
  if(status!==200||!(data.cursor>0)){toast('No cloud backup found for that code. Sync the original device and check the code.');return;}
  if(!confirm('Link this device to the existing backup and combine saved progress?'))return;
  if(!await save('sync','local',{key},false))return;
 }catch{toast('Could not verify the code. Try again online.');return;}
 finally{syncing=false;}
 render();await runSync(true);
}
// On iPhone the share sheet offers "Save to Files"; elsewhere the file downloads.
async function saveBackup(){
 try{
  const name=`tilawah-backup-${today()}.json`,file=new File([makeBackup(await store.getAll())],name,{type:'application/json'});
  if(navigator.canShare?.({files:[file]})){try{await navigator.share({files:[file],title:'Tilawah backup'});}catch(e){if(e.name==='AbortError')return;throw e;}}
  else{const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
  await save('backup-meta','local',{at:Date.now()},false);render();toast('Backup saved. Keep the file in iCloud Drive or Files.');
 }catch(e){toast('Could not make a backup: '+e.message);}
}
async function restoreBackup(file){
 if(!file)return;
 if(file.size>20e6){toast('That file is too large to be a Tilawah backup.');return;}
 try{
  const {records,skipped,exportedAt}=readBackup(await file.text(),r=>validRecord(r,quran));
  const when=exportedAt?new Date(exportedAt).toLocaleDateString('en',{day:'numeric',month:'long',year:'numeric'}):'an unknown date';
  if(!confirm(`Restore ${records.length} items from the backup of ${when}? Anything newer on this device is kept.`))return;
  const restored=await store.restoreBackup(records);azkarDay=null;tasbihDay=null;await refresh();queueSync();
  toast(`Restored ${restored} items. Kept ${records.length-restored} current items. Skipped ${skipped} unsupported items.`);
 }catch(e){toast(e.message);}
}
const packDownloads={indopak:{},paktype:{}};
const packName={indopak:'Pakistani Nastaleeq',paktype:'PakType Mushaf'};
function packProgress(key){
 return `<div id="pack-${key}" class="pack-progress" hidden><progress aria-label="${packName[key]} download"></progress><p role="status"></p></div>`;
}
function paintPack(key){
 const panel=$('#pack-'+key),button=$('#download-'+key),state=packDownloads[key];
 if(!panel||!button)return;
 panel.hidden=!state.message;
 const progress=panel.querySelector('progress');
 progress.hidden=!state.running;
 progress.max=state.total||1;
 if(state.value===undefined)progress.removeAttribute('value');
 else progress.value=state.value;
 const label=panel.querySelector('p');
 if(label.textContent!==state.message)label.textContent=state.message||'';
 button.disabled=!!(state.running||state.ready);
 button.innerHTML=state.ready?icon('check-circle')+'Ready offline':state.running?'<span class="busy-mark" aria-hidden="true"></span> Downloading…':icon('download-simple')+(state.error?'Retry':'Download');
 button.setAttribute('aria-label',`${button.textContent.trim()} · ${packName[key]}`);
}
async function downloadPack(key){
 if(packDownloads[key].running)return;
 const update=(message,value,total)=>{packDownloads[key]={running:true,message,value,total};paintPack(key);};
 try{
  update('Preparing offline download…');
  if(key==='paktype'){
   await downloadPakistaniMushaf(quran.surahs,done=>update(`${done} of ${quran.surahs.length} surahs checked and saved`,done,quran.surahs.length));
   update('Checking and saving Simple Roman…');
   translitText=await downloadTransliteration();
   pakistaniChapters.clear();
  }else{
   await downloadIndopak(update);
   indopakText=null;
   indopakStatus='idle';
  }
  update('Checking offline availability…');
  await verifyOfflinePack(key);
  packDownloads[key]={ready:true,message:'Ready offline · Arabic, font and Simple Roman saved on this device.'};
 }catch{
  packDownloads[key]={error:true,message:navigator.onLine?'Could not finish saving this pack. Tap Retry.':'Download paused. Reconnect, then tap Retry.'};
 }
 paintPack(key);
 void offlineStatus();
}
async function verifyOfflinePack(key){
 const [data,registration,script,roman]=await Promise.all([
  caches.match(base+'data/quran.json'),navigator.serviceWorker?.getRegistration(),
  key==='paktype'?hasPakistaniFiles():hasIndopakFiles(),hasTransliteration(),
 ]);
 if(!data||!registration?.active||!script||!roman)throw new Error('Offline pack is incomplete');
}
async function offlineStatus(){
 if(!('caches'in window))return;
 const el=$('#offline-status');
 if(!el)return;
 try{
  const [quranCache,pak,indo,roman,registration]=await Promise.all([
   caches.match(base+'data/quran.json'),hasPakistaniFiles(),hasIndopakFiles(),
   hasTransliteration(),navigator.serviceWorker?.getRegistration(),
  ]);
  const shell=Boolean(registration?.active&&quranCache);
  for(const [key,complete] of Object.entries({paktype:pak,indopak:indo})){
   const state=packDownloads[key];
   if(state.running||state.error)continue;
   packDownloads[key]=shell&&complete&&roman?{ready:true,message:'Ready offline · Arabic, font and Simple Roman saved on this device.'}:{};
   paintPack(key);
  }
  el.textContent=shell
   ?`Offline reader ready. PakType ${pak&&roman?'ready':'download needed'} · Pakistani Nastaleeq ${indo&&roman?'ready':'download needed'}.`
   :'Keep Tilawah open to finish setting up the offline reader.';
 }catch{el.textContent='Could not check offline downloads.';}
}
async function start(){
 try{
  const response=await fetch(base+'data/quran.json');if(!response.ok)throw new Error('Quran download failed');quran=splitBismillah(await response.json());
  if(quran.surahs?.length!==114)throw new Error('Quran data is incomplete');
  offsets=quran.surahs.reduce((o,s,i)=>[...o,i?o[i-1]+quran.surahs[i-1].verses.length:0],[]);
  const configuration=fetch(base+'config.json',{cache:'no-store'}).then(c=>c.ok?c.json():null).catch(()=>null);
  store=await createStore();records=(await store.getAll()).filter(r=>validRecord(r,quran));
  if(!record('local-defaults')){await store.putRecord('local-defaults','local',{timezone:defaults.timezone});records=(await store.getAll()).filter(r=>validRecord(r,quran));}
  if(!record('device')){await store.putRecord('device','local',{id:crypto.randomUUID()});await refresh(false);}
  defaults.timezone=record('local-defaults').data.timezone;render();
  void runSync();
  window.addEventListener('online',()=>{retryWordRoman();clearUnavailableChapters();if(view==='read'||view==='azkar'){loadScripts(view);render();}void runSync();});
  const fromNotification=new URLSearchParams(location.hash.slice(1)).get('azkar');if(fromNotification){history.replaceState(null,'',location.pathname);openAzkar(fromNotification);}
  // Firebase is ~500 KB; load it only on installations that configured cloud sync.
  const localOnly={login:()=>Promise.reject(new Error('Cloud sync is not set up on this installation.')),sync:async()=>{},logout:async()=>{}};
  const cloudConfig=await configuration;
  if(cloudConfig)config=cloudConfig;
  if(view==='settings'&&!document.querySelector('dialog[open]'))render();
  try{cloud=config.firebase?.apiKey?await (await import('./cloud.js')).connectCloud(config,store,updateStatus,async()=>{await refresh(view!=='read'&&!document.querySelector('dialog[open]'));},r=>validRecord(r,quran)):localOnly;if(cloud===localOnly)updateStatus({mode:'local',message:'Saved on this phone'});}
  catch{cloud=localOnly;updateStatus({mode:'pending',message:'Saved here · cloud setup unavailable'});}
  if('serviceWorker'in navigator&&!import.meta.env.DEV){
   try{await navigator.serviceWorker.register(base+'sw.js',{scope:base});}catch{toast('Offline download unavailable. Your reading progress is still saved here.');}
   navigator.serviceWorker.addEventListener('message',e=>{if(e.data?.azkar)openAzkar(e.data.azkar);else void offlineStatus();});
  }
  setInterval(()=>{if(document.visibilityState==='visible'&&!document.querySelector('dialog[open]')){void refresh(false);void cloud?.sync();if(Date.now()-(record('sync-state')?.data?.at||0)>120000)void runSync();}},60000);
 }catch(error){$('#app').innerHTML=`<main class="loading"><h1>Let’s try again.</h1><p>Tilawah couldn’t open its reading data or storage.</p><p>${esc(error.message)}</p><button onclick="location.reload()">Reload</button></main>`;}
}
void start();
