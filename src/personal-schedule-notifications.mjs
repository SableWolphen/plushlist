import { personalScheduleForDate } from "./personal-schedule-display.mjs";
import { accountDeviceKey, PERSONAL_SCHEDULE_ALERTS } from "./account-device-storage.mjs";


export function personalScheduleAlertsEnabled(storage, owner) {
  const key = accountDeviceKey(PERSONAL_SCHEDULE_ALERTS, owner);
  try { return !!key && storage.getItem(key) === "on"; } catch { return false; }
}

export function setPersonalScheduleAlerts(storage, owner, enabled) {
  const key = accountDeviceKey(PERSONAL_SCHEDULE_ALERTS, owner);
  if (!key) return false;
  try { if (enabled) storage.setItem(key, "on"); else storage.removeItem(key); return true; }
  catch { return false; }
}

// Local dates and minutes (not UTC instants) let the native scheduler rebuild
// its alarms in the phone's new timezone. Work from the same plan Today shows.
export function personalScheduleAlertPlan(firstDate, schedules, exceptions, projection, shiftDate, days = 21) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(firstDate || "")) return [];
  const result = [];
  for (let i = 0; i < days; i += 1) {
    const date = shiftDate(firstDate, i);
    const seen = new Set();
    for (const entry of personalScheduleForDate(date, schedules, exceptions, projection)) {
      if (!Number.isInteger(entry.minute)) continue;
      const title = entry.text.replace(/\s+/g," ").slice(0,120);
      const identity = entry.minute + "|" + title.toLowerCase();
      if (seen.has(identity)) continue;
      seen.add(identity);
      result.push({ key: date+"-"+entry.key, date, minute: entry.minute, title });
    }
  }
  return result;
}
