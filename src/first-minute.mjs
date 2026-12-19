import { companionAccountKey } from "./companion-account-storage.mjs";

// The tracker primary key is (user_id, task_key). One slot makes a lost
// response or concurrent onboarding retry safe without changing the schema.
export const FIRST_MINUTE_TASK = "starter-first-minute-v1";
export const FIRST_MINUTE_ROUTINE = Object.freeze([
  Object.freeze({ key:FIRST_MINUTE_TASK, group:"Morning", icon:"☀️", title:"Drink a glass of water", tiny:"Take one sip" }),
  Object.freeze({ key:"starter-first-minute-care-v1", group:"Care", icon:"💛", title:"Take three slow breaths", tiny:"Take one slow breath" }),
  Object.freeze({ key:"starter-first-minute-evening-v1", group:"Evening", icon:"🌙", title:"Set out one thing for tomorrow", tiny:"Pick something for tomorrow" }),
]);
const starterKeys = new Set(FIRST_MINUTE_ROUTINE.map(entry=>entry.key));
export const isFirstMinuteTask = task => starterKeys.has(task?.task_key);
export const isFirstMinuteRoutine = tasks => tasks.length===FIRST_MINUTE_ROUTINE.length &&
  FIRST_MINUTE_ROUTINE.every(entry=>tasks.some(task=>task.task_key===entry.key));

export const FIRST_WIN_EVENT = "plushlife:first-minute-win";
const SETUP_WINDOW_MS = 7 * 86400000;

export function firstMinuteCandidate(user, profile, tasks, existingProgress, now = Date.now()) {
  if (!user?.id || profile?.account_type === "caretaker" || existingProgress) return false;
  const owned = tasks.filter(task => task.user_id === user.id);
  if (owned.some(task=>task.task_key===FIRST_MINUTE_TASK) &&
      owned.every(task=>isFirstMinuteTask(task)&&!task.archived_at)) return true;
  const age = now - Date.parse(user.created_at);
  // The signup trigger seeds an unfinished preference row and a blank profile.
  return age >= 0 && age <= SETUP_WINDOW_MS && !owned.length && !profile?.display_name?.trim();
}

const winKey = owner => companionAccountKey("first-minute-win:v1",owner);
export function armFirstWin(storage, owner, date) {
  try {
    const key=winKey(owner);
    if (key && !storage.getItem(key)) storage.setItem(key,date);
  } catch { /* Local visual feedback never blocks setup. */ }
}

export function takeFirstWin(storage, owner, date, inline = false) {
  try {
    const key=winKey(owner);
    if (!key || storage.getItem(key)!==date) return false;
    storage.setItem(key,inline ? "inline:"+date : "played");
    return true;
  } catch { return false; }
}

export function firstWinHandledInline(storage, owner, date) {
  try { const key=winKey(owner);return !!key && storage.getItem(key)==="inline:"+date; }
  catch { return false; }
}
