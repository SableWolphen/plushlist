// Quick capture uses the same weekly/once task rows as Plan and the full editor.
const DAY_NAMES = Object.freeze({ mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" });
const DAY_IDS = Object.keys(DAY_NAMES);
const WEEKDAYS = DAY_IDS.slice(0, 5);
const ALIASES = Object.freeze({
  monday: "mon", mon: "mon", tuesday: "tue", tue: "tue", tues: "tue",
  wednesday: "wed", wed: "wed", thursday: "thu", thu: "thu", thurs: "thu",
  friday: "fri", fri: "fri", saturday: "sat", sat: "sat", sunday: "sun", sun: "sun",
});
const DAY = "(?:" + Object.keys(ALIASES).join("|") + ")s?";
const DAY_LIST = DAY + "(?:\\s*(?:,\\s*(?:and\\s+)?|and\\s+|&\\s*)" + DAY + "){0,6}";
const WHEN = [
  ["days", new RegExp("^(.*?)\\s+(every|each|on)\\s+(" + DAY_LIST + ")$", "i")],
  ["daily", /^(.*?)\s+(?:(?:every|each)\s+day|daily)$/i],
  ["weekdays", /^(.*?)\s+(?:(?:every|each|on)\s+)?(?:weekdays|monday through friday)$/i],
  ["weekends", /^(.*?)\s+(?:(?:every|each|on)\s+)?weekends?$/i],
  ["today", /^(.*?)\s+today$/i],
  ["tomorrow", /^(.*?)\s+tomorrow$/i],
];
const RECURRENCE_WORDS = /\b(?:every|each|daily|weekly|monthly|annually|yearly|weekdays?|weekends?|today|tomorrow|fortnightly)\b|\b(?:on|next|this)\s+(?:mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)s?\b|\btimes?\s+(?:a|per|each)\s+(?:day|week|month)\b/i;

export function cleanQuickTaskDays(values) {
  if (!Array.isArray(values) || values.some(day => !DAY_IDS.includes(day))) return [];
  const unique = new Set(values);
  return DAY_IDS.filter(day => unique.has(day));
}

export function quickTaskSchedule(options = {}) {
  const kind = ["build", "reduce"].includes(options.kind) ? options.kind : "regular";
  const repeat = ["daily", "weekdays", "custom"].includes(options.repeat) ? options.repeat : kind !== "regular" ? "daily" : "once";
  if (kind!=="regular" && options.repeat==="once") return {kind,recurring:false,days:[],invalid:true,reason:"habit"};
  const days = repeat === "weekdays" ? [...WEEKDAYS] : repeat === "custom" ? cleanQuickTaskDays(options.days) : [];
  if (repeat === "custom" && days.length === 0) return { kind, recurring: true, days, invalid: true };
  return { kind, recurring: repeat !== "once", days };
}

export function quickTaskDaySummary(days) {
  return cleanQuickTaskDays(days).map(day => DAY_NAMES[day]).join(", ");
}

function localClock(raw) {
  const match = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i.exec(raw);
  if (!match) return "";
  const suffix = match[3]?.toLowerCase();
  let h = Number(match[1]), m = Number(match[2] || 0);
  if (m > 59 || (suffix ? h < 1 || h > 12 : h > 23 || !match[2])) return "";
  if (suffix) h = (h % 12) + (suffix === "pm" ? 12 : 0);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

// Don't run the full-editor's permissive parser over a whole task title.
// Only a supported, trailing schedule is used, and only after confirmation.
export function readQuickTaskPhrase(input) {
  const source = String(input || "").trim();
  const text = source.replace(/\s+/g, " ").replace(/[.!?]$/, "");
  const hasDateWords = RECURRENCE_WORDS.test(text);
  const withTime = /^(.*?)\s+at\s+(\d[\w\s:.]*)$/i.exec(text);
  const tail = withTime ? withTime[1] : text;
  const reminder = withTime ? localClock(withTime[2].trim()) : "";
  for (const [type, expression] of WHEN) {
    const match = expression.exec(tail);
    if (!match) continue;
    const title = match[1].trim();
    if (!title || RECURRENCE_WORDS.test(title) || (withTime && !reminder)) return { status: "unrecognized", title: source };
    if (type === "today" || type === "tomorrow") return { status: "preview", title, day: type, repeat: "once", days: [], reminder };
    const requestedDays = type === "days" ? match[3].toLowerCase().match(new RegExp(DAY, "g")) || [] : [];
    if (type === "days" && match[2].toLowerCase() === "on" && !requestedDays.every(word => /days$/.test(word))) return { status: "unrecognized", title: source };
    const days = type === "days" ? cleanQuickTaskDays(
      requestedDays.map(word => ALIASES[word.replace(/s$/, "")] || ALIASES[word]))
      : type === "weekends" ? ["sat", "sun"] : type === "weekdays" ? [...WEEKDAYS] : [];
    if (type === "days" && !days.length) return { status: "unrecognized", title: source };
    return { status: "preview", title, day: "today", repeat: type === "daily" ? "daily" : type === "weekdays" ? "weekdays" : "custom", days, reminder };
  }
  if (hasDateWords || withTime || /\b(?:the \d{1,2}(?:st|nd|rd|th)|\d{4}-\d{2}-\d{2}|next\s+week|this\s+week)\b/.test(text)) {
    return { status: "unrecognized", title: source };
  }
  return { status: "plain", title: source };
}
