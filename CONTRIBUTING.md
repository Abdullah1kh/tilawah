# Contributing

Thank you for helping make daily Quran reading accessible.

1. Fork the public repository and create a branch.
2. Use Node 24.12+, run `npm ci`, and make the smallest focused change.
3. Add a meaningful test for changed behaviour. Run `npm test`, `npm run build`, and `npm run test:rules` (Java 21+) for data/auth changes.
4. Test keyboard access, mobile layout, offline opening, and readable Arabic. Do not add telemetry, paid dependencies or promotional UI.
5. Submit a pull request explaining the problem, the change and its verification.

Scripture or translation corrections must reference an authoritative source and preserve publisher wording/attribution. Never edit the dataset from memory or use AI-generated verse text.

Use synthetic data in screenshots and tests. Do not commit local Firebase configuration, owner identifiers, private keys, or personal records. Code contributions are MIT; separately licensed content retains its source licence.
