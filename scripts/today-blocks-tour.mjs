import assert from "node:assert/strict";
import { chromium } from "playwright";
import { fixtures, returningSession, serveWww, answerSupabase, keepRealtimeLocal, SUPABASE_HOST, USER_ID } from "./screen-tour.mjs";
import { seedDailyReflectionSeen } from "./daily-reflection-fixture.mjs";
const server=await serveWww(), base="http://127.0.0.1:"+server.address().port+"/";
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
try {
 for(const adaptive of [false,true]){
 const ctx=await browser.newContext({viewport:{width:320,height:570},timezoneId:"UTC",serviceWorkers:"block",isMobile:true,hasTouch:true});
 const data=fixtures({timezone:"UTC"});
 const date="2026-12-20";
 const item=data.tracker_tasks.find(x=>x.task_key==="tour-teeth");
 data.tracker_tasks=[["early","08:00","Morning wash"],["lunch","13:00","Afternoon stretch"],["late","20:00","Evening read"], ...Array.from({length:5},(_,i)=>["any"+i,null,"Anytime step "+i])].map(([task_key,reminder_time,label],sort_order)=>({...item,user_id:USER_ID,task_key,reminder_time,task:label,sort_order,schedule_type:"daily",tiny_label:task_key==="early"?"Rinse with water":null}));
 data.daily_progress=[{user_id:USER_ID,progress_date:date,completed_keys:["lunch","any4"],updated_at:date+"T07:00:00Z"}];
 if(adaptive){
   data.daily_progress[0].completed_keys=[];
   data.tracker_tasks.unshift({...data.tracker_tasks[0],task_key:"same-block-full",task:"Morning tidy",tiny_label:null,reminder_time:"09:00",essential_on_low_capacity:true,sort_order:-1});
   data.tracker_tasks.find(row=>row.task_key==="late").tiny_label="Read one line";
 }
 data.daily_check_ins=[{user_id:USER_ID,check_date:date,day_type:adaptive?"tiny":"full"}];
 await returningSession(ctx);
 await seedDailyReflectionSeen(ctx,{owners:[USER_ID],timezone:"UTC",clock:date+"T09:00:00Z"});
 await keepRealtimeLocal(ctx);
 await ctx.route("**/*",r=>{
   const req=r.request(),url=new URL(req.url());
   if(req.url().startsWith(base))return r.continue();
   if(url.hostname!==SUPABASE_HOST)return r.abort();
   if(url.pathname==="/rest/v1/daily_progress"&&["POST","PATCH"].includes(req.method())){
     const next=req.postDataJSON();
     const target=next.progress_date||url.searchParams.get("progress_date")?.slice(3);
     assert.equal(target,date);
     const before=data.daily_progress.find(row=>row.progress_date===target);
     const saved={...before,...next,progress_date:target,updated_at:new Date().toISOString()};
     data.daily_progress=[saved];
     const single=(req.headers().accept||"").includes("vnd.pgrst.object");
     return r.fulfill({status:200,contentType:"application/json",headers:{"access-control-allow-origin":"*"},body:JSON.stringify(single?saved:[saved])});
   }
   return answerSupabase(r,data);
 });
 const p=await ctx.newPage();
 await p.clock.install({time:new Date(date+"T09:00:00Z")});
 await p.goto(base+"?view=today");
 const group=(id)=>p.locator('[data-today-block="'+id+'"]');
 const first=()=>p.locator("[data-today-block]").first().getAttribute("data-today-block");
 await group("morning").waitFor();
 assert.equal(await first(),"morning");
 if(adaptive){
   const next=p.locator("[data-list-next=true]");
   await next.getByText("Rinse with water",{exact:true}).waitFor();
   for(const id of ["morning","afternoon","evening","anytime"])assert.equal(await group(id).count(),1);
   const toggle=next.getByRole("button",{name:"Tiny version"});
   assert.equal(await toggle.getAttribute("aria-pressed"),"true");
   await toggle.press("Enter");
   assert.equal(await next.locator(".pl-storybook-task-title").textContent({timeout:2500}),"Morning wash",await next.innerText());
   assert.equal(await toggle.getAttribute("aria-pressed"),"false");
   await toggle.press("Enter");
   await next.getByText("Rinse with water",{exact:true}).waitFor();
   assert.equal(data.daily_progress[0].completed_keys.length,0);
   console.log("Adaptive Today: stored Tiny label shown by default, manual swap, full grouped list and no completion on swap.");
   await ctx.close();
   continue;
 }
 assert.equal(await p.locator(".pl-today-hero").count(),0);
 assert.equal(await p.locator("[data-list-next=true]").count(),1);
 assert.equal(await group("anytime").locator("li").count(),3);
 await group("afternoon").getByRole("button",{name:"Undo: Afternoon stretch"}).waitFor();
 await group("anytime").getByRole("button",{name:"Show 2 more",exact:true}).click();
 assert.equal(await group("anytime").locator("li").count(),5);
 assert.equal(await group("anytime").getByRole("button",{name:"Undo: Anytime step 4"}).count(),1);
 await p.addStyleTag({content:"html{font-size:140%}"});
 const right=await group("anytime").evaluate(el=>Math.ceil(el.getBoundingClientRect().right));
 assert.ok(right<=320);
 await p.setViewportSize({width:320,height:360});
 const task=group("morning").getByRole("button",{name:"Done: Morning wash"});
 const highlighted=p.locator("[data-list-next=true]");
 const highlightedButton=highlighted.getByRole("button",{name:/^Done: /});
 const highlightedName=(await highlightedButton.getAttribute("aria-label")).slice(6);
 const doneBox=await highlightedButton.boundingBox();
 const titleBox=await highlighted.locator(".pl-storybook-task-title").boundingBox();
 assert.ok(doneBox.x+doneBox.width<=titleBox.x+1,"Done sits beside the Next up title and never covers it");
 assert.equal(await highlightedButton.textContent(),"","The checklist shows an empty check, not a second Done label");
 assert.ok(doneBox.width>=44&&doneBox.height>=44,"The compact check still has a full touch target");
 const dot=await highlightedButton.locator("span").boundingBox();
 assert.ok(dot.width>=18&&dot.width<=20&&dot.height>=18&&dot.height<=20,"The visible check is the size of other rows");
 const tiny=highlighted.getByRole("button",{name:"Tiny version"});
 if(highlightedName==="Morning wash"){
   await tiny.click();
   await highlighted.getByText("Rinse with water",{exact:true}).waitFor();
 }
 await highlightedButton.click();
 const undo=p.getByRole("button",{name:"Undo completion: "+highlightedName,exact:true});
 await undo.waitFor();
 const receipt=p.locator('.pl-today-receipt');
 assert.ok(await receipt.getByText('Nicely done',{exact:false}).isVisible());
 await p.getByRole('status').filter({hasText:/done\. Nicely done\./}).waitFor();
 assert.ok(await receipt.evaluate(e=>getComputedStyle(e).position!=='fixed'),'the stamp never overlays other controls');
 assert.equal(await p.locator('.pl-badge-toast,#plushlife-growth-toast,#plushlife-mascot-reaction').count(),0);
 const crossedRow=p.locator(".pl-today-step-list [data-crossed-step=true]");
 assert.equal(await crossedRow.count(),1);
 const [checkedTarget,checkedLabel]=await Promise.all([
   crossedRow.getByRole("button",{name:/^Undo:/}).boundingBox(),
   crossedRow.locator(".pl-storybook-complete").boundingBox()
 ]);
 assert.ok(checkedTarget&&checkedLabel&&checkedTarget.x+checkedTarget.width<=checkedLabel.x+1,
   "The struck-through list title stays beside its check throughout the handoff");
 await undo.click();
 await highlightedButton.waitFor();
 assert.equal(await p.locator(".pl-today-hero").count(),0);
 const primary=p.getByRole("button",{name:"Finish next step: "+highlightedName,exact:true});
 await primary.waitFor();
 await primary.click();
 const crossed=p.locator("[data-next-card-crossed]");
 await crossed.waitFor();
 assert.match(await crossed.evaluate(el=>getComputedStyle(el).textDecorationLine), /line-through/);
 await p.clock.runFor(1200);
 await crossed.waitFor({state:"hidden"});
 assert.equal(await primary.count(),0,"completion rotates the separate primary card");
 await undo.click();
 await primary.waitFor();
 assert.ok(await p.getByRole("heading",{name:"Today’s steps"}).isVisible());
 const quickAdd=p.locator(".pl-storybook-capture > summary");
 const blocks=p.locator(".pl-today-blocks");
 assert.ok(await quickAdd.evaluate((el, block)=>Boolean(el.compareDocumentPosition(block)&Node.DOCUMENT_POSITION_FOLLOWING), await blocks.elementHandle()),"Quick Add is before the list");
 await task.focus();
 await p.clock.setSystemTime(new Date(date+"T14:00:00Z"));
 await p.evaluate(()=>window.dispatchEvent(new Event("focus")));
 assert.equal(await first(),"morning","clock does not move a focused task");
 await p.evaluate(()=>document.activeElement.blur());
 await p.evaluate(()=>window.dispatchEvent(new Event("focus")));
 await p.waitForFunction(()=>document.querySelector("[data-today-block]")?.dataset.todayBlock==="afternoon");
 await p.clock.setSystemTime(new Date(date+"T20:00:00Z"));
 await p.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
 await p.waitForFunction(()=>document.querySelector("[data-today-block]")?.dataset.todayBlock==="evening");
 for(const id of ["morning","afternoon","evening","anytime"])assert.equal(await group(id).count(),1);
 assert.equal(await p.getByRole("button",{name:"Daily check-in",exact:true}).count(),1);
 assert.equal(await p.getByRole("group",{name:"Day size",exact:true}).count(),0);
 await p.getByRole("button",{name:"Daily check-in",exact:true}).click();
 const checkIn=p.getByRole("dialog",{name:"How are you feeling today?"});
 await checkIn.getByRole("group",{name:"Day size",exact:true}).getByRole("button",{name:"Rest",exact:true}).waitFor();
 await checkIn.getByRole("button",{name:"Close daily check-in"}).click();
 await p.getByRole("button",{name:"Plan",exact:true}).click();
 const plan=p.getByRole("region",{name:"Your task list"});
 await plan.getByRole("button",{name:"Complete Anytime step 3",exact:true}).waitFor();
 assert.equal(await plan.getByRole("button",{name:/^Complete /}).count(),6,"Plan’s checklist does not hide unfinished steps behind Show more.");
 await plan.getByRole("button",{name:"Quick add a task",exact:true}).click();
 await plan.getByRole("textbox",{name:"Quickly add a task",exact:true}).waitFor();
 const type=plan.getByRole("group",{name:"Task or habit"});
 await type.getByRole("button",{name:"Cut back",exact:true}).click();
 await plan.getByRole("textbox",{name:"Quickly add a habit",exact:true}).waitFor();
 await plan.getByRole("button",{name:"Schedule & reminder",exact:true}).click();
 await plan.getByRole("region",{name:"Schedule & reminder",exact:true}).waitFor();
 console.log("Today and Plan: timed blocks, direct Next up and Undo, focus defer, full Plan checklist, Quick Add types/schedule and 320px layout.");
 await ctx.close();
 }
} finally { await browser.close();server.close(); }
