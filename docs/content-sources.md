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

## Dua purposes and offline Roman text

OpenDua v0.0.5 supplies Hisn al-Muslim entry titles, references and Roman text. Tilawah adapts the spelling for plain Roman and uses only full wording matches or identified recitation excerpts. Excerpts keep the matching Arabic beside the Roman, with the complete entry accessible under Source and context. Alternate morning and evening text is labelled. Instructions and narrations are identified by type and do not present the surrounding prose as a recitation. Original Arabic entries remain in azkar.json.

Catalogue https://opendua.org/v0.0.5/catalogue.json
Licence https://opendua.org/licence/data
Attribution is included in public/data/LICENSE.txt.

The reader links Muhammad Jumah recordings when the pinned OpenDua catalogue associates a recording with the displayed wording. Morning and evening variants are matched separately. Links open the publisher's recording online. The Arabic, Roman and source notes are bundled for offline use.

## Roman spelling cross-check

Targeted corrections were checked against the stored Arabic and the published Hisn al-Muslim references. See [opening prayer 30](https://sunnah.com/hisn:30), [morning remembrance 85](https://sunnah.com/hisn:85), [bedtime 108](https://sunnah.com/hisn:108), [distress 120](https://sunnah.com/hisn:120) and [sacrifice 246](https://sunnah.com/hisn:246). Where editions differ, Tilawah follows the Arabic displayed in the app, such as the morning and evening endings in [Tirmidhi 3391](https://sunnah.com/tirmidhi:3391). These corrections are bundled with the existing offline Roman dataset. This pass does not establish an independent review of every entry.
