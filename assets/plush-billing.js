(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) {
    root.PlushLifeBilling = api;
  }
})(typeof window !== "undefined" ? window : globalThis, function () {
  // PlushLife Plus purchases through Google Play.
  //
  // SWITCHED OFF. While PLUS_BILLING_ENABLED is false every purchase-shaped
  // method rejects with "not open yet" and nothing touches Google Play or the
  // server. Turning buying on is a deliberate, reviewed change to this flag,
  // PLUSH_GOLD_BILLING_ENABLED in src/plush-gold.js, and the server secret
  // PLUS_BILLING_ENABLED (see docs/plushplus-billing-plan.md).
  //
  // How a purchase works once switched on:
  // 1. The Android plugin (PlushBillingPlugin.java) opens Google Play's own
  //    purchase sheet, tagged with a SHA-256 hash of the signed-in user id.
  // 2. The purchase token goes to the verify-play-subscription server
  //    function, which checks it with Google, writes the entitlements row and
  //    acknowledges it. Only then does the app say Plus is on.
  // 3. Status is always read back from the entitlements table, which only the
  //    server can write.
  const PLUS_BILLING_ENABLED = false;
  const PLUS_PRODUCT_ID = "plushlife_plus";
  const PLUS_BASE_PLANS = Object.freeze({ monthly: "plus-monthly", yearly: "plus-yearly" });
  const NOT_OPEN = "PlushLife Plus purchases aren't open yet.";

  function nativePlugin(deps) {
    if (deps && deps.plugin) return deps.plugin;
    const root = typeof window !== "undefined" ? window : globalThis;
    return root.Capacitor && root.Capacitor.Plugins ? root.Capacitor.Plugins.PlushBilling || null : null;
  }

  async function accountHash(userId, deps) {
    const subtle = (deps && deps.subtle) || (globalThis.crypto && globalThis.crypto.subtle);
    if (!subtle || !userId) throw new Error("Can't prepare the purchase on this device.");
    const digest = await subtle.digest("SHA-256", new TextEncoder().encode(String(userId)));
    return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
  }

  async function serverVerify(deps, body) {
    if (!deps || !deps.supabase) throw new Error("Not signed in.");
    const { data, error } = await deps.supabase.functions.invoke("verify-play-subscription", { body });
    if (error || !data || data.ok !== true) throw new Error("We couldn't confirm the purchase with Google yet. You haven't lost anything; try Restore in a moment.");
    return data;
  }

  function isEnabled(deps) {
    return (deps && typeof deps.enabled === "boolean") ? deps.enabled : PLUS_BILLING_ENABLED;
  }

  function guard(deps) {
    if (!isEnabled(deps)) throw new Error(NOT_OPEN);
    const plugin = nativePlugin(deps);
    if (!plugin) throw new Error("PlushLife Plus can be bought in the Android app.");
    return plugin;
  }

  function planFromPhases(plan) {
    const phases = Array.isArray(plan && plan.pricingPhases) ? plan.pricingPhases : [];
    // The last phase is the regular recurring price; earlier ones are trials or intro prices.
    const regular = phases[phases.length - 1] || {};
    const trial = phases.find((phase) => Number(phase.priceAmountMicros) === 0);
    return {
      basePlanId: plan.basePlanId,
      offerId: plan.offerId || null,
      price: regular.formattedPrice || "",
      period: regular.billingPeriod || "",
      freeTrialPeriod: trial ? trial.billingPeriod : null,
    };
  }

  const expiryChecks = new WeakMap();
  const PLAY_PLUS_PRODUCTS = new Set([PLUS_PRODUCT_ID, ...Object.values(PLUS_BASE_PLANS).map(plan => PLUS_PRODUCT_ID + ":" + plan)]);
  const LAPSED_PLAY_STATES = new Set(["active", "in_grace_period", "on_hold", "cancelled"]);
  function stalePlayExpiry(row, now) {
    const end = Date.parse(row?.expires_at || "");
    return row?.provider === "google_play" && PLAY_PLUS_PRODUCTS.has(row.product_id) && LAPSED_PLAY_STATES.has(row.status) &&
      Number.isFinite(end) && end <= now;
  }
  async function refreshLapsedPlay(deps) {
    if (typeof navigator !== "undefined" && navigator.onLine === false) return false;
    let accounts = expiryChecks.get(deps.supabase);
    if (!accounts) { accounts = new Map(); expiryChecks.set(deps.supabase, accounts); }
    const last = accounts.get(deps.userId), now = Date.now();
    if (last?.pending) return last.pending;
    if (last && last.retryAfter > now) return false;
    // No token or user ID is sent; the Edge Function uses the signed-in owner
    // and reads only their cached, already-lapsed subscriptions.
    const attempt = { retryAfter: now + 60_000, pending: null };
    attempt.pending = serverVerify(deps, { action: "refresh_expired" }).then(() => true, () => false)
      .finally(() => { attempt.pending = null; });
    accounts.set(deps.userId, attempt);
    return attempt.pending;
  }

  const GooglePlayBillingProvider = {
    provider: "google_play",
    productId: PLUS_PRODUCT_ID,
    basePlans: PLUS_BASE_PLANS,

    isEnabled,

    // Base plans with the price Google Play shows for this person's country.
    // Prices are never written into the app; Play Console is the source.
    async getProducts(deps) {
      const plugin = guard(deps);
      const result = await plugin.getProducts({ productId: PLUS_PRODUCT_ID });
      const plans = (result && Array.isArray(result.plans) ? result.plans : [])
        .filter((plan) => Object.values(PLUS_BASE_PLANS).includes(plan.basePlanId));
      const seen = new Map();
      for (const plan of plans) {
        const current = seen.get(plan.basePlanId);
        if (!current || (!plan.offerId && current.offerId)) seen.set(plan.basePlanId, planFromPhases(plan));
      }
      return Array.from(seen.values());
    },

    // Resolves { success: true, plan } only after the server has confirmed
    // the purchase with Google. Cancelled and pending purchases never count.
    async purchase(basePlanId, deps) {
      const plugin = guard(deps);
      if (!Object.values(PLUS_BASE_PLANS).includes(basePlanId)) throw new Error("Unknown PlushLife Plus plan.");
      if (!deps || !deps.userId) throw new Error("Sign in to buy PlushLife Plus.");
      const hash = await accountHash(deps.userId, deps);
      const result = await plugin.purchase({ productId: PLUS_PRODUCT_ID, basePlanId, accountHash: hash });
      const status = result && result.status;
      if (status === "cancelled") return { success: false, status: "cancelled" };
      if (status === "pending") return { success: false, status: "pending" };
      if (status === "already_owned") {
        const restored = await GooglePlayBillingProvider.restorePurchases(deps);
        return { ...restored, status: "already_owned" };
      }
      if (status !== "purchased" || !result.purchaseToken) throw new Error("The purchase didn't finish.");
      const verified = await serverVerify(deps, { action: "verify", purchaseToken: result.purchaseToken });
      return { success: verified.plan === "plushplus", status: "verified", plan: verified.plan };
    },

    // Sends every Play subscription on this device to the server to check.
    async restorePurchases(deps) {
      const plugin = guard(deps);
      const result = await plugin.queryPurchases();
      const purchases = result && Array.isArray(result.purchases) ? result.purchases : [];
      let plan = "free";
      let restoredCount = 0;
      for (const purchase of purchases) {
        if (!Array.isArray(purchase.products) || !purchase.products.includes(PLUS_PRODUCT_ID)) continue;
        const verified = await serverVerify(deps, { action: "verify", purchaseToken: purchase.purchaseToken });
        if (verified.plan === "plushplus") { plan = "plushplus"; restoredCount += 1; }
      }
      return { success: plan === "plushplus", restoredCount, plan };
    },

    // Reads this account's own entitlement rows (server-written only).
    // Returns null while buying is off or when there are none.
    async getSubscriptionStatus(deps) {
      if (!isEnabled(deps) || !deps || !deps.supabase || !deps.userId) return null;
      const read = async () => {
        const { data, error } = await deps.supabase
          .from("entitlements")
          .select("provider, product_id, status, expires_at, auto_renewing, last_verified_at")
          .eq("user_id", deps.userId)
          .order("updated_at", { ascending: false })
          .limit(5);
        return !error && Array.isArray(data) && data.length ? data : null;
      };
      const cached = await read();
      if (cached?.some(row => stalePlayExpiry(row, Date.now())) && await refreshLapsedPlay(deps)) {
        return await read() || cached;
      }
      // When Play cannot be reached this returns the last read, not a locally
      // asserted verification. Entitlement checks already reject past expiry.
      return cached;
    },

    async manageSubscription(deps) {
      const plugin = guard(deps);
      await plugin.manageSubscription({ productId: PLUS_PRODUCT_ID });
    },
  };

  // Documented adapter location for future Apple StoreKit support (iPhone/iPad).
  // Intentionally not implemented - do not build a fake purchase flow here.
  // When built, it must satisfy the exact same BillingProvider shape above so
  // a user who already purchased on one platform is never asked to pay twice.
  // const AppleStoreKitProvider = { provider: "apple_app_store", ... };

  function getBillingProvider() {
    // Add a platform check here (Capacitor.getPlatform() === "ios") once
    // AppleStoreKitProvider exists. Android and web both use Google Play today.
    return GooglePlayBillingProvider;
  }

  return { GooglePlayBillingProvider, getBillingProvider, PLUS_BILLING_ENABLED, PLUS_PRODUCT_ID, PLUS_BASE_PLANS };
});
