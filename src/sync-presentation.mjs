// This describes account sync, never whether a device-only record is backed up.
// Last success is historical while the current operation is unconfirmed.
export function syncPresentation(online, state, lastSyncedAt) {
  if (state === "signed-out") return { label: "Not signed in", attention: false };
  if (online === false || state === "offline") return { label: "Offline", attention: true };
  if (state === "error") return { label: "Sync couldn’t finish", attention: true };
  if (state === "syncing") return { label: "Syncing…", attention: true };
  if (state === "ready" && lastSyncedAt && Number.isFinite(Date.parse(lastSyncedAt))) {
    return { label: "Synced", attention: false, previousSync: lastSyncedAt };
  }
  return { label: "Sync not yet confirmed", attention: false };
}
