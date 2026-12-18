#!/usr/bin/env node
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const source = fs.readFileSync(path.join(root, "assets", "weekly-reflection-window.js"), "utf8");
const entitlements = fs.readFileSync(path.join(root, "assets", "entitlements.js"), "utf8");
const failures = [];
const expect = (value, message) => { if (!value) failures.push(message); };

expect(source.includes("day === 0") && source.includes("getHours() >= 18"), "legacy eligible Sunday evening is still recognizable");
expect(source.includes("day === 1 || day === 2"), "legacy eligible Monday and Tuesday are still recognizable");
expect(source.includes("plushlife:weekly-reflection-ready:v1"), "weekly reflection should remember each surfaced week locally");
expect(source.includes('window.localStorage.setItem(storageKey(now), "shown")'), "weekly reflection remembers the surfaced week");
expect(source.includes("plushlife-weekly-reflection-open") && source.includes("plushlife-weekly-reflection-later"), "weekly reflection should offer a gentle open-or-dismiss choice");
expect(source.includes("plushgrowth") && source.includes("growth"), "weekly reflection should route into the existing Growth view");
expect(/No catching up/i.test(source), "weekly reflection should preserve the no-catch-up tone");
expect(!source.includes("scheduleMaybeShow") && !source.includes("DOMContentLoaded"), "the legacy summary is manual and never interrupts a visit");
expect(source.includes("plushlife:weekly-reflection-request") && !source.includes("new MutationObserver"), "weekly reflection opens by choice rather than interrupting home");
expect(source.includes("reflectionLines") && source.includes("habitProfiles"), "weekly reflection should use local learned patterns when available");
expect(!source.includes("fetch("), "weekly reflection must remain local and add no third-party data flow");
expect(entitlements.includes("./assets/weekly-reflection-window.js"), "weekly reflection runtime must load with the app");

if (failures.length) {
  console.error("Weekly reflection checks failed:\n- " + failures.join("\n- "));
  process.exit(1);
}
console.log(`Weekly reflection checks passed (${11} checks).`);
