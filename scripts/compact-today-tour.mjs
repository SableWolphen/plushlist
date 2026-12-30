import {expandToday,todayOptions} from "./today-options-fixture.mjs";
// Compare the built Today checklist on the released and candidate builds.
// All account data is synthetic; requests to real services are intercepted or blocked.
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { chromium } from "playwright";
import { answerSupabase, fixtures, keepRealtimeLocal, returningSession, serveWww, SUPABASE_HOST } from "./screen-tour.mjs";

const baselineRoot=process.argv[3]&&path.resolve(process.argv[3]);
const screenshots=process.argv[4]&&path.resolve(process.argv[4]);
const candidate=await serveWww();
const servers=[candidate];
const origin=server=>`http://127.0.0.1:${server.address().port}/`;
const baseline=baselineRoot?http.createServer(async(req,res)=>{
  const requested=new URL(req.url,"http://localhost").pathname;
  const filename=path.resolve(baselineRoot,"."+(requested==="/"?"/index.html":requested));
  if(!filename.startsWith(baselineRoot+"/"))return res.writeHead(404).end();
  const types={".html":"text/html",".mjs":"text/javascript",".js":"text/javascript",".css":"text/css",".json":"application/json",".svg":"image/svg+xml",".woff2":"font/woff2",".webp":"image/webp",".png":"image/png"};
  try{const bytes=await fs.readFile(filename);res.writeHead(200,{"content-type":types[path.extname(filename)]||"application/octet-stream"}).end(bytes);}
  catch{res.writeHead(404).end();}
}):null;
if(baseline){await new Promise(resolve=>baseline.listen(0,"127.0.0.1",resolve));servers.push(baseline);}
if(screenshots)await fs.mkdir(screenshots,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
const today="Today's checklist";
const rows=".pl-storybook-list > li[data-habit-kind]";
const writeMethods=new Set(["POST","PATCH","DELETE"]);
function fixture({width=390,empty=false,long=false}={}){
  const data=fixtures({dark_mode:width===320,appearance_theme:width===320?"ocean":null});
  if(empty){data.tracker_tasks=[];data.daily_progress=[];return data;}
  const task=data.tracker_tasks;
  task[0].sort_order=2;task[1].sort_order=4;task[2].sort_order=0;task[3].sort_order=1;task[4].sort_order=3;
  task[3].section="Anytime";
  task.push({...task[0],task_key:"tour-blinds",task:"Open the blinds",sort_order:5},
    {...task[0],task_key:"tour-snack",task:long?"PackMyWaterBottleAndRememberTheExtraPapersBeforeILetTheDogOutAgain":"Make a snack",sort_order:6,section:"Afternoon",reminder_time:long?"16:15:00":null});
  if(long)data.tracker_profiles[0].display_name="Very Long Nickname For A Small Screen";
  return data;
}
async function open(server,{width=390,shortLoading=false,...options}={}){
  const base=origin(server), ctx=await browser.newContext({viewport:{width,height:844},deviceScaleFactor:1,isMobile:width<600,hasTouch:width<600,reducedMotion:"reduce",serviceWorkers:"block"});
  const data=fixture({width,...options}), writes=[], errors=[];
  await returningSession(ctx);await keepRealtimeLocal(ctx);
  await ctx.route("**/*",async route=>{
    const request=route.request(),url=new URL(request.url()),method=request.method();
    if(request.url().startsWith(base))return route.continue();
    if(url.hostname!==SUPABASE_HOST)return route.abort();
    const name=url.pathname.split("/").at(-1);
    if(shortLoading&&method==="GET"&&name==="tracker_tasks")await new Promise(resolve=>setTimeout(resolve,350));
    if(writeMethods.has(method)) {
      writes.push({name,method,data:request.postData()});
      if(name==="daily_progress") {
        const body=request.postDataJSON();
        const key=url.searchParams.get("progress_date")?.slice(3)||body.progress_date;
        const item=data.daily_progress.find(row=>row.progress_date===key);
        if(item&&method==="PATCH")Object.assign(item,body);
        if(!item&&method==="POST")data.daily_progress.push(body);
        const result=data.daily_progress.find(row=>row.progress_date===key);
        if(result)return route.fulfill({status:200,contentType:"application/json",headers:{"access-control-allow-origin":"*"},body:JSON.stringify([result])});
      }
    }
    return answerSupabase(route,data);
  });
  const p=await ctx.newPage();p.on("pageerror",e=>errors.push(e.message));
  await p.goto(base+"?view=today");
  return {p,ctx,data,writes,errors};
}
const checklist=p=>p.getByRole("region",{name:today});
const check=(p,name)=>p.getByRole("button",{name,exact:true});
async function measure(p){
  const list=checklist(p);
  assert.equal(await expandToday(p),true,"a real Today steps disclosure opens");
  await list.locator(".pl-today-steps[open], [aria-expanded=true]").first().waitFor();
  await p.evaluate(async()=>{
    await document.fonts.ready;
    window.scrollTo({top:0,behavior:"instant"});
    let node=document.querySelector(".pl-storybook-banner");
    while(node){node.scrollTop=0;node=node.parentElement;}
  });
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  return list.evaluate((el,selector)=>{
    const bottom=document.querySelector(".pl-app-bottom-nav")?.getBoundingClientRect().top||innerHeight;
    const scope=el.querySelector(".pl-today-step-list")||el;
    const all=Array.from(scope.querySelectorAll(selector));
    return {visible:all.filter(row=>{const rect=row.getBoundingClientRect();return rect.top>=0&&rect.bottom<=bottom;}).length,
      top:Math.round(el.getBoundingClientRect().top),rowCount:all.length,
      minimum:Math.min(...Array.from(scope.querySelectorAll(".pl-storybook-check,.pl-storybook-detail"),x=>Math.min(x.offsetHeight,x.offsetWidth)))};
  },rows);
}
async function tap(locator){
  const box=await locator.boundingBox();
  assert.ok(box&&box.height>=44&&box.width>=44,`Tap area too small: ${JSON.stringify(box)}`);
}
try {
  let old;
  if(baseline){
    const {p,ctx}=await open(baseline);
    old=await measure(p);await ctx.close();
    assert.equal(old.rowCount,7);
    console.log("Released 390×844:",old);
  }
  for(const width of [390,320,1240]){
    const {p,ctx,data,writes,errors}=await open(candidate,{width,long:width===320});
    const list=checklist(p), result=await measure(p);
    assert.equal(result.rowCount,7);assert.ok(result.minimum>=44);
    if(width===390) {
      assert.equal(result.visible,7,"all seven compact rows fit below the separate hero at 390px");
      if(old){assert.ok(result.visible>old.visible,"more complete tasks than exact released baseline");assert.ok(result.top<old.top,"checklist starts higher");}
    }
    console.log(`Compact Today ${width}×844:`,result);
    assert.equal(await list.getByRole("heading",{name:/^(Morning|Afternoon|Evening|Anytime)$/}).count(),0,"no invented groups");
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth+1),false);
    await tap(p.getByRole("button",{name:"Open My Plush"}));await tap(p.getByRole("button",{name:"Open settings"}));
    await tap(p.getByRole("button",{name:/Open calendar,/}));
    const button2=list.getByRole("button",{name:"2 min timer",exact:true});
    const easier=list.getByRole("button",{name:"Suggest a tiny step",exact:true});
    const help=list.getByRole("button",{name:"Help me decide",exact:true});
    const quick=list.locator(".pl-storybook-capture > summary");
    await todayOptions(p);await tap(button2);await tap(easier);await tap(help);await p.keyboard.press("Escape");await tap(quick);
    if(screenshots)await p.screenshot({path:path.join(screenshots,`today-${width}.png`),animations:"disabled"});
    if(width===390){
      const history=JSON.stringify(data.daily_progress.slice(0,-1)), scheduled=JSON.stringify(data.tracker_tasks);
      const complete=check(list,"Done: Brush my teeth"), undo=check(list,"Undo completion: Brush my teeth");
      await tap(complete);await complete.press("Enter");await undo.waitFor();
      const saved=data.daily_progress.at(-1);
      for(let i=0;i<40&&!saved.completed_keys.includes("tour-teeth");i++)await new Promise(r=>setTimeout(r,50));
      assert.ok(saved.completed_keys.includes("tour-teeth"));
      await undo.press("Enter");await complete.waitFor();
      for(let i=0;i<40&&saved.completed_keys.includes("tour-teeth");i++)await new Promise(r=>setTimeout(r,50));
      assert.deepEqual(saved.completed_keys,["tour-water"]);assert.equal(JSON.stringify(data.daily_progress.slice(0,-1)),history);
      assert.equal(JSON.stringify(data.tracker_tasks),scheduled);
      assert.ok(writes.filter(value=>value.name==="daily_progress").length>=2);
      await quick.press("Enter");
      const input=list.getByLabel("Quickly add a task");
      await input.waitFor();assert.ok(await input.evaluate(el=>document.activeElement===el));
      await quick.press("Enter");await input.waitFor({state:"hidden"});
      await todayOptions(p);await easier.click();
      await list.getByText("Suggested tiny step:",{exact:true}).waitFor();
      await todayOptions(p);await button2.click();
      await p.getByRole("dialog",{name:"Gentle timer",exact:true}).waitFor();
      await p.keyboard.press("Escape");
      if(await p.getByRole("dialog",{name:"Gentle timer",exact:true}).count())await p.reload();
      await todayOptions(p);await checklist(p).getByRole("button",{name:"Help me decide",exact:true}).click();
      const guide=p.getByRole("dialog",{name:"Help me decide",exact:true});
      await guide.waitFor();
      const focusCards=guide.locator("article");
      assert.ok(await focusCards.count()>0);
      for(const card of await focusCards.all()){
        const task=(await card.locator("strong").innerText()).trim();
        const focus=card.getByRole("button",{name:/^Focus for /});
        assert.match(await focus.getAttribute("aria-label"),/^Focus for \d+ minutes?: /);
        assert.ok((await focus.getAttribute("aria-label")).endsWith(": "+task));
      }
    }
    assert.deepEqual(errors,[]);await ctx.close();
  }
  const {p,ctx,writes,errors}=await open(candidate,{empty:true,shortLoading:true});
  await checklist(p).getByText("Nothing planned yet. Add a little step whenever you’re ready.",{exact:true}).waitFor();
  const emptyCapture=checklist(p).locator(".pl-storybook-capture");
  assert.equal(await emptyCapture.evaluate(el=>el.open),false,"Empty Today starts with the editor closed");
  await emptyCapture.locator(":scope > summary").click();
  await checklist(p).getByLabel("Quickly add a task").waitFor();
  await emptyCapture.locator(":scope > summary").click();
  assert.equal(await emptyCapture.evaluate(el=>el.open),false,"Quick Add can be closed without changing the plan");
  assert.equal(await p.locator(rows).count(),0);
  assert.equal(writes.filter(x=>["tracker_tasks","daily_progress"].includes(x.name)).length,0);
  assert.deepEqual(errors,[]);await ctx.close();
  console.log("Compact checklist, no-grouping boundary, tool taps, keyboard Done/Undo, empty day and record preservation passed.");
} finally{
  await browser.close();servers.forEach(server=>{server.closeAllConnections();server.close();});
}
