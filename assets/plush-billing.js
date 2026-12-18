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
  const EXPECTED_PERIODS = Object.freeze({ "plus-monthly": "P1M", "plus-yearly": "P1Y" });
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
    const token = await assertAccount(deps);
    const { data, error } = await deps.supabase.functions.invoke("verify-play-subscription", { body, headers: { Authorization: "Bearer " + token } });
    if (error || !data || data.ok !== true) throw new Error("We couldn't confirm the purchase with Google yet. Don’t buy again. Try Restore purchase in a moment.");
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

  async function assertAccount(deps) {
    if (!deps?.userId || !deps.supabase?.auth?.getSession || deps.isCurrent?.() === false) {
      throw new Error("Sign in to the same PlushLife account to use Google Play.");
    }
    const { data, error } = await deps.supabase.auth.getSession();
    if (error || data?.session?.user?.id !== deps.userId || !data.session.access_token || deps.isCurrent?.() === false) {
      throw new Error("Your PlushLife account changed or isn’t signed in. Try again.");
    }
    return data.session.access_token;
  }

  async function checkPurchaseReady(deps) {
    const token = await assertAccount(deps);
    if (!deps.supabase.functions?.invoke) throw new Error("Purchases can’t be verified right now.");
    const { data, error } = await deps.supabase.functions.invoke("verify-play-subscription", { body: { action: "readiness" }, headers: { Authorization: "Bearer " + token } });
    if (error || data?.ok !== true || data?.checkoutReady !== true) {
      throw new Error("Purchases can’t be verified right now. No purchase was opened.");
    }
    await assertAccount(deps);
  }

  function validQuote(plan) {
    return Object.values(PLUS_BASE_PLANS).includes(plan?.basePlanId) && plan.period === EXPECTED_PERIODS[plan.basePlanId]
      && typeof plan.price === "string" && Boolean(plan.price.trim())
      && Number.isSafeInteger(plan.priceAmountMicros) && plan.priceAmountMicros > 0
      && /^[A-Z]{3}$/.test(plan.currencyCode || "");
  }

  function plainPlan(plan) {
    // Intro/trial offers stay unavailable until their exact pricing has been reviewed.
    const phases = plan?.pricingPhases;
    if (plan?.offerId || !Array.isArray(phases) || phases.length !== 1 || phases[0].recurrenceMode !== 1) return null;
    const phase = phases[0];
    const quote = { basePlanId: plan.basePlanId, price: phase.formattedPrice, priceAmountMicros: phase.priceAmountMicros,
      period: phase.billingPeriod, currencyCode: phase.currencyCode };
    return validQuote(quote) ? quote : null;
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
      await checkPurchaseReady(deps);
      const result = await plugin.getProducts({ productId: PLUS_PRODUCT_ID });
      await assertAccount(deps);
      if (result?.productId !== PLUS_PRODUCT_ID || !Array.isArray(result.plans)) return [];
      const plans = result.plans.map(plainPlan).filter(Boolean);
      return [PLUS_BASE_PLANS.yearly, PLUS_BASE_PLANS.monthly]
        .flatMap(id => plans.filter(plan => plan.basePlanId === id).length === 1 ? plans.filter(plan => plan.basePlanId === id) : []);

    },

    // Resolves { success: true, plan } only after the server has confirmed
    // the purchase with Google. Cancelled and pending purchases never count.
    async purchase(quote, deps) {
      const plugin = guard(deps);
      let hash;
      try {
        if (!validQuote(quote)) throw new Error("Check the latest Google Play price before buying.");
        await checkPurchaseReady(deps);
        const existing = await GooglePlayBillingProvider.getCheckoutEntitlements(deps);
        if (existing.some(row => ["active","in_grace_period"].includes(row.status) &&
            String(row.product_id || "").split(":")[0] === PLUS_PRODUCT_ID &&
            (!row.expires_at || !Number.isFinite(Date.parse(row.expires_at)) || Date.parse(row.expires_at) > Date.now()))) {
          throw new Error("This PlushLife account may already have Plus. Use Restore purchase before buying again.");
        }
        hash = await accountHash(deps.userId, deps);
        await assertAccount(deps);
      } catch (error) {
        throw Object.assign(new Error(error?.message || "Please check Google Play prices again."), { code: "purchase_not_started" });
      }
      const { basePlanId, priceAmountMicros, period, currencyCode, price } = quote;
      const result = await plugin.purchase({ productId: PLUS_PRODUCT_ID, basePlanId, accountHash: hash,
        priceAmountMicros: String(priceAmountMicros), period, currencyCode, formattedPrice: price });
      await assertAccount(deps);
      const status = result && result.status;
      if (status === "cancelled") return { success: false, status: "cancelled" };
      if (status === "pending") return { success: false, status: "pending" };
      if (status === "already_owned") {
        const restored = await GooglePlayBillingProvider.restorePurchases(deps);
        return { ...restored, status: "already_owned" };
      }
      if (status !== "purchased" || !result.purchaseToken) throw new Error("The purchase didn't finish.");
      const verified = await serverVerify(deps, { action: "verify", purchaseToken: result.purchaseToken });
      await assertAccount(deps);
      return { success: verified.plan === "plushplus", status: "verified", plan: verified.plan };
    },

    // Sends every Play subscription on this device to the server to check.
    async restorePurchases(deps) {
      const plugin = guard(deps);
      await checkPurchaseReady(deps);
      const result = await plugin.queryPurchases();
      await assertAccount(deps);
      const purchases = result && Array.isArray(result.purchases) ? result.purchases : [];
      let plan = "free";
      let restoredCount = 0;
      let foundCount = 0;
      for (const purchase of purchases) {
        if (!Array.isArray(purchase.products) || !purchase.products.includes(PLUS_PRODUCT_ID)) continue;
        foundCount += 1;
        await assertAccount(deps);
        const verified = await serverVerify(deps, { action: "verify", purchaseToken: purchase.purchaseToken });
        await assertAccount(deps);
        if (verified.plan === "plushplus") { plan = "plushplus"; restoredCount += 1; }
      }
      return { success: plan === "plushplus", restoredCount, foundCount, plan };
    },

    // A read failure is not an empty account: the store must not offer a
    // second subscription when existing membership cannot be checked.
    async getCheckoutEntitlements(deps) {
      if (!isEnabled(deps)) throw new Error(NOT_OPEN);
      await assertAccount(deps);
      const { data, error } = await deps.supabase.from("entitlements")
        .select("user_id, provider, product_id, status, expires_at, auto_renewing, last_verified_at")
        .eq("user_id", deps.userId).order("updated_at", { ascending: false }).limit(5);
      await assertAccount(deps);
      if (error || !Array.isArray(data) || data.some(row => row?.user_id !== deps.userId)) {
        throw new Error("Couldn’t check this account’s subscription.");
      }
      return data;
    },

    // Reads this account's own entitlement rows (server-written only).
    // Returns null while buying is off or when there are none.
    async getSubscriptionStatus(deps) {
      if (!isEnabled(deps) || !deps || !deps.supabase || !deps.userId) return null;
      const { data, error } = await deps.supabase
        .from("entitlements")
        .select("provider, product_id, status, expires_at, auto_renewing, last_verified_at")
        .eq("user_id", deps.userId)
        .order("updated_at", { ascending: false })
        .limit(5);
      if (error || !Array.isArray(data) || !data.length) return null;
      return data;
    },

    async manageSubscription(deps) {
      const plugin = guard(deps);
      await assertAccount(deps);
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
