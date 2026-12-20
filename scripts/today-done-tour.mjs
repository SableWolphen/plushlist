import {seedDailyReflectionSeen} from "./daily-reflection-fixture.mjs";
// Run after web:sync. The real entry is served locally with synthetic signed-in data.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { answerSupabase, fixtures, keepRealtimeLocal, returningSession, serveWww, SUPABASE_HOST, USER_ID } from "./screen-tour.mjs";

const server=await serveWww();
const base="http://127.0.0.1:"+server.address().port+"/";
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
const date="2026-12-18";
try {
  for (const [width, done, full] of [[320,true,false],[390,false,false],[1240,true,true]]) {
    const phone=width<600;
    const ctx=await browser.newContext({viewport:{width,height:840},isMobile:phone,hasTouch:phone,timezoneId:"America/Chicago",reducedMotion:"reduce",serviceWorkers:"block"});
    const data=fixtures({timezone:"America/Chicago",dark_mode:width===320});
    data.daily_progress=data.daily_progress.filter(x=>x.progress_date!==date);
    data.daily_progress.push({user_id:USER_ID,progress_date:date,completed_keys:done?data.tracker_tasks.map(t=>t.task_key):[],updated_at:date+"T18:00:00Z"});
    data.daily_check_ins.unshift({user_id:USER_ID,check_date:date,day_type:"full",energy:"medium",mood:"calm",capacity:"medium"});
    data.private_notes=[{user_id:USER_ID,body:"A synthetic journal entry",prompt:"What mattered?",note_date:date}];
    await returningSession(ctx);await keepRealtimeLocal(ctx);
    await seedDailyReflectionSeen(ctx,{owners:[USER_ID],timezone:"America/Chicago",clock:date+"T17:00:00Z"});
    const requests=[];
    await ctx.route("**/*",route=>{
      const request=route.request(),url=new URL(request.url());
      if(request.url().startsWith(base))return route.continue();
      if(url.hostname!==SUPABASE_HOST)return route.abort();
      if(/POST|PATCH|PUT|DELETE/.test(request.method()))requests.push(url.pathname);
      return answerSupabase(route,data);
    });
    const tab=await ctx.newPage();const errors=[];
    tab.on("pageerror",e=>errors.push(e.message));
    tab.setDefaultTimeout(8500);
    await tab.clock.setFixedTime(new Date(date+"T17:00:00Z"));
    await tab.goto(base+"?view=today");
    const page=tab.locator(".pl-storybook");await page.waitFor();
    const button=(name, scope=tab)=>scope.getByRole("button",{name,exact:true});
    if(full)await page.locator(".pl-today-steps > summary").press("Enter");
    await page.getByRole("heading",{name:done?"Today · all done":"Next up",exact:true}).waitFor();
    if(done){
      await page.getByRole("heading",{name:"See you tomorrow 💜",exact:true}).waitFor();
      assert.equal(await page.getByRole("button",{name:/Plan for tomorrow|View tomorrow’s plan/}).count(),1);
      assert.equal(await button("Help me decide",page).count(),0);
    }else {
      assert.equal(await page.locator(".pl3-return").count(),0);
      await page.getByRole("button",{name:/^Done: /}).first().waitFor();
    }
    const drawer=page.locator("details.pl-extra-today.pl-home-extras");
    assert.equal(await drawer.count(),1);
    assert.equal(await drawer.locator(":scope > details.pl-home-extras").count(),0);
    assert.equal(await drawer.evaluate(el=>el.open),false);
    const daily=page.getByRole("group",{name:"Daily tools"});
    await button("Evening closeout",daily).press("Enter");
    await page.getByLabel("Something that counted today").waitFor();
    await button("Reset my day",daily).press("Enter");
    await page.getByRole("heading",{name:"My day got interrupted"}).waitFor();
    await drawer.locator(":scope > summary").press("Enter");
    for (const unwanted of [/^Comfort me$/i,/^Invite a Guardian$/i,/^Ask my Guardian$/i,/^Visit your Plush/,/^Today’s schedule/]) {
      assert.equal(await drawer.getByText(unwanted).count(),0);
    }
    assert.equal(await page.getByRole("progressbar",{name:/Progress toward/}).count(),0);
    assert.equal(await page.locator(".pl-first-minute-support").count(),0,"Old accounts are not prompted as a first win");
    const route=button("Journal and weekly reflection in Progress",drawer);const hit=await route.boundingBox();
    assert.ok(hit && hit.width>=44 && hit.height>=44);
    await route.press("Enter");
    await button("My journal",tab).press("Enter");
    await button("Write in today’s journal",tab).press("Enter");
    await tab.getByText(/Private journal ·/).waitFor();
    await tab.goto(base+"?view=progress");
    await button("Weekly reflection",tab).press("Enter");
    await button("Open guided reflection",tab).press("Enter");
    const reflection=tab.locator("#plushlife-weekly-reflection-ready");
    await reflection.waitFor();await button("Not now",reflection).press("Enter");
    await tab.goto(base+"?view=today");
    await tab.locator("button.tr-link").press("Enter");
    await tab.getByRole("heading",{name:"Rewards",exact:true}).waitFor();
    assert.equal(await tab.getByRole("button",{name:/^Outfit progress/}).count(),0);
    await button("My Plush",tab.getByRole("navigation",{name:"My Plush and Rewards"})).press("Enter");
    await button("Dress up",tab).press("Enter");
    await tab.getByRole("heading",{name:"Next unlock",exact:true}).waitFor();
    const progress=tab.getByRole("progressbar",{name:/^Progress toward /});
    assert.equal(await progress.count(),1);
    assert.ok(Number(await progress.getAttribute("max"))>0);
    assert.ok(await tab.evaluate(()=>document.scrollingElement.scrollWidth<=window.innerWidth+1));
    assert.equal(requests.some(url=>/\/private_notes|\/weekly_intention_checkins|\/support_rewards|\/caregiver_links/.test(url)),false);
    assert.deepEqual(errors,[]);
    await tab.goto(base+"?view=week");
    await tab.getByRole("button",{name:"Edit weekly schedule",exact:true}).first().waitFor();
    await tab.goto(base+"?view=care");
    await tab.getByRole("button",{name:"Sleep",exact:true}).waitFor();
    await ctx.close();
    console.log(width+"px "+(done?"all done":"steps pending")+": 1 drawer, retained journal/reflection, no Today reward bar or Guardian promo, wardrobe reachable from My Plush, Plan/Care reachable.");
  }
}finally {
  await browser.close();
  server.closeAllConnections?.();
  server.close();
}
