// A backup is every stored record as JSON; sync bookkeeping is left out because it belongs to one device.
const SKIP=new Set(['syncmeta','local-defaults']);
export function makeBackup(records,now=Date.now()){
 return JSON.stringify({app:'tilawah',version:1,exportedAt:now,records:records.filter(r=>!SKIP.has(r.id)).map(({dirty,...r})=>r)});
}
// Returns only records that pass the app's own validation, so a damaged or foreign file cannot corrupt storage.
export function readBackup(text,isValid){
 let data;
 try{data=JSON.parse(text);}catch{throw new Error('This file is not a Tilawah backup.');}
 if(data?.app!=='tilawah'||!Array.isArray(data.records))throw new Error('This file is not a Tilawah backup.');
 const records=data.records.filter(r=>!SKIP.has(r?.id)&&isValid(r));
 return {records,exportedAt:Number(data.exportedAt)||0,skipped:data.records.length-records.length};
}
