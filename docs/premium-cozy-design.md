# PlushLife premium cozy redesign

This is a staged implementation, not a claim that every screen has been rebuilt. Current source components and real user data are the baseline. Retain the original mascot, world art, user themes, adaptive-day behavior, data and consent boundaries.

## Screen inventory and next acceptance checks

| Screen or flow | Source entry | Design / acceptance |
|---|---|---|
| Today | today-panel.jsx, app-source.jsx | Compact mascot greeting, mood/energy, one primary next action, daily checklist, conditional schedule and Guardian entry. No redundant cards. |
| Plan | plan-navigation.jsx, tasks-panel.jsx, week-panel.jsx | Distinct today/selected dates, readable task rows, weekly and monthly calendar, habits/routines without duplicate entries. |
| Add/edit task | tasks-panel.jsx | Short required fields, optional advanced settings, existing recurrence semantics, undo and save feedback. |
| Schedule editor | schedule-editor-panel.jsx | Progressive disclosure, readable form controls, recurrence editing only when supported. |
| Routine/habit tools | habit-studio.jsx and existing routine flows | Step-focused player, progress, optional timers, skip/pause without penalty. |
| Care | care-panel.jsx | One relevant care action, clearly grouped tools, favorites when supported. |
| Mood, journal, sleep, activity viewers | viewer-panels.jsx | Distraction-free tools, private notes by default, save status, existing activity actions. |
| Progress | progress-panel.jsx | Actual data, no empty charts, concise weekly overview, rewards access. |
| Rewards and closet | rewards-panel.jsx | Consistent collectible tiles, actual earned/locked state, no duplicate rewards. |
| Guardian (both roles) | guardian-panel.jsx, plush-guardian.jsx | Existing workspace tabs, role-sensitive content, consent, permissions and revocation, notebook and shared tasks. No private data leakage. |
| AI companion | existing companion views | AI identity, clear controls, optional context, accessible conversation. |
| Settings | organized-settings.jsx | Category-first structure, consistent forms, themes, experience, privacy and account controls. |
| Profile/help/safety | info-panels.jsx | Simple profile fields, support, accessible privacy information. |
| Theme selection | theme-world.jsx and existing settings | Preview actual themes, preserve original mascot and saved choice; check contrast in light/dark. |
| Onboarding | gentle-onboarding.jsx | Optional personalization, skip choices, no unwanted starter task duplicates. |
| Login/account switch | landing.jsx, login.html and app-source.jsx | Clear errors, keyboard/autofill, no cross-account data display. |
| Subscription | existing entitlement UI | Actual plan/price only; do not enable hypothetical paid features. |
| Notifications | native bridge and existing notification flows | Correct destination, quiet hours, no duplicate alerts. |
| Shared states | existing screen components | Useful empty/loading/error/offline states, focus management, reduced motion. |

## Navigation implementation

The five destinations are Today, Plan, Care, Progress and Guardian. Contextual Add actions in Today and Plan replace the competing fixed plus button. Native quick-add shortcuts retain their existing handler. Guardian still uses the existing permission-aware workspace, and Care retains its support shortcut. Updated navigation assertions cover selection and swipe boundaries. Device and screen-tour validation remain required.

## Second refinement pass

Implemented on the second design branch: five-tab navigation, previous/next week and return to Today, roomier schedule rows, prominent breathing action, readable private journal and sleep viewer, settings row hierarchy, onboarding touch targets, and theme-aware Today mascot celebration. Existing source features remain in place. These edits do not constitute a full visual redesign of the entire inventory. Device/CI validation remains outstanding until checked. The release process now publishes main builds to internal testing, with a separate approved production promotion (see docs/release-process.md).

## Acceptance before merge

- Run npm ci, npm test, npm run qa:release, npm run web:sync.
- Exercise all listed journeys on Android, including 320/360/390/480px layouts, large text, keyboard, both roles, light/dark themes and reduced motion.
- Verify calendar current day is distinct from selected day.
- Verify no task, account, preference or Guardian data is changed by the visual pass.
- Review before merging: main currently triggers internal Play testing, with a separate production promotion. Do not treat a green unit test as a completed device or visual audit.

## 36-section design review and implementation evidence

Status key: **Changed** = code edited in one of the three design passes, not a claim of complete acceptance; **Existing** = identified current source implementation; **Gap** = not implemented or not supported by current product. Every status still needs the relevant screen/device checks.

| Brief section | Evidence / disposition | Remaining acceptance |
|---|---|---|
| 1 Vision | Changed: shared theme-aware UI, five primary destinations | Owner visual review |
| 2 Global system | Changed: plushlife-fresh.css and shared.jsx, larger controls and surfaces | Consolidate legacy CSS without regressions; measure contrast and font scaling |
| 3 Navigation | Changed and PR 457 validated: navigation.mjs, desktop/mobile maps and swipe tests | Verify deep links and native back on current release |
| 4 Today | Changed: storybook-home, existing check-in and task preview, original mascot celebration | Review every home configuration and mode |
| 5 Plan | Changed: week navigation, contextual task capture, tasks/habits/later/calendar | Review full task and schedule journeys |
| 6 Task editing | Changed: quick-capture and app-source task editor, theme-aware forms | Recurrence-instance editing is not added; verify actual supported schedule semantics |
| 7 Routines | Changed: GuardianTools focused player with saved step, skip/pause and optional focus timer; HabitStudio progress | Verify routine save/pause/resume and timer handoff |
| 8 Care | Changed: care-panel feeling selection, prominent breathing, grouped tools | Review all care activities |
| 9 Comfort activity | Changed: shared tool presentation, focus timer and sleep viewer | Review every supported activity, sound and exit |
| 10 Mood | Changed: viewer-panels mood history and existing check-in workflow | Verify consent and all mood choices; no automatic sharing changes |
| 11 Journal | Changed: private journal editor, save status, existing private reflection search | Verify private vs shared notebooks, history and save retry |
| 12 Bedtime | Changed: theme-aware sleep viewer, existing bedtime routines | Verify sound starts only on request, reduced motion |
| 13 Progress | Changed: week summary, empty-chart safeguards, more-progress labels | Validate actual data for all filters |
| 14 Achievements | Existing: rewards-panel earned and locked badges | Dedicated badge detail/date and filters not implemented |
| 15 Rewards | Changed: rewards-panel, retained guardian-managed reward flows | Verify eligibility, redemption and no duplicates |
| 16 Cozy Guardian | Changed: separate tab, role-sensitive header and existing workspace | Verify privacy and revocation |
| 17 Guardian role | Changed: same role-sensitive workspace and permission-aware source | Verify both account roles and boundaries |
| 18 Invitations | Existing: GuardianPanel connection, consent and pending invitations | Review accept/decline/pause/revoke on device |
| 19 Companion | Changed: automatic support, not human and not AI chat; no new AI calls | AI chat intentionally disabled by current product; do not restore without separate approval |
| 20 Notifications | Existing: native reminders, reminder settings and update surface | A standalone notification inbox is not implemented |
| 21 Settings | Changed: grouped search, larger settings rows and account status | Review all preferences and save feedback |
| 22 Profile | Changed: profile utility, existing name/comfort preferences | Separate avatar/pronoun editing not added |
| 23 Themes | Changed: gallery with optional non-persisting miniature preview, apply/cancel regression test | Verify palette across modes and device sizes |
| 24 Cozy mode | Existing: simple_mode, adaptive day sizes, Baby/Dino presentation, guided routine | Review simplified UI across all tabs; not a new data mode |
| 25 Full mode | Existing: same data and advanced views; retained all features | Verify mode switching and advanced controls |
| 26 Onboarding | Changed: accessible controls, existing optional first task and role choice | Device flow and duplicate prevention |
| 27 Login | Changed: keyboard/autofill and readable privacy copy | Verify email/password/Google sign-in |
| 28 Account switching | Existing: sign-out/sign-in and account isolation tests | A saved-account switcher is not implemented; do not store extra credentials |
| 29 Subscription | Changed: Plus preview and available feature details | Billing explicitly disabled; no invented prices or purchase flow activation |
| 30 Help | Changed: profile navigation and feedback field | Review help and feedback submission |
| 31 Empty states | Existing: task, progress, rewards, journal, Guardian states; touched across passes | Audit every empty secondary view |
| 32 Loading/error/offline | Existing: loading fallbacks, save errors, sync status, offline messages | Device/network interruption tests; no new offline promises |
| 33 Dialogs | Changed: shared safe-area-aware panels, editor controls | Review focus trapping, Android back, overlays; no wholesale bottom-sheet conversion |
| 34 Mascot | Changed: reuse original art with existing happy expression on completion | New sleepy/calm/thoughtful art and animation library not implemented |
| 35 Motion | Changed: reduced-motion rules for updated controls | Audit all animation timing and user/system settings |
| 36 Final requirements | PR 457 passed app tests, screen tour and CodeQL; this pass requires its own CI | Physical-device and owner acceptance, then controlled production promotion |

This is an honest traceability record rather than a completed-design certificate. No database migrations, permission changes, billing enablement, or user-data deletions are part of these changes.
