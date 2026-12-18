// A write may change only the checked state of the chosen task occurrence(s).
// This protocol is safe between upgraded clients; it cannot stop old clients
// from overwriting a whole day with their existing unconditional UPSERT.
const prefix = owner => `plushlist-intent-v2-${owner}:`;
const snapshotKey = owner => `plushlist-pending-${owner}`;
export const progressIntentKey = (owner, id) => prefix(owner) + id;

export function readProgressIntents(storage, owner) {
  const ops = [];
  let legacy = false, unavailable = false;
  try {
    const previous = JSON.parse(storage.getItem(snapshotKey(owner)) || "[]");
    legacy = !Array.isArray(previous) || previous.length>0;
  } catch { legacy = true; }
  try {
    for (let i=0; i<storage.length; i++) {
      const key = storage.key(i);
      if (!key?.startsWith(prefix(owner))) continue;
      try {
        const op = JSON.parse(storage.getItem(key));
        if (op?.id && progressIntentKey(owner,op.id) === key && /^\d{4}-\d{2}-\d{2}$/.test(op.progressDate) &&
            Number.isSafeInteger(op.order) && Array.isArray(op.edits) && op.edits.length &&
            op.edits.every(edit=>typeof edit?.key==="string" && !!edit.key && typeof edit.done==="boolean")) ops.push(op);
        else unavailable = true;
      } catch { unavailable = true; }
    }
  } catch { unavailable = true; }
  return { ops:ops.sort((a,b)=>a.order-b.order || a.id.localeCompare(b.id)), legacy, unavailable };
}

// Deletion is account-scoped. Sign-out alone must not erase pending edits.
export function clearProgressIntents(storage,owner) {
  if (!owner) return;
  for (let i=storage.length-1;i>=0;i--) {
    const key=storage.key(i);
    if (key?.startsWith(prefix(owner))) storage.removeItem(key);
  }
  storage.removeItem(snapshotKey(owner));
}

export function overlayProgressIntents(keys, date, ops) {
  const next = new Set(keys);
  for (const op of ops) if (op.progressDate===date) {
    for (const edit of op.edits) edit.done ? next.add(edit.key) : next.delete(edit.key);
  }
  return [...next];
}

// Crash or lost acknowledgement: an attempted write is journaled BEFORE
// dispatch. If the row later changed and no longer matches the intended
// outcome, keep the intent for review rather than replay over a newer Undo.
// A response proving zero rows / duplicate insert permits a fresh CAS read.
export async function writeProgressIntent(client, owner, op, { current, checkpoint }) {
  const scoped = () => client.from("daily_progress");
  const date = op.progressDate;
  for (let retry=0; retry<4 && current(); retry++) {
    const {data,error}=await scoped().select("completed_keys,updated_at").eq("user_id",owner).eq("progress_date",date).abortSignal(new AbortController().signal).maybeSingle();
    if (!current() || error) return "retry";
    if (data && (!Array.isArray(data.completed_keys) || !data.updated_at)) return "blocked";
    const before = data?.completed_keys || [];
    const after = overlayProgressIntents(before,date,[op]);
    if (data && JSON.stringify(before)===JSON.stringify(after)) return {keys:after,updatedAt:data?.updated_at || ""};
    const base = data ? JSON.stringify([data.updated_at,before]) : null;
    if (Object.prototype.hasOwnProperty.call(op,"attempt") && op.attempt!==base) return "blocked";
    const earlierTime = Date.parse(data?.updated_at || "");
    const updatedAt = new Date(Math.max(Date.now(), Number.isFinite(earlierTime) ? earlierTime+1 : 0)).toISOString();
    if (!checkpoint({...op,attempt:base}) || !current()) return "retry";
    const result = data
      ? await scoped().update({completed_keys:after,updated_at:updatedAt}).eq("user_id",owner).eq("progress_date",date)
        .eq("updated_at",data.updated_at).eq("completed_keys",JSON.stringify(before)).select("updated_at").maybeSingle()
      : await scoped().insert({user_id:owner,progress_date:date,completed_keys:after,updated_at:updatedAt}).select("updated_at").maybeSingle();
    if (!current()) return "retry";
    if (!result.error && result.data?.updated_at) return {keys:after,updatedAt:result.data.updated_at};
    if (data ? !!result.error : result.error?.code!=="23505") return "retry";
    const {attempt:_attempt,...unattempted}=op;
    if (!checkpoint(unattempted)) return "retry";
    op=unattempted;
  }
  return "retry";
}
