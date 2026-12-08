import test from 'node:test';
import assert from 'node:assert/strict';
import {localInstant,eventsFor,dueEvents,validOwner,handle} from '../reminders/logic.js';
const owner={lat:31.52,lng:74.36,timezone:'Asia/Karachi',bedtime:'22:30',subscription:{endpoint:'https://web.push.apple.com/abc',keys:{p256dh:'x',auth:'y'}}};

test('local wall-clock time converts to the right instant',()=>{
 assert.equal(new Date(localInstant('2026-12-08','22:30','Asia/Karachi')).toISOString(),'2026-12-08T17:30:00.000Z');
 assert.equal(new Date(localInstant('2026-07-01','22:30','Europe/London')).toISOString(),'2026-07-01T21:30:00.000Z');
});
test('a day has five after-salah reminders in order, then bedtime',()=>{
 const events=eventsFor('2026-12-08',owner);
 assert.deepEqual(events.map(e=>e.name),['fajr','dhuhr','asr','maghrib','isha','bedtime']);
 for(let i=1;i<5;i++)assert.ok(events[i].at>events[i-1].at);
 const local=e=>new Date(e.at).toLocaleTimeString('en-GB',{timeZone:'Asia/Karachi',hour:'2-digit',minute:'2-digit'});
 // Lahore in December, Karachi method + Hanafi Asr: Fajr ~05:40, Asr ~15:30, plus 20 minutes.
 assert.match(local(events[0]),/^0[56]:/);assert.match(local(events[2]),/^15:/);
});
test('an event is due for ten minutes after its time, then never again',()=>{
 const bed=localInstant('2026-12-08','22:30','Asia/Karachi');
 assert.deepEqual(dueEvents(owner,bed+60000).map(e=>e.name),['bedtime']);
 assert.equal(dueEvents(owner,bed-60000).length,0);
 assert.equal(dueEvents(owner,bed+11*60000).length,0);
});
test('subscriptions must point at a real push service',()=>{
 assert.equal(validOwner(owner),true);
 assert.equal(validOwner({...owner,subscription:{...owner.subscription,endpoint:'https://evil.example/x'}}),false);
 assert.equal(validOwner({...owner,bedtime:'25:00'}),false);
});
test('only the paired phone can change reminders',async()=>{
 const kv=new Map(),env={ALLOWED_ORIGINS:'https://abdullah1kh.github.io',REMINDERS:{get:async(k,t)=>kv.has(k)?(t==='json'?JSON.parse(kv.get(k)):kv.get(k)):null,put:async(k,v)=>kv.set(k,v),delete:async k=>kv.delete(k)}};
 const call=(path,body,origin='https://abdullah1kh.github.io')=>handle(new Request('https://w.dev'+path,{method:'POST',headers:{Origin:origin},body:JSON.stringify(body)}),env);
 const sub={subscription:owner.subscription,lat:31.5204,lng:74.3587,timezone:'Asia/Karachi',bedtime:'22:30'};
 assert.equal((await call('/subscribe',sub,'https://other.site')).status,403);
 const {id}=await (await call('/subscribe',sub)).json();
 assert.equal(JSON.parse(kv.get('owner')).lat,31.52);
 assert.equal((await call('/subscribe',sub)).status,403);
 assert.equal((await call('/subscribe',{...sub,id,bedtime:'23:00'})).status,200);
 assert.equal((await call('/unsubscribe',{id})).status,200);
 assert.equal(kv.has('owner'),false);
});

test('library sync: a link code reads and replaces its own document; older copies cannot overwrite newer',async()=>{
 const kv=new Map(),env={ALLOWED_ORIGINS:'https://abdullah1kh.github.io',REMINDERS:{get:async(k,t)=>kv.has(k)?(t==='json'?JSON.parse(kv.get(k)):kv.get(k)):null,put:async(k,v)=>kv.set(k,v),delete:async k=>kv.delete(k)}};
 const call=(path,body)=>handle(new Request('https://w.dev'+path,{method:'POST',headers:{Origin:'https://abdullah1kh.github.io'},body:JSON.stringify(body)}),env);
 const key='ABCDEFGHIJKLMNOPQRSTUVWX',library={collections:[{id:'x',items:[]}]};
 assert.equal((await call('/library/get',{key:'short'})).status,400);
 assert.deepEqual(await (await call('/library/get',{key})).json(),{updatedAt:0,library:null});
 assert.equal((await call('/library/put',{key,updatedAt:5,library})).status,200);
 assert.equal((await call('/library/put',{key,updatedAt:3,library:{collections:[]}})).status,409);
 assert.deepEqual((await (await call('/library/get',{key})).json()).library,library);
 assert.equal((await call('/library/put',{key,updatedAt:9,library:{nope:1}})).status,400);
 assert.equal((await (await call('/status',{id:'x'})).json()).paired,false);
});

test('the Isha reminder on the eve of Arafah mentions the fast; other days are unchanged',async()=>{
 const {messageFor}=await import('../reminders/logic.js');
 assert.match(messageFor({name:'isha',day:'2026-05-25'},{hijriOffset:0}).title,/Arafah/);
 assert.equal(messageFor({name:'isha',day:'2026-05-26'},{hijriOffset:0}).title,'After Isha');
 assert.match(messageFor({name:'isha',day:'2026-05-26'},{hijriOffset:-1}).title,/Arafah/);
 assert.equal(messageFor({name:'fajr',day:'2026-05-25'},{}).title,'After Fajr');
});
test('cloud backup: stored per link code, invalid data refused',async()=>{
 const kv=new Map(),env={ALLOWED_ORIGINS:'https://abdullah1kh.github.io',REMINDERS:{get:async(k,t)=>kv.has(k)?(t==='json'?JSON.parse(kv.get(k)):kv.get(k)):null,put:async(k,v)=>kv.set(k,v),delete:async k=>kv.delete(k)}};
 const call=(path,body)=>handle(new Request('https://w.dev'+path,{method:'POST',headers:{Origin:'https://abdullah1kh.github.io'},body:JSON.stringify(body)}),env);
 const key='ABCDEFGHIJKLMNOPQRSTUVWX';
 assert.deepEqual(await (await call('/backup/get',{key})).json(),{at:0,data:null});
 assert.equal((await call('/backup/put',{key,at:7,data:'H4sI+/='})).status,200);
 assert.deepEqual(await (await call('/backup/get',{key})).json(),{at:7,data:'H4sI+/='});
 assert.equal((await call('/backup/put',{key,at:8,data:'<script>'})).status,400);
});
