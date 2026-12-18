// Device copies that belong to one signed-in account.
//
// The habit coach state and the notification interaction log used to be kept
// under one key for whoever used the phone. They are now kept per account
// ("<key>:<user id>"). The first time a signed-in account reads one of them
// on this device, an old shared copy is moved to that account once and the
// shared key is removed. Signing out clears the current account's copies.
import { currentCompanionAccountId } from "./companion-account-storage.mjs";

export const HABIT_COACH_KEY = "plushlife:habit-coach:v1";
export const NOTIFICATION_EVENTS_KEY = "plushlife:notification-events:v1";
export const PERSONAL_SCHEDULE_ALERTS = "plushlife:personal-schedule-alerts:v1";
export const SCHEDULE_SNOOZE_RECEIPTS = "plushlife:schedule-snooze-receipts:v1";
export const ACCOUNT_DEVICE_KEYS = [HABIT_COACH_KEY, NOTIFICATION_EVENTS_KEY, PERSONAL_SCHEDULE_ALERTS, SCHEDULE_SNOOZE_RECEIPTS];

const VALID_USER_ID = /^[0-9a-z-]{12,}$/i;

function storageOrNull(storage) {
  if (storage) return storage;
  try { return globalThis.localStorage || null; } catch (_error) { return null; }
}

export function accountDeviceKey(baseKey, userId) {
  return typeof userId === "string" && VALID_USER_ID.test(userId) ? `${baseKey}:${userId}` : null;
}

// userId may be left out: the signed-in account is then read from the saved session.
export function resolveAccountDeviceKey(baseKey, storage, userId) {
  const store = storageOrNull(storage);
  const owner = userId === undefined ? currentCompanionAccountId(store) : userId;
  const key = accountDeviceKey(baseKey, owner);
  if (!key || !store) return key;
  try {
    const legacy = store.getItem(baseKey);
    if (legacy !== null) {
      if (store.getItem(key) === null) store.setItem(key, legacy);
      store.removeItem(baseKey);
    }
  } catch (_error) { /* storage unavailable: nothing to move */ }
  return key;
}

// Raw string access for code that parses the value itself. Signed out: null / no write.
export function readAccountDeviceRaw(baseKey, storage, userId) {
  const store = storageOrNull(storage);
  const key = resolveAccountDeviceKey(baseKey, store, userId);
  if (!key || !store) return null;
  try { return store.getItem(key); } catch (_error) { return null; }
}

export function writeAccountDeviceRaw(baseKey, raw, storage, userId) {
  const store = storageOrNull(storage);
  const key = resolveAccountDeviceKey(baseKey, store, userId);
  if (!key || !store) return false;
  try { store.setItem(key, String(raw)); return true; } catch (_error) { return false; }
}

export function readAccountDeviceJson(baseKey, fallback, storage, userId) {
  const store = storageOrNull(storage);
  const key = resolveAccountDeviceKey(baseKey, store, userId);
  if (!key || !store) return fallback;
  try {
    const value = JSON.parse(store.getItem(key) || "null");
    return value === null || value === undefined ? fallback : value;
  } catch (_error) {
    return fallback;
  }
}

// Returns false (and writes nothing) when no account is signed in.
export function writeAccountDeviceJson(baseKey, value, storage, userId) {
  const store = storageOrNull(storage);
  const key = resolveAccountDeviceKey(baseKey, store, userId);
  if (!key || !store) return false;
  try { store.setItem(key, JSON.stringify(value)); return true; } catch (_error) { return false; }
}

// Sign-out and account deletion: remove this account's copies and any shared
// copy still left from before, so the next person on the phone sees neither.
// keepHabitCoach keeps this account's own habit coach copy (sign-out): it is
// only stored on this device, the next account cannot read it, and removing
// it would lose the person's goals and history when they sign back in.
export function clearAccountDeviceData(storage, userId, { keepHabitCoach = false } = {}) {
  const store = storageOrNull(storage);
  if (!store) return;
  for (const baseKey of ACCOUNT_DEVICE_KEYS) {
    if (keepHabitCoach && baseKey === HABIT_COACH_KEY) {
      try { store.removeItem(baseKey); } catch (_error) { /* keep signing out */ }
      continue;
    }
    try {
      const key = accountDeviceKey(baseKey, userId);
      if (key) store.removeItem(key);
      store.removeItem(baseKey);
    } catch (_error) { /* keep signing out */ }
  }
}
