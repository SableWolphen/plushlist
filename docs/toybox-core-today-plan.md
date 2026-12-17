# Toybox 03: Today and Plan, first core increment

- **Today** keeps the original plush and gently gives the default light theme a stitched garden. Other themes and rest choices retain their art and existing controls. The next actionable item appears before check-in, with one Done action. In compact Today the row stays in place for Undo; if the Undo is focused we do not expire it. Afterward, completed items can still be reopened in the task list and completed section.
- **Plan** retains day, calendar, habits, later, and existing reorder/move tools. Quick Add is discoverable by its label instead of only a plus. One-field capture still saves an ordinary task immediately; a schedule phrase needs review first. A task and a habit use the existing stored task identity and habit metadata, not a second collection.
- **Supported capture:** once today or tomorrow, daily, weekdays/weekends, and explicit weekly weekdays, with an optional unambiguous clock after the schedule phrase. A regular repeating task remains a task. Unclear phrases are kept verbatim in the draft. The user can choose existing controls manually. This does not implement every-N-days, any-days-per-week quotas, monthly short-month behavior, or natural-language guessing in those cases.
- **Data path:** no migration, existing task keys and completion history continue to work, accepted dates use the existing scheduler, and retries retain the existing account-scoped deduplication and progress write order. A task inserted in parallel with a refresh does not replace the rest of the most recent in-memory list.
- The next slice can add actual Top 3 pinning, named ordered routines, quantity/partial, and new progress and calendar states. This increment does not enable passive data, notification access, instant free-standing local accounts, or integrations.

## Verification

```sh
npm ci
npm test
npm run qa:release
npm run web:sync
# With Playwright installed separately and Chromium available:
CHROME_BIN=/path/to/chromium node scripts/toybox-core-tour.mjs www /tmp/toybox-tour
npm run android:sync
```

The browser test opens the shipped web entry with a pre-upgrade account fixture; the backend and socket are local fixtures. It exercises typed-schedule confirmation and fallback, late response/Undo ordering, offline replay, and the Plan Habits save. It does not prove a physical Android device, live permissions or store rollout.
