<p align="center"><img src="docs/images/brand-banner.svg" alt="Tilawah — Your daily connection with the Quran" width="100%"></p>

# Tilawah · تلاوة

A quiet, offline-first Quran reader. **Open. Read. Close.** Your place, notes and reading history save automatically.

Shared in the spirit of **sadaqah jariyah**. The app is free, open source, ad-free, and has no subscriptions. You can use it locally or deploy your own personal copy using free plans. There is no shared developer database: **each deployment uses its owner's Firebase project**.

> The code is free to use. Hosting providers control their own free plans and may change them. Stay on Firebase Spark and Cloudflare Workers Free with billing disabled; no paid upgrade is required by this app. This repository does not promise unlimited or perpetual free third-party service.

[Open the reading preview](https://abdullah1kh.github.io/tilawah/) · [Deploy your own private sync](docs/deploy.md)

The shared preview saves only on your own device. It is not connected to the author’s Firebase account. To get cloud recovery and reminders, deploy your own configured copy.

## What is included

- All **114 surahs / 6,236 ayahs**, with Arabic and one English translation by Talal Itani, ClearQuran.com.
- A focused reading screen, surah search, bookmarks and private verse notes.
- Daily reading goals, streaks, 28-day activity history and an explicitly labelled hasanat estimate.
- Automatic durable local saves; optional owner-only Firebase cloud syncing and recovery.
- Offline reading after the first complete download, paper/night appearance, and adjustable Arabic text size.
- Installable on iPhone and Android; optional daily push reminders via a free Cloudflare scheduled Worker and Firebase Cloud Messaging.
- Complete source, content licences, app icons, security rules, tests, and setup instructions.

No audio, leaderboards, friends, ads, telemetry, premium tier, or additional translations.

<p align="center"><img src="docs/images/reader-mobile.png" alt="Tilawah reading screen on a phone" width="320"></p>

## Try it locally

Install [Node.js 24.12+](https://nodejs.org/) and Git. Clone or download this repository, open a terminal in its folder, then run:

```sh
npm ci
npm run dev
```

Open the local address printed in the terminal. Quran reading and automatic local saves work without Firebase. Cloud sync stays visibly unconfigured until you connect your own project.

For the actual offline/installable production build:

```sh
npm run build
npm run preview
```

`localhost` is allowed for service workers. A deployed phone installation needs HTTPS. The first visit downloads the app, Quran, translation and fonts; keep it open until Settings says **ready for offline reading**.

## Deploy your own free copy

Follow **[the step-by-step deployment guide](docs/deploy.md)**. It covers creating the free Firebase project, Google sign-in, your owner UID, security rules, and hosting. No programming is needed to enter the configuration.

```sh
npm run setup
npm run build
npx firebase login
npx firebase deploy --config firebase.local.json --only hosting,firestore:rules
```

Do not run the final command before following the guide. The default rules deny everyone; the setup script generates your private owner-specific rules. Keep the same Firebase project and hostname to preserve access to existing progress.

Optional notifications have a separate **[reminder setup guide](docs/reminders.md)**. You can leave reminders off and use every reading feature.

## Install on your phone

### iPhone / iPad

1. Open your deployed HTTPS address in **Safari**.
2. Tap **Share → Add to Home Screen → Add** (on some versions, scroll to find the option).
3. Open the Tilawah icon. Sign in once if you configured cloud sync.
4. Let the offline download finish. Read, close, and return whenever you like.
5. For push reminders, use iOS/iPadOS 16.4 or later and enable them from the installed app's Settings.

### Android

1. Open your deployed HTTPS address in **Chrome**.
2. Tap the browser menu → **Install app** or **Add to Home screen** → confirm.
3. Open Tilawah, sign in once if configured, and let the initial download finish.
4. Optional notifications are enabled in Settings and can be managed in Android's notification settings.

Installation menu labels vary by browser and OS version. No App Store or Google Play account is needed.

## How saving works

```mermaid
flowchart LR
    A[Read / bookmark / write a note] --> B[(Phone: IndexedDB)]
    B --> C[Automatic sync when online]
    C --> D[Firebase Auth: owner only]
    D --> E[(Firestore: private progress)]
    E --> F[Restore after signing in]
    F --> B
    G[Bundled Quran + English + fonts] --> H[Service worker offline cache]
    H --> A
    I[Optional Cloudflare schedule] --> E
    I --> J[Firebase Cloud Messaging]
    J --> K[One gentle phone notification]
```

Local changes are committed before the interface reports success. Notes save on each input, not just when closing the page. Sync retries use stable record IDs; acknowledgements cannot erase a newer edit. An empty server response never replaces local history. Reading the same ayah again on the same day is counted only with the explicit **Count another reading** action.

Normal closing, locking and restarting preserve committed local data. If browser storage is cleared, sign in to restore synced progress. Unsynced changes cannot be recovered after their only local copy is erased. Hosting the source does not back up personal progress; Firestore is the recovery copy.

## Privacy and ownership

- No analytics or advertising SDK is initialized. Google sign-in, Firestore, and optional messaging necessarily communicate with Google; notifications use your platform's push service.
- Access rules permit only the configured owner UID. Knowing the public Firebase client API key does not grant database access.
- Your notes, bookmarks, reading events, email, owner UID, deployment configuration and server keys do not belong in this public repository.
- Local progress remains on a device after sign-out. Use the app only on your own device; signing out stops cloud access, not local storage.
- `.gitignore` excludes local config, owner rules, Firebase state and secret files. Still inspect what you commit. Never put a service-account key in a repository, including a private one.

## Development and checks

```sh
npm test                 # dates, streaks, merge/persistence, content, reminder logic
npm run verify:content   # all verse counts, alignment and snapshot checksums
npm run build            # production bundle and versioned offline cache
npm run test:rules       # Firebase emulator; requires Java 21+
```

[Architecture and data model](docs/architecture.md) · [Brand palette](docs/brand.md) · [Content sources and licences](docs/content-sources.md) · [Release checks](docs/verification.md)

## Contributing and content integrity

Keep the app focused and free. Small fixes, accessibility improvements, translations of the interface, and documentation corrections are welcome. Never edit Quran text to fix a display issue. Report suspected content errors with the surah, ayah, source and evidence; update only from a verified publisher snapshot and regenerate checksums.

## Licences

Application code and original brand artwork: **[MIT](LICENSE)**. Quran assets are separately licensed: Tanzil Arabic terms, ClearQuran CC BY-ND 4.0, compilation CC BY-SA 4.0. Amiri Quran is SIL OFL 1.1. Preserve all required attribution and unchanged scripture/translation wording. See [content licences](public/data/LICENSE.txt).

Tilawah is an independent project. The estimate of hasanat is encouragement, not a definitive statement of reward.
