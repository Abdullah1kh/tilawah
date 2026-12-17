// Quran Foundation word-by-word data. Both views keep the source word order.
export const usesWordRoman=mode=>mode==='plain'||mode==='words';
const marks={'ā':'aa','ī':'ee','ū':'oo','ḥ':'h','ṣ':'s','ḍ':'d','ṭ':'t','ẓ':'z','ʿ':"'",'ʾ':"'"};
// Keep the familiar long-vowel spelling for لِلَّهِ, e.g. Quran 1:2.
export const plainSpelling=word=>word==='lillahi'?'lillaahi':word.normalize('NFC').replace(/[āīūḥṣḍṭẓʿʾ]/g,letter=>marks[letter]);

export function readWordRoman(payload,key){
 const verse=payload?.verse;
 if(verse?.verse_key!==key||!Array.isArray(verse.words))throw new Error('Unexpected Quran reference');
 const words=verse.words.filter(word=>word?.char_type_name!=='end');
 if(!words.length||words.some((word,index)=>word?.char_type_name!=='word'||word.position!==index+1||
    typeof word.transliteration?.text!=='string'||!word.transliteration.text.trim())){
  throw new Error('Incomplete Quran word sequence');
 }
 return words.map(word=>word.transliteration.text.trim());
}

export async function fetchWordRoman(key){
 const url='https://api.quran.com/api/v4/verses/by_key/'+key+'?words=true';
 const response=await fetch(url);
 if(!response.ok)throw new Error('Quran word data unavailable');
 return readWordRoman(await response.json(),key);
}
