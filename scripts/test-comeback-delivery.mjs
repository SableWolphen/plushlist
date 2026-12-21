import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { acceptsComebackEmail, comebackTransportEnabled } from "../supabase/functions/_shared/comeback-delivery.mjs";

const accepted = { id: "synthetic", email: "mock@example.invalid",
  email_confirmed_at: "2025-01-01", app_metadata: { comeback_email_opt_in: true } };
assert.equal(acceptsComebackEmail(accepted), true);
assert.equal(acceptsComebackEmail({ ...accepted, app_metadata: {} }), false);
assert.equal(acceptsComebackEmail({ ...accepted, app_metadata: { comeback_email_opt_in: "true" } }), false);
assert.equal(acceptsComebackEmail({ ...accepted, email_confirmed_at: null }), false);
assert.equal(acceptsComebackEmail({ ...accepted, app_metadata: { ...accepted.app_metadata, comeback_email_opt_out: true } }), false);
assert.equal(comebackTransportEnabled("", "gmail"), false);
assert.equal(comebackTransportEnabled("resend", "gmail"), false);
assert.equal(comebackTransportEnabled("gmail,resend", "gmail"), false);

async function exercise(transport, { selected, dry = false, badAuth = false, optedIn = true,
  freshOptIn = true, alreadySent = false, withLink = true } = {}) {
  const name = transport === "gmail" ? "gmail" : "emails";
  const rawSource = readFileSync(new URL(`../supabase/functions/send-comeback-${name}/index.ts`, import.meta.url), "utf8");
  // Exercise the actual handler with all external effects replaced by fixtures.
  const source = rawSource.replace(/^import .+;\s*$/gm, "");
  const opts = { SUPABASE_URL: "https://example.invalid", SUPABASE_SERVICE_ROLE_KEY: "not-a-real-key",
    COMEBACK_EMAIL_TRANSPORT: selected, COMEBACK_EMAIL_CRON_SECRET: "mock", CRON_SECRET: withLink ? "mock" : "" };
  const counters = { db: 0, provider: 0, sent: 0, marked: 0 };
  const fixtureUser = { ...accepted, app_metadata: optedIn ? accepted.app_metadata : {} };
  const freshUser = { ...accepted, app_metadata: freshOptIn && optedIn
    ? { ...accepted.app_metadata, ...(alreadySent ? { comeback_email_state: transport === "gmail"
      ? { activity_key:"mock", sent_2d:"earlier" } : { activity_key:"2025-01-01", sent_10d:"earlier" } } : {}) }
    : {} };
  const admin = {
    async rpc(id) {
      counters.db++;
      if (id === "plushlife_gmail_comeback_candidates") return { data: [{ user_id:"synthetic",
        email:accepted.email, stage:"2d", activity_key:"mock", unsubscribe_url: withLink ? "https://example.invalid/stop" : "" }] };
      if (id === "plushlife_mark_gmail_comeback_sent") { counters.marked++; return {}; }
      return { data: "synthetic-password" };
    },
    auth: { admin: {
      async listUsers() { counters.db++; return { data: { users:[fixtureUser] } }; },
      async getUserById() { counters.db++; return { data:{ user:freshUser } }; },
      async updateUserById(_, patch) {
        assert.deepEqual(Object.keys(patch.app_metadata), ["comeback_email_state"], "do not overwrite current consent");
        counters.db++; counters.marked++; return {};
      },
    }},
    from() { counters.db++; return { select: () => ({ eq: () => ({ maybeSingle: async () =>
      ({ data:{last_active_at:"2025-01-01"} }) }) }) }; },
  };
  let handler;
  const Deno = { env: { get: (k) => opts[k] }, serve: (fn) => { handler = fn; } };
  const nodemailer = { createTransport: () => ({
    async verify() { counters.provider++; },
    async sendMail(packet) { assert.ok(packet.headers["List-Unsubscribe"]); counters.sent++; return {messageId:"mock"}; },
  }) };
  const fetch = async (url, options) => {
    assert.equal(url, "https://api.resend.com/emails");
    assert.ok(JSON.parse(options.body).headers["List-Unsubscribe"]);
    counters.provider++; counters.sent++;
    return Response.json({id:"mock"});
  };
  const fn = new Function("Deno", "createClient", "nodemailer", "fetch", "acceptsComebackEmail", "comebackTransportEnabled",
    stripTypeScriptTypes(source, { mode: "transform" }));
  fn(Deno, () => admin, nodemailer, fetch, acceptsComebackEmail, comebackTransportEnabled);
  const response = await handler(new Request("https://example.invalid/send" + (dry ? "?dry_run=1" : ""), {
    method: "POST", headers: { "x-cron-secret": badAuth ? "wrong" : "mock" },
  }));
  return { status:response.status, data: await response.json(), counters };
}
const noEffects = { db:0, provider:0, sent:0, marked:0 };
for (const kind of ["gmail", "resend"]) {
  const missing = await exercise(kind);
  assert.equal(missing.data.paused, true); assert.deepEqual(missing.counters,noEffects);
  assert.deepEqual((await exercise(kind,{selected:"other"})).counters,noEffects);
  const auth = await exercise(kind,{selected:kind,badAuth:true});
  assert.equal(auth.status,401); assert.deepEqual(auth.counters,noEffects);
  const dry = await exercise(kind,{selected:kind,dry:true});
  assert.equal(dry.data.dry_run,true); assert.deepEqual(dry.counters,noEffects);
  for (const opts of [{optedIn:false},{freshOptIn:false},{withLink:false},{alreadySent:true}]) {
    const result = await exercise(kind,{selected:kind,...opts});
    assert.equal(result.data.sent,0); assert.equal(result.counters.sent,0); assert.equal(result.counters.marked,0);
  }
  const delivery = await exercise(kind,{selected:kind});
  assert.equal(delivery.data.sent,1); assert.equal(delivery.counters.sent,1); assert.equal(delivery.counters.marked,1);
  assert.ok(!JSON.stringify(delivery.data).includes(accepted.email));
  assert.ok(!JSON.stringify(delivery.data).includes(accepted.id));
}
console.log("Comeback endpoints pause by default; dry run never contacts providers, consent/address are rechecked, unsubscribe is required; one synthetic delivery per selected transport.");
