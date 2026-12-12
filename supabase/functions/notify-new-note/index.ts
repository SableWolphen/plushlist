import webpush from "npm:web-push@3.6.7";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.0";
import { decideNotePush, NOTE_FRESH_MS, NOTE_LEDGER_KEY } from "../_shared/note-notify-rules.mjs";

// Sends the owner a push after a note is saved in support_notes. The app
// calls it (fire-and-forget) with { owner_user_id }; any caregiver_name or
// message in the request is ignored.
//
// Who may trigger it, the rate limit and the push text are decided in
// ../_shared/note-notify-rules.mjs: the caller must be the owner or have an
// active, accepted Guardian link that allows notes; the text comes from the
// caller's own note saved in the last few minutes; each note is announced
// once; and each sender gets at most a few pushes an hour.

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

// FCM v1 sends need a short-lived OAuth access token minted from the Firebase
// service account key (FIREBASE_SERVICE_ACCOUNT_JSON secret), signed as a JWT
// and exchanged with Google's token endpoint — there's no simple server key
// for the v1 API the way the old legacy FCM API had.
async function getFcmAccessToken(): Promise<{ accessToken: string; projectId: string } | null> {
  const serviceAccountJson = Deno.env.get("FIREBASE_SERVICE_ACCOUNT_JSON");
  if (!serviceAccountJson) return null;
  const serviceAccount = JSON.parse(serviceAccountJson);
  const tokenUri = serviceAccount.token_uri || "https://oauth2.googleapis.com/token";
  const nowSeconds = Math.floor(Date.now() / 1000);
  const encode = (value: unknown) => btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const unsigned = `${encode({ alg: "RS256", typ: "JWT" })}.${encode({
    iss: serviceAccount.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: tokenUri,
    iat: nowSeconds,
    exp: nowSeconds + 3600,
  })}`;
  const pemContents = String(serviceAccount.private_key)
    .replace(/-----BEGIN PRIVATE KEY-----/, "")
    .replace(/-----END PRIVATE KEY-----/, "")
    .replace(/\s+/g, "");
  const keyBytes = Uint8Array.from(atob(pemContents), (c) => c.charCodeAt(0));
  const cryptoKey = await crypto.subtle.importKey("pkcs8", keyBytes.buffer, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const signatureBuffer = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", cryptoKey, new TextEncoder().encode(unsigned));
  const signature = btoa(String.fromCharCode(...new Uint8Array(signatureBuffer))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const tokenResponse = await fetch(tokenUri, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${signature}` }),
  });
  const tokenData = await tokenResponse.json();
  if (!tokenResponse.ok || !tokenData.access_token) throw new Error("FCM auth failed");
  return { accessToken: tokenData.access_token, projectId: serviceAccount.project_id };
}

async function sendFcmPush(fcm: { accessToken: string; projectId: string }, fcmToken: string, payload: { title: string; body: string; url: string }) {
  const response = await fetch(`https://fcm.googleapis.com/v1/projects/${fcm.projectId}/messages:send`, {
    method: "POST",
    headers: { Authorization: `Bearer ${fcm.accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      message: {
        token: fcmToken,
        notification: { title: payload.title, body: payload.body },
        data: { url: payload.url },
        android: { priority: "high" },
      },
    }),
  });
  if (!response.ok) {
    const errorBody = await response.json().catch(() => ({}));
    const status = errorBody?.error?.status;
    const error = new Error("FCM send failed") as Error & { invalidToken?: boolean };
    error.invalidToken = status === "UNREGISTERED" || status === "NOT_FOUND";
    throw error;
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  try {
    const url = Deno.env.get("SUPABASE_URL") || "";
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    if (!url || !anonKey || !serviceKey) return json({ error: "Not configured." }, 503);

    const authHeader = req.headers.get("Authorization") || "";
    if (!authHeader.startsWith("Bearer ")) return json({ error: "Not signed in." }, 401);

    // Client scoped to the caller's own JWT, so we can trust auth.getUser()
    const callerClient = createClient(url, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: userData, error: userError } = await callerClient.auth.getUser();
    const caller = userData?.user;
    if (userError || !caller) return json({ error: "Session is not valid." }, 401);

    let body: { owner_user_id?: unknown } = {};
    try { body = await req.json(); } catch (_e) { return json({ error: "Invalid request." }, 400); }
    const ownerUserId = String(body?.owner_user_id || "");

    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const now = Date.now();

    let links: unknown[] = [];
    if (ownerUserId && ownerUserId !== caller.id) {
      const { data, error } = await admin
        .from("caregiver_links")
        .select("owner_user_id, caregiver_email, label, active, accepted_at, can_send_notes")
        .eq("owner_user_id", ownerUserId);
      if (error) return json({ error: "Couldn't check the Guardian link." }, 503);
      links = data || [];
    }

    let latestNote = null;
    if (ownerUserId) {
      const { data, error } = await admin
        .from("support_notes")
        .select("id, body, created_at")
        .eq("owner_user_id", ownerUserId)
        .eq("caregiver_user_id", caller.id)
        .gte("created_at", new Date(now - NOTE_FRESH_MS).toISOString())
        .order("created_at", { ascending: false })
        .limit(1);
      if (error) return json({ error: "Couldn't check the note." }, 503);
      latestNote = data?.[0] || null;
    }

    const appMetadata = (caller.app_metadata || {}) as Record<string, unknown>;
    const decision = decideNotePush({
      callerId: caller.id,
      callerEmail: caller.email || "",
      ownerUserId,
      links,
      latestNote,
      ledger: appMetadata[NOTE_LEDGER_KEY],
      now,
    });
    if (!decision.send) return json(decision.body, decision.status);

    // Record the push before sending, so a repeated call cannot announce the
    // same note twice or go past the hourly limit. If it cannot be recorded,
    // send nothing.
    const { error: ledgerError } = await admin.auth.admin.updateUserById(caller.id, {
      app_metadata: { ...appMetadata, [NOTE_LEDGER_KEY]: decision.ledger },
    });
    if (ledgerError) return json({ error: "Couldn't record the notification." }, 503);

    const { data: pref } = await admin.from("app_preferences").select("notifications_enabled, discreet_notifications").eq("user_id", ownerUserId).maybeSingle();
    if (!pref?.notifications_enabled) return json({ sent: 0, reason: "notifications disabled" });

    // This account has discreet mode on: the person has asked for nothing revealing
    // to show up on their lock screen at all, so skip the push entirely rather than
    // sending a vague stand-in. They'll still see the note and the in-app unread badge
    // next time they open PlushLife.
    if (pref.discreet_notifications) return json({ sent: 0, reason: "discreet mode: skipped" });

    const { data: subscriptions } = await admin.from("push_subscriptions").select("id, platform, endpoint, p256dh, auth, fcm_token").eq("user_id", ownerUserId);
    if (!subscriptions?.length) return json({ sent: 0, reason: "no subscriptions" });

    const payload = decision.payload;
    let sent = 0;
    let fcm: { accessToken: string; projectId: string } | null | undefined;
    let webPushReady = false;
    for (const sub of subscriptions) {
      if (sub.platform === "android") {
        if (fcm === undefined) fcm = await getFcmAccessToken().catch(() => null);
        if (!fcm) continue;
        try {
          await sendFcmPush(fcm, sub.fcm_token, payload);
          sent += 1;
        } catch (pushError) {
          if ((pushError as { invalidToken?: boolean }).invalidToken) await admin.from("push_subscriptions").delete().eq("id", sub.id);
        }
        continue;
      }
      if (!webPushReady) {
        const publicKey = Deno.env.get("VAPID_PUBLIC_KEY") || "";
        const privateKey = Deno.env.get("VAPID_PRIVATE_KEY") || "";
        if (!publicKey || !privateKey) continue;
        webpush.setVapidDetails("mailto:plushlist@example.com", publicKey, privateKey);
        webPushReady = true;
      }
      try {
        await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, JSON.stringify(payload));
        sent += 1;
      } catch (pushError) {
        const statusCode = Number((pushError as { statusCode?: number }).statusCode || 0);
        if (statusCode === 404 || statusCode === 410) await admin.from("push_subscriptions").delete().eq("id", sub.id);
      }
    }
    return json({ sent });
  } catch (_err) {
    return json({ error: "Something went wrong." }, 500);
  }
});
