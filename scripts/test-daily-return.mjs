// "See you tomorrow" card, reminder offer, quiet-after-done reminders,
// the evening note about tomorrow and the weekly story on Today.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { build } from "esbuild";
import {
  formatReminderTime, isQuietMinute, isWeeklyStoryDay, nextPlushReward, rewardHint, rewardLine,
  shouldOfferReminder, suggestReminderTime,
} from "../src/daily-return.mjs";

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), "utf8");

// --- Next plush reward: any days, never a streak --------------------------
const outfits = [
  { id: "classic", name: "Classic", unlock: { type: "always", count: 0 } },
  { id: "bow", name: "Cozy Bow", badge: "🎀", unlock: { type: "first_step", count: 1 } },
  { id: "glasses", name: "Star Glasses", badge: "🌟", unlock: { type: "care_days", count: 2 } },
  { id: "crown", name: "Dino Crown", badge: "🦖", unlock: { type: "care_days", count: 3 } },
  { id: "scarf", name: "Welcome Scarf", badge: "🧣", unlock: { type: "activity_days", count: 3 } },
  { id: "founders", name: "Founder's Ribbon", unlock: { type: "founding", count: 1 } },
];
let reward = nextPlushReward({ outfits, unlockedIds: ["classic"], progress: { care_days: 1, activity_days: 1 } });
assert.equal(reward.id, "glasses", "closest counted outfit comes first");
assert.equal(reward.remaining, 1);
assert.equal(rewardLine(reward), "1 more caring day until your plush gets Star Glasses 🌟");
assert.match(rewardHint(reward), /don't need to be in a row/);
reward = nextPlushReward({ outfits, unlockedIds: ["classic", "glasses"], progress: { care_days: 2, activity_days: 2 } });
assert.equal(reward.id, "crown", "ties go to the smaller goal");
reward = nextPlushReward({ outfits, unlockedIds: ["classic", "glasses", "crown"], progress: { care_days: 3, activity_days: 1 } });
assert.equal(reward.id, "scarf");
assert.equal(rewardLine(reward), "2 more days with PlushLife until your plush gets Welcome Scarf 🧣");
assert.equal(nextPlushReward({ outfits, unlockedIds: outfits.map((o) => o.id), progress: {} }), null, "nothing left gives no line");
assert.equal(nextPlushReward({ outfits: [{ id: "founders", unlock: { type: "founding", count: 1 } }] }), null, "one-off rewards are never dangled");

// Every real outfit hint for counted kinds says "any N days" (no streak rewards).
const content = read("assets/plush-content.js");
for (const match of content.matchAll(/type: "(care_days|activity_days)", count: (\d+) \}, hint: "([^"]+)"/g)) {
  assert.match(match[3], /any \d+ days/, `${match[3]} must stay an "any days" reward`);
}

// --- Reminder offer ------------------------------------------------------
assert.equal(shouldOfferReminder({ notificationsEnabled: false, completedToday: 0 }), false, "never before a real completion");
assert.equal(shouldOfferReminder({ notificationsEnabled: true, completedToday: 2 }), false, "never when reminders are already on");
assert.equal(shouldOfferReminder({ notificationsEnabled: false, completedToday: 1 }), true);
assert.equal(shouldOfferReminder({ completedToday: 1, dismissedAt: "2026-12-01T10:00:00Z", today: "2026-12-11" }), false, "No thanks is respected for three weeks");
assert.equal(shouldOfferReminder({ completedToday: 1, dismissedAt: "2026-11-01T10:00:00Z", today: "2026-12-11" }), true);

const at = (h, m) => { const d = new Date(2026, 11, 11, h, m); return d; };
assert.equal(suggestReminderTime(at(19, 41)), "19:30", "suggests the time they are using the app");
assert.equal(suggestReminderTime(at(8, 50)), "09:00");
assert.equal(suggestReminderTime(at(23, 10)), "19:30", "quiet hours fall back to an evening time");
assert.equal(suggestReminderTime(at(23, 10), { quietStart: "22:00", quietEnd: "06:00" }), "19:30");
assert.equal(isQuietMinute(22 * 60, "21:30", "04:30"), true);
assert.equal(isQuietMinute(12 * 60, "21:30", "04:30"), false);
assert.equal(formatReminderTime("19:30"), "7:30 PM");
assert.equal(formatReminderTime("00:05"), "12:05 AM");

// --- Weekly story days -----------------------------------------------------
assert.equal(isWeeklyStoryDay("2026-12-13"), true, "Sunday shows the week on Today");
assert.equal(isWeeklyStoryDay("2026-12-14"), true, "Monday shows the week on Today");
assert.equal(isWeeklyStoryDay("2026-12-11"), false, "other days keep it in Looking ahead");
assert.equal(isWeeklyStoryDay("not a date"), false);

// --- Wiring ----------------------------------------------------------------
const app = read("src/app-source.jsx");
const home = read("src/components/storybook-home.jsx");
const card = read("src/components/see-you-tomorrow.jsx");
assert.ok(app.includes("enableNotifications({ reminder_times: [time] })"), "the offer sets one daily reminder time");
assert.ok(app.includes("notification_nudge_dismissed_at: new Date().toISOString()"), "No thanks reuses the existing saved dismissal");
assert.ok(app.includes("returnHook={returnHook}"), "Today receives the card data");
assert.match(app, /const enableNotifications = async \(patchOrEvent\)/);
assert.ok(app.includes('!("nativeEvent" in patchOrEvent) && !("target" in patchOrEvent)'), "a Settings click event is never saved as preferences");
assert.ok(home.includes("<SeeYouTomorrow") && home.includes('{returnHook && !quietDay && completed > 0'), "the card stays off rest days");
assert.ok(home.includes("onEnableReminder={nursery ? undefined"), "no reminder offer in nursery mode");
assert.ok(home.includes("weekStoryOnToday && <section"), "the weekly story gets its own card on Today");
assert.ok(home.includes("hasWeeklyStory && !weekStoryOnToday && <section"), "the drawer never shows the week twice");
assert.ok(app.includes('tomorrowFirstStep: tomorrowPreviewRows[0]?.label || ""'), "the reminder sync knows tomorrow's first step");
assert.doesNotMatch(card.replace(/\/\/.*$/gm, ""), /streak|lose|miss(ed)? out|don't break|hurry/i, "no streak pressure or guilt wording");
assert.match(card, /No thanks/);

// --- Quiet after done: run the real Android scheduler with a fake plugin ----
const bundle = await build({ entryPoints: [new URL("../src/native-bridge.js", import.meta.url).pathname], bundle: true, write: false, format: "iife", platform: "browser", logLevel: "silent" });
const OWNER = "fixture-owner-one";
const FIXED = new Date(2026, 11, 11, 9, 0).getTime();
class FakeDate extends Date {
  constructor(...args) { if (args.length) super(...args); else super(FIXED); }
  static now() { return FIXED; }
}
function runScheduler(options) {
  const scheduled = [];
  const noop = () => Promise.resolve();
  const window = {
    addEventListener() {}, removeEventListener() {}, dispatchEvent() {},
    Capacitor: { Plugins: { LocalNotifications: {
      createChannel: noop, registerActionTypes: noop, addListener: () => {}, cancel: noop,
      getPending: async () => ({ notifications: [] }),
      schedule: async ({ notifications }) => { scheduled.push(...notifications); },
    } } },
    PlushLifeCare: {
      DAY_IDS: ["sun", "mon", "tue", "wed", "thu", "fri", "sat"],
      localDateString: (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`,
      notificationId: (key) => [...String(key)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7),
    },
  };
  const localStorage = { getItem: () => JSON.stringify({access_token:"fixture",user:{id:OWNER}}), removeItem(){} };
  const document = { addEventListener() {}, dispatchEvent() {}, querySelectorAll: () => [], getElementById: () => null };
  const context = vm.createContext({ window, document, localStorage, console: { error() {}, warn() {}, log() {} }, Date: FakeDate, Promise, setTimeout, clearTimeout, CustomEvent: class {}, KeyboardEvent: class {}, Event: class {} });
  vm.runInContext(bundle.outputFiles[0].text, context);
  return window.PlushLifeNativeNotifications.syncDailyReminders({ owner: OWNER, enabled: true, quietStart: "21:30", quietEnd: "04:30", times: ["12:30"], restDates: [], taskReminders: [], ...options }).then(() => scheduled);
}
const dayOf = (n) => n.schedule.at.getDate();
const normal = await runScheduler({});
assert.equal(normal.filter((n) => dayOf(n) === 11).length, 1, "a normal day keeps today's reminder");
const finished = await runScheduler({ todayCompleteDate: "2026-12-11" });
assert.equal(finished.filter((n) => dayOf(n) === 11).length, 0, "nothing pings today once today's essentials are done");
assert.equal(finished.filter((n) => dayOf(n) === 12).length, 1, "tomorrow's reminder still comes");
const stale = await runScheduler({ todayCompleteDate: "2026-12-10" });
assert.equal(stale.filter((n) => dayOf(n) === 11).length, 1, "yesterday's finished day never silences today");

// --- Evening note about tomorrow --------------------------------------------
const evening = { todayCompleteDate: "2026-12-11", tomorrowFirstStep: "Stretch", times: ["12:30", "18:30", "20:00"] };
const done = await runScheduler(evening);
const doneToday = done.filter((n) => dayOf(n) === 11);
assert.equal(doneToday.length, 1, "a finished day keeps one evening note");
assert.equal(doneToday[0].schedule.at.getHours(), 20, "it uses the latest evening slot");
assert.equal(doneToday[0].title, "Tomorrow starts with one small thing");
assert.match(doneToday[0].body, /First up tomorrow: Stretch/);
assert.equal(doneToday[0].actionTypeId, undefined, "no Done or Skip buttons on a note about tomorrow");
assert.doesNotMatch(doneToday[0].body, /streak|miss|lose|hurry/i);
assert.equal(done.filter((n) => dayOf(n) === 12).length, 3, "tomorrow's reminders are unchanged");
const notDone = await runScheduler({ ...evening, todayCompleteDate: "" });
assert.equal(notDone.filter((n) => dayOf(n) === 11 && n.extra.eveningPreview).length, 0, "an unfinished day keeps its usual reminders");
assert.equal(notDone.filter((n) => dayOf(n) === 11).length, 3);
assert.equal((await runScheduler({ ...evening, times: ["12:30"] })).filter((n) => dayOf(n) === 11).length, 0, "no evening slot means no note");
assert.equal((await runScheduler({ ...evening, times: ["22:00"] })).filter((n) => dayOf(n) === 11).length, 0, "quiet hours stay quiet");
assert.equal((await runScheduler({ ...evening, tomorrowFirstStep: "" })).filter((n) => dayOf(n) === 11).length, 0, "nothing planned tomorrow means no note");
assert.equal((await runScheduler({ ...evening, restDates: ["2026-12-11"] })).filter((n) => dayOf(n) === 11).length, 0, "rest days stay quiet");
const discreet = (await runScheduler({ ...evening, discreet: true })).filter((n) => dayOf(n) === 11);
assert.equal(discreet.length, 1);
assert.doesNotMatch(discreet[0].body, /Stretch/, "discreet notifications never show the task");

// --- Render the card -------------------------------------------------------
{
  const { createRequire } = await import("node:module");
  const require = createRequire(import.meta.url);
  const React = require("react");
  const Renderer = require("react-test-renderer");
  globalThis.React = React;
  const cardBuild = await build({ entryPoints: [new URL("../src/components/see-you-tomorrow.jsx", import.meta.url).pathname], bundle: true, write: false, format: "cjs", platform: "node", jsx: "transform", logLevel: "silent" });
  const mod = { exports: {} };
  new Function("module", "exports", "require", cardBuild.outputFiles[0].text)(mod, mod.exports, require);
  const { SeeYouTomorrow } = mod.exports;
  const text = (tree) => JSON.stringify(tree.toJSON());
  const reward = nextPlushReward({ outfits, unlockedIds: ["classic"], progress: { care_days: 1 } });
  let tree;
  Renderer.act(() => { tree = Renderer.create(React.createElement(SeeYouTomorrow, { completed: 0, total: 3, reward })); });
  assert.equal(tree.toJSON(), null, "nothing shows before a completion");
  Renderer.act(() => { tree.update(React.createElement(SeeYouTomorrow, { completed: 1, total: 3 })); });
  assert.equal(tree.toJSON(), null, "no persistent partial card without a reminder to offer");
  let enabledAt = null;
  Renderer.act(() => { tree.update(React.createElement(SeeYouTomorrow, { completed: 3, total: 3, reward, tomorrowFirst: "Stretch", offerReminder: true, suggestedTime: "19:30", onEnableReminder: async (time) => { enabledAt = time; return true; }, onDismissReminder() {} })); });
  assert.match(text(tree), /See you tomorrow/);
  assert.doesNotMatch(text(tree), /Star Glasses|Stretch|progressbar/, "Today does not duplicate Rewards or the Plan for tomorrow");
  const reminder = tree.root.findByType("details");
  assert.equal(!!reminder.props.open, false, "Reminders are optional, not a second call to action");
  assert.equal(enabledAt, null);
  assert.match(text(tree), /Remind me daily at 7:30 PM/);
  const yes = tree.root.findAll((node) => node.type === "button" && node.props.className === "pl3-return-yes")[0];
  await Renderer.act(async () => { await yes.props.onClick(); });
  assert.equal(enabledAt, "19:30");
  assert.match(text(tree), /One gentle reminder a day at 7:30 PM/);
  assert.equal(tree.root.findAll((node) => node.props.className === "pl3-return-offer").length, 0, "the offer closes once it worked");
}

console.log("See you tomorrow card, reminder offer and quiet-after-done reminder, evening note and weekly story checks passed.");
