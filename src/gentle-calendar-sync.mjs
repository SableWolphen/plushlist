// Device copy and account sync rules for the reminders calendar.
//
// The calendar keeps a device copy (items + completion markers) and one
// account row. Local changes are remembered as "pending" (item ids and
// completion keys) until the account row has accepted them. A pending
// change is never thrown away by a load, and before every write the
// account row is read again and merged, so two devices don't wipe out
// each other's edits:
//   - items the device did not change come from the account row;
//   - items the device changed (added, edited or removed) come from the
//     device, unless the account row holds a newer edit (updatedAt);
//   - completion markers work the same way, by occurrence key.

const plain = (value) => (value && typeof value === "object" && !Array.isArray(value) ? value : {});
const list = (value) => (Array.isArray(value) ? value : []);
const uniqueStrings = (value) => [...new Set(list(value).filter((entry) => typeof entry === "string" && entry))];
const itemId = (item) => (item && typeof item === "object" && item.id != null ? String(item.id) : "");
const stamp = (item) => {
  const time = Date.parse(item?.updatedAt || "");
  return Number.isFinite(time) ? time : 0;
};

export function normalizePending(value) {
  const pending = plain(value);
  return { items: uniqueStrings(pending.items), done: uniqueStrings(pending.done) };
}

export function isDirty(pending) {
  const { items, done } = normalizePending(pending);
  return items.length > 0 || done.length > 0;
}

export function markPending(pending, change = {}) {
  const current = normalizePending(pending);
  return {
    items: uniqueStrings([...current.items, ...list(change.items)]),
    done: uniqueStrings([...current.done, ...list(change.done)]),
  };
}

export function clearPending(pending, sent) {
  const current = normalizePending(pending);
  const done = normalizePending(sent);
  return {
    items: current.items.filter((id) => !done.items.includes(id)),
    done: current.done.filter((key) => !done.done.includes(key)),
  };
}

// Ids of items that were added, removed or edited between two lists, and
// completion keys whose value changed between two maps.
export function changedSince(before = {}, after = {}) {
  const beforeItems = new Map(list(before.items).map((item) => [itemId(item), item]));
  const afterItems = new Map(list(after.items).map((item) => [itemId(item), item]));
  const items = [];
  for (const id of new Set([...beforeItems.keys(), ...afterItems.keys()])) {
    if (!id) continue;
    if (JSON.stringify(beforeItems.get(id)) !== JSON.stringify(afterItems.get(id))) items.push(id);
  }
  const beforeDone = plain(before.completed);
  const afterDone = plain(after.completed);
  const done = [...new Set([...Object.keys(beforeDone), ...Object.keys(afterDone)])]
    .filter((key) => beforeDone[key] !== afterDone[key]);
  return { items, done };
}

// A device copy written before pending changes were tracked: anything on the
// device that the account row does not have yet is treated as not synced, so
// an earlier failed upload is sent instead of being overwritten.
export function pendingFromUntrackedCopy(local = {}, remote = {}) {
  const remoteIds = new Set(list(remote.items).map(itemId));
  const remoteDone = plain(remote.completed);
  return {
    items: list(local.items).map(itemId).filter((id) => id && !remoteIds.has(id)),
    done: Object.keys(plain(local.completed)).filter((key) => !(key in remoteDone)),
  };
}

// remote: the account row ({ items, completed }), or null when there is none.
export function mergeCalendarState({ remote = null, local = {}, pending } = {}) {
  const localItems = list(local.items);
  const localDone = plain(local.completed);
  if (!remote) return { items: localItems.slice(), completed: { ...localDone } };
  const { items: pendingItems, done: pendingDone } = normalizePending(pending);
  const localById = new Map(localItems.map((item) => [itemId(item), item]));
  const pendingIds = new Set(pendingItems);
  const merged = [];
  const seen = new Set();
  for (const item of list(remote.items)) {
    const id = itemId(item);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    if (!pendingIds.has(id)) { merged.push(item); continue; }
    const mine = localById.get(id);
    if (!mine) continue; // removed on this device
    merged.push(stamp(item) > stamp(mine) ? item : mine);
  }
  for (const item of localItems) {
    const id = itemId(item);
    if (id && pendingIds.has(id) && !seen.has(id)) { seen.add(id); merged.push(item); }
  }
  const completed = { ...plain(remote.completed) };
  for (const key of pendingDone) {
    if (key in localDone) completed[key] = localDone[key];
    else delete completed[key];
  }
  return { items: merged, completed };
}
