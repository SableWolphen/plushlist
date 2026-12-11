// Small, pure helpers for the "See you tomorrow" card on Today.
//
// The card gives people a kind reason to come back tomorrow without any
// streak pressure: the next plush outfit they are growing toward (counted on
// any days, never consecutive ones), tomorrow's first little step, and a
// one-tap offer of a single daily reminder at a time they choose.

const COUNTED_KINDS = new Set(["care_days", "activity_days"]);

function clockMinutes(value, fallback) {
  const match = /^(\d{1,2}):(\d{2})/.exec(String(value ?? ""));
  if (!match) return fallback;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return fallback;
  return hour * 60 + minute;
}

function formatClock(minutes) {
  const safe = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(safe / 60)).padStart(2, "0")}:${String(safe % 60).padStart(2, "0")}`;
}

export function isQuietMinute(minutes, quietStart = "21:30", quietEnd = "04:30") {
  const start = clockMinutes(quietStart, 21 * 60 + 30);
  const end = clockMinutes(quietEnd, 4 * 60 + 30);
  if (start === end) return false;
  return start < end ? minutes >= start && minutes < end : minutes >= start || minutes < end;
}

// The closest plush outfit still to earn from "any N days" goals. Days never
// need to be in a row, so a missed day can only delay a reward, never undo it.
export function nextPlushReward({ outfits = [], unlockedIds = [], progress = {} } = {}) {
  const unlocked = new Set(unlockedIds || []);
  let best = null;
  for (const outfit of Array.isArray(outfits) ? outfits : []) {
    const kind = outfit?.unlock?.type;
    const target = Number(outfit?.unlock?.count);
    if (!outfit?.id || unlocked.has(outfit.id) || !COUNTED_KINDS.has(kind) || !Number.isFinite(target) || target <= 0) continue;
    const have = Math.max(0, Number(progress?.[kind]) || 0);
    const remaining = Math.max(0, target - have);
    if (remaining === 0) continue;
    const candidate = { id: outfit.id, name: String(outfit.name || "a new outfit"), badge: String(outfit.badge || "✨"), kind, target, have: Math.min(have, target), remaining };
    if (!best || remaining < best.remaining || (remaining === best.remaining && target < best.target)) best = candidate;
  }
  return best;
}

export function rewardLine(reward) {
  if (!reward) return "";
  const dayWord = reward.remaining === 1 ? "day" : "days";
  const unit = reward.kind === "care_days" ? `caring ${dayWord}` : `more ${dayWord} with PlushLife`;
  return reward.kind === "care_days"
    ? `${reward.remaining} more ${unit} until your plush gets ${reward.name} ${reward.badge}`
    : `${reward.remaining} ${unit} until your plush gets ${reward.name} ${reward.badge}`;
}

export function rewardHint(reward) {
  if (!reward) return "";
  return reward.kind === "care_days"
    ? "A caring day is any day you finish your essentials. Days don't need to be in a row."
    : "Any day you tick something off or check in counts. Days don't need to be in a row.";
}

// Suggest the time they are using the app now, rounded to the half hour, since
// that is a time that already works for them. Quiet hours are respected.
export function suggestReminderTime(now = new Date(), { quietStart = "21:30", quietEnd = "04:30" } = {}) {
  const current = now.getHours() * 60 + now.getMinutes();
  const rounded = Math.round(current / 30) * 30;
  if (!isQuietMinute(rounded % 1440, quietStart, quietEnd)) return formatClock(rounded);
  for (const fallback of ["19:30", "08:30", "12:30"]) {
    if (!isQuietMinute(clockMinutes(fallback, 0), quietStart, quietEnd)) return fallback;
  }
  return "12:00";
}

const OFFER_COOLDOWN_DAYS = 21;

// Offer one daily reminder only after a real completion today, only when
// reminders are off, and never again for three weeks after "No thanks".
export function shouldOfferReminder({ notificationsEnabled = false, dismissedAt = null, completedToday = 0, today = "" } = {}) {
  if (notificationsEnabled || !(Number(completedToday) > 0)) return false;
  if (!dismissedAt) return true;
  const dismissed = Date.parse(String(dismissedAt).slice(0, 10) + "T12:00:00Z");
  const now = Date.parse(String(today || new Date().toISOString()).slice(0, 10) + "T12:00:00Z");
  if (!Number.isFinite(dismissed) || !Number.isFinite(now)) return false;
  return (now - dismissed) / 86400000 >= OFFER_COOLDOWN_DAYS;
}

export function formatReminderTime(value) {
  const minutes = clockMinutes(value, null);
  if (minutes === null) return String(value || "");
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  const suffix = hour >= 12 ? "PM" : "AM";
  return `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${suffix}`;
}

// The weekly story steps out of the "Looking ahead" drawer on Sundays and
// Mondays, the days people look back on their week or start a new one.
export function isWeeklyStoryDay(dateString) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateString || "")) return false;
  const day = new Date(dateString + "T12:00:00Z").getUTCDay();
  return day === 0 || day === 1;
}

