#!/usr/bin/env node
import {expandToday} from "./today-options-fixture.mjs";
// Pop-up tour: checks that PlushLife shows at most one pop-up at a time.
//
// Opens the built web app (www/) in a phone-sized Chromium, signed in as a
// fake account whose data never leaves this machine (every request to the
// PlushLife Supabase project is answered locally). It plays a few everyday
// moments with a fixed clock: an ordinary morning, finishing the last task of
// the day, unticking and re-ticking it, a Monday morning, a first-ever visit,
// the first tick of a day and an evening visit. While it plays, it looks at
// the screen every few hundred milliseconds, notes every pop-up, card, toast
// and sheet that is showing, saves a screenshot each time that set changes,
// and fails when two pop-ups show at once or the app crashes.
//
// Usage: node scripts/popup-tour.mjs www popup-tour

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const WWW = path.resolve(process.argv[2] || "www");
const OUT = path.resolve(process.argv[3] || "popup-tour");
const SUPABASE_HOST = "pvitdhixycegmcovapyh.supabase.co";
const STORAGE_KEY = "sb-pvitdhixycegmcovapyh-auth-token";
const USER_ID = "00000000-0000-4000-8000-000000000001";
const VIEWPORT = { width: 390, height: 844 };
const TIME_ZONE = "America/Chicago";

// Things that are always on screen and are not pop-ups.
const CHROME = 'nav[aria-label="Main navigation"], .pl-calm-mobile-top, .celebration-confetti, [data-popup-tour-ignore]';
// Page frames that are fixed in place but hold the whole app, not pop-ups.
const FRAMES = "#main-content, #root, #app, body > div:only-child";
// Things that count as a pop-up when they show. Fixed-position elements are
// also collected, so a pop-up missing from this list still shows in the report.
const POPUPS = [
  ".pl-calm-inline-page", '[role="dialog"]', '[role="alertdialog"]', ".pl-badge-toast", ".pl-reward-moment",
  "#plushlife-weekly-reflection-ready", "#plushlife-growth-toast", "#plushlife-mascot-reaction", "#plushlife-share-win",
  "#plushlife-adaptive-toast", "#plushlife-context-feedback",
];

function dateKey(base, offset = 0) {
  const [y, m, d] = base.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + offset, 12)).toISOString().slice(0, 10);
}

function fixtures(day, { prefs = {}, doneToday = 1, onboarded = true, checkInToday = true, tasks: taskCount = 5 } = {}) {
  const changelog = fs.readFileSync(path.join(WWW, "..", "src", "release-notes.mjs"), "utf8").match(/CURRENT_CHANGELOG_VERSION = "([^"]+)"/)?.[1] || "";
  const tasks = [
    ["water", "Morning", "Drink a glass of water"],
    ["teeth", "Morning", "Brush my teeth"],
    ["walk", "Afternoon", "Short walk outside"],
    ["stretch", "Evening", "Five minutes of stretching"],
    ["read", "Evening", "Read a few pages"],
  ].slice(0, taskCount).map(([key, section, task], index) => ({
    user_id: USER_ID, task_key: `tour-${key}`, day_id: "daily", section, task, detail: "", sort_order: index,
    is_bonus: false, schedule_type: "weekly", start_date: null, end_date: null, one_time_date: null, why_note: null,
    soft_label: null, tiny_label: null, estimated_minutes: 5, essential_on_low_capacity: index < 2, archived_at: null,
    archive_reason: null, schedule_days: null, reminder_time: null, paused_since: null, paused_until: null, pause_reason: null,
    created_at: `${dateKey(day, -40)}T12:00:00Z`,
  }));
  const progress = onboarded ? Array.from({ length: 21 }, (_, i) => i + 1)
    .filter((i) => i % 4 !== 0)
    .map((i) => ({ user_id: USER_ID, progress_date: dateKey(day, -i), completed_keys: tasks.slice(0, 1 + (i % tasks.length)).map((t) => t.task_key), updated_at: `${dateKey(day, -i)}T20:00:00Z` })) : [];
  if (doneToday) progress.push({ user_id: USER_ID, progress_date: day, completed_keys: tasks.slice(0, doneToday).map((t) => t.task_key), updated_at: `${day}T14:00:00Z` });
  const moods = ["happy", "calm", "okay", "tired", "calm"];
  const checkIns = onboarded ? Array.from({ length: 10 }, (_, i) => ({ user_id: USER_ID, check_date: dateKey(day, -i - 1), mood: moods[i % moods.length], energy: "medium", capacity: "medium", day_type: "soft", support_preference: null, soft_day: false, created_at: `${dateKey(day, -i - 1)}T15:00:00Z` })) : [];
  if (onboarded && checkInToday) checkIns.unshift({ user_id: USER_ID, check_date: day, mood: "calm", energy: "medium", capacity: "medium", day_type: "full", support_preference: null, soft_day: false, created_at: `${day}T14:00:00Z` });
  return {
    app_preferences: [{ user_id: USER_ID, onboarding_complete: onboarded, weekly_intention_intro_seen: onboarded, last_seen_changelog: changelog, notifications_enabled: false, timezone: TIME_ZONE, ...prefs }],
    tracker_profiles: [{ user_id: USER_ID, display_name: "Robin", show_personal_schedule: false, account_type: "little", comfort_item_name: "", guardian_read_only: true }],
    tracker_tasks: onboarded ? tasks : [],
    daily_progress: progress,
    daily_check_ins: checkIns,
  };
}

function session() {
  const expires = Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 400;
  const user = { id: USER_ID, aud: "authenticated", role: "authenticated", email: "tour@example.invalid", app_metadata: { provider: "email" }, user_metadata: {}, created_at: "2026-01-01T12:00:00Z" };
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(JSON.stringify({ sub: USER_ID, role: "authenticated", aud: "authenticated", email: user.email, exp: expires })).toString("base64url");
  return { access_token: `${header}.${payload}.tour`, refresh_token: "tour-refresh", token_type: "bearer", expires_in: 86400, expires_at: expires, user };
}

function serveWww() {
  const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg", ".woff2": "font/woff2" };
  const server = http.createServer((req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    let file = path.join(WWW, pathname === "/" ? "index.html" : pathname);
    if (!file.startsWith(WWW) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(WWW, "index.html");
    res.writeHead(200, { "content-type": types[path.extname(file)] || "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server)));
}

function answerSupabase(route, data) {
  const request = route.request();
  const url = new URL(request.url());
  const method = request.method();
  const json = (body, status = 200) => route.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(body) });
  if (method === "OPTIONS") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" } });
  if (url.pathname.startsWith("/auth/v1/user")) return json(session().user);
  if (url.pathname.startsWith("/auth/v1/token")) return json(session());
  if (url.pathname.startsWith("/auth/v1/")) return json({});
  if (url.pathname.startsWith("/functions/v1/")) return json({});
  if (url.pathname.startsWith("/rest/v1/rpc/")) return json([]);
  if (url.pathname.startsWith("/rest/v1/")) {
    const table = url.pathname.split("/")[3];
    const single = (request.headers().accept || "").includes("vnd.pgrst.object");
    if (method === "GET" || method === "HEAD") {
      // Apply the simple filters the app uses (eq, neq, gte, lte, gt, lt, in), so a
      // request for today's row gets today's row.
      const rows = (data[table] || []).filter((row) => {
        for (const [column, rule] of url.searchParams) {
          if (["select", "order", "limit", "offset", "on_conflict", "columns"].includes(column)) continue;
          const match = /^(eq|neq|gte|lte|gt|lt|in|is)\.(.*)$/.exec(rule);
          if (!match || !(column in row)) continue;
          const [, op, raw] = match;
          const value = row[column] == null ? null : String(row[column]);
          if (op === "eq" && value !== raw) return false;
          if (op === "neq" && value === raw) return false;
          if (op === "gte" && !(value >= raw)) return false;
          if (op === "lte" && !(value <= raw)) return false;
          if (op === "gt" && !(value > raw)) return false;
          if (op === "lt" && !(value < raw)) return false;
          if (op === "in" && !raw.replace(/^\(|\)$/g, "").split(",").map((v) => v.replace(/^"|"$/g, "")).includes(value)) return false;
          if (op === "is" && raw === "null" && value !== null) return false;
        }
        return true;
      });
      if (single && !rows[0] && !(request.headers().accept || "").includes("nulls=stripped")) (data.__misses ||= []).push(`${method} ${table}?${url.searchParams}`.slice(0, 160));
      return single ? (rows[0] ? json(rows[0]) : json({ message: "no rows" }, 406)) : json(rows);
    }
    let body = [];
    try { body = JSON.parse(request.postData() || "[]"); } catch (_error) {}
    const rows = Array.isArray(body) ? body : [body];
    // Keep writes so a reload sees them, like the real database would.
    if (method === "POST" || method === "PATCH") {
      const existing = data[table] || (data[table] = []);
      for (const row of rows) {
        if (table === "daily_progress") {
          const index = existing.findIndex((r) => r.progress_date === row.progress_date);
          if (index >= 0) existing[index] = { ...existing[index], ...row }; else existing.push(row);
        } else if (table === "app_preferences" && existing[0]) {
          Object.assign(existing[0], row);
        }
      }
    }
    return single ? json(rows[0] || {}, 201) : json(rows, 201);
  }
  (data.__misses ||= []).push(`${method} ${url.pathname}`);
  return json({}, 404);
}

// Reads what is showing right now. Runs inside the page.
function readScreen([popupSelectors, chromeSelector, frameSelector]) {
  const W = window.innerWidth, H = window.innerHeight;
  const shown = (el) => {
    const s = getComputedStyle(el);
    if (s.display === "none" || s.visibility === "hidden" || parseFloat(s.opacity) < 0.05) return false;
    const r = el.getBoundingClientRect();
    return r.width > 4 && r.height > 4 && r.bottom > 0 && r.right > 0 && r.top < H && r.left < W;
  };
  const candidates = new Set();
  for (const selector of popupSelectors) document.querySelectorAll(selector).forEach((el) => candidates.add(el));
  for (const el of document.body.querySelectorAll("*")) if (getComputedStyle(el).position === "fixed") candidates.add(el);
  let list = [...candidates].filter((el) => shown(el) && !el.closest(chromeSelector) && !el.matches(frameSelector));
  list = list.filter((el) => !list.some((other) => other !== el && other.contains(el)));
  const describe = (el) => {
    const cls = typeof el.className === "string" && el.className.trim() ? "." + el.className.trim().split(/\s+/)[0] : "";
    const role = el.getAttribute("role") ? `[role=${el.getAttribute("role")}]` : "";
    const label = el.getAttribute("aria-label") || el.getAttribute("aria-labelledby") || "";
    return (el.id ? "#" + el.id : el.tagName.toLowerCase() + cls) + role + (label ? ` "${label}"` : "");
  };
  return list.map((el) => {
    const r = el.getBoundingClientRect();
    return {
      what: describe(el),
      popup: popupSelectors.some((selector) => el.matches(selector)),
      fixed: getComputedStyle(el).position === "fixed",
      box: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)],
      text: (el.innerText || "").replace(/\s+/g, " ").trim().slice(0, 600),
    };
  });
}

async function main() {
  if (!fs.existsSync(path.join(WWW, "index.html"))) throw new Error(`No built app at ${WWW}; run npm run web:sync first.`);
  fs.mkdirSync(OUT, { recursive: true });
  const server = await serveWww();
  const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch({executablePath:process.env.CHROME_BIN});
  const report = [];
  const problems = [];

  async function scenario(name, { at, data, play, warmUp = true, warmAt = at }) {
    const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: "block", timezoneId: TIME_ZONE, locale: "en-US" });
    await context.clock.install({ time: new Date(warmUp ? warmAt : at) });
    // The Monday scenario intentionally exercises weekly before a genuine
    // unsuppressed daily prompt; other scenarios focus independent moments.
    const quietDates = ["monday-morning","no-check-in-yet"].includes(name)
      ? [warmAt.slice(0,10)].filter(date=>date!==at.slice(0,10)) : [warmAt.slice(0,10),at.slice(0,10)];
    await context.addInitScript(([key, value, dates])=>{
      try {
        localStorage.setItem(key,value);
        for(const date of dates)localStorage.setItem("plushlife:daily-reflection-journal-saved:"+JSON.parse(value).user.id+":"+date,"saved");
      } catch {}
    },[STORAGE_KEY,JSON.stringify(session()),quietDates]);
    await context.route(`https://${SUPABASE_HOST}/**`, (route) => answerSupabase(route, data));
    // Answer the live-update socket locally too, so the pretend account never reaches the real project.
    await context.routeWebSocket((url) => url.hostname === SUPABASE_HOST, () => {});
    if (warmUp) {
      // A first visit on this device earns every badge and outfit the history
      // already deserves. Open the app once and close it, so the moment below
      // plays like a day with the app already in use.
      const warm = await context.newPage();
      await warm.goto(base + "?view=today", { waitUntil: "load", timeout: 45000 }).catch(() => {});
      await warm.waitForTimeout(7000);
      await warm.close();
      if (warmAt !== at) await context.clock.setSystemTime(new Date(at));
    }
    const tab = await context.newPage();
    const errors = [];
    tab.on("pageerror", (error) => errors.push(`page error: ${error.message}`));
    tab.on("console", (message) => {
      if (message.type() !== "error") return;
      const text = message.text();
      if (/websocket|realtime|Failed to load resource|net::ERR|ERR_NAME_NOT_RESOLVED|frame-ancestors/i.test(text)) return;
      errors.push(`console: ${text.slice(0, 300)}`);
    });
    const timeline = [];
    let endText = "";
    const stuck = new Set();
    let unseenRun = 0;
    let shot = 0;
    let last = "";
    let started = Date.now();
    let maxAtOnce = 0;
    const seen = new Map();
    const look = async (step) => {
      const items = await tab.evaluate(readScreen, [POPUPS, CHROME, FRAMES]).catch(() => []);
      const popups = items.filter((item) => item.popup || item.fixed);
      const counted = items.filter((item) => item.popup);
      const queueNow = await tab.evaluate(() => document.documentElement.dataset.plushlifePopup || "").catch(() => "");
      const signature = popups.map((item) => item.what).sort().join(" | ") + " @" + queueNow;
      // Allow a moment for a pop-up to slide in before calling it stuck.
      unseenRun = queueNow && queueNow !== "busy" && !counted.length ? unseenRun + 1 : 0;
      if (unseenRun >= 5) stuck.add(`${queueNow} during "${step}"`);
      maxAtOnce = Math.max(maxAtOnce, counted.length);
      for (const item of popups) if (!seen.has(item.what)) seen.set(item.what, item);
      if (signature !== last) {
        last = signature;
        const file = `${name}-${String(++shot).padStart(2, "0")}.png`;
        await tab.screenshot({ path: path.join(OUT, file) }).catch(() => {});
        const queue = await tab.evaluate(() => document.documentElement.dataset.plushlifePopup || "").catch(() => "");
        timeline.push({ ms: Date.now() - started, step, queue, showing: popups.map((item) => item.what), texts: popups.map((item) => `${item.what}: ${item.text}`), popupCount: counted.length, screenshot: file });
        if (counted.length > 1) problems.push(`${name}: ${counted.length} pop-ups at once during "${step}": ${counted.map((item) => item.what).join(" + ")}`);
      }
    };
    const watch = async (step, ms) => {
      const end = Date.now() + ms;
      while (Date.now() < end) { await look(step); await tab.waitForTimeout(350); }
      await look(step);
    };
    const helpers = {
      tab, watch, look,
      async tick(label, { complete = true } = {}) {
        const action = complete ? "Done" : "Undo";
        const current = tab.getByRole("button",{name:action+": "+label,exact:true});
        if(!await current.first().isVisible())await expandToday(tab);
        await current.first().click({ timeout: 8000 });
        // This may be underneath a completion dialog. Assert the real check
        // state via the inline receipt or the dated row without closing it.
        const next=complete
          ? tab.getByRole("button",{name:"Undo completion: "+label,exact:true})
            .or(tab.getByRole("button",{name:"Undo: "+label,exact:true}))
          : tab.getByRole("button",{name:"Done: "+label,exact:true})
            .or(tab.getByRole("button",{name:"Done in list: "+label,exact:true}));
        await next.first().waitFor({state:"attached",timeout:4500});
      },
      // Closes whatever pop-up is on top, the way a person would.
      async closeTop(step) {
        const items = await tab.evaluate(readScreen, [POPUPS, CHROME, FRAMES]);
        const top = items.filter((item) => item.popup).pop();
        if (!top) return false;
        // Restrict dismissal to the moment itself. A "Not now" inside an
        // unrelated invitation further down Today must never get clicked.
        const moments = tab.locator(POPUPS.map(selector=>selector+":visible").join(", "));
        const closer = moments.locator([
          'button[aria-label^="Close"]:visible', 'button[aria-label^="Dismiss"]:visible',
          'button:visible:text-is("Later")', 'button:visible:text-is("Not now")', 'button:visible:text-is("Maybe later")',
          'button:visible:text-is("Close")', 'button:visible:text-is("Done")', 'button:visible:text-is("Skip")',
        ].join(", "));
        const count = await closer.count();
        if (!count) { timeline.push({ ms: Date.now() - started, step, note: `no close button found for ${top.what}` }); return false; }
        const label = await closer.last().evaluate((el) => el.getAttribute("aria-label") || el.innerText).catch(() => "");
        await closer.last().click({ timeout: 5000 });
        const region=top.what.match(/"(weekly-kickoff-title|day-complete-title)"/)?.[1];
        if(region)await tab.locator('[aria-labelledby="'+region+'"]').waitFor({state:"hidden",timeout:4500});
        timeline.push({ ms: Date.now() - started, step, note: `pressed "${label}"` });
        return true;
      },
    };
    try {
      await tab.goto(base + "?view=today", { waitUntil: "load", timeout: 45000 });
      started = Date.now();
      await tab.waitForSelector('nav[aria-label="Main navigation"], [role="dialog"], .pl-calm-inline-page', { timeout: 30000 });
      await play(helpers);
      if (await tab.getByText("Something went a little sideways").count()) errors.push("crash screen shown");
      endText = await tab.evaluate(() => (document.body.innerText || "").replace(/\s+/g, " ").trim().slice(0, 900)).catch(() => "");
    } catch (error) {
      errors.push(`could not finish: ${error.message.split("\n")[0]}`);
      await tab.screenshot({ path: path.join(OUT, `${name}-failed.png`) }).catch(() => {});
    }
    // A pop-up the app says is showing, but that nobody can see, holds up the rest.
    for (const item of stuck) errors.push(`queue held by a pop-up that is not on screen: ${item}`);
    for (const error of errors) problems.push(`${name}: ${error}`);
    report.push({ scenario: name, at, endText, unanswered: [...new Set(data.__misses || [])].slice(0, 12), maxPopupsAtOnce: maxAtOnce, problems: errors, timeline, everythingSeen: [...seen.values()] });
    await context.close();
  }

  const friday = "2026-12-11";
  const monday = "2026-12-14";

  await scenario("ordinary-morning", {
    at: `${friday}T09:00:00-06:00`, data: fixtures(friday, { doneToday: 1 }),
    play: async ({ watch }) => { await watch("open the app", 9000); },
  });

  await scenario("finish-the-day", {
    at: `${friday}T17:30:00-06:00`, data: fixtures(friday, { doneToday: 3 }),
    play: async ({ watch, tick, closeTop }) => {
      await watch("open the app", 6000);
      await tick("Five minutes of stretching");
      await watch("tick the second-to-last task", 3000);
      await tick("Read a few pages");
      await watch("tick the last task", 14000);
      for (let i = 1; i <= 5; i += 1) {
        if (!(await closeTop(`close pop-up ${i}`))) break;
        await watch(`after closing pop-up ${i}`, 9000);
      }
      await tick("Read a few pages", { complete: false });
      await watch("untick the last task", 3000);
      await tick("Read a few pages");
      await watch("tick it again", 9000);
    },
  });

  await scenario("first-tick-of-the-day", {
    at: `${friday}T08:15:00-06:00`, data: fixtures(friday, { doneToday: 0 }),
    play: async ({ watch, tick }) => {
      await watch("open the app", 6000);
      await tick("Drink a glass of water");
      await watch("tick the first task", 16000);
    },
  });

  await scenario("monday-morning", {
    // The warm visit must not consume the real once-weekly Monday receipt.
    warmAt: `${dateKey(monday,-1)}T08:30:00-06:00`,
    at: `${monday}T08:30:00-06:00`, data: {
      ...fixtures(monday, { doneToday: 0, checkInToday: false }),
      weekly_intentions: [{ user_id: USER_ID, week_start: dateKey(monday,-7), body: "A private Monday note" }],
    },
    play: async ({ tab, watch, closeTop }) => {
      await watch("open the app", 12000);
      const invite = tab.getByRole("dialog",{name:"Your week with Plush"});
      await invite.waitFor({ timeout: 5000 });
      if (await tab.getByText("A private Monday note").first().isVisible()) throw new Error("Private weekly text appeared before a tap");
      if (!(await invite.evaluate(el=>el.matches(":modal")))) throw new Error("Weekly kickoff must be a modal");
      await invite.getByRole("button",{name:"Look back",exact:true}).click();
      await tab.getByText("A private Monday note").first().waitFor({ timeout: 5000 });
      await watch("read the previous intention", 900);
      await tab.getByRole("button",{name:"Back to week",exact:true}).click();
      await invite.getByRole("button",{name:"Set an intention",exact:true}).click();
      const editor = tab.getByRole("textbox",{name:"Weekly intention",exact:true});
      if (!(await editor.evaluate(el=>el===document.activeElement))) throw new Error("Intention editor did not receive focus");
      await editor.fill("Visit the garden");
      await tab.getByRole("button",{name:"Save intention",exact:true}).click();
      await invite.getByRole("status").filter({hasText:"This week’s intention saved."}).waitFor({timeout:5000});
      if (!(await tab.locator('.pl-app-bottom-nav [data-tab="today"][aria-current="page"]').count())) throw new Error("Intention entry left Today");
      const ack = await tab.evaluate(([week,id])=>{
        const key = "plushlife:weekly-kickoff-done:" + week;
        return localStorage.getItem(key+":"+id) === "1" && !localStorage.getItem(key);
      },[monday,USER_ID]);
      if (!ack) throw new Error("A successful save must acknowledge this Monday only for this account before Done");
      await watch("save this week’s intention", 900);
      await invite.getByRole("button",{name:"Look back",exact:true}).click();
      await tab.getByRole("dialog",{name:"Look back on last week",exact:true}).waitFor();
      await tab.getByRole("button",{name:"Back to week",exact:true}).click();
      await invite.getByRole("button",{name:"Not now",exact:true}).click();
      const daily=tab.getByRole("dialog",{name:"How are you feeling today?"});
      await daily.waitFor({timeout:5000});
      if(await invite.count())throw new Error("Daily check-in stacked with the weekly invitation");
      await daily.getByRole("button",{name:"Not now",exact:true}).click();
      for (let i = 1; i <= 3; i += 1) {
        if (!(await closeTop(`close pop-up ${i}`))) break;
        await watch(`after closing pop-up ${i}`, 9000);
      }
    },
  });

  await scenario("no-check-in-yet", {
    at: `${friday}T10:00:00-06:00`, data: fixtures(friday, { doneToday: 1, checkInToday: false }),
    play: async ({ tab, watch }) => {
      await watch("open the app", 10000);
      const checkIn = tab.getByRole("dialog", {name:"How are you feeling today?",exact:true});
      await checkIn.waitFor({timeout:5000});
      await checkIn.getByRole("button",{name:"Not now",exact:true}).click();
      await checkIn.waitFor({state:"hidden"});
    },
  });

  await scenario("evening", {
    at: `${friday}T20:45:00-06:00`, data: fixtures(friday, { doneToday: 4 }),
    play: async ({ watch, closeTop }) => {
      await watch("open the app", 10000);
      for (let i = 1; i <= 3; i += 1) {
        if (!(await closeTop(`close pop-up ${i}`))) break;
        await watch(`after closing pop-up ${i}`, 8000);
      }
    },
  });

  await scenario("first-ever-visit", {
    at: `${friday}T11:00:00-06:00`, data: fixtures(friday, { onboarded: false, doneToday: 0 }),
    play: async ({ watch }) => { await watch("open the app", 9000); },
    warmUp: false,
  });

  await browser.close();
  server.close();
  fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify(report, null, 2));
  const lines = [`# Pop-up tour`, "", `${report.length} moments, ${problems.length} problem(s).`, ""];
  for (const r of report) {
    lines.push(`## ${r.problems.length ? "❌" : "✅"} ${r.scenario} (most pop-ups at once: ${r.maxPopupsAtOnce})`);
    for (const t of r.timeline) {
      lines.push(t.note ? `- ${(t.ms / 1000).toFixed(1)}s ${t.step}: ${t.note}` : `- ${(t.ms / 1000).toFixed(1)}s ${t.step}: ${t.showing.length ? t.showing.join(" + ") : "nothing"}${t.queue ? ` [queue: ${t.queue}]` : ""} (${t.screenshot})`);
      for (const text of t.texts || []) lines.push(`  - ${text}`);
    }
    if (r.endText) lines.push(`- Screen at the end: ${r.endText}`);
    if (r.unanswered?.length) lines.push(`- Requests with no pretend answer: ${r.unanswered.join("; ")}`);
    for (const p of r.problems) lines.push(`- ⚠️ ${p}`);
    lines.push("");
  }
  if (problems.length) lines.push("## Problems", ...problems.map((p) => `- ${p}`));
  fs.writeFileSync(path.join(OUT, "summary.md"), lines.join("\n") + "\n");
  console.log(lines.join("\n"));
  if (problems.length) process.exitCode = 1;
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
