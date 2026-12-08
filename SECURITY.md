# Security

Do not publish personal notes, account identifiers, tokens, service-account keys, or database exports in an issue or pull request. Reproduce issues with synthetic data. For a vulnerability, use the repository's private security reporting feature if enabled; otherwise report a minimal non-sensitive description and request a private channel.

The application is designed for a single owner per deployment. Never replace owner-only rules with `allow read, write: if true`. Never use production Firestore test mode. A public Firebase API key is not an authorization boundary; rules and Firebase identity are.

Server keys belong in Cloudflare secrets or an equivalent secret store, not in source control. If a key is exposed, revoke it in Google Cloud IAM and replace the Worker secret. Removing a file in a later commit does not erase earlier Git history.

The dependency lockfile includes explicit patched transitive versions where needed. Run tests and the Firebase rules emulator when updating them; do not blindly apply `npm audit fix --force` because it may downgrade the SDK or change APIs.
