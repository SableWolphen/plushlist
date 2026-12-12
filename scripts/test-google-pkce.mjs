// Google sign-in in the Android app uses the PKCE flow: only a one-time code
// comes back through plushlife://login-callback, and the app swaps it for a
// session with the secret it kept. Tokens in the link are never accepted.
//
// Runs the real sign-in script from login.html with stub Supabase and
// Capacitor objects.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const html = fs.readFileSync(new URL("../login.html", import.meta.url), "utf8");
// Inline script bodies from our own login.html, found by plain text search
// (this reads a trusted local file; it is not an HTML filter).
function inlineScripts(source) {
  const lower = source.toLowerCase();
  const bodies = [];
  let at = 0;
  for (;;) {
    const open = lower.indexOf("<script", at);
    if (open === -1) break;
    const bodyStart = lower.indexOf(">", open) + 1;
    const close = lower.indexOf("</script", bodyStart);
    if (bodyStart === 0 || close === -1) break;
    bodies.push(source.slice(bodyStart, close));
    at = close + 8;
  }
  return bodies;
}
const scripts = inlineScripts(html);
const signInScript = scripts.find((code) => code.includes("finishOAuthUrl"));
assert.ok(signInScript, "login.html keeps its sign-in script inline");

function element() {
  const listeners = {};
  return {
    listeners,
    textContent: "",
    value: "",
    disabled: false,
    style: {},
    classList: { add() {}, remove() {}, toggle() { return false; }, contains() { return false; } },
    addEventListener(type, fn) { listeners[type] = fn; },
    setAttribute() {},
    focus() {},
  };
}

function run({ native }) {
  const clients = [];
  const replaced = [];
  const appListeners = {};
  const elements = {};
  let launchUrl = null;
  const context = {
    console,
    URL,
    URLSearchParams,
    setTimeout: () => 0,
    Promise,
    document: {
      body: element(),
      getElementById(id) { return (elements[id] ||= element()); },
    },
    matchMedia: () => ({ matches: false }),
    location: { href: "https://localhost/login.html", replace(url) { replaced.push(url); } },
    open: () => ({}),
    supabase: {
      createClient(url, key, options) {
        const calls = { oauth: [], exchange: [], setSession: [] };
        const client = {
          options,
          calls,
          auth: {
            getSession: async () => ({ data: { session: null } }),
            signInWithOAuth: async (args) => { calls.oauth.push(args); return { data: { url: "https://pvitdhixycegmcovapyh.supabase.co/auth/v1/authorize?provider=google&code_challenge=x" }, error: null }; },
            exchangeCodeForSession: async (code, opts) => { calls.exchange.push({ code, opts }); return { data: {}, error: null }; },
            setSession: async (tokens) => { calls.setSession.push(tokens); return { data: {}, error: null }; },
            signInWithOtp: async () => ({ error: null }),
            verifyOtp: async () => ({ error: null }),
            signInWithPassword: async () => ({ error: null }),
          },
        };
        clients.push(client);
        return client;
      },
    },
  };
  if (native) {
    context.Capacitor = {
      isNativePlatform: () => true,
      Plugins: { App: { addListener(type, fn) { appListeners[type] = fn; }, getLaunchUrl: async () => ({ url: launchUrl }) } },
    };
  }
  context.window = context;
  vm.createContext(context);
  vm.runInContext(signInScript, context);
  return { clients, replaced, appListeners, elements, context };
}

const settle = () => new Promise((resolve) => setImmediate(resolve));

// --- Android app -----------------------------------------------------------
{
  const { clients, replaced, appListeners, elements } = run({ native: true });
  assert.equal(clients.length, 2, "the app makes one extra client just for Google sign-in");
  const [main, oauth] = clients;
  assert.equal(main.options.auth.flowType, undefined, "email code and password sign-in are unchanged");
  assert.equal(oauth.options.auth.flowType, "pkce");
  assert.equal(oauth.options.auth.detectSessionInUrl, false);

  await elements.googleSignIn.listeners.click();
  assert.equal(oauth.calls.oauth.length, 1, "Google sign-in starts on the PKCE client");
  assert.equal(main.calls.oauth.length, 0);
  assert.equal(oauth.calls.oauth[0].options.redirectTo, "plushlife://login-callback", "the Android return link is unchanged");
  assert.equal(oauth.calls.oauth[0].options.skipBrowserRedirect, true);

  const onUrl = appListeners.appUrlOpen;
  assert.equal(typeof onUrl, "function", "the app listens for the return link");

  // Tokens in the link are refused.
  await onUrl({ url: "plushlife://login-callback#access_token=a&refresh_token=b&expires_in=3600&token_type=bearer" });
  await settle();
  assert.equal(main.calls.setSession.length + oauth.calls.setSession.length, 0, "tokens handed in through the link are never used");
  assert.deepEqual(replaced, []);
  assert.match(elements.message.textContent, /without a usable sign-in/);

  // Some other link is ignored.
  await onUrl({ url: "plushlife://open-today" });
  assert.equal(oauth.calls.exchange.length, 0);

  // An error from Google is shown, not exchanged.
  await onUrl({ url: "plushlife://login-callback?error=access_denied&error_code=access_denied" });
  await settle();
  assert.equal(oauth.calls.exchange.length, 0);
  assert.match(elements.message.textContent, /couldn't be completed/);

  // The one-time code is exchanged once, on the PKCE client.
  await Promise.all([
    onUrl({ url: "plushlife://login-callback?code=one-time-code" }),
    onUrl({ url: "plushlife://login-callback?code=one-time-code" }),
  ]);
  await settle();
  assert.deepEqual(oauth.calls.exchange, [{ code: "one-time-code", opts: undefined }], "the same code is exchanged once");
  assert.equal(main.calls.exchange.length, 0);
  assert.deepEqual(replaced, ["./"], "signed in: PlushLife opens");
}
{
  // A flow id in the return link is passed on.
  const { clients, appListeners } = run({ native: true });
  await appListeners.appUrlOpen({ url: "plushlife://login-callback?code=c2&sb_flow_id=flow-123" });
  await settle();
  assert.equal(JSON.stringify(clients[1].calls.exchange), JSON.stringify([{ code: "c2", opts: { flowId: "flow-123" } }]));
}
{
  // A failed exchange lets the person try again with a new code.
  const { clients, appListeners, replaced, elements } = run({ native: true });
  const oauth = clients[1];
  oauth.auth.exchangeCodeForSession = async (code) => { oauth.calls.exchange.push({ code }); return { data: {}, error: { message: "code verifier missing" } }; };
  await appListeners.appUrlOpen({ url: "plushlife://login-callback?code=bad" });
  await settle();
  assert.match(elements.message.textContent, /couldn't be completed/);
  assert.deepEqual(replaced, []);
  await appListeners.appUrlOpen({ url: "plushlife://login-callback?code=bad" });
  await settle();
  assert.equal(oauth.calls.exchange.length, 2, "after a failure the same link can be tried again");
}

// --- Website ---------------------------------------------------------------
{
  const { clients, elements } = run({ native: false });
  assert.equal(clients.length, 1, "the website keeps one client and its https return");
  await elements.googleSignIn.listeners.click();
  assert.equal(clients[0].calls.oauth.length, 1);
  assert.equal(clients[0].calls.oauth[0].options.redirectTo, "https://localhost/");
  assert.equal(clients[0].calls.oauth[0].options.skipBrowserRedirect, false);
}

console.log("Google PKCE checks passed: the Android app signs in with a one-time code on a PKCE client, refuses tokens in the return link, exchanges each code once, and the website and email sign-in are unchanged.");
