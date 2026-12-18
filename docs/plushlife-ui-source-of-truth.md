# PlushLife UI Source of Truth

The approved reference screenshots are the visual target for the product. UI work should preserve this hierarchy and feeling instead of inventing a separate design language per screen.

**Current editable design reference:** [PlushLife Figma](https://www.figma.com/design/eBLbFMK9vXYqZr2xbNuL51), page **PlushLife • Reference source of truth** (node `189:44`). Older explorations and dated refinement concepts are not alternative navigation specifications. Compare a change against the running app and this reference rather than combining several historic layouts.

## Screens

Home, Progress, Care, Calendar, Add / Edit Task, Plush / Rewards, Tasks, Habits, My Story, Settings, Schedule Editor, Themes, and Guardians / PlushSupport must look like one PlushLife app. "Little Jobs" is Baby Mode’s themed label for Tasks, not a separate screen or data type. Dino Mode may label Tasks as "Dino Missions"; both modes use the same underlying task data.

## Shared visual system

- Script-like PlushLife wordmark with pink heart.
- Compact mobile-first hierarchy and dense-but-breathable card spacing.
- Soft rounded cards, pale translucent surfaces, low-contrast borders, warm shadows.
- Theme-aware rounded bottom navigation: **Today · Plan · Care · Progress**. Guardian is a separate workspace reached from Care and Settings, with an explicit Today shortcut only when a real invitation is waiting. The Care tab stays selected in the Guardian workspace. The header date opens Calendar and the gear opens Settings. Progress groups My Plush & Rewards, the monthly memory book and adventures together. Today starts with one Next up, Done, and a Tiny version when the step has one. Open Options for the list, timer, or another suggestion. Routine Park only moves today’s local routine order, not a task due date or checkmark. Earned Stitches remain visible in Rewards and the routine result without a floating toast. Task creation lives in Tasks and contextual Add actions; do not introduce a duplicate fixed Add button.
- Date pill and circular settings control in the header.
- Illustrated/cozy hero treatment before utility content.
- Pastel gradients, tiny hearts/stars/plants, plush imagery, and friendly iconography.
- Controls stay readable and accessible; decoration never blocks interaction, text, dialogs or Android keyboard controls.
- Keep the mobile navigation and safe-area clearance consistent rather than layering extra blank padding across multiple nested containers.
- The app should feel encouraging and collectible without adding pressure.

## Theme rule

All themes use the same layout. A theme may change only color, ambient artwork, small decorative motifs, and mood styling. **The original mascot artwork, outline, colors and proportions remain unchanged**; costumes may add accessories but do not redraw the character.

Approved theme family:

1. Dino
2. Baby Mode
3. Lavender
4. Pink
5. Mint
6. Peach
7. Night
8. Strawberry
9. Cloud / Blue

Dino and Baby Mode are product modes/treatments layered on the shared architecture; the seven appearance palettes remain persistent theme choices.

## PlushSupport / Guardians

PlushSupport uses the same rounded cards, header treatment, tabs, soft buttons, spacing, and active theme. It includes My Support / People I Support style navigation, check-ins, supportive messages, invitations, and permission controls. Privacy rules and existing sharing boundaries must never be weakened for visual reasons.

## Non-negotiables

Do not redesign or reorder the approved hierarchy without an explicit product request. Do not make utility screens look clinical, corporate, or like a separate admin app. Do not make cards or menus oversized. Do not hide existing functionality to achieve the visual treatment. Keep behavior stable while upgrading presentation.


## Streamlined navigation

Today, Plan, Care and Progress are always available. Guardian joins the bottom bar for Guardian accounts, connections and invitations. Anyone can reach Guardian from Care.

- **Today** shows one suggested task in Simple Today. Start opens a two-minute timer. Done marks the task complete and offers Undo. Skip for now rotates the unfinished suggestions on this screen. It leaves due dates and reminders alone. Show all includes completed tasks and keeps short-day goals intact. Rest days stay quiet.
- **Plan** groups tasks and habits for the selected day. The plus opens one composer below the date. One-time tasks default to that day. Habits, Later, Calendar and Edit schedule remain available.
- **Care** starts with Calm down, Feel better and Sleep. Urgent help stays visible in each section. Find the journal in Feel better, wind-down tools and sounds in Sleep, and guided programs in Calm down. Daily paths, Care history, Guardian and Cozy Space remain accessible below.
- **Progress** opens on This week with a weekly chart, wins, intentions, review, achievements and memories. My story and Care areas each show their own content.
- **PlushWorld** uses Room, Shop and Adventures. Comfort and My album are available in Room. Decorations and plush settings expand on request.
- **Settings** has five searchable groups. Personalize includes accessibility and widgets. Notifications & Reminders includes rest and vacation. Privacy & Data covers suggestions and backups. Help & Feedback and Account are separate.

## Guardian workspace

People lists human Guardians and their connection status. Incoming invitations open for review and remain reachable from People. Adding someone opens a separate invitation form. Shared brings together to-dos, rewards, feelings, notes, time together and agreements. Existing consent rules still apply to every shared activity.

Permissions shows one person at a time. Selecting a name in People opens that person's controls. Changing the selection never grants access. A removed selection must not silently switch to another person's settings. The person receiving support retains control of permissions, pausing and revocation.

What changed is an optional in-page destination on desktop and mobile. Its unread indicator is cleared only by an explicit, confirmed Mark as read action. Daily check-ins and journaling no longer auto-open at sign-in or in the evening; existing buttons open them in the content slot. Settings also opens in-page. Destructive confirmations remain dialogs.

Local visual checks: run web:sync, then node scripts/preview-calm-guardian.cjs and serve www/. The calm-preview.html page uses synthetic data and real components without authenticating or contacting Supabase. It is not a live authorization test.

## Shared mobile workspace presentation

Today, Plan, Care, Progress, Guardian and the inline tools share the foundation in assets/calm-guardian.css. Theme worlds supply palette and scenery rather than alternate page structures. Section selectors use pl-workspace-tabs with wrapping, unbroken labels and 44px controls. Calendar owns its date navigation; the Plan week strip is omitted in Calendar view. Collection and task pages suppress the generic ToolPanel heading when they provide their own page heading. Check-in follows the global masthead. User-defined Today card ordering uses integer CSS order values.

For a full-app local review, run web:sync, then node scripts/preview-mobile-app.cjs and serve www/. Open mobile-preview.html. This loads the actual app and lazy components with an in-memory sample SDK; its preview-only CSP blocks remote connections and workers. The helper does not alter the production index. This is visual/interaction evidence, not live authorization or physical-device verification. Preview preferences may persist locally under the sample account. New assets must remain in the service-worker shell list for offline use.
