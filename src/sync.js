// Offline-first sync: every change is saved on the device first; this pushes what is new and pulls what changed elsewhere.
// Records that only make sense on one device never leave it.
const DEVICE_ONLY=new Set(['syncmeta','sync-state','local-defaults','sync','reminders','backup-meta','cloud-backup','device','coords']);
export const syncable=r=>!DEVICE_ONLY.has(r.id);
export async function syncOnce({store,call,isValid,cursor=0}){
 const local=await store.getAll(),byId=new Map(local.map(r=>[r.id,r]));
 // The first sync with a code sends everything, so linking a device combines both devices' data.
 const pending=local.filter(r=>(cursor===0||r.dirty)&&syncable(r)&&isValid(r)).map(({dirty,...r})=>r);
 let since=cursor,i=0,changed=[];
 do{
  const batch=pending.slice(i,i+400);i+=batch.length;
  const res=await call({since,push:batch});
  const incoming=res.records.filter(r=>syncable(r)&&isValid(r));
  // Only records newer than this device's copy count as changes (our own pushes come back as echoes).
  changed.push(...incoming.filter(r=>!byId.has(r.id)||byId.get(r.id).updatedAt<r.updatedAt).map(r=>r.id));
  await store.mergeRemote(incoming);
  since=res.cursor;
  if(!res.more&&i>=pending.length)break;
 }while(true);
 return {cursor:since,changed,pushed:pending.length};
}
