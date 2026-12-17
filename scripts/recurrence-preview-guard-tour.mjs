// Production-entry editor smoke. All auth, realtime, and DB requests are local stubs.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { answerSupabase, fixtures, keepRealtimeLocal, returningSession, serveWww, SUPABASE_HOST } from "./screen-tour.mjs";

const server=await serveWww(), origin=`http://127.0.0.1:${server.address().port}/`;
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,args:["--no-sandbox","--disable-gpu"]});
const civil=(shift=0)=>{const d=new Date();return new Date(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate()+shift,12)).toISOString().slice(0,10);};
try {
  for(const width of [320,1230]){
    const context=await browser.newContext({viewport:{width,height:830},reducedMotion:"reduce",serviceWorkers:"block"});
    await returningSession(context);await keepRealtimeLocal(context);
    const data=fixtures({appearance_theme:width===320?"soft":null,dark_mode:width===320});
    const task=data.tracker_tasks.find(x=>x.task_key==="tour-teeth");
    Object.assign(task,{schedule_type:"range",start_date:civil(-2),end_date:civil(8),reminder_time:"17:45"});
    const edits=[];
    await context.route("**/*",async route=>{
      const req=route.request(), url=new URL(req.url());
      if(req.url().startsWith(origin))return route.continue();
      if(url.hostname!==SUPABASE_HOST)return route.abort();
      if(url.pathname==="/rest/v1/tracker_tasks"&&["POST","PATCH","DELETE"].includes(req.method()))edits.push(req.postDataJSON());
      return answerSupabase(route,data);
    });
    const page=await context.newPage();
    const errors=[];page.on("pageerror",e=>errors.push(e.message));page.setDefaultTimeout(13000);
    await page.goto(origin+"?view=today");
    await page.getByRole("button",{name:"Plan",exact:true}).click();
    await page.getByRole("button",{name:"Edit Brush my teeth",exact:true}).click();
    const editor=page.getByRole("dialog",{name:"Edit task"});
    await editor.getByText("Schedule & reminder",{exact:true}).click();
    const cadence=editor.getByLabel("Choose repeating schedule"), time=editor.getByLabel("Task reminder time");
    assert.equal(await cadence.inputValue(),"range");
    assert.equal(await time.inputValue(),"17:45");
    for (const phrase of ["Every five days at 8am","The 31st of each month at 8am","Every 2.5 days at 8am"]){
      await editor.getByLabel("Schedule in everyday language").fill(phrase);
      await editor.getByRole("button",{name:"Preview schedule",exact:true}).press("Enter");
      await editor.getByText("This repeat isn’t supported here yet. Your schedule didn’t change.",{exact:true}).waitFor();
      assert.equal(await cadence.inputValue(),"range",phrase);
      assert.equal(await time.inputValue(),"17:45",phrase);
      assert.equal(edits.length,0,"Preview did not perform a tracker task write");
    }
    await editor.getByLabel("Schedule in everyday language").fill("Weekdays at 8am");
    await editor.getByRole("button",{name:"Preview schedule",exact:true}).press("Enter");
    await editor.getByText("Weekdays at 08:00",{exact:true}).waitFor();
    assert.equal(await cadence.inputValue(),"weekly");
    assert.equal(await time.inputValue(),"08:00");
    assert.equal(edits.length,0,"A valid preview does not save implicitly either");
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),true);
    assert.deepEqual(errors,[]);
    await context.close();
    console.log(`Schedule editor at ${width}px: unsupported cadence leaves fields untouched, valid weekday preview remains correct, no task write.`);
  }
}finally{await browser.close();server.close();}
