// The one-time asks on Today show only in their window and never twice.
import assert from "node:assert/strict";
import { buildSync } from "esbuild";
const out = buildSync({ entryPoints: ["src/components/gentle-asks.jsx"], bundle: true, write: false, format: "esm", platform: "browser", target: "es2022", loader: { ".jsx": "jsx" } });
const { stopQuestionDue, guardianNudgeDue } = await import("data:text/javascript;base64," + Buffer.from(out.outputFiles[0].text).toString("base64"));
assert.equal(stopQuestionDue({ accountStart: "2026-12-10", today: "2026-12-11" }), false, "not on day 1");
assert.equal(stopQuestionDue({ accountStart: "2026-12-10", today: "2026-12-12" }), true, "day 2");
assert.equal(stopQuestionDue({ accountStart: "2026-12-10", today: "2026-12-16" }), true, "day 6");
assert.equal(stopQuestionDue({ accountStart: "2026-12-10", today: "2026-12-17" }), false, "not after day 6");
assert.equal(stopQuestionDue({ accountStart: "2026-12-10", today: "2026-12-12", done: { answered: "x" } }), false, "never twice");
assert.equal(stopQuestionDue({ accountStart: "", today: "2026-12-12" }), false);
const base = { accountStart: "2026-12-01", today: "2026-12-10", caringDays: 5 };
assert.equal(guardianNudgeDue(base), true);
assert.equal(guardianNudgeDue({ ...base, hasGuardian: true }), false, "not for people who have a Guardian");
assert.equal(guardianNudgeDue({ ...base, caringDays: 4 }), false, "after five caring days");
assert.equal(guardianNudgeDue({ ...base, today: "2026-12-05" }), false, "never in the first week");
assert.equal(guardianNudgeDue({ ...base, done: { dismissed: "x" } }), false, "Not now is respected");
console.log("Gentle asks passed: day 2-6 question window, Guardian nudge after a good first week, each once.");
