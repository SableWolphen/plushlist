// Serves the PlushLife website. PlushLife makes no AI calls: the old chat
// endpoints are closed so an older Android build can never reach them.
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
    if (RETIRED_PATHS.has(url.pathname)) return json({ error: "This feature has been retired." }, 410);
    return env.ASSETS.fetch(request);
  },
};
