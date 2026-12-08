import {shiftDay} from './core.js';

const MONTHS=['Muharram','Safar','Rabi‘ al-Awwal','Rabi‘ al-Thani','Jumada al-Ula','Jumada al-Akhirah','Rajab','Sha‘ban','Ramadan','Shawwal','Dhu al-Qa‘dah','Dhu al-Hijjah'];
// Umm al-Qura calendar; `offset` (−2…+2 days) matches local moon sighting, e.g. Pakistan is often one day behind.
export function hijri(day,offset=0){
 const parts=new Intl.DateTimeFormat('en-u-ca-islamic-umalqura',{day:'numeric',month:'numeric',year:'numeric',timeZone:'UTC'}).formatToParts(new Date(shiftDay(day,offset)+'T12:00:00Z'));
 const get=t=>Number(parts.find(p=>p.type===t).value.replace(/\D/g,''));
 const month=get('month');
 return {day:get('day'),month,year:get('year'),name:MONTHS[month-1]};
}
export const hijriLabel=h=>`${h.day} ${h.name} ${h.year} AH`;

// Sunnah days for a Hijri date. `fast` marks days where fasting is recommended (used for eve-before reminders).
export function specialDays(h){
 const out=[],{day,month}=h;
 if(month===9)out.push({id:'ramadan',title:`Ramadan, day ${day}`,text:'“Whoever fasts Ramadan out of faith and seeking reward, his past sins are forgiven.”',source:'Bukhari 38, Muslim 760'});
 if(month===9&&day>=20)out.push({id:'qadr',title:'The last ten nights',text:`Seek Laylat al-Qadr in the odd nights of the last ten${day%2?'':'; tonight is an odd night'}. Say: Allahumma innaka ʿafuwwun tuḥibbu l-ʿafwa faʿfu ʿannī.`,source:'Bukhari 2017; Tirmidhi 3513'});
 if(month===12&&day<=9)out.push({id:'dhulhijjah',title:'The first ten days of Dhu al-Hijjah',text:'“No days are better for good deeds than these ten.”',source:'Bukhari 969'});
 if(month===12&&day===9)out.push({id:'arafah',fast:true,title:'Day of Arafah',text:'Fasting it expiates the sins of the past year and the coming year.',source:'Muslim 1162'});
 if(month===12&&day===10)out.push({id:'adha',title:'Eid al-Adha',text:'Eid Mubarak. Fasting is not allowed today or on the three days after it.',source:'Muslim 1141'});
 if(month===10&&day===1)out.push({id:'fitr',title:'Eid al-Fitr',text:'Eid Mubarak. Fasting is not allowed today.',source:'Bukhari 1990'});
 if(month===10&&day>1)out.push({id:'shawwal',title:'Six days of Shawwal',text:'Fasting Ramadan then six days of Shawwal is like fasting the whole year.',source:'Muslim 1164'});
 if(month===1&&day===9)out.push({id:'tasua',fast:true,title:'Tasu‘a (9th of Muharram)',text:'The Prophet ﷺ intended to fast the 9th along with Ashura.',source:'Muslim 1134'});
 if(month===1&&day===10)out.push({id:'ashura',fast:true,title:'Day of Ashura',text:'Fasting it expiates the sins of the past year.',source:'Muslim 1162'});
 // White days; in Dhu al-Hijjah the 13th is a day of tashreeq, when fasting is not allowed.
 if(day>=13&&day<=15&&month!==9&&!(month===12&&day===13))out.push({id:'white',fast:true,title:`White day (${day}th)`,text:'Fasting the 13th, 14th and 15th of each Hijri month is sunnah.',source:'Tirmidhi 761, an-Nasa’i 2424'});
 return out;
}

// Seven days ending today versus the seven before.
export function weekSummary(days,secondsByDay,today){
 const sum=from=>{let met=0,ayahs=0,hasanat=0,seconds=0;for(let i=0;i<7;i++){const d=shiftDay(from,-i),a=days[d];if(a){ayahs+=a.count;hasanat+=a.letters*10;if(a.count>=a.goal)met++;}seconds+=secondsByDay[d]||0;}return {met,ayahs,hasanat,seconds};};
 return {now:sum(today),before:sum(shiftDay(today,-7))};
}

// The next prayer from today's times (ms); after Isha it is tomorrow's Fajr.
export function nextPrayer(now,t,tomorrowFajr){
 const order=[['Fajr','fajr'],['Sunrise','sunrise'],['Dhuhr','dhuhr'],['Asr','asr'],['Maghrib','maghrib'],['Isha','isha']];
 const hit=order.find(([,k])=>t[k]>now);
 return hit?{name:hit[0],at:t[hit[1]]}:{name:'Fajr',at:tomorrowFajr};
}
