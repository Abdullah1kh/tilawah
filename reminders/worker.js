import {dayKey,shiftDay} from '../src/core.js';
export function dueDay(reminder,now){
 if(!reminder.enabled||!reminder.token||!/^\d{2}:\d{2}$/.test(reminder.time))return false;
 try{
  const parts=new Intl.DateTimeFormat('en-GB',{timeZone:reminder.timezone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now);
  const current=Number(parts.find(p=>p.type==='hour').value)*60+Number(parts.find(p=>p.type==='minute').value);
  const [h,m]=reminder.time.split(':').map(Number),delta=current-(h*60+m);
  const elapsed=(delta+1440)%1440;
  return elapsed<15?(delta<0?shiftDay(dayKey(now,reminder.timezone),-1):dayKey(now,reminder.timezone)):false;
 }catch{return false;}
}
export const isDue=(reminder,now)=>!!dueDay(reminder,now);
export function fields(obj){return Object.fromEntries(Object.entries(obj).map(([k,v])=>[k,typeof v==='string'?{stringValue:v}:typeof v==='boolean'?{booleanValue:v}:typeof v==='number'?{integerValue:String(v)}:{mapValue:{fields:fields(v)}}]));}
export function unfields(obj){return Object.fromEntries(Object.entries(obj||{}).map(([k,v])=>[k,'stringValue'in v?v.stringValue:'booleanValue'in v?v.booleanValue:'integerValue'in v?Number(v.integerValue):'mapValue'in v?unfields(v.mapValue.fields):null]));}
const b64=bytes=>btoa(String.fromCharCode(...bytes)).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
const encode=obj=>b64(new TextEncoder().encode(JSON.stringify(obj)));
let tokenCache;
async function accessToken(env){
 if(tokenCache?.expires>Date.now()+60000)return tokenCache.token;
 const now=Math.floor(Date.now()/1000);
 const head=encode({alg:'RS256',typ:'JWT'}),payload=encode({iss:env.GOOGLE_CLIENT_EMAIL,scope:'https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/firebase.messaging',aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+3600});
 const pem=env.GOOGLE_PRIVATE_KEY.replace(/\\n/g,'\n').replace(/-----[^-]+-----|\s/g,'');
 const key=await crypto.subtle.importKey('pkcs8',Uint8Array.from(atob(pem),c=>c.charCodeAt(0)),{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign']);
 const sig=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',key,new TextEncoder().encode(head+'.'+payload));
 const response=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:head+'.'+payload+'.'+b64(new Uint8Array(sig))})});
 if(!response.ok)throw new Error(`OAuth ${response.status}`);
 const data=await response.json();tokenCache={token:data.access_token,expires:Date.now()+data.expires_in*1000};return data.access_token;
}
export async function deliver(env,now=new Date()){
 if(!/^[a-z][a-z0-9-]{4,29}$/.test(env.FIREBASE_PROJECT_ID)||!/^[A-Za-z0-9_-]{1,128}$/.test(env.OWNER_UID))throw new Error('Invalid project or owner configuration');
 const token=await accessToken(env),headers={Authorization:`Bearer ${token}`,'Content-Type':'application/json'};
 const root=`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`;
 const owner=`${root}/users/${env.OWNER_UID}`;
 const response=await fetch(`${owner}/records/reminder`,{headers});if(response.status===404)return;if(!response.ok)throw new Error(`Read reminder ${response.status}`);
 const reminder=unfields((await response.json()).fields).data;
 if(!reminder||!isDue(reminder,now))return;
 const day=dueDay(reminder,now);
 const deliveryUrl=`${owner}/deliveries/${day}`;
 const sent=await fetch(deliveryUrl,{headers});if(sent.ok)return;if(sent.status!==404)throw new Error(`Read delivery ${sent.status}`);
 const daily=await fetch(`${owner}:runQuery`,{method:'POST',headers,body:JSON.stringify({structuredQuery:{from:[{collectionId:'records'}],where:{fieldFilter:{field:{fieldPath:'data.day'},op:'EQUAL',value:{stringValue:day}}}}})});
 if(!daily.ok)throw new Error(`Read daily progress ${daily.status}`);
 const events=(await daily.json()).filter(r=>r.document).map(r=>unfields(r.document.fields)).filter(r=>r.kind==='event').sort((a,b)=>a.updatedAt-b.updatedAt);
 if(events.length&&events.length>=events[0].data.goal)return;
 // shortcut: claim before sending prevents duplicate nudges; a crash after claiming can skip that day's reminder.
 const claim=await fetch(`${deliveryUrl}?currentDocument.exists=false`,{method:'PATCH',headers,body:JSON.stringify({fields:fields({day,status:'claimed'})})});
 if(claim.status===409||claim.status===412)return;if(!claim.ok)throw new Error(`Claim reminder ${claim.status}`);
 const push=await fetch(`https://fcm.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/messages:send`,{method:'POST',headers,body:JSON.stringify({message:{token:reminder.token,data:{kind:'daily-reading'},webpush:{headers:{TTL:'900',Urgency:'normal'}}}})});
 if(!push.ok){
  const failure=await push.json();
  const expired=failure.error?.details?.some(d=>d.errorCode==='UNREGISTERED');
  if(expired){
   // Updating only the flag cannot overwrite a newly edited time or subscription token.
   const latest=await fetch(`${owner}/records/reminder`,{headers});
   if(latest.ok){const doc=await latest.json();if(unfields(doc.fields).data?.token===reminder.token){
    await fetch(`${owner}/records/reminder?updateMask.fieldPaths=data.enabled&updateMask.fieldPaths=updatedAt&updateMask.fieldPaths=syncedAt&currentDocument.updateTime=${encodeURIComponent(doc.updateTime)}`,{method:'PATCH',headers,body:JSON.stringify({fields:{...fields({data:{enabled:false},updatedAt:Math.max(Date.now(),Number(unfields(doc.fields).updatedAt||0)+1)}),syncedAt:{timestampValue:new Date().toISOString()}}})});
   }}
  }
  console.error('Reminder delivery failed',push.status);return;
 }
 await fetch(`${deliveryUrl}?updateMask.fieldPaths=status`,{method:'PATCH',headers,body:JSON.stringify({fields:fields({status:'sent'})})});
}
export default {async scheduled(_event,env,ctx){ctx.waitUntil(deliver(env));},fetch(){return new Response('Tilawah reminders: scheduled delivery only.',{status:404});}};
