# PlushLife UI Source of Truth

The approved reference screenshots are the visual target for the product. UI work should preserve this hierarchy and feeling instead of inventing a separate design language per screen.

**Current editable design reference:** [PlushLife Figma](https://www.figma.com/design/eBLbFMK9vXYqZr2xbNuL51), page **PlushLife • Reference source of truth** (node `189:44`). Older explorations and dated refinement concepts are not alternative navigation specifications. Compare a change against the running app and this reference rather than combining several historic layouts.

## Screens

Home, Progress, Care, Calendar, Add / Edit Task, Plush / Rewards, Tasks, Habits, My Story, Settings, Schedule Editor, Themes, and Guardians / PlushSupport must look like one PlushLife app. "Little Jobs" is Baby Mode’s themed label for Tasks, not a separate screen or data type. Dino Mode may label Tasks as "Dino Missions"; both modes use the same underlying task data.

## Shared visual system

- Script-like PlushLife wordmark with pink heart.
- Compact mobile-first hierarchy and dense-but-breathable card spacing.
- Soft rounded cards, pale translucent surfaces, low-contrast borders, warm shadows.
- Theme-aware rounded bottom navigation: **Today · Plan · Care · Progress · Guardian**. Guardian appears for Guardian accounts and active connections or invitations. Everyone can open Guardian from Care. The header date opens Calendar and the gear opens Settings. Progress groups My Plush & Rewards, the monthly memory book and adventures together. Today starts with a single next step on full days in simple mode. Expand the list to see all tasks and undo completions. Task creation lives in Tasks and contextual Add actions; do not introduce a duplicate fixed Add button.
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

Desktop and mobile use the same five destinations: Today, Plan, Care, Progress and Guardian. Plan contains Today’s tasks, Habits, Later and Calendar, with one Edit schedule action. Search lives in Plan instead of a repeated footer. Today starts with the checklist and four daily actions; the Smart Care Schedule and secondary tools live in More for today without another nested More options drawer. Guardian opens Support immediately, including pending invitations and shared progress when supporting someone. Outgoing invitations and relationship management live in Sharing. Shared details remain consent-gated and optional. Personal appearance, reminders and account controls remain in Settings.

Today is the daily workspace: expand the checklist in place (completed tasks remain visible), add a one-time task with one field, edit a task in a dialog, and read or edit today’s schedule without switching dashboards. Keep the short default preview and respect Tiny/Rest modes. Repeating tasks, imports, habit experiments and the broader calendar remain in Plan. Successful create/edit operations invalidate the warm-start cache so a reload does not briefly show old task data.


Care uses one section selector: Calm, Sleep, Guided steps, History. Check-in and Journal stay directly accessible. Calm starts with a feeling or Breathe; its full tool library is optional. Sleep and guided paths open directly, with no second navigation row. Cozy Space is an optional drawer at the bottom.

Guardian uses Support, Together, Sharing in both roles. Support is the landing view for requests, task suggestions, rewards and notes; caregivers see shared progress and help actions there. Sharing contains invitations, relationship permissions, pause/revocation, care agreements and the Cozy card. Reward lists appear once, and opening a view sends nothing or changes no consent.

Progress keeps one selector (Overview, My story, Care areas) and the Plush shortcut in place in every view. Experiments are optional. Settings starts with four searchable groups and allows direct switching between them: Personalize includes text/accessibility and the phone widget; Reminders includes rest/vacation; Privacy includes suggestion boundaries; Account includes Help and the Plus preview. Names and advanced Today customization are optional drawers. The Plush collection uses Outfits, Badges and Memories. The automatic Guardian keeps one Support/Tasks/Routines/Rewards selector, one mailbox and one keepsake history; other tools are optional. Onboarding shows a name and a first task, with the product explanation optional. Schedule editing retains its direct Save day action, verified save feedback, draft recovery and optional copy/temporary-extra tools.


## Calmer Guardian workspace

Guardian opens on Overview, with one row for Overview, Tasks, Check-ins, Reference and Agreement. Sharing & permissions remains a separate, explicit action in the relationship header; existing support requests, rewards and Together remain available from Overview. Relationship content is loaded through the existing consent-gated API. The overview shows only active tasks and deliberately shared entries in the selected agreement, never private check-ins.

What changed is an optional in-page destination on desktop and mobile. Its unread indicator is cleared only by an explicit, confirmed Mark as read action. Daily check-ins and journaling no longer auto-open at sign-in or in the evening; existing buttons open them in the content slot. Settings also opens in-page. Destructive confirmations remain dialogs.

Local visual checks: run web:sync, then node scripts/preview-calm-guardian.cjs and serve www/. The calm-preview.html page uses synthetic data and real components without authenticating or contacting Supabase. It is not a live authorization test.

## Shared mobile workspace presentation

Today, Plan, Care, Progress, Guardian and the inline tools share the foundation in assets/calm-guardian.css. Theme worlds supply palette and scenery rather than alternate page structures. Section selectors use pl-workspace-tabs with wrapping, unbroken labels and 44px controls. Calendar owns its date navigation; the Plan week strip is omitted in Calendar view. Collection and task pages suppress the generic ToolPanel heading when they provide their own page heading. Check-in follows the global masthead. User-defined Today card ordering uses integer CSS order values.

For a full-app local review, run web:sync, then node scripts/preview-mobile-app.cjs and serve www/. Open mobile-preview.html. This loads the actual app and lazy components with an in-memory sample SDK; its preview-only CSP blocks remote connections and workers. The helper does not alter the production index. This is visual/interaction evidence, not live authorization or physical-device verification. Preview preferences may persist locally under the sample account. New assets must remain in the service-worker shell list for offline use.
