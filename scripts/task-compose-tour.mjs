import {expandToday,editToday} from "./today-options-fixture.mjs";
// Exact built app with synthetic owner, local test server, no production network/writes.
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {chromium} from "playwright";
import {answerSupabase,fixtures,keepRealtimeLocal,returningSession,serveWww,SUPABASE_HOST,USER_ID} from "./screen-tour.mjs";
import {HABIT_COACH_KEY,readAccountDeviceJson,writeAccountDeviceJson} from "../src/account-device-storage.mjs";
const server=await serveWww(),origin="http://127.0.0.1:"+server.address().port+"/";
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
const out=process.argv[3];
if(out)await fs.mkdir(out,{recursive:true});
const btn=(x,name)=>x.getByRole("button",{name,exact:true});
const field=(x,name)=>x.getByLabel(name,{exact:true});
const sched=x=>x.getByRole("button",{name:/^Schedule & reminder/});
const settle=async(p,fn)=>{for(let n=0;n<55;n++){if(await fn())return;await p.waitForTimeout(80);}assert.fail("expected form state did not settle");};
const fit=async (p,el)=>{const b=await el.boundingBox();assert.ok(b&&b.width>=44&&b.height>=44);assert.ok(b.y+b.height<=(await p.evaluate(()=>visualViewport.height+visualViewport.offsetTop))+2);};
async function device(width) {
  const ctx=await browser.newContext({viewport:{width,height:844},isMobile:width<600,hasTouch:width<600,reducedMotion:"reduce",serviceWorkers:"block",timezoneId:Intl.DateTimeFormat().resolvedOptions().timeZone});
  const data=fixtures({dark_mode:width===320,appearance_theme:width===320?"ocean":null,notifications_enabled:false});
  const legacy=data.tracker_tasks[1];legacy.soft_label="  Legacy gentle step  ";legacy.tiny_label="  Legacy thirty seconds  ";
  legacy.reminder_time="07:15:30";legacy.detail="Kept notes";legacy.schedule_type="weekly";
  const actualDate=data.daily_progress.at(-1).progress_date;
  const weekday=["sun","mon","tue","wed","thu","fri","sat"][new Date(actualDate+"T12:00:00Z").getUTCDay()];
  legacy.schedule_days=[weekday==="sat"?"mon":"sat",weekday];
  const original=structuredClone(legacy), history=structuredClone(data.daily_progress);
  const goal={goalTarget:9,goalStep:1,goalUnit:"minutes",routineGroup:"evening",routineGroupLabel:"Evening",label:legacy.task};
  const ownerKey="plushlife:habit-studio:"+USER_ID+":v1";
  const writes=[],err=[];
  await returningSession(ctx);await keepRealtimeLocal(ctx);
  await ctx.addInitScript(({width,ownerKey})=>{
    if(!localStorage.getItem(ownerKey))localStorage.setItem(ownerKey,JSON.stringify({v:1,goals:{},routines:{}}));
    if(globalThis.Notification)Object.defineProperty(Notification,"permission",{get:()=>width===320?"denied":width===390?"default":"granted"});
  },{width,ownerKey});
  await ctx.route("**/*",async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin===new URL(origin).origin)return route.continue();
    if(url.hostname!==SUPABASE_HOST)return route.abort();
    const json=(body,status=200)=>route.fulfill({status,json:body,headers:{"access-control-allow-origin":"*"}});
    const table=url.pathname.split("/").at(-1);
    const body=req.postDataJSON?.bind(req);
    if(table==="tracker_tasks"&&req.method()==="PATCH"){
      const key=url.searchParams.get("task_key")?.slice(3);const changes=body();
      assert.equal(url.searchParams.get("user_id"),"eq."+USER_ID);
      const current=data.tracker_tasks.find(x=>x.task_key===key);
      assert.ok(current);writes.push({method:"PATCH",key,changes});
      if(changes.task==="Brush with a little timer"&&writes.filter(x=>x.method==="PATCH"&&x.changes.task===changes.task).length===1)return json({message:"Offline fixture"},503);
      Object.assign(current,changes);return json([],200);
    }
    if(table==="tracker_tasks"&&req.method()==="POST"){
      const row=body();writes.push({method:"POST",key:row.task_key,changes:row});
      const duplicate=data.tracker_tasks.find(x=>x.task_key===row.task_key);
      if(duplicate)return json({code:"23505",message:"duplicate key value"},409);
      data.tracker_tasks.push(row);
      if(row.task==="Pick up groceries")return json({message:"Saved but acknowledgement lost"},503);
      return json([],201);
    }
    if(table==="daily_progress"&&["POST","PATCH","DELETE"].includes(req.method()))assert.fail("Editing tasks may not write completion history");
    return answerSupabase(route,data);
  });
  const p=await ctx.newPage();p.setDefaultTimeout(12000);p.on("pageerror",e=>err.push(e.message));
  await p.goto(origin+"?view=today");await p.locator(".pl-storybook").waitFor();
  return {ctx,data,p,err,writes,legacy,original,goal,history,actualDate,ownerKey};
}
try{
 for(const width of [320,390,1240]){
  const {ctx,data,p,err,writes,legacy,original,goal,history,actualDate,ownerKey}=await device(width);
  const studioBefore=await p.evaluate(key=>localStorage.getItem(key),ownerKey);
  // Use the same id-scoped storage key as the real habit coach. Seed only this fixture.
  const seed={};writeAccountDeviceJson(HABIT_COACH_KEY,{meta:{[legacy.task_key]:goal}}, {setItem:(k,v)=>seed[k]=v},USER_ID);
  await p.evaluate(seed=>Object.entries(seed).forEach(([k,v])=>localStorage.setItem(k,v)),seed);
  const list=p.getByRole("region",{name:"Today's checklist"});
  await expandToday(p);
  const edit=()=>editToday(p,"Brush my teeth");
  if(width===390)await ctx.setOffline(true);
  await edit();
  const dialog=p.getByRole("dialog",{name:"Edit task",exact:true});
  await dialog.waitFor();
  if(width===390){
    assert.equal(await field(dialog,"Task name").inputValue(),"Brush my teeth","the first edit opens offline without fetching a new chunk");
    await btn(dialog,"Cancel").press("Enter");await dialog.waitFor({state:"detached"});
    assert.equal(writes.length,0);
    await ctx.setOffline(false);await edit();await dialog.waitFor();
  }
  await settle(p,()=>dialog.getByRole("heading",{name:"Edit task"}).evaluate(el=>document.activeElement===el));
  assert.equal(await btn(dialog,"Task").getAttribute("aria-pressed"),"true");
  assert.match(await sched(dialog).innerText(),/Repeats on.+ · Reminder 7:15 AM/);
  assert.equal(await sched(dialog).getAttribute("aria-expanded"),"false");
  const currentName=field(dialog,"Task name");
  await currentName.fill("Unsaved rename");
  await btn(dialog,"Cancel").press("Enter");await dialog.waitFor({state:"detached"});
  assert.equal(writes.length,0);assert.deepEqual(legacy,original);
  await settle(p,async()=>btn(list,"Options").evaluate(node=>node===document.activeElement));
  await edit();await dialog.waitFor();
  await currentName.fill("Brush with a little timer");
  // A short visual viewport exercises the bounded paper with its action footer
  // (does not pretend to open a physical Android keyboard).
  if(width<600){
    await p.setViewportSize({width,height:460});
    await p.waitForFunction(()=>visualViewport.height<=461);
    // setViewportSize may resolve before visualViewport.resize and the next
    // layout. Read both bounds only after the new viewport has rendered.
    await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  }
  const submit=btn(dialog,"Save changes");
  await fit(p,submit);await fit(p,btn(dialog,"Cancel"));
  if(out)await p.screenshot({path:out+"/edit-"+width+".png",animations:"disabled"});
  await submit.press("Enter");
  await dialog.getByRole("status").filter({hasText:/Couldn.t save/}).waitFor();
  assert.equal(await currentName.inputValue(),"Brush with a little timer");
  await submit.press("Enter");await dialog.waitFor({state:"detached"});
  const savedEdit=writes.filter(x=>x.method==="PATCH"&&x.key===original.task_key);
  assert.equal(savedEdit.length,2);
  assert.deepEqual(savedEdit[0],savedEdit[1]);
  for(const key of ["schedule_type","schedule_days","start_date","end_date","one_time_date","reminder_time"])assert.equal(Object.hasOwn(savedEdit[1].changes,key),false);
  for(const key of ["task_key","schedule_type","schedule_days","soft_label","tiny_label","reminder_time","detail","paused_since","paused_until"])assert.deepEqual(legacy[key],original[key]);
  const stored=await p.evaluate(()=>Object.fromEntries(Object.entries(localStorage)));
  const checked=readAccountDeviceJson(HABIT_COACH_KEY,{}, {getItem:k=>stored[k]||null},USER_ID);
  assert.deepEqual(checked.meta[original.task_key],{...goal,label:"Brush with a little timer"});
  assert.equal(stored[ownerKey],studioBefore);
  await p.setViewportSize({width,height:844});
  if(width===1240){
    await editToday(p,"Brush with a little timer");await dialog.waitFor();
    await sched(dialog).click();await btn(dialog,"Date range").click();
    const end=new Date(actualDate+"T12:00:00Z");end.setUTCDate(end.getUTCDate()+8);
    const through=end.toISOString().slice(0,10);
    await field(dialog,"Starts").fill(actualDate);await field(dialog,"Ends").fill(through);
    await btn(dialog,"Use this schedule").click();
    assert.equal(writes.filter(x=>x.changes.schedule_type==="range").length,0);
    await btn(dialog,"Save changes").click();await dialog.waitFor({state:"detached"});
    assert.deepEqual([legacy.schedule_type,legacy.start_date,legacy.end_date,legacy.task_key],["range",actualDate,through,original.task_key]);
    assert.equal(legacy.reminder_time,original.reminder_time);
  }
  const capture=p.locator(".pl-storybook-capture");
  const captureToggle=capture.locator(":scope>summary");
  let title=field(capture,"Quickly add a task");
  // Exercise the genuine keyboard handoff after an editor save at desktop
  // size; test closing and reopening from a known state, not a timed click.
  if(await capture.evaluate(el=>el.open)) {
    await captureToggle.press("Enter");
    await title.waitFor({state:"hidden"});
  }
  await captureToggle.press("Enter");
  await title.waitFor();
  await settle(p,()=>title.evaluate(el=>document.activeElement===el));
  await title.fill("Pick up groceries");
  if(out)await p.screenshot({path:out+"/add-"+width+".png",animations:"disabled"});
  await btn(capture,"Add task").press("Enter");
  await capture.getByRole("alert").waitFor();
  assert.equal(await title.inputValue(),"Pick up groceries");
  await btn(capture,"Add task").press("Enter");await capture.getByText(/Added .*Pick up groceries/).waitFor();
  const one=writes.filter(x=>x.method==="POST"&&x.changes.task==="Pick up groceries");
  assert.equal(one.length,2);assert.equal(one[0].key,one[1].key);assert.equal(data.tracker_tasks.filter(x=>x.task==="Pick up groceries").length,1);
  await title.fill("Take out trash every Tuesday");await btn(capture,"Preview").press("Enter");
  const preview=capture.getByRole("region",{name:"Quick add schedule preview"});
  await preview.getByText("Check the schedule",{exact:true}).waitFor();
  await btn(preview,"Use this schedule").press("Enter");
  assert.equal(await title.inputValue(),"Take out trash");
  assert.equal(writes.filter(x=>x.changes.task==="Take out trash").length,0);
  await btn(capture,"Add task").press("Enter");await capture.getByText(/Added .*Take out trash/).waitFor();
  const repeated=data.tracker_tasks.find(x=>x.task==="Take out trash");
  assert.equal(repeated.detail,"");assert.equal(repeated.schedule_type,"weekly");assert.deepEqual(repeated.schedule_days,["tue"]);assert.equal(repeated.reminder_time,null);
  const kinds=capture.getByRole("group",{name:"Task or habit"});
  assert.equal(await kinds.getByRole("button").count(),3);
  await kinds.getByRole("button",{name:"Build a habit",exact:true}).press("Enter");
  assert.equal(await kinds.getByRole("button",{name:"Build a habit",exact:true}).getAttribute("aria-pressed"),"true");
  await btn(capture,"Cut back").press("Enter");
  assert.equal(await btn(capture,"Cut back").getAttribute("aria-pressed"),"true");
  await capture.getByText("For example: drink less soda.",{exact:true}).waitFor();
  if(out&&width===320)await p.screenshot({path:out+"/cut-back-320.png",animations:"disabled"});
  title=field(capture,"Quickly add a habit");await title.fill("Fewer sodas");
  await capture.locator("summary").filter({hasText:"Tiny version"}).press("Enter");
  await field(capture,"Tiny task version").fill("Swap the next soda");
  await sched(capture).press("Enter");await capture.getByRole("button",{name:/^Pick days/}).press("Enter");
  assert.equal(await capture.getByRole("group",{name:"Repeating days"}).locator('button[aria-pressed="true"]').count(),0);
  await btn(capture,"Saturday").press("Enter");await btn(capture,"Sunday").press("Enter");
  if(out&&width===390)await p.screenshot({path:out+"/weekend-390.png",animations:"disabled"});
  await btn(capture,"Use these days").press("Enter");
  await capture.getByRole("button",{name:/^Reminder/}).press("Enter");await capture.getByRole("button",{name:/^Set a time/}).press("Enter");
  const timing=field(capture,"Reminder time");
  await timing.fill("19:00");
  const blockedNote=capture.getByText("Notifications are blocked on this device. You can turn them on in Settings.",{exact:true});
  // The warning is set by the reminder pane's effect after it renders.
  if(width===320)await blockedNote.waitFor({state:"visible"});
  else assert.equal(await blockedNote.count(),0);
  await btn(capture,"Use this time").press("Enter");await btn(capture,"Use this schedule").press("Enter");
  assert.equal(writes.filter(x=>x.changes.task==="Fewer sodas").length,0);
  await btn(capture,"Add habit").press("Enter");await capture.getByText(/Added .*Fewer sodas/).waitFor();
  const habit=data.tracker_tasks.find(x=>x.task==="Fewer sodas");
  assert.match(habit.detail,/plushlist-habit:reduce/);assert.equal(habit.tiny_label,"Swap the next soda");
  assert.deepEqual(habit.schedule_days,["sat","sun"]);assert.equal(habit.reminder_time,"19:00");
  title=field(capture,"Quickly add a task");const ambiguous="Do laundry every five days at 8 PM";
  await title.fill(ambiguous);await title.press("Enter");
  await preview.getByText("No schedule was saved",{exact:true}).waitFor();await btn(preview,"Keep text and choose schedule").press("Enter");
  assert.equal(await title.inputValue(),ambiguous);await capture.getByRole("button",{name:/^Someday/}).press("Enter");
  assert.equal(await capture.getByRole("button",{name:/^Reminder/}).count(),0);await btn(capture,"Use this schedule").press("Enter");
  assert.equal(writes.filter(x=>x.changes.task===ambiguous).length,0);
  // The schedule picker restores keyboard focus on the next animation frame.
  // Wait for that handoff before moving focus to Add and sending another Enter,
  // so it can't land back on the Schedule button halfway through the keypress.
  await settle(p,async()=>sched(capture).evaluate(button=>
    button.getAttribute("aria-expanded")==="false" && button===document.activeElement));
  assert.equal(await title.inputValue(),ambiguous);
  assert.match(await sched(capture).innerText(),/Someday/);
  await btn(capture,"Add task").press("Enter");await capture.getByText(/Added .*Do laundry/).waitFor();
  const someday=data.tracker_tasks.find(x=>x.task===ambiguous);
  assert.equal(someday.paused_until,"2099-12-31");assert.equal(someday.paused_since,actualDate);assert.equal(someday.reminder_time,null);
  assert.deepEqual(data.daily_progress,history);
  assert.ok(await p.evaluate(()=>document.scrollingElement.scrollWidth<=innerWidth+1));
  assert.deepEqual(err,[]);await ctx.close();
  console.log(width+" add/edit: keyboard, saved goal/history/labels, save-retry, repeat Task, Cut back, weekend/reminder, unknown words and Someday passed.");
 }
}finally{await browser.close();server.closeAllConnections?.();server.close();}
