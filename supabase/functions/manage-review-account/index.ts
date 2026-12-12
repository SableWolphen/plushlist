import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.0";
import { handleManageReviewAccount } from "../_shared/review-account-rules.mjs";

// Admin-only helper for the two Play Store review accounts (cozy and
// guardian). The app's admin panel calls it with { role, email, password }.
//
// It can only ever change the review account for the given role: the account
// whose server-only app_metadata says play_review_account = true and
// review_role = <role>. Any other email is refused, and nothing is changed
// when the accounts cannot be checked. The rules live in
// ../_shared/review-account-rules.mjs so they can be tested.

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

    // Client scoped to the caller's own JWT: getUser() verifies the session
    // and is_app_admin() checks private.app_admins for auth.uid().
    const callerClient = createClient(url, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: userData, error: userError } = await callerClient.auth.getUser();
    if (userError || !userData?.user) return json({ error: "Session is not valid." }, 401);

    let body: unknown = {};
    try { body = await req.json(); } catch (_e) { return json({ error: "Invalid request." }, 400); }

    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const outcome = await handleManageReviewAccount(body, {
      callerId: userData.user.id,
      isAdmin: async () => {
        const { data, error } = await callerClient.rpc("is_app_admin");
        return !error && data === true;
      },
      listUsers: (params: { page: number; perPage: number }) => admin.auth.admin.listUsers(params),
      createUser: (attributes: Record<string, unknown>) => admin.auth.admin.createUser(attributes),
      updateUserById: (id: string, attributes: Record<string, unknown>) => admin.auth.admin.updateUserById(id, attributes),
    });
    return json(outcome.body, outcome.status);
  } catch (_err) {
    return json({ error: "Something went wrong. Nothing was changed." }, 500);
  }
});
