// Built-entry browser test; all backend traffic is answered by local fixtures.
// CHROME_BIN=/path/to/chromium node scripts/toybox-core-tour.mjs www /path/to/output
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";
import { answerSupabase, fixtures, keepRealtimeLocal, returningSession, serveWww, SUPABASE_HOST, USER_ID } from "./screen-tour.mjs";

const out = path.resolve(process.argv[3] || "toybox-tour");
const wait = (fn, message) => {
  const deadline = Date.now() + 7500;
  return new Promise((resolve,reject) => {
    const tryIt = async () => {
      try { if (await fn()) return resolve(); } catch (error) { return reject(error); }
      if (Date.now() > deadline) return reject(new Error(message));
      setTimeout(tryIt, 50);
    };
    tryIt();
  });
};
const server = await serveWww();
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
try {
  await fs.mkdir(out, { recursive: true });
  for (const [name, options] of [
    ["android-width", { viewport: {width:360,height:780}, isMobile:true, hasTouch:true, reducedMotion:"reduce" }],
    ["desktop", { viewport: {width:1280,height:850} }],
  ]) {
    const context = await browser.newContext({...options, serviceWorkers:"block"});
    try {
      const data = fixtures({ dark_mode: false });
      data.tracker_progress = [];
      delete data.tracker_tasks[0].schedule_days; // shape of a previously saved pre-schedule row
      const legacyIdentity = data.tracker_tasks[0].task_key;
      const initialTaskCount = data.tracker_tasks.length;
      const oldRow = structuredClone(data.daily_progress[0]);
      const current = data.daily_progress.at(-1);
      const date = current.progress_date;
      const writes = [];
      let hold = null, retainResponse, offline = false;
      await returningSession(context);
      await keepRealtimeLocal(context);
      await context.route("**/*", async route => {
        const url = new URL(route.request().url());
        if (url.origin === new URL(base).origin) return route.continue();
        if (url.hostname !== SUPABASE_HOST) return route.abort();
        const table = url.pathname.split("/")[3];
        const method = route.request().method();
        if (!["tracker_tasks","daily_progress","tracker_progress"].includes(table) || method !== "POST") return answerSupabase(route, data);
        if (offline) return route.abort("internetdisconnected");
        const raw = JSON.parse(route.request().postData() || "{}");
        for (const row of Array.isArray(raw) ? raw : [raw]) {
          assert.equal(row.user_id, USER_ID);
          const identity = table === "daily_progress" ? "progress_date" : "task_key";
          const slot = data[table].findIndex(r => r[identity] === row[identity] && r.user_id === row.user_id);
          if (slot < 0) data[table].push(row);
          else data[table][slot] = {...data[table][slot],...row};
          writes.push({table,row});
          if (table === "daily_progress" && hold === "next") {
            hold = "waiting";
            await new Promise(resolve => {retainResponse=resolve;});
            hold = null;
          }
        }
        return answerSupabase(route, data);
      });
      const tab = await context.newPage();
      const errors = [];
      tab.on("pageerror", e => errors.push(e.message));
      await tab.goto(base+"?view=today");
      const today = tab.locator("[data-toybox-home]");
      const checklist = today.getByRole("region",{name:"Today's checklist"});
      await checklist.waitFor();
      const next = checklist.locator(".pl3-row-next .pl-storybook-check");
      const doneLabel = await next.getAttribute("aria-label");
      const target = data.tracker_tasks.find(r => "Done: "+r.task === doneLabel);
      assert.ok(target && !current.completed_keys.includes(target.task_key));
      if (name === "android-width") {
        const bounds = await next.boundingBox();
        assert.ok(bounds.width >= 44 && bounds.height >= 44, JSON.stringify(bounds));
        const scene = today.locator(".pl-storybook-sky svg");
        assert(await scene.evaluate(svg => [...svg.children].every(shape => {
          const rect = shape.getBoundingClientRect();
          return rect.left >= -1 && rect.right <= document.documentElement.clientWidth + 1;
        })), "the decorative garden itself stays inside the phone viewport");
      }
      const doneBounds = await next.boundingBox();
      const copyBounds = await checklist.locator(".pl3-row-next .pl-storybook-task-copy").boundingBox();
      const labelGap = copyBounds.x - (doneBounds.x + doneBounds.width);
      assert.ok(labelGap >= 0 && labelGap <= 32, `Done and next step name drifted apart at ${name}: ${labelGap}px`);
      await tab.screenshot({path:path.join(out,name+"-today.png")});
      hold = "next";
      await next.focus();
      await next.press("Enter");
      const undo = checklist.getByRole("button", {name: "Undo: "+target.task});
      await undo.waitFor();
      assert(await undo.evaluate(button => button === document.activeElement), "optimistic rerender retains keyboard focus on Undo");
      await wait(() => hold === "waiting","First write did not reach the fixture");
      await undo.press("Enter"); // Undo happens before the original request succeeds.
      await wait(async () => (await checklist.getByRole("button",{name:doneLabel}).count()) === 1,"Undo must render immediately");
      retainResponse();
      await wait(() => writes.filter(w => w.table === "daily_progress").length === 2, "The late response did not allow the serialized undo");
      assert.deepEqual(data.daily_progress.find(r => r.progress_date === date).completed_keys, current.completed_keys);
      assert.deepEqual(data.daily_progress[0],oldRow);
      assert.equal(data.tracker_tasks[0].task_key,legacyIdentity);

      // The real, built Today capture cannot install an ambiguous recurrence.
      const capture = today.locator(".pl-storybook-capture");
      if (!await capture.evaluate(el => el.open)) await capture.getByText("Quick add",{exact:false}).first().click();
      const field = capture.getByLabel("Quickly add a task");
      await field.fill("Water plants every 5 days");
      await field.press("Enter");
      const preview = capture.getByRole("region",{name:"Quick add schedule preview"});
      await preview.getByText("No schedule was saved").waitFor();
      assert(await preview.evaluate(el => el === document.activeElement), "keyboard focus reaches the clarification");
      assert.equal(await preview.getByRole("button",{name:"Save task"}).count(),0);
      assert.equal(data.tracker_tasks.length,initialTaskCount);
      await preview.getByRole("button",{name:"Keep text and choose schedule"}).click();
      assert.equal(await field.inputValue(),"Water plants every 5 days");
      await capture.getByRole("button",{name:"Back",exact:true}).click();
      // A fresh capture enables natural-language recognition again.
      await tab.reload();
      await today.waitFor();
      if (!await capture.evaluate(el => el.open)) await capture.locator("summary").first().click();
      await field.fill("Take out recycling every Tuesday");
      await field.press("Enter");
      await preview.getByText("Check the schedule").waitFor();
      assert.match(await preview.innerText(),/Repeats on Tuesday/);
      assert.equal(writes.filter(w => w.table==="tracker_tasks").length,0,"No backend insert before confirming a preview");
      await tab.screenshot({path:path.join(out,name+"-schedule.png")});
      await preview.getByRole("button",{name:"Use this schedule",exact:true}).click();
      assert.equal(writes.filter(w => w.table==="tracker_tasks").length,0,"Schedule review only updates the draft");
      await capture.getByRole("button",{name:"Add task",exact:true}).click();
      await capture.getByText(/Added .*recycling/).waitFor();
      const newTask = data.tracker_tasks.find(r => r.task === "Take out recycling");
      assert.deepEqual(newTask.schedule_days,["tue"]);
      assert.equal(newTask.schedule_type,"weekly");
      assert.equal(newTask.one_time_date,null);
      assert.equal(writes.filter(w => w.table==="tracker_tasks").length,1);
      assert.equal(data.tracker_tasks.length,initialTaskCount+1);
      assert.equal(await tab.evaluate(() => document.scrollingElement.scrollWidth - document.documentElement.clientWidth),0);

      if (name==="android-width") {
        offline=true;
        await context.setOffline(true);
        const manualNext=checklist.locator(".pl3-row-next .pl-storybook-check");
        const label=await manualNext.getAttribute("aria-label");
        const row=data.tracker_tasks.find(t=>"Done: "+t.task===label);
        await manualNext.click();
        await checklist.getByRole("button",{name:"Undo: "+row.task}).waitFor();
        const progressQueue="plushlist-pending-"+USER_ID;
        await wait(() => tab.evaluate(k => JSON.parse(localStorage.getItem(k)||"[]").length > 0, progressQueue), "Offline tick not queued");
        await checklist.getByRole("button",{name:"Undo: "+row.task}).press("Enter");
        await wait(() => tab.evaluate(k => JSON.parse(localStorage.getItem(k)||"[]").length > 1, progressQueue),"Offline Undo not queued");
        offline=false;
        await context.setOffline(false);
        await wait(() => tab.evaluate(k => JSON.parse(localStorage.getItem(k)||"[]").length === 0, progressQueue),"Offline queue did not replay");
        assert.deepEqual(data.daily_progress.find(r=>r.progress_date===date).completed_keys,current.completed_keys);
      }
      await tab.locator(name==="desktop" ? ".pl-desktop-navigation" : ".pl-app-bottom-nav").getByRole("button",{name:"Plan",exact:true}).click();
      const plan=tab.getByRole("region",{name:"Plan",exact:true});
      await plan.waitFor();
      const planNav=plan.getByRole("navigation",{name:"Plan views"});
      await planNav.getByRole("button",{name:"Habits"}).click();
      const habitForm=tab.getByRole("region",{name:"Add a habit"});
      await habitForm.getByLabel("Quickly add a habit").fill("Stretch every day");
      await habitForm.getByRole("button",{name:"Preview"}).click();
      await habitForm.getByRole("button",{name:"Use this schedule",exact:true}).click();
      await habitForm.getByRole("button",{name:"Add habit",exact:true}).click();
      await habitForm.getByText(/Added .*Stretch/).waitFor();
      assert.match(data.tracker_tasks.find(r => r.task==="Stretch").detail,/build/);
      await tab.screenshot({path:path.join(out,name+"-plan.png")});
      assert.deepEqual(errors,[]);
      console.log(`Toybox ${name}: old records, real task save, guarded parsing, persistent undo, and separate habit capture.`);
    } finally { await context.close(); }
  }
} finally { await browser.close(); await new Promise(resolve=>server.close(resolve)); }
