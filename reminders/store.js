import {DurableObject} from 'cloudflare:workers';
import {applySync,sqlDb} from './sync.js';
// One Durable Object holds the pairing and sent markers: reads see writes immediately, unlike Workers KV.
export class ReminderStore extends DurableObject{
 async get(key){return (await this.ctx.storage.get(key))??null;}
 async put(key,value){await this.ctx.storage.put(key,value);}
 async delete(key){await this.ctx.storage.delete(key);}
 sync(space,since,push){return applySync(sqlDb(this.ctx.storage.sql,space),push,since);}
 // Sent markers are only needed for two days.
 async prune(beforeDay){for(const key of (await this.ctx.storage.list({prefix:'sent:'})).keys())if(key.slice(5,15)<beforeDay)await this.ctx.storage.delete(key);}
}
// Same shape the logic uses: get(key,'json'), put, delete.
export function storeFor(env){
 const stub=env.STORE.get(env.STORE.idFromName('reminders'));
 return {get:async(k,type)=>{const v=await stub.get(k);return v!=null&&type==='json'?JSON.parse(v):v;},put:(k,v)=>stub.put(k,v),delete:k=>stub.delete(k),prune:day=>stub.prune(day),sync:(space,since,push)=>stub.sync(space,since,push)};
}
