import assert from "node:assert/strict";
import { chromium } from "playwright";
import { answerSupabase, fixtures, keepRealtimeLocal, returningSession, serveWww, SUPABASE_HOST } from "../scripts/screen-tour.mjs";
const server=await serveWww(), origin=`http://127.0.0.1:${server.address().port}/`;
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,args:["--no-sandbox","--disable-gpu"]});
const plan=page=>page.getByRole("button",{name:"Plan",exact:true}).click();
const today=page=>page.getByRole("button",{name:"Today",exact:true}).click();
const dialog=page=>page.getByRole("dialog",{name:"Edit task"});
const group=async(page,name)=>page.locator(".pl-design-task").filter({hasText:name}).evaluate(row=>{
  let heading=row.previousElementSibling;while(heading&&heading.tagName!=="H4")heading=heading.previousElementSibling;
  return heading?.textContent.trim();
});
try {
  for(const width of [320,1250]){
    const context=await browser.newContext({viewport:{width,height:840},reducedMotion:"reduce",serviceWorkers:"block"});
    await returningSession(context);await keepRealtimeLocal(context);
    const data=fixtures({appearance_theme:width===320?"soft":null,dark_mode:width===320});
    const owner=data.tracker_tasks[0].user_id;
    const partRows=new Map();
    const history=JSON.stringify(data.daily_progress);
    const legacy=data.tracker_tasks.find(t=>t.task_key==="tour-teeth");
    legacy.reminder_time="07:15:00";
    const created=[];const edited=[];const legacyWrites=[];
    let returnCapability=true;let nextSaveFails=false;
    await context.route("**/*",async route=>{
      const req=route.request(), url=new URL(req.url());
      if(req.url().startsWith(origin))return route.continue();
      if(url.hostname!==SUPABASE_HOST)return route.abort();
      const json=(body,status=200)=>route.fulfill({status,contentType:"application/json",headers:{"access-control-allow-origin":"*"},body:JSON.stringify(body)});
      if(req.method()==="POST"){
        if(url.pathname.endsWith("/read_task_dayparts_v1")) return returnCapability?json({owner,version:1,editable:true,items:[...partRows.values()]}):json({code:"PGRST202"},404);
        if(url.pathname.endsWith("/create_task_with_daypart_v1")){
          const {task_row,daypart}=req.postDataJSON();created.push({task_row,daypart});
          let part=partRows.get(task_row.task_key);
          if(!part){part={task_key:task_row.task_key,part:daypart,revision:1};data.tracker_tasks.unshift(task_row);partRows.set(task_row.task_key,part);}
          if(nextSaveFails){nextSaveFails=false;return json({message:"simulated lost acknowledgement"},503);}
          return json(part);
        }
        if(url.pathname.endsWith("/edit_task_with_daypart_v1")){
          const edit=req.postDataJSON();edited.push(edit);const old=partRows.get(edit.task_key_input);
          if(nextSaveFails){nextSaveFails=false;return json({message:"offline"},503);}
          if((old?.revision||0)!==edit.expected_revision)return json({message:"concurrent change"},409);
          const value={task_key:edit.task_key_input,part:edit.daypart,revision:edit.expected_revision+1};
          partRows.set(value.task_key,value);Object.assign(data.tracker_tasks.find(t=>t.task_key===value.task_key),edit.changes);return json(value);
        }
      }
      if(url.pathname==="/rest/v1/tracker_tasks"&&["POST","PATCH","DELETE"].includes(req.method()))legacyWrites.push(req.postDataJSON());
      return answerSupabase(route,data);
    });
    const page=await context.newPage();const errors=[];page.on("pageerror",e=>errors.push(e.message));page.setDefaultTimeout(13000);
    await page.goto(origin+"?view=today");
    const quick=page.locator("details.pl-storybook-capture");
    await quick.locator(":scope > summary").click();
    const form=quick.locator(".pl-toybox-capture");
    await form.getByLabel("Quickly add a task").fill("Hang the laundry");
    await form.locator("details summary").click();
    const chooser=form.getByLabel("Time of day",{exact:true});
    await chooser.waitFor();assert.equal(await chooser.inputValue(),"");
    await chooser.selectOption("afternoon");
    assert.equal(await form.getByLabel("Reminder time",{exact:true}).inputValue(),"");
    nextSaveFails=true;
    await form.getByRole("button",{name:"Add",exact:true}).press("Enter");
    await form.getByRole("alert").waitFor();assert.equal(await chooser.inputValue(),"afternoon");
    await form.getByRole("button",{name:"Add",exact:true}).press("Enter");
    await form.getByText(/Added “Hang the laundry”/).waitFor();
    assert.equal(created.length,2);assert.equal(created[0].task_row.task_key,created[1].task_row.task_key);
    assert.equal(created[0].task_row.reminder_time,null);assert.equal(await chooser.inputValue(),"");
    await form.getByLabel("Quickly add a task").fill("Sketch quietly");
    await form.getByLabel("Quick add habit type").selectOption("build");
    await chooser.selectOption("evening");
    await form.getByRole("button",{name:"Add",exact:true}).click();
    await form.getByText(/Added “Sketch quietly”/).waitFor();
    const habit=created.at(-1).task_row;
    assert.equal(habit.schedule_type,"weekly");assert.equal(habit.reminder_time,null);

    await plan(page);
    const list=page.getByRole("region",{name:"Your task list"});
    const all=list.getByRole("button",{name:/show all|show more/i});
    if(await all.count())await all.first().click();
    await list.getByRole("button",{name:"Edit Hang the laundry",exact:true}).waitFor();
    assert.match(await group(page,"Hang the laundry"),/Afternoon/);
    assert.match(await group(page,"Sketch quietly"),/Evening/);
    assert.match(await group(page,"Brush my teeth"),/Morning/);
    await list.getByRole("button",{name:"Edit Hang the laundry",exact:true}).click();
    const edit=dialog(page);
    assert.equal(await edit.getByLabel("Time of day").inputValue(),"afternoon");
    await edit.getByLabel("Time of day").selectOption("morning");
    await edit.getByText("Schedule & reminder",{exact:true}).click();
    assert.equal(await edit.getByLabel("Task reminder time").inputValue(),"");
    nextSaveFails=true;
    await edit.getByRole("button",{name:"Save changes",exact:true}).click();
    await edit.getByText(/Couldn’t save that task/).waitFor();
    await edit.getByRole("button",{name:"Save changes",exact:true}).click();
    await edit.waitFor({state:"hidden"});
    assert.match(await group(page,"Hang the laundry"),/Morning/);
    assert.deepEqual(edited.at(-1).changes,{});

    await page.reload();await plan(page);
    if(await all.count())await all.first().click();
    await list.getByRole("button",{name:"Edit Hang the laundry",exact:true}).waitFor();
    assert.match(await group(page,"Hang the laundry"),/Morning/);
    await list.getByRole("button",{name:"Edit Brush my teeth",exact:true}).click();
    assert.equal(await edit.getByLabel("Time of day").inputValue(),"");
    await edit.getByLabel("Time of day").selectOption("anytime");
    await edit.getByText("Schedule & reminder",{exact:true}).click();
    assert.equal((await edit.getByLabel("Task reminder time").inputValue()).slice(0,5),"07:15");
    await edit.getByRole("button",{name:"Save changes",exact:true}).click();
    await edit.waitFor({state:"hidden"});
    assert.match(await group(page,"Brush my teeth"),/Anytime/);
    assert.equal(legacy.reminder_time,"07:15:00");
    assert.equal(legacy.section,"Morning");
    assert.equal(JSON.stringify(data.daily_progress),history);
    assert.equal(legacyWrites.length,0);

    await today(page);
    const show=page.getByRole("button",{name:/Show all .* tasks here/});
    if(await show.count())await show.click();
    await page.locator(".pl-storybook-list li").filter({hasText:"Sketch quietly"}).getByText("Evening",{exact:true}).waitFor();
    await plan(page);
    await list.getByRole("button",{name:"Edit Sketch quietly",exact:true}).waitFor();
    await page.getByRole("button",{name:"Next week",exact:true}).first().click();
    const futureList=list.getByRole("button",{name:"Edit Sketch quietly",exact:true});
    await futureList.waitFor();assert.match(await group(page,"Sketch quietly"),/Evening/);
    assert.equal(JSON.stringify(data.daily_progress),history);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),true);

    returnCapability=false;await page.reload();
    await plan(page);
    await list.getByRole("button",{name:"Edit Brush my teeth",exact:true}).click();
    const unavailable=edit.getByLabel("Time of day");
    assert.equal(await unavailable.count(),0,"missing capability leaves the legacy editor unchanged");
    assert.deepEqual(errors,[]);
    await context.close();
    console.log(`Actual Today/Plan at ${width}px: task and habit add, retry, move, persist on reload, legacy schedule+clock, next date, capability off, no overflow or legacy writes.`);
  }
}finally{await browser.close();server.close();}
