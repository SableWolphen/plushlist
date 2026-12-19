import {expandToday,todayOptions} from "./today-options-fixture.mjs";
// Signed-in production-entry-point smoke, entirely against an intercepted fake account.
// CI should run without --device-only after the compatible completion writer is integrated.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { chromium } from "playwright";
import { answerSupabase, fixtures, keepRealtimeLocal, returningSession, serveWww, SUPABASE_HOST, USER_ID } from "./screen-tour.mjs";

const { encodeTaskDetail }=createRequire(import.meta.url)("../assets/plush-schedule.js");
const date=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")};
const today=date(), storeKey=`plushlife:habit-studio:${USER_ID}:v1`;
const deviceOnly=process.argv.includes("--device-only");
const server=await serveWww();
const base=`http://127.0.0.1:${server.address().port}/`;
const verify=async(predicate,label)=>{for(let i=0;i<80;i++){if(predicate())return;await new Promise(resolve=>setTimeout(resolve,100));}throw Error(label);};
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
try {
  const storage={version:1,routine:[],reviews:{},experiments:[],goals:{
    "tour-walk":{minimum:8,stretch:10,unit:"minutes",direction:"at_least",weeklyTarget:2,created:today}
  },logs:{}};
  for(const [width,height] of [[320,740],[1290,900]]) {
    const context=await browser.newContext({viewport:{width,height},reducedMotion:"reduce",serviceWorkers:"block",timezoneId:Intl.DateTimeFormat().resolvedOptions().timeZone});
    const data=fixtures({dark_mode:width===320,appearance_theme:width===320?"dino":null});
    const walk=data.tracker_tasks.find(task=>task.task_key==="tour-walk");
    walk.detail=encodeTaskDetail("build");
    walk.tiny_label="One quiet minute";
    const requests=[];
    await returningSession(context);
    await keepRealtimeLocal(context);
    await context.addInitScript(([key,value])=>{if(localStorage.getItem(key)===null)localStorage.setItem(key,value);},[storeKey,JSON.stringify(storage)]);
    await context.route("**/*",async route=>{
      const req=route.request(),url=new URL(req.url()),method=req.method();
      if(url.hostname===SUPABASE_HOST){
        if(method==="POST"||method==="PATCH")requests.push(req.url());
        if(url.pathname!=="/rest/v1/daily_progress"||!["POST","PATCH"].includes(method))return answerSupabase(route,data);
        // Model the hotfix's conditional writer; this isn't a live Supabase request.
        const reply=(body,status=200)=>route.fulfill({status,contentType:"application/json",headers:{"access-control-allow-origin":"*"},body:JSON.stringify(body)});
        const record=req.postDataJSON();
        const date=record.progress_date||url.searchParams.get("progress_date")?.slice(3);
        assert.equal(record.user_id||url.searchParams.get("user_id")?.slice(3),USER_ID);
        const previous=data.daily_progress.find(row=>row.progress_date===date);
        if(method==="POST"&&previous&&!url.searchParams.get("on_conflict"))return reply({code:"23505",message:"Row exists"},409);
        if(method==="PATCH"&&(!previous||url.searchParams.get("updated_at")!=="eq."+previous.updated_at||
          url.searchParams.get("completed_keys")!=="eq."+JSON.stringify(previous.completed_keys)))return reply([]);
        const row={user_id:USER_ID,progress_date:date,updated_at:new Date().toISOString(),...record};
        data.daily_progress=data.daily_progress.filter(item=>item.progress_date!==date).concat([row]);
        return reply([row],method==="POST"?201:200);
      }
      if(url.hostname==="127.0.0.1")return route.continue();
      return route.abort();
    });
    const page=await context.newPage();
    page.setDefaultTimeout(12000);
    const errors=[];
    page.on("pageerror",error=>errors.push(error.message));
    await page.goto(base+"?view=today");
    await page.getByRole("button",{name:"Plan",exact:true}).waitFor();
    await page.waitForLoadState("networkidle");
    await page.getByRole("heading",{name:/Next up|Today.*all done/}).waitFor();
    // No Plan navigation yet and no service-worker cache. Core Plan must
    // still open if connectivity drops after the first Today view.
    await context.setOffline(true);
    try{
      await page.getByRole("button",{name:"Plan",exact:true}).click();
      await page.getByRole("region",{name:"Your task list",exact:true}).waitFor();
      // Plus is optional, but its entry must not throw a lazy-chunk error
      // before saved tasks and Quick Add can be used without connectivity.
      await page.getByRole("button",{name:"Templates",exact:true}).click();
      await page.getByRole("heading",{name:"Templates",exact:true}).waitFor();
      await page.locator("details > summary").filter({hasText:/^Routine packs\s*· Plus$/}).waitFor();
      await page.getByRole("combobox",{name:"Choose a starter pack",exact:true}).waitFor();
      await page.getByRole("button",{name:/Back to Plan/}).click();
      assert.equal(await page.getByRole("button",{name:"Reload PlushLife",exact:true}).count(),0);
    }catch(error){
      console.error("Cold offline Plan fixture diagnostic",width,errors,await page.locator("body").innerText().then(t=>t.slice(0,300)).catch(()=>""));
      throw error;
    }
    await page.getByRole("button",{name:"Quick add a task",exact:true}).click();
    await page.getByRole("textbox",{name:/Quickly add a task/}).waitFor();
    await context.setOffline(false);
    await page.getByRole("button",{name:"Habits",exact:true}).click();
    const edit=page.getByRole("button",{name:"Edit Short walk outside",exact:true});
    assert.equal(await edit.count(),1,"A habit has one Edit control");
    await edit.click();
    const goalCard=page.getByRole("dialog",{name:"Edit habit",exact:true});
    await goalCard.getByText("Goal or cue",{exact:true}).click();
    const target=goalCard.getByLabel("Weekly target");
    assert.equal(await target.inputValue(),"legacy","Upgrade does not silently change a rolling goal");
    await target.selectOption("3");
    await goalCard.getByRole("button",{name:"Save goal or cue",exact:true}).click();
    await goalCard.getByText("Saved on this device only.",{exact:true}).waitFor();
    const upgradedGoal=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).goals["tour-walk"],storeKey);
    assert.deepEqual([upgradedGoal.weeklyMode,upgradedGoal.weeklySince,upgradedGoal.weeklyTarget],["calendar",today,3]);
    await goalCard.getByRole("button",{name:"Cancel",exact:true}).click();
    await goalCard.waitFor({state:"hidden"});
    await page.getByRole("button",{name:"Templates",exact:true}).click();
    const builder=page.locator(".pl-next-routine");
    await builder.getByText("My routine",{exact:true}).click();
    const add=async key=>{
      await builder.getByLabel("Step to add").selectOption(key);
      await builder.getByRole("button",{name:"Add step",exact:true}).click();
    };
    await add("tour-walk");await add("tour-teeth");
    await builder.getByRole("button",{name:"Move Brush my teeth up",exact:true}).click();
    assert.match(await builder.getByRole("listitem").first().innerText(),/Brush my teeth/);
    await builder.getByRole("button",{name:"Start on Today",exact:true}).click();
    const routine=page.getByRole("dialog").filter({has:page.getByRole("button",{name:"Back to Today",exact:true})});
    // Explicit Start from Plan opens the selected saved run without an extra tap.
    await routine.getByRole("heading",{name:"Brush my teeth",exact:true}).waitFor();
    await routine.getByRole("button",{name:"Pause routine",exact:true}).click();
    await routine.getByRole("heading",{name:"My routine is paused",exact:true}).waitFor();
    await page.reload();
    await page.getByRole("button",{name:"Resume my routine",exact:true}).press("Enter");
    await routine.getByRole("heading",{name:"Brush my teeth",exact:true}).waitFor();
    await routine.getByRole("button",{name:"Skip this step",exact:true}).press("Enter");
    await routine.getByRole("heading",{name:"Short walk outside",exact:true}).waitFor();
    assert.equal(await routine.getByRole("heading",{name:"Short walk outside",exact:true}).evaluate(el=>document.activeElement===el),true,"Next step receives keyboard focus");
    await routine.getByRole("button",{name:"Undo last routine step",exact:true}).click();
    await routine.getByRole("heading",{name:"Brush my teeth",exact:true}).waitFor();
    if(!deviceOnly){
      await routine.getByRole("button",{name:"Done · next step",exact:true}).click();
      await routine.getByRole("heading",{name:"Short walk outside",exact:true}).waitFor();
      await verify(()=>data.daily_progress.some(row=>row.progress_date===today&&row.completed_keys.includes("tour-teeth")),"Explicit routine Done has synced");
      await routine.getByRole("button",{name:"Undo last routine step",exact:true}).click();
      await routine.getByRole("heading",{name:"Brush my teeth",exact:true}).waitFor();
      await verify(()=>!data.daily_progress.find(row=>row.progress_date===today).completed_keys.includes("tour-teeth"),"Explicit routine Undo has synced");
    }else{
      await routine.getByRole("button",{name:"Skip this step",exact:true}).click();
    }
    await routine.getByRole("button",{name:"Back to Today",exact:true}).click();
    await routine.waitFor({state:"hidden"});
    const options=await todayOptions(page);
    await options.getByText("Task or habit options",{exact:true}).click();
    await options.getByRole("combobox",{name:"Choose a step"}).selectOption("tour-walk");
    const before=requests.filter(url=>/progress/.test(url)).length;
    const amount=page.locator(".pl-next-amount");
    await amount.getByText("Log amount",{exact:true}).click();
    await context.setOffline(true);
    await amount.getByLabel("Amount in minutes").fill("2.5");
    await amount.getByRole("button",{name:"Save amount",exact:true}).press("Enter");
    await amount.getByText("Partial amount saved. Not marked done.",{exact:true}).waitFor();
    const saved=()=>page.evaluate(([key,day])=>JSON.parse(localStorage.getItem(key)).logs[day]?.["tour-walk"],[storeKey,today]);
    assert.deepEqual([ (await saved()).amount,(await saved()).unit,(await saved()).minimum ],[2.5,"minutes",false]);
    assert.equal(requests.filter(url=>/progress/.test(url)).length,before,"Private amounts never submit a completion");
    await amount.getByRole("button",{name:"Undo this log",exact:true}).click();
    assert.equal(await saved(),undefined);
    await context.setOffline(false);
    await options.getByRole("button",{name:"Close options",exact:true}).click();
    await page.evaluate(()=>window.dispatchEvent(new CustomEvent("plushlife:android-shortcut",{detail:{action:"add"}})));
    const capture=page.getByRole("textbox",{name:/Quickly add a task/});
    await capture.waitFor();
    await capture.evaluate(el=>new Promise((resolve,reject)=>{let tries=0;const check=()=>{if(document.activeElement===el)resolve();else if(tries++<30)requestAnimationFrame(check);else reject(new Error("Native quick add did not focus"));};check();}));
    const beforeJump=requests.length;
    await page.evaluate(()=>window.dispatchEvent(new CustomEvent("plushlife:android-shortcut",{detail:{action:"today"}})));
    await page.getByRole("region",{name:"Today’s checklist",exact:false}).or(page.locator("[aria-label=\"Today's checklist\"]")).first().waitFor();
    assert.equal(requests.length,beforeJump,"Opening Today from the widget never queues a completion");
    assert.equal(await page.evaluate(()=>sessionStorage.getItem("plushlife:focus-open:v1")),null,"Jump to Today does not open a focus sheet");
    const fit=await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1);
    assert.equal(fit,true,`No horizontal overflow at ${width}px`);
    assert.deepEqual(errors,[]);
    await context.close();
    console.log(`Toybox Core supports the synthetic signed-in route at ${width}px: cold-offline Plan and Quick Add, quota conversion, durable Done/Undo, reorder, pause/reload/resume, keyboard skip, private offline amount, and Android Add shortcut.`);
  }
}finally{await browser.close();server.close();}
