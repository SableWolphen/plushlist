export const TODAY_BLOCKS = ["morning","afternoon","evening","anytime"];
export function todayPeriod(hour) {
  return hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening";
}
export function todayRowBlock(row) {
  const clock=/^([01]\d|2[0-3]):([0-5]\d)(?:$|:[0-5]\d$)/.exec(String(row?.sourceTask?.reminder_time || ""));
  return clock ? todayPeriod(Number(clock[1])) : "anytime";
}
export function todayBlockList(rows, period, expanded, keepVisible = [], nextKey = "") {
  const groups=Object.fromEntries(TODAY_BLOCKS.map(id=>[id,[]]));
  for(const row of rows)groups[todayRowBlock(row)].push(row);
  const order=TODAY_BLOCKS.includes(period)&&period!=="anytime"
    ? [period,...TODAY_BLOCKS.filter(id=>id!==period)]
    : TODAY_BLOCKS;
  const keep=new Set(keepVisible);
  const candidates=groups.anytime.filter(row=>!row.done);
  const next=candidates.find(row=>row.key===nextKey);
  const priority=next ? [next,...candidates.filter(row=>row!==next)] : candidates;
  const preview=new Set(priority.slice(0,3).map(row=>row.key));
  const shown=expanded ? groups.anytime : groups.anytime.filter(row=>preview.has(row.key)||keep.has(row.key));
  // A time of day with nothing planned stays hidden until a task is added there.
  return order.filter(id=>groups[id].length>0)
    .map(id=>({id, rows:id==="anytime"?shown:groups[id], total:groups[id].length}));
}

// Prefer a saved Tiny option that fits now. Don't pull later timed tasks
// forward, change checklist order, or promote a task already skipped.
export function prioritizeTinySteps(rows, period) {
  const hasTiny = row => String(row.sourceTask?.tiny_label || "").trim();
  const preferred = rows.find(row => todayRowBlock(row) === period && hasTiny(row))
    || rows.find(row => todayRowBlock(row) === "anytime" && hasTiny(row));
  return preferred ? [preferred, ...rows.filter(row => row !== preferred)] : rows;
}
