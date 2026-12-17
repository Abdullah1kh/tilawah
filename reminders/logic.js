import {Coordinates,CalculationMethod,PrayerTimes,Madhab} from 'adhan';
import {dayKey,shiftDay} from '../src/core.js';
import {hijri,specialDays} from '../src/islamic.js';
import {sendPush} from './push.js';
import {LIMITS} from './sync.js';

const AFTER_ADHAN=20*60000,WINDOW=10*60000;
const PUSH_HOSTS=/^(web\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com)$/;
const MESSAGES={
 fajr:{title:'After Fajr',body:'Your after-salah dhikr, then the morning dhikr.',azkar:'salah'},
 dhuhr:{title:'After Dhuhr',body:'A minute for your after-salah dhikr.',azkar:'salah'},
 asr:{title:'After Asr',body:'Your after-salah dhikr, then the evening dhikr.',azkar:'salah'},
 maghrib:{title:'After Maghrib',body:'A minute for your after-salah dhikr.',azkar:'salah'},
 isha:{title:'After Isha',body:'A minute for your after-salah dhikr.',azkar:'salah'},
 bedtime:{title:'Before sleep',body:'End the day with your before-sleep dhikr.',azkar:'sleep'},
};

// Instant at which the wall clock in `timezone` shows `day` `time` (two passes settle DST edges).
export function localInstant(day,time,timezone){
 const [y,m,d]=day.split('-').map(Number),[h,mi]=time.split(':').map(Number),target=Date.UTC(y,m-1,d,h,mi);
 let t=target;
 for(let i=0;i<2;i++){
  const p=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:timezone,hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}).formatToParts(new Date(t)).map(x=>[x.type,x.value]));
  t+=target-Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute);
 }
 return t;
}
// Every reminder for a local day: 20 minutes after each adhan (Karachi method, Hanafi Asr) and the chosen bedtime.
export function eventsFor(day,owner){
 const [y,m,d]=day.split('-').map(Number),params=CalculationMethod.Karachi();params.madhab=Madhab.Hanafi;
 // adhan only reads the calendar date from this Date, so the runtime's own timezone does not matter.
 const times=new PrayerTimes(new Coordinates(owner.lat,owner.lng),new Date(y,m-1,d),params);
 return [...['fajr','dhuhr','asr','maghrib','isha'].map(name=>({name,at:times[name].getTime()+AFTER_ADHAN})),{name:'bedtime',at:localInstant(day,owner.bedtime,owner.timezone)}].map(e=>({...e,day}));
}
export function dueEvents(owner,now){
 const today=dayKey(new Date(now),owner.timezone);
 return [shiftDay(today,-1),today].flatMap(day=>eventsFor(day,owner)).filter(e=>e.at<=now&&now-e.at<WINDOW);
}
// On the eve of a sunnah fast the Isha reminder mentions it, so there is time to plan suhoor.
export function messageFor(e,owner){
 if(e.name!=='isha')return MESSAGES[e.name];
 try{
  const fast=specialDays(hijri(shiftDay(e.day,1),owner.hijriOffset||0)).find(s=>s.fast);
  if(fast)return {title:`Tomorrow: ${fast.title}`,body:`${fast.text} Also, your after-salah dhikr.`,azkar:'isha'};
 }catch{}
 return MESSAGES[e.name];
}
export function validOwner(o){
 try{
  const url=new URL(o.subscription.endpoint);new Intl.DateTimeFormat('en',{timeZone:o.timezone});
  return url.protocol==='https:'&&PUSH_HOSTS.test(url.hostname)&&typeof o.subscription.keys?.p256dh==='string'&&typeof o.subscription.keys?.auth==='string'
   &&Number.isFinite(o.lat)&&Math.abs(o.lat)<=66&&Number.isFinite(o.lng)&&Math.abs(o.lng)<=180&&/^([01]\d|2[0-3]):[0-5]\d$/.test(o.bedtime);
 }catch{return false;}
}

const vapid=env=>({publicKey:env.VAPID_PUBLIC_KEY,privateJwk:env.VAPID_PRIVATE_JWK,subject:env.VAPID_SUBJECT});
export async function deliver(env,now=Date.now()){
 const owner=await env.REMINDERS.get('owner','json');
 if(!owner)return;
 for(const e of dueEvents(owner,now)){
  const key=`sent:${e.day}:${e.name}`;
  if(await env.REMINDERS.get(key))continue;
  await env.REMINDERS.put(key,'1');
  const res=await sendPush(owner.subscription,messageFor(e,owner),vapid(env));
  if(res.status===404||res.status===410){console.log('Push subscription expired; unpaired',e.name,res.status);await env.REMINDERS.delete('owner');return;}
  console.log('Reminder',e.name,res.ok?'sent':'failed',res.status);
 }
}

function cors(request,env){
 const origin=request.headers.get('Origin');
 return (env.ALLOWED_ORIGINS||'').split(',').includes(origin)?{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type',Vary:'Origin'}:null;
}
// Dhikr library sync: anyone holding the link code can read and replace that one document; the code is 120 random bits.
const LIBRARY_KEY=/^[A-Z2-7]{24}$/;
async function hashKey(key){
 const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key)));
 return [...digest].map(b=>b.toString(16).padStart(2,'0')).join('');
}
async function library(path,body,env,json){
 if(typeof body?.key!=='string'||!LIBRARY_KEY.test(body.key))return json({error:'Invalid link code'},400);
 const hex=await hashKey(body.key);
 if(path==='/records/rotate'||path==='/records/delete'){
  const rotate=path==='/records/rotate';
  if(rotate&&(typeof body.next!=='string'||!LIBRARY_KEY.test(body.next)||body.next===body.key))return json({error:'Invalid replacement code'},400);
  const result=await env.REMINDERS.changeSpace(hex,rotate?await hashKey(body.next):null);
  if(result==='revoked')return json({error:'This recovery code is inactive'},410);
  if(result==='conflict')return json({error:'Replacement code already in use'},409);
  return json({ok:true});
 }
 if(path==='/records/sync'){
  if(!Number.isInteger(body.since)||body.since<0||!Array.isArray(body.push)||body.push.length>LIMITS.batch)return json({error:'Invalid sync'},400);
  const result=await env.REMINDERS.sync(hex,body.since,body.push);
  return result?json(result):json({error:'This recovery code is inactive'},410);
 }
 if(path==='/library/get'||path==='/library/put'){
  const write=path==='/library/put';
  if(write&&(!Array.isArray(body.library?.collections)||JSON.stringify(body.library).length>200000||!Number.isFinite(body.updatedAt)))return json({error:'Invalid library'},400);
  const result=await env.REMINDERS.legacy(hex,write?{updatedAt:body.updatedAt,library:body.library}:null);
  if(result.revoked)return json({error:'This recovery code is inactive'},410);
  return json(result.data,result.conflict?409:200);
 }
 return json({error:'Not found'},404);
}
// One owner per deployment: the first phone to subscribe pairs and gets a random id; only that id can change or test it.
export async function handle(request,env){
 const headers=cors(request,env);
 if(!headers)return new Response('Forbidden',{status:403});
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
 const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{...headers,'Content-Type':'application/json'}});
 if(request.method!=='POST')return json({error:'Not found'},404);
 let body;try{body=await request.json();}catch{return json({error:'Invalid JSON'},400);}
 const path=new URL(request.url).pathname;
 if(path.startsWith('/library/')||path.startsWith('/records/'))return library(path,body,env,json);
 const current=await env.REMINDERS.get('owner','json');
 if(path==='/status')return json({paired:!!current&&!!body.id&&current.id===body.id});
 if(current&&current.id!==body.id)return json({error:'Reminders are already paired with another phone.'},403);
 if(path==='/subscribe'){
  const owner={id:current?.id||crypto.randomUUID(),subscription:body.subscription,lat:Math.round(body.lat*100)/100,lng:Math.round(body.lng*100)/100,timezone:body.timezone,bedtime:body.bedtime,hijriOffset:Number.isInteger(body.hijriOffset)&&Math.abs(body.hijriOffset)<=2?body.hijriOffset:0};
  if(!validOwner(owner))return json({error:'Invalid reminder settings'},400);
  await env.REMINDERS.put('owner',JSON.stringify(owner));console.log(current?'Reminders updated':'Phone paired');
  return json({id:owner.id});
 }
 if(!current)return json({error:'Not paired'},404);
 if(path==='/unsubscribe'){console.log('Turned off from the app');await env.REMINDERS.delete('owner');return json({ok:true});}
 if(path==='/test'){const res=await sendPush(current.subscription,{title:'Tilawah reminders are on',body:'You will hear from Tilawah after each salah and at bedtime.',azkar:'salah'},vapid(env));return json({ok:res.ok,status:res.status},res.ok?200:502);}
 return json({error:'Not found'},404);
}
