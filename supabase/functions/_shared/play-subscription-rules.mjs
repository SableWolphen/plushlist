// Pure rules for turning a Google Play subscription record into a PlushLife
// entitlement row. No network, no secrets: shared by the
// verify-play-subscription Edge Function (Deno) and the Node test suite
// (scripts/test-play-subscription-rules.mjs), so the rules that decide who
// gets PlushLife Plus are tested without touching Google or Supabase.
//
// Source of the Play fields: Google Play Developer API
// purchases.subscriptionsv2.get (SubscriptionPurchaseV2).

export const PLAY_PACKAGE_NAME = "com.PlushLife";

// One subscription product with two base plans. These IDs must match what is
// created in Play Console (Monetize > Subscriptions) exactly.
export const PLUS_PRODUCT_ID = "plushlife_plus";
export const PLUS_BASE_PLANS = Object.freeze({ monthly: "plus-monthly", yearly: "plus-yearly" });
export const PLUS_PLAN_ID = "plushplus";

const USER_ID_PATTERN = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

// Only authenticated account IDs on the server list can exercise checkout testing.
export function testerMayVerify(userId, configuredIds) {
  if (typeof userId !== "string" || !USER_ID_PATTERN.test(userId)) return false;
  return String(configuredIds || "").split(",").map(id => id.trim().toLowerCase())
    .some(id => USER_ID_PATTERN.test(id) && id === userId.toLowerCase());
}

// SubscriptionsV2 supplies an empty TestPurchase object only for Play tests.
// Client fields and truthy strings never make a real purchase eligible.
export function isGooglePlayTestPurchase(purchase) {
  const marker = purchase?.testPurchase;
  return marker != null && typeof marker === "object" && !Array.isArray(marker);
}


// Play subscription states -> entitlements.status values allowed by the
// table's check constraint (active, expired, cancelled, in_grace_period,
// on_hold, revoked).
const STATE_TO_STATUS = Object.freeze({
  SUBSCRIPTION_STATE_ACTIVE: "active",
  SUBSCRIPTION_STATE_IN_GRACE_PERIOD: "in_grace_period",
  SUBSCRIPTION_STATE_ON_HOLD: "on_hold",
  SUBSCRIPTION_STATE_PAUSED: "on_hold",
  SUBSCRIPTION_STATE_EXPIRED: "expired",
  SUBSCRIPTION_STATE_PENDING_PURCHASE_CANCELED: "expired",
  SUBSCRIPTION_STATE_CANCELED: "cancelled",
});

function parseTime(value) {
  const ms = Date.parse(String(value || ""));
  return Number.isFinite(ms) ? ms : null;
}

// Play's obfuscatedExternalAccountId is set by the app to SHA-256(user id)
// as 64 lowercase hex characters (Play's limit is 64). Comparing it on the
// server stops one person's purchase token from being redeemed by another
// account.
export function isHexAccountHash(value) {
  return typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
}

/**
 * Decide what a Play subscription record means for one signed-in user.
 * Returns { ok: false, reason } when the record must not grant anything, or
 * { ok: true, row, needsAcknowledge } with the entitlement fields to store.
 */
export function evaluatePlaySubscription(purchase, { expectedAccountHash, now = Date.now() } = {}) {
  if (!purchase || typeof purchase !== "object") return { ok: false, reason: "no_purchase" };
  const state = String(purchase.subscriptionState || "");
  if (state === "SUBSCRIPTION_STATE_PENDING") return { ok: false, reason: "pending" };
  if (!Object.prototype.hasOwnProperty.call(STATE_TO_STATUS, state)) return { ok: false, reason: "unknown_state" };

  const items = Array.isArray(purchase.lineItems) ? purchase.lineItems : [];
  const item = items.find((line) => line && line.productId === PLUS_PRODUCT_ID);
  if (!item) return { ok: false, reason: "wrong_product" };

  const accountHash = purchase.externalAccountIdentifiers?.obfuscatedExternalAccountId;
  if (!isHexAccountHash(expectedAccountHash) || accountHash !== expectedAccountHash) {
    return { ok: false, reason: "account_mismatch" };
  }

  const expiresMs = parseTime(item.expiryTime);
  let status = STATE_TO_STATUS[state];
  // A cancelled subscription keeps its paid days until the expiry time, so
  // it stays "active" (not renewing) until then instead of losing access the
  // moment someone taps Cancel.
  if (status === "cancelled" && expiresMs !== null) status = expiresMs > now ? "active" : "expired";
  if ((status === "active" || status === "in_grace_period") && (expiresMs === null || expiresMs <= now)) status = "expired";

  const basePlanId = String(item.offerDetails?.basePlanId || "");
  const grantsAccess = status === "active" || status === "in_grace_period";
  return {
    ok: true,
    grantsAccess,
    needsAcknowledge: grantsAccess && purchase.acknowledgementState === "ACKNOWLEDGEMENT_STATE_PENDING",
    linkedPurchaseToken: typeof purchase.linkedPurchaseToken === "string" ? purchase.linkedPurchaseToken : null,
    testPurchase: Boolean(purchase.testPurchase),
    row: {
      provider: "google_play",
      platform: "android",
      product_id: basePlanId ? `${PLUS_PRODUCT_ID}:${basePlanId}` : PLUS_PRODUCT_ID,
      original_transaction_reference: typeof purchase.latestOrderId === "string" ? purchase.latestOrderId.slice(0, 200) : null,
      status,
      started_at: purchase.startTime && parseTime(purchase.startTime) !== null ? new Date(parseTime(purchase.startTime)).toISOString() : new Date(now).toISOString(),
      expires_at: expiresMs === null ? null : new Date(expiresMs).toISOString(),
      auto_renewing: Boolean(item.autoRenewingPlan?.autoRenewEnabled) && status !== "expired",
      last_verified_at: new Date(now).toISOString(),
    },
  };
}

// Purchase tokens are long opaque strings from Google. Reject anything that
// is obviously not one before it is put in a URL or the database.
export function isPlausiblePurchaseToken(token) {
  return typeof token === "string" && token.length >= 20 && token.length <= 4096 && /^[A-Za-z0-9._\-:]+$/.test(token);
}


// A definitive Play 410 cannot grant entitlement. Only an existing Play
// Plus row past its stored expiry is eligible for this settlement. Unexpected
// errors, malformed data, and still-paid rows stay untouched.
export function terminalPlayExpiryFields(row, status, reason, now = Date.now()) {
  if (status !== 410 || !["subscriptionExpired", "subscriptionNoLongerAvailable", "purchaseTokenNoLongerValid"].includes(reason)) return null;
  if (row?.provider !== "google_play" || (row.product_id !== PLUS_PRODUCT_ID &&
      !String(row.product_id || "").startsWith(PLUS_PRODUCT_ID + ":")) ||
      !["active", "in_grace_period", "on_hold", "cancelled"].includes(row.status)) return null;
  const expiry = parseTime(row.expires_at);
  if (expiry === null || expiry > now) return null;
  const stamp = new Date(now).toISOString();
  return { status: "expired", auto_renewing: false, last_verified_at: stamp, updated_at: stamp };
}
