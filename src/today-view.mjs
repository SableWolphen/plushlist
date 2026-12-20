// No task or account data is written here. The device remembers one mode per
// signed-in account: whether Today starts with a single step or the full list.
// Rest days are not kept here; they are saved to the account (see rest_days).
const accountKey = (owner, name) => typeof owner === "string" && owner.trim() ? `plushlife:today-view:${encodeURIComponent(owner)}:${name}` : null;
export const todayViewKey = owner => accountKey(owner,"mode");

export function readTodayView(owner) {
  if (!todayViewKey(owner)) return {owner,mode:"step"};
  try {
    const storedMode = window.localStorage.getItem(todayViewKey(owner));
    // Earlier versions already let people choose the fuller Today layout.
    const preferredList = storedMode === "list" || storedMode == null && window.localStorage.getItem(`plushlife:today-simple:${owner}`) === "false";
    return {owner,mode:preferredList?"list":"step"};
  } catch (_error) {
    return {owner,mode:"step"};
  }
}
