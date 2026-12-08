# Reminders (free, Cloudflare only)

Tilawah sends a notification 20 minutes after each adhan (after-salah azkar) and one at a chosen bedtime (before-sleep azkar). Prayer times use the phone's location with the Karachi method and Hanafi Asr. No Firebase or sign-in is needed.

A small Cloudflare Worker (`reminders/`) runs every five minutes on the Workers Free plan. It stores one paired phone in Workers KV: its push subscription, location rounded to about 1 km, timezone and bedtime. Notifications are standard Web Push (RFC 8291 encryption, RFC 8292 VAPID) using Web Crypto, with `adhan` for prayer times.

## Deploy

```sh
npm exec --yes --package=wrangler -- wrangler login
cd reminders
npm exec --yes --package=wrangler -- wrangler kv namespace create REMINDERS   # put the id in wrangler.toml
node ../scripts/vapid-keys.mjs                                                # prints the public key and private JWK
npm exec --yes --package=wrangler -- wrangler secret put VAPID_PRIVATE_JWK    # paste the private JWK
npm exec --yes --package=wrangler -- wrangler deploy --var VAPID_PUBLIC_KEY:<public key>
```

Set `ALLOWED_ORIGINS` and `VAPID_SUBJECT` in `wrangler.toml` to your site. Then set two GitHub repository variables so the site build knows the service: `REMINDER_URL` (the worker's workers.dev URL) and `VAPID_PUBLIC_KEY`. Push to redeploy.

## On the phone

iOS 16.4 or later. Open Tilawah from the Home Screen (not a Safari tab) → Settings → **Turn on reminders**, allow notifications and location, then **Send a test**. After travelling, tap **Update location & bedtime**.

## Notes

- The first phone to turn reminders on is paired; others are refused. To re-pair, delete the `owner` key: `wrangler kv key delete owner --binding REMINDERS --remote`.
- Delivery is best-effort: Focus modes, notification settings and connectivity can delay or hide notifications.
- If Apple reports the subscription expired, the worker forgets it; turn reminders on again in the app.
