#!/usr/bin/env node
// Signed-in screen tour for pull requests.
//
// Opens the built web app (www/) in a phone-sized Chromium, signed in as a
// fake account whose data never leaves this machine: every request to the
// PlushLife Supabase project is answered locally from the fixtures below.
// It visits Today, Plan, Care, Progress and Settings in a handful of worlds,
// light and dark, saves a screenshot of each, and fails when a page crashes,
// throws, or scrolls sideways on a phone.
//
// Usage (CI installs Playwright without saving it to package.json):
//   node scripts/screen-tour.mjs www screen-tour

import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const WWW = path.resolve(process.argv[2] || "www");
const OUT = path.resolve(process.argv[3] || "screen-tour");
export const SUPABASE_HOST = "pvitdhixycegmcovapyh.supabase.co";
export const STORAGE_KEY = "sb-pvitdhixycegmcovapyh-auth-token";
export const USER_ID = "00000000-0000-4000-8000-000000000001";
const VIEWPORT = { width: 390, height: 844 };

const TOURS = [
  { name: "default-light", prefs: { appearance_theme: null, dark_mode: false } },
  { name: "default-dark", prefs: { appearance_theme: null, dark_mode: true } },
  { name: "ocean-light", prefs: { appearance_theme: "ocean", dark_mode: false } },
  { name: "autumn-dark", prefs: { appearance_theme: "autumn", dark_mode: true } },
  { name: "galaxy", prefs: { appearance_theme: "galaxy", dark_mode: true } },
  { name: "dino-light", prefs: { appearance_theme: null, dino_theme: true, dark_mode: false } },
];

const PAGES = [
  { name: "today", url: "?view=today" },
  { name: "room", url: "?view=today", click: ["Open My Plush"] },
  { name: "plan", url: "?view=week" },
  { name: "care", url: "?view=care" },
  { name: "progress", url: "?view=progress" },
  { name: "settings", url: "?view=today", click: ["Open settings", "Settings"] },
];

function localDate(offset = 0) {
  const now = new Date();
  const d = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() + offset, 12));
  return d.toISOString().slice(0, 10);
}

export function fixtures(prefs) {
  const changelog = fs.readFileSync(path.join(WWW, "..", "src", "release-notes.mjs"), "utf8").match(/CURRENT_CHANGELOG_VERSION = "([^"]+)"/)?.[1] || "";
  const tasks = [
    ["water", "Morning", "Drink a glass of water"],
    ["teeth", "Morning", "Brush my teeth"],
    ["walk", "Afternoon", "Short walk outside"],
    ["stretch", "Evening", "Five minutes of stretching"],
    ["read", "Evening", "Read a few pages"],
  ].map(([key, section, task], index) => ({
    user_id: USER_ID, task_key: `tour-${key}`, day_id: "daily", section, task, detail: "", sort_order: index,
    is_bonus: false, schedule_type: "weekly", start_date: null, end_date: null, one_time_date: null, why_note: null,
    soft_label: null, tiny_label: null, estimated_minutes: 5, essential_on_low_capacity: index < 2, archived_at: null,
    archive_reason: null, schedule_days: null, reminder_time: null, paused_since: null, paused_until: null, pause_reason: null,
    created_at: `${localDate(-40)}T12:00:00Z`,
  }));
  const progress = Array.from({ length: 21 }, (_, i) => i + 1)
    .filter((i) => i % 4 !== 0)
    .map((i) => ({ user_id: USER_ID, progress_date: localDate(-i), completed_keys: tasks.slice(0, 1 + (i % tasks.length)).map((t) => t.task_key), updated_at: `${localDate(-i)}T20:00:00Z` }));
  progress.push({ user_id: USER_ID, progress_date: localDate(0), completed_keys: [tasks[0].task_key], updated_at: new Date().toISOString() });
  const moods = ["happy", "calm", "okay", "tired", "calm"];
  const checkIns = Array.from({ length: 10 }, (_, i) => ({ user_id: USER_ID, check_date: localDate(-i - 1), mood: moods[i % moods.length], energy: "medium", capacity: "medium", day_type: "soft", support_preference: null, soft_day: false, created_at: `${localDate(-i - 1)}T09:00:00Z` }));
  return {
    app_preferences: [{ user_id: USER_ID, onboarding_complete: true, weekly_intention_intro_seen: true, last_seen_changelog: changelog, notifications_enabled: false, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, ...prefs }],
    tracker_profiles: [{ user_id: USER_ID, display_name: "Robin", show_personal_schedule: false, account_type: "little", comfort_item_name: "", guardian_read_only: true }],
    tracker_tasks: tasks,
    daily_progress: progress,
    daily_check_ins: checkIns,
  };
}

// These walks exercise the pages after the weekly greeting. The fixed-clock
// popup and PlushWorld tours exercise the actual first open and dismissal.
export async function returningSession(context, fixtureDate = null) {
  await context.addInitScript(([key,value,fixtureDate])=>{
    localStorage.setItem(key,value);
    const now=fixtureDate ? new Date(fixtureDate+"T12:00:00") : new Date();
    const monday=new Date(Date.UTC(now.getFullYear(),now.getMonth(),now.getDate()-((now.getDay()+6)%7),12));
    localStorage.setItem("plushlife:daily-reflection-journal-saved:00000000-0000-4000-8000-000000000001:"+new Date(Date.UTC(now.getFullYear(),now.getMonth(),now.getDate(),12)).toISOString().slice(0,10),"saved");
    localStorage.setItem("plushlife:weekly-kickoff-done:"+monday.toISOString().slice(0,10),"1");
  },[STORAGE_KEY,JSON.stringify(session()),fixtureDate]);
}

export async function verifyTabBar(tab, count) {
  const bar=tab.locator(".pl-app-bottom-nav");
  const layout=await bar.evaluate(nav=>{
    const bounds=nav.getBoundingClientRect();
    const boxes=Array.from(nav.querySelectorAll("button"),el=>el.getBoundingClientRect());
    const widths=boxes.map(box=>box.width);
    return {count:boxes.length, left:boxes[0].left-bounds.left, right:bounds.right-boxes.at(-1).right,
      narrowest:Math.min(...widths), spread:Math.max(...widths)-Math.min(...widths)};
  });
  if(layout.count!==count || Math.abs(layout.left-layout.right)>1 || layout.right>14 || layout.narrowest<44 || layout.spread>1)
    throw Error("Uneven or missing bottom tabs "+JSON.stringify(layout));
}

export function session() {
  const expires = Math.floor(Date.now() / 1000) + 60 * 60 * 24;
  const user = { id: USER_ID, aud: "authenticated", role: "authenticated", email: "tour@example.invalid", app_metadata: { provider: "email" }, user_metadata: {}, created_at: `${localDate(-40)}T12:00:00Z` };
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(JSON.stringify({ sub: USER_ID, role: "authenticated", aud: "authenticated", email: user.email, exp: expires })).toString("base64url");
  return { access_token: `${header}.${payload}.tour`, refresh_token: "tour-refresh", token_type: "bearer", expires_in: 86400, expires_at: expires, user };
}

export function serveWww() {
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

export async function answerSupabase(route, data) {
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
      // Supabase maybeSingle now requests JSON arrays. Apply exact filters
      // before returning rows so an empty day loads, rather than failing
      // cardinality when a fake account has several historical check-ins.
      const dateField = {daily_progress:"progress_date",daily_check_ins:"check_date",private_notes:"note_date"}[table];
      const day = dateField && url.searchParams.get(dateField);
      const owner = url.searchParams.get("user_id");
      const rows = (data[table] || []).filter(row =>
        (!day?.startsWith("eq.") || row[dateField] === day.slice(3)) &&
        (!owner?.startsWith("eq.") || !row.user_id || row.user_id === owner.slice(3)));
      return single ? (rows[0] ? json(rows[0]) : json({ message: "no rows" }, 406)) : json(rows);
    }
    let body = [];
    try { body = JSON.parse(request.postData() || "[]"); } catch (_error) {}
    const rows = Array.isArray(body) ? body : [body];
    return single ? json(rows[0] || {}, 201) : json(rows, 201);
  }
  return json({}, 404);
}

// The pretend sign-in must never reach the real database. Plain requests are
// answered above; the live-update socket is answered here, without a server,
// so the real project never sees the pretend account.
export async function keepRealtimeLocal(context) {
  await context.routeWebSocket((url) => url.hostname === SUPABASE_HOST, () => {});
}

// Exercise the actual first-run form and the built Today screen, not just
// the JSX in isolation. All writes, including invitations, stay in this fixture.
async function firstDay(browser, base) {
  const context = await browser.newContext({
    viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, serviceWorkers: "block",
  });
  try {
    const data = { ...fixtures({ onboarding_complete: false }),
      tracker_tasks: [], tracker_profiles: [], daily_progress: [], daily_check_ins: [] };
    const invitations = [];
    await returningSession(context);
    await context.route("**/*", route => {
      const req = route.request();
      const url = new URL(req.url());
      if (req.url().startsWith(base)) return route.continue();
      if (url.hostname !== SUPABASE_HOST) return route.abort();
      if (req.method() === "POST") {
        if (url.pathname === "/rest/v1/tracker_tasks") data.tracker_tasks.push(...[req.postDataJSON()].flat());
        if (url.pathname === "/rest/v1/caregiver_links") invitations.push(req.postDataJSON());
        if (url.pathname === "/rest/v1/app_preferences") data.app_preferences = [req.postDataJSON()];
        if (url.pathname === "/rest/v1/tracker_profiles") data.tracker_profiles = [req.postDataJSON()];
      }
      return answerSupabase(route, data);
    });
    await keepRealtimeLocal(context);
    const tab = await context.newPage();
    tab.setDefaultTimeout(12000);
    const errors = [];
    tab.on("pageerror", error => errors.push(error.message));
    await tab.goto(base + "?view=today");
    const welcome = tab.getByRole("dialog", {name: "Let’s start small."});
    await welcome.waitFor();
    await tab.keyboard.press("Shift+Tab");
    assert.ok(await welcome.evaluate(el => el.contains(document.activeElement)), "Welcome keeps keyboard focus inside");
    await welcome.getByPlaceholder("Your name or nickname").fill("Robin");
    await welcome.getByLabel("Write your own first task").fill("Walk the dog");
    assert.equal(await welcome.getByRole("combobox").inputValue(), "once");
    assert.equal(await welcome.evaluate(el => getComputedStyle(el).position), "fixed");
    await tab.screenshot({path: path.join(OUT, "first-task.png")});
    await welcome.getByRole("button", {name: "Let’s begin"}).click();
    await welcome.waitFor({state: "hidden"});
    const done = tab.getByRole("button", {name: "Done: Walk the dog"});
    await done.waitFor();
    const today = await tab.evaluate(() => window.PlushLifeSchedule.trackerPeriod().date);
    assert.deepEqual(data.tracker_tasks.map(t => [t.task, t.schedule_type, t.one_time_date]), [["Walk the dog", "once", today]]);
    await tab.reload();
    await done.waitFor();
    assert.equal(await welcome.count(), 0);
    await done.click();
    await tab.getByRole("button", {name:"Undo completion: Walk the dog", exact:true}).waitFor();
    await tab.screenshot({path: path.join(OUT, "first-win.png")});

    // Planning tomorrow must open the right day. Adding a one-off on a
    // subsequent week must not collide with an earlier one on that weekday.
    await tab.getByRole("button", {name: /Plan for tomorrow/}).click();
    const tomorrow = await tab.evaluate(date => window.PlushLifeSchedule.offsetDate(date, 1), today);
    const nextWeek = await tab.evaluate(date => window.PlushLifeSchedule.offsetDate(date, 7), today);
    await tab.getByRole("button", {name:"Back to today"}).waitFor();
    await tab.locator(".pl-plan-add-round").click();
    const composer = tab.locator(".pl-task-composer");
    await composer.getByText(/Tomorrow · Just once · No reminder/).waitFor();
    await tab.getByRole("button", {name:"Back to today"}).click();
    await tab.getByRole("button", {name:"Next week"}).click();
    await tab.getByRole("button", {name:"Back to today"}).waitFor();
    if (!await composer.count()) await tab.locator(".pl-plan-add-round").click();
    const add = async name => {
      await composer.getByLabel("Quickly add a task").fill(name);
      await composer.getByRole("button", {name:"Add task",exact:true}).click();
    };
    await add("Walk the dog");
    await composer.getByText(/Added .*Walk the dog/).waitFor();
    assert.equal(data.tracker_tasks.at(-1).one_time_date, nextWeek);
    await add("Walk the dog");
    await composer.getByRole("alert").filter({hasText:/already have/}).waitFor();
    assert.equal(data.tracker_tasks.length, 2);
    await tab.getByRole("navigation",{name:"Plan views"}).getByRole("button",{name:"Later"}).click();
    const addLater=tab.getByRole("button",{name:"Quick add a task",exact:true});
    await addLater.waitFor();
    assert.equal(await composer.count(),0,"Later keeps its sole Quick Add closed until requested");
    assert.equal(await addLater.count(),1);
    await addLater.click();
    await composer.getByText(/Tomorrow · Just once · No reminder/).waitFor();
    assert.equal(await composer.getByRole("alert").count(), 0);
    await add("Pick up a book");
    await composer.getByText(/Added .*Pick up a book.*Tomorrow/).waitFor();
    assert.equal(data.tracker_tasks.at(-1).one_time_date, tomorrow);
    await tab.getByText("Pick up a book", {exact:true}).waitFor();

    await tab.emulateMedia({reducedMotion:"reduce"});
    await tab.goto(base + "?view=care");
    await tab.getByRole("button", {name:"Start breathing"}).click();
    const breathing = tab.getByRole("dialog", {name:/One-Minute Breath/});
    await breathing.getByRole("list").waitFor();
    assert.equal(await breathing.locator(".pl-breath-guide").count(), 0);
    assert.equal(await breathing.evaluate(el => getComputedStyle(el).position), "fixed");
    await breathing.getByRole("button", {name:"Done"}).focus();
    await tab.keyboard.press("Tab");
    assert.ok(await breathing.getByRole("button", {name:"Close care tool"}).evaluate(el => document.activeElement === el));
    await breathing.getByRole("button", {name:"Done"}).click();
    await tab.getByRole("button", {name:"Close care feedback"}).click();
    await tab.getByRole("dialog", {name:"Did that help?"}).waitFor({state:"hidden"});

    await tab.goto(base + "?view=guardian");
    await tab.getByRole("button", {name: "Invite someone"}).click();
    const sharing = tab.getByRole("region", {name: "Guardian sharing"});
    await sharing.getByLabel("Guardian email address").fill("friend@example.invalid");
    await sharing.getByRole("button", {name: "Review invitation"}).click();
    await sharing.getByText("friend@example.invalid", {exact:true}).waitFor();
    assert.equal(invitations.length, 0, "Review must not create an invitation");
    await sharing.getByRole("button", {name: "Send invitation"}).click();
    await tab.getByText(/Invitation sent\./).waitFor();
    assert.equal(invitations.length, 1);
    assert.equal(invitations[0].caregiver_email,"friend@example.invalid");
    for (const field of ["can_view_progress","can_view_tasks","can_view_schedule","can_view_mood","can_send_notes","can_add_rewards","can_suggest_tasks","can_use_together"]) {
      assert.equal(invitations[0][field], false, "An invitation grants no extra visibility or actions");
    }
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

// The app scrolls inside #main-content on phones. Checking only document
// width misses a wide grid whose controls are silently clipped by that pane.
export async function narrowTodayFit(browser, base) {
  for (const [width, height, dark] of [[320, 490, false], [360, 600, true]]) {
    const context = await browser.newContext({ viewport: { width, height },
      isMobile: true, hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block" });
    try {
      const data = fixtures({ dark_mode: dark });
      data.tracker_tasks[1].task = "Pack Supercalifragilisticexpialidocious materials for tomorrow";
      // Give Today an actual evening item. Empty timed sections stay off the screen.
      data.tracker_tasks[4].reminder_time = "20:00";
      await returningSession(context);
      await keepRealtimeLocal(context);
      await context.route("**/*", (route) => {
        const url = route.request().url();
        if (url.startsWith(base)) return route.continue();
        return new URL(url).hostname === SUPABASE_HOST ? answerSupabase(route, data) : route.abort();
      });
      const page = await context.newPage();
      const evening = new Date();
      evening.setHours(20, 0, 0, 0);
      await page.clock.setFixedTime(evening);
      await page.goto(base + "?view=today");
      await page.addStyleTag({ content: `
        html {font-size:140%;--safe-area-inset-top:24px;--safe-area-inset-bottom:30px;
          --safe-area-inset-left:12px;--safe-area-inset-right:12px}
        body {-webkit-text-size-adjust:140%}
      ` });
      const main = page.locator("#main-content");
      const banner = main.locator(".pl-storybook-banner");
      const checkIn = main.getByRole("button", {name: "Daily check-in", exact: true});
      const capture = page.locator(".pl-storybook-capture > summary");
      const inside = async (control) => {
        await control.waitFor({state:"visible"});
        const fit = await control.evaluate(el => {
          const { left, right } = el.getBoundingClientRect();
          const pane = document.querySelector("#main-content");
          return { left, right, viewport: document.documentElement.clientWidth,
            pane: pane.clientWidth, content: pane.scrollWidth };
        });
        assert.ok(fit.left >= 0 && fit.right <= fit.viewport + 1 &&
          fit.content <= fit.pane + 1, `${width}px clipped: ${JSON.stringify(fit)}`);
      };
      await inside(banner);
      await inside(checkIn);
      assert.equal(await main.getByRole("button", {name:"Evening closeout", exact:true}).count(), 0,
        "The legacy Day tools must not return on Today");
      assert.equal(await main.locator(".pl-today-block").first().getAttribute("data-today-block"), "evening");
      assert.deepEqual(await main.locator(".pl-today-block").evaluateAll(blocks=>blocks.map(block=>block.dataset.todayBlock)), ["evening","anytime"]);
      const longTask = data.tracker_tasks[1].task;
      const checklist = main.getByRole("region", {name:"Today's checklist", exact:true});
      await inside(checklist.locator(".pl-today-block").getByText(longTask, {exact:true}));
      const suggested = main.getByLabel("Suggested next step", {exact:true}).getByText(longTask, {exact:true});
      if (await suggested.count()) await inside(suggested);
      await checkIn.click();
      const dialog = page.getByRole("dialog", {name:"How are you feeling today?"});
      const daySize = dialog.getByRole("group", {name:"Day size",exact:true});
      await inside(daySize);
      for (const size of ["Tiny","Soft","Full","Rest","Recovery"])
        await inside(daySize.getByRole("button",{name:size,exact:true}));
      await dialog.getByRole("button", {name:"Not now", exact:true}).click();
      await capture.click();
      const input = page.getByRole("textbox", { name: "Quickly add a task" });
      await input.fill("A task on a narrow phone");
      // Simulate the height left by the soft keyboard and ensure Add is
      // still reachable without the pane shifting horizontally.
      await page.setViewportSize({ width, height: 300 });
      const add = page.locator(".pl-storybook-capture").getByRole("button", {name:"Add task", exact:true});
      await inside(add);
      await add.click({trial:true});
    } finally {
      await context.close();
    }
  }
}

// A failed tracker read must not be reported as a successful account sync.
async function trackerRetryAndTabletFit(browser,base) {
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
  try {
    const data=fixtures({dark_mode:false});
    let failTracker=true, taskReads=0, scheduleReads=0;
    await returningSession(context);
    await keepRealtimeLocal(context);
    await context.route("**/*",route=>{
      const request=route.request(),url=new URL(request.url());
      if(request.url().startsWith(base))return route.continue();
      if(url.hostname!==SUPABASE_HOST)return route.abort();
      if(request.method()==="GET" && url.pathname==="/rest/v1/tracker_tasks" && url.searchParams.get("select")?.includes("paused_since")){
        taskReads++;
        if(failTracker)return route.fulfill({status:400,contentType:"application/json",headers:{"access-control-allow-origin":"*"},body:JSON.stringify({code:"TEST_READ_FAILED",message:"Fixture temporarily unavailable"})});
      }
      if(request.method()==="GET" && url.pathname==="/rest/v1/tracker_schedules")scheduleReads++;
      return answerSupabase(route,data);
    });
    const page=await context.newPage();
    await page.goto(base+"?view=today");
    const checklist=page.getByRole("region",{name:"Today's checklist",exact:true});
    const retry=page.locator("[data-toybox-home]").getByRole("button",{name:"Retry sync",exact:true});
    await retry.waitFor();
    await checklist.getByText(/steps couldn’t be loaded completely/).waitFor();
    const refresh=async()=>{
      const before=[taskReads,scheduleReads];
      const fullRead=(column,table)=>page.waitForResponse(response=>{
        const url=new URL(response.url());
        return response.ok() && response.request().method()==="GET" &&
          url.hostname===SUPABASE_HOST && url.pathname==="/rest/v1/"+table &&
          url.searchParams.get("select")?.includes(column);
      });
      await Promise.all([fullRead("pause_reason","tracker_tasks"),fullRead("entries","tracker_schedules"),retry.click()]);
      await page.locator("[data-toybox-home] .pl-companion-sync").waitFor({state:"hidden"});
      assert.ok(taskReads>before[0] && scheduleReads>before[1],"Retry refreshes tasks and schedules, not just progress");
    };
    failTracker=false;
    data.tracker_schedules=[{user_id:USER_ID,day_id:"thu",label:"Refreshed day",entries:[]}];
    await refresh();
    await checklist.getByText("Brush my teeth",{exact:true}).first().waitFor();
    const cache=()=>page.evaluate(()=>Object.entries(localStorage).find(([key])=>key.startsWith("plushlife:warm-start:v1:"))?.[1]);
    const saved=await cache();
    assert.ok(saved && JSON.parse(saved).tasks.length>0,"Successful load saves a complete device cache");
    assert.equal(JSON.parse(saved).schedules[0]?.label,"Refreshed day","Retry caches updated schedules, not the startup snapshot");
    failTracker=true;
    await page.reload();
    await retry.waitFor();
    await checklist.getByText("Brush my teeth",{exact:true}).first().waitFor();
    assert.equal(await cache(),saved,"Failed refresh does not overwrite the complete cache");
    failTracker=false;
    await refresh();
    await page.setViewportSize({width:960,height:800});
    const sidebar=page.getByRole("complementary",{name:"Desktop navigation"});
    await sidebar.waitFor();
    assert.equal(await page.locator(".pl-app-bottom-nav").isVisible(),false,"Medium screens use a sidebar instead of duplicate bottom navigation");
    for(const label of ["Plan","Care","Progress","Guardian","Today"]){
      const item=sidebar.getByRole("button",{name:label,exact:true});
      await item.click();
      await sidebar.locator('button[aria-current="page"]').filter({hasText:label}).waitFor();
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),label+" fits at tablet width");
    }
    await page.setViewportSize({width:390,height:844});
    await page.locator(".pl-app-bottom-nav").waitFor();
    assert.equal(await sidebar.isVisible(),false,"Phone width restores bottom navigation");
    await verifyTabBar(page,5);
  } finally {await context.close();}
}

async function main() {
  if (!fs.existsSync(path.join(WWW, "index.html"))) throw new Error(`No built app at ${WWW}; run npm run web:sync first.`);
  fs.mkdirSync(OUT, { recursive: true });
  const server = await serveWww();
  const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch({executablePath:process.env.CHROME_BIN});
  const problems = [];
  const report = [];
  try {
    await narrowTodayFit(browser, base);
    console.log("Narrow Today, larger text, and short keyboard viewport passed.");
  } catch (error) {
    console.error(error);
    problems.push("Narrow phone layout: " + error.message);
  }
  try {
    await trackerRetryAndTabletFit(browser, base);
    console.log("Full tracker retry, intact warm cache and tablet navigation passed.");
  } catch(error) {
    console.error(error);
    problems.push("Tracker retry and tablet layout: "+error.message);
  }
  try {
    await firstDay(browser, base);
    console.log("First-day task, reload, completion and Guardian privacy preview passed.");
  } catch (error) {
    console.error(error);
    problems.push("First day: " + error.message);
  }
  try {
    const {authWelcomeTour}=await import("./auth-welcome-tour.mjs");
    await authWelcomeTour(browser,base,OUT);
    const {firstMinuteTour}=await import("./first-minute-tour.mjs");
    await firstMinuteTour(browser,base,OUT);
  } catch (error) {
    console.error(error);
    problems.push("Account setup and first win: " + error.message);
  }
  try {
    const {rewardTour}=await import("./reward-tour.mjs");
    await rewardTour(browser,base,OUT);
  } catch (error) {
    console.error(error);
    problems.push("Rewards: " + error.message);
  }
  try {
    await import("./progress-two-device-tour.mjs");
  } catch (error) {
    console.error(error);
    problems.push("Two-device progress: " + error.message);
  }
  try {
    const {progressWeekTour}=await import("./progress-week-tour.mjs");
    await progressWeekTour(browser,base,OUT);
  } catch (error) {
    console.error(error);
    problems.push("Weekly Progress: " + error.message);
  }
  try {
    await import("./toybox-core-next-tour.mjs");
  } catch (error) {
    console.error(error);
    problems.push("Toybox routines and private amounts: " + error.message);
  }
  try {
    const {widgetOccurrenceTour}=await import("./widget-occurrence-tour.mjs");
    await widgetOccurrenceTour(browser,base);
  } catch (error) {
    console.error(error);
    problems.push("Native widget handoff: " + error.message);
  }
  try {
    await import("./recurrence-preview-guard-tour.mjs");
  } catch (error) {
    console.error(error);
    problems.push("Schedule preview safety: " + error.message);
  }
  try {
    await import("./task-compose-tour.mjs");
  } catch (error) {
    console.error(error);
    problems.push("Task add, edit and reminder safety: " + error.message);
  }
  try {
    await import("./low-friction-today-tour.mjs");
  } catch (error) {
    console.error(error);
    problems.push("Focused Today and Guardian entry: " + error.message);
  }
  for (const tour of TOURS) {
    const data = fixtures(tour.prefs);
    for (const page of PAGES) {
      const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: "block" });
      await returningSession(context);
      await context.route(`https://${SUPABASE_HOST}/**`, (route) => answerSupabase(route, data));
      await keepRealtimeLocal(context);
      const tab = await context.newPage();
      const errors = [];
      tab.on("pageerror", (error) => errors.push(`page error: ${error.message}`));
      tab.on("console", (message) => {
        if (message.type() !== "error") return;
        const text = message.text();
        // Browser notices that are not app failures: the realtime socket (not answered
        // locally), blocked loads, and a CSP directive browsers ignore in <meta>.
        if (/websocket|realtime|Failed to load resource|net::ERR|ERR_NAME_NOT_RESOLVED|frame-ancestors/i.test(text)) return;
        errors.push(`console: ${text.slice(0, 300)}`);
      });
      const label = `${tour.name}/${page.name}`;
      try {
        await tab.goto(base + page.url, { waitUntil: "load", timeout: 45000 });
        await tab.waitForSelector('nav[aria-label="Main navigation"]', { timeout: 30000 });
        if (page.click) {
          const labels = [].concat(page.click);
          const selector = labels.flatMap((label) => [`button[aria-label="${label}"]:visible`, `button:visible:text-is("${label}")`]).join(", ");
          await tab.locator(selector).first().click({ timeout: 10000 });
        }
        await tab.waitForTimeout(2500);
        await verifyTabBar(tab,5);
        if (page.name === "today" && await tab.getByText("Sync couldn’t finish", {exact:true}).isVisible()) errors.push("daily fixture failed to sync");
        if (page.name === "care") {
          await tab.getByRole("button",{name:"Sleep",exact:true}).click();
          await tab.getByRole("button",{name:/Gentle Rain/}).waitFor({timeout:5000});
          assert.equal(await tab.getByText("Bedtime story",{exact:true}).count(),0);
        }
        if (page.name === "room") {
          const room = tab.getByRole("region", {name:"My Plush and Rewards"});
          const doors = room.getByRole("navigation",{name:"My Plush and Rewards"});
          await room.waitFor({timeout:10000});
          assert.equal(await room.getByText("Bedtime story",{exact:true}).count(),0);
          await doors.getByRole("button",{name:"Rewards",exact:true}).click({timeout:5000});
          await room.getByRole("button",{name:"Stitch Shop",exact:true}).click({timeout:5000});
          await room.getByRole("button",{name:"‹ Rewards",exact:true}).click({timeout:5000});
          await doors.getByRole("button",{name:"My Plush",exact:true}).click({timeout:5000});
          await room.getByRole("button", {name:"Stitch Shop", exact:true}).click({timeout:5000});
          await room.getByRole("button", {name:"For the room", exact:true}).click({timeout:5000});
          await room.getByRole("button", {name:"Browse all", exact:true}).click({timeout:5000});
          await room.getByRole("button", {name:"Preview Fern", exact:true}).click({timeout:5000});
          await room.getByRole("button", {name:"Buy for 25 Stitches", exact:true}).click({timeout:5000});
          await room.getByRole("button", {name:"Spend 25 stitches", exact:true}).click({timeout:5000});
          await room.getByRole("button",{name:"Preview placement in My Plush",exact:true}).click({timeout:5000});
          await room.getByRole("combobox",{name:"Preview placement"}).selectOption("Left shelf", {timeout:5000});
          await room.getByRole("button",{name:"Save layout",exact:true}).click();
          await doors.getByRole("button",{name:"My Plush",exact:true}).click({timeout:5000});
          await room.getByRole("button",{name:"Spend time together",exact:true}).click();
          await room.getByText("Personalize my plush",{exact:true}).click({timeout:5000});
          await room.getByRole("combobox",{name:"Personality"}).selectOption("Playful",{timeout:5000});
          await room.getByRole("button", {name:"Comfort me",exact:true}).click({timeout:5000});
          await room.getByRole("button", {name:"I’m overwhelmed"}).click({timeout:5000});
          await room.getByRole("button", {name:"Start six breaths"}).click({timeout:5000});
          await room.getByRole("button", {name:"I took a moment"}).click({timeout:5000});
          await doors.getByRole("button", {name:"My Plush",exact:true}).click({timeout:5000});
          if (!await room.getByTitle("Fern").isVisible()) errors.push("decoration not placed");
          const playroom=room.getByRole("region",{name:"Playroom",exact:true});
          const greeting=playroom.getByRole("status");
          await greeting.filter({hasText:/^Tap Plush to say hi$/}).waitFor({timeout:5000});
          await playroom.getByRole("button",{name:"Say hi to Plush",exact:true}).click({timeout:5000});
          await greeting.filter({hasText:/^Plush says hi!$/}).waitFor({timeout:5000});
        }
        const crashed = await tab.getByText("Something went a little sideways").count();
        if (crashed) errors.push("crash screen shown");
        const overflow = await tab.evaluate(() => {
          const width = document.documentElement.clientWidth;
          const scroll = document.scrollingElement?.scrollWidth || 0;
          return scroll > width + 1 ? scroll - width : 0;
        });
        if (overflow) errors.push(`page scrolls sideways by ${overflow}px`);
      } catch (error) {
        errors.push(`could not open: ${error.message.split("\n")[0]}`);
      }
      const file = `${tour.name}-${page.name}.png`;
      await tab.screenshot({ path: path.join(OUT, file), fullPage: false }).catch(() => {});
      report.push({ screen: label, screenshot: file, problems: errors });
      for (const error of errors) problems.push(`${label}: ${error}`);
      await context.close();
    }
  }
  await browser.close();
  server.close();
  fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify(report, null, 2));
  const summary = [`# Screen tour`, "", `${report.length} screens, ${problems.length} problem(s).`, "", ...report.map((r) => `- ${r.problems.length ? "❌" : "✅"} ${r.screen}${r.problems.length ? `: ${r.problems.join("; ")}` : ""}`)].join("\n");
  fs.writeFileSync(path.join(OUT, "summary.md"), summary + "\n");
  console.log(summary);
  if (problems.length) process.exitCode = 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => { console.error(error); process.exitCode = 1; });
}
