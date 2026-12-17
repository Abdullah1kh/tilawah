import {initializeApp} from 'firebase/app';
import {getAuth,GoogleAuthProvider,signInWithPopup,onAuthStateChanged,setPersistence,browserLocalPersistence,signOut} from 'firebase/auth';
import {getFirestore,collection,doc,getDocs,query,where,Timestamp} from 'firebase/firestore';

import {syncRecord} from './sync-record.js';

export async function connectCloud(config,store,onStatus,onChange,validate=()=>true){
 if(!config.firebase?.apiKey||!config.firebase?.projectId){
  onStatus({mode:'local',message:'Saved on this device'});
  return {login:()=>Promise.reject(new Error('Cloud sync needs the owner’s Firebase configuration. See the setup guide.')),sync:async()=>{},logout:async()=>{}};
 }
 const app=initializeApp(config.firebase),auth=getAuth(app),db=getFirestore(app);
 await setPersistence(auth,browserLocalPersistence);
 let running=false,again=false;
 async function sync(){
  if(!auth.currentUser||auth.currentUser.uid!==config.ownerUid||!navigator.onLine)return;
  if(running){again=true;return;}running=true;
  try{
   onStatus({mode:'syncing',message:'Saving to your account…',user:auth.currentUser});
   const path=collection(db,'users',config.ownerUid,'records');
   const all=await store.getAll();
   const cursor=all.find(r=>r.id==='syncmeta')?.data.cursor||0;
   const snap=await getDocs(cursor?query(path,where('syncedAt','>=',Timestamp.fromMillis(Math.max(0,cursor-1000)))):path);
   const remote=snap.docs.map(d=>({id:d.id,...d.data()}));
   await store.mergeRemote(remote.map(({syncedAt,...r})=>r).filter(validate));
   const latest=Math.max(cursor,...remote.map(r=>r.syncedAt?.toMillis()||0));
   if(latest>cursor)await store.putRecord('syncmeta','local',{cursor:latest});
   for(const r of (await store.getAll()).filter(r=>r.dirty&&r.kind!=='local'&&validate(r))){
    const canonical=await syncRecord(db,doc(path,r.id),r);
    await store.mergeRemote([canonical]);
    await store.acknowledge(r.id,r.updatedAt);
   }
   onStatus({mode:'synced',message:'Saved & synced',user:auth.currentUser});
   await onChange();
  }catch(error){
   onStatus({mode:'pending',message:'Saved here · sync pending',detail:error.code||error.message,user:auth.currentUser});
  }finally{running=false;if(again){again=false;void sync();}}
 }
 onAuthStateChanged(auth,user=>{
  if(!user){onStatus({mode:'local',message:'Saved here · sign in to sync'});return;}
  if(user.uid!==config.ownerUid){onStatus({mode:'restricted',message:'This account is not the configured owner',uid:user.uid});return;}
  void sync();
 });
 window.addEventListener('online',sync);
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')void sync();});
 window.addEventListener('offline',()=>onStatus({mode:'offline',message:'Offline · saved on this device',user:auth.currentUser}));
 return {sync,login:()=>signInWithPopup(auth,new GoogleAuthProvider()),logout:()=>signOut(auth)};
}
