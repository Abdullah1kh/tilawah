// Adds one recitation to a day's counts, never past the dhikr's repeat target.
export function countDhikr(counts,setId,item){
 const set=counts[setId]||={};
 set[item.id]=Math.min(item.repeat,(Number(set[item.id])||0)+1);
 return set[item.id];
}
export const doneCount=(counts,set)=>set.items.filter(i=>(Number(counts[set.id]?.[i.id])||0)>=i.repeat).length;

// The user's library stores built-in items by reference plus any edits, so the synced copy stays small.
export const defaultLibrary=builtin=>({collections:builtin.collections.map(c=>({id:c.id,title:c.title,group:c.group,note:c.note,items:c.items.map(ref=>({id:ref,ref}))}))});
// New built-in collections reach existing libraries; ones the user deleted stay deleted.
export function withNewCollections(builtin,library){
 const have=new Set([...library.collections.map(c=>c.id),...(library.removed||[])]);
 return {...library,collections:[...library.collections,...defaultLibrary(builtin).collections.filter(c=>!have.has(c.id))]};
}
export function resolve(builtin,library){
 return withNewCollections(builtin,library).collections.map(c=>({...c,items:c.items.map(i=>{const b=i.ref?builtin.items[i.ref]:null;return {repeat:1,source:'',...b,...(c.id==='evening'?b?.evening:null),...i,custom:!b};}).filter(i=>(i.arabic||i.english)&&(c.id!=='bukhari-muslim'||i.custom||/Bukhari|Muslim/.test(i.source)))}));
}
// Earlier versions hid dhikr by numeric Hisn al-Muslim id per set; 'salah' covered every prayer.
export function migrateHidden(library,hidden={}){
 const map={salah:['fajr','dhuhr','asr','maghrib','isha']};
 for(const [set,ids] of Object.entries(hidden))for(const target of map[set]||[set]){
  const c=library.collections.find(x=>x.id===target);
  for(const item of c?.items||[])if(ids.includes(Number(item.ref?.slice(1))))item.hidden=true;
 }
 return library;
}
const uid=()=>'c'+crypto.getRandomValues(new Uint32Array(2)).join('').slice(0,12);
export function upsertItem(library,colId,fields,itemId){
 const c=library.collections.find(x=>x.id===colId);
 const clean={roman:String(fields.roman||'').trim().slice(0,5000),arabic:String(fields.arabic||'').trim().slice(0,5000),english:String(fields.english||'').trim().slice(0,5000),repeat:Math.min(1000,Math.max(1,Math.round(Number(fields.repeat)||1))),source:String(fields.source||'').trim().slice(0,200)};
 if(!clean.arabic&&!clean.english)throw new Error('Add the Arabic text or a translation.');
 const existing=c.items.find(i=>i.id===itemId);
 if(existing)Object.assign(existing,clean);else c.items.push({id:uid(),...clean});
 return library;
}
export function addCollection(library,title,group){
 const id=uid();library.collections.push({id,title:String(title).trim().slice(0,80)||'My collection',group:group==='dua'?'dua':'dhikr',note:'',items:[]});
 return id;
}
// Built-in collection back to its original contents; edits and additions in it are discarded.
export function restoreCollection(builtin,library,colId){
 const fresh=defaultLibrary(builtin).collections.find(c=>c.id===colId),i=library.collections.findIndex(c=>c.id===colId);
 if(fresh&&i>=0)library.collections[i]=fresh;
 return library;
}

// Which collections fit right now, given today's prayer times (ms) and bedtime (ms).
export function suggestedSets(now,t){
 if(now<t.fajr)return ['tahajjud'];
 if(now<t.sunrise)return ['fajr','morning'];
 if(now<t.dhuhr)return ['morning'];
 if(now<t.asr)return ['dhuhr'];
 if(now<t.maghrib)return ['asr','evening'];
 if(now<t.isha)return ['maghrib','evening'];
 if(now<t.bedtime)return ['isha'];
 return ['sleep'];
}

export function dhikrCounts(records,day){
 const legacy=records.find(r=>r.id===`azkar:${day}`);
 const counts=structuredClone(legacy?.data||{});
 const actions=records.filter(r=>r.id.startsWith(`dhikr-action:${day}:`))
  .sort((a,b)=>a.updatedAt-b.updatedAt||a.id.localeCompare(b.id));
 for(const {data:{set,item}} of actions){
  if(!item){delete counts[set];continue;}
  if(!Object.hasOwn(counts,set))Object.defineProperty(counts,set,{value:{},enumerable:true,configurable:true,writable:true});
  const setCounts=counts[set];
  const count=Object.hasOwn(setCounts,item)?Number(setCounts[item])||0:0;
  Object.defineProperty(setCounts,item,{value:count+1,enumerable:true,configurable:true,writable:true});
 }
 return counts;
}
