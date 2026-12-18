// Weekly entries use the app's existing local-day/local-wall-clock convention.
export function scheduleMinute(time) {
  const match = /^(\d{2}):(\d{2})(?::\d{2})?$/.exec(time || "");
  if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function personalScheduleForDate(date, schedules, exceptions, { dayIdForDate, legacyScheduleToEntries }) {
  if (!date) return [];
  const day = schedules.find((schedule) => schedule.day_id === dayIdForDate(date));
  const regular = day?.entries?.length ? day.entries : legacyScheduleToEntries(day);
  const normalize = (entries, key, source) => (Array.isArray(entries) ? entries : []).map((entry, index) => {
    const text = (entry?.text || entry?.label || entry?.title || "").trim();
    return { key: key + "-" + index, text, minute: scheduleMinute(entry?.time), source };
  }).filter((entry) => entry.text);
  return [
    ...normalize(regular, "weekly", "weekly"),
    ...exceptions.filter((extra) => extra.start_date <= date && extra.end_date >= date)
      .flatMap((extra, index) => normalize(extra.entries, "extra-" + (extra.id ?? index), "temporary")),
  ].sort((a, b) => (a.minute ?? Infinity) - (b.minute ?? Infinity));
}

export function nextPersonalScheduleEntry(entries, date, now, trackerPeriod) {
  if (trackerPeriod(now).date !== date) return null;
  let next = null;
  for (const entry of entries) {
    if (entry.minute === null) continue;
    const time = new Date(now.getTime());
    time.setHours(Math.floor(entry.minute / 60), entry.minute % 60, 0, 0);
    // Skip nonexistent local times on the spring daylight-saving transition.
    if (time.getHours() * 60 + time.getMinutes() !== entry.minute || time <= now) continue;
    if (!next || time < next.at) next = { ...entry, at: time };
  }
  return next;
}

export function displayScheduleTime(minute) {
  const hour = Math.floor(minute / 60);
  return (hour % 12 || 12) + ":" + String(minute % 60).padStart(2, "0") + (hour < 12 ? " AM" : " PM");
}
