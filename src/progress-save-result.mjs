// A tick is saved in two places: the daily progress row, which the app reads
// back, and an older per-task row kept for history. Only the daily row decides
// whether the tick stuck. A failure on the older row is noted and nothing more,
// so it can no longer undo a tick that saved.
export function tickSaveOutcome(results) {
  const [legacy, daily] = Array.isArray(results) ? results : [];
  return { failed: !daily || !!daily.error, legacyFailed: !legacy || !!legacy.error };
}
