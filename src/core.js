export function dayKey(date = new Date(), timezone = Intl.DateTimeFormat().resolvedOptions().timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', {timeZone: timezone, year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);
  const get = key => parts.find(p=>p.type===key).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}
export function shiftDay(day, amount) {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate()+amount);
  return date.toISOString().slice(0,10);
}
export function countLetters(text) {
  return [...text.normalize('NFC')].filter(c=>/\p{Script=Arabic}/u.test(c)&&/\p{Letter}/u.test(c)&&!/[ـۥۦ]/u.test(c)).length;
}
export function summarize(records, today) {
  const events = [...new Map(records.filter(r=>r.kind==='event').map(r=>[r.id,r])).values()];
  const days = {};
  for (const {data:e} of events.sort((a,b)=>a.updatedAt-b.updatedAt)) {
    const d = days[e.day] ||= {count:0,goal:e.goal,letters:0};
    d.count++; d.letters+=e.letters;
  }
  const {streak,best,graces}=streaks(new Set(Object.keys(days).filter(d=>days[d].count>=days[d].goal)),today);
 return {days,streak,best,graces,total:events.length,hasanat:events.reduce((sum,e)=>sum+e.data.letters*10,0)};
}
// Streaks forgive one missed day in any 7 days, so a single slip does not reset a long run.
export function streaks(done,today){
 const days=[...done].sort();
 if(!days.length)return {streak:0,best:0,graces:[]};
 let run=0,best=0,lastGrace=null,graces=[];
 for(let d=days[0];d<=today;d=shiftDay(d,1)){
  if(done.has(d)){run++;best=Math.max(best,run);continue;}
  if(d===today)break;
  const next=shiftDay(d,1),recovers=done.has(next)||next===today,free=!lastGrace||shiftDay(lastGrace,7)<=d;
  if(run&&recovers&&free){lastGrace=d;graces.push(d);continue;}
  run=0;
 }
 return {streak:run,best,graces};
}

export function mergeRecords(local,remote) {
  const map = new Map(local.map(r=>[r.id,r]));
  for (const r of remote) {
    const old=map.get(r.id);
    if(!old||r.kind==='event'||r.updatedAt>=old.updatedAt) map.set(r.id,{...r,dirty:false});
  }
  return [...map.values()];
}
export function ackRecord(record,version) {return record.updatedAt===version?{...record,dirty:false}:record;}
export function escapeHtml(value) {return String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
const lettersOf=w=>[...w.normalize('NFC')].filter(c=>/\p{Letter}/u.test(c)).join('');
// Tanzil prefixes ayah 1 of every surah except 1 and 9 with the Bismillah, which is not part of that ayah.
// Matched by letters because surahs 95 and 97 write it with an extra shadda.
export function splitBismillah(quran){
 const key=quran.surahs[0].verses[0].arabic.split(' ').map(lettersOf).join(' ');
 for(const s of quran.surahs.slice(1)){
  const v=s.verses[0],words=v.arabic.split(' ');
  if(words.length>4&&words.slice(0,4).map(lettersOf).join(' ')===key){s.bismillah=words.slice(0,4).join(' ');v.arabic=words.slice(4).join(' ');}
 }
 return quran;
}
