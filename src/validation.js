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
   case 'settings':return (d.script===undefined||['indopak','paktype','uthmani'].includes(d.script))&&[d.quranRoman,d.duaRoman].every(mode=>mode===undefined||['simple','plain','words','off'].includes(mode))&&(d.hijriOffset===undefined||[-2,-1,0,1,2].includes(d.hijriOffset))&&zone(d.timezone)&&goal(d.goal)&&goal(d.previousGoal)&&day(d.goalEffective)&&['light','dark','auto'].includes(d.theme)&&[30,36,44].includes(d.fontSize);
   case 'reminder':return zone(d.timezone)&&typeof d.enabled==='boolean'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(d.time)&&typeof d.token==='string';
   case 'local':
    if(typeof d!=='object'||Array.isArray(d))return false;
    if(r.id==='local-defaults')return zone(d.timezone);
    if(r.id==='coords')return Number.isFinite(d.lat)&&Math.abs(d.lat)<=90&&Number.isFinite(d.lng)&&Math.abs(d.lng)<=180;
    if(r.id==='sync')return d.off===true||(typeof d.key==='string'&&/^[A-Z2-7]{24}$/.test(d.key));
    const validCollection=c=>c&&typeof c.id==='string'&&Array.isArray(c.items)&&c.items.every(i=>i&&typeof i.id==='string'&&(i.repeat===undefined||Number.isInteger(i.repeat)&&i.repeat>=1&&i.repeat<=1000));
    const safeId=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(id)&&!['__proto__','constructor','prototype'].includes(id);
    if(r.id.startsWith('dhikr-action:'))return safeId(d.set)&&(d.item===undefined||safeId(d.item));
    if(r.id.startsWith('dhikr-collection:'))return d.removed===true||(validCollection(d.collection)&&r.id==='dhikr-collection:'+d.collection.id);
    if(r.id==='dhikr-library')return Array.isArray(d.library?.collections)&&d.library.collections.every(validCollection);
    if(r.id.startsWith('time:'))return Number.isSafeInteger(d.seconds)&&d.seconds>=0;
    return true;
   default:return false;
  }
 }catch{return false;}
}
