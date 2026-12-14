// Source-level guards for the good-day "Tell a friend" nudge.
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const invite = read("src/components/invite-friend-card.jsx");
const rating = read("src/components/rating-moment.jsx");
const flow = read("src/components/completed-task-flow.jsx");

assert.ok(invite.includes("export function GoodDayInvite"), "GoodDayInvite exists");
assert.ok(invite.includes("ratingPromptVisible(completedCount, caringDays)"), "invite yields to the rating prompt");
assert.ok(rating.includes("export function ratingPromptVisible"), "rating module exposes its visibility check");
assert.ok(/completedCount < 3/.test(invite), "invite needs at least three completions");
assert.ok(/21 \* DAY_MS/.test(invite) && /60 \* DAY_MS/.test(invite), "invite has Not now and post-share quiet periods");
assert.ok(invite.includes("buildInviteText()"), "invite shares only the standard invite line");
assert.ok(!/task\.label|completed\[|progress\s*:/.test(invite), "invite shares no task or progress data");
assert.ok(flow.includes("LazyGoodDayInvite"), "completed-task flow renders the invite lazily");

console.log("Good-day invite nudge guards passed.");
