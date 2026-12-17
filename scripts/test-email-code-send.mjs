// The "Email me a code" button on login.html. Supabase lets one address ask
// for a new code about once a minute, so the button counts down after each
// send, and a refusal or a dropped connection points people to the code they
// may already have instead of a bare "try again".
//
// Runs the real sign-in script from login.html with a stub Supabase client
// and a fake clock.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const html = fs.readFileSync(new URL("../login.html", import.meta.url), "utf8");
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
const signInScript = inlineScripts(html).find((code) => code.includes("finishOAuthUrl"));
assert.ok(signInScript, "login.html keeps its sign-in script inline");

function element(text = "") {
  const listeners = {};
  return {
    listeners,
    textContent: text,
    value: "",
    disabled: false,
    style: {},
    classList: { add() {}, remove() {}, toggle() { return false; }, contains() { return false; } },
    addEventListener(type, fn) { listeners[type] = fn; },
    setAttribute() {},
    focus() {},
  };
}

function run(otpResults) {
  let now = 1_000_000;
  const intervals = new Map();
  let nextId = 1;
  const reports = [];
  const otpCalls = [];
  const elements = { send: element("Email me a code") };
  const FakeDate = { now: () => now };
  const context = {
    console, URL, URLSearchParams, Promise, Math, Number, String,
    Date: FakeDate,
    setTimeout: () => 0,
    setInterval(fn) { const id = nextId++; intervals.set(id, fn); return id; },
    clearInterval(id) { intervals.delete(id); },
    document: { body: element(), getElementById(id) { return (elements[id] ||= element()); } },
    matchMedia: () => ({ matches: false }),
    location: { href: "https://localhost/login.html", replace() {} },
    open: () => ({}),
    plushlifeReportSignInTrouble(stage, error) { reports.push({ stage, code: error?.code || error?.name }); },
    supabase: {
      createClient() {
        return {
          auth: {
            getSession: async () => ({ data: { session: null } }),
            signInWithOAuth: async () => ({ data: {}, error: null }),
            signInWithOtp: async (args) => { otpCalls.push(args); return { error: otpResults.shift() || null }; },
            verifyOtp: async () => ({ error: null }),
            signInWithPassword: async () => ({ error: null }),
          },
        };
      },
    },
  };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(signInScript, context);
  elements.email.value = "someone@example.com";
  const advance = (seconds) => {
    for (let i = 0; i < seconds; i += 1) {
      now += 1000;
      for (const fn of [...intervals.values()]) fn();
    }
  };
  return { elements, reports, otpCalls, advance };
}

// New visitors can use Google or an email code; switching away from
// password mode clears the input and hides it from sight and focus.
{
  const { elements, otpCalls } = run([]);
  assert.equal(elements.codeStage.hidden, true);
  assert.equal(elements.passwordSection.hidden, true);
  elements.create.listeners.click();
  assert.equal(elements.togglePassword.hidden, true);
  elements.returning.listeners.click();
  elements.togglePassword.listeners.click();
  elements.password.value = "fake";
  elements.showPassword.listeners.click();
  assert.equal(elements.password.type, "text");
  elements.togglePassword.listeners.click();
  assert.equal(elements.password.type, "password");
  assert.equal(elements.password.value, "");
  assert.equal(elements.passwordSection.hidden, true);
  assert.equal(elements.send.hidden, false);
  assert.deepEqual(otpCalls, []);
}

// Codes cannot be silently submitted for a new email. The timer survives
// editing the address, and the original address can return to its code.
{
  const { elements, otpCalls } = run([]);
  await Promise.all([elements.send.listeners.click(), elements.send.listeners.click()]);
  assert.equal(otpCalls.length, 1);
  assert.equal(elements.codeStage.hidden, false);
  assert.equal(elements.email.readOnly, true);
  elements.code.value = "000000";
  elements.changeEmail.listeners.click();
  assert.equal(elements.code.value, "");
  assert.equal(elements.email.readOnly, false);
  elements.email.value = "other@example.invalid";
  elements.email.listeners.input();
  assert.equal(elements.enterCode.hidden, true);
  assert.equal(elements.send.disabled, true);
  elements.email.value = "someone@example.com";
  elements.email.listeners.input();
  assert.equal(elements.enterCode.hidden, false);
  elements.enterCode.listeners.click();
  assert.equal(elements.codeStage.hidden, false);
  assert.equal(elements.email.readOnly, true);
}

// A successful send counts down for a minute, then the button comes back.
{
  const { elements, otpCalls, advance, reports } = run([]);
  await elements.send.listeners.click();
  assert.equal(otpCalls.length, 1);
  assert.match(elements.message.textContent, /Code sent/);
  assert.equal(elements.send.disabled, true, "the button waits after a send");
  assert.equal(elements.send.textContent, "Send again in 60s");
  advance(30);
  assert.equal(elements.send.textContent, "Send again in 30s");
  // A press during the wait does not ask Supabase again.
  await elements.send.listeners.click();
  assert.equal(otpCalls.length, 1, "no second request inside the minute");
  assert.match(elements.message.textContent, /code may be on its way/);
  advance(30);
  assert.equal(elements.send.disabled, false, "the button comes back after a minute");
  assert.equal(elements.send.textContent, "Send another code", "verification labels a retry as sending another code");
  elements.changeEmail.listeners.click();
  assert.equal(elements.send.textContent, "Email me a code", "the email entry stage restores the first-send label");
  await elements.send.listeners.click();
  assert.equal(otpCalls.length, 2);
  assert.equal(reports.length, 0, "a normal send is not recorded as trouble");
}

// Supabase's "only request this after N seconds" refusal starts that countdown.
{
  const refusal = { status: 429, code: "over_email_send_rate_limit", message: "For security purposes, you can only request this after 23 seconds." };
  const { elements, reports, advance } = run([refusal]);
  await elements.send.listeners.click();
  assert.equal(elements.send.textContent, "Send again in 23s");
  assert.match(elements.message.textContent, /newest one from your email/);
  assert.deepEqual(reports, [{ stage: "email_code_send", code: "over_email_send_rate_limit" }], "the refusal is still recorded");
  advance(23);
  assert.equal(elements.send.disabled, false);
}

// A dropped connection may still have sent the code: show the code box and a short wait.
{
  const dropped = { name: "AuthRetryableFetchError", status: 0, message: "Failed to fetch" };
  const { elements, advance } = run([dropped]);
  await elements.send.listeners.click();
  assert.match(elements.message.textContent, /connection dropped/);
  assert.equal(elements.send.textContent, "Send again in 20s");
  advance(20);
  assert.equal(elements.send.disabled, false);
}

// Any other error keeps the plain retry message and no wait.
{
  const { elements } = run([{ status: 500, message: "Error sending magic link email" }]);
  await elements.send.listeners.click();
  assert.equal(elements.message.textContent, "We couldn't send the code. Please try again.");
  assert.equal(elements.send.disabled, false);
}

// The app's own email-code path waits the full minute too.
const app = fs.readFileSync(new URL("../src/app-source.jsx", import.meta.url), "utf8");
assert.ok(app.includes("setCodeCooldown(60);"), "the in-app code button waits a minute after a send");
assert.ok(!app.includes("setCodeCooldown(30);"));

console.log("email code send: all checks passed");
