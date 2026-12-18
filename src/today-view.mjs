// No task or account data is written here. The device remembers one mode
// and, at most, one local Rest view date per signed-in account.
const accountKey = (owner, name) => typeof owner === "string" && owner.trim() ? `plushlife:today-view:${encodeURIComponent(owner)}:${name}` : null;
export const todayViewKey = owner => accountKey(owner,"mode");
export const todayRestKey = owner => accountKey(owner,"rest-date");

export function readTodayView(owner) {
  if (!todayViewKey(owner)) return {owner,mode:"step",rest:""};
  try {
    const storedMode = window.localStorage.getItem(todayViewKey(owner));
    const storedRest = window.localStorage.getItem(todayRestKey(owner));
    // Earlier versions already let people choose the fuller Today layout.
    const preferredList = storedMode === "list" || storedMode == null && window.localStorage.getItem(`plushlife:today-simple:${owner}`) === "false";
    return {owner,mode:preferredList?"list":"step",rest:/^\d{4}-\d{2}-\d{2}$/.test(storedRest||"")?storedRest:""};
  } catch (_error) {
    return {owner,mode:"step",rest:""};
  }
}
