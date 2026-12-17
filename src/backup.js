const PORTABLE=new Set(['settings','position','dhikr-library','dhikr-choice']);
const portable=r=>r&&typeof r.id==='string'&&(
 PORTABLE.has(r.id)||/^(event|note|bookmark|azkar|tasbih|time|sunnah|dhikr-action|dhikr-collection):/.test(r.id)
);
export function makeBackup(records,now=Date.now()){
 return JSON.stringify({app:'tilawah',version:1,exportedAt:now,records:records.filter(r=>portable(r)).map(({dirty,...r})=>r)});
}
// Returns only records that pass the app's own validation, so a damaged or foreign file cannot corrupt storage.
export function readBackup(text,isValid){
 let data;
 try{data=JSON.parse(text);}catch{throw new Error('This file is not a Tilawah backup.');}
 if(data?.app!=='tilawah'||data.version!==1||!Array.isArray(data.records))throw new Error('This file is not a Tilawah backup.');
 const records=data.records.filter(r=>portable(r)&&isValid(r));
 return {records,exportedAt:Number(data.exportedAt)||0,skipped:data.records.length-records.length};
}
