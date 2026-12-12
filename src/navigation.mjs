export const MAIN_DESTINATIONS = [
  { id: "today", label: "Today", icon: "home" },
  { id: "tasks", label: "Plan", icon: "calendar" },
  { id: "care", label: "Care", icon: "care" },
  { id: "progress", label: "Progress", icon: "progress" },
  { id: "guardian", label: "Guardian", icon: "people" },
];

export const PLAN_VIEWS = [["today", "Today"], ["habits", "Habits"], ["later", "Later"], ["calendar", "Calendar"]];

// Calendar lives under Plan; Guardian is its own primary workspace.
export function mainDestination(dashboard) {
  return dashboard === "week" ? "tasks" : dashboard;
}

export function adjacentDestination(dashboard, direction) {
  const current = Math.max(0, MAIN_DESTINATIONS.findIndex(item => item.id === mainDestination(dashboard)));
  return MAIN_DESTINATIONS[Math.max(0, Math.min(MAIN_DESTINATIONS.length - 1, current + direction))].id;
}

export function guardianLanding(viewMode, hasInvitations = false) {
  return "support";
}

// Guardians keep their dedicated destination. Cozy accounts reach Guardian
// from Care, Today and the persistent shortcut above their pages.
export const COZY_DESTINATIONS = [
  ...MAIN_DESTINATIONS.slice(0,2),
  { id:"plush", label:"My Plush", icon:"companion" },
  ...MAIN_DESTINATIONS.slice(2,4),
];

export function cozyNeighbor(page, direction) {
  const current = page === "guardian" ? "care" : mainDestination(page);
  const position = COZY_DESTINATIONS.findIndex(item=>item.id===current);
  return COZY_DESTINATIONS[position+direction]?.id || current;
}
