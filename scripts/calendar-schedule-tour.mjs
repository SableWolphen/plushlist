import {expandToday} from "./today-options-fixture.mjs";
// Local-only signed-in browser tour: all external requests intercepted.
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";
import { answerSupabase, fixtures, keepRealtimeLocal, returningSession, serveWww, SUPABASE_HOST, USER_ID } from "./screen-tour.mjs";
const server = await serveWww();
const base = `http://127.0.0.1:${server.address().port}/`;
const date = new Date().toISOString().slice(0,10);
const day = new Date(date+"T12:00:00Z").toLocaleDateString("en-US",{weekday:"long",timeZone:"UTC"});
const id = day.slice(0,3).toLowerCase();
const nextMonthDate = new Date(`${date.slice(0,7)}-01T12:00:00Z`);
nextMonthDate.setUTCMonth(nextMonthDate.getUTCMonth()+1);
const nextMonthDay = nextMonthDate.toISOString().slice(0,10);
const nextMonthDayLabel = nextMonthDate.toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric",year:"numeric",timeZone:"UTC"});
const otherDay = ["MON","TUE","WED","THU","FRI","SAT","SUN"].find(day => day.toLowerCase() !== id);
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
const out=process.env.SCHEDULE_TOUR_OUTPUT;
if (out) await fs.mkdir(out,{recursive:true});
async function screenshot(page,name) { if (out) await page.screenshot({path:path.join(out,name+".png"),animations:"disabled"}); }
async function tap(target) { const b=await target.boundingBox();assert.ok(b?.width>=44&&b?.height>=44,JSON.stringify(b)); }
const parity = {};
async function geometry(p, selector) {
  return p.locator(selector).evaluate(el=>{
    const rect=el.getBoundingClientRect(),style=getComputedStyle(el);
    return {label:el.getAttribute("aria-label"),text:el.innerText.trim(),width:Math.round(rect.width),height:Math.round(rect.height),top:Math.round(rect.top),bg:style.backgroundColor,color:style.color};
  });
}
try {
for (const [width, android, dark=false] of [[390,false],[320,false],[1240,false],[390,true],[390,false,true]]) {
  const ctx=await browser.newContext({viewport:{width,height:844},isMobile:width<600,hasTouch:width<600,
    timezoneId:"UTC",reducedMotion:"reduce",serviceWorkers:"block"});
  const data=fixtures({timezone:"UTC",dino_theme:!dark,dark_mode:dark}), errors=[], writes=[];
  data.tracker_tasks.push(...["Open the blinds","Make a snack"].map((task,i)=>({...data.tracker_tasks[0],task_key:`extra-${i}`,task,sort_order:5+i})));
  data.tracker_schedules=[{user_id:USER_ID,day_id:id,label:day,entries:[
    {time:"08:00",text:"Breakfast"},{time:"18:00",text:"Walk the dogs"},{time:"",text:"An anytime item"}
  ]}];
  data.schedule_exceptions=[{id:"test-extra",user_id:USER_ID,start_date:date,end_date:date,entries:[{time:"17:00",text:"Visit from a friend"}]},
    {id:"future-extra",user_id:USER_ID,start_date:nextMonthDay,end_date:nextMonthDay,entries:[{time:"18:00",text:"Pick up the concert tickets"}]}];
  const yesterday=new Date(Date.parse(date+"T12:00:00Z")-864e5).toISOString().slice(0,10);
  data.private_notes=[
    {user_id:USER_ID,note_date:date,body:"Today’s fixture entry",prompt:"Today’s fixture prompt"},
    {user_id:USER_ID,note_date:yesterday,body:"Yesterday’s fixture entry",prompt:"Yesterday’s fixture prompt"},
  ];
  const journalDates=[], journalSaves=[];
  const originalTasks=JSON.stringify(data.tracker_tasks), originalProgress=JSON.stringify(data.daily_progress);
  await returningSession(ctx);await keepRealtimeLocal(ctx);
  if (android) await ctx.addInitScript(()=>{
    window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>"android",isPluginAvailable:()=>false,Plugins:{
      App:{getLaunchUrl:async()=>null,addListener:async()=>({remove:async()=>{}})},
    }};
  });
  const caseId=dark?"390-dark":android?"390-android-bridge":String(width);
  await ctx.route("**/*",async (route)=>{
    const req=route.request(), url=new URL(req.url()), table=url.pathname.split("/").at(-1), method=req.method();
    const json=(body,status=200)=>route.fulfill({status,contentType:"application/json",headers:{"access-control-allow-origin":"*"},body:JSON.stringify(body)});
    if(req.url().startsWith(base))return route.continue();
    if(url.hostname!==SUPABASE_HOST)return route.abort();
    if(table==="private_notes"&&method==="GET"&&url.searchParams.get("note_date")?.startsWith("eq.")){
      const requested=url.searchParams.get("note_date").slice(3);
      journalDates.push(requested);
      assert.equal(url.searchParams.get("user_id"),"eq."+USER_ID);
      return json(data.private_notes.filter(note=>note.note_date===requested));
    }
    if(table==="private_notes"&&method==="POST"){
      journalSaves.push(req.postDataJSON());
      return json([],201);
    }
    if(["POST","PATCH","DELETE"].includes(method)&&["tracker_schedules","schedule_exceptions"].includes(table)) {
      writes.push({table,method,data:req.postData()});
      if(method==="POST"){
        const body=req.postDataJSON(), rows=Array.isArray(body)?body:[body];
        if(table==="tracker_schedules") data[table]=[...data[table].filter(row=>!rows.some(saved=>saved.day_id===row.day_id)),...rows];
        else {
          rows.forEach(row=>{row.id="saved-extra-"+data[table].length;data[table].push(row);});
          return json(rows[0],201);
        }
      } else if (method==="DELETE") {
        const column=table==="tracker_schedules"?"day_id":"id";
        data[table]=data[table].filter(row=>row[column]!==url.searchParams.get(column)?.slice(3));
      }
    }
    return answerSupabase(route,data);
  });
  const p=await ctx.newPage();p.setDefaultTimeout(9000);p.on("pageerror",e=>errors.push(e.message));
  await p.clock.install({time:new Date(date+"T16:59:55Z")});
  await p.clock.setFixedTime(new Date(date+"T16:59:55Z"));
  await p.goto(base+"?view=today");
  const peek=p.getByRole("button",{name:/Next on your schedule.*Visit from a friend/});
  await peek.waitFor();await tap(peek);
  const check=p.getByRole("region",{name:"Today's checklist"});
  await expandToday(p);
  await p.evaluate(async()=>{await document.fonts.ready;for(let element=document.querySelector(".pl-storybook-banner");element;element=element.parentElement)element.scrollTop=0;});
  const stats=await check.evaluate(section=>{
    const rect=el=>el.getBoundingClientRect(), nav=rect(document.querySelector(".pl-app-bottom-nav"));
    const cutoff=nav.height>0 && nav.top>0 ? nav.top : innerHeight;
    const rows=Array.from(section.querySelectorAll(".pl-today-step-list > li[data-habit-kind]"));
    return {rowCount:rows.length,visible:rows.filter(row=>rect(row).top>=0&&rect(row).bottom<=cutoff).length,
      peekTop:rect(document.querySelector("[data-pl-personal-schedule-peek]")).top, checklistTop:rect(section).top};
  });
  assert.equal(stats.rowCount,7);
  // The full grouped list can scroll below the fold; each scheduled step
  // must still be reachable above the fixed navigation bar.
  const grouped=check.locator(".pl-today-blocks");
  if(width===390 && await grouped.isVisible()){
    assert.deepEqual((await grouped.getByRole("heading",{level:3}).allTextContents()).map(t=>t.trim().split(" ").at(-1)),["Anytime"],"only populated groups appear");
    const rows=grouped.locator(".pl-today-step-list > li[data-habit-kind]");
    for(const row of await rows.all()){
      await row.scrollIntoViewIfNeeded();
      assert.ok(await row.evaluate(el=>{const r=el.getBoundingClientRect();const bar=document.querySelector(".pl-app-bottom-nav").getBoundingClientRect();return r.top>=0&&r.bottom<=(bar.height&&bar.top>0?bar.top:innerHeight);}));
    }
    await p.evaluate(()=>{for(let element=document.querySelector(".pl-storybook-banner");element;element=element.parentElement)element.scrollTop=0;});
  }else if(width===390)assert.equal(stats.visible,7,JSON.stringify(stats));
  assert.ok(stats.peekTop<stats.checklistTop);
  if(width===390 && !dark) {
    const value=await geometry(p,"[data-pl-personal-schedule-peek]");
    if(android) assert.deepEqual(value,parity.peek);
    else parity.peek=value;
  }
  await screenshot(p,`today-${caseId}`);
  await peek.press("Enter");
  const cal=p.getByRole("region",{name:"Schedule",exact:true});
  await cal.waitFor();
  const destinations=p.getByRole("navigation",{name:"Plan views"});
  assert.deepEqual(await destinations.getByRole("button").allTextContents(),["Tasks","Schedule","Habits","Later"]);
  assert.equal(await destinations.getByRole("button",{name:"Schedule",exact:true}).getAttribute("aria-pressed"),"true");
  await destinations.getByRole("button",{name:"Tasks",exact:true}).press("Enter");
  const dayRail=p.getByRole("group",{name:"Pick a day"});
  await dayRail.waitFor();
  const actualToday=dayRail.locator('button[aria-current="date"]');
  assert.match(await actualToday.innerText(),/Today/);
  const pastTile=dayRail.locator('button[data-day-timing="past"]:not([aria-pressed="true"])').first();
  if(await pastTile.count())assert.equal(await pastTile.evaluate(tile=>getComputedStyle(tile).borderTopStyle),"dashed");
  const other=dayRail.locator('button:not([aria-current="date"])').first();
  await other.click();
  assert.equal(await actualToday.getAttribute("aria-pressed"),"false");
  assert.equal(await other.getAttribute("aria-pressed"),"true");
  assert.match(await other.getAttribute("aria-label"),/(past|upcoming)$/);
  await actualToday.click();
  const weeklyEdit=p.getByRole("button",{name:"Edit weekly schedule",exact:true});
  assert.equal(await weeklyEdit.count(),0,"Checklist does not show the weekly editor");
  await p.getByRole("button",{name:"Quick add a task",exact:true}).waitFor();
  assert.ok(await dayRail.evaluate(rail=>Boolean(document.querySelector('nav[aria-label="Plan views"]').compareDocumentPosition(rail)&Node.DOCUMENT_POSITION_FOLLOWING)));
  await destinations.getByRole("button",{name:"Schedule",exact:true}).press("Enter");
  await cal.waitFor();
  await weeklyEdit.waitFor();
  if(out && width===390 && !android){
    await weeklyEdit.scrollIntoViewIfNeeded();
    await screenshot(p,"weekly-editor-entry-390");
  }
  const text=await cal.innerText();assert.match(text,/Breakfast.*Visit from a friend.*Walk the dogs/s);assert.match(text,/Temporary extra/);
  assert.equal(await p.getByRole("tab",{name:/Day/}).getAttribute("aria-selected"),"true");
  assert.equal(await p.getByLabel("Schedule date").inputValue(),date);
  const view = name => p.getByRole("tab",{name,exact:true});
  const panel = p.getByRole("tabpanel");
  await view("Month").click();
  await panel.getByRole("heading",{name:"Monthly schedule"}).waitFor();
  const assertArrow = async (name) => {
    const target=panel.getByRole("button",{name,exact:true});
    await tap(target);
    const palette=await target.evaluate(el=>{
      const sample=el.ownerDocument.createElement("span");
      sample.style.cssText="background:var(--pl-theme-surface-2);color:var(--pl-theme-ink)";
      el.after(sample);
      const buttonStyle=getComputedStyle(el),sampleStyle=getComputedStyle(sample);
      const result={bg:buttonStyle.backgroundColor,ink:buttonStyle.color,wantBg:sampleStyle.backgroundColor,wantInk:sampleStyle.color};
      sample.remove();
      return result;
    });
    assert.equal(palette.bg,palette.wantBg,name+" uses the current theme surface");
    assert.equal(palette.ink,palette.wantInk,name+" uses the current theme text color");
    if(dark) assert.ok(!/rgb\(2[4-5]\d, 2[4-5]\d, 2[4-5]\d\)/.test(palette.bg),name+" cannot use a white background in dark mode");
  };
  await assertArrow("Previous month");
  await assertArrow("Next month");
  await screenshot(p,`monthly-${caseId}`);
  assert.equal(await panel.getByText(/Progress Calendar|Darker days mean more completed/i).count(),0);
  await panel.getByRole("button",{name:"Previous month",exact:true}).press("Enter");
  await panel.getByRole("button",{name:"Back to this month",exact:true}).click();
  await panel.getByRole("button",{name:"Next month",exact:true}).press("Enter");
  const upcoming = panel.getByRole("button",{name:new RegExp(`^Open ${nextMonthDayLabel}, [1-9]\\d* planned`)});
  await upcoming.press("Enter");
  assert.equal(await view("Day").getAttribute("aria-selected"),"true");
  assert.equal(await panel.evaluate(el=>el===document.activeElement),true);
  assert.equal(await p.getByLabel("Schedule date").inputValue(),nextMonthDay);
  await cal.locator("li").filter({hasText:"Pick up the concert tickets"}).waitFor();
  assert.equal(await panel.getByRole("checkbox").count(),0,"Future tasks are read-only");
  assert.equal(await dayRail.count(),1,"Schedule shares Tasks’ only date strip");
  const changeWeek=p.getByRole("group",{name:"Change week"});
  await changeWeek.getByRole("button",{name:"Next week",exact:true}).click();
  assert.notEqual(await p.getByLabel("Schedule date").inputValue(),nextMonthDay);
  await changeWeek.getByRole("button",{name:"Previous week",exact:true}).click();
  assert.equal(await p.getByLabel("Schedule date").inputValue(),nextMonthDay);
  await changeWeek.getByRole("button",{name:"Back to today",exact:true}).click();
  assert.equal(await p.getByLabel("Schedule date").inputValue(),date);
  await view("Day").press("ArrowLeft");
  assert.equal(await view("Week").getAttribute("aria-selected"),"true");
  await panel.getByRole("heading",{name:"Weekly schedule"}).waitFor();
  await assertArrow("Previous week");
  await assertArrow("Next week");
  await screenshot(p,`weekly-${caseId}`);
  await panel.getByRole("button",{name:"Next week",exact:true}).press("Enter");
  await panel.getByRole("button",{name:"Previous week",exact:true}).press("Enter");
  await panel.getByRole("button",{name:"Previous week",exact:true}).press("Enter");
  await panel.getByRole("button",{name:"Back to this week",exact:true}).press("Enter");
  const todayLabel = new Date(date+"T12:00:00Z").toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric",year:"numeric",timeZone:"UTC"});
  await panel.getByRole("button",{name:new RegExp(`^Open ${todayLabel}, `)}).press("Enter");
  await cal.getByText("Walk the dogs",{exact:true}).waitFor();
  assert.equal(await p.getByLabel("Schedule date").inputValue(),date);
  if(width===390 && !dark) {
    const value=await geometry(p,"[data-pl-calendar-day-schedule]");
    if(android) assert.deepEqual(value,parity.calendar);
    else parity.calendar=value;
  }
  await screenshot(p,`calendar-${caseId}`);
  const edit=cal.getByRole("button",{name:`Edit schedule for ${day}`});
  await tap(edit);await edit.press("Enter");
  const dialog=p.locator(".pl-weekly-edit");
  await dialog.getByRole("button",{name:`Save ${day}`}).waitFor();
  assert.equal(await dialog.getByLabel("Gentle recurring calendar").count(),0);
  if(width===390 && !dark) {
    const value=await geometry(p,".pl-weekly-edit");
    if(android) assert.deepEqual(value,parity.editor);
    else parity.editor=value;
  }
  await screenshot(p,`editor-${caseId}`);
  await dialog.locator("summary").filter({hasText:"Walk the dogs"}).press("Enter");
  const input=dialog.getByLabel("What happens?",{exact:true});
  await input.fill("Evening walk");
  await dialog.getByRole("button",{name:"Done",exact:true}).press("Enter");
  await dialog.getByRole("button",{name:"Cancel",exact:true}).click();
  await p.getByText("Discard unsaved changes?",{exact:true}).waitFor();
  await p.getByRole("button",{name:"Discard changes",exact:true}).click();
  await dialog.waitFor({state:"hidden"});
  assert.equal(writes.length,0);
  await cal.getByText("Walk the dogs",{exact:true}).waitFor();
  if(width===390 && !android) {
    await edit.click();
    await dialog.getByText("Walk the dogs",{exact:true}).click();
    await dialog.getByLabel("What happens?",{exact:true}).fill("Evening walk");
    await dialog.getByRole("button",{name:"Done",exact:true}).click();
    await dialog.getByRole("button",{name:`Save ${day}`}).click();
    await dialog.getByText(new RegExp(`${day} schedule saved`)).waitFor();
    await dialog.getByRole("button",{name:"Cancel",exact:true}).click();
    await cal.getByText("Evening walk",{exact:true}).waitFor();
    assert.equal(writes.length,1);
    await edit.click();
    await dialog.getByText("More options",{exact:true}).click();
    await dialog.getByText("Copy this day",{exact:true}).click();
    await dialog.getByRole("button",{name:otherDay,exact:true}).click();
    await dialog.getByRole("button",{name:"Review 1 day",exact:true}).click();
    const copy=p.getByRole("dialog",{name:"Copy schedule to selected days?"});
    await copy.getByText(new RegExp(otherDay)).waitFor();
    await screenshot(p,"copy-confirm-390");
    assert.equal(writes.length,1);
    await copy.getByRole("button",{name:"Copy to 1 other day",exact:true}).click();
    await dialog.getByText(/Saved! Copied to/i).waitFor();
    assert.deepEqual(JSON.parse(writes[1].data).map(row=>row.day_id),[id,otherDay.toLowerCase()]);
    await dialog.getByRole("button",{name:"Copy to all 7 days",exact:true}).click();
    const all=p.getByRole("dialog",{name:"Use this schedule for all 7 days?"});
    await all.getByText(/replaces the schedules for 6 other days/).waitFor();
    await all.getByRole("button",{name:"Never mind",exact:true}).click();
    assert.equal(writes.length,2);
    await dialog.getByText("Temporary extras",{exact:true}).click();
    await dialog.getByRole("button",{name:/Add extra/}).click();
    await dialog.getByLabel("Extra item description").fill("Just today note");
    await dialog.getByRole("button",{name:"Save extras",exact:true}).click();
    await dialog.getByText(/Temporary extras saved/).waitFor();
    assert.equal(writes.length,3);
    assert.equal(JSON.parse(writes[2].data).start_date,date);
    const savedExtra=dialog.locator(".schedule-saved-row").filter({hasText:"Just today note"});
    await savedExtra.getByRole("button",{name:"Remove",exact:true}).click();
    assert.equal(writes.length,3);
    await p.getByRole("dialog",{name:"Remove these temporary extras?"}).getByRole("button",{name:"Remove extras",exact:true}).click();
    await savedExtra.waitFor({state:"hidden"});
    assert.equal(writes.length,4);
    await dialog.getByRole("button",{name:"Clear this day",exact:true}).click();
    await p.getByRole("dialog",{name:"Clear this day's schedule?"}).getByRole("button",{name:"Never mind",exact:true}).click();
    assert.equal(writes.length,4);
    await dialog.getByRole("button",{name:"Cancel",exact:true}).click();
    await p.getByText("Calendar reminders & tools",{exact:true}).click();
    await p.getByRole("region",{name:"Gentle recurring calendar"}).waitFor();
  }
  if (width===390&&!android&&!dark) {
    const dayInput=p.getByLabel("Schedule date");
    await dayInput.fill(yesterday);
    await p.getByRole("button",{name:"Open this day’s journal",exact:true}).click();
    const journal=p.getByLabel("PlushJournal",{exact:true});
    await journal.getByText("Yesterday’s fixture entry",{exact:true}).waitFor();
    assert.equal(await journal.getByText("Today’s fixture entry",{exact:true}).count(),0);
    assert.equal(journalDates.at(-1),yesterday);
    await p.getByRole("button",{name:"Edit entry",exact:true}).click();
    await p.getByRole("textbox",{name:"Private reflection",exact:true}).fill("Changed only yesterday");
    await p.getByRole("button",{name:"Save",exact:true}).click();
    await journal.getByText("Changed only yesterday",{exact:true}).waitFor();
    assert.equal(journalSaves.at(-1).note_date,yesterday);
    assert.equal(journalSaves.at(-1).user_id,USER_ID);
  }
  if (width===1240) await p.goto(base+"?view=today");
  else await p.locator(".pl-app-bottom-nav [data-tab=today]").click();
  await check.waitFor();
  await p.clock.setFixedTime(new Date(date+"T18:00:00Z"));
  await p.evaluate(()=>window.dispatchEvent(new Event("focus")));
  await p.locator("[data-pl-personal-schedule-peek]").waitFor({state:"hidden"});
  await p.goto(base+"?view=week");
  await p.getByText("Saved journals & intentions",{exact:true}).click();
  await p.getByText(/PLUSHJOURNAL HISTORY/).waitFor();
  await p.getByRole("button",{name:"See history in Progress",exact:true}).click();
  await p.getByRole("heading",{name:"My progress",exact:true}).waitFor();
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth+1),false);
  assert.equal(JSON.stringify(data.tracker_tasks),originalTasks);
  assert.equal(JSON.stringify(data.daily_progress),originalProgress);
  assert.deepEqual(errors,[]);
  console.log(`Schedule on ${caseId}`, stats);
  await ctx.close();
}
console.log("390px mobile web and simulated Android bridge match schedule text, geometry, and colors.",parity);
} finally {await browser.close();server.closeAllConnections();server.close();}
