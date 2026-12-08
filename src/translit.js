// Transliteration from fully vowelled Arabic (as in Hisn al-Muslim), so pasted duas get one too.
const C={'ب':'b','ت':'t','ث':'th','ج':'j','ح':'ḥ','خ':'kh','د':'d','ذ':'dh','ر':'r','ز':'z','س':'s','ش':'sh','ص':'ṣ','ض':'ḍ','ط':'ṭ','ظ':'ẓ','ع':'ʿ','غ':'gh','ف':'f','ق':'q','ك':'k','ل':'l','م':'m','ن':'n','ه':'h','و':'w','ي':'y','ء':'ʾ','ؤ':'ʾ','ئ':'ʾ','ة':'t'};
const SUN=new Set('تثدذرزسشصضطظلن');
const V={'َ':'a','ِ':'i','ُ':'u'},TAN={'ً':'an','ٍ':'in','ٌ':'un'};
const SHADDA='ّ',SUKUN='ْ',DAGGER='ٰ',MARKS=/[ً-ْٰ]/;
// shortcut: common words spelled without the long ā (Imla'i spelling) get it back; extend the list if a word reads short.
const LONG=[['هَذ','هَٰذ'],['ذَلِك','ذَٰلِك'],['إِلَه','إِلَٰه'],['رَّحْمَن','رَّحْمَٰن'],['لَكِن','لَٰكِن'],['سَّمَوَات','سَّمَٰوَات'],['سَمَوَات','سَمَٰوَات'],['أُولَئِك','أُولَٰئِك']];

function word(w){
 for(const [a,b] of LONG)w=w.split(a).join(b);
 const ch=[...w.normalize('NFC')];let out='',i=0,prev='',single=false,wasl=false;
 const marksAt=j=>{const m=[];while(j<ch.length&&MARKS.test(ch[j]))m.push(ch[j++]);return m;};
 while(i<ch.length){
  const c=ch[i],m=marksAt(i+1),next=i+1+m.length,vowel=m.map(x=>V[x]).find(Boolean),tan=m.map(x=>TAN[x]).find(Boolean),dagger=m.includes(DAGGER);
  // Allah and its forms: lam with shadda then ha.
  if(c==='ل'&&m.includes(SHADDA)&&ch[next]==='ه'){if(/l$/.test(out)&&prev==='')out+='i';out+='llāh';prev='a';i=next+1;const hm=marksAt(i);const hv=hm.map(x=>V[x]).find(Boolean);if(hv){out+=hv;prev=hv;}i+=hm.length;continue;}
  if('اٱ'.includes(c)&&!m.length){
   // Article al-/the wasla alif: silent after a prefix, otherwise sounded.
   const lam=ch[next]==='ل',lm=lam?marksAt(next+1):[],after=next+1+lm.length,am=marksAt(after+1);
   const allah=lam&&!lm.length&&ch[after]==='ل'&&am.includes(SHADDA)&&ch[after+1+am.length]==='ه';
   if(allah){if(!out){out='a';wasl=true;}i=after;continue;}
   // الَّذِي: the article's lam carries the shadda itself.
   if(lam&&lm.includes(SHADDA)){if(!out)wasl=true;out+=(out?'':'a')+'l-';i=next;single=true;continue;}
   const sun=lam&&!lm.length&&SUN.has(ch[after])&&am.includes(SHADDA);
   if(sun){if(!out)wasl=true;out+=(out?'':'a')+C[ch[after]]+'-';i=after;single=true;continue;}
   if(lam&&(!lm.length||lm.includes(SUKUN))&&after<ch.length){if(!out)wasl=true;out+=(out?'':'a')+'l-';i=after;prev='';continue;}
   // A joining alif before a consonant with sukun is silent mid-phrase (وَابْتَلَّتْ → wabtallat), not a long ā.
   if(C[ch[next]]&&marksAt(next+1).includes(SUKUN)){if(!out)out+='i';i=next;continue;}
   if(prev==='a'){out=out.replace(/a$/,'ā');prev='ā';i=next;continue;}
   if(!out)out+='i';
   i=next;continue;
  }
  if('أإآ'.includes(c)){out+=(out?'ʾ':'')+(c==='آ'?'ā':vowel||(c==='إ'?'i':'a'));prev=vowel||'a';i=next;continue;}
  if(c==='ى'){if(prev==='a'){out=out.replace(/a$/,'ā');prev='ā';}else if(!out.endsWith('ā'))out+='ā';i=next;continue;}
  if((c==='و'||c==='ي')&&!m.length){
   const long=c==='و'?'u':'i';
   if(prev===long){out=out.replace(new RegExp(long+'$'),long==='u'?'ū':'ī');prev='';i=next;continue;}
   if(prev==='a'){out+=c==='و'?'w':'y';prev='';i=next;continue;}
  }
  const base=C[c];
  if(base&&!vowel&&!tan&&ch[next]==='ا'){const am=marksAt(next+1);if(am.includes('َ')){out+=am.includes(SHADDA)?base+base:base;out+='ā';prev='ā';i=next+1+am.length;continue;}}
  if(!base){out+=c==='،'?',':c==='؛'?';':c==='؟'?'?':/[\p{L}\p{N}]/u.test(c)?'':c;prev='';i=next;continue;}
  const sound=c==='ة'&&!vowel&&!tan?'h':base;
  out+=m.includes(SHADDA)&&!single?sound+sound:sound;single=false;
  if(tan){if(ch[next]==='ا'||ch[next]==='ى')i=next+1;else i=next;out+=tan;prev='';continue;}
  if(vowel){out+=dagger?'ā':vowel;prev=dagger?'ā':vowel;}else if(dagger){out+='ā';prev='ā';}else prev='';
  i=next;
 }
 return {text:out,wasl};
}
export function transliterate(text){
 const words=String(text).replace(/[()[\]«»﴿﴾]/g,' ').replace(/([.,،:؛!؟])/g,' $1 ').split(/\s+/).filter(Boolean).map(word).filter(w=>w.text);
 return words.map((w,i)=>w.wasl&&w.text.startsWith('allāh')&&i&&/[aiuāīū]$/.test(words[i-1].text)?w.text.slice(1):w.text).join(' ').replace(/\s+([,.:;!?])/g,'$1');
}
