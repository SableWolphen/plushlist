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

## Navigation decision requiring review

The current application intentionally has four destinations (Today, Plan, Care, Progress), with Guardian under Care and a dedicated quick-add button. The existing navigation test explicitly enforces that contract. This first visual change preserves it. The proposed five-destination design requires a separate coordinated navigation, swipe, deep-link, responsive layout and regression-test change; do not merely relabel or add a sixth button.

## Acceptance before merge

- Run npm ci, npm test, npm run qa:release, npm run web:sync.
- Exercise all listed journeys on Android, including 320/360/390/480px layouts, large text, keyboard, both roles, light/dark themes and reduced motion.
- Verify calendar current day is distinct from selected day.
- Verify no task, account, preference or Guardian data is changed by the visual pass.
- Review before merging: main currently triggers automatic public Play publishing. Do not treat a green unit test as a completed device or visual audit.
