// Completing work earns progress. Merely changing which tasks are listed does not.
export function trackRewardProgress(previous = null, rows = [], done = {}, date = "") {
  const eligible = (Array.isArray(rows) ? rows : []).filter(r => r?.key && !r.isBonus && !r.sourceTask?.archived_at);
  const keys = [...new Set(eligible.map(r => String(r.key)))].sort();
  const completedKeys = keys.filter(key => !!done[key]);
  const sameDay = previous?.date === date && Array.isArray(previous.keys) && Array.isArray(previous.completedKeys);
  const known = new Set(sameDay ? previous.keys : []);
  const priorDone = new Set(sameDay ? previous.completedKeys : []);
  const newlyCompleted = sameDay && completedKeys.some(key => known.has(key) && !priorDone.has(key));
  const removedTask = sameDay && previous.keys.some(key => !keys.includes(key));
  const total = Math.max(keys.length, sameDay ? Number(previous.total) || 0 : 0);
  const snapshot = { date, keys, completedKeys, total, lastAction: newlyCompleted ? "completed" : removedTask ? "removed" : "other" };
  const changed = !sameDay || total !== previous.total || keys.join("|") !== previous.keys.join("|") ||
    completedKeys.join("|") !== previous.completedKeys.join("|");
  return { snapshot, changed, newlyCompleted, removedTask, verifiedComplete: total > 0 && completedKeys.length === total };
}

// Local automatic reward grants; idempotent across rerenders and reloads.
