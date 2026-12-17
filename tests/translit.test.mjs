import test from 'node:test';
import assert from 'node:assert/strict';
import {transliterate} from '../src/translit.js';

test('common dhikr read the way they are taught',()=>{
 const cases={
  'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ':'subḥāna llāhi wabiḥamdihi',
  'الْحَمْدُ لِلَّهِ':'al-ḥamdu lillāhi',
  'اللَّهُمَّ':'allāhumma',
  'بِسْمِ اللَّهِ الرَّحْمَنِ الرَّحِيمِ':'bismi llāhi ar-raḥmāni ar-raḥīmi',
  'لاَ إِلَهَ إِلاَّ اللَّهُ':'lā ilāha illā llāhu',
  'أَسْتَغْفِرُ اللَّهَ':'astaghfiru llāha',
  'وَالسَّلَامُ':'was-salāmu',
  'رَبِّ اغْفِرْ لِي':'rabbi ighfir lī',
  'رَحْمَةً':'raḥmatan',
  'وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ':'wahuwa ʿalā kulli shayʾin qadīrun',
  '.الْحَمْدُ للَّهِ الَّذِي':'. al-ḥamdu lillāhi al-ladhī',
  'وَابْتَلَّتِ':'wabtallati',
  'قَالَ':'qāla',
 };
 for(const [ar,en] of Object.entries(cases))assert.equal(transliterate(ar),en,ar);
});

test('Simple Roman preserves corrected Quranic dua word boundaries',async()=>{
 const {formatSimpleRoman}=await import('../src/texts.js');
 assert.equal(formatSimpleRoman('ibraheemualqawaAAida rabbanataqabbal'),"ibraheemu alqawa'ida rabbana taqabbal");
 assert.equal(formatSimpleRoman('atinafee al-akhiratihasanatan'),'aatinaa fee al-akhirati hasanatan');
});

test('word-based Roman modes keep Quran word boundaries and reject misaligned data',async()=>{
 const {readWordRoman,plainSpelling,usesWordRoman}=await import('../src/word-roman.js');
 const words=['al-ḥamdu','lillahi','rabbi','l-ʿālamīna'].map((text,index)=>({
  char_type_name:'word',position:index+1,transliteration:{text},
 }));
 const data={verse:{verse_key:'1:2',words:[...words,{char_type_name:'end',position:5}]}};
 const source=readWordRoman(data,'1:2');
 assert.deepEqual(source,['al-ḥamdu','lillahi','rabbi','l-ʿālamīna']);
 assert.equal(source.map(plainSpelling).join(' '),"al-hamdu lillaahi rabbi l-'aalameena");
 assert.throws(()=>readWordRoman(data,'1:3'),/reference/);
 const partial={verse:{...data.verse,words:[words[0],words[2]]}};
 assert.throws(()=>readWordRoman(partial,'1:2'),/sequence/);
 assert.ok(usesWordRoman('plain')&&usesWordRoman('words')&&!usesWordRoman('off'));
});
