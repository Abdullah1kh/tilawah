// Invalid restored records remain in storage for recovery, but never reach the UI.
export function validRecord(r,quran){
 try{
  if(!r||typeof r.id!=='string'||!Number.isFinite(r.updatedAt)||!r.data)return false;
  const d=r.data,verse=v=>{const [s,a]=String(v).split(':').map(Number);return Number.isInteger(s)&&Number.isInteger(a)&&!!quran.surahs[s-1]?.verses[a-1];};
  const zone=z=>{new Intl.DateTimeFormat('en',{timeZone:z}).format();return typeof z==='string';};
  const goal=n=>Number.isInteger(n)&&n>=1&&n<=500;
  const day=d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&new Date(d+'T12:00:00Z').toISOString().slice(0,10)===d;
  switch(r.kind){
   case 'event':return verse(d.verse)&&day(d.day)&&goal(d.goal)&&Number.isInteger(d.letters)&&d.letters>=0&&d.letters<20000;
   case 'note':return verse(d.verse)&&typeof d.text==='string'&&d.text.length<=10000;
   case 'bookmark':return verse(d.verse)&&typeof d.active==='boolean';
   case 'position':return verse(`${d.surah}:${d.ayah}`);
   case 'settings':return zone(d.timezone)&&goal(d.goal)&&goal(d.previousGoal)&&day(d.goalEffective)&&['light','dark','auto'].includes(d.theme)&&[30,36,44].includes(d.fontSize);
   case 'reminder':return zone(d.timezone)&&typeof d.enabled==='boolean'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(d.time)&&typeof d.token==='string';
   case 'local':return r.id!=='local-defaults'||zone(d.timezone);
   default:return false;
  }
 }catch{return false;}
}
