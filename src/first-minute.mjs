import { companionAccountKey } from "./companion-account-storage.mjs";

// The tracker primary key is (user_id, task_key). One slot makes a lost
// response or concurrent onboarding retry safe without changing the schema.
export const FIRST_MINUTE_TASK = "starter-first-minute-v1";
export const FIRST_WIN_EVENT = "plushlife:first-minute-win";
const SETUP_WINDOW_MS = 7 * 86400000;

export function firstMinuteCandidate(user, profile, tasks, existingProgress, now = Date.now()) {
  if (!user?.id || profile?.account_type === "caretaker" || existingProgress) return false;
  const owned = tasks.filter(task => task.user_id === user.id);
  if (owned.length === 1 && owned[0].task_key === FIRST_MINUTE_TASK && !owned[0].archived_at) return true;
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
