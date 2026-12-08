# Deploy Tilawah on free Firebase Spark

Allow one setup session. Daily reading needs no manual backups or save buttons.

## 1. Create the free project

1. Visit [Firebase Console](https://console.firebase.google.com/) using your own Google account.
2. Create a project with any available ID. Disable Analytics; Tilawah does not use it. Do not enable Gemini/AI, App Hosting or paid integrations.
3. Confirm the plan is **Spark** and no Cloud Billing account is linked. Do not upgrade to Blaze.
4. Under Project settings → General, add a **Web app** (`</>`). Copy its `apiKey`, `appId`, `messagingSenderId` and `projectId`. These are browser configuration values, not private service credentials.
5. Build → Firestore Database → Create database. Choose **Standard edition**, a nearby location, and **production mode**. Do not choose test mode. Use the default database.
6. Build → Authentication → Get started → Sign-in method → **Google** → Enable. Choose your support email and save. Do not enable paid SMS/phone authentication.

## 2. Prepare the code

Install Node.js 24.12+ and Git, clone/download the repository, then open its folder in a terminal:

```sh
npm ci
npm run setup
```

Enter the public web configuration. Leave Owner UID and notification key empty on the first pass. Choose `public` for an installation with both iOS/Android help, or `private` for iOS-only help.

The script writes ignored files:

- `public/config.json`: client configuration, owner UID and optional public Web Push key.
- `.firebaserc`: project selection.
- `firestore.owner.rules`: owner-specific rules.
- `firebase.local.json`: deployment configuration selecting those rules.

These must not be committed to the public repository. The public template contains no developer account or project.

## 3. Initial deployment and owner identity

```sh
npm run build
npx firebase login
npx firebase deploy --config firebase.local.json --only hosting,firestore:rules
```

Select only your new project. If any step requests billing/Blaze, stop: this app does not require it.

Open the printed `https://YOUR_PROJECT.web.app` address. Open Settings and sign in with your chosen Google account. Since the owner has not yet been configured, the app shows **your account UID** and does not upload/read cloud data. Copy that UID.

Rerun `npm run setup` with the same web configuration and the UID. Rebuild and deploy again with the same commands. Reload the app. It should show **Saved & synced** after the first sync. Check Authentication → Settings → Authorized domains if sign-in fails; the Firebase-provided hosting domains should be included. Add only domains you control.

## 4. Verify before relying on sync

1. Mark an ayah read and add a test note.
2. Check Firestore → `users / YOUR_UID / records` to confirm the records exist.
3. Reopen the installed app offline and confirm the note is present.
4. Restore using a second browser profile signed into the same owner account. Never clear your only copy to test recovery before verifying its cloud copy.
5. Confirm rules deny a different Google account. `npm run test:rules` tests this against a local emulator.

One installation is designed for one owner. Others should deploy their own copy. Do not open the database to all authenticated users to make sharing easier.

## 5. Updates and redeployment

Keep `config.json`, `.firebaserc`, `firebase.local.json`, and the owner rules in a secure personal backup or private deployment repository. They identify your deployment but are not secret server keys. Keep passwords and private service-account keys in a password manager/service secret store, never Git.

To restore a checkout, run `npm ci`, restore those configuration files, run `npm run build`, log in to Firebase CLI, and deploy. Use the **same project ID and owner UID** to access your existing cloud data. A new project creates an empty database; it is not a data migration.

A service worker installs a complete new cache before activating it. Close all Tilawah tabs/windows and reopen to activate a waiting update. App updates do not delete personal records.

## Cost boundaries

Current Spark includes 50,000 Firestore reads and 20,000 writes per day, 1 GiB stored data, and limited free Firebase Hosting capacity. This app bundles scripture rather than reading every ayah from the database and syncs incremental updates. A personal installation should be well inside these allowances, but quotas and provider terms can change.

No Cloud Functions, Cloud Storage bucket, paid domain, SMS, or subscription is required. Stay on Spark with billing unlinked: exhausted quotas stop the affected service instead of incurring usage charges. The already-installed offline reader can continue saving locally.

Official references: [Firebase plans](https://firebase.google.com/docs/projects/billing/firebase-pricing-plans), [Firestore quotas](https://firebase.google.com/docs/firestore/quotas), [Hosting quickstart](https://firebase.google.com/docs/hosting/quickstart).

## Optional: free reading-only GitHub Pages

For a hosted copy without an account/backend, fork the public repository. Under Settings → Pages, select **GitHub Actions** as the source. The included Pages workflow builds and publishes the app at the repository subpath. This mode saves only on the device unless you separately configure Firebase; it does not provide cloud recovery by itself.

The workflows run only for public repositories, where standard GitHub-hosted runners are free. Private editions deliberately skip Actions to avoid using private Actions allowances. You can deploy the private edition manually using Firebase CLI.
