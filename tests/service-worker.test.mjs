import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
test('offline cache supports a repository subpath without intercepting other apps',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'tilawah-sw-'));
 try{await mkdir(join(dir,'dist'));await writeFile(join(dir,'dist/index.html'),'test');
 execFileSync(process.execPath,[resolve('scripts/build-sw.mjs')],{cwd:dir,env:{...process.env,BASE_PATH:'/tilawah/'}});
 const sw=await readFile(join(dir,'dist/sw.js'),'utf8');
 assert.ok(sw.includes('"/tilawah/index.html"'));assert.ok(sw.includes("url.pathname.startsWith(BASE)"));assert.ok(sw.includes("caches.match(BASE+'index.html')"));
 }finally{await rm(dir,{recursive:true,force:true});}
});
