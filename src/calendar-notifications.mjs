// Which calendar reminders get a phone notification, worked out on the device.
// A reminder with a time notifies at that time. An important one or a bill
// with no time notifies at 9 AM on its day. Occurrences already ticked off are
// left out. Nothing here talks to a server, so it costs nothing to run.
import { calendarOccurrences, occurrenceKey } from "./gentle-calendar.mjs";

export const CALENDAR_REMINDER_DEFAULT_TIME = "09:00";
const pad = (value) => String(value).padStart(2, "0");
const isoDate = (date) => [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join("-");

export function calendarReminderPlan(items, done, now = new Date(), { days = 14, max = 30 } = {}) {
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) return [];
  const start = isoDate(now);
  const until = new Date(now.getTime());
  until.setDate(until.getDate() + Math.max(0, Math.min(60, days)));
  const completed = done && typeof done === "object" && !Array.isArray(done) ? done : {};
  const plan = [];
  for (const event of calendarOccurrences(Array.isArray(items) ? items : [], start, isoDate(until))) {
    if (completed[occurrenceKey(event)]) continue;
    const ownTime = /^\d{2}:\d{2}$/.test(String(event.time || "")) ? String(event.time) : "";
    if (!ownTime && !(event.important || event.category === "bill")) continue;
    const [hours, minutes] = (ownTime || CALENDAR_REMINDER_DEFAULT_TIME).split(":").map(Number);
    if (hours > 23 || minutes > 59) continue;
    const at = new Date(event.occurrence + "T00:00:00");
    at.setHours(hours, minutes, 0, 0);
    if (at.getTime() <= now.getTime()) continue;
    plan.push({ key: occurrenceKey(event), title: String(event.title || "").slice(0, 120), at: at.toISOString(), timed: !!ownTime });
  }
  plan.sort((a, b) => a.at.localeCompare(b.at));
  return plan.slice(0, Math.max(0, max));
}

// The device copy the calendar keeps for each signed-in account.
export const calendarStorageKey = (userId, part) => `plushlife:gentle-calendar:v2:${userId}:${part}`;

export function readCalendarForAccount(storage, userId) {
  const read = (part, fallback) => {
    if (!userId || !storage) return fallback;
    try {
      const value = JSON.parse(storage.getItem(calendarStorageKey(userId, part)) || "null");
      return value !== null && typeof value === "object" && Array.isArray(value) === Array.isArray(fallback) ? value : fallback;
    } catch { return fallback; }
  };
  return { items: read("items", []), done: read("done", {}) };
}
