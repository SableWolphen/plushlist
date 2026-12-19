# Cozy Garden: approved full-app design

The December full-app preview is the visual reference. This implementation keeps the same original PlushLife mascot, five destinations and earned items. Use a single web/Android release and verify the same source on both.

| Area | Design contract |
| --- | --- |
| Progress | Month opens first, with care totals, the actual dated calendar, and your routine cards. Week and Year are nearby. Journal and history remain free; Plus comparisons use real supported data only. |
| Today | Upcoming schedule stays compact and near the top. Next up, Tiny version, and Done go before reward shortcuts. Ordinary completion advances quietly and can be undone. |
| Plan | Open Day, Habits, Later or Calendar near the top. Keep quick add/edit, schedule and optional reminder semantics and records. Independent manual daypart storage is not introduced here. |
| Care and Guardian | Keep short care actions, optional check-in and easy-to-find urgent help. Guardian is human-only; review each invitation and change, pause or revoke individual sharing without changing privacy defaults. |
| My Plush and Rewards | A new room begins bare. Preview owned outfits before saving, and preview shop items before spending. Decor categories and seasonal browsing are visible. Retain rooms, purchases, Stitch prices and earned keepsakes. |
| First use and Settings | Existing Google/email-code sign-in remains supported. New setup offers a one-time Task or a daily Habit with an optional Tiny version. Settings starts with familiar essentials, search, and direct Plus preview. |

No new provider, migration, paid checkout, notifications permission behavior, or changes to the store listing are included. Use fixture-only browser testing for first-run retries and save, routine and month selections, Care/Guardian permissions, no-write previews, app access boundaries, and offline navigation.

Do not equate a web deployment with an Android rollout. Require the protected Android compatibility checks, including the independently failing native export gate, before submitting a combined app release.
