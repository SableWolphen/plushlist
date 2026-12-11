// Pop-ups the app shows on its own take turns: only one is on screen at a
// time, the rest wait and show after it closes, and none repeat needlessly.
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import { buildSync } from "esbuild";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const app = fs.readFileSync("src/app-source.jsx", "utf8");
const core = fs.readFileSync("src/components/today-panel-core.jsx", "utf8");

// --- One queue, in a fixed order -------------------------------------------
const queueStart = app.indexOf("const autoPopupToShow = (() => {");
assert.ok(queueStart > 0, "the pop-up queue exists");
assert.equal(app.indexOf("const autoPopupToShow", queueStart + 10), -1, "there is only one pop-up queue");
const queue = app.slice(queueStart, app.indexOf("})();", queueStart));
const order = ["onboarding", "check_in", "daily_journal", "weekly_kickoff", "intro_intention", "celebration", "reward_moment", "notification_nudge", "busy", "badge_toast", "guardian_surprise"];
let last = -1;
for (const slot of order) {
  const at = queue.indexOf(`"${slot}"`);
  assert.ok(at > last, `${slot} is in the queue, after the slot before it`);
  last = at;
}
assert.match(queue, /onboardingStep > 0/, "nothing else shows over the welcome steps");
assert.match(app, /popupBlockingModalOpen = !!\([^)]*recentlyDeletedTask/, "toasts wait while the Undo bar is up");
assert.match(app, /popupBlockingModalOpen = !!\([^)]*editTaskDraft/, "toasts wait while a task editor is open");
// The queue is worked out before the effects that read it run.
assert.ok(queueStart < app.indexOf('if (autoPopupToShow !== "badge_toast")'), "the badge timer reads the queue");
assert.ok(queueStart < app.indexOf("if (syncStatus === \"loading\")"), "the queue is set before any early return");

// --- Each pop-up renders only on its turn -----------------------------------
assert.match(app, /autoPopupToShow === "badge_toast" && badgeCelebration && \(/, "the badge toast waits its turn");
assert.match(app, /autoPopupToShow === "guardian_surprise" && guardianSurprise && \(/, "the Guardian toast waits its turn");
assert.match(app, /rewardMoment=\{autoPopupToShow === "reward_moment" \? rewardMoment : null\}/, "the outfit card waits its turn");
assert.ok(app.includes('weeklyKickoffShowing={autoPopupToShow === "weekly_kickoff"}'), "Today knows when the Monday card is up");
assert.ok(core.includes("weeklyKickoffShowing={weeklyKickoffShowing}"), "Today passes it on to the storybook");

// --- Nothing is pushed straight into the page any more ----------------------
assert.ok(!app.includes('document.createElement("div");\n    notice.id = "pl-guardian-unlock"'), "Guardian rewards no longer inject their own fixed note");
assert.ok(!app.includes("document.body.appendChild(notice)"), "no pop-up bypasses the queue");
assert.match(app, /setGuardianSurprise\(\(previous\) =>/, "Guardian rewards go into the queue and batch together");

// --- Timers start when a toast is visible, and one chime per moment ---------
assert.match(app, /if \(autoPopupToShow !== "badge_toast"\) return undefined;\s*playChimeOnce\(\);/, "the badge chime plays when the toast actually shows");
assert.match(app, /if \(autoPopupToShow !== "guardian_surprise"\) return undefined;[\s\S]{0,120}setGuardianSurprise\(null\), 8000/, "the Guardian toast closes itself");
assert.equal((app.match(/(?<!function )playCelebrationChime\(\)/g) || []).length, 1, "every chime goes through the one-per-moment helper");
assert.match(app, /now - lastChimeAtRef\.current < 15000/);

// --- The full-day celebration shows once per day ----------------------------
assert.ok(!app.includes('saveMascotCollection({ ...mascotCollection, lastCelebratedDate: "" })'), "unticking a task no longer re-arms the celebration");
assert.ok(app.includes("mascotCollection.lastCelebratedDate === period.date"), "the celebration still checks today's date");

// --- The older page scripts wait for the app's queue -------------------------
const growth = fs.readFileSync("assets/growth-loop.js", "utf8");
const polish = fs.readFileSync("assets/experience-polish.js", "utf8");
const reflection = fs.readFileSync("assets/weekly-reflection-window.js", "utf8");
assert.match(app, /root\.dataset\.plushlifePopup = autoPopupToShow \|\| ""/, "the app tells the page what it is showing");
assert.match(growth, /if \(count !== 1 \|\| document\.documentElement\.dataset\.plushlifePopup\) return;/, "the how-did-that-feel note is once a day and waits for the app");
assert.doesNotMatch(growth, /count <= 3/, "no extra Share-week cards on the 2nd and 3rd steps");
assert.match(growth, /plushlife-mascot-reaction"\)\?\.classList\.remove\("is-visible"\)/, "the bigger note replaces the small mascot note");
assert.match(polish, /if \(document\.documentElement\.dataset\.plushlifePopup\) return;\s*if \(document\.getElementById\("plushlife-growth-toast"\)\) return;\s*showMascotReaction/, "one tap, one note");
assert.match(reflection, /document\.documentElement\.dataset\.plushlifePopup\) \{\s*scheduleMaybeShow/, "the weekly look-back waits while the app shows something");
assert.match(reflection, /if \(window\.__plushlifeAutoPopupShownThisVisit\) return;/, "the weekly look-back is saved for the next visit after another pop-up");
assert.match(reflection, /plushlife:weekly-kickoff-done:/, "on Mondays the new-week card goes first");

// --- Monday: the weekly story waits while "A new week begins" is up ----------
const build = buildSync({ entryPoints: ["src/components/storybook-home.jsx"], bundle: true, write: false, format: "esm", platform: "browser", target: "es2022", loader: { ".jsx": "jsx" } });
globalThis.React = React;
globalThis.window = { PlushLifeThemeCopy: { worlds: { soft: { asset: "soft" } } } };
window.PlushLifeSchedule = createRequire(import.meta.url)("../assets/plush-schedule.js");
const { StorybookHome } = await import("data:text/javascript;base64," + Buffer.from(build.outputFiles[0].text).toString("base64"));
const monday = "2026-12-14";
const props = {
  userId: "popup-test",
  rows: [{ key: "a", label: "Drink water" }],
  period: { date: monday },
  weeklyHistory: [{ progress_date: "2026-12-12", completed_keys: ["a"] }],
};
const withStory = renderToStaticMarkup(React.createElement(StorybookHome, props));
assert.ok(withStory.includes("pl3-week-today"), "on Monday the weekly story has its own card on Today");
const quiet = renderToStaticMarkup(React.createElement(StorybookHome, { ...props, weeklyKickoffShowing: true }));
assert.ok(!quiet.includes("pl3-week-today"), "while the Monday card is up, the story is not a second card on Today");
assert.ok(quiet.includes("pl-storybook-lookahead") && quiet.includes("Our little week"), "the story is still in Looking ahead");

// Small notes from an earlier tick step aside when a bigger moment arrives.
assert.match(app, /autoPopupToShow && autoPopupToShow !== "busy"\) \{\s*document\.getElementById\("plushlife-growth-toast"\)\?\.remove\(\);\s*document\.getElementById\("plushlife-mascot-reaction"\)\?\.remove\(\);/, "earlier small notes step aside for the celebration");
// A reward note under the checklist scrolls into view, so it never holds the queue unseen.
const reward = fs.readFileSync("src/components/reward-moment.jsx", "utf8");
assert.ok(reward.includes("scrollIntoView"), "the reward note is brought into view");
// The first step of the day is not called "another one".
assert.ok(/if \(count === 1\) return \["First step done/.test(growth), "the first step of the day has its own words");

console.log("Pop-up queue checks passed: one at a time, in order, no repeats.");
