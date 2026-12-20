import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { fixtures, returningSession, serveWww, answerSupabase, keepRealtimeLocal, SUPABASE_HOST, USER_ID } from "./screen-tour.mjs";

const now=new Date();
const friday=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()-(now.getUTCDay()+2)%7,12));
const localDate=offset=>new Date(friday.getTime()+86400000*offset).toISOString().slice(0,10);

export async function progressWeekTour(browser,base,out) {
  const hasCalendar=/weeklyMode\s*===\s*['"]calendar/.test(fs.readFileSync(path.resolve("src/habit-studio-model.js"),"utf8"));
  for(const layout of ["narrow","desktop","empty"]) {
    const desktop=layout==="desktop", empty=layout==="empty";
    const context=await browser.newContext({viewport:{width:desktop?1350:320,height:810},isMobile:!desktop,hasTouch:!desktop,
      timezoneId:"UTC",serviceWorkers:"block",reducedMotion:"reduce"});
    const data=fixtures({timezone:"UTC",dark_mode:!desktop,appearance_theme:desktop?null:"ocean",reduced_motion:true});
    data.daily_check_ins=[];
    data.daily_progress=empty?[]:[
      [localDate(-8),["tour-teeth"]],[localDate(-4),["tour-walk","tour-walk","tour-water"]],
      [localDate(-2),["tour-walk"]],[localDate(0),["tour-teeth"]]
    ].map(([progress_date,completed_keys])=>({user_id:USER_ID,progress_date,completed_keys,updated_at:progress_date+"T12:00:00Z"}));
    data.rest_days=empty?[]:[{user_id:USER_ID,rest_date:localDate(-2)}];
    const key="plushlife:habit-studio:"+USER_ID+":v1";
    const studio={version:1,goals:{"tour-walk":{minimum:10,stretch:15,unit:"minutes",direction:"at_least",weeklyTarget:3,weeklyMode:"calendar",weeklySince:localDate(-4)}},
      logs:{[localDate(-4)]:{"tour-walk":{amount:20,minimum:true,unit:"minutes"}},
        [localDate(-3)]:{"tour-walk":{amount:10,minimum:true,unit:"minutes"}},
        [localDate(-2)]:{"tour-walk":{amount:11,minimum:true,unit:"minutes"}},
        [localDate(-1)]:{"tour-walk":{amount:3.5,minimum:false,unit:"minutes"}},
        [localDate(0)]:{"tour-walk":{amount:5,minimum:false,lighter:true,unit:"minutes"}}}};
    await returningSession(context,friday.toISOString().slice(0,10));
    if(!empty)await context.addInitScript(([key,value])=>{
      if(localStorage.getItem(key)===null)localStorage.setItem(key,value);
    },[key,JSON.stringify(studio)]);
    await context.route("**/*",route=>{
      const url=route.request().url();
      if(url.startsWith(base))return route.continue();
      return new URL(url).hostname===SUPABASE_HOST?answerSupabase(route,data):route.abort();
    });
    await keepRealtimeLocal(context);
    const page=await context.newPage();
    await page.clock.setFixedTime(friday);
    page.setDefaultTimeout(12500);
    const errors=[];
    page.on("pageerror",error=>errors.push(error.message));
    const week=page.getByRole("region",{name:"Weekly progress",exact:true});
    const details=()=>week.getByText("Daily activity",{exact:true});
    try{
      await page.goto(base+'?view=today');
      await (desktop?page.locator(".pl-desktop-navigation").getByRole("button",{name:"Progress",exact:true}):
        page.locator('.pl-app-bottom-nav [data-tab="progress"]')).click();
      await page.getByRole("button",{name:"Activity history",exact:true}).press("Enter");
      await week.getByRole("heading",{name:"This week",exact:true}).waitFor();
      assert.equal(await week.count(),1);
      if(empty){
        await week.getByText("Nothing recorded yet.",{exact:false}).waitFor();
        assert.equal(await details().count(),0);
        assert.equal(await week.locator(".pl-toy-week-goal").count(),0);
      }else{
        await week.getByText("1 rest day",{exact:true}).waitFor();
        assert.equal(await week.getByRole("list",{name:"Week at a glance"}).getByRole("listitem").count(),7);
        assert.equal(await week.getByText("3 days",{exact:true}).isVisible(),true);
        assert.ok(await details().isVisible());
        await week.getByText("Rest day · 1 completed step kept in history",{exact:true}).last().waitFor();
        if(hasCalendar){
          await week.getByText("2 of 3",{exact:true}).waitFor();
          await week.getByText("Goal details · Short walk outside",{exact:true}).click();
          await week.getByText("Partial log · 3.5 minutes logged",{exact:true}).waitFor();
          await week.getByText("Lighter version · 5 minutes logged",{exact:true}).waitFor();
        }else assert.equal(await week.locator(".pl-toy-week-goal").count(),0,"Legacy target without calendar mode is not reinterpreted");
        const search=week.getByRole("searchbox",{name:"Search saved activity"});
        await search.fill("short walk");
        await week.getByRole("heading",{name:"Matching days"}).waitFor();
        assert.equal(await week.locator(".pl-toy-week-history li").filter({hasText:"Short walk outside"}).count(),2);
        await week.getByRole("button",{name:"Previous week"}).press("Enter");
        await week.getByRole("heading",{name:/^(Last|Earlier) week$/}).waitFor();
        assert.equal(await week.locator(".pl-toy-week-goal").count(),0);
        const original=await page.evaluate(key=>localStorage.getItem(key),key);
        await context.setOffline(true);
        await week.getByText(/Offline · showing records/).waitFor();
        await week.getByLabel("Week to view").selectOption({index:0});
        await week.getByRole("heading",{name:"This week",exact:true}).waitFor();
        assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),original,"Read-only viewing never changes goal or history records");
        await context.setOffline(false);
        await week.getByText(/Offline · showing records/).waitFor({state:"detached"});
        await page.goto(base+"?view=progress");
        await page.getByRole("button",{name:"Activity history",exact:true}).press("Enter");
        await week.getByRole("heading",{name:"This week",exact:true}).waitFor();
      }
      assert.ok(await page.evaluate(()=>document.scrollingElement.scrollWidth<=document.documentElement.clientWidth+1));
      assert.deepEqual(errors,[]);
      await page.screenshot({path:path.join(out,"weekly-"+layout+".png")});
      console.log("Weekly Progress passed:",layout,hasCalendar?"calendar goals enabled":"pre-calendar compatibility");
    }finally{await context.close();}
  }
}
if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const out=path.resolve(process.argv[3]||"progress-week-tour");
  fs.mkdirSync(out,{recursive:true});
  const server=await serveWww();
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  try{await progressWeekTour(browser,"http://127.0.0.1:"+server.address().port+"/",out);}
  finally{await browser.close();server.close();}
}
