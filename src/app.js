import './style.css';
import '@phosphor-icons/web/regular';
import {createStore} from './store.js';
import {dayKey,shiftDay,countLetters,summarize,escapeHtml as esc} from './core.js';
import {validRecord} from './validation.js';
import {connectCloud} from './cloud.js';

const base=import.meta.env.BASE_URL;
const $=s=>document.querySelector(s), icon=(name)=>`<i class="ph ph-${name}" aria-hidden="true"></i>`;
let store,quran,records=[],config={},cloud,view='read',search='',savedTab='bookmarks',status={message:'Saved on this device'},busy=false,noticeTimer,syncTimer;
const defaults={goal:5,previousGoal:5,goalEffective:'0000-01-01',timezone:Intl.DateTimeFormat().resolvedOptions().timeZone,theme:'light',fontSize:36};
const record=id=>records.find(r=>r.id===id);
const settings=()=>({...defaults,...record('settings')?.data});
const today=()=>dayKey(new Date(),settings().timezone);
const stats=()=>summarize(records,today());
const goal=()=>stats().days[today()]?.goal||(today()<settings().goalEffective?settings().previousGoal:settings().goal);
const position=()=>record('position')?.data||{surah:1,ayah:1};
const chapter=()=>quran.surahs.find(s=>s.id===position().surah)||quran.surahs[0];
const verse=()=>chapter().verses.find(v=>v.id===position().ayah)||chapter().verses[0];
const verseKey=()=>`${chapter().id}:${verse().id}`;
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
 const navigation=[['read','book-open','Read'],['library','squares-four','Surahs'],['progress','plant','Journey'],['saved','bookmark-simple','Saved']];
 $('#app').innerHTML=`<aside class="sidebar"><a href="#read" class="brand" aria-label="Tilawah home"><img src="${base}icon.svg" alt=""/><span>Tilawah<small>YOUR DAILY CONNECTION</small></span></a><nav aria-label="Main navigation">${navigation.map(([id,i,label])=>`<button data-view="${id}" class="nav-item ${view===id?'active':''}" ${view===id?'aria-current="page"':''}>${icon(i)}<span>${label}</span></button>`).join('')}</nav><div class="sidebar-footer"><p>A little, every day.<br>A connection for a lifetime.</p><button data-view="settings" class="nav-item ${view==='settings'?'active':''}">${icon('sliders-horizontal')}<span>Settings & help</span></button></div></aside>
 <div class="workspace"><header class="topbar"><a href="#read" class="mobile-brand"><img src="${base}icon.svg" alt=""/>Tilawah</a><span class="desktop-kicker">YOUR MOMENT WITH THE QURAN</span><div class="top-actions"><span class="save-dot" aria-hidden="true"></span><span id="sync-status" class="sync-status">${esc(status.message)}</span><button class="icon-button" data-view="settings" aria-label="Settings">${icon('sliders-horizontal')}</button></div></header><main id="main" tabindex="-1">${view==='read'?reader():view==='library'?library():view==='progress'?progress():view==='saved'?saved():preferences()}</main><footer class="attribution">Arabic: <a href="https://tanzil.net" target="_blank" rel="noopener">Tanzil</a> · Translation by <a href="https://www.clearquran.com" target="_blank" rel="noopener">Talal Itani, ClearQuran.com</a></footer></div>
 <nav class="mobile-nav" aria-label="Mobile navigation">${navigation.map(([id,i,label])=>`<button data-view="${id}" ${view===id?'aria-current="page"':''} class="${view===id?'active':''}">${icon(i)}<span>${label}</span></button>`).join('')}</nav><dialog id="note-dialog" aria-labelledby="note-heading"><form method="dialog"><button class="icon-button close-dialog" aria-label="Close note">${icon('x')}</button></form><p class="eyebrow">A MOMENT OF REFLECTION</p><h2 id="note-heading">Your note</h2><p id="note-reference" class="muted"></p><label for="note-text" class="sr-only">Personal note</label><textarea id="note-text" maxlength="10000" placeholder="What does this ayah bring to mind?"></textarea><p id="note-status" class="muted">Notes save automatically on this device.</p></dialog>`;
 bind();
}
function reader(){
 const s=chapter(),v=verse(),st=stats(),n=st.days[today()]?.count||0,g=goal(),key=verseKey();
 const bookmarked=record(`bookmark:${key}`)?.data.active;
 const counted=record(`event:${today()}:${key}`);
 return `<section class="reader-wrap"><div class="reader-intro"><div><p class="eyebrow">BISMILLAH. BEGIN AGAIN.</p><h1>A quiet moment.<br><span>A lasting connection.</span></h1></div><div class="daily-progress"><span class="progress-ring" style="--progress:${Math.min(100,n/g*100)}%"><strong>${n}<small>/ ${g}</small></strong></span><span>Today’s reading<small>${n>=g?'Your daily goal is complete.':'One ayah at a time.'}</small></span></div></div>
 <article class="reading-card"><div class="surah-heading"><button class="surah-select" data-view="library"><span class="eyebrow">SURAH ${s.id} · ${s.verses.length} AYAHS</span><span>${esc(s.englishName)} ${icon('caret-down')}</span><small>${esc(s.meaning||'')}</small></button><span class="surah-arabic" lang="ar" dir="rtl">${esc(s.name)}</span></div><div class="ornament" aria-hidden="true"><span>✧</span></div><div class="verse-heading"><span class="verse-badge">${s.id}:${v.id}</span><div><button id="bookmark" class="icon-button ${bookmarked?'selected':''}" aria-label="${bookmarked?'Remove bookmark':'Bookmark this ayah'}" aria-pressed="${!!bookmarked}">${icon('bookmark-simple')}</button><button id="note" class="icon-button ${record(`note:${key}`)?.data.text?'selected':''}" aria-label="Write a note">${icon('note-pencil')}</button></div></div><p class="arabic" lang="ar" dir="rtl">${esc(v.arabic)}</p><div class="translation-label">ENGLISH TRANSLATION</div><p class="translation">${esc(v.english)}</p><div class="reading-controls"><button id="previous" class="secondary" ${s.id===1&&v.id===1?'disabled':''}>${icon('arrow-left')}<span>Previous</span></button><button id="read-next" class="primary" ${busy?'disabled':''}>${counted?'Continue':'Read & next'}${icon('arrow-right')}</button></div><p class="reading-hint">${counted?'Already counted today.':'Tap “Read & next” when you finish this ayah.'}${counted?' <button id="repeat" class="text-button">Count another reading</button>':''}</p></article>
 <div class="quiet-stats"><div>${icon('flame')}<span><strong>${st.streak}</strong> day streak</span></div><span class="separator"></span><div>${icon('sparkle')}<span><strong>${st.hasanat.toLocaleString()}</strong> estimated hasanat</span></div></div></section>`;
}
function library(){
 const list=quran.surahs.filter(s=>`${s.id} ${s.englishName} ${s.name} ${s.meaning}`.toLowerCase().includes(search.toLowerCase()));
 return `<section class="page-wrap"><p class="eyebrow">THE HOLY QURAN</p><h1>Find your place.</h1><p class="page-description">All 114 surahs, ready for a quiet moment.</p><label class="search-field">${icon('magnifying-glass')}<input id="surah-search" placeholder="Search by name or surah number" value="${esc(search)}" aria-label="Search surahs"/></label><form id="jump-form" class="search-field"><input id="ayah-jump" aria-label="Surah and ayah" placeholder="Jump to ayah, e.g. 2:255" pattern="[0-9]{1,3}:[0-9]{1,3}" required/><button class="secondary" type="submit">Go</button></form><div class="surah-list">${list.map(s=>`<button class="surah-row" data-surah="${s.id}"><span class="surah-number">${s.id}</span><span class="surah-row-title"><strong>${esc(s.englishName)}</strong><small>${esc(s.meaning||'')} · ${s.verses.length} ayahs</small></span><span class="surah-row-arabic" lang="ar" dir="rtl">${esc(s.name)}</span>${icon('arrow-up-right')}</button>`).join('')||'<p class="empty">No surahs match your search.</p>'}</div></section>`;
}
function progress(){
 const st=stats(),g=goal(),n=st.days[today()]?.count||0;
 const days=Array.from({length:28},(_,i)=>shiftDay(today(),i-27));
 return `<section class="page-wrap"><p class="eyebrow">SMALL STEPS, STEADY HEART</p><h1>Your journey.</h1><p class="page-description">A record of showing up, one ayah at a time.</p><div class="journey-hero"><div><span class="eyebrow">CURRENT STREAK</span><strong>${st.streak}<small>days</small></strong><p>Your longest streak is ${st.best} ${st.best===1?'day':'days'}.</p></div>${icon('plant')}</div><div class="journey-numbers"><div><strong>${st.total.toLocaleString()}</strong><span>Ayahs read</span></div><div><strong>${st.hasanat.toLocaleString()}</strong><span>Estimated hasanat</span></div><div><strong>${n}<small> / ${g}</small></strong><span>Today’s goal</span></div></div><section class="panel"><div class="section-heading"><h2>Your last 28 days</h2><span class="muted">${esc(settings().timezone)}</span></div><div class="calendar">${days.map(d=>{const a=st.days[d],done=a&&a.count>=a.goal;return `<div class="calendar-day ${done?'complete':a?'partial':''} ${d===today()?'today':''}" title="${d}: ${a?.count||0} ayahs${done?', goal met':''}"><span>${new Date(d+'T12:00:00Z').toLocaleDateString('en',{weekday:'short',timeZone:'UTC'}).slice(0,1)}</span><strong>${Number(d.slice(-2))}</strong><small>${done?'✓':a?.count||'·'}</small></div>`;}).join('')}</div><p class="muted">A filled day means you reached that day’s reading goal.</p></section><details class="panel"><summary>About streaks and the hasanat estimate</summary><p>Complete your daily goal to continue your streak. Today stays open until midnight in your reading timezone. Goal changes start tomorrow.</p><p>The counter estimates ten hasanat per Arabic letter in verses you mark as read. It excludes vowel marks, punctuation, numbers and elongation marks. It is encouragement, not a measure of actual spiritual reward. Only Allah knows the reward.</p></details></section>`;
}
function saved(){
 const notes=savedTab==='notes';const list=records.filter(r=>r.kind===(notes?'note':'bookmark')&&(notes?r.data.text:r.data.active)).sort((a,b)=>b.updatedAt-a.updatedAt);
 return `<section class="page-wrap"><p class="eyebrow">KEEP WHAT MOVES YOU</p><h1>A place to return.</h1><div class="tabs" role="tablist" aria-label="Saved items"><button role="tab" aria-selected="${!notes}" data-tab="bookmarks" class="${!notes?'active':''}">Bookmarks</button><button role="tab" aria-selected="${notes}" data-tab="notes" class="${notes?'active':''}">Notes</button></div><div class="saved-list">${list.map(r=>{const [s,a]=r.data.verse.split(':').map(Number),surah=quran.surahs[s-1];return `<article class="saved-item"><button data-open="${s}:${a}"><span class="eyebrow">${esc(surah.englishName)} · ${s}:${a}</span><p>${esc(notes?r.data.text:surah.verses[a-1].english)}</p><span class="text-link">Return to ayah ${icon('arrow-right')}</span></button></article>`;}).join('')||`<div class="empty-state">${icon(notes?'note-pencil':'bookmark-simple')}<h2>${notes?'Room for reflection.':'Keep an ayah close.'}</h2><p>${notes?'Your personal notes will appear here.':'Bookmark any ayah while you read.'}</p><button class="secondary" data-view="read">Back to reading ${icon('arrow-right')}</button></div>`}</div></section>`;
}
function preferences(){
 const set=settings(),ready=!!config.firebase?.apiKey;
 return `<section class="page-wrap settings"><p class="eyebrow">MAKE THIS MOMENT YOURS</p><h1>Simply, your way.</h1><section class="panel"><h2>Your reading</h2><label class="setting-row"><span>Daily ayah goal<small>Changes begin tomorrow.</small></span><input id="daily-goal" type="number" min="1" max="500" value="${set.goal}"/></label><label class="setting-row"><span>Arabic text size</span><select id="font-size"><option value="30" ${set.fontSize===30?'selected':''}>Comfortable</option><option value="36" ${set.fontSize===36?'selected':''}>Large</option><option value="44" ${set.fontSize===44?'selected':''}>Extra large</option></select></label><label class="setting-row"><span>Appearance</span><select id="theme"><option value="light" ${set.theme==='light'?'selected':''}>Paper</option><option value="dark" ${set.theme==='dark'?'selected':''}>Night</option></select></label><label class="setting-row"><span>Reading timezone<small>Used for streaks and reminders.</small></span><select id="timezone">${[...new Set([set.timezone,Intl.DateTimeFormat().resolvedOptions().timeZone,...Intl.supportedValuesOf('timeZone')])].map(z=>`<option ${z===set.timezone?'selected':''}>${esc(z)}</option>`).join('')}</select></label></section>
 <section class="panel"><h2>Safe with you.</h2><p id="account-status">${esc(status.message)}</p><p class="muted">Your reading saves automatically on this device. Sign in once to keep a private cloud copy.</p>${status.user?'<button id="sign-out" class="secondary">Sign out</button>':`<button id="sign-in" class="primary">${icon('cloud')}Sign in with Google</button>`}${!ready?'<p class="setup-note">Cloud sync is not configured on this installation yet. Reading and local saving work now. The repository’s setup guide connects your own free Firebase project.</p>':''}${status.uid?`<p class="setup-note">Account UID for owner setup: <code>${esc(status.uid)}</code>. No data has been shared with this account.</p>`:''}<p id="offline-status" class="muted"></p></section>
 <section class="panel"><h2>A gentle reminder.</h2><p class="muted">One daily nudge, only if your reading goal is still waiting.</p><label class="setting-row"><span>Reminder time</span><input id="reminder-time" type="time" value="${esc(record('reminder')?.data.time||'20:00')}"/></label><button id="enable-reminder" class="secondary">${icon('bell')} ${record('reminder')?.data.enabled?'Update reminder':'Enable reminder'}</button>${record('reminder')?.data.enabled?'<button id="disable-reminder" class="text-button">Turn off</button>':''}${!config.vapidPublicKey?'<p class="setup-note">Scheduled reminders need the optional free reminder service. No notification permission is requested until it is configured.</p>':''}</section>
 <section class="panel"><h2>Keep Tilawah close.</h2><h3>Install on iPhone</h3><p>Open this address in Safari. Tap <strong>Share → Add to Home Screen → Add</strong>, then open the Tilawah icon. Let the first download finish before going offline.</p>${config.edition==='private'?'':'<h3>Install on Android</h3><p>Open in Chrome. Tap the browser menu → <strong>Add to Home screen</strong> or <strong>Install app</strong>, then confirm.</p>'}<button id="persist" class="secondary">${icon('device-mobile')}Protect offline storage</button><p class="muted">Normal locking, closing and restarting preserve saved data. Clearing website data removes the phone copy; signed-in users can restore synced progress.</p></section><details class="panel"><summary>About Tilawah & content credits</summary><p>Tilawah · تلاوة — Your daily connection with the Quran.</p><p>Free and open source, shared in the spirit of sadaqah jariyah. No ads, tracking, subscriptions or social feeds. Your notes remain private to your configured account.</p><p>Arabic text from <a href="https://tanzil.net">Tanzil</a>, unchanged. Translation by <a href="https://www.clearquran.com">Talal Itani, ClearQuran.com</a>, unchanged. Dataset compiled by <a href="https://github.com/risan/quran-json">Risan Bagja</a>. Amiri Quran font by Khaled Hosny.</p><p><a href="${base}data/LICENSE.txt">Full content licences</a>. App code: MIT. No affiliation with Quranly.</p></details></section>`;
}
function bind(){
 document.querySelectorAll('[data-view]').forEach(el=>el.onclick=()=>{view=el.dataset.view;render();window.scrollTo(0,0);});
 document.querySelectorAll('a[href="#read"]').forEach(el=>el.onclick=e=>{e.preventDefault();view='read';render();window.scrollTo(0,0);});
 $('#read-next')?.addEventListener('click',()=>complete(false));
 $('#repeat')?.addEventListener('click',()=>complete(true));
 $('#previous')?.addEventListener('click',()=>move(-1));
 $('#bookmark')?.addEventListener('click',()=>{const key=verseKey();void save(`bookmark:${key}`,'bookmark',{verse:key,active:!record(`bookmark:${key}`)?.data.active});});
 $('#note')?.addEventListener('click',openNote);
 $('#jump-form')?.addEventListener('submit',e=>{e.preventDefault();const [s,a]=$('#ayah-jump').value.trim().split(':').map(Number);if(!quran.surahs[s-1]?.verses[a-1]){toast('Enter a valid surah and ayah, such as 2:255.');return;}void jump(s,a);});
 $('#surah-search')?.addEventListener('input',e=>{const p=e.target.selectionStart;search=e.target.value;render();$('#surah-search').focus();$('#surah-search').setSelectionRange(p,p);});
 document.querySelectorAll('[data-surah]').forEach(el=>el.onclick=()=>jump(Number(el.dataset.surah),1));
 document.querySelectorAll('[data-open]').forEach(el=>el.onclick=()=>jump(...el.dataset.open.split(':').map(Number)));
 document.querySelectorAll('[data-tab]').forEach(el=>el.onclick=()=>{savedTab=el.dataset.tab;render();});
 $('#daily-goal')?.addEventListener('change',e=>{const n=Number(e.target.value);if(!Number.isInteger(n)||n<1||n>500){toast('Choose a daily goal from 1 to 500 ayahs.');e.target.value=settings().goal;return;}void save('settings','settings',{...settings(),previousGoal:goal(),goal:n,goalEffective:shiftDay(today(),1)});});
 for(const [id,key] of [['theme','theme'],['font-size','fontSize']])$( '#'+id)?.addEventListener('change',e=>void save('settings','settings',{...settings(),[key]:key==='fontSize'?Number(e.target.value):e.target.value}));
 $('#timezone')?.addEventListener('change',async e=>{const timezone=e.target.value;try{const items=[{id:'settings',kind:'settings',data:{...settings(),timezone}}];if(record('reminder'))items.push({id:'reminder',kind:'reminder',data:{...record('reminder').data,timezone}});await store.putMany(items);await refresh();queueSync();}catch{toast('Could not save timezone. Please try again.');}});
 $('#sign-in')?.addEventListener('click',async()=>{try{await cloud.login();render();}catch(e){toast(e.code==='auth/popup-closed-by-user'?'Sign-in cancelled. Your reading is saved here.':e.message);}});
 $('#sign-out')?.addEventListener('click',async()=>{await cloud.logout();render();});
 $('#persist')?.addEventListener('click',async()=>{const granted=await navigator.storage?.persist?.();toast(granted?'Persistent storage enabled.':'Your browser manages storage automatically. Cloud sync remains your recovery copy.');});
 $('#enable-reminder')?.addEventListener('click',enableReminder);
 $('#disable-reminder')?.addEventListener('click',async()=>{if(await save('reminder','reminder',{...record('reminder').data,enabled:false})){const registration=await navigator.serviceWorker.getRegistration();const subscription=await registration?.pushManager.getSubscription();await subscription?.unsubscribe();toast('Reminder disabled here. Cloud update waits for sync.');}});
 if(view==='settings')void offlineStatus();
}
async function jump(surah,ayah){if(await save('position','position',{surah,ayah},false)){view='read';render();window.scrollTo(0,0);}}
async function move(direction){
 let {surah,ayah}=position();ayah+=direction;
 if(ayah<1){if(surah===1)return;surah--;ayah=quran.surahs[surah-1].verses.length;}
 if(ayah>quran.surahs[surah-1].verses.length){if(surah===114)return;surah++;ayah=1;}
 await jump(surah,ayah);
}
async function complete(repeat){
 if(busy)return;busy=true;
 try{
  const s=chapter(),v=verse(),key=verseKey(),id=`event:${today()}:${key}${repeat?':'+crypto.randomUUID():''}`;
  const items=[];
  if(!record(id))items.push({id,kind:'event',data:{verse:key,day:today(),goal:goal(),letters:countLetters(v.arabic)}});
  let surah=s.id,ayah=v.id;
  if(!repeat){if(ayah<s.verses.length)ayah++;else if(surah<114){surah++;ayah=1;}}
  items.push({id:'position',kind:'position',data:{surah,ayah}});
  await store.putMany(items);await refresh(false);queueSync();
  if(repeat)toast('Another reading recorded.');else if(s.id===114&&v.id===6)toast('You reached the end of the Quran. May your reading be accepted.');
 }catch(e){toast('Could not save your reading. Please keep the app open and try again.');}
 finally{busy=false;render();window.scrollTo(0,0);}
}
function openNote(){
 const key=verseKey(),dialog=$('#note-dialog'),field=$('#note-text');
 $('#note-reference').textContent=`${chapter().englishName} · ${key}`;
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
 const close=async e=>{e.preventDefault();if(await flush()){dialog.close();render();}};
 dialog.querySelector('form').onsubmit=close;dialog.oncancel=close;
 dialog.showModal();field.focus();
}
async function enableReminder(){
 if(!config.vapidPublicKey){toast('Set up the free reminder service first. See the deployment guide.');return;}
 if(!status.user){toast('Sign in to your owner account before enabling reminders.');return;}
 if(!('serviceWorker'in navigator)||!('PushManager'in window)){toast('Install Tilawah on your Home Screen to enable reminders on a supported device.');return;}
 try{
  const permission=await Notification.requestPermission();if(permission!=='granted'){toast('Notifications stay off. You can change this in phone settings.');return;}
  const registration=await navigator.serviceWorker.ready;
  const {getMessaging,getToken}=await import('firebase/messaging');
  const token=await getToken(getMessaging(),{vapidKey:config.vapidPublicKey,serviceWorkerRegistration:registration});
  const saved=await save('reminder','reminder',{enabled:true,time:$('#reminder-time').value||'20:00',timezone:settings().timezone,token});
  if(saved)toast('Reminder saved. Delivery starts after cloud sync.');
 }catch(e){toast('Could not enable reminders: '+e.message);}
}
async function offlineStatus(){
 if(!('caches'in window))return;
 const cached=await caches.match(base+'data/quran.json');const el=$('#offline-status');
 if(el)el.textContent=cached?'Quran downloaded · ready for offline reading.':'Keep the app open for its first offline download.';
}
async function start(){
 try{
  const response=await fetch(base+'data/quran.json');if(!response.ok)throw new Error('Quran download failed');quran=await response.json();
  if(quran.surahs?.length!==114)throw new Error('Quran data is incomplete');
  try{const c=await fetch(base+'config.json',{cache:'no-store'});if(c.ok)config=await c.json();}catch{}
  store=await createStore();records=(await store.getAll()).filter(r=>validRecord(r,quran));
  if(!record('local-defaults')){await store.putRecord('local-defaults','local',{timezone:defaults.timezone});records=(await store.getAll()).filter(r=>validRecord(r,quran));}
  defaults.timezone=record('local-defaults').data.timezone;render();
  try{cloud=await connectCloud(config,store,updateStatus,async()=>{await refresh(!$('#note-dialog')?.open);},r=>validRecord(r,quran));}
  catch{cloud=await connectCloud({},store,updateStatus,async()=>{});updateStatus({mode:'pending',message:'Saved here · cloud setup unavailable'});}
  if('serviceWorker'in navigator&&!import.meta.env.DEV){
   try{await navigator.serviceWorker.register(base+'sw.js',{scope:base});}catch{toast('Offline download unavailable. Your reading progress is still saved here.');}
   navigator.serviceWorker.addEventListener('message',()=>void offlineStatus());
  }
  setInterval(()=>{if(document.visibilityState==='visible'&&!$('#note-dialog')?.open){void refresh();void cloud?.sync();}},60000);
 }catch(error){$('#app').innerHTML=`<main class="loading"><h1>Let’s try again.</h1><p>Tilawah couldn’t open its reading data or storage.</p><p>${esc(error.message)}</p><button onclick="location.reload()">Reload</button></main>`;}
}
void start();
