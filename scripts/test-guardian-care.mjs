import assert from "node:assert/strict";
import { freshGuardianState, normalizeGuardianState } from "../src/plush-guardian-model.mjs";
import { trackRewardProgress } from "../src/guardian-auto-rewards.mjs";

// On-device companion preferences keep safe defaults and clean saved values.
const initial = freshGuardianState();
assert.equal(initial.prefs.careMode, false);
assert.equal(initial.prefs.littleMode, false);
const normalized = normalizeGuardianState({ prefs:{ careMode:true, littleMode:true, careStyle:"baby", petName:"Pup" } });
assert.equal(normalized.prefs.careMode,true);
assert.equal(normalized.prefs.littleMode,true);
assert.equal(normalized.prefs.petName,"Pup");
assert.equal(normalizeGuardianState({prefs:{careStyle:"invalid"}}).prefs.careStyle,"gentle");
const withStickers = normalizeGuardianState({careStickers:["2026-10-14:wake","2026-10-14:wake","invalid"]});
assert.deepEqual(withStickers.careStickers,["2026-10-14:wake"]);
assert.deepEqual(normalizeGuardianState({automaticGiftLedger:["2026-10-14:25","2026-10-14:25","unsafe"]}).automaticGiftLedger,["2026-10-14:25"]);
console.log("Companion preferences keep safe defaults and clean saved values.");

// Outfit progress only counts real work, never deleting or relisting tasks.
const rewardDate="2026-10-14";
const originalRows=[{key:"a"},{key:"b"},{key:"c"},{key:"d"}];
const initialProgress=trackRewardProgress(null,originalRows,{a:true},rewardDate);
assert.equal(initialProgress.newlyCompleted,false,"opening a completed list is not new work");
const afterDeleting=trackRewardProgress(initialProgress.snapshot,originalRows.slice(0,2),{a:true},rewardDate);
assert.equal(afterDeleting.removedTask,true);
assert.equal(afterDeleting.newlyCompleted,false);
assert.equal(afterDeleting.snapshot.total,4,"deletion must not shrink the day's total");
assert.equal(afterDeleting.verifiedComplete,false);
assert.equal(afterDeleting.snapshot.lastAction,"removed");
const fullAfterDelete=trackRewardProgress(initialProgress.snapshot,[{key:"a"}],{a:true},rewardDate);
assert.equal(fullAfterDelete.verifiedComplete,false,"deleting last undone task must not count as finishing the day");
const restored=trackRewardProgress(afterDeleting.snapshot,originalRows,{a:true},rewardDate);
assert.equal(restored.newlyCompleted,false,"restoring a task does not earn progress");
const afterActualWork=trackRewardProgress(afterDeleting.snapshot,originalRows.slice(0,2),{a:true,b:true},rewardDate);
assert.equal(afterActualWork.newlyCompleted,true,"genuinely checking off a known task is an accomplishment");
assert.equal(afterActualWork.snapshot.total,4);
assert.equal(afterActualWork.verifiedComplete,false);
const archived=trackRewardProgress(initialProgress.snapshot,[{key:"a"},{key:"b"},{key:"c",sourceTask:{archived_at:"2026-10-14"}}],{a:true},rewardDate);
assert.equal(archived.newlyCompleted,false);
assert.equal(archived.removedTask,true);
assert.equal(archived.snapshot.total,4);
assert.equal(normalizeGuardianState({rewardProgress:afterDeleting.snapshot}).rewardProgress.lastAction,"removed");
console.log("Deleting, archiving, restoring and relisting tasks cannot create earned progress.");
