# GitHub Actions guide

The filenames of historical workflows are retained so existing run links remain useful.

| Workflow | When it runs | Purpose |
| --- | --- | --- |
| `closed-testing-version-44.yml` | Manual dispatch only | Historical production release retained for audit/recovery. It no longer runs on every main push. |
| `auto-play-release.yml` | After a successful `CodeQL` run on `main` | The single automatic Google Play publisher. Runs the full tests/build again, resolves an unused Play version, signs, validates, and publishes to the **internal** testing track only. |
| `promote-android-release.yml` | Manual dispatch from `main` | The only way to reach public production. Checks the internal build's gates, then starts, halts, resumes or completes the production rollout; on promote it also deploys the website and moves the `live` branch. See `docs/release-process.md`. |
| `android-release.yml` | Manual dispatch | Signed bundle with user-supplied version; with exact revision authorization it can also upload to internal testing. Shares the same Play concurrency lock. |
| `closed-testing.yml` | Manual dispatch only | Historical version 45 closed-testing retry. It never runs on ordinary main pushes. |
| `deploy-pages.yml` | Called by promotion, or manual dispatch with a main revision | Tests and builds the shared artifact for that revision, then publishes GitHub Pages. No longer runs on every merge. |
| `screen-tour.yml` | Every pull request, every main push, or dispatch | Phone-sized tour of every main page. A passing tour of the exact main revision is required before promotion. |
| `deploy-cloudflare.yml` | Manual dispatch | Verification/fallback publisher for Cloudflare. The connected Cloudflare Git integration owns normal web production deploys. |
| `pr-tests.yml` | Every pull request, or dispatch | Fast gate: full `npm test` plus `npm run web:sync`. Replaces the old path-filtered `gentle-life-checks.yml`. |
| `codeql.yml` | Configured pushes, PRs and schedule | Java/Kotlin, JavaScript/TypeScript and Actions security analysis. |
| `premium-smart-check.yml` | Original personalization branch or dispatch | Historical feature validation; full tests also run in release/deploy workflows. |
| `export-upload-cert.yml` | Dispatch | Export upload certificate for release administration. |

Do not rerun a historical publishing workflow to repair a general app failure. Inspect the failed run and its publishing track first. Only `auto-play-release.yml` should own automatic Play publishing, and only to internal testing. Historical release files remain for auditability, but must stay manual-only so two pipelines cannot race the same Google Play release.

For public Android releases, follow `docs/release-process.md`: merges reach internal testing automatically, and production only through the promote workflow.
