# Optional free daily reminders

Reading and cloud saving work without this component. For reminders while the app is closed, a server scheduler is required; a browser timer cannot do this reliably on iPhone. This implementation uses **Cloudflare Workers Free** for the schedule and **Firebase Cloud Messaging** for push. Do not enable Firebase Functions or Blaze.

## Requirements

- Your configured Firebase Spark project, owner UID and working cloud sync.
- A Cloudflare account on Workers Free, without upgrading the Workers plan.
- HTTPS installation; iPhone/iPad requires iOS 16.4+ and Add to Home Screen.
- A one-time Google service account stored only in Worker secrets. Treat its private key as a password; do not paste it into chat or commit it.

## 1. Firebase messaging

Project settings → Cloud Messaging → Web configuration → Web Push certificates → Generate key pair. Copy the **public** key into the setup script's optional FCM Web Push key field. Rebuild/redeploy.

If prompted, enable the Firebase Cloud Messaging API and FCM Registration API for your project. These do not require a paid Functions deployment. If a workflow asks to link billing, stop and check you selected the right service.

## 2. Server identity

In Google Cloud Console for the same project, create a dedicated service account named `tilawah-reminders`. Grant **Firebase Cloud Messaging API Admin** (`roles/firebasecloudmessaging.admin`) and **Cloud Datastore User** (`roles/datastore.user`). Do not grant project Owner or Editor.

Create/download its JSON key for this server-only integration. Extract `client_email` and `private_key` locally and store them as secrets below. Keep the original in a password manager if needed, then remove any temporary loose copy. Never put this JSON into the frontend or either repository. Firestore server credentials bypass client security rules; this is why the key must stay server-side.

## 3. Deploy the scheduler

Install the official Cloudflare CLI locally in the project if needed:

```sh
npm exec --yes --package=wrangler -- wrangler login
cd reminders
npm exec --yes --package=wrangler -- wrangler secret put FIREBASE_PROJECT_ID
npm exec --yes --package=wrangler -- wrangler secret put OWNER_UID
npm exec --yes --package=wrangler -- wrangler secret put GOOGLE_CLIENT_EMAIL
npm exec --yes --package=wrangler -- wrangler secret put GOOGLE_PRIVATE_KEY
npm exec --yes --package=wrangler -- wrangler deploy
```

Each secret command prompts for its value. Paste the private key as the value, not a shell command argument. Use only the project ID/owner UID from your private installation. Check the Cloudflare dashboard still shows Workers Free. The Worker has no public HTTP send endpoint and runs every five minutes.

## 4. Enable on the phone

Open the installed app → Settings → reminder time → **Enable reminder**. Allow notifications once. Wait for **Saved & synced**. Pick a time a few minutes ahead for a real-device test, with today's reading goal still incomplete.

Expected: one generic notification in the 15-minute window following the chosen local time. Completing your daily goal suppresses it. Switching reminders off syncs the disabled flag. Keep the app online long enough for that change to reach the server.

## Behaviour and limitations

- Reminders are best-effort. Device Focus, notification settings, connectivity, expired subscriptions and provider outages can delay/prevent delivery.
- Cron checks are idempotent by local day. The server claims the day before sending; a crash after that claim can skip that day's notification instead of sending duplicates.
- An expired FCM token is disabled server-side. Re-enable reminders in the installed app to register a current token.
- This is one installation/phone per owner. Enabling reminders on a second phone replaces the previous token.
- The worker uses Web Crypto signing and fixed Google API endpoints, with no third-party runtime dependency. Real Cloudflare execution must be checked against its Free CPU limit before calling a deployment verified.

Official references: [Firebase Web Messaging](https://firebase.google.com/docs/cloud-messaging/web/get-started), [Cloudflare Cron](https://developers.cloudflare.com/workers/configuration/cron-triggers/), [Apple Web Push](https://webkit.org/blog/13878/).
