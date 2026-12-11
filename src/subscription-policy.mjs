// Product catalog is informational until a server-verified billing integration is deployed.
// Do not treat client fields, checkout redirects, or local storage as proof of purchase.
export const PLAN_CATALOG = Object.freeze({
  free: Object.freeze({ id: "free", monthlyUsdCents: 0, active: true }),
  plushplus: Object.freeze({ id: "plushplus", monthlyUsdCents: 499, active: false }),
  plushfamily: Object.freeze({ id: "plushfamily", monthlyUsdCents: 899, active: false }),
});
const ACTIVE_STATUSES = new Set(["active", "in_grace_period"]);
const VERIFIED_PROVIDERS = new Set(["stripe", "google_play", "apple_app_store"]);
export function publicPlans() {
  return Object.values(PLAN_CATALOG).map(({ id, monthlyUsdCents, active }) =>
    ({ id, monthlyUsdCents, checkoutEnabled: active && id !== "free" }));
}
export function resolveServerEntitlement(record, now = Date.now()) {
  if (!record || typeof record !== "object") return "free";
  if (!VERIFIED_PROVIDERS.has(record.provider) || !ACTIVE_STATUSES.has(record.status)) return "free";
  if (!["plushplus", "plushfamily"].includes(record.plan)) return "free";
  if (record.serverVerified !== true || typeof record.verifiedAt !== "string" ||
      !Number.isFinite(Date.parse(record.verifiedAt))) return "free";
  if (record.expiresAt !== null && record.expiresAt !== undefined) {
    const expiry = Date.parse(record.expiresAt);
    if (!Number.isFinite(expiry) || expiry <= now) return "free";
  }
  return record.plan;
}
export function assertCheckoutReady(config) {
  const required = ["providerConfigured", "webhookVerified", "entitlementsPersisted",
    "termsPublished", "refundPolicyPublished", "platformComplianceReviewed"];
  const missing = required.filter(key => config?.[key] !== true);
  if (missing.length) throw new Error("Checkout disabled: " + missing.join(", "));
  return true;
}

// Rows of public.entitlements are written only by the server after Google
// confirms a purchase (supabase/functions/verify-play-subscription), so a
// row counts as server-verified once it carries last_verified_at. This turns
// a signed-in person's rows into the plan they have right now.
const PRODUCT_PLANS = Object.freeze({ plushlife_plus: "plushplus" });
export function planFromEntitlementRows(rows, now = Date.now()) {
  if (!Array.isArray(rows)) return "free";
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const productId = String(row.product_id || "").split(":")[0];
    const record = {
      provider: row.provider,
      plan: PRODUCT_PLANS[productId] || null,
      status: row.status,
      serverVerified: typeof row.last_verified_at === "string",
      verifiedAt: row.last_verified_at,
      expiresAt: row.expires_at ?? null,
    };
    const plan = resolveServerEntitlement(record, now);
    if (plan !== "free") return plan;
  }
  return "free";
}
