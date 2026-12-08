import test from 'node:test';
import assert from 'node:assert/strict';
import {hijri,specialDays,weekSummary,nextPrayer} from '../src/islamic.js';
import {streaks} from '../src/core.js';

test('Hijri dates follow Umm al-Qura, with a local sighting offset',()=>{
 assert.deepEqual(hijri('2026-05-26'),{day:9,month:12,year:1447,name:'Dhu al-Hijjah'});
 assert.equal(hijri('2026-05-27',-1).day,9);
 assert.equal(hijri('2026-02-18').name,'Ramadan');
});
test('special days: Arafah, Ashura, white days, Eid, no fasting on tashreeq or in Ramadan',()=>{
 const ids=(day,month)=>specialDays({day,month}).map(s=>s.id);
 assert.deepEqual(ids(9,12),['dhulhijjah','arafah']);
 assert.deepEqual(ids(10,12),['adha']);
 assert.deepEqual(ids(13,12),[]);assert.deepEqual(ids(14,12),['white']);
 assert.deepEqual(ids(10,1),['ashura']);assert.deepEqual(ids(14,7),['white']);
 assert.deepEqual(ids(14,9),['ramadan']);assert.deepEqual(ids(26,9),['ramadan','qadr']);assert.deepEqual(ids(1,10),['fitr']);
});
test('one missed day in a week keeps the streak; two in a row or two in a week break it',()=>{
 const set=(...d)=>new Set(d);
 assert.equal(streaks(set('2026-12-01','2026-12-02','2026-12-04','2026-12-05'),'2026-12-05').streak,4);
 assert.equal(streaks(set('2026-12-01','2026-12-02','2026-12-05'),'2026-12-05').streak,1);
 assert.equal(streaks(set('2026-12-01','2026-12-03','2026-12-05'),'2026-12-05').streak,1);
 assert.equal(streaks(set('2026-12-01','2026-12-03','2026-12-05','2026-12-06','2026-12-07','2026-12-08','2026-12-09','2026-12-11'),'2026-12-11').streak,6);
 // Today not read yet keeps yesterday's streak; a miss yesterday is graced while today can still be read.
 assert.equal(streaks(set('2026-12-07','2026-12-08'),'2026-12-10').streak,2);
 assert.deepEqual(streaks(set('2026-12-07','2026-12-08'),'2026-12-10').graces,['2026-12-09']);
});
test('weekly summary compares with the week before',()=>{
 const days={'2026-12-09':{count:5,goal:5,letters:100},'2026-12-03':{count:2,goal:5,letters:40},'2026-12-01':{count:5,goal:5,letters:50}};
 const s=weekSummary(days,{'2026-12-09':600,'2026-12-01':120},'2026-12-09');
 assert.deepEqual(s.now,{met:1,ayahs:7,hasanat:1400,seconds:600});
 assert.deepEqual(s.before,{met:1,ayahs:5,hasanat:500,seconds:120});
});
test('next prayer rolls to tomorrow after Isha',()=>{
 const t={fajr:5,sunrise:6,dhuhr:12,asr:15,maghrib:17,isha:19};
 assert.deepEqual(nextPrayer(13,t,29),{name:'Asr',at:15});
 assert.deepEqual(nextPrayer(20,t,29),{name:'Fajr',at:29});
});
