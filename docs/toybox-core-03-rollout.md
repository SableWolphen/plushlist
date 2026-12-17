# Toybox 03 rollout map

The approved Toybox 03 review covers all nineteen design ideas. This map distinguishes what the current release actually provides, what's in the routines and amounts candidate, and what still needs a production implementation. Candidate behavior is not live until the exact combined tree is tested and published.

| # | Approved design | Release status and next gate |
|---|---|---|
| 1 | One-tap capture, preview, reorder, device quick actions | First release: Today Done/Undo, supported once/weekly text preview and Plan. Next candidate adds keyboard routine Move up/down; device actions still need offline merge/replay verification. |
| 2 | Forgiving consistency | First release: gentler Today and rest stays optional. Candidate: separate partial/lighter/full and an explicit any-day calendar quota; no penalty and no retroactive goal. |
| 3 | Tasks vs. habits | First release: separate task and habit creation. Candidate links existing tasks and habits into a private routine. Subtasks and priorities still need product work. |
| 4 | Optional plush and rewards | First release: original plush, room and Rewards separate; bedtime stories, room packs and quilt archive removed from the UI, existing data retained. |
| 5 | Opt-in reminders, Done/Snooze, optional location | Existing time/reminder functionality unchanged. Make actionable device notifications a separate release; location later, no permission prompts during onboarding. |
| 6 | Offline, sync, export, no-account start | Candidate device-private logs work without a connection; existing Done must use the separate per-occurrence sync repair. Cross-device private log reconciliation, independent CSV/JSON and anonymous local start are separate gates. |
| 7 | Passive health/activity | Concept only. Source/consent/correction and no duplicate or Guardian exposure before any supported metric launches. |
| 8 | Ordered routines | Candidate in Plan › Habits and Today; pause/reload, skip, or continue. Completed checkmarks use the existing task+date keys and must receive positive durable acknowledgment. Initial implementation is one ordered routine, not named multiple routines. |
| 9 | A personal why | Existing optional private Habit Studio text is retained. Private photo and new placement still need work; no prompt or sharing changes here. |
| 10 | Visual progress | Separate Progress candidate uses the same week/day contract and an accessible list on desktop and phone. Evaluate month screen flows independently. |
| 11 | Habit alternatives and focus | Existing cut-back goals, optional replacement text and timer are retained. Device blockers are a later opt-in concept. |
| 12 | Free core, explicit extras | No new paywall or subscriptions in this candidate. Do not imply new local/no-account launch until that path is shipped. |
| 13 | Measurable partials | Candidate saves exact amount and unit on this device. A target met here is private; only the explicit existing Done adds a completion. Undo restores just the prior entry if a newer save has not replaced it. |
| 14 | Time blocking, optional calendar | Existing personal calendar remains. The new find-a-free-slot and privacy-scoped external availability require their own implementation and tests. |
| 15 | Private context and notes | Existing optional note/mood tools remain. New trend UI must disclose observations and uncertainty. No external sharing. |
| 16 | Daily reset and backlog | Candidate never propagates yesterday's routine to Today. Existing move/archive remain; next backlog UI must only include uncompleted dated one-offs and offer recovery. |
| 17 | Flexible repeats | Candidate: opt-in any-day weekly **target**, not a reminder schedule. Every-N-days and short-month policies need a compatible, reversible series schema and end-to-end tests below. |
| 18 | Device parity | Candidate built on the common web/Android app and checked through responsive signed-in web with intercepted fixtures. Confirm Android startup/shortcuts before Android rollout. Widget, iOS and wearable proofs are separate. |
| 19 | Top 3 and optional matrix | First release shows a Next up, not pinning. Limit to three optional priorities in a future pass; matrix should remain off the default path. |

## Guardrails for the candidate

- An explicitly revisited day and a selected rest day do not launch today's routine. The ordered configuration, paused run, and amount details use the existing account-scoped Habit Studio store; no cross-device promise or schema change. The existing device-private log retention window remains unchanged; the upcoming export/storage stage must address durable long histories.
- The archived task list and its identifiers are untouched. Only current scheduled rows are offered to the routine. Reordering affects new runs, never the existing checked state. A new day starts a new run, not new overdue tasks.
- New weekly targets are optional, Monday–Sunday, and count one qualifying local date at most once. Earlier dates remain in history. Existing rolling-seven-day targets stay rolling until the user chooses to switch. No target or zero logged amounts is not a failure or a reason to change any completion/reward/Guardian row.
- The signed-in browser smoke runs with a fake intercepted account. Its device-only flag deliberately skips actual routine Done/Undo until the cross-device-safe setter is present. The release gate must run without that flag on the exact combined tree.

## Why not write every-N or monthly using today's fields?

`tracker_tasks` carries weekly schedule fields and straightforward `once`/`range` types. App readers in `assets/plush-schedule.js` and Guardian's aggregate function in `supabase/migrations/20261020131407_guardian_progress_summary.sql` do not know the extra rules and fall through as if they occur. Saving a new type in the old fields could silently show a monthly task daily on an older Android build or send reminders at the wrong time. Keeping a private shadow rule only in this browser would also disagree with the synced app and backup.

Before writing those shapes:

1. Add one canonical, normalized owner-authored rule per existing task identity using an additive schema only after the readers have a safe compatibility path. No copying or deleting task IDs or interpreting old rows as rules. Require explicit start date and either anchored every N days or monthly day + “use last day”/“skip that month.” Use calendar civil dates, not elapsed timestamp milliseconds.
2. Keep a fail-closed older-client fallback: avoid any new-type row that older readers can treat as scheduled daily. The temporary fallback must be verified against every currently distributed web/Android reader (including reminder/widget/Guardian aggregate) before enabling writes. If not feasible, hold new authoring until the legacy range is retired. Rollback disables new writes but preserves the original task and the new private rule.
3. Cover every reader and writer: Today, Plan and calendar, duplicate/move/archive/edit, weekly/monthly denominators, calendar notification and native widget, backup/restore/rollback, and the Guardian count path. No private goal name, amount, or personal detail added to sharing defaults. Connect any unreadable fallback using the existing account gate, not broad new RLS grants.
4. Prove independently with local fixtures: local midnight and two DST crossings, year turn, leap and non-leap February, both short-month choices, weekends, an edited anchor and bounded paused/archived dates. Complete, Undo, reconnect and reload use occurrence IDs from the same rule resolver; a rest or an unavailable date is never treated as Done.
5. Write only after the exact upgraded readers and migration, prior-client smoke, and browser/Android modal have passed, with the next three dates shown before any save. Do not apply a production migration as part of the routines/amounts candidate.
