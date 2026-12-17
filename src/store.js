import {openDB} from 'idb';
import {mergeRecords,ackRecord} from './core.js';
export async function createStore(name='tilawah-v1') {
 const db=await openDB(name,1,{upgrade(db){db.createObjectStore('records',{keyPath:'id'});}});
 const getAll=()=>db.getAll('records');
 async function putMany(items){
  const tx=db.transaction('records','readwrite',{durability:'strict'});
  for(const item of items){
   const old=await tx.store.get(item.id);
   await tx.store.put({...item,updatedAt:Math.max(Date.now(),(old?.updatedAt||0)+1),dirty:true});
  }
  await tx.done;
 }
 return {getAll,putMany,close:()=>db.close(),
  putRecord:(id,kind,data)=>putMany([{id,kind,data}]),
  async mergeRemote(remote){
   if(!remote.length)return;
   const tx=db.transaction('records','readwrite',{durability:'strict'});
   for(const r of remote){const old=await tx.store.get(r.id);const merged=mergeRecords(old?[old]:[],[r])[0];if(merged!==old)await tx.store.put(merged);}
   await tx.done;
  },
  async restoreBackup(items){
   const tx=db.transaction('records','readwrite',{durability:'strict'});
   let restored=0;
   for(const item of items){
    const old=await tx.store.get(item.id);
    if(old&&old.updatedAt>=item.updatedAt)continue;
    await tx.store.put({...item,dirty:true});
    restored++;
   }
   await tx.done;
   return restored;
  },
  async acknowledge(id,version){
   const tx=db.transaction('records','readwrite',{durability:'strict'});
   const r=await tx.store.get(id);if(r)await tx.store.put(ackRecord(r,version));
   await tx.done;
  }
 };
}
