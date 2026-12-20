// Pure helpers for the Progress "At a glance" section and the colored check-in moods.
// They only read history the app already loads (daily_progress rows, daily
// check-ins, rest days and tracker tasks). Nothing here saves or changes data.

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// Progress uses the same mood faces and names as the check-in editor.
import { MOOD_TONES } from "./mood-catalog.mjs";
export { MOOD_TONES };

// Card colors for routines, picked from the task key so a routine keeps its color.
export const ROUTINE_HUES = ["#A855F7", "#F97362", "#22A06B", "#3B82F6", "#F59E0B", "#EC4899"];

const ROUTINE_ICONS = [
  [/water|drink|hydrat/i, "💧"],
  [/walk|step/i, "🚶"],
  [/run|jog/i, "🏃"],
  [/gym|workout|exercise|lift|train/i, "💪"],
  [/stretch|yoga/i, "🧘"],
  [/meditat|breath|mindful/i, "🌬️"],
  [/read|book/i, "📖"],
  [/journal|write|diary/i, "📝"],
  [/sleep|bed|nap/i, "😴"],
  [/med|pill|vitamin/i, "💊"],
  [/teeth|brush|floss/i, "🪥"],
  [/shower|bath|wash/i, "🛁"],
  [/eat|meal|breakfast|lunch|dinner|food|fruit|veg/i, "🍎"],
  [/clean|tidy|laundry|dish/i, "🧺"],
  [/study|homework|learn|class/i, "🎓"],
  [/call|text|friend|family/i, "💬"],
  [/pet|dog|cat|feed/i, "🐾"],
  [/outside|sun|fresh air/i, "🌤️"],
];

export function routineIcon(name = "") {
  const text = String(name || "");
  for (const [pattern, icon] of ROUTINE_ICONS) if (pattern.test(text)) return icon;
  return "✨";
}

export function routineHue(key = "") {
  let hash = 0;
  for (const char of String(key)) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return ROUTINE_HUES[hash % ROUTINE_HUES.length];
}

export function moodTone(mood) {
  const key=String(mood || "").toLowerCase();
  return Object.prototype.hasOwnProperty.call(MOOD_TONES,key)?MOOD_TONES[key]:null;
}

const ENERGY_LABELS = new Map([["empty","Empty"],["low","Low"],["steady","Steady"],["high","High"]]);
const CAPACITY_LABELS = new Map([["very_low","Very low"],["low","Low"],["usual","Usual"],["medium","Medium"],["high","High"]]);

export function progressCheckInLabel(entry, moods = []) {
  const tone = moodTone(entry?.mood);
  const mood = moods.find(([value]) => value === String(entry?.mood).toLowerCase());
  const energy = ENERGY_LABELS.get(entry?.energy);
  const capacity = CAPACITY_LABELS.get(entry?.capacity);
  return [mood ? `${mood[1]} ${mood[2]}` : tone ? `${tone.face} ${tone.label}` : typeof entry?.mood==="string"&&entry.mood.trim() ? "Mood check-in" : "", energy ? `Energy: ${energy}` : "", capacity ? `Capacity: ${capacity}` : ""].filter(Boolean).join(" · ");
}

export function isProgressCheckIn(entry) {
  return !!entry && !!((typeof entry.mood==="string"&&entry.mood.trim()) || ENERGY_LABELS.has(entry.energy) || CAPACITY_LABELS.has(entry.capacity));
}

export function isoDate(date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}

export function shiftDate(value, days) {
  const date = new Date(value + "T12:00:00");
  date.setDate(date.getDate() + days);
  return isoDate(date);
}

export function shiftMonth(monthKey, delta) {
  const [year, month] = String(monthKey).split("-").map(Number);
  const date = new Date(year, month - 1 + delta, 1, 12);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export function monthLabel(monthKey) {
  const [year, month] = String(monthKey).split("-").map(Number);
  return `${MONTH_NAMES[(month || 1) - 1]} ${year}`;
}

// Turns raw rows into simple lookups. `today` + `todayDoneKeys` cover the
// day in progress, which is not in the saved history yet.
export function buildHistory({ history = [], checkIns = [], restDates = [], today = "", todayDoneKeys = null, joinedAt = "" } = {}) {
  const doneByDate = new Map();
  for (const entry of Array.isArray(history) ? history : []) {
    const date = entry?.progress_date;
    if (!DATE_RE.test(String(date || ""))) continue;
    const keys = (entry.completed_keys || []).filter(Boolean);
    if (keys.length) doneByDate.set(date, new Set(keys));
  }
  if (DATE_RE.test(String(today || "")) && Array.isArray(todayDoneKeys)) {
    const keys = todayDoneKeys.filter(Boolean);
    if (keys.length) doneByDate.set(today, new Set(keys));
    else doneByDate.delete(today);
  }
  const moodByDate = new Map();
  const checkInDates = new Set();
  const tinyDates = new Set();
  for (const entry of Array.isArray(checkIns) ? checkIns : []) {
    const date = entry?.check_date;
    if (!DATE_RE.test(String(date || ""))) continue;
    if (isProgressCheckIn(entry)) checkInDates.add(date);
    if (moodTone(entry.mood)) moodByDate.set(date, String(entry.mood).toLowerCase());
    if (entry.day_type === "tiny") tinyDates.add(date);
  }
  const rest = new Set((restDates || []).filter((date) => DATE_RE.test(String(date || ""))));
  return { doneByDate, moodByDate, checkInDates, rest, tinyDates, today, joinedAt };
}

// A day "counts" when something was done or the person checked in.
// Rest days are shown kindly and never count against anyone.
export function caredOn(lookups, date) {
  return (lookups.doneByDate.get(date)?.size || 0) > 0 || lookups.checkInDates.has(date);
}

// Counts distinct recorded care days; a date after today never counts.
export function periodCare(lookups, from, through) {
  if (![from,through,lookups?.today].every(value=>DATE_RE.test(value||""))) return { count:0, possible:1 };
  let count = 0;
  let possible = 0;
  for (let date=lookups.joinedAt>from?lookups.joinedAt:from; date<=through && date<=lookups.today && possible<400; date=shiftDate(date,1)) {
    possible += 1;
    if (caredOn(lookups,date)) count += 1;
  }
  return { count, possible: Math.max(1,possible) };
}

export function monthGrid(lookups, monthKey) {
  const [year, month] = String(monthKey).split("-").map(Number);
  const first = new Date(year, month - 1, 1, 12);
  const days = new Date(year, month, 0).getDate();
  // Monday-first rows, like most calendars people use.
  const leading = (first.getDay() + 6) % 7;
  const cells = Array.from({ length: leading }, (_, index) => ({ key: `blank-${index}`, blank: true }));
  for (let day = 1; day <= days; day += 1) {
    const date = `${monthKey}-${String(day).padStart(2, "0")}`;
    const future = lookups.today && date > lookups.today;
    const mood = lookups.moodByDate.get(date) || null;
    const done = lookups.doneByDate.get(date)?.size || 0;
    const checkedIn = lookups.checkInDates.has(date);
    const kind = future ? "ahead" : lookups.joinedAt && date<lookups.joinedAt ? "before" : mood ? "mood" : done ? "done" : checkedIn ? "check" : lookups.rest.has(date) ? "rest" : "empty";
    cells.push({ key: date, date, day, kind, mood, done, checkedIn, isToday: date === lookups.today });
  }
  return { label: monthLabel(monthKey), weekdays: ["M", "T", "W", "T", "F", "S", "S"], cells };
}

// Days you cared for yourself this week, this month and this year, each out of
// the days that have passed so far (counting from when you joined).
export function glanceRings(lookups, joined = "") {
  const today = lookups.today;
  if (!DATE_RE.test(String(today || ""))) return [];
  const start = DATE_RE.test(String(joined || "")) ? joined : "";
  const weekStart = shiftDate(today, -((new Date(today + "T12:00:00").getDay() + 6) % 7));
  const ranges = [
    ["week", "This week", weekStart],
    ["month", "This month", `${today.slice(0, 7)}-01`],
    ["year", "This year", `${today.slice(0, 4)}-01-01`],
  ];
  return ranges.map(([id, label, from]) => {
    const begin = start && start > from ? start : from;
    let count = 0;
    let possible = 0;
    for (let date = begin, guard = 0; date <= today && guard < 400; date = shiftDate(date, 1), guard += 1) {
      possible += 1;
      if (caredOn(lookups, date)) count += 1;
    }
    return { id, label, count, possible: Math.max(possible, 1), pct: possible ? Math.round((count / possible) * 100) : 0 };
  });
}

// One card per routine: last 7 days, times this month, and the next badge.
export function routineCards(lookups, tasks = [], rewards = [], limit = 6, month = "") {
  const today = lookups.today;
  if (!DATE_RE.test(String(today || ""))) return [];
  const monthPrefix = /^\d{4}-\d{2}$/.test(month)&&month<=today.slice(0,7) ? month : today.slice(0,7);
  const anchor = monthPrefix < today.slice(0,7) ? shiftDate(shiftMonth(monthPrefix,1)+"-01",-1) : today;
  const seen = new Set();
  const cards = [];
  for (const task of Array.isArray(tasks) ? tasks : []) {
    const key = task?.task_key;
    if (!key || seen.has(key) || task.archived_at || task.is_bonus) continue;
    seen.add(key);
    const week = [];
    for (let offset = 6; offset >= 0; offset -= 1) {
      const date = shiftDate(anchor, -offset);
      week.push({ date, letter: WEEKDAY_SHORT[new Date(date + "T12:00:00").getDay()], day: Number(date.slice(8)), done: !!lookups.doneByDate.get(date)?.has(key), isToday: date === today });
    }
    let total = 0;
    let thisMonth = 0;
    for (const [date, keys] of lookups.doneByDate) {
      if (date > today || !keys.has(key)) continue;
      total += 1;
      if (date.startsWith(monthPrefix)) thisMonth += 1;
    }
    const sorted = [...(rewards || [])].sort((a, b) => a.count - b.count);
    const earned = [...sorted].reverse().find((reward) => total >= reward.count) || null;
    const next = sorted.find((reward) => total < reward.count) || null;
    cards.push({
      key,
      name: String(task.task || "").trim() || "Little routine",
      icon: routineIcon(task.task),
      hue: routineHue(key),
      week,
      weekCount: week.filter((day) => day.done).length,
      total,
      thisMonth,
      earned,
      next,
      nextPct: next ? Math.round((total / next.count) * 100) : 100,
      order: Number(task.sort_order) || 0,
    });
  }
  return cards
    .sort((a, b) => b.weekCount - a.weekCount || b.thisMonth - a.thisMonth || a.order - b.order)
    .slice(0, Math.max(0, limit));
}

// Little squares for the last few months, one per day, darker when more got done.
export function careSquares(lookups, weeks = 18) {
  const today = lookups.today;
  if (!DATE_RE.test(String(today || ""))) return { columns: [], max: 0 };
  const lastMonday = shiftDate(today, -((new Date(today + "T12:00:00").getDay() + 6) % 7));
  const start = shiftDate(lastMonday, -7 * (weeks - 1));
  let max = 0;
  const columns = [];
  for (let week = 0; week < weeks; week += 1) {
    const column = [];
    for (let day = 0; day < 7; day += 1) {
      const date = shiftDate(start, week * 7 + day);
      const done = lookups.doneByDate.get(date)?.size || 0;
      const before = !!lookups.joinedAt && date < lookups.joinedAt;
      const count = before || date > today ? 0 : done + (lookups.checkInDates.has(date) ? 1 : 0);
      max = Math.max(max, count);
      column.push({ date, count, future: date > today, before, rest: lookups.rest.has(date) && !count });
    }
    columns.push(column);
  }
  for (const column of columns) for (const cell of column) cell.level = cell.future || !cell.count ? 0 : Math.min(4, Math.max(1, Math.ceil((cell.count / Math.max(max, 1)) * 4)));
  return { columns, max, from: start, to: today };
}

// What a tapped calendar day looked like, in plain words.
export function dayStory(lookups, tasks = [], date = "") {
  if (!DATE_RE.test(String(date || ""))) return null;
  const names = new Map();
  for (const task of tasks || []) if (task?.task_key && !names.has(task.task_key)) names.set(task.task_key, String(task.task || "").trim());
  const keys = [...(lookups.doneByDate.get(date) || [])];
  const doneNames = keys.map((key) => names.get(key)).filter(Boolean);
  const unnamed = keys.length - doneNames.length;
  const mood = lookups.moodByDate.get(date) || null;
  const label = new Date(date + "T12:00:00").toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
  const future = lookups.today && date > lookups.today;
  const summary = future ? "This day hasn't happened yet."
    : keys.length ? `You did ${keys.length} little ${keys.length === 1 ? "thing" : "things"}.`
    : lookups.checkInDates.has(date) ? "You checked in with yourself."
    : lookups.rest.has(date) ? "A rest day was recorded."
    : "A quiet day. That's okay.";
  return { date, label, mood, tone: moodTone(mood), doneNames, unnamed: Math.max(0, unnamed), summary };
}
