# Architecture and data model

Tilawah is a static Vite application. The Quran and fonts ship with the app; no API, backend or sign-in is required to render a verse after the initial download.

| File | Responsibility |
|---|---|
| `src/app.js` | Reading, library, journey, notes, settings and installation UI |
| `src/core.js` | Calendar arithmetic, streaks, letter estimate and merge/acknowledgement rules |
| `src/store.js` | IndexedDB records, atomic reading/position transactions |
| `src/cloud.js` | Google identity and incremental Firestore synchronization |
| `scripts/build-sw.mjs` | Versioned app/offline cache and generic push handler |
| `firestore.rules` | Deny-by-default owner access and record validation |
| `scripts/setup.mjs` | Interactive public-client configuration and owner rules generator |
| `reminders/worker.js` | Optional scheduled Firestore check and FCM delivery |

## Local records

An IndexedDB record has `{id, kind, data, updatedAt, dirty}`. Kind is one of `event`, `position`, `note`, `bookmark`, `settings`, `reminder` or the local-only `local` sync cursor. Personal data never goes in app caches, build assets or Git.

- A first daily reading uses the stable ID `event:YYYY-MM-DD:SURAH:AYAH`; explicit repeat readings add a UUID.
- Reading event and next position are committed in one transaction. A failed transaction does not advance the reader.
- Each input event queues a note write immediately. A newer note edit is never cleared by an acknowledgement for an older write.
- Cloud records omit local `dirty` and add a server `syncedAt` timestamp. The local cursor requests incremental remote changes with a one-second overlap. Stable IDs make overlap/retry idempotent.
- Existing cloud reading events are canonical, including after reinstall. Mutable records use last-write-wins by edit timestamp; upload transactions recheck the cloud version before writing. This is intentionally a single-owner, primarily single-phone app, not collaborative editing.
- Reading history is immutable in client rules. Notes can be emptied and bookmarks disabled without destructive document deletion.

## Sync lifecycle

```mermaid
sequenceDiagram
    participant Reader
    participant Phone as IndexedDB
    participant Cloud as Firestore
    Reader->>Phone: Save mutation / event
    Phone-->>Reader: Commit succeeded
    Note over Reader,Phone: Interface now reflects saved state
    Phone->>Cloud: Pull changes since server cursor
    Cloud-->>Phone: Merge canonical events and newest mutable versions
    Phone->>Cloud: Transactionally upload pending records using stable IDs
    Cloud-->>Phone: Write acknowledged
    Phone->>Phone: Clear dirty only if version unchanged
```

Malformed restored records remain in local storage for recovery but are excluded from rendering and upload. Initial reading timezone is retained locally without overwriting restored cloud preferences. Cloud failure never erases pending records. The app reports sync pending without blocking reading. Signing out leaves local data on the personal device.

## Dates and spiritual estimates

A reading event stores its local calendar day and daily goal snapshot. Date comparisons use calendar-day arithmetic in UTC after obtaining the user's configured local day; daylight-saving transitions do not turn a day into 23/25-hour arithmetic. Goal changes apply tomorrow. Historical day keys are retained after timezone changes.

Hasanat is estimated as ten times counted Arabic Unicode letters in user-marked readings, excluding vowel/recitation marks, numbers, punctuation and elongation. It is not a theological guarantee or an exact scholarly orthographic count.

## Security boundaries

Only the configured Firebase UID can access `users/{uid}/records`. All client record kinds and sizes are validated. Delivery markers are server-only. Firebase client configuration is public by design, while service-account private keys are server secrets and never included in the app.

The reminder Worker sends only to fixed Google OAuth, Firestore and FCM API hosts. It does not accept public send requests or fetch arbitrary subscription URLs. A generic notification carries no note text. A server-side day marker prevents repeated cron triggers from duplicating reminders.

## Offline and updates

The build hashes all bundled assets and generates a new service-worker cache name. Installation succeeds only when all assets cache successfully. Activation cleans only previous Tilawah app caches, never IndexedDB. A waiting update activates after old app windows close. The browser retains control over eviction; requesting persistent storage does not override its policy.
