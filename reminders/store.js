import {DurableObject} from 'cloudflare:workers';
import {applySync,sqlDb,changeSpace,spaceRevoked} from './sync.js';
// One Durable Object holds the pairing and sent markers: reads see writes immediately, unlike Workers KV.
export class ReminderStore extends DurableObject{
 async get(key){return (await this.ctx.storage.get(key))??null;}
 async put(key,value){await this.ctx.storage.put(key,value);}
 async delete(key){await this.ctx.storage.delete(key);}
 sync(space,since,push){
  const sql=this.ctx.storage.sql;
  return this.ctx.storage.transactionSync(()=>spaceRevoked(sql,space)?null:applySync(sqlDb(sql,space),push,since));
 }
 async legacy(space,record){
  return this.ctx.blockConcurrencyWhile(async()=>{
   const storage=this.ctx.storage;
   if(spaceRevoked(storage.sql,space))return {revoked:true};
   const key='library:'+space;
   const saved=await storage.get(key);
   const old=saved===undefined?null:JSON.parse(saved);
   if(!record)return {data:old||{updatedAt:0,library:null}};
   if(old&&old.updatedAt>record.updatedAt)return {data:old,conflict:true};
   await storage.put(key,JSON.stringify(record));
   return {data:{ok:true}};
  });
 }
 async changeSpace(space,next){
  return this.ctx.blockConcurrencyWhile(async()=>{
   const storage=this.ctx.storage,sql=storage.sql;
   const result=storage.transactionSync(()=>changeSpace(sql,space,next));
   if(result!=='ok')return result;
   const legacy=await storage.get('library:'+space);
   if(legacy!==undefined){
    if(next&&await storage.get('library:'+next)===undefined)await storage.put('library:'+next,legacy);
    await storage.delete('library:'+space);
   }
   return result;
  });
 }
 // Sent markers are only needed for two days.
 async prune(beforeDay){for(const key of (await this.ctx.storage.list({prefix:'sent:'})).keys())if(key.slice(5,15)<beforeDay)await this.ctx.storage.delete(key);}
}
// Same shape the logic uses: get(key,'json'), put, delete.
export function storeFor(env){
 const stub=env.STORE.get(env.STORE.idFromName('reminders'));
 return {get:async(k,type)=>{const v=await stub.get(k);return v!=null&&type==='json'?JSON.parse(v):v;},put:(k,v)=>stub.put(k,v),delete:k=>stub.delete(k),prune:day=>stub.prune(day),sync:(space,since,push)=>stub.sync(space,since,push),legacy:(space,record)=>stub.legacy(space,record),changeSpace:(space,next)=>stub.changeSpace(space,next)};
}
