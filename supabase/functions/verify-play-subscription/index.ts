import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  PLAY_PACKAGE_NAME,
  PLUS_PRODUCT_ID,
  PLUS_BASE_PLANS,
  PLUS_PLAN_ID,
  evaluatePlaySubscription,
  isPlausiblePurchaseToken,
  isGooglePlayTestPurchase,
  testerMayVerify,
  terminalPlayExpiryFields,
} from "../_shared/play-subscription-rules.mjs";

// Confirms a PlushLife Plus purchase with Google before anything is unlocked.
//
// The app never decides on its own that someone paid. After Google Play's
// purchase sheet finishes, the app sends the purchase token here; this
// function asks the Google Play Developer API about that token, checks it is
// the PlushLife Plus subscription and that it belongs to the signed-in
// account, writes the result to public.entitlements with the service role
// (clients cannot write that table), and acknowledges the purchase. A
// purchase that is never acknowledged is refunded by Google after 3 days, so
// a failure here never leaves someone charged for nothing.
//
// Off by default. Tester mode permits only approved authenticated UUIDs and
// Google-confirmed test purchases; it cannot activate public checkout.
//
// Secrets this function needs (set in Supabase, never in the repo):
//   PLUS_BILLING_ENABLED              "true" to enable public verification
//   PLUS_BILLING_TESTER_USER_IDS       comma-separated approved UUIDs for tests
//   GOOGLE_PLAY_SERVICE_ACCOUNT_JSON  key file of a Google Cloud service
//                                     account given "View financial data"
//                                     and "Manage orders and subscriptions"
//                                     in Play Console

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const BILLING_ENABLED = Deno.env.get("PLUS_BILLING_ENABLED") === "true";
const TESTER_USER_IDS = Deno.env.get("PLUS_BILLING_TESTER_USER_IDS") || "";
const SERVICE_ACCOUNT_JSON = Deno.env.get("GOOGLE_PLAY_SERVICE_ACCOUNT_JSON") || "";

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) throw new Error("Supabase service credentials are missing.");

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function base64Url(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function sha256Hex(text: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

let cachedToken: { value: string; expiresAt: number } | null = null;

// Signs a short-lived JWT with the service account's private key and trades
// it for an OAuth access token limited to the Play Developer API scope.
async function getGoogleAccessToken() {
  if (cachedToken && cachedToken.expiresAt - 60_000 > Date.now()) return cachedToken.value;
  const account = JSON.parse(SERVICE_ACCOUNT_JSON);
  if (!account.client_email || !account.private_key) throw new Error("Service account key is incomplete.");
  const nowSeconds = Math.floor(Date.now() / 1000);
  const encoder = new TextEncoder();
  const header = base64Url(encoder.encode(JSON.stringify({ alg: "RS256", typ: "JWT" })));
  const claims = base64Url(encoder.encode(JSON.stringify({
    iss: account.client_email,
    scope: "https://www.googleapis.com/auth/androidpublisher",
    aud: "https://oauth2.googleapis.com/token",
    iat: nowSeconds,
    exp: nowSeconds + 3600,
  })));
  const pem = String(account.private_key).replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), (char) => char.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const signature = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, encoder.encode(`${header}.${claims}`)));
  const assertion = `${header}.${claims}.${base64Url(signature)}`;
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
  });
  if (!response.ok) throw new Error("Google sign-in for the Play API failed.");
  const data = await response.json();
  cachedToken = { value: String(data.access_token), expiresAt: Date.now() + Number(data.expires_in || 3600) * 1000 };
  return cachedToken.value;
}

const PLAY_API = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PLAY_PACKAGE_NAME}`;

async function fetchPlaySubscription(purchaseToken: string) {
  const accessToken = await getGoogleAccessToken();
  const response = await fetch(`${PLAY_API}/purchases/subscriptionsv2/tokens/${encodeURIComponent(purchaseToken)}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (response.status === 410) {
    const failure = await response.json().catch(() => null);
    return { purchase: null, status: 410, reason: failure?.error?.errors?.[0]?.reason ?? "" };
  }
  if (response.status === 404 || response.status === 400) return { purchase: null, status: response.status, reason: "" };
  if (!response.ok) throw new Error(`Play API answered ${response.status}.`);
  return { purchase: await response.json(), status: response.status, reason: "" };
}

async function acknowledge(purchaseToken: string) {
  const accessToken = await getGoogleAccessToken();
  const response = await fetch(
    `${PLAY_API}/purchases/subscriptions/${PLUS_PRODUCT_ID}/tokens/${encodeURIComponent(purchaseToken)}:acknowledge`,
    { method: "POST", headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" }, body: "{}" },
  );
  // Already acknowledged also answers with an error; the next verify sees
  // ACKNOWLEDGED and stops asking, so this is safe to ignore.
  return response.ok;
}

type CachedPlayRow = {
  id: string; provider: string; product_id: string; purchase_token_reference: string;
  status: string; expires_at: string; updated_at: string;
};

function updateCachedPurchase(userId: string, row: CachedPlayRow, fields: object) {
  return admin.from("entitlements").update(fields)
    .eq("id", row.id)
    .eq("user_id", userId)
    .eq("provider", "google_play")
    .eq("purchase_token_reference", row.purchase_token_reference)
    .eq("updated_at", row.updated_at)
    .select("id");
}

async function verifyToken(userId: string, accountHash: string, purchaseToken: string, testerOnly: boolean, lapsedRow?: CachedPlayRow) {
  // One purchase belongs to one PlushLife account.
  const { data: other, error: otherError } = await admin
    .from("entitlements")
    .select("id")
    .eq("provider", "google_play")
    .eq("purchase_token_reference", purchaseToken)
    .neq("user_id", userId)
    .limit(1);
  if (otherError) throw new Error("Could not check purchase ownership.");
  if (other && other.length) return { ok: false, reason: "owned_by_another_account" };

  const { purchase, status: providerStatus, reason } = await fetchPlaySubscription(purchaseToken);
  const settlement = lapsedRow && terminalPlayExpiryFields(lapsedRow, providerStatus, reason);
  if (lapsedRow && settlement) {
    // This only settles already lapsed cached rows; it never grants anything,
    // touches a live renewal, or calls Play acknowledgement.
    const { data, error } = await updateCachedPurchase(userId, lapsedRow, settlement);
    if (error) throw new Error("Could not settle the expired entitlement.");
    if (!data?.length) return { ok: false, reason: "purchase_changed" };
    return { ok: true, grantsAccess: false, status: "expired" };
  }
  if (testerOnly && !isGooglePlayTestPurchase(purchase)) return { ok: false, reason: "play_test_purchase_required" };

  const result = evaluatePlaySubscription(purchase, { expectedAccountHash: accountHash });
  if (!result.ok) return result;

  const fields = { ...result.row, user_id: userId, purchase_token_reference: purchaseToken, updated_at: new Date().toISOString() };
  if (lapsedRow) {
    const { data, error } = await updateCachedPurchase(userId, lapsedRow, fields);
    if (error) throw new Error("Could not save the entitlement.");
    if (!data?.length) return { ok: false, reason: "purchase_changed" };
    // Refresh does not acknowledge purchases or retire another token. Both
    // steps remain part of the explicit purchase/restore verification below.
    return { ok: true, grantsAccess: result.grantsAccess, status: result.row.status, expiresAt: result.row.expires_at };
  }
  const { data: existing, error: existingError } = await admin
    .from("entitlements")
    .select("id")
    .eq("user_id", userId)
    .eq("provider", "google_play")
    .eq("purchase_token_reference", purchaseToken)
    .limit(1);
  if (existingError) throw new Error("Could not read entitlements.");
  const write = existing && existing.length
    ? admin.from("entitlements").update(fields).eq("id", existing[0].id)
    : admin.from("entitlements").insert(fields);
  const { error: writeError } = await write;
  if (writeError) throw new Error("Could not save the entitlement.");

  // A resubscribe or plan change gets a new token that names the old one;
  // the old row should no longer count.
  if (result.linkedPurchaseToken) {
    await admin
      .from("entitlements")
      .update({ status: "expired", auto_renewing: false, updated_at: new Date().toISOString() })
      .eq("user_id", userId)
      .eq("provider", "google_play")
      .eq("purchase_token_reference", result.linkedPurchaseToken);
  }

  if (result.needsAcknowledge) await acknowledge(purchaseToken);
  return { ok: true, grantsAccess: result.grantsAccess, status: result.row.status, expiresAt: result.row.expires_at };
}

// Body: { action: "verify", purchaseToken } after a purchase or restore, or
// { action: "refresh" } to recheck this account's stored purchases (renewals,
// cancellations, refunds) with Google. { action: "refresh_expired" } is the
// on-open recovery path for cached rows past their expiry; it has no native
// checkout/acknowledgement side effects and cannot create a row.
Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: CORS_HEADERS });
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);
  if ((!BILLING_ENABLED && !TESTER_USER_IDS.trim()) || !SERVICE_ACCOUNT_JSON) return json({ ok: false, reason: "not_open" }, 503);

  const authorization = request.headers.get("authorization") || "";
  const jwt = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!jwt) return json({ error: "Not signed in." }, 401);
  const { data: userData, error: userError } = await admin.auth.getUser(jwt);
  const caller = userData?.user;
  if (userError || !caller) return json({ error: "Session is not valid." }, 401);
  const testerOnly = !BILLING_ENABLED;
  if (testerOnly && !testerMayVerify(caller.id, TESTER_USER_IDS)) return json({ ok: false, reason: "not_open" }, 403);

  let body: { action?: unknown; purchaseToken?: unknown } = {};
  try { body = await request.json(); } catch (_e) { return json({ error: "Invalid request." }, 400); }
  const action = body?.action === "refresh" || body?.action === "refresh_expired" ? body.action : "verify";
  const accountHash = await sha256Hex(caller.id);

  try {
    let tokens: string[] = [];
    let lapsedRows: CachedPlayRow[] = [];
    if (action === "refresh_expired") {
      const { data: rows, error } = await admin
        .from("entitlements")
        .select("id, provider, product_id, purchase_token_reference, status, expires_at, updated_at")
        .eq("user_id", caller.id)
        .eq("provider", "google_play")
        .in("product_id", [PLUS_PRODUCT_ID, ...Object.values(PLUS_BASE_PLANS).map(plan => `${PLUS_PRODUCT_ID}:${plan}`)])
        .in("status", ["active", "in_grace_period", "on_hold", "cancelled"])
        .lte("expires_at", new Date().toISOString())
        .order("updated_at", { ascending: false })
        .limit(5);
      if (error) throw new Error("Could not read past-expiry entitlements.");
      lapsedRows = (rows || []).filter(row => isPlausiblePurchaseToken(row.purchase_token_reference));
    } else if (action === "verify") {
      const token = String(body?.purchaseToken || "");
      if (!isPlausiblePurchaseToken(token)) return json({ error: "Invalid purchase." }, 400);
      tokens = [token];
    } else {
      const { data: rows, error } = await admin
        .from("entitlements")
        .select("purchase_token_reference")
        .eq("user_id", caller.id)
        .eq("provider", "google_play")
        .in("status", ["active", "in_grace_period", "on_hold", "cancelled"])
        .order("updated_at", { ascending: false })
        .limit(5);
      if (error) throw new Error("Could not read entitlements.");
      tokens = (rows || []).map((row) => String(row.purchase_token_reference || "")).filter(isPlausiblePurchaseToken);
    }

    const results = [];
    for (const token of tokens) results.push(await verifyToken(caller.id, accountHash, token, testerOnly));
    for (const row of lapsedRows) results.push(await verifyToken(caller.id, accountHash, row.purchase_token_reference, testerOnly, row));
    const active = results.find((item) => item.ok && (item as { grantsAccess?: boolean }).grantsAccess);
    return json({
      ok: true,
      plan: active ? PLUS_PLAN_ID : "free",
      checked: results.length,
      reasons: results.filter((item) => !item.ok).map((item) => (item as { reason?: string }).reason),
    });
  } catch (_error) {
    return json({ ok: false, reason: "verify_failed" }, 502);
  }
});
