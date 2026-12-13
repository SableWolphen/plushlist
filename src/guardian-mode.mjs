// A Guardian is always a real person. Only an active, accepted link counts;
// pending, paused and other users' links never do.
export function activeHumanGuardians(links = [], ownerId) {
  if (!ownerId || !Array.isArray(links)) return [];
  return links.filter(link =>
    link?.owner_user_id === ownerId &&
    link.active === true &&
    Boolean(link.accepted_at)
  );
}
export function guardianMode(links, ownerId, loadedFor) {
  if (!ownerId || loadedFor !== ownerId) return "checking";
  return activeHumanGuardians(links, ownerId).length ? "person" : "choose";
}
export function guardianTypeLabel(mode) {
  return mode === "person" ? "Connected person" :
    mode === "checking" ? "Checking Guardian connection…" :
    "No Guardian yet";
}
export function guardianPersonName(link) {
  // A custom user-assigned label takes precedence over an email; never invent
  // a familiar name for another account.
  const label = String(link?.label || "").trim();
  if (label && label.toLowerCase() !== "guardian") return label.slice(0, 60);
  const email = String(link?.caregiver_email || "").trim();
  return email ? email.slice(0, 100) : "My Guardian";
}
