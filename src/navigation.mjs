export const MAIN_DESTINATIONS = [
  { id: "today", label: "Today", icon: "home" },
  { id: "tasks", label: "Plan", icon: "calendar" },
  { id: "care", label: "Care", icon: "care" },
  { id: "progress", label: "Progress", icon: "progress" },
];

export const PLAN_VIEWS = [["today", "Checklist"], ["habits", "Habits"], ["later", "Later"], ["calendar", "Calendar"]];

// Calendar and human Guardian remain independent screens, under Plan and Care respectively.
export function mainDestination(dashboard) {
  return dashboard === "week" ? "tasks" : dashboard === "guardian" ? "care" : dashboard;
}

export function adjacentDestination(dashboard, direction) {
  const current = Math.max(0, MAIN_DESTINATIONS.findIndex(item => item.id === mainDestination(dashboard)));
  return MAIN_DESTINATIONS[Math.max(0, Math.min(MAIN_DESTINATIONS.length - 1, current + direction))].id;
}

export function guardianLanding(viewMode, hasInvitations = false) {
  return "support";
}

export const COZY_DESTINATIONS = MAIN_DESTINATIONS;

export function cozyNeighbor(page, direction) {
  const current = page === "plush" ? "today" : mainDestination(page);
  const position = COZY_DESTINATIONS.findIndex(item=>item.id===current);
  return COZY_DESTINATIONS[position+direction]?.id || current;
}
