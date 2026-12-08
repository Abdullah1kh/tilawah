import './style.css';
import '@phosphor-icons/web/regular';
import {createStore} from './store.js';
import {dayKey,shiftDay,summarize,splitBismillah,escapeHtml as esc} from './core.js';
import {validRecord} from './validation.js';
import juzStarts from './juz.json';
import azkar from './azkar.json';
import {tabIcons} from './tab-icons.js';
import {suggestedSet,countDhikr,doneCount,shownSet} from './azkar.js';
import {nextMilestone,milestone,hasanatOf,hasanatOn,readAyah,step,quranProgress} from './reading.js';
import {loadIndopak,loadTranslit} from './texts.js';

const base=import.meta.env.BASE_URL;
const $=s=>document.querySelector(s), icon=(name)=>`<i class="ph ph-${name}" aria-hidden="true"></i>`;
// Glyph coordinates are y-up from the font baseline (ascent 960), hence the flip.
const tabIcon=(name,active)=>`<svg class="tab-icon" viewBox="0 0 1024 1024" aria-hidden="true"><path transform="matrix(1 0 0 -1 0 960)" d="${tabIcons[name][active?'fill':'regular']}"/></svg>`;
let store,quran,records=[],config={},cloud,view='today',status={message:'Saved on this device'},busy=false,noticeTimer,syncTimer,azkarSet=null,azkarDay=null,choosing=null;
let pickTab='surah',pickSurah=1,offsets=[],indopakText=null,translitText=null,session=null,ticker;
const defaults={goal:5,previousGoal:5,goalEffective:'0000-01-01',timezone:Intl.DateTimeFormat().resolvedOptions().timeZone,theme:'light',fontSize:36,script:'indopak',translit:true};
const record=id=>records.find(r=>r.id===id);
const settings=()=>({...defaults,...record('settings')?.data});
const today=()=>dayKey(new Date(),settings().timezone);
const stats=()=>summarize(records,today());
const goal=()=>stats().days[today()]?.goal||(today()<settings().goalEffective?settings().previousGoal:settings().goal);
const todayCount=()=>stats().days[today()]?.count||0;
const REMINDER_URL=import.meta.env.VITE_REMINDER_URL,VAPID_KEY=import.meta.env.VITE_VAPID_PUBLIC_KEY;
const reminders=()=>{const d=record('reminders')?.data;return d?.id?d:null;};
const position=()=>record('position')?.data||{surah:1,ayah:1};
const juzOf=(s,a)=>juzStarts.findLast(j=>j.surah<s||(j.surah===s&&j.ayah<=a)).id;
const place=({surah,ayah})=>`${quran.surahs[surah-1].englishName} ${surah}:${ayah}`;
const seconds=day=>Number(record(`time:${day}`)?.data?.seconds)||0;
const allSeconds=()=>records.filter(r=>r.id.startsWith('time:')).reduce((n,r)=>n+(Number(r.data.seconds)||0),0);
const clock=t=>`${Math.floor(t/60)}:${String(t%60).padStart(2,'0')}`;
const duration=t=>t<60?`${t} sec`:t<3600?`${Math.round(t/60)} min`:`${Math.floor(t/3600)} h ${Math.round(t%3600/60)} min`;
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
 const navigation=[['today','house','Today'],['quran','book-open','Quran'],['azkar','hands-praying','Dhikr'],['profile','user-circle','Profile']];
 const tab=view==='settings'?'profile':view==='read'?'quran':view,reading=view==='read';
 $('#app').innerHTML=`<aside class="sidebar"><a href="#today" class="brand" aria-label="Tilawah home"><img src="${base}icon.svg" alt=""/><span>Tilawah<small>YOUR DAILY CONNECTION</small></span></a><nav aria-label="Main navigation">${navigation.map(([id,i,label])=>`<button data-view="${id}" class="nav-item ${tab===id?'active':''}" ${tab===id?'aria-current="page"':''}>${tabIcon(i,tab===id)}<span>${label}</span></button>`).join('')}</nav><div class="sidebar-footer"><button data-view="settings" class="nav-item ${view==='settings'?'active':''}">${icon('sliders-horizontal')}<span>Settings & help</span></button></div></aside>
 <div class="workspace ${reading?'reading':''}">${reading?'':`<header class="topbar"><a href="#today" class="mobile-brand"><img src="${base}icon.svg" alt=""/>Tilawah</a><span class="desktop-kicker"></span><div class="top-actions"><span class="save-dot" aria-hidden="true"></span><span id="sync-status" class="sync-status">${esc(status.message)}</span><button class="icon-button" data-view="settings" aria-label="Settings">${icon('sliders-horizontal')}</button></div></header>`}<main id="main" tabindex="-1">${view==='today'?todayPage():reading?readerPage():view==='quran'?quranPage():view==='azkar'?azkarPage():view==='profile'?profilePage():preferences()}</main>${reading?'':'<footer class="attribution">Arabic: <a href="https://tanzil.net" target="_blank" rel="noopener">Tanzil</a> and <a href="https://quran.com" target="_blank" rel="noopener">Quran.com</a> (Indo-Pak, transliteration) · Translation by <a href="https://www.clearquran.com" target="_blank" rel="noopener">Talal Itani, ClearQuran.com</a></footer>'}</div>
 ${reading?'':`<nav class="mobile-nav" aria-label="Mobile navigation">${navigation.map(([id,i,label])=>`<button data-view="${id}" ${tab===id?'aria-current="page"':''} class="${tab===id?'active':''}">${tabIcon(i,tab===id)}<span>${label}</span></button>`).join('')}</nav>`}<dialog id="move-dialog" aria-labelledby="move-heading"></dialog>`;
 bind();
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
function openAzkar(id){if(view==='read')endSession();if(id&&!azkar.sets.some(s=>s.id===id))id=null;azkarSet=id;choosing=null;view='azkar';render();window.scrollTo(0,0);}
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
function weekStrip(st,days){
 return `<div class="calendar ${days===7?'week':''}">${Array.from({length:days},(_,i)=>shiftDay(today(),i-days+1)).map(d=>{const a=st.days[d],done=a&&a.count>=a.goal;return `<div class="calendar-day ${done?'complete':a?'partial':''} ${d===today()?'today':''}" title="${d}: ${a?.count||0} ayahs"><span>${new Date(d+'T12:00:00Z').toLocaleDateString('en',{weekday:'short',timeZone:'UTC'}).slice(0,1)}</span><strong>${Number(d.slice(-2))}</strong><small>${done?'✓':a?.count||'·'}</small></div>`;}).join('')}</div>`;
}
function continueCard(){
 const p=position(),s=quran.surahs[p.surah-1],fresh=!records.some(r=>r.kind==='event'),pct=Math.round(quranProgress(quran,p)*1000)/10;
 return `<section class="continue-card"><span class="eyebrow">${fresh?'START READING':'CONTINUE WHERE YOU LEFT OFF'}</span><span class="continue-title"><strong>${esc(s.englishName)}</strong><span class="surah-row-arabic" lang="ar" dir="rtl">${esc(s.name)}</span></span><span class="continue-meta">Ayah ${p.ayah} of ${s.verses.length} · Para ${juzOf(p.surah,p.ayah)}</span><div class="mini-bar" aria-hidden="true"><span style="width:${(p.ayah-1)/s.verses.length*100}%"></span></div><span class="continue-meta">${pct}% of the Quran</span><div class="continue-actions"><button class="light-button" data-start-reading>${icon('play')}${fresh?'Start reading':'Continue reading'}</button><button class="ghost-button" data-view="quran">Choose a place</button></div></section>`;
}
function goalPanel(){
 const g=goal(),n=todayCount(),h=hasanatOn(records,today());
 return `<section class="panel"><div class="section-heading"><h2>Today’s goal</h2><span class="muted"><strong>${n}</strong> / ${g} ayahs</span></div><div class="goal-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${g}" aria-valuenow="${Math.min(n,g)}" aria-label="Today’s goal"><span style="width:${Math.min(100,n/g*100)}%"></span></div><p class="muted">${n>=g?'Goal complete. May it be accepted.':n?`${g-n} more to reach today’s goal.`:'A few ayahs is enough to begin.'} ${h?`· <strong>${h.toLocaleString()}</strong> hasanat today`:''}</p></section>`;
}
function todayPage(){
 const st=stats(),date=new Date(today()+'T12:00:00Z').toLocaleDateString('en',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'});
 return `<section class="page-wrap today"><p class="eyebrow">${esc(date.toUpperCase())}</p><h1>Assalamu alaikum.</h1>${continueCard()}
 ${(()=>{const z=mine(currentSet()),d=doneCount(azkarCounts(),z);if(!z.items.length)return '';return `<button class="panel azkar-card" data-azkar="${z.id}"><span class="surah-number">${icon(setIcons[z.id])}</span><span class="surah-row-title"><strong>${esc(z.title)}</strong><small>${d===z.items.length?'Complete today':`${d} of ${z.items.length} done`}</small></span>${icon('arrow-right')}</button>`;})()}
 ${goalPanel()}
 <section class="panel"><div class="section-heading"><h2>This week</h2><span class="muted">${icon('flame')} ${st.streak} day streak</span></div>${weekStrip(st,7)}<button class="text-link" data-view="profile">Your profile ${icon('arrow-right')}</button></section></section>`;
}
function quranPage(){
 const s=quran.surahs[pickSurah-1],tabs=[['surah','Surah'],['para','Para'],['ayah','Ayah']];
 return `<section class="page-wrap"><h1>Quran</h1>${continueCard()}
 <div class="tabs" role="tablist" aria-label="Choose where to read">${tabs.map(([id,label])=>`<button type="button" role="tab" aria-selected="${pickTab===id}" data-pick="${id}" class="${pickTab===id?'active':''}">${label}</button>`).join('')}</div>
 ${pickTab==='surah'?`<label class="search-field">${icon('magnifying-glass')}<input id="surah-search" placeholder="Search surahs" aria-label="Search surahs"/></label><div class="surah-list">${quran.surahs.map(x=>`<button class="surah-row" data-place="${x.id}:1" data-find="${esc(`${x.id} ${x.englishName} ${x.meaning} ${x.name}`.toLowerCase())}"><span class="surah-number">${x.id}</span><span class="surah-row-title"><strong>${esc(x.englishName)}</strong><small>${esc(x.meaning||'')} · ${x.verses.length} ayahs</small></span><span class="surah-row-arabic" lang="ar" dir="rtl">${esc(x.name)}</span></button>`).join('')}</div>`
 :pickTab==='para'?`<div class="surah-list">${juzStarts.map(j=>`<button class="surah-row" data-place="${j.surah}:${j.ayah}"><span class="surah-number">${j.id}</span><span class="surah-row-title"><strong>Para ${j.id}</strong><small>Begins ${esc(quran.surahs[j.surah-1].englishName)} ${j.surah}:${j.ayah}</small></span></button>`).join('')}</div>`
 :`<label class="setting-row"><span>Surah</span><select id="ayah-surah">${quran.surahs.map(x=>`<option value="${x.id}" ${x.id===pickSurah?'selected':''}>${x.id}. ${esc(x.englishName)}</option>`).join('')}</select></label><div class="ayah-grid">${s.verses.map((_,i)=>`<button data-place="${s.id}:${i+1}" aria-label="Ayah ${i+1}">${i+1}</button>`).join('')}</div>`}
 </section>`;
}
function readerPage(){
 const p=position(),s=quran.surahs[p.surah-1],v=s.verses[p.ayah-1],key=`${p.surah}:${p.ayah}`,set=settings(),g=goal(),n=todayCount(),t=elapsed();
 const indo=set.script==='indopak'&&indopakText?.get(key),tl=set.translit&&translitText?.[offsets[p.surah-1]+p.ayah-1];
 const counted=records.some(r=>r.id===`event:${today()}:${key}`),now=Date.now(),b=session?.banner?.until>now&&session.banner,f=session?.flash?.until>now&&session.flash;
 return `<div class="read-top"><button id="read-done" class="done-button">${icon('x')}<span>Done</span></button><div class="timer" role="timer" aria-label="Reading time"><strong id="timer">${clock(t)}</strong><small id="next-milestone">Next: ${Math.round(nextMilestone(t)/60)} min</small></div><div class="goal-chip"><strong>${n}</strong> / ${g}</div></div>
 <div class="goal-line" aria-hidden="true"><span style="width:${Math.min(100,n/g*100)}%"></span></div>
 <div id="milestone" class="milestone" role="status" aria-live="polite" ${b?'':'hidden'}>${b?`${icon(b.icon)}<span><strong>${esc(b.text)}</strong><small>${esc(b.sub)}</small></span>`:''}</div>
 <article class="ayah-view"><p class="eyebrow">${esc(s.englishName)} · ${key} · Para ${juzOf(p.surah,p.ayah)}</p>${p.ayah===1&&s.bismillah?`<p class="bismillah" lang="ar" dir="rtl">${esc(s.bismillah)}</p>`:''}
 <p class="arabic ${indo?'indopak':''}" lang="ar" dir="rtl">${esc(indo||v.arabic)}</p>${tl?`<p class="translit">${esc(tl)}</p>`:''}<p class="translation">${esc(v.english)}</p>
 <p class="ayah-worth">${counted?`${icon('check-circle')}Counted today`:`${icon('sparkle')}About ${hasanatOf(v).toLocaleString()} hasanat`}</p>${f?`<p class="flash">${esc(f.text)}</p>`:''}</article>
 <div class="read-actions"><button id="read-prev" class="secondary" aria-label="Previous ayah">${icon('arrow-left')}</button><button id="read-next" class="primary">Next ayah ${icon('arrow-right')}</button></div>`;
}
function profilePage(){
 const st=stats(),p=position(),pct=Math.round(quranProgress(quran,p)*1000)/10;
 return `<section class="page-wrap profile"><div class="section-heading"><h1>Profile</h1><button class="secondary choose" data-view="settings">${icon('sliders-horizontal')}Settings</button></div>
 <div class="journey-hero"><div><span class="eyebrow">TOTAL HASANAT</span><strong>${st.hasanat.toLocaleString()}</strong><p>+${hasanatOn(records,today()).toLocaleString()} today · estimate, see below</p></div>${icon('sparkle')}</div>
 <div class="stat-grid"><div><strong>${st.streak}</strong><span>Day streak</span></div><div><strong>${st.best}</strong><span>Best streak</span></div><div><strong>${todayCount()}<small> / ${goal()}</small></strong><span>Ayahs today</span></div><div><strong>${st.total.toLocaleString()}</strong><span>Ayahs read</span></div><div><strong>${duration(seconds(today()))}</strong><span>Read today</span></div><div><strong>${duration(allSeconds())}</strong><span>Read in total</span></div></div>
 <section class="panel"><div class="section-heading"><h2>Quran progress</h2><span class="muted">${pct}%</span></div><div class="goal-bar"><span style="width:${pct}%"></span></div><p class="muted">Your place: ${esc(place(p))} · Para ${juzOf(p.surah,p.ayah)}</p></section>
 <section class="panel"><div class="section-heading"><h2>Last 28 days</h2><span class="muted">${esc(settings().timezone)}</span></div>${weekStrip(st,28)}<p class="muted">A filled day means you reached that day’s goal.</p></section>
 <details class="panel"><summary>How hasanat are counted</summary><p>The Prophet ﷺ said: “Whoever recites a letter from the Book of Allah will have a good deed for it, and a good deed is multiplied by ten. I do not say Alif-Lam-Mim is a letter; rather Alif is a letter, Lam is a letter and Mim is a letter.” (<a href="https://sunnah.com/tirmidhi:2910" target="_blank" rel="noopener">Jami‘ at-Tirmidhi 2910</a>, graded hasan sahih by at-Tirmidhi.)</p><p>Like Quranly and similar apps, Tilawah counts ten for each Arabic letter of every ayah you finish with <strong>Next ayah</strong>, the way الٓمٓ counts as three. Letters are counted on the standard Uthmani text whichever script you read in. Vowel marks, small signs and ayah numbers are not letters. An ayah counts once per day, and the ayah on screen when you tap Done is not counted. Dhikr is not added.</p><p>Ten is the minimum promised; Allah multiplies for whom He wills. This is an encouragement, not a measure of your reward, which only Allah knows.</p><p>Your streak continues each day you reach your goal, until midnight in your timezone.</p></details></section>`;
}
function preferences(){
 const set=settings(),ready=!!config.firebase?.apiKey;
 return `<section class="page-wrap settings"><button class="text-link back" data-view="profile">${icon('arrow-left')}Profile</button><h1>Settings</h1><section class="panel"><h2>Your reading</h2><div class="setting-row goal-row"><span>Daily goal<small>Ayahs to read each day.</small></span><div class="chips">${[3,5,10,15,20].map(n=>`<button class="chip ${set.goal===n?'on':''}" data-goal="${n}" aria-pressed="${set.goal===n}">${n}</button>`).join('')}<input id="daily-goal" type="number" min="1" max="500" value="${set.goal}" aria-label="Custom daily goal"/></div></div><label class="setting-row"><span>Arabic script</span><select id="script"><option value="indopak" ${set.script==='indopak'?'selected':''}>Indo-Pak</option><option value="uthmani" ${set.script==='uthmani'?'selected':''}>Uthmani</option></select></label><label class="setting-row"><span>Transliteration<small>Arabic sounds in English letters.</small></span><select id="translit"><option value="on" ${set.translit?'selected':''}>Show</option><option value="off" ${set.translit?'':'selected'}>Hide</option></select></label><label class="setting-row"><span>Arabic text size</span><select id="font-size"><option value="30" ${set.fontSize===30?'selected':''}>Comfortable</option><option value="36" ${set.fontSize===36?'selected':''}>Large</option><option value="44" ${set.fontSize===44?'selected':''}>Extra large</option></select></label><label class="setting-row"><span>Appearance</span><select id="theme"><option value="light" ${set.theme==='light'?'selected':''}>Paper</option><option value="dark" ${set.theme==='dark'?'selected':''}>Night</option></select></label><label class="setting-row"><span>Reading timezone<small>Used for streaks and reminders.</small></span><select id="timezone">${[...new Set([set.timezone,Intl.DateTimeFormat().resolvedOptions().timeZone,...Intl.supportedValuesOf('timeZone')])].map(z=>`<option ${z===set.timezone?'selected':''}>${esc(z)}</option>`).join('')}</select></label></section>
 ${ready?`<section class="panel"><h2>Safe with you.</h2><p id="account-status">${esc(status.message)}</p><p class="muted">Your reading saves automatically on this device. Sign in once to keep a private cloud copy.</p>${status.user?'<button id="sign-out" class="secondary">Sign out</button>':`<button id="sign-in" class="primary">${icon('cloud')}Sign in with Google</button>`}${!ready?'<p class="setup-note">Cloud sync is not configured on this installation yet. Reading and local saving work now. The repository’s setup guide connects your own free Firebase project.</p>':''}${status.uid?`<p class="setup-note">Account UID for owner setup: <code>${esc(status.uid)}</code>. No data has been shared with this account.</p>`:''}<p id="offline-status" class="muted"></p></section>`:`<section class="panel"><h2>Your progress</h2><p>Saved automatically on this phone. No account or sign-in is needed.</p><p class="muted">It stays through closing the app, locking and restarting your phone. It is lost only if you delete Tilawah from your Home Screen or clear Safari’s website data.</p><p id="offline-status" class="muted"></p></section>`}
 <section class="panel"><h2>Reminders</h2><p class="muted">A notification 20 minutes after each adhan for your after-salah dhikr, and one at bedtime for the before-sleep dhikr. Prayer times come from your location (Karachi method, Hanafi Asr).</p><label class="setting-row"><span>Bedtime</span><input id="bedtime" type="time" value="${esc(reminders()?.bedtime||'22:30')}"/></label><button id="enable-reminders" class="primary">${icon('bell')}${reminders()?'Update location & bedtime':'Turn on reminders'}</button>${reminders()?`<p><button id="test-reminder" class="secondary">${icon('paper-plane-tilt')}Send a test</button> <button id="disable-reminders" class="text-button">Turn off</button></p>`:''}${!REMINDER_URL?'<p class="setup-note">The free reminder service is not connected to this installation yet.</p>':''}</section>
 <section class="panel"><h2>Keep Tilawah close.</h2><h3>Install on iPhone</h3><p>Open this address in Safari. Tap <strong>Share → Add to Home Screen → Add</strong>, then open the Tilawah icon. Let the first download finish before going offline.</p>${config.edition==='private'?'':'<h3>Install on Android</h3><p>Open in Chrome. Tap the browser menu → <strong>Add to Home screen</strong> or <strong>Install app</strong>, then confirm.</p>'}<button id="persist" class="secondary">${icon('device-mobile')}Protect offline storage</button><p class="muted">Normal locking, closing and restarting preserve saved data. Clearing website data removes the phone copy; signed-in users can restore synced progress.</p></section><details class="panel"><summary>About Tilawah & content credits</summary><p>Tilawah · تلاوة — Your daily connection with the Quran.</p><p>Free and open source, shared in the spirit of sadaqah jariyah. No ads, tracking, subscriptions or social feeds. Your notes remain private to your configured account.</p><p>Arabic text from <a href="https://tanzil.net">Tanzil</a>, unchanged. Translation by <a href="https://www.clearquran.com">Talal Itani, ClearQuran.com</a>, unchanged. Dataset compiled by <a href="https://github.com/risan/quran-json">Risan Bagja</a>. Amiri Quran font by Khaled Hosny.</p><p><a href="${base}data/LICENSE.txt">Full content licences</a>. App code: MIT. No affiliation with Quranly.</p></details></section>`;
}
function go(next){
 if(view==='read'&&next!=='read')endSession();
 if(next==='azkar'){azkarSet=null;choosing=null;}
 view=next;render();window.scrollTo(0,0);
}
function bind(){
 document.querySelectorAll('[data-view]').forEach(el=>el.onclick=()=>go(el.dataset.view));
 document.querySelectorAll('a[href="#today"]').forEach(el=>el.onclick=e=>{e.preventDefault();go('today');});
 document.querySelectorAll('[data-start-reading]').forEach(el=>el.onclick=startSession);
 document.querySelectorAll('[data-place]').forEach(el=>el.onclick=()=>choosePlace(...el.dataset.place.split(':').map(Number)));
 document.querySelectorAll('[data-pick]').forEach(el=>el.onclick=()=>{pickTab=el.dataset.pick;render();});
 $('#ayah-surah')?.addEventListener('change',e=>{pickSurah=Number(e.target.value);render();});
 $('#surah-search')?.addEventListener('input',e=>{const q=e.target.value.trim().toLowerCase();document.querySelectorAll('[data-find]').forEach(el=>el.hidden=!el.dataset.find.includes(q));});
 $('#read-next')?.addEventListener('click',nextAyah);
 $('#read-prev')?.addEventListener('click',async()=>{if(await save('position','position',step(quran,position(),-1),false)){render();window.scrollTo(0,0);}});
 $('#read-done')?.addEventListener('click',()=>go('today'));
 document.querySelectorAll('[data-azkar]').forEach(el=>el.onclick=()=>openAzkar(el.dataset.azkar));
 $('[data-azkar-list]')?.addEventListener('click',()=>openAzkar(null));
 document.querySelectorAll('[data-dhikr]').forEach(li=>li.onclick=()=>tapDhikr(li));
 $('#choose-dhikr')?.addEventListener('click',async()=>{if(choosing){choosing=null;await refresh(false);}else choosing=structuredClone(hiddenDhikr());render();window.scrollTo(0,0);});
 $('#azkar-reset')?.addEventListener('click',()=>{delete azkarCounts()[azkarSet];void saveAzkar();render();window.scrollTo(0,0);});
 document.querySelectorAll('[data-goal]').forEach(el=>el.onclick=()=>setGoal(Number(el.dataset.goal)));
 $('#daily-goal')?.addEventListener('change',e=>setGoal(Number(e.target.value)));
 for(const [id,key,parse] of [['theme','theme',String],['font-size','fontSize',Number],['script','script',String],['translit','translit',v=>v==='on']])$('#'+id)?.addEventListener('change',e=>void save('settings','settings',{...settings(),[key]:parse(e.target.value)}));
 $('#timezone')?.addEventListener('change',async e=>{const timezone=e.target.value;try{const items=[{id:'settings',kind:'settings',data:{...settings(),timezone}}];if(record('reminder'))items.push({id:'reminder',kind:'reminder',data:{...record('reminder').data,timezone}});await store.putMany(items);await refresh();queueSync();}catch{toast('Could not save timezone. Please try again.');}});
 $('#sign-in')?.addEventListener('click',async()=>{try{await cloud.login();render();}catch(e){toast(e.code==='auth/popup-closed-by-user'?'Sign-in cancelled. Your reading is saved here.':e.message);}});
 $('#sign-out')?.addEventListener('click',async()=>{await cloud.logout();render();});
 $('#persist')?.addEventListener('click',async()=>{const granted=await navigator.storage?.persist?.();toast(granted?'Persistent storage enabled.':'Your browser manages storage automatically. Cloud sync remains your recovery copy.');});
 $('#enable-reminders')?.addEventListener('click',enableReminders);
 $('#test-reminder')?.addEventListener('click',()=>reminderCall('/test').then(()=>toast('Test sent. It should arrive in a few seconds.'),e=>toast('Test failed: '+e.message)));
 $('#disable-reminders')?.addEventListener('click',async()=>{try{await reminderCall('/unsubscribe');await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription().then(x=>x?.unsubscribe());await save('reminders','local',{off:true});toast('Reminders are off.');}catch(e){toast('Could not turn off reminders: '+e.message);}});
 if(view==='settings')void offlineStatus();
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
function startSession(){
 session={start:Date.now(),carried:0,saved:0,nextAt:60};
 clearInterval(ticker);ticker=setInterval(tick,1000);
 if(settings().script==='indopak'&&!indopakText)loadIndopak().then(m=>{indopakText=m;if(view==='read')render();},()=>toast('The Indo-Pak script needs internet the first time. Showing the standard script for now.'));
 if(settings().translit&&!translitText)loadTranslit().then(t=>{translitText=t;if(view==='read')render();},()=>{});
 go('read');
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
function saveTime(){const t=elapsed(),add=t-session.saved;if(add<=0)return;session.saved=t;void save(`time:${today()}`,'local',{seconds:seconds(today())+add},false);}
function endSession(){if(!session)return;pause();clearInterval(ticker);session=null;}
document.addEventListener('visibilitychange',()=>{if(!session)return;if(document.visibilityState==='hidden')pause();else{session.start=Date.now();}});
async function nextAyah(){
 if(busy)return;busy=true;
 try{
  const g=goal(),before=todayCount(),p=position(),{event,next}=readAyah(quran,p,today(),g,records);
  await store.putMany([...(event?[event]:[]),{id:'position',kind:'position',data:next}]);await refresh(false);queueSync();
  const after=todayCount(),now=Date.now();
  session.flash={text:event?`+${(event.data.letters*10).toLocaleString()} hasanat`:'Already counted today',until:now+1800};
  if(before<g&&after>=g)session.banner={icon:'confetti',text:`Daily goal complete: ${after} of ${g} ayahs. MashaAllah!`,sub:'Keep reading, or tap Done to finish.',until:now+7000};
  else if(event&&after<g)session.banner=session.banner?.until>now?session.banner:null;
  if(next.surah===p.surah&&next.ayah===p.ayah)session.banner={icon:'flag-checkered',text:'You reached the end of the Quran.',sub:'May Allah accept it. Choose a place to begin again.',until:now+9000};
 }catch{toast('Could not save your reading. Please keep the app open and try again.');}
 finally{busy=false;render();window.scrollTo(0,0);}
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
  offsets=quran.surahs.reduce((o,s,i)=>[...o,i?o[i-1]+quran.surahs[i-1].verses.length:0],[]);
  try{const c=await fetch(base+'config.json',{cache:'no-store'});if(c.ok)config=await c.json();}catch{}
  store=await createStore();records=(await store.getAll()).filter(r=>validRecord(r,quran));
  if(!record('local-defaults')){await store.putRecord('local-defaults','local',{timezone:defaults.timezone});records=(await store.getAll()).filter(r=>validRecord(r,quran));}
  defaults.timezone=record('local-defaults').data.timezone;render();
  const fromNotification=new URLSearchParams(location.hash.slice(1)).get('azkar');if(fromNotification){history.replaceState(null,'',location.pathname);openAzkar(fromNotification);}
  // Firebase is ~500 KB; load it only on installations that configured cloud sync.
  const localOnly={login:()=>Promise.reject(new Error('Cloud sync is not set up on this installation.')),sync:async()=>{},logout:async()=>{}};
  try{cloud=config.firebase?.apiKey?await (await import('./cloud.js')).connectCloud(config,store,updateStatus,async()=>{await refresh(view!=='read'&&!document.querySelector('dialog[open]'));},r=>validRecord(r,quran)):localOnly;if(cloud===localOnly)updateStatus({mode:'local',message:'Saved on this phone'});}
  catch{cloud=localOnly;updateStatus({mode:'pending',message:'Saved here · cloud setup unavailable'});}
  if('serviceWorker'in navigator&&!import.meta.env.DEV){
   try{await navigator.serviceWorker.register(base+'sw.js',{scope:base});}catch{toast('Offline download unavailable. Your reading progress is still saved here.');}
   navigator.serviceWorker.addEventListener('message',e=>{if(e.data?.azkar)openAzkar(e.data.azkar);else void offlineStatus();});
  }
  setInterval(()=>{if(document.visibilityState==='visible'&&!document.querySelector('dialog[open]')){void refresh(view!=='read');void cloud?.sync();}},60000);
 }catch(error){$('#app').innerHTML=`<main class="loading"><h1>Let’s try again.</h1><p>Tilawah couldn’t open its reading data or storage.</p><p>${esc(error.message)}</p><button onclick="location.reload()">Reload</button></main>`;}
}
void start();
