# PlushLife implementation checklist

This checklist follows the work from the main branch at 505ba54. Checked items have an implementation and a repeatable code or browser check. The release record is in the pull request and linked Actions runs. A checked feature does not establish clinical benefit or a live rollout.

## 1. One connected experience
- [x] Keep the original mascot, personal navigation, calendar and manual preferences. Connect care, routines, focus and play through one day.
- [x] Make onboarding and returning after time away easy. No penalties or forced reminders.

## 2. Living companion
- [x] Remember favorite activities, food and hobbies. React to the hour, season and a chosen sky without location access.
- [x] Keep friendship milestones, letters, pets, outfits, spaces and a permanent collection.

## 3. PlushWorld
- [x] Connect Cozy Cottage, Growing Garden, Focus Forest, Dreamland, Serenity Beach, Memory Library, Adventure Camp and Together Park to functioning tools.
- [x] Grow a garden, build a forest, finish quests, craft with stitches and use previously saved blankets.
- [x] Provide seasonal chapters, companion friends and collectible decoration and outfit options. Keep earned items after absences.
- [x] Provide four reversible room packs in the existing free preview. Respect custom choices and never spend stitches to try a pack.

## 4. Today
- [x] Count Tiny as one step and Soft as two at most. Show full progress on Full and no obligations on Rest. Allow expanding and undoing without changing stored history.
- [x] Open “A new week begins” once on Monday as a dismissible modal on Today. Reveal last week’s text only by request. Write and save in place, retry a failed save, and reopen from Progress.
- [x] Size the bottom bar to fit four Cozy destinations or five Guardian destinations. Verify the space after Progress matches the inset before Today, including Mommy Mode.
- [x] Put a two-minute start beside the next step, retain a partial start and keep task completion explicit.

## 5. Mental wellness
- [x] Connect eight common needs to short support choices, private usefulness feedback and always available urgent-help information.
- [x] Offer guided programs for confidence, emotions, getting started, burnout, social worries, sleep, self-talk and independence, plus self-compassion.
- [x] Provide optional guided audio and soundscapes with quiet alternatives.
- [ ] Independent mental health content review and outcomes research.

## 6. Adaptive habits
- [x] Bring minimums, stretches, stacking, replacement routines, weekly targets, difficulty and timing suggestions together. Changes require a tap.
- [x] Keep weekly trials, guided morning and evening routines, review and recovery after a break.

## 7. Human Guardians
- [x] Offer hugs, encouragement, bedtime notes, shared adventures, check-ins, timers, rewards and small starts through existing consented human connections.
- [x] Verify isolation after changing or revoking a link. Never automatically share reflections or care answers.

## 8. A reason to return
- [x] Give morning, afternoon and evening their own optional prompts. Count effort and rest without expiring rewards.
- [x] Show personal activity, return after a break, habit progress and perceived helpfulness. Check aggregate retention reporting without adding trackers.

## 9. Reliability and delivery
- [x] Protect existing saves and handle unavailable storage, account changes and repeat actions. No history rewrites or new permissions.
- [x] Check small-screen navigation, light and dark themes, reduced motion and bundle limits in the web build.
- [ ] Complete physical-device and TalkBack testing, including larger text, Android audio interruptions and overnight resume.
- [x] Run the automated suite, release quality gate and web build.
- [x] [PR #485](https://github.com/SableWolphen/plushlist/pull/485) passed [app and Guardian database tests](https://github.com/SableWolphen/plushlist/actions/runs/49203986537), [CodeQL and Android emulators](https://github.com/SableWolphen/plushlist/actions/runs/49203986589) and [phone checks](https://github.com/SableWolphen/plushlist/actions/runs/49203986640) on revision `e371546`.
- [x] Verify [website deployment](https://github.com/SableWolphen/plushlist/actions/runs/49205531081) and [main screen tour](https://github.com/SableWolphen/plushlist/actions/runs/49205531155) for `a0c31e2`. All 36 themed screens, seven pop-up scenarios and 141 button checks passed. The dark-mode audit flagged a light-colored breathing icon.
- [x] Verify [Android production upload](https://github.com/SableWolphen/plushlist/actions/runs/49205531117/job/151376433926) for `a0c31e2`. The Play check returned version 2242 (1.0.2242), in progress on the production track with a configured 20% rollout.
- [x] [Follow-up #487](https://github.com/SableWolphen/plushlist/pull/487) covers workshop contrast, private narration, the Monday dialog, weekly editing, the navigation bar and room packs. The pull request carries the follow-up release evidence.
- [ ] Verify full rollout separately after the observation period. Check real-device behavior and live permission enforcement with test accounts.
- [x] Leave pricing and paid entitlements unchanged. Live transaction testing belongs to a separate billing launch.


## Verification guide

| Area | What to exercise | Repeatable evidence |
| --- | --- | --- |
| Today and return visits | Choose Tiny, Soft or Rest. Check and undo a task. A partial timer never ticks it automatically. | `test-storybook-home.mjs`, `test-gentle-day-tools.cjs`, `test-gentle-onboarding.cjs`, `plushworld-tour.mjs` |
| Companion and world | Explore eight places from Today. Try the workshop, quest, garden and sleep sounds. Use saved blankets under My Plush → Dress up. Reload. | `test-plushworld.mjs`, `test-room.mjs`, `plushworld-tour.mjs` |
| Support and progress | In Care, choose a short pause or one of nine five-part programs. Rate or skip. Review and clear answers in Progress. | `test-plushworld.mjs`, `plushworld-tour.mjs` |
| Habits | Set an optional goal, log a minimum, try a cue, switch accounts and start a guided routine. | `test-habit-studio.cjs`, `plushworld-tour.mjs` |
| Human Guardians | Switch people with a draft open. Disable permission during a load. Reject pending, revoked and misaddressed links. | `test-together-corner.cjs`, `test-guardian-access-acceptance.mjs`, `test-guardian-agreements.mjs` |
| Reporting | Use only precomputed aggregate counts. The optional `d30Eligible` and `d30Retained` follow the D7 convention. Omitted or zero-denominator cohorts have no reported rate. | `test-business-kpi-report.cjs` |
| Release | Build once, then serve the same files throughout each tour. Check no surprise prompt interrupts the end of a day. | `npm test`, `npm run qa:release`, `npm run web:sync`, `screen-tour.mjs`, `popup-tour.mjs`, `phone-audit.mjs` |

The tours use local fixture accounts. Install Playwright as in the existing screen tour workflow, then run each with `node scripts/<tour>.mjs www <output-directory>`. Use `node scripts/plushworld-tour.mjs www plushworld-tour` for the new end-to-end route at 390 and 320 CSS pixels. The browser checks cover navigation, labels, saved state, layout and actions. They cannot confirm a physical Android device or a real account.

## Data and product boundaries

- Daily goals are a view over the existing task record. Plan still shows the schedule. Counts, reminders and history on the server retain their existing meanings.
- Room, quilt, feedback and focus updates are per account on this device. Changing devices or clearing app storage can remove local keepsakes. Focus totals use seconds, with one tree per five accumulated minutes. Weekly habit counts include each date at most once.
- No new database migration, background permissions, trackers, paid gates, push campaigns or external speech service. Reading uses an available local English voice. All stories and practices remain readable without it.
- Returning after a gap counts. Time spent in the app is not a success metric. No pressure to log a diagnosis, maintain a streak or share sensitive information. Care usefulness is optional and private. Existing urgent-help information remains accessible without a purchase or a quest.
- Personal suggestions describe recorded activity only. Practice copy is original everyday self-care content. General background for review includes [WHO’s stress guide](https://www.who.int/publications/i/item/9789240003927) and [NIMH’s self-care guidance](https://www.nimh.nih.gov/health/topics/caring-for-your-mental-health). Neither organization has reviewed PlushLife.
