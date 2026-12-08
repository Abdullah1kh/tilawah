# Release verification

Checked on 8 December 2026.

- 16 automated app tests pass: Quran integrity, dates/streaks, conflict recovery, IndexedDB durability, Firebase SDK registration, reminder midnight handling, malformed restore data and subpath offline cache.
- 4 Firestore emulator tests pass: owner isolation, malformed writes, immutable history, reinstall collisions and newer-note preservation.
- Production build succeeds at `/tilawah/` for GitHub Pages. Vite reports a large bundle warning; it is cached for offline use.
- Ego Chromium at 390 × 844: direct jump to 2:255 did not record unread verses; bookmark, note and reading position survived an offline reload. Document width remained 390 px.
- A simulated IndexedDB quota failure leaves the note draft open for retry.
- Runtime dependency audit reports no known vulnerabilities. Development-only Firebase CLI dependencies still have upstream audit advisories; do not process untrusted archives with the CLI. No forced major downgrade was applied.

## Pending external checks

No personal Firebase project or Cloudflare reminder Worker has been configured. Production Google login, cloud recovery, scheduled delivery and physical iPhone installation/restart/background notifications remain unverified. The shared preview uses device-only storage. Browser storage eviction or clearing can remove that copy.

The bundled scripture snapshot passes integrity/alignment checks; this is not a scholarly review of every verse.
