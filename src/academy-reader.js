import {getDocument,GlobalWorkerOptions} from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

GlobalWorkerOptions.workerSrc=workerUrl;
const cacheName='tilawah-academy-v1';
const base=import.meta.env.BASE_URL;
const pdfUrl=para=>`${base}data/academy/${para}.pdf`;
const paras=Array.from({length:30},(_,i)=>i+1);

async function pdf(cache,para,signal){
 const url=pdfUrl(para),cached=await cache.match(url);
 if(cached)return cached;
 const response=await fetch(url,{signal});
 if(!response.ok||response.headers.get('content-type')?.split(';')[0]!=='application/pdf')throw new Error('PDF unavailable');
 await cache.put(url,response.clone());
 return response;
}

export function mountAcademyReader(root,startPara){
 const by=id=>root.querySelector('#academy-'+id);
 const para=by('para'),pageInput=by('page'),frame=by('frame'),status=by('status'),progress=by('progress');
 const save=by('save'),prev=by('prev'),next=by('next'),meter=by('meter');
 const downloadIcon=save.innerHTML;
 let downloading=false,paused=false;
 const controller=new AbortController();
 const cachePromise=caches.open(cacheName);
 let loading,pdfDoc,painting,revision=0,paintRevision=0,page=1;
 para.value=String(startPara);
 function toggle(){
  prev.disabled=!pdfDoc||page<=1;
  next.disabled=!pdfDoc||page>=pdfDoc.numPages;
  pageInput.disabled=!pdfDoc;
 }
 async function paint(number){
  if(!pdfDoc)return;
  const doc=pdfDoc,version=++paintRevision;
  painting?.cancel();
  page=Math.max(1,Math.min(doc.numPages,Number(number)||1));
  pageInput.value=page;
  toggle();
  try{
   const source=await doc.getPage(page);
   if(controller.signal.aborted||version!==paintRevision)return;
   const full=source.getViewport({scale:1});
   const width=Math.min(frame.clientWidth||640,840);
   const scale=width/full.width;
   const viewport=source.getViewport({scale:scale*Math.min(window.devicePixelRatio||1,3)});
   const canvas=document.createElement('canvas');
   canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
   canvas.style.width=width+'px';
   canvas.setAttribute('aria-label',`Para ${para.value}, PDF page ${page}`);
   painting=source.render({canvasContext:canvas.getContext('2d'),viewport});
   await painting.promise;
   if(controller.signal.aborted||version!==paintRevision)return;
   frame.replaceChildren(canvas);
   status.textContent=`Page ${page} of ${doc.numPages}`;
   try{localStorage.setItem('tilawah-academy-place',JSON.stringify({para:Number(para.value),page}));}catch{}
  }catch(error){
   if(error.name!=='RenderingCancelledException'&&!controller.signal.aborted&&version===paintRevision)status.textContent='Could not display this page.';
  }
 }
 async function countSaved(){
  const cache=await cachePromise;
  const keys=new Set((await cache.keys()).map(req=>new URL(req.url).pathname));
  return paras.filter(n=>keys.has(pdfUrl(n))).length;
 }
 async function showSaved(){
  const count=await countSaved();
  if(controller.signal.aborted)return;
  meter.value=count;
  if(!paused)progress.textContent=count===paras.length?'All 30 Paras are ready offline.':`${count} of ${paras.length} Paras saved on this device.`;
  if(!downloading&&!paused&&count===paras.length){
   save.disabled=true;
   save.textContent='Ready offline';
  }
  return count;
 }
 async function open(number,target){
  const version=++revision;
  ++paintRevision;painting?.cancel();
  void loading?.destroy();pdfDoc=null;toggle();
  frame.replaceChildren();status.textContent=`Opening Para ${number}…`;
  try{
   const data=await (await pdf(await cachePromise,number,controller.signal)).arrayBuffer();
   if(controller.signal.aborted||version!==revision)return;
   loading=getDocument({data,isEvalSupported:false,useSystemFonts:false});
   const document=await loading.promise;
   if(controller.signal.aborted||version!==revision)return;
   pdfDoc=document;pageInput.max=document.numPages;
   await paint(target);await showSaved();
  }catch{
   if(!controller.signal.aborted&&version===revision)status.textContent='This Para could not open. Connect to the internet to download it.';
  }
 }
 save.onclick=async()=>{
  downloading=true;paused=false;
  save.disabled=true;
  save.textContent='Downloading…';
  try{
   const cache=await cachePromise;
   for(const number of paras){
    await pdf(cache,number,controller.signal);
    await showSaved();
   }
   if(await showSaved()!==paras.length)throw new Error('Offline pack incomplete');
  }catch{
   if(!controller.signal.aborted){
    paused=true;
    progress.textContent='Download paused. Tap Retry to continue when connected.';
    save.textContent='Retry download';
   }
  }finally{
   downloading=false;
   if(!controller.signal.aborted){
    save.disabled=!paused&&meter.value===paras.length;
    if(save.disabled)save.textContent='Ready offline';
    else if(!paused)save.innerHTML=downloadIcon;
   }
  }
 };
 para.onchange=()=>void open(Number(para.value),1);
 prev.onclick=()=>void paint(page-1);next.onclick=()=>void paint(page+1);
 pageInput.onchange=()=>void paint(pageInput.value);
 let saved;
 try{saved=JSON.parse(localStorage.getItem('tilawah-academy-place')||'null');}catch{}
 void showSaved().catch(()=>{progress.textContent='Offline storage unavailable.';});
 void open(startPara,saved?.para===startPara?saved.page:1);
 return ()=>{controller.abort();painting?.cancel();void loading?.destroy();};
}
