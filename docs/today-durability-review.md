# Today and device trust: release acceptance record

## Safe to preview in the app candidate
- Show the current Next up hero and a separate Today’s steps disclosure, both bound to the same task selection and today's actual occurrences. Remember the viewing preference for this account on this device only. This preference may change presentation, never rankings, tasks or plans.
- Let a person see and do a configured Tiny version without changing the stored task title, next occurrence, reminder, or habit goal. Until historical mode is durably recorded, the checkmark means this occurrence was finished; progress may not infer Tiny from currently shown text.
- Routine Park changes today’s local routine ordering only. Keep a way to come back, Undo Park, and separate Skip. No check-off, re-earn, schedule shift, or deletion from Park. The routine position is locally durable, not a claim of multi-device state.
- Keep the new widget a Today shortcut until native/device and idempotent occurrence proof is complete. A paused widget must not quietly replay stale, wrong-account, or wrong-date intents.
- Preserve urgent support and explicit human Guardian sharing independently of Stitches, Plus or onboarding.

## Hold cloud-changing daily actions until their invariants pass
The existing synced Rest route writes the day's check-in and a separate rest record; leaving rest through Full can reset custom essentials. Don’t wire the new Today toggle to that route as if it were reversible. A device-only presentation switch must label itself on-device, stay scoped to the day and account, and touch none of the existing rest facts, reminders, progress, care, or check-ins.

A cloud release needs one authoritative owner-and-date occurrence write and one auditable acknowledgment. Key actions by authenticated owner, client operation ID, date in the account’s agreed calendar and immutable task occurrence identity where relevant. Separate visual preference from stored completion variant. Require expected prior revision and refuse stale or incompatible writes, rather than reapplying automatically after sign-out/retry. Derive receipt/score only from authenticated acknowledged state. Never store journal text, task names, or Guardian information in status telemetry.

Rest is a reversible day-level flag and must preserve the pre-rest mode and custom essentials when removed, leave all existing completions and schedules unchanged, and not mask a true no-entry/done history. Demonstrate reads on old clients and data export/restore before enabling alternate writers. Do not advertise "Synced" until the expected server record was read back; On device is an intentional scope, Pending is a queued operation, Needs review is an unresolved mismatch.

## Required before a cross-device or background rollout
- Same task can recur tomorrow but yesterday’s Tiny or parked state cannot travel with it.
- Retry after a lost response is idempotent; two devices cannot double-award or undo a newer confirmed completion.
- Sign out or switch accounts mid-flight; the old result must not show in the new account.
- Rest marking and removal cannot change tasks, reminders, check-off history, goals or sharing; stale offline operations remain reviewable rather than silently winning.
- Simulated daylight saving, midnight while the sheet is open, duplicate notification, and server/network failure. Native widget requires an actual cold/closed-app test, not WebView route proof only.
- Unsupported/old clients get a truthful fallback. Backups distinguish readable files from compatible restore data and identify same-device-only habit fields. Review production migration, tests and exact signed Android/web artifact through the normal release gates.
