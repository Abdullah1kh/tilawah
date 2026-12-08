import {runTransaction,serverTimestamp} from 'firebase/firestore';

// A transaction rechecks cloud state if another client writes during sync.
export async function syncRecord(db,ref,record){
 return runTransaction(db,async transaction=>{
  const snapshot=await transaction.get(ref);
  if(snapshot.exists()){
   const {syncedAt,...remote}=snapshot.data();
   if(remote.kind==='event'||remote.updatedAt>=record.updatedAt)
    return {...remote,id:record.id,dirty:false};
  }
  const {id,dirty,...payload}=record;
  transaction.set(ref,{...payload,syncedAt:serverTimestamp()});
  return {...record,dirty:false};
 });
}
