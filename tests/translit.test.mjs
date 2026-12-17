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
