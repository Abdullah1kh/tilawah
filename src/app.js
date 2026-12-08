import './style.css';
import '@phosphor-icons/web/regular';
import {createStore} from './store.js';
import {dayKey,shiftDay,summarize,splitBismillah,escapeHtml as esc} from './core.js';
import {validRecord} from './validation.js';
import {sessionEvents} from './session.js';
import juzStarts from './juz.json';
import azkar from './azkar.json';
import {tabIcons} from './tab-icons.js';
import {suggestedSet,countDhikr,doneCount,shownSet} from './azkar.js';

const base=import.meta.env.BASE_URL;
const $=s=>document.querySelector(s), icon=(name)=>`<i class="ph ph-${name}" aria-hidden="true"></i>`;
// Glyph coordinates are y-up from the font baseline (ascent 960), hence the flip.
const tabIcon=(name,active)=>`<svg class="tab-icon" viewBox="0 0 1024 1024" aria-hidden="true"><path transform="matrix(1 0 0 -1 0 960)" d="${tabIcons[name][active?'fill':'regular']}"/></svg>`;
let store,quran,records=[],config={},cloud,view='today',savedTab='bookmarks',status={message:'Saved on this device'},busy=false,noticeTimer,syncTimer,scrollTimer,reached=0,azkarSet=null,azkarDay=null,choosing=null;
const defaults={goal:5,previousGoal:5,goalEffective:'0000-01-01',timezone:Intl.DateTimeFormat().resolvedOptions().timeZone,theme:'light',fontSize:36};
const record=id=>records.find(r=>r.id===id);
const settings=()=>({...defaults,...record('settings')?.data});
const today=()=>dayKey(new Date(),settings().timezone);
const stats=()=>summarize(records,today());
const goal=()=>stats().days[today()]?.goal||(today()<settings().goalEffective?settings().previousGoal:settings().goal);
const REMINDER_URL=import.meta.env.VITE_REMINDER_URL,VAPID_KEY=import.meta.env.VITE_VAPID_PUBLIC_KEY;
const reminders=()=>{const d=record('reminders')?.data;return d?.id?d:null;};
const position=()=>record('position')?.data||{surah:1,ayah:1};
const juzOf=(s,a)=>juzStarts.findLast(j=>j.surah<s||(j.surah===s&&j.ayah<=a)).id;
// Draft session lives in a 'local' record so it stays on this device and never syncs.
const draft=()=>{const d=record('session')?.data;return d&&quran.surahs[d.surah-1]?.verses[d.from-1]?d:null;};
const draftFor=(surah,ayah)=>draft()?.surah===surah?draft():{surah,from:ayah};
function toast(message){$('#notice').textContent=message;$('#notice').classList.add('visible');clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('#notice').classList.remove('visible'),5000);}
async function refresh(renderUI=true){records=(await store.getAll()).filter(r=>validRecord(r,quran));if(renderUI)render();}
function queueSync(){clearTimeout(syncTimer);syncTimer=setTimeout(()=>cloud?.sync(),900);}
async function save(id,kind,data,renderUI=true){
 try{await store.putRecord(id,kind,data);await refresh(renderUI);queueSync();return true;}
 catch(error){toast('Could not save on this device. Please keep the app open and free some storage.');console.error('Local save failed',error.name);return false;}
}
function updateStatus(s){status=s;const el=$('#sync-status');if(el){el.textContent=s.message;el.title=s.detail||s.message;}const account=$('#account-status');if(account)account.textContent=s.message;}
function render(){
 const set=settings();document.documentElement.dataset.theme=set.theme;document.documentElement.style.setProperty('--arabic-size',`${set.fontSize}px`);
 const navigation=[['today','house','Today'],['quran','book-open','Quran'],['azkar','hands-praying','Dhikr'],['saved','bookmark-simple','Saved']];
 const tab=view==='journey'||view==='settings'?'today':view,reading=view==='quran';
 $('#app').innerHTML=`<aside class="sidebar"><a href="#today" class="brand" aria-label="Tilawah home"><img src="${base}icon.svg" alt=""/><span>Tilawah<small>YOUR DAILY CONNECTION</small></span></a><nav aria-label="Main navigation">${navigation.map(([id,i,label])=>`<button data-view="${id}" class="nav-item ${tab===id?'active':''}" ${tab===id?'aria-current="page"':''}>${tabIcon(i,tab===id)}<span>${label}</span></button>`).join('')}</nav><div class="sidebar-footer"><button data-view="settings" class="nav-item ${view==='settings'?'active':''}">${icon('sliders-horizontal')}<span>Settings & help</span></button></div></aside>
 <div class="workspace">${reading?'':`<header class="topbar"><a href="#today" class="mobile-brand"><img src="${base}icon.svg" alt=""/>Tilawah</a><span class="desktop-kicker"></span><div class="top-actions"><span class="save-dot" aria-hidden="true"></span><span id="sync-status" class="sync-status">${esc(status.message)}</span><button class="icon-button" data-view="settings" aria-label="Settings">${icon('sliders-horizontal')}</button></div></header>`}<main id="main" tabindex="-1">${view==='today'?todayPage():reading?reader():view==='azkar'?azkarPage():view==='journey'?progress():view==='saved'?saved():preferences()}</main>${reading?'':'<footer class="attribution">Arabic: <a href="https://tanzil.net" target="_blank" rel="noopener">Tanzil</a> · Translation by <a href="https://www.clearquran.com" target="_blank" rel="noopener">Talal Itani, ClearQuran.com</a></footer>'}</div>
 <nav class="mobile-nav" aria-label="Mobile navigation">${navigation.map(([id,i,label])=>`<button data-view="${id}" ${tab===id?'aria-current="page"':''} class="${tab===id?'active':''}">${tabIcon(i,tab===id)}<span>${label}</span></button>`).join('')}</nav>${picker()}${finishDialog()}<dialog id="note-dialog" aria-labelledby="note-heading"><form method="dialog"><button class="icon-button close-dialog" aria-label="Close note">${icon('x')}</button></form><p class="eyebrow">A MOMENT OF REFLECTION</p><h2 id="note-heading">Your note</h2><p id="note-reference" class="muted"></p><label for="note-text" class="sr-only">Personal note</label><textarea id="note-text" maxlength="10000" placeholder="What does this ayah bring to mind?"></textarea><p id="note-status" class="muted">Notes save automatically on this device.</p></dialog>`;
 bind();
 if(reading)enterReader();else observeVerses();
}
const setIcons={morning:'sun-horizon',evening:'moon',salah:'hands-praying',sleep:'bed',waking:'sun'};
// In-memory counts are the source of truth while tapping; each tap writes the whole day to a local (never synced) record.
const azkarCounts=()=>{const day=today();if(azkarDay?.day!==day)azkarDay={day,counts:structuredClone(record(`azkar:${day}`)?.data||{})};return azkarDay.counts;};
const currentSet=()=>azkar.sets.find(s=>s.id===suggestedSet(Number(new Intl.DateTimeFormat('en',{hour:'numeric',hourCycle:'h23',timeZone:settings().timezone}).format(new Date()))));
// While choosing, `choosing` holds the edited hidden lists; each toggle saves the whole object to a local record.
const hiddenDhikr=()=>choosing||record('dhikr-choice')?.data?.hidden||{};
const mine=s=>shownSet(s,hiddenDhikr());
const saveAzkar=()=>store.putRecord(`azkar:${azkarDay.day}`,'local',structuredClone(azkarDay.counts)).catch(()=>toast('Could not save your count on this device.'));
function azkarPage(){
 const counts=azkarCounts();
 if(!azkarSet){
  const now=currentSet().id;
  return `<section class="page-wrap"><h1>Dhikr</h1><div class="surah-list">${azkar.sets.map(full=>{const s=mine(full),d=doneCount(counts,s);return `<button class="surah-row" data-azkar="${s.id}"><span class="surah-number">${icon(setIcons[s.id])}</span><span class="surah-row-title"><strong>${esc(s.title)}</strong><small>${!s.items.length?'None chosen':d===s.items.length?'Complete today':`${d} of ${s.items.length} done today`}${s.id===now?' · now':''}</small></span>${icon('caret-right')}</button>`;}).join('')}</div><p class="muted">From <a href="${azkar.source.url}" target="_blank" rel="noopener">${esc(azkar.source.name)}</a>.</p></section>`;
 }
 const full=azkar.sets.find(x=>x.id===azkarSet),s=mine(full),c=counts[s.id]||{},hidden=hiddenDhikr()[s.id]||[];
 const head=`<button class="text-link back" data-azkar-list>${icon('arrow-left')}Dhikr</button><div class="section-heading"><h1>${esc(s.title)}</h1><button class="secondary choose" id="choose-dhikr">${choosing?`${icon('check')}Done`:`${icon('list-checks')}Choose`}</button></div>`;
 if(choosing)return `<section class="page-wrap azkar">${head}<p class="muted">Tick the dhikr you want in your list. Unticked ones are hidden, not deleted; you can bring them back here any time.</p>
 <ol class="dhikr-list">${full.items.map(i=>{const on=!hidden.includes(i.id);return `<li class="dhikr choosing ${on?'':'off'}" data-dhikr="${i.id}"><button class="pick" aria-pressed="${on}" aria-label="Include this dhikr">${icon(on?'check-circle':'circle')}</button><p class="arabic" lang="ar" dir="rtl">${esc(i.arabic)}</p><p class="translation">${esc(i.english)}</p></li>`;}).join('')}</ol></section>`;
 return `<section class="page-wrap azkar">${head}<p class="muted"><strong id="azkar-done">${doneCount(counts,s)}</strong> of ${s.items.length} done today · tap a dhikr each time you say it.</p>${s.note?`<p class="muted">${esc(s.note)}</p>`:''}
 ${s.items.length?`<ol class="dhikr-list">${s.items.map(i=>{const n=Math.min(Number(c[i.id])||0,i.repeat);return `<li class="dhikr ${n>=i.repeat?'done':''}" data-dhikr="${i.id}"><p class="arabic" lang="ar" dir="rtl">${esc(i.arabic)}</p><p class="translation">${esc(i.english)}</p><button class="counter" aria-label="Count this dhikr">${icon('check')}<span>${n} / ${i.repeat}</span></button></li>`;}).join('')}</ol>
 <button class="secondary" id="azkar-reset">${icon('arrow-counter-clockwise')}Start again</button>`:`<div class="empty-state">${icon(setIcons[s.id])}<h2>Nothing chosen yet.</h2><p>Tap Choose to pick the dhikr you want here.</p></div>`}</section>`;
}
function openAzkar(id){if(id&&!azkar.sets.some(s=>s.id===id))id=null;azkarSet=id;choosing=null;view='azkar';render();window.scrollTo(0,0);}
function tapDhikr(li){
 if(getSelection().toString())return;
 if(choosing){
  const id=Number(li.dataset.dhikr),list=choosing[azkarSet]||=[],on=list.includes(id);
  choosing[azkarSet]=on?list.filter(x=>x!==id):[...list,id];
  li.classList.toggle('off',!on);li.querySelector('.pick').setAttribute('aria-pressed',String(on));li.querySelector('.pick').innerHTML=icon(on?'check-circle':'circle');
  store.putRecord('dhikr-choice','local',{hidden:structuredClone(choosing)}).catch(()=>toast('Could not save your choice on this device.'));
  return;
 }
 const s=mine(azkar.sets.find(x=>x.id===azkarSet)),item=s.items.find(i=>String(i.id)===li.dataset.dhikr),was=li.classList.contains('done');
 const n=countDhikr(azkarCounts(),s.id,item);
 li.querySelector('.counter span').textContent=`${n} / ${item.repeat}`;
 if(n>=item.repeat&&!was){li.classList.add('done');$('#azkar-done').textContent=doneCount(azkarCounts(),s);li.nextElementSibling?.scrollIntoView({behavior:'smooth',block:'start'});}
 void saveAzkar();
}
function todayPage(){
 const st=stats(),g=goal(),n=st.days[today()]?.count||0,{surah,ayah}=position(),s=quran.surahs[surah-1];
 const week=Array.from({length:7},(_,i)=>shiftDay(today(),i-6));
 const date=new Date(today()+'T12:00:00Z').toLocaleDateString('en',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'});
 return `<section class="page-wrap today"><p class="eyebrow">${esc(date.toUpperCase())}</p><h1>Assalamu alaikum.</h1>
 <button class="continue-card" data-view="quran"><span class="eyebrow">CONTINUE READING</span><span class="continue-title"><strong>${esc(s.englishName)}</strong><span class="surah-row-arabic" lang="ar" dir="rtl">${esc(s.name)}</span></span><span class="continue-meta">Ayah ${ayah} of ${s.verses.length} · Juz ${juzOf(surah,ayah)}</span><span class="continue-go">Open ${icon('arrow-right')}</span></button>
 ${(()=>{const z=mine(currentSet()),d=doneCount(azkarCounts(),z);if(!z.items.length)return '';return `<button class="panel azkar-card" data-azkar="${z.id}"><span class="surah-number">${icon(setIcons[z.id])}</span><span class="surah-row-title"><strong>${esc(z.title)}</strong><small>${d===z.items.length?'Complete today':`${d} of ${z.items.length} done`}</small></span>${icon('arrow-right')}</button>`;})()}
 <section class="panel"><div class="section-heading"><h2>Today’s goal</h2><span class="muted"><strong>${n}</strong> / ${g} ayahs</span></div><div class="goal-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${g}" aria-valuenow="${Math.min(n,g)}" aria-label="Today’s goal"><span style="width:${Math.min(100,n/g*100)}%"></span></div><p class="muted">${n>=g?'Goal complete. May it be accepted.':n?`${g-n} more to reach today’s goal.`:'A few ayahs is enough to begin.'}</p></section>
 <section class="panel"><div class="section-heading"><h2>This week</h2><span class="muted">${icon('flame')} ${st.streak} day streak</span></div><div class="calendar week">${week.map(d=>{const a=st.days[d],done=a&&a.count>=a.goal;return `<div class="calendar-day ${done?'complete':a?'partial':''} ${d===today()?'today':''}" title="${d}: ${a?.count||0} ayahs"><span>${new Date(d+'T12:00:00Z').toLocaleDateString('en',{weekday:'short',timeZone:'UTC'}).slice(0,1)}</span><strong>${Number(d.slice(-2))}</strong><small>${done?'✓':a?.count||'·'}</small></div>`;}).join('')}</div><button class="text-link" data-view="journey">Your journey ${icon('arrow-right')}</button></section></section>`;
}
function reader(){
 const {surah,ayah}=position(),s=quran.surahs[surah-1],d=draftFor(surah,ayah);
 const verses=s.verses.map(v=>{const key=`${s.id}:${v.id}`,marked=record(`bookmark:${key}`)?.data.active,noted=record(`note:${key}`)?.data.text;
  return `<li class="verse" id="v-${v.id}" data-ayah="${v.id}"><div class="verse-meta"><button class="verse-number" aria-expanded="false" aria-controls="a-${v.id}" aria-label="Ayah ${key} actions">${v.id}</button><span class="flag" data-flag="bookmark" ${marked?'':'hidden'}>${icon('bookmark-simple')}</span><span class="flag" data-flag="note" ${noted?'':'hidden'}>${icon('note-pencil')}</span></div><p class="arabic" lang="ar" dir="rtl">${esc(v.arabic)}</p><p class="translation">${esc(v.english)}</p><div class="verse-actions" id="a-${v.id}" hidden><button class="secondary" data-bookmark="${key}" aria-pressed="${!!marked}">${icon('bookmark-simple')}${marked?'Bookmarked':'Bookmark'}</button><button class="secondary" data-note="${key}">${icon('note-pencil')}${noted?'Edit note':'Note'}</button><button class="secondary" data-start="${v.id}">${icon('flag')}Start reading here</button></div></li>`;}).join('');
 return `<div class="reader-bar"><button id="open-picker" class="picker-button" aria-haspopup="dialog"><strong>${esc(s.englishName)} ${icon('caret-down')}</strong><small>Surah ${s.id} · Juz <span id="bar-juz">${juzOf(surah,ayah)}</span> · Ayah <span id="bar-ayah">${ayah}</span></small></button><button class="icon-button" data-view="settings" aria-label="Settings">${icon('sliders-horizontal')}</button></div>
 <article class="surah-page"><header class="surah-title"><p class="surah-arabic" lang="ar" dir="rtl">${esc(s.name)}</p><h1>${esc(s.englishName)}</h1><p class="muted">${esc(s.meaning||'')} · ${s.verses.length} ayahs</p>${s.bismillah?`<p class="bismillah" lang="ar" dir="rtl">${esc(s.bismillah)}</p>`:''}</header><ol class="verses">${verses}</ol>
 <nav class="surah-nav" aria-label="Surahs">${s.id>1?`<button class="secondary" data-surah="${s.id-1}">${icon('arrow-left')}${esc(quran.surahs[s.id-2].englishName)}</button>`:'<span></span>'}${s.id<114?`<button class="secondary" data-surah="${s.id+1}">${esc(quran.surahs[s.id].englishName)}${icon('arrow-right')}</button>`:''}</nav>
 <p class="attribution">Arabic: <a href="https://tanzil.net" target="_blank" rel="noopener">Tanzil</a> · Translation by <a href="https://www.clearquran.com" target="_blank" rel="noopener">Talal Itani, ClearQuran.com</a></p></article>
 <div class="finish-bar"><button id="finish" class="primary">${icon('check')}<span>Finish reading · <span id="finish-range">${s.id}:${d.from}–${Math.max(d.from,ayah)}</span></span></button></div>`;
}
function picker(){
 return `<dialog id="picker" class="sheet" aria-labelledby="picker-heading"><form method="dialog"><button class="icon-button close-dialog" aria-label="Close">${icon('x')}</button></form><h2 id="picker-heading">Go to</h2><form id="jump-form" class="search-field"><input id="ayah-jump" aria-label="Surah and ayah" placeholder="Ayah, e.g. 2:255" pattern="[0-9]{1,3}:[0-9]{1,3}" required/><button class="secondary" type="submit">Go</button></form><div class="tabs" role="tablist"><button type="button" role="tab" aria-selected="true" data-pick="surahs" class="active">Surah</button><button type="button" role="tab" aria-selected="false" data-pick="juz">Juz</button></div>
 <div id="pick-surahs"><label class="search-field">${icon('magnifying-glass')}<input id="surah-search" placeholder="Search surahs" aria-label="Search surahs"/></label><div class="surah-list">${quran.surahs.map(s=>`<button class="surah-row" data-surah="${s.id}" data-find="${esc(`${s.id} ${s.englishName} ${s.meaning} ${s.name}`.toLowerCase())}"><span class="surah-number">${s.id}</span><span class="surah-row-title"><strong>${esc(s.englishName)}</strong><small>${esc(s.meaning||'')} · ${s.verses.length} ayahs</small></span><span class="surah-row-arabic" lang="ar" dir="rtl">${esc(s.name)}</span></button>`).join('')}</div></div>
 <div id="pick-juz" class="surah-list" hidden>${juzStarts.map(j=>`<button class="surah-row" data-open="${j.surah}:${j.ayah}"><span class="surah-number">${j.id}</span><span class="surah-row-title"><strong>Juz ${j.id}</strong><small>Begins ${esc(quran.surahs[j.surah-1].englishName)} ${j.surah}:${j.ayah}</small></span></button>`).join('')}</div></dialog>`;
}
function finishDialog(){
 return `<dialog id="finish-dialog" aria-labelledby="finish-heading"><form method="dialog"><button class="icon-button close-dialog" aria-label="Close">${icon('x')}</button></form><div id="finish-body"></div></dialog>`;
}
function progress(){
 const st=stats(),g=goal(),n=st.days[today()]?.count||0;
 const days=Array.from({length:28},(_,i)=>shiftDay(today(),i-27));
 return `<section class="page-wrap"><button class="text-link back" data-view="today">${icon('arrow-left')}Today</button><h1>Your journey</h1><p class="page-description">A record of showing up, one ayah at a time.</p><div class="journey-hero"><div><span class="eyebrow">CURRENT STREAK</span><strong>${st.streak}<small>days</small></strong><p>Your longest streak is ${st.best} ${st.best===1?'day':'days'}.</p></div>${icon('plant')}</div><div class="journey-numbers"><div><strong>${st.total.toLocaleString()}</strong><span>Ayahs read</span></div><div><strong>${st.hasanat.toLocaleString()}</strong><span>Estimated hasanat</span></div><div><strong>${n}<small> / ${g}</small></strong><span>Today’s goal</span></div></div><section class="panel"><div class="section-heading"><h2>Your last 28 days</h2><span class="muted">${esc(settings().timezone)}</span></div><div class="calendar">${days.map(d=>{const a=st.days[d],done=a&&a.count>=a.goal;return `<div class="calendar-day ${done?'complete':a?'partial':''} ${d===today()?'today':''}" title="${d}: ${a?.count||0} ayahs${done?', goal met':''}"><span>${new Date(d+'T12:00:00Z').toLocaleDateString('en',{weekday:'short',timeZone:'UTC'}).slice(0,1)}</span><strong>${Number(d.slice(-2))}</strong><small>${done?'✓':a?.count||'·'}</small></div>`;}).join('')}</div><p class="muted">A filled day means you reached that day’s reading goal.</p></section><details class="panel"><summary>How streaks and hasanat are counted</summary><p>Complete your daily goal to continue your streak. Today stays open until midnight in your reading timezone. Goal changes start tomorrow.</p><p>The Prophet ﷺ said: “Whoever recites a letter from the Book of Allah will have a good deed for it, and a good deed is multiplied by ten. I do not say Alif-Lam-Mim is a letter; rather Alif is a letter, Lam is a letter and Mim is a letter.” (<a href="https://sunnah.com/tirmidhi:2910" target="_blank" rel="noopener">Jami‘ at-Tirmidhi 2910</a>, graded hasan sahih by at-Tirmidhi.)</p><p>So Tilawah counts ten for each written Arabic letter of the ayahs you finish (Uthmani text), the way الٓمٓ counts as three. Vowel marks, small pronunciation signs and ayah numbers are not letters and are not counted. The Bismillah above a surah is counted only where it is numbered as an ayah (Al-Fatiha). Dhikr is not added to this number.</p><p>Ten is the minimum promised; Allah multiplies for whom He wills. This is an encouragement, not a measure of your reward, which only Allah knows.</p></details></section>`;
}
function saved(){
 const notes=savedTab==='notes';const list=records.filter(r=>r.kind===(notes?'note':'bookmark')&&(notes?r.data.text:r.data.active)).sort((a,b)=>b.updatedAt-a.updatedAt);
 return `<section class="page-wrap"><h1>Saved</h1><div class="tabs" role="tablist" aria-label="Saved items"><button role="tab" aria-selected="${!notes}" data-tab="bookmarks" class="${!notes?'active':''}">Bookmarks</button><button role="tab" aria-selected="${notes}" data-tab="notes" class="${notes?'active':''}">Notes</button></div><div class="saved-list">${list.map(r=>{const [s,a]=r.data.verse.split(':').map(Number),surah=quran.surahs[s-1];return `<article class="saved-item"><button data-open="${s}:${a}"><span class="eyebrow">${esc(surah.englishName)} · ${s}:${a}</span><p>${esc(notes?r.data.text:surah.verses[a-1].english)}</p><span class="text-link">Return to ayah ${icon('arrow-right')}</span></button></article>`;}).join('')||`<div class="empty-state">${icon(notes?'note-pencil':'bookmark-simple')}<h2>${notes?'Room for reflection.':'Keep an ayah close.'}</h2><p>${notes?'Your personal notes will appear here.':'Bookmark any ayah while you read.'}</p><button class="secondary" data-view="quran">Open the Quran ${icon('arrow-right')}</button></div>`}</div></section>`;
}
function preferences(){
 const set=settings(),ready=!!config.firebase?.apiKey;
 return `<section class="page-wrap settings"><button class="text-link back" data-view="today">${icon('arrow-left')}Today</button><h1>Settings</h1><section class="panel"><h2>Your reading</h2><label class="setting-row"><span>Daily ayah goal<small>Changes begin tomorrow.</small></span><input id="daily-goal" type="number" min="1" max="500" value="${set.goal}"/></label><label class="setting-row"><span>Arabic text size</span><select id="font-size"><option value="30" ${set.fontSize===30?'selected':''}>Comfortable</option><option value="36" ${set.fontSize===36?'selected':''}>Large</option><option value="44" ${set.fontSize===44?'selected':''}>Extra large</option></select></label><label class="setting-row"><span>Appearance</span><select id="theme"><option value="light" ${set.theme==='light'?'selected':''}>Paper</option><option value="dark" ${set.theme==='dark'?'selected':''}>Night</option></select></label><label class="setting-row"><span>Reading timezone<small>Used for streaks and reminders.</small></span><select id="timezone">${[...new Set([set.timezone,Intl.DateTimeFormat().resolvedOptions().timeZone,...Intl.supportedValuesOf('timeZone')])].map(z=>`<option ${z===set.timezone?'selected':''}>${esc(z)}</option>`).join('')}</select></label></section>
 ${ready?`<section class="panel"><h2>Safe with you.</h2><p id="account-status">${esc(status.message)}</p><p class="muted">Your reading saves automatically on this device. Sign in once to keep a private cloud copy.</p>${status.user?'<button id="sign-out" class="secondary">Sign out</button>':`<button id="sign-in" class="primary">${icon('cloud')}Sign in with Google</button>`}${!ready?'<p class="setup-note">Cloud sync is not configured on this installation yet. Reading and local saving work now. The repository’s setup guide connects your own free Firebase project.</p>':''}${status.uid?`<p class="setup-note">Account UID for owner setup: <code>${esc(status.uid)}</code>. No data has been shared with this account.</p>`:''}<p id="offline-status" class="muted"></p></section>`:`<section class="panel"><h2>Your progress</h2><p>Saved automatically on this phone. No account or sign-in is needed.</p><p class="muted">It stays through closing the app, locking and restarting your phone. It is lost only if you delete Tilawah from your Home Screen or clear Safari’s website data.</p><p id="offline-status" class="muted"></p></section>`}
 <section class="panel"><h2>Reminders</h2><p class="muted">A notification 20 minutes after each adhan for your after-salah dhikr, and one at bedtime for the before-sleep dhikr. Prayer times come from your location (Karachi method, Hanafi Asr).</p><label class="setting-row"><span>Bedtime</span><input id="bedtime" type="time" value="${esc(reminders()?.bedtime||'22:30')}"/></label><button id="enable-reminders" class="primary">${icon('bell')}${reminders()?'Update location & bedtime':'Turn on reminders'}</button>${reminders()?`<p><button id="test-reminder" class="secondary">${icon('paper-plane-tilt')}Send a test</button> <button id="disable-reminders" class="text-button">Turn off</button></p>`:''}${!REMINDER_URL?'<p class="setup-note">The free reminder service is not connected to this installation yet.</p>':''}</section>
 <section class="panel"><h2>Keep Tilawah close.</h2><h3>Install on iPhone</h3><p>Open this address in Safari. Tap <strong>Share → Add to Home Screen → Add</strong>, then open the Tilawah icon. Let the first download finish before going offline.</p>${config.edition==='private'?'':'<h3>Install on Android</h3><p>Open in Chrome. Tap the browser menu → <strong>Add to Home screen</strong> or <strong>Install app</strong>, then confirm.</p>'}<button id="persist" class="secondary">${icon('device-mobile')}Protect offline storage</button><p class="muted">Normal locking, closing and restarting preserve saved data. Clearing website data removes the phone copy; signed-in users can restore synced progress.</p></section><details class="panel"><summary>About Tilawah & content credits</summary><p>Tilawah · تلاوة — Your daily connection with the Quran.</p><p>Free and open source, shared in the spirit of sadaqah jariyah. No ads, tracking, subscriptions or social feeds. Your notes remain private to your configured account.</p><p>Arabic text from <a href="https://tanzil.net">Tanzil</a>, unchanged. Translation by <a href="https://www.clearquran.com">Talal Itani, ClearQuran.com</a>, unchanged. Dataset compiled by <a href="https://github.com/risan/quran-json">Risan Bagja</a>. Amiri Quran font by Khaled Hosny.</p><p><a href="${base}data/LICENSE.txt">Full content licences</a>. App code: MIT. No affiliation with Quranly.</p></details></section>`;
}
function go(next){if(next==='azkar'){azkarSet=null;choosing=null;}view=next;render();if(next!=='quran')window.scrollTo(0,0);}
function bind(){
 document.querySelectorAll('[data-view]').forEach(el=>el.onclick=()=>go(el.dataset.view));
 document.querySelectorAll('a[href="#today"]').forEach(el=>el.onclick=e=>{e.preventDefault();go('today');});
 $('#open-picker')?.addEventListener('click',()=>$('#picker').showModal());
 $('#finish')?.addEventListener('click',openFinish);
 document.querySelectorAll('.verse').forEach(li=>li.onclick=e=>{if(e.target.closest('.verse-actions')||getSelection().toString())return;const a=li.querySelector('.verse-actions');a.hidden=!a.hidden;li.classList.toggle('open',!a.hidden);li.querySelector('.verse-number').setAttribute('aria-expanded',String(!a.hidden));});
 document.querySelectorAll('[data-bookmark]').forEach(btn=>btn.onclick=async()=>{const key=btn.dataset.bookmark,on=!record(`bookmark:${key}`)?.data.active;if(await save(`bookmark:${key}`,'bookmark',{verse:key,active:on},false)){btn.setAttribute('aria-pressed',String(on));btn.lastChild.textContent=on?'Bookmarked':'Bookmark';btn.closest('.verse').querySelector('[data-flag=bookmark]').hidden=!on;}});
 document.querySelectorAll('[data-note]').forEach(btn=>btn.onclick=()=>openNote(btn.dataset.note));
 document.querySelectorAll('[data-start]').forEach(btn=>btn.onclick=async()=>{const from=Number(btn.dataset.start),{surah}=position();if(await save('session','local',{surah,from},false)){reached=from;readerScroll();toast(`This reading now starts at ayah ${from}.`);}});
 $('#jump-form')?.addEventListener('submit',e=>{e.preventDefault();const [s,a]=$('#ayah-jump').value.trim().split(':').map(Number);if(!quran.surahs[s-1]?.verses[a-1]){toast('Enter a valid surah and ayah, such as 2:255.');return;}void jump(s,a);});
 $('#surah-search')?.addEventListener('input',e=>{const q=e.target.value.trim().toLowerCase();document.querySelectorAll('#pick-surahs [data-find]').forEach(el=>el.hidden=!el.dataset.find.includes(q));});
 document.querySelectorAll('[data-pick]').forEach(el=>el.onclick=()=>{document.querySelectorAll('[data-pick]').forEach(t=>{const on=t===el;t.classList.toggle('active',on);t.setAttribute('aria-selected',String(on));$('#pick-'+t.dataset.pick).hidden=!on;});});
 document.querySelectorAll('[data-surah]').forEach(el=>el.onclick=()=>jump(Number(el.dataset.surah),1));
 document.querySelectorAll('[data-azkar]').forEach(el=>el.onclick=()=>openAzkar(el.dataset.azkar));
 $('[data-azkar-list]')?.addEventListener('click',()=>openAzkar(null));
 document.querySelectorAll('[data-dhikr]').forEach(li=>li.onclick=()=>tapDhikr(li));
 $('#choose-dhikr')?.addEventListener('click',async()=>{if(choosing){choosing=null;await refresh(false);}else choosing=structuredClone(hiddenDhikr());render();window.scrollTo(0,0);});
 $('#azkar-reset')?.addEventListener('click',()=>{delete azkarCounts()[azkarSet];void saveAzkar();render();window.scrollTo(0,0);});
 document.querySelectorAll('[data-open]').forEach(el=>el.onclick=()=>jump(...el.dataset.open.split(':').map(Number)));
 document.querySelectorAll('[data-tab]').forEach(el=>el.onclick=()=>{savedTab=el.dataset.tab;render();});
 $('#daily-goal')?.addEventListener('change',e=>{const n=Number(e.target.value);if(!Number.isInteger(n)||n<1||n>500){toast('Choose a daily goal from 1 to 500 ayahs.');e.target.value=settings().goal;return;}void save('settings','settings',{...settings(),previousGoal:goal(),goal:n,goalEffective:shiftDay(today(),1)});});
 for(const [id,key] of [['theme','theme'],['font-size','fontSize']])$( '#'+id)?.addEventListener('change',e=>void save('settings','settings',{...settings(),[key]:key==='fontSize'?Number(e.target.value):e.target.value}));
 $('#timezone')?.addEventListener('change',async e=>{const timezone=e.target.value;try{const items=[{id:'settings',kind:'settings',data:{...settings(),timezone}}];if(record('reminder'))items.push({id:'reminder',kind:'reminder',data:{...record('reminder').data,timezone}});await store.putMany(items);await refresh();queueSync();}catch{toast('Could not save timezone. Please try again.');}});
 $('#sign-in')?.addEventListener('click',async()=>{try{await cloud.login();render();}catch(e){toast(e.code==='auth/popup-closed-by-user'?'Sign-in cancelled. Your reading is saved here.':e.message);}});
 $('#sign-out')?.addEventListener('click',async()=>{await cloud.logout();render();});
 $('#persist')?.addEventListener('click',async()=>{const granted=await navigator.storage?.persist?.();toast(granted?'Persistent storage enabled.':'Your browser manages storage automatically. Cloud sync remains your recovery copy.');});
 $('#enable-reminders')?.addEventListener('click',enableReminders);
 $('#test-reminder')?.addEventListener('click',()=>reminderCall('/test').then(()=>toast('Test sent. It should arrive in a few seconds.'),e=>toast('Test failed: '+e.message)));
 $('#disable-reminders')?.addEventListener('click',async()=>{try{await reminderCall('/unsubscribe');await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription().then(x=>x?.unsubscribe());await save('reminders','local',{off:true});toast('Reminders are off.');}catch(e){toast('Could not turn off reminders: '+e.message);}});
 if(view==='settings')void offlineStatus();
}
// Jumping somewhere on purpose starts a new reading range there.
async function jump(surah,ayah){try{await store.putMany([{id:'position',kind:'position',data:{surah,ayah}},{id:'session',kind:'local',data:{surah,from:ayah}}]);await refresh(false);queueSync();go('quran');}catch{toast('Could not save on this device. Please free some storage.');}}
// After a quran render: restore the saved place and pin the session start for this surah.
function enterReader(){
 const {surah,ayah}=position();reached=ayah;
 const pinned=draft()?.surah===surah||save('session','local',{surah,from:ayah},false);
 if(ayah===1)window.scrollTo(0,0);else document.getElementById('v-'+ayah)?.scrollIntoView();
 void Promise.resolve(pinned).then(observeVerses);
}
// The browser reports which verses sit between the top bar and the finish button, so scrolling costs no layout work.
let verseObserver;const visible=new Set();
function observeVerses(){
 verseObserver?.disconnect();visible.clear();
 if(view!=='quran')return;
 const top=($('.reader-bar')?.offsetHeight||0)+24,bottom=innerHeight-($('.finish-bar')?.getBoundingClientRect().top||innerHeight)+40;
 verseObserver=new IntersectionObserver(entries=>{for(const e of entries){const n=Number(e.target.dataset.ayah);if(e.isIntersecting)visible.add(n);else visible.delete(n);}readerScroll();},{rootMargin:`-${top}px 0px -${bottom}px 0px`});
 document.querySelectorAll('.verse').forEach(el=>verseObserver.observe(el));
}
function readerScroll(){
 if(view!=='quran'||!visible.size)return;
 const top=Math.min(...visible),bottom=Math.max(...visible);
 const {surah}=position(),d=draftFor(surah,top);reached=Math.max(reached,bottom);
 $('#bar-ayah').textContent=top;$('#bar-juz').textContent=juzOf(surah,top);
 $('#finish-range').textContent=`${surah}:${d.from}–${Math.max(d.from,reached)}`;
 clearTimeout(scrollTimer);scrollTimer=setTimeout(()=>{if(view==='quran'&&position().surah===surah&&position().ayah!==top)void save('position','position',{surah,ayah:top},false);},500);
}
function openFinish(){
 const {surah,ayah}=position(),s=quran.surahs[surah-1],d=draftFor(surah,ayah),dialog=$('#finish-dialog'),body=$('#finish-body');
 let next=null;
 body.innerHTML=`<p class="eyebrow">FINISH READING</p><h2 id="finish-heading">${esc(s.englishName)}</h2><p class="muted">Confirm the ayahs you read. Ayahs already counted today are not counted twice.</p><div class="range"><label>From ayah<input id="range-from" type="number" inputmode="numeric" min="1" max="${s.verses.length}" value="${d.from}"/></label><label>To ayah<input id="range-to" type="number" inputmode="numeric" min="1" max="${s.verses.length}" value="${Math.max(d.from,reached)}"/></label></div><button id="confirm-finish" class="primary">${icon('check')}Record reading</button>`;
 dialog.onclose=()=>{if(next)void jump(next.surah,next.ayah);};
 $('#confirm-finish').onclick=async()=>{
  if(busy)return;
  const from=Number($('#range-from').value),to=Number($('#range-to').value);let events;
  try{events=sessionEvents(s,from,to,today(),goal(),records);}catch{toast(`Choose ayahs 1–${s.verses.length}, with “to” not before “from”.`);return;}
  const end=to===s.verses.length,after=end&&surah<114?{surah:surah+1,ayah:1}:{surah,ayah:Math.min(to+1,s.verses.length)};
  busy=true;
  try{await store.putMany([...events,{id:'position',kind:'position',data:after},{id:'session',kind:'local',data:{surah:after.surah,from:after.ayah}}]);await refresh(false);queueSync();}
  catch{toast('Could not save your reading. Please keep the app open and try again.');return;}
  finally{busy=false;}
  next=after;
  const n=stats().days[today()]?.count||0,g=goal(),h=events.reduce((sum,e)=>sum+e.data.letters*10,0);
  body.innerHTML=`<p class="eyebrow">MAY IT BE ACCEPTED</p><h2 id="finish-heading">${events.length?`${events.length} ${events.length===1?'ayah':'ayahs'} recorded`:'Already counted today'}</h2><p>${events.length?`About ${h.toLocaleString()} estimated hasanat. `:''}Today: ${n} / ${g} ayahs${n>=g?' · goal complete':''}.</p>${surah===114&&end?'<p>You reached the end of the Quran.</p>':''}<form method="dialog"><button class="primary">${end&&surah<114?`Continue to ${esc(quran.surahs[surah].englishName)}`:'Continue reading'}${icon('arrow-right')}</button></form>`;
 };
 dialog.showModal();
}
function openNote(key){
 const dialog=$('#note-dialog'),field=$('#note-text');
 $('#note-reference').textContent=`${quran.surahs[Number(key.split(':')[0])-1].englishName} · ${key}`;
 field.value=record(`note:${key}`)?.data.text||'';
 let pending=null,lastSaved=field.value;
 async function flush(){
  if(pending)return pending;
  pending=(async()=>{
   while(field.value!==lastSaved){
    const text=field.value;$('#note-status').textContent='Saving…';
    const ok=await save(`note:${key}`,'note',{verse:key,text},false);
    if(!ok){$('#note-status').textContent='Could not save. Your draft is still here; try closing again to retry.';return false;}
    lastSaved=text;
   }
   $('#note-status').textContent='Saved on this device.';return true;
  })();
  try{return await pending;}finally{pending=null;}
 }
 field.oninput=()=>{void flush();};field.onblur=()=>void flush();
 const close=async e=>{e.preventDefault();if(await flush()){dialog.close();const li=view==='quran'&&document.getElementById('v-'+key.split(':')[1]);if(li){li.querySelector('[data-flag=note]').hidden=!field.value;li.querySelector('[data-note]').lastChild.textContent=field.value?'Edit note':'Note';}else render();}};
 dialog.querySelector('form').onsubmit=close;dialog.oncancel=close;
 dialog.showModal();field.focus();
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
  const registration=await navigator.serviceWorker.ready,key=Uint8Array.from(atob(VAPID_KEY.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
  const subscription=await registration.pushManager.getSubscription()||await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
  const {id}=await reminderCall('/subscribe',{subscription:subscription.toJSON(),lat:pos.coords.latitude,lng:pos.coords.longitude,timezone:settings().timezone,bedtime});
  if(await save('reminders','local',{id,bedtime}))toast('Reminders are on. Tap “Send a test” to check.');
 }catch(e){toast(e.code===1?'Location is needed for prayer times. Allow it in iPhone Settings → Privacy → Location Services.':'Could not turn on reminders: '+e.message);}
}
async function offlineStatus(){
 if(!('caches'in window))return;
 const cached=await caches.match(base+'data/quran.json');const el=$('#offline-status');
 if(el)el.textContent=cached?'Quran downloaded · ready for offline reading.':'Keep the app open for its first offline download.';
}
async function start(){
 try{
  const response=await fetch(base+'data/quran.json');if(!response.ok)throw new Error('Quran download failed');quran=splitBismillah(await response.json());
  if(quran.surahs?.length!==114)throw new Error('Quran data is incomplete');
  try{const c=await fetch(base+'config.json',{cache:'no-store'});if(c.ok)config=await c.json();}catch{}
  store=await createStore();records=(await store.getAll()).filter(r=>validRecord(r,quran));
  if(!record('local-defaults')){await store.putRecord('local-defaults','local',{timezone:defaults.timezone});records=(await store.getAll()).filter(r=>validRecord(r,quran));}
  defaults.timezone=record('local-defaults').data.timezone;render();
  const fromNotification=new URLSearchParams(location.hash.slice(1)).get('azkar');if(fromNotification){history.replaceState(null,'',location.pathname);openAzkar(fromNotification);}
  // Firebase is ~500 KB; load it only on installations that configured cloud sync.
  const localOnly={login:()=>Promise.reject(new Error('Cloud sync is not set up on this installation.')),sync:async()=>{},logout:async()=>{}};
  try{cloud=config.firebase?.apiKey?await (await import('./cloud.js')).connectCloud(config,store,updateStatus,async()=>{await refresh(view!=='quran'&&!document.querySelector('dialog[open]'));},r=>validRecord(r,quran)):localOnly;if(cloud===localOnly)updateStatus({mode:'local',message:'Saved on this phone'});}
  catch{cloud=localOnly;updateStatus({mode:'pending',message:'Saved here · cloud setup unavailable'});}
  if('serviceWorker'in navigator&&!import.meta.env.DEV){
   try{await navigator.serviceWorker.register(base+'sw.js',{scope:base});}catch{toast('Offline download unavailable. Your reading progress is still saved here.');}
   navigator.serviceWorker.addEventListener('message',e=>{if(e.data?.azkar)openAzkar(e.data.azkar);else void offlineStatus();});
  }
  setInterval(()=>{if(document.visibilityState==='visible'&&!document.querySelector('dialog[open]')){void refresh(view!=='quran');void cloud?.sync();}},60000);
 }catch(error){$('#app').innerHTML=`<main class="loading"><h1>Let’s try again.</h1><p>Tilawah couldn’t open its reading data or storage.</p><p>${esc(error.message)}</p><button onclick="location.reload()">Reload</button></main>`;}
}
void start();
