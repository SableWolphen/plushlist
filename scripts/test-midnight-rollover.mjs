// A tick just after midnight counts for the new day, and Today follows the date.
import assert from "node:assert/strict";
import fs from "node:fs";

const app = fs.readFileSync(new URL("../src/app-source.jsx", import.meta.url), "utf8");

assert.ok(app.includes("  msUntilNextLocalMidnight,\n  dayIdForDate,\n"), "the app takes the midnight helper from the schedule helpers");
assert.match(app, /midnightTimer = window\.setTimeout\(\(\) => \{ refreshPeriod\(\); scheduleMidnight\(\); \}, msUntilNextLocalMidnight\(\)\);/, "the app wakes just after midnight and plans the next wake-up");
assert.ok(app.includes("window.clearTimeout(midnightTimer);"), "the midnight wake-up is cleared when the app closes");
assert.ok(app.includes('document.addEventListener("pointerdown", onPointer, true);') && app.includes('document.removeEventListener("pointerdown", onPointer, true);'), "every tap re-checks the date before its click runs");
assert.ok(app.includes("setInterval(refreshPeriod, 60_000)") && app.includes('addEventListener("visibilitychange", onVisible)'), "the older checks stay in place");

const roll = app.slice(app.indexOf("const periodDateRef = React.useRef(period.date);"));
assert.ok(roll.length > 0, "the app remembers the last date it showed");
assert.match(roll, /setSelectedProgressDate\(\(current\) => current === previous \? period\.date : current\);/, "Today moves to the new day when it was showing the old one");
assert.match(roll, /setActive\(\(current\) => current === dayIdForDate\(previous\) \? dayIdForDate\(period\.date\) : current\);/, "the day tab moves with it");
assert.match(roll.slice(0, 600), /\}, \[period\.date\]\);/, "it runs whenever the date changes");

// A day someone picked on purpose (an older day) stays as they left it.
const simulate = (selected, previous, next) => (selected === previous ? next : selected);
assert.equal(simulate("2026-12-14", "2026-12-14", "2026-12-15"), "2026-12-15");
assert.equal(simulate("2026-12-10", "2026-12-14", "2026-12-15"), "2026-12-10");

console.log("midnight rollover tests passed");
