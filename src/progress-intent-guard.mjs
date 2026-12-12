// Prevent remote snapshots from overwriting a newer local completion intent.
// A confirmed local write is compared to remote updated_at to reject late
// Realtime events from earlier requests. Missing remote timestamps are allowed
// only while there are no newer local writes in this session.
export function canApplyRemoteProgress({ unsynced = false, atRequest = 0, current = 0, remoteUpdatedAt = "", lastLocalWriteAt = "" } = {}) {
  if (unsynced || atRequest !== current) return false;
  if (!lastLocalWriteAt) return true;
  const remote = Date.parse(remoteUpdatedAt);
  const local = Date.parse(lastLocalWriteAt);
  return !Number.isFinite(local) || (Number.isFinite(remote) && remote >= local);
}

export function pendingProgressForDate(queue, date, active = 0) {
  return active > 0 || (Array.isArray(queue) && queue.some((item) => item?.progressDate === date));
}

// Offline replay: one write per day carrying the newest local state for that
// day, instead of replaying every queued snapshot in turn (an older snapshot
// replayed after a newer write would undo it). latestByDate holds the newest
// completed keys this session knows for a day; without an entry, the newest
// queued snapshot for that day is used. Per-task rows follow the same state.
export function latestProgressReplay(queue, latestByDate = {}) {
  const byDate = new Map();
  for (const item of Array.isArray(queue) ? queue : []) {
    if (!item?.progressDate || !Array.isArray(item.completedKeys)) continue;
    const entry = byDate.get(item.progressDate) || { progressDate: item.progressDate, completedKeys: [], taskKeys: [] };
    entry.completedKeys = item.completedKeys;
    if (item.taskKey && !entry.taskKeys.includes(item.taskKey)) entry.taskKeys.push(item.taskKey);
    byDate.set(item.progressDate, entry);
  }
  return [...byDate.values()].map((entry) => {
    const known = latestByDate && Array.isArray(latestByDate[entry.progressDate]) ? latestByDate[entry.progressDate] : entry.completedKeys;
    const done = new Set(known);
    return {
      progressDate: entry.progressDate,
      completedKeys: [...known],
      tasks: entry.taskKeys.map((taskKey) => ({ taskKey, completed: done.has(taskKey) })),
    };
  });
}

// Queue entries for a replay that did not go through, in the stored queue format.
export function replayToQueueItems(replay) {
  if (!replay?.tasks?.length) return [{ progressDate: replay.progressDate, completedKeys: replay.completedKeys, taskKey: null, completed: null }];
  return replay.tasks.map((task) => ({ progressDate: replay.progressDate, completedKeys: replay.completedKeys, taskKey: task.taskKey, completed: task.completed }));
}
