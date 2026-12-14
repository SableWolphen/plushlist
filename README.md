# PlushLife

PlushLife is a gentle, private routine, habit, self-care, workout, and progress companion with optional Guardian support. PlushList is the adaptive daily checklist inside the app.

## Current status

PlushLife is independently owned and live on Google Play production. Every green merge to `main` publishes automatically as a staged rollout to 20% of people, which `finish-play-rollout.yml` sends to everyone after 48 hours unless it was halted (see `docs/release-process.md`). The web app version lives in `package.json`. Android version codes are not tracked here: `auto-play-release.yml` picks the next unused Play version code at release time, so check the Play Console for the current build.

Everything is free today. PlushLife Plus (extra themes, deeper Progress insights, Guardian extras) is built but switched off until the Play Console subscription exists; everyday care stays free for good. See `docs/plushplus-billing-plan.md`.

## Business pages

`business.html`, `plans-preview.html` and `BUSINESS_LAUNCH.md` describe plans and the launch checklist. Payments are not enabled yet. Run `node scripts/test-business-launch.cjs` to check messaging and basic page integrity.

## Hosting

PlushLife currently keeps two web hosts available:

- Cloudflare Workers Static Assets: primary test deployment, built from the generated `www/` directory.
- GitHub Pages: existing production/backup web address while Cloudflare is fully tested.

Cloudflare builds run `npm run web:sync`, which validates the required static files, rebuilds `www/`, copies all app assets, replaces public CDN scripts with locally vendored copies, and deploys only `www/` through `wrangler.jsonc`.

Do not remove GitHub Pages or change the Android `server.url` until Cloudflare login, existing profiles, Supabase requests, notifications, navigation, refresh behavior, service worker, icons, and mobile layout have been tested successfully.

## Required checks

Run these before merging a release:

```bash
npm ci
npm test
npm run web:sync
```

`npm test` runs every check in `scripts/run-tests.mjs`, keeps going after a failure, and ends with a pass/fail summary. Useful variations:

- `npm test -- calendar guardian` runs only checks whose file name contains one of those words.
- `npm test -- --bail` stops at the first failure.

To add a check, create `scripts/test-<name>.(js|mjs|cjs|py)` and add it to the list in `scripts/run-tests.mjs`. The runner fails if a test file exists but isn't listed, so new checks can't be skipped by accident.

Every pull request runs the same checks automatically through `.github/workflows/pr-tests.yml`.

The generated deployment must contain the homepage, authentication pages, legal/support/account-deletion pages, manifest, service worker, icons, application assets, and locally vendored browser dependencies.

## Database setup

Before deploying the adaptive care system for the first time, run `database/plushlife-care-system.sql` in the Supabase SQL editor. It adds adaptive habit labels, mood and energy fields, private care-session outcomes, PlushPath progress, consent-based Guardian support requests, and row-level security policies.

Do not rerun migrations blindly against production. Review the SQL and current migration state first.

## Android releases

Android uses the package name `com.PlushLife`. `auto-play-release.yml` builds, signs, verifies and publishes each green `main` revision to production as a 20% staged rollout. To stop a bad release, run **Promote Android to production** with action `halt` and the version code. Do not change the package name, signing identity or production database as part of routine web-hosting work.

Historical one-off release workflows remain in `.github/workflows/` for auditability. They should not be reused without checking the target version code and release track.

## Ownership and permitted use

Copyright © 2026 Sable Johnston. All rights reserved.

PlushList™ and its original source code, mascot, artwork, interface, written content, and branding are proprietary. This public repository is available for viewing, but no permission is granted to copy, modify, redistribute, host, sell, or create derivative works from it.

See [LICENSE](./LICENSE) for the complete proprietary rights notice. Third-party components remain subject to their respective licenses.
