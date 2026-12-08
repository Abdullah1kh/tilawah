import {countLetters} from './core.js';

// Credits a confirmed contiguous range in one surah; ayahs already counted that day are skipped.
export function sessionEvents(surah,from,to,day,goal,existing){
 if(![from,to].every(Number.isInteger)||from<1||to<from||to>surah.verses.length)throw new RangeError('Invalid reading range');
 const seen=new Set(existing.map(r=>r.id)),events=[];
 for(const v of surah.verses.slice(from-1,to)){
  const verse=`${surah.id}:${v.id}`,id=`event:${day}:${verse}`;
  if(!seen.has(id))events.push({id,kind:'event',data:{verse,day,goal,letters:countLetters(v.arabic)}});
 }
 return events;
}
