// Only fields already present in the signed-in account preferences.
export const SENSORY_KEYS = ["reduced_motion", "high_contrast", "quiet_start", "quiet_end"];
export function onboardingSensoryPatch(value = {}) {
  const next = {};
  if (!value || typeof value !== "object") return next;
  for (const key of SENSORY_KEYS) {
    if (key === "reduced_motion" || key === "high_contrast") {
      if (typeof value[key] === "boolean") next[key] = value[key];
    } else if (typeof value[key] === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value[key])) {
      next[key] = value[key];
    }
  }
  return next;
}
