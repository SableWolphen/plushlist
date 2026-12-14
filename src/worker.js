import { goals, minutes } from "./week-options.mjs";
const RETIRED_PATHS = new Set(["/api/plush-guardian", "/api/mamas-corner"]);

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/week-plan") return weekPlan(request, env);
    if (RETIRED_PATHS.has(url.pathname)) return json({ error: "This feature has been retired." }, 410);
    return env.ASSETS.fetch(request);
  },
};

async function weekPlan(request, env) {
  const origin = request.headers.get("origin");
  const allowed = ["https://plushlife.plushlife-app.workers.dev", "https://sablewolphen.github.io", "https://localhost", "capacitor://localhost"];
  if (origin && !allowed.includes(origin)) return json({}, 403);
  function reply(data, status = 200) {
    const response = json(data, status);
    if (origin) response.headers.set("Access-Control-Allow-Origin", origin);
    response.headers.set("Access-Control-Allow-Headers", "Authorization, Content-Type");
    response.headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
    return response;
  }
  if (request.method === "OPTIONS") return reply({});
  if (request.method !== "POST") return reply({}, 405);
  const enabled = Boolean(env.OPENAI_API_KEY && env.PLAN_LIMIT && env.PLAN_TOTAL);
  if (new URL(request.url).search === "?status") return reply({ enabled });
  if (!enabled) return reply({}, 503);
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return reply({}, 401);
  if (Number(request.headers.get("content-length")) > 512) return reply({}, 413);
  const input = await request.json().catch(() => null);
  if (!goals.includes(input?.goal) || !minutes.includes(input?.minutes)) return reply({}, 400);
  try {
    const auth = await fetch("https://pvitdhixycegmcovapyh.supabase.co/auth/v1/user", {
      headers: { authorization, apikey: "sb_publishable_SScDCEHovc68ITiEUu6lCg_mHPe2oaI" },
      signal: AbortSignal.timeout(5000)
    });
    if (!auth.ok) return reply({}, 401);
    const user = await auth.json();
    if (!user.id || user.is_anonymous || user.role !== "authenticated") return reply({}, 403);
    if (!(await env.PLAN_LIMIT.limit({key:user.id})).success ||
        !(await env.PLAN_TOTAL.limit({key:"weekly"})).success) return reply({}, 429);
    const result = await fetch("https://api.openai.com/v1/responses", {
      method:"POST", signal:AbortSignal.timeout(25000),
      headers: { Authorization:"Bearer " + env.OPENAI_API_KEY, "Content-Type":"application/json" },
      body:JSON.stringify({
        model:"gpt-6.3-astra", store:false, max_output_tokens:900, reasoning:{effort:"low"},
        instructions:"Write a gentle first-person weekly intention followed by three concrete tiny steps for separate days. Respect the time per day. Plain text under 80 words. No medical advice, links or preamble.",
        input:input.goal + ", " + input.minutes + " minutes per day."
      })
    });
    if (!result.ok) return reply({}, 502);
    const data = await result.json();
    const plan = data.output?.find(item => item.type === "message")?.content?.find(part => part.type === "output_text")?.text?.trim();
    return data.status === "completed" && plan && plan.length <= 2000 ? reply({plan}) : reply({}, 502);
  } catch { return reply({}, 503); }
}
