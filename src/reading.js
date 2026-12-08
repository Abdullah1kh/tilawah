import {countLetters} from './core.js';

// Reading-timer milestones in seconds: 1, 2, 3, 5, 7, 10 minutes, then every 5 minutes.
const FIRST=[60,120,180,300,420,600];
export const nextMilestone=seconds=>FIRST.find(m=>m>seconds)??(Math.floor(seconds/300)+1)*300;
export function milestone(minutes){
 const stages={1:['egg','1 minute. A beautiful start.'],2:['egg','2 minutes. Keep going.'],3:['egg-crack','3 minutes. Something is hatching.'],5:['egg-crack','5 minutes. You are building a habit.'],7:['bird','7 minutes. Your reading has hatched!'],10:['bird','10 minutes. MashaAllah, a full session.']};
 const [icon,text]=stages[minutes]||['bird',`${minutes} minutes. Keep flying.`];
 return {icon,text,next:Math.round(nextMilestone(minutes*60)/60)};
}

export const hasanatOf=verse=>countLetters(verse.arabic)*10;
export const hasanatOn=(records,day)=>records.filter(r=>r.kind==='event'&&r.data.day===day).reduce((sum,r)=>sum+r.data.letters*10,0);

// "Next" counts the ayah on screen (once per day) and moves on; closing never counts the ayah on screen.
export function readAyah(quran,{surah,ayah},day,goal,records){
 const s=quran.surahs[surah-1],v=s.verses[ayah-1],verse=`${surah}:${ayah}`,id=`event:${day}:${verse}`;
 const fresh=!records.some(r=>r.id===id);
 return {event:fresh?{id,kind:'event',data:{verse,day,goal,letters:countLetters(v.arabic)}}:null,next:step(quran,{surah,ayah},1)};
}
// Neighbouring ayah across surah boundaries; stays put at either end of the Quran.
export function step(quran,{surah,ayah},dir){
 const len=n=>quran.surahs[n-1].verses.length;
 if(dir>0)return ayah<len(surah)?{surah,ayah:ayah+1}:surah<114?{surah:surah+1,ayah:1}:{surah,ayah};
 return ayah>1?{surah,ayah:ayah-1}:surah>1?{surah:surah-1,ayah:len(surah-1)}:{surah,ayah};
}
// Share of the whole Quran before this ayah, 0–1.
export function quranProgress(quran,{surah,ayah}){
 let before=ayah-1,total=0;
 quran.surahs.forEach((s,i)=>{total+=s.verses.length;if(i<surah-1)before+=s.verses.length;});
 return before/total;
}
// Quran.com transliteration uses ASCII stand-ins: AA for ʿayn, a slash for hamza.
export const cleanTransliteration=t=>t.replace(/<[^>]*>/g,'').replace(/AA/g,'ʿ').replace(/\//g,'ʾ');
