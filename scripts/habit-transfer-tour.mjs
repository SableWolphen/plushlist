// Uses only the built app, browser fixture, and local mock data.
import assert from "node:assert/strict";
import {chromium} from "playwright";
import {serveWww,answerSupabase,fixtures,returningSession,keepRealtimeLocal,USER_ID,SUPABASE_HOST} from "./screen-tour.mjs";

const other="00000000-0000-4000-8000-000000000099";
const key="plushlife:habit-studio:"+USER_ID+":v1";
const original={version:1,goals:{walk:{minimum:5,unit:"minutes",cue:"Keep me"}},logs:{},routine:[],
  reviews:{"2026-02-01":"Existing review"}};
const fixture={export_manifest:{version:1,owner_id:USER_ID,on_device_habits:"saved"},tasks:[{task_key:"read"}],
  on_device_habit_amounts:{version:1,status:"saved",goals:{
    walk:{minimum:1,stretch:2,unit:"minutes",direction:"at_least"},
    read:{minimum:2,stretch:5,unit:"pages",direction:"at_least"}},
  amount_logs:{"2026-02-01":{read:{amount:2,unit:"pages",minimum:true,stretch:false}}},routine:["read"]},
  room:{earnedBalance:9999},entitlements:[{status:"active"}]};
const server=await serveWww();
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
const base=`http://127.0.0.1:${server.address().port}/`;
try{
  for(const mode of ["browser","android-shell"]){
    const context=await browser.newContext({viewport:{width:390,height:840},hasTouch:true,isMobile:true,serviceWorkers:"block"});
    await returningSession(context);await keepRealtimeLocal(context);
    await context.addInitScript(({key,original,mode})=>{
      localStorage.setItem(key,JSON.stringify(original));
      if(mode==="android-shell")window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>"android",isPluginAvailable:()=>false,Plugins:{}};
    },{key,original,mode});
    const data=fixtures({onboarding_complete:true});
    const writes=[];
    await context.route("**/*", route=>{
      const req=route.request(),url=new URL(req.url());
      if(req.url().startsWith(base))return route.continue();
      if(url.hostname!==SUPABASE_HOST)return route.abort();
      if(["POST","PATCH","PUT","DELETE"].includes(req.method())&&
        /tracker_tasks|daily_progress|entitlements|feedback_messages/.test(url.pathname))writes.push(url.pathname);
      return answerSupabase(route,data);
    });
    const p=await context.newPage();
    p.setDefaultTimeout(10000);
    const errors=[];p.on("pageerror",error=>errors.push(error.message));
    await p.goto(base+"?view=today");
    await p.getByRole("button",{name:"Open settings",exact:true}).click();
    await p.getByRole("button",{name:/Privacy & Data/}).click();
    const panel=p.getByRole("region",{name:"Import Habit Studio",exact:true});
    const upload=panel.getByLabel("Habit Studio JSON file",{exact:true});
    const stored=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
    await upload.setInputFiles({name:"test.json",mimeType:"application/json",
      buffer:Buffer.from(JSON.stringify({...fixture,export_manifest:{...fixture.export_manifest,owner_id:other}}))});
    await panel.getByRole("status").filter({hasText:/same|account you’re signed into/}).waitFor();
    assert.deepEqual(await stored(),original);
    const send=()=>upload.setInputFiles({name:"test.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(fixture))});
    const confirm=panel.getByRole("button",{name:"Add to this device",exact:true});
    await send();
    await confirm.waitFor();
    assert.deepEqual(await stored(),original,"preview cannot write local storage");
    await panel.getByRole("button",{name:"Cancel import",exact:true}).click();
    assert.deepEqual(await stored(),original,"cancel leaves local data untouched");
    await send();
    await confirm.waitFor();
    await confirm.click();
    await panel.getByRole("status").filter({hasText:/Added 1 habit goal, 1 amount entry, one routine/}).waitFor();
    const merged=await stored();
    assert.deepEqual(merged.goals.walk,original.goals.walk);
    assert.deepEqual(merged.reviews,original.reviews);
    assert.equal(merged.goals.read.minimum,2);
    assert.equal(merged.logs["2026-02-01"].read.amount,2);
    assert.deepEqual(merged.routine,["read"]);
    assert.equal(merged.entitlements,undefined);
    assert.equal(merged.room,undefined);
    // Presence/today initialization can occur on opening; there is no write
    // tied to any of the local transfer actions.
    assert.deepEqual(writes.filter(item=>/entitlements|feedback_messages|tracker_tasks/.test(item)),[]);
    assert.deepEqual(errors,[]);
    await context.close();
    console.log(`Habit Studio transfer built UI (${mode}): wrong owner blocked, preview/cancel safe, merge leaves existing values unchanged.`);
  }
}finally{
  await browser.close();server.closeAllConnections();server.close();
}
