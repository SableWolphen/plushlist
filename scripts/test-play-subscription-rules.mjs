import assert from "node:assert/strict";
import fs from "node:fs";
import { createHash } from "node:crypto";
import { terminalPlayExpiryFields, evaluatePlaySubscription, isPlausiblePurchaseToken, testerMayVerify, isGooglePlayTestPurchase, PLUS_PRODUCT_ID, PLAY_PACKAGE_NAME } from "../supabase/functions/_shared/play-subscription-rules.mjs";
import { planFromEntitlementRows } from "../src/subscription-policy.mjs";
import { PLUSH_GOLD_FEATURES, PLUS_FOUNDING_MEMBER_CUTOFF, goldFeatureTier, hasGoldFeature, isFoundingMember } from "../src/plush-gold.js";

const now = Date.parse("2026-12-11T12:00:00Z");
const hash = createHash("sha256").update("user-123").digest("hex");
const base = {
  subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
  acknowledgementState: "ACKNOWLEDGEMENT_STATE_PENDING",
  startTime: "2026-12-01T00:00:00Z",
  latestOrderId: "GPA.1234",
  externalAccountIdentifiers: { obfuscatedExternalAccountId: hash },
  lineItems: [{ productId: PLUS_PRODUCT_ID, expiryTime: "2027-01-01T00:00:00Z", autoRenewingPlan: { autoRenewEnabled: true }, offerDetails: { basePlanId: "plus-monthly" } }],
};
const check = (patch) => evaluatePlaySubscription({ ...base, ...patch }, { expectedAccountHash: hash, now });

assert.equal(PLAY_PACKAGE_NAME, "com.PlushLife");

let r = check({});
assert.equal(r.ok, true);
assert.equal(r.grantsAccess, true);
assert.equal(r.needsAcknowledge, true);
assert.equal(r.row.status, "active");
assert.equal(r.row.product_id, "plushlife_plus:plus-monthly");
assert.equal(r.row.auto_renewing, true);
assert.equal(r.row.provider, "google_play");

assert.equal(check({ acknowledgementState: "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED" }).needsAcknowledge, false);

// Cancelled but paid through the expiry: keeps access, not renewing.
r = check({ subscriptionState: "SUBSCRIPTION_STATE_CANCELED", lineItems: [{ ...base.lineItems[0], autoRenewingPlan: { autoRenewEnabled: false } }] });
assert.equal(r.row.status, "active");
assert.equal(r.grantsAccess, true);
assert.equal(r.row.auto_renewing, false);

// Cancelled and past expiry: no access.
r = check({ subscriptionState: "SUBSCRIPTION_STATE_CANCELED", lineItems: [{ ...base.lineItems[0], expiryTime: "2026-12-10T00:00:00Z" }] });
assert.equal(r.grantsAccess, false);
assert.equal(r.row.status, "expired");
assert.equal(r.row.auto_renewing, false);

// Grace period keeps access; on hold, paused and expired do not.
assert.equal(check({ subscriptionState: "SUBSCRIPTION_STATE_IN_GRACE_PERIOD" }).grantsAccess, true);
for (const state of ["SUBSCRIPTION_STATE_ON_HOLD", "SUBSCRIPTION_STATE_PAUSED", "SUBSCRIPTION_STATE_EXPIRED"]) {
  r = check({ subscriptionState: state });
  assert.equal(r.ok, true);
  assert.equal(r.grantsAccess, false, state);
  assert.equal(r.needsAcknowledge, false, state);
}
// Active but the expiry already passed: treated as expired.
assert.equal(check({ lineItems: [{ ...base.lineItems[0], expiryTime: "2026-12-01T00:00:00Z" }] }).grantsAccess, false);

// Never grant for: pending payment, unknown states, other products, another account, missing data.
assert.equal(check({ subscriptionState: "SUBSCRIPTION_STATE_PENDING" }).ok, false);
assert.equal(check({ subscriptionState: "SOMETHING_NEW" }).ok, false);
assert.equal(check({ lineItems: [{ ...base.lineItems[0], productId: "other_app_sub" }] }).reason, "wrong_product");
assert.equal(check({ externalAccountIdentifiers: { obfuscatedExternalAccountId: createHash("sha256").update("someone-else").digest("hex") } }).reason, "account_mismatch");
assert.equal(check({ externalAccountIdentifiers: {} }).reason, "account_mismatch");
assert.equal(evaluatePlaySubscription(base, { expectedAccountHash: "not-a-hash", now }).ok, false);
assert.equal(evaluatePlaySubscription(null, { expectedAccountHash: hash, now }).ok, false);

assert.equal(isPlausiblePurchaseToken("abc"), false);
assert.equal(isPlausiblePurchaseToken("a".repeat(30) + "/../x"), false);
assert.equal(isPlausiblePurchaseToken("opaque.token-value_" + "x".repeat(40)), true);

// App side: rows the server wrote -> plan.
const row = { provider: "google_play", product_id: "plushlife_plus:plus-yearly", status: "active", expires_at: "2027-01-01T00:00:00Z", last_verified_at: "2026-12-11T00:00:00Z" };
assert.equal(planFromEntitlementRows([row], now), "plushplus");
assert.equal(planFromEntitlementRows([{ ...row, status: "in_grace_period" }], now), "plushplus");
assert.equal(planFromEntitlementRows([{ ...row, status: "on_hold" }], now), "free");
assert.equal(planFromEntitlementRows([{ ...row, expires_at: "2026-12-01T00:00:00Z" }], now), "free");
assert.equal(planFromEntitlementRows([{ ...row, last_verified_at: null }], now), "free");
assert.equal(planFromEntitlementRows([{ ...row, product_id: "unknown" }], now), "free");
assert.equal(planFromEntitlementRows([{ ...row, provider: "made_up" }], now), "free");
assert.equal(planFromEntitlementRows([{ ...row, status: "expired" }, row], now), "plushplus");
assert.equal(planFromEntitlementRows(null, now), "free");

// Plus feature split (owner decision Dec 13, 2026): support and everyday care
// stay free; Plus is extra themes, deeper Progress insights and Guardian extras.
for (const id of ["guardian_together", "recovery_intelligence", "priority_history_protection", "smart_next_step", "adaptive_habit_coaching", "advanced_reminders", "habit_experiments", "advanced_planning", "guided_gold_paths"]) {
  assert.equal(goldFeatureTier(id), "free", id + " stays free");
}
for (const id of ["advanced_growth_insights", "expanded_growth_history", "extra_themes", "guardian_extras"]) {
  assert.equal(goldFeatureTier(id), "plus", id + " is in Plus");
}
for (const [id, feature] of Object.entries(PLUSH_GOLD_FEATURES)) {
  assert.ok(feature.tier === "plus" || feature.tier === "free", id + " has a tier");
}
// While the preview runs, everything stays unlocked for everyone.
assert.equal(hasGoldFeature("advanced_growth_insights"), true);
assert.equal(hasGoldFeature("guardian_together"), true);
assert.equal(hasGoldFeature("not_a_feature"), false);
assert.equal(PLUS_FOUNDING_MEMBER_CUTOFF, null);
// Founding members: accounts created before the launch time.
assert.equal(isFoundingMember("2026-12-01T00:00:00Z", "2027-01-15T00:00:00Z"), true);
assert.equal(isFoundingMember("2027-02-01T00:00:00Z", "2027-01-15T00:00:00Z"), false);
assert.equal(isFoundingMember("2026-12-01T00:00:00Z", null), false);
assert.equal(isFoundingMember(null, "2027-01-15T00:00:00Z"), false);
assert.equal(isFoundingMember("not a date", "2027-01-15T00:00:00Z"), false);

const testerId = "36a4054e-3882-4c9b-bad9-6b82b736c19d";
const otherId = "86cb15f3-cb97-4a03-8bee-b147775afe27";
assert.equal(testerMayVerify(testerId, `invalid, ${testerId.toUpperCase()} `), true);
for (const configured of [undefined, "", "*", otherId, `${testerId}x`]) {
  assert.equal(testerMayVerify(testerId, configured), false);
}
assert.equal(testerMayVerify("owner@example.com", "owner@example.com"), false);
assert.equal(isGooglePlayTestPurchase({...base, testPurchase:{}}), true);
for (const value of [undefined, null, false, true, "true", []]) {
  assert.equal(isGooglePlayTestPurchase({...base, testPurchase:value}), false);
}
const past = {...row, expires_at:"2026-12-10T00:00:00Z"};
for (const terminal of ["subscriptionExpired", "subscriptionNoLongerAvailable", "purchaseTokenNoLongerValid"]) {
  assert.deepEqual(terminalPlayExpiryFields(past, 410, terminal, now), {
    status:"expired",auto_renewing:false,last_verified_at:new Date(now).toISOString(),updated_at:new Date(now).toISOString(),
  });
  assert.equal(terminalPlayExpiryFields(row,410,terminal,now),null,"past date required");
}
assert.equal(terminalPlayExpiryFields({...past,provider:"apple_app_store"},410,"subscriptionExpired",now),null);
assert.equal(terminalPlayExpiryFields({...past,product_id:"another_app"},410,"subscriptionExpired",now),null);
assert.equal(terminalPlayExpiryFields({...past,status:"expired"},410,"subscriptionExpired",now),null);
assert.equal(terminalPlayExpiryFields({...past,expires_at:null},410,"subscriptionExpired",now),null);
for (const status of [400,404,409,429,500]) assert.equal(terminalPlayExpiryFields(past,status,"subscriptionExpired",now),null);
assert.equal(terminalPlayExpiryFields(past,410,"",now),null);
const verifier = fs.readFileSync(new URL("../supabase/functions/verify-play-subscription/index.ts", import.meta.url), "utf8");
assert.ok(verifier.indexOf("!testerMayVerify(caller.id") < verifier.indexOf("request.json()"), "tester auth is checked before parsing a caller purchase");
assert.ok(verifier.indexOf("!isGooglePlayTestPurchase(purchase)") < verifier.indexOf('  const write ='), "test marker is checked before entitlement writes");
assert.ok(verifier.includes("verifyToken(caller.id, accountHash, token, testerOnly)"));
const expiryPath=verifier.slice(verifier.indexOf('if (action === "refresh_expired")'),verifier.indexOf('} else if (action === "verify")'));
assert.match(expiryPath, /\.eq\("user_id", caller.id\)/);
assert.match(expiryPath, /\.eq\("provider", "google_play"\)/);
assert.match(expiryPath, /\.lte\("expires_at",/);
const ownedWrite=verifier.slice(verifier.indexOf('function updateCachedPurchase'),verifier.indexOf('async function verifyToken'));
assert.match(ownedWrite, /\.eq\("updated_at", row.updated_at\)/);
assert.match(ownedWrite, /\.eq\("user_id", userId\)/);
console.log("play subscription rules tests passed");
