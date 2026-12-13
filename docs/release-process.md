# Release process

**Current setup (owner decision, Dec 12, 2026, later the same day):** there is
no internal or closed testing step. Every merge to `main` that passes the full
tests and CodeQL publishes straight to public Google Play production for
everyone, and the website deploys on every merge (GitHub Pages and Cloudflare,
whose production branch stays `main`). The phone screen tour still runs on
every main revision but does not hold the release. **Promote Android to
production** is kept only to halt, resume or complete a rollout.

**Staged rollout (owner decision, Dec 13, 2026):** each automatic release
starts at 20% of people. **Finish Google Play rollout**
(`finish-play-rollout.yml`) checks twice a day and sends the release to
everyone once it has been out for 48 hours. If Android vitals or error logs
look bad in that window, run **Promote Android to production** with action
`halt` and the version code; the finisher never touches a halted rollout. A
newer merge replaces the release in progress with the new version at 20%. The rest of
this page describes the earlier internal-testing pipeline, kept for reference
in case it is turned back on.

Owner decision, Dec 12, 2026: automatic public production deployment on every
merge is replaced with a controlled pipeline. Nothing reaches the public
Google Play store or the public website until a build has passed every check
and been tried from internal testing.

## The steps

1. **Code quality checks.** Every pull request runs `pr-tests.yml` (full
   `npm test` and the web build), `screen-tour.yml` (every main page on a phone
   screen, light and dark) and CodeQL.
2. **Functionality and security tests.** After merge, `codeql.yml` runs the
   full test suite again, the Android emulator checks and the three CodeQL
   analyses on the exact main revision. `screen-tour.yml` tours that same
   revision.
3. **Android release build.** When CodeQL is green, `auto-play-release.yml`
   builds, signs and validates the bundle and checks it contains the exact
   source revision.
4. **Google Play internal testing.** The same workflow uploads it to the
   **internal** testing track only and confirms Play lists it there. Its run
   summary names the version code.
5. **Release validation.** Install the version from internal testing on a phone
   and try the main journeys: sign in, Today, ticking a task, Plan and the
   calendar, Care, Progress, Guardian, Settings, a reminder firing.
6. **Production promotion.** In GitHub Actions run **Promote Android to
   production** from `main` with action `promote`, the version code (typed
   twice) and a first rollout share (20% by default). It refuses unless the
   version is on internal testing, is newer than production, came from a main
   revision whose CodeQL, Android checks, internal publish and phone screen
   tour all passed. Then it starts the production rollout, deploys the GitHub
   Pages website from the same revision and moves the `live` branch there.
7. **Monitoring and rollback.** See below.

Database migrations are not part of this pipeline. They are applied to the
live database only after the owner approves each one, and must be
backward-compatible with the app version already in production (add, never
remove or rename).

## Monitoring after promotion

For the first day after a rollout starts, check:

- Play Console, Android vitals: crash rate and ANR rate for the new version
  compared with the previous one.
- Supabase `app_error_logs`: new error messages with the new build's revision.
- Supabase logs for edge function errors (`send-due-reminders`,
  `notify-new-note`, `delete-my-account`).
- Any support or feedback messages.

If nothing new appears, run the promote workflow again with action `complete`
(or `resume` at a larger share) to reach everyone.

## Rollback

- **Rollout still in progress:** run the promote workflow with action `halt`.
  Nobody else receives the version; people who already updated keep it.
- **Then, or after a full rollout:** Google Play cannot go back to a lower
  version code. Revert the bad change on `main` with a new pull request. The
  pipeline builds a new, higher version to internal testing; check it and
  promote it as usual.
- **Website:** run **Deploy to GitHub Pages** with the last good main revision.

## Cloudflare

Cloudflare Workers Builds is connected in the Cloudflare dashboard and, until
changed there, deploys every push to `main`. To put it behind promotion too,
set its production branch to `live` in the Cloudflare dashboard (Workers &
Pages, plushlife, Settings, Build). The promote workflow fast-forwards `live`
to each promoted revision.
