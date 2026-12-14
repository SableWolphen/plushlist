// "A new week begins" is a real pop-up, and "Write my intention" opens a box you can type in and save.
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const app = read("src/app-source.jsx");
const progress = read("src/components/progress-panel-existing.jsx");

const start = app.indexOf('{autoPopupToShow === "weekly_kickoff" && (');
assert.ok(start > 0, "the new-week card exists");
const card = app.slice(start, app.indexOf("{shareCardOpen && (", start));

assert.match(card, /role="dialog" aria-modal="true"[^>]*aria-labelledby="weekly-kickoff-title"/, "the new-week card is a pop-up dialog");
assert.match(card, /position: "fixed", inset: 0/, "the pop-up covers the screen instead of sitting in the page");
assert.ok(!card.includes("pl-calm-inline-page"), "the new-week card is no longer drawn inline at the top of Today");
assert.ok(card.includes('overflowY: "auto"'), "a long note still scrolls inside the pop-up");

assert.match(card, /onClick=\{startKickoffIntention\}[^>]*>📝 Write my intention for the week/, "Write my intention opens the writing box");
assert.ok(card.includes('aria-label="Weekly intention"') && card.includes("onChange={(event) => setWeeklyIntentionDraft(event.target.value)}"), "the pop-up has a box to type the intention");
assert.ok(card.includes("onClick={saveKickoffIntention}") && card.includes("Save my intention"), "the pop-up saves the intention");
assert.ok(card.includes("disabled={!weeklyIntentionDraft.trim()"), "an empty intention can't be saved");
assert.ok(card.includes("{weeklyIntentionMessage &&"), "a save problem shows in the pop-up");
assert.ok(card.includes("onClick={() => setWeeklyKickoffWriting(false)}"), "Back returns to the new-week card");
assert.equal((card.match(/onClick=\{closeWeeklyKickoff\}/g) || []).length, 2, "the close button and Not right now both close and remember the week");

assert.match(app, /const startKickoffIntention = \(\) => \{\s*setWeeklyIntentionMessage\(""\);\s*setWeeklyIntentionDraft\(weeklyIntentionText \|\| ""\);\s*setWeeklyKickoffWriting\(true\);/, "writing starts from this week's saved intention");
assert.match(app, /const saveKickoffIntention = async \(\) => \{\s*if \(!weeklyIntentionDraft\.trim\(\)\) return;\s*if \(await saveWeeklyIntentionEdit\(\)\) closeWeeklyKickoff\(\);/, "the pop-up closes only after the intention saves");
assert.match(app, /const closeWeeklyKickoff = \(\) => \{\s*markWeeklyKickoffDone\(period\.weekStart\);/, "closing remembers this week's card was seen");

const save = app.slice(app.indexOf("const saveWeeklyIntentionEdit = async () => {"), app.indexOf("const saveWeeklyIntentionEdit = async () => {") + 1400);
assert.ok(save.includes("if (!user) return false;") && save.includes("return false;\n    }") && save.includes("return true;\n  };"), "saving says whether it worked");

// Write my intention from Progress opens the folded section so the box can be seen.
assert.match(app, /const goWriteWeeklyIntention = \(\) => \{[\s\S]{0,200}setProgressView\("overview"\);\s*setWeeklyIntentionDraft\(weeklyIntentionText \|\| ""\);\s*setWeeklyIntentionEditing\(true\);/, "Progress opens on the page that holds the box");
assert.ok(progress.includes("open={directionOpen} onToggle={(event) => setDirectionOpen(event.currentTarget.open)}"), "the weekly direction fold can be opened by the app");
assert.match(progress, /if \(!props\.weeklyIntentionEditing\) return;\s*setDirectionOpen\(true\);/, "writing an intention opens the fold");

console.log("weekly kickoff pop-up tests passed");
