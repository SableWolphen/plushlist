// The older per-task progress row can fail without undoing a tick that saved
// to the daily row; a daily-row failure still counts as a failed save.
import assert from "node:assert/strict";
import fs from "node:fs";
import { tickSaveOutcome } from "../src/progress-save-result.mjs";

assert.deepEqual(tickSaveOutcome([{ error: null }, { error: null }]), { failed: false, legacyFailed: false });
assert.deepEqual(tickSaveOutcome([{ error: { message: "legacy down" } }, { error: null }]), { failed: false, legacyFailed: true }, "legacy error alone keeps the tick");
assert.deepEqual(tickSaveOutcome([{ error: null }, { error: { message: "daily down" } }]), { failed: true, legacyFailed: false });
assert.equal(tickSaveOutcome([{ error: { message: "x" } }, { error: { message: "y" } }]).failed, true);
assert.equal(tickSaveOutcome(undefined).failed, true, "no result is not a success");

// The tick handler goes by this outcome, not by either error.
const source = fs.readFileSync(new URL("../src/app-source.jsx", import.meta.url), "utf8");
assert.ok(source.includes("await writeProgressIntent(supabase,owner,op"), "The live and queued tick handler use the same checked-state writer");
assert.ok(!source.includes("legacyResult.error || dailyResult.error"), "old coupled check removed");
console.log("progress save result: ok");
