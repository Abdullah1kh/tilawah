// Record sync: each device pushes what changed and pulls everything newer than its cursor.
// Newest updatedAt wins per record; reading events are never replaced once stored (same rule as the app).
export const LIMITS={batch:500,record:300000,pull:2000};
export function applySync(db,push,since){
 const rejected=[];
 for(const r of push){
  if(typeof r?.id!=='string'||r.id.length>200||typeof r.kind!=='string'||!Number.isFinite(r.updatedAt))continue;
  const body=JSON.stringify({id:r.id,kind:r.kind,data:r.data,updatedAt:r.updatedAt});
  if(body.length>LIMITS.record)continue;
  const old=db.get(r.id);
  if(old&&(old.kind==='event'||old.updated>=r.updatedAt)){rejected.push(r.id);continue;}
  db.put(r.id,r.kind,body,r.updatedAt);
 }
 const rows=db.since(since,LIMITS.pull),sent=new Set(rows.map(x=>JSON.parse(x.body).id));
 // A rejected push means another device has a newer copy; send it back so this device catches up.
 const winners=rejected.filter(id=>!sent.has(id)).map(id=>db.body(id)).filter(Boolean);
 return {records:[...rows.map(x=>JSON.parse(x.body)),...winners.map(b=>JSON.parse(b))],cursor:rows.length?rows.at(-1).seq:since,more:rows.length===LIMITS.pull};
}
// The same rules over a Durable Object's SQLite storage; one "space" per link code.
export function sqlDb(sql,space){
 sql.exec('CREATE TABLE IF NOT EXISTS records(space TEXT,id TEXT,kind TEXT,body TEXT,updated INTEGER,seq INTEGER,PRIMARY KEY(space,id))');
 sql.exec('CREATE INDEX IF NOT EXISTS by_seq ON records(space,seq)');
 let seq=sql.exec('SELECT COALESCE(MAX(seq),0) AS m FROM records WHERE space=?',space).one().m;
 return {
  get:id=>sql.exec('SELECT kind,updated FROM records WHERE space=? AND id=?',space,id).toArray()[0],
  body:id=>sql.exec('SELECT body FROM records WHERE space=? AND id=?',space,id).toArray()[0]?.body,
  put:(id,kind,body,updated)=>{seq++;sql.exec('INSERT OR REPLACE INTO records(space,id,kind,body,updated,seq) VALUES(?,?,?,?,?,?)',space,id,kind,body,updated,seq);},
  since:(after,limit)=>sql.exec('SELECT body,seq FROM records WHERE space=? AND seq>? ORDER BY seq LIMIT ?',space,after,limit).toArray(),
 };
}
