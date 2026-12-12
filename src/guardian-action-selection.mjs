// Resolve the visible Guardian action from the permissions that are currently active.
// Losing permission to send notes must not leave an empty panel selected.
export function resolveSupportAction(selected, allowed = {}) {
  const available = ["note", "reward", "task"].filter((action) => allowed[action] === true);
  return available.includes(selected) ? selected : (available[0] || null);
}

// The task added when a Guardian's task suggestion is accepted. Derived from
// the suggestion, so accepting it twice (double tap, retry) names the same task.
export function suggestionTaskKey(suggestionId) {
  return `suggestion-${String(suggestionId ?? "").replace(/[^0-9A-Za-z_-]/g, "").slice(0, 100)}`;
}
