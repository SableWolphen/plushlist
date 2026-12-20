import assert from "node:assert/strict";
import { chromium } from "playwright";
import { answerSupabase, fixtures, keepRealtimeLocal, returningSession, serveWww, SUPABASE_HOST, USER_ID } from "./screen-tour.mjs";
const server=await serveWww(),base="http://127.0.0.1:"+server.address().port+"/";
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
const ctx=await browser.newContext({viewport:{width:320,height:740},isMobile:true,hasTouch:true,serviceWorkers:"block"});
const data=fixtures(),today=data.daily_progress.at(-1).progress_date;
const date=by=>new Date(Date.parse(today+"T12:00:00Z")+864e5*by).toISOString().slice(0,10);
const past=date(-2), older=date(-22);
const baseTask=data.tracker_tasks[0];
const one=(key,task,one_time_date,more={})=>({...baseTask,task_key:key,task,one_time_date,schedule_type:"once",schedule_days:[],...more});
data.tracker_tasks.push(one("missed","Return sample book",past),one("done-past","Already done",past),
  one("old-missed","Older sample task",older),one("archived","Archived example",past,{archived_at:today}),
  one("future","Future sample task",date(3)));
const readDates=[], writes=[];
let deny=true;
await returningSession(ctx);await keepRealtimeLocal(ctx);
await ctx.route("**/*",route=>{
  const req=route.request(),url=new URL(req.url());
  if(req.url().startsWith(base))return route.continue();
  if(url.hostname!==SUPABASE_HOST)return route.abort();
  if(["PATCH","POST","DELETE"].includes(req.method())&&["/rest/v1/daily_progress","/rest/v1/tracker_tasks"].includes(url.pathname))writes.push(req.url());
  const only=url.searchParams.get("progress_date");
  if(url.pathname==="/rest/v1/daily_progress"&&only?.startsWith("in.")){
    assert.equal(url.searchParams.get("user_id"),"eq."+USER_ID);
    readDates.push(only);
    return route.fulfill({status:deny?503:200,contentType:"application/json",headers:{"access-control-allow-origin":"*"},
      body:JSON.stringify(deny?{message:"Offline fixture"}:[{progress_date:past,completed_keys:["done-past"]}])});
  }
  return answerSupabase(route,data);
});
const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));
try {
  await p.goto(base+"?view=today");await p.getByRole("heading",{name:"Next up",exact:true}).waitFor();
  assert.equal(await p.getByText("Missed one-time tasks",{exact:true}).count(),0);
  await p.getByRole("navigation",{name:"Main navigation"}).getByRole("button",{name:"Plan",exact:true}).click();
  await p.getByRole("navigation",{name:"Plan views"}).getByRole("button",{name:"Later",exact:true}).click();
  await p.getByText("Missed one-time tasks",{exact:true}).click();
  const region=p.getByRole("region",{name:"Missed one-time tasks",exact:true});
  await region.getByRole("button",{name:"Try again",exact:true}).waitFor();
  assert.equal(await region.getByRole("button",{name:/Edit /}).count(),0,"unverified completion state never labels a task missed");
  deny=false;await region.getByRole("button",{name:"Try again",exact:true}).click();
  const task=region.getByRole("button",{name:"Edit Return sample book",exact:true});
  await task.waitFor();await region.getByRole("button",{name:"Edit Older sample task",exact:true}).waitFor();
  await task.getByText("Originally "+new Date(past+"T12:00Z").toLocaleDateString(undefined,{month:"long",day:"numeric",year:"numeric",timeZone:"UTC"}),{exact:true}).waitFor();
  assert.equal(await region.getByRole("button",{name:/Already done|Archived example|Future sample task/}).count(),0);
  assert.ok(readDates.length>=2);
  assert.deepEqual([...new Set(readDates)],["in.("+older+","+past+")"]);
  await task.click();
  const editor=p.getByRole("dialog",{name:"Edit task",exact:true});
  await editor.getByRole("textbox",{name:"Task name",exact:true}).waitFor();
  assert.equal(await editor.getByRole("textbox",{name:"Task name",exact:true}).inputValue(),"Return sample book");
  await editor.getByRole("button",{name:"Cancel",exact:true}).click();
  assert.equal(data.tracker_tasks.find(task=>task.task_key==="missed").one_time_date,past);
  assert.deepEqual(writes,[]);
  assert.deepEqual(errors,[]);
  console.log("Plan Later: missed one-time items preserve original dates, completed/archived/future stay out, retry fails closed, and no task/history writes.");
}finally{await browser.close();server.closeAllConnections();server.close();}
