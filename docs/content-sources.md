# Content sources

Fetched 30 October 2026. Arabic: Tanzil Uthmani Hafs, via https://quran-json.risanb.com/text/uthmani/quran.json. Chapter names/counts from https://quran-json.risanb.com/chapters.json. English: **Translation by Talal Itani, ClearQuran.com**, Allah edition, via https://quran-json.risanb.com/translations/en-itani-allah/quran.json. Each Arabic and English verse string is copied unchanged; only the JSON structure differs.

Arabic terms: https://tanzil.net/docs/text_license — CC BY 3.0 with verbatim-only condition. Full notice is embedded in quran.json and LICENSE.txt. Keep a visible link to Tanzil in the app.

English terms verified at https://blog.clearquran.com/download: CC BY-ND 4.0; the copyright holder explicitly permits conversion/reformatting while requiring unchanged translation wording and credit. Not to be confused with Mustafa Khattab's The Clear Quran. This dataset's translation has no publisher version number; checksums pin this snapshot.

Quran JSON compilation by Risan Bagja: https://github.com/risan/quran-json, CC BY-SA 4.0. The content compilation is distributed on that basis, subject to the original source terms. Code licensing does not replace content licences.

## Numbering and basmalah

114 surahs, 6,236 Hafs-numbered verses. Al-Fatiha 1:1 includes the basmalah. This dataset keeps upstream verse strings exactly, including any opening basmalah within the source's first verse. Do not automatically prepend another basmalah. Surah 9 has no opening basmalah. Any presentation-only separator must not create an extra numbered verse or reading event.

## Font

Amiri Quran Regular by Khaled Hosny, SIL Open Font License 1.1. Source: https://github.com/google/fonts/tree/main/ofl/amiriquran. Full notice: public/fonts/OFL.txt. Font is self-hosted for offline reading.

## Verification

Run `node scripts/verify-content.mjs`. Checks all chapter lengths, verse IDs, nonempty strings, total count, and recorded SHA-256 checksums. This verifies dataset integrity/alignment, not scholarly correctness. Consult the source publishers for corrections; never edit scripture to fix display issues.

Simple Roman uses Quran Foundation resource 57, with plain apostrophes for its ayn and hamza markers. Published dua transliterations come from Fitrahive dua-dhikr, commit 326251f2cf995587304bc55facd8322028d209e4. Entries were matched by Arabic letters and are displayed only for the stored Arabic strings. The dataset license is in public/data/fitrahive-LICENSE.txt.
