export const PLUSH_GOLD_ACCESS_MODE = "free_preview";
export const PLUSH_GOLD_BILLING_ENABLED = false;

// Tester launch (Dec 2026): before buying opens for everyone, only these
// accounts see the Plus buy buttons, so a Google Play license tester can
// make a free test purchase end to end. Everyone else keeps the free preview.
export const PLUS_TESTER_EMAILS = Object.freeze(["johnston.alexander.k@gmail.com"]);

export function plusBuyingOpen(user, testers = PLUS_TESTER_EMAILS) {
  if (PLUSH_GOLD_BILLING_ENABLED) return true;
  const email = String(user?.email || "").trim().toLowerCase();
  return !!email && testers.includes(email);
}

// tier "plus": part of PlushLife Plus once buying is switched on.
// tier "free": stays free for everyone, always.
// Owner decision (Dec 13, 2026): Plus is extra themes, deeper Progress
// insights and Guardian extras. Everyday care (tasks, smart next step,
// coaching, reminders, planning, guided paths) stays free. Guardian help,
// comeback help after a slip and history protection are support, so they are
// never sold.
export const PLUSH_GOLD_FEATURES = Object.freeze({
  advanced_growth_insights: { label: "Deeper Progress insights", status: "available", tier: "plus" },
  expanded_growth_history: { label: "Longer Progress history", status: "available", tier: "plus" },
  gold_reports: { label: "Plus reports", status: "reserved", tier: "plus" },
  extra_themes: { label: "Extra themes", status: "available", tier: "plus" },
  guardian_extras: { label: "Guardian extras", status: "reserved", tier: "plus" },
  advanced_personalization: { label: "Advanced personalization controls", status: "reserved", tier: "plus" },
  smart_next_step: { label: "Smarter Next Step", status: "available", tier: "free" },
  adaptive_habit_coaching: { label: "Adaptive habit coaching", status: "available", tier: "free" },
  advanced_reminders: { label: "Advanced reminder intelligence", status: "available", tier: "free" },
  habit_experiments: { label: "Habit experiments", status: "available", tier: "free" },
  guided_gold_paths: { label: "Guided PlushPaths", status: "available", tier: "free" },
  multiple_focus_habits: { label: "Multiple Focus Habits / focus cycles", status: "reserved", tier: "free" },
  advanced_planning: { label: "Advanced planning", status: "available", tier: "free" },
  recovery_intelligence: { label: "Recovery & comeback intelligence", status: "available", tier: "free" },
  guardian_together: { label: "Do It Together with a Guardian", status: "available", tier: "free" },
  priority_history_protection: { label: "Enhanced sync & history protection", status: "available", tier: "free" },
});

// Themes that come with PlushLife Plus (the December 2026 worlds). Every
// other theme, Dino and Baby Mode stay free. Someone already using one of
// these keeps it: founding members keep Plus.
export const PLUS_THEME_IDS = Object.freeze(["ocean", "autumn", "snow", "galaxy", "lemonade"]);

export function isPlusTheme(themeId) {
  return PLUS_THEME_IDS.includes(themeId);
}

// Accounts created before this moment are founding members and keep Plus free.
// Set it to the launch time (ISO string) in the same change that switches
// buying on. While it is null nobody counts as a founding member, which does
// not matter because free_preview unlocks everything for everyone.
export const PLUS_FOUNDING_MEMBER_CUTOFF = null;

export function isFoundingMember(accountCreatedAt, cutoff = PLUS_FOUNDING_MEMBER_CUTOFF) {
  if (!cutoff || !accountCreatedAt) return false;
  const created = Date.parse(accountCreatedAt);
  const limit = Date.parse(cutoff);
  return Number.isFinite(created) && Number.isFinite(limit) && created < limit;
}

export function goldFeatureTier(featureId) {
  return PLUSH_GOLD_FEATURES[featureId]?.tier || "unknown";
}

// During the preview every Gold capability remains unlocked for everyone.
// A future billing implementation should replace the entitlement resolver,
// not scatter purchase checks throughout product components.
export function hasGoldAccess() {
  return PLUSH_GOLD_ACCESS_MODE === "free_preview" || PLUSH_GOLD_ACCESS_MODE === "included";
}

// access: { plan, accountCreatedAt } once components pass it. Free-tier
// features are always on; Plus features need the preview, a verified
// PlushLife Plus plan, or a founding-member account.
export function hasGoldFeature(featureId, access = {}) {
  const feature = PLUSH_GOLD_FEATURES[featureId];
  if (!feature) return false;
  if (feature.tier === "free") return true;
  if (hasGoldAccess()) return true;
  if (access?.plan === "plushplus") return true;
  return isFoundingMember(access?.accountCreatedAt);
}

export function goldFeatureStatus(featureId) {
  return PLUSH_GOLD_FEATURES[featureId]?.status || "unknown";
}

export function goldPreviewSummary() {
  return {
    accessMode: PLUSH_GOLD_ACCESS_MODE,
    billingEnabled: PLUSH_GOLD_BILLING_ENABLED,
    unlocked: hasGoldAccess(),
    foundingMemberCutoff: PLUS_FOUNDING_MEMBER_CUTOFF,
    features: Object.entries(PLUSH_GOLD_FEATURES).map(([id, value]) => ({ id, ...value })),
  };
}
