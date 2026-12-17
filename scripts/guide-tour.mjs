import { chromium } from "playwright";
import assert from "node:assert/strict";
import {fixtures,returningSession,verifyTabBar,serveWww,answerSupabase,keepRealtimeLocal,SUPABASE_HOST} from "./screen-tour.mjs";
const server=await serveWww();
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
try {
  for(const width of [320,390]){
    const context=await browser.newContext({viewport:{width,height:760},isMobile:true,hasTouch:true,serviceWorkers:"block"});
    const data=fixtures({dark_mode:width===320});
    const once=data.tracker_tasks.at(-1);
    once.schedule_type="once";
    once.one_time_date=data.daily_progress.at(-1).progress_date;
    let moves=0, added;
    await returningSession(context);
    await context.route("https://"+SUPABASE_HOST+"/**",r=>{
      const req=r.request();
      if(req.method()==="POST" && req.url().includes("/tracker_tasks"))added=req.postDataJSON();
      if(req.method()==="PATCH" && req.url().includes("/tracker_tasks?") && req.postDataJSON().one_time_date){
        moves++;
        assert.ok(req.url().includes("schedule_type=eq.once"));
        return r.fulfill({json:[{task_key:once.task_key}],headers:{"access-control-allow-origin":"*"}});
      }
      return answerSupabase(r,data);
    });
    await keepRealtimeLocal(context);
    await context.route("https://plushlife.plushlife-app.workers.dev/api/week-plan**",r=>r.fulfill({json:{enabled:false},headers:{"access-control-allow-origin":"*"}}));
    const p=await context.newPage(), errors=[];
    p.setDefaultTimeout(5000);
    p.on("pageerror",e=>errors.push(e.message));
    await p.goto("http://127.0.0.1:"+server.address().port+"/?view=today");
    const button=name=>p.getByRole("button",{name,exact:true}).first();
    try {
      await button("Help me decide").waitFor();
      await verifyTabBar(p,4);
      assert.equal(await p.locator(".pl-storybook-check").count(),1);
      const nextLabel=()=>p.locator(".pl-storybook-check").first().getAttribute("aria-label");
      const original=await nextLabel();
      const suggested=new Set();
      // Four unfinished tasks rotate without marking any done or moving a due date.
      for (let i=0;i<4;i++){
        suggested.add(await nextLabel());
        await button("Skip for now").click();
      }
      assert.equal(suggested.size,4);
      assert.equal(await nextLabel(),original);
      assert.equal(moves,0);
      await p.locator(".pl-storybook-more").click();
      assert.equal(await p.locator('.pl-storybook-check[aria-pressed="true"]').count(),1);
      assert.equal(await p.locator(".pl-storybook-check").count(),5);
      await p.locator(".pl-storybook-more").click();
      await p.locator(".pl-quick-check > summary").click();
      await button("Tiny").waitFor();
      await p.locator(".pl-quick-check > summary").click();
      await button("Help me decide").click();
      const guide=p.getByRole("dialog",{name:"Help me decide"});
      for(const name of ["Overwhelmed","Low energy","Routines","Reschedule","Plan my day"]){
        await guide.getByRole("button",{name,exact:true}).click();
        assert.ok(await guide.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      }
      await guide.getByText("Break it down").first().click();
      await guide.getByRole("button",{name:"Reschedule"}).click();
      await button("Move to tomorrow").click();
      await button("Keep today").click();
      assert.equal(moves,0);
      await button("Move to tomorrow").click();
      await button("Confirm move").click();
      await guide.getByText(/moved to tomorrow/).waitFor();
      assert.equal(moves,1);
      await guide.getByRole("button",{name:"Close"}).click();
      await button("Open My Plush").click();
      await button("Keepsakes").click();
      await button("Keep this charm").click();
      await p.getByText(/Today’s charm is already yours/).waitFor();
      await p.getByRole("navigation",{name:"My Plush and Rewards"}).getByRole("button",{name:"My Plush",exact:true}).click();
      await p.getByText("Bedtime story",{exact:true}).first().click();
      await button("Another path").click();
      await p.getByText("Remember my voice choice on this device").click();
      await button("Keepsakes").click();
      await button(/My album/).click();
      await p.getByText("Monthly memory book",{exact:true}).click();
      await p.getByText(/Current run/).waitFor();
      const tab=name=>p.locator(".pl-app-bottom-nav [data-tab="+name+"]").click();
      await tab("progress");
      await p.locator(".pl-extra-progress > summary").click();
      await p.locator(".pl-extra-progress").getByText("Monthly memory book").click();
      await p.locator(".pl-extra-progress").getByText(/Current run/).waitFor();
      await p.getByText("My weekly review",{exact:true}).click();
      await button("Review in my intention").click();
      const field=p.getByRole("textbox",{name:"Weekly intention",exact:true});
      const initial=await field.inputValue();
      assert.ok(initial);
      await p.getByText("Help me plan my week",{exact:true}).click();
      await button("Suggest on this device").click();
      await button("Add to my draft").click();
      assert.ok((await field.inputValue()).startsWith(initial+"\n\n"));
      await button("Cancel").click();
      await button("Discard draft").click();
      await tab("care");
      await button("Feel better").click();
      await button("My journal").waitFor();
      assert.equal(await button("Start breathing").count(),0);
      await button("Sleep").click();
      await button("Urgent help & crisis resources").waitFor();
      await p.locator(".pl-extra-story summary").click();
      await button("Another path").click();
      await p.locator(".pl3-care-people button").click();
      await p.getByRole("navigation",{name:"Guardian sections"}).waitFor();
      await tab("care");
      await tab("tasks");
      await button("Next week").click();
      await button("Back to today").waitFor();
      const day=new Date(once.one_time_date+"T12:00:00Z");
      day.setUTCDate(day.getUTCDate()+7);
      await p.locator(".pl-plan-add-round").click();
      const plan=p.locator(".pl-task-composer");
      await plan.getByLabel("Quickly add a task").fill("Walk to the library");
      await plan.getByRole("button",{name:"Add",exact:true}).click();
      await plan.getByText(/Added .*Walk to the library/).waitFor();
      assert.equal(added.one_time_date,day.toISOString().slice(0,10));
      assert.equal(added.schedule_type,"once");
      await button("Back to today").click();
      await tab("today");
      await button("Help me decide").waitFor();
      const check=p.locator(".pl-storybook-check").first();
      const label=await check.getAttribute("aria-label");
      await check.click();
      await p.locator(".pl-finish-line button").click();
      await button(label).waitFor();
      await p.locator(".pl-storybook-capture summary").first().click();
      const fieldTask=p.getByLabel("Quickly add a task",{exact:true}).first();
      assert.ok(await fieldTask.evaluate(el=>document.activeElement===el));
      await fieldTask.fill("Read a poem");
      const capture=p.locator(".pl-storybook-capture");
      await capture.locator("details summary").click();
      await capture.getByLabel("Quick add repeat").selectOption("weekdays");
      await capture.getByLabel("Reminder time").fill("09:15");
      await capture.getByRole("button",{name:"Add",exact:true}).click();
      await capture.getByText(/Added .*Read a poem/).waitFor();
      assert.equal(added.reminder_time,"09:15");
      assert.equal(added.schedule_type,"weekly");
      assert.deepEqual(errors,[]);
      console.log(width,"passed");
    } catch(e){console.log(errors,(await p.locator("body").innerText()).slice(0,650)); throw e}
    await context.close();
  }
} finally {await browser.close();server.close()}
