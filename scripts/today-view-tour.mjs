// Integrated signed-in synthetic tests, never talks to a real account.
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import {chromium} from "playwright";
import {answerSupabase,fixtures,keepRealtimeLocal,serveWww,session,STORAGE_KEY,SUPABASE_HOST,USER_ID,verifyTabBar} from "./screen-tour.mjs";
import {todayOptions} from "./today-options-fixture.mjs";
const server=await serveWww(), origin=`http://127.0.0.1:${server.address().port}/`;
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
const out=process.argv[3];
if(out)await fs.mkdir(out,{recursive:true});
const USER_B="00000000-0000-4000-8000-000000000009";
const aliases={default:"Robin",other:"Jamie"};
const label="Brush my teeth";
const b=(page,name)=>page.getByRole("button",{name,exact:true});
const check=p=>p.getByRole("region",{name:"Today's checklist",exact:true});
const list=p=>check(p).locator(".pl-today-steps");
const next=p=>check(p).locator("[data-focused-step=true]");
const fit=async(p,control)=>{
  const box=await control.boundingBox();assert.ok(box&&box.height>=44&&box.width>=44,JSON.stringify(box));
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
};
const shot=async(p,name)=>{if(out)await p.screenshot({path:path.join(out,name+".png"),animations:"disabled"});};
function userSession(id=USER_ID){
  const s=session();
  s.user.id=id;
  const [header,body,signature]=s.access_token.split(".");
  s.access_token=[header,Buffer.from(JSON.stringify({...JSON.parse(Buffer.from(body,"base64url")),sub:id})).toString("base64url"),signature].join(".");
  return s;
}
async function open(width,{serverRest=false,rangeRest=false}={}){
  const ctx=await browser.newContext({viewport:{width,height:844},isMobile:width<700,hasTouch:width<700,deviceScaleFactor:1,reducedMotion:"reduce",serviceWorkers:"block"});
  let id=USER_ID;
  const data=fixtures({dark_mode:width===320,appearance_theme:width===320?"ocean":null});
  const date=data.daily_progress.at(-1).progress_date;
  if(width===390&&!serverRest&&!rangeRest)data.tracker_tasks=data.tracker_tasks.slice(0,3);
  data.tracker_tasks[1].tiny_label="Rinse your mouth";
  const savedCheck={user_id:USER_ID,check_date:date,day_type:serverRest?"rest":width===390?"full":"soft",soft_day:!serverRest&&width!==390,capacity:"medium",custom_essentials:["tour-teeth","tour-walk"]};
  if(serverRest||rangeRest)data.rest_days=[{user_id:USER_ID,rest_date:date}];
  data.daily_check_ins.unshift(structuredClone(savedCheck));
  const second=structuredClone(data);
  for(const rows of Object.values(second))for(const row of rows){row.user_id=USER_B;}
  second.tracker_profiles[0].display_name=aliases.other;
  // Use fixture dates from the local app's clock, not external traffic.
  await ctx.addInitScript(([key,value])=>{
    if(!localStorage.getItem(key))localStorage.setItem(key,value);
    const now=new Date();
    const monday=new Date(Date.UTC(now.getFullYear(),now.getMonth(),now.getDate()-((now.getDay()+6)%7),12));
    localStorage.setItem("plushlife:weekly-kickoff-done:"+monday.toISOString().slice(0,10),"1");
  },[STORAGE_KEY,JSON.stringify(userSession())]);
  await keepRealtimeLocal(ctx);
  const writes=[],errors=[];
  await ctx.route("**/*",route=>{
    const req=route.request(),url=new URL(req.url());
    if(req.url().startsWith(origin))return route.continue();
    if(url.hostname!==SUPABASE_HOST)return route.abort();
    const owner=id===USER_ID?data:second;
    const send=(content,status=200)=>route.fulfill({status,contentType:"application/json",headers:{"access-control-allow-origin":"*"},body:JSON.stringify(content)});
    if(url.pathname==="/auth/v1/user")return send(userSession(id).user);
    if(url.pathname==="/auth/v1/token")return send(userSession(id));
    const table=url.pathname.split("/").at(-1);
    if(table==="daily_check_ins"&&req.method()==="GET"&&url.searchParams.get("check_date")?.startsWith("eq.")){
      const matching=owner.daily_check_ins.filter(row=>row.check_date===url.searchParams.get("check_date").slice(3));
      return send((req.headers().accept||"").includes("vnd.pgrst.object")?matching[0]||null:matching);
    }
    if(req.method()!=="OPTIONS"&&/POST|PATCH|DELETE/.test(req.method())) {
      writes.push({method:req.method(),table,body:req.postData()});
      if(table==="daily_progress"){
        const body=req.postDataJSON();
        const row=Array.isArray(body)?body[0]:body;
        const date=row.progress_date || url.searchParams.get("progress_date")?.slice(3);
        const before=owner.daily_progress.find(item=>item.progress_date===date);
        if(req.method()==="POST"&&before&&!url.searchParams.get("on_conflict"))return send({code:"23505",message:"Row exists"},409);
        if(req.method()==="PATCH"&&(!before || url.searchParams.get("updated_at")!=="eq."+before.updated_at ||
          url.searchParams.get("completed_keys")!=="eq."+JSON.stringify(before.completed_keys)))return send([]);
        const updated={...before,user_id:id,progress_date:date,...row};
        owner.daily_progress=owner.daily_progress.filter(item=>item.progress_date!==date).concat(updated);
        const single=(req.headers().accept||"").includes("vnd.pgrst.object");
        return send(single?updated:[updated],req.method()==="POST"?201:200);
      }
    }
    return answerSupabase(route,owner);
  });
  const p=await ctx.newPage();p.on("pageerror",error=>errors.push(error.message));p.setDefaultTimeout(9000);
  const load=async()=>{await p.goto(origin+"?view=today",{waitUntil:"load"});await check(p).waitFor();};
  const switchTo=async(owner)=>{
    id=owner;
    await p.evaluate(([key,s])=>localStorage.setItem(key,JSON.stringify(s)),[STORAGE_KEY,userSession(owner)]);
    await load();
    await p.getByRole("heading",{name:new RegExp(id===USER_ID?aliases.default:aliases.other)}).waitFor();
  };
  await load();
  return {p,ctx,writes,errors,data,savedCheck,date,load,switchTo};
}
const confirmed=async(data,date,expected)=>{
  for(let attempt=0;attempt<40;attempt++){
    const keys=data.daily_progress.find(row=>row.progress_date===date)?.completed_keys||[];
    if(expected.length===keys.length&&expected.every(key=>keys.includes(key)))return;
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  throw new Error("Expected completion was not persisted to the fixture");
};
const filtered=writes=>writes.filter(({table})=>["tracker_tasks","daily_progress","daily_check_ins","rest_days","tracker_personal_schedule","caregiver_links"].includes(table));
try{
  for(const width of [320,390,1240]){
    const {p,ctx,writes,errors,data,savedCheck,date,load,switchTo}=await open(width);
    const reveal=list(p).locator(":scope > summary");
    await b(next(p),"Done: "+label).waitFor();
    assert.equal(await list(p).evaluate(node=>node.open),false);
    await fit(p,reveal);await fit(p,b(check(p),"Options"));
    if(width<700)await verifyTabBar(p,4);
    await reveal.press("Enter");
    await p.locator(".pl-today-steps[open]").waitFor();
    assert.equal(await list(p).evaluate(node=>node.open),true);
    assert.equal(await next(p).count(),1,"opening steps never hides or duplicates the hero");
    const highlights=list(p).locator("li[data-list-next=true]");
    assert.equal(await highlights.count(),1);
    assert.match(await highlights.innerText(),/Brush my teeth.*Next up/s);
    assert.equal(await highlights.getByRole("button").count(),0,"Next up owns its only Done control; its list row is a marker");
    assert.equal(await list(p).getByRole("progressbar").count(),0);
    assert.equal(await list(p).getByRole("link").count(),0);
    await fit(p,b(next(p),"Done: "+label));
    assert.equal(await check(p).getByRole("button",{name:"Done: "+label,exact:true}).count(),1);
    const tiny=b(next(p),"Tiny version");
    await tiny.press("Enter");
    await highlights.getByText("Rinse your mouth",{exact:true}).waitFor();
    await shot(p,`steps-tiny-${width}`);
    assert.equal(filtered(writes).length,0);
    const dlg=await todayOptions(p);
    for(const name of ["2 min timer","Skip for now","Help me decide","Quiet view on this device"])await fit(p,b(dlg,name));
    await b(dlg,"Skip for now").press("Enter");
    await dlg.waitFor({state:"hidden"});
    assert.equal(await next(p).getByText(label,{exact:true}).count(),0);
    assert.equal(await highlights.count(),1);
    assert.equal(await b(list(p),"Done: "+label).count(),1,"rotating leaves the old recommendation in today's list");
    assert.equal(filtered(writes).length,0);
    // The default view choice lives at the bottom of the open steps list.
    await fit(p,b(list(p),"List + Next up"));
    await b(list(p),"List + Next up").press("Enter");
    assert.equal(await b(list(p),"List + Next up").getAttribute("aria-pressed"),"true");
    await shot(p,`today-options-${width}`);
    await reveal.click();assert.equal(await list(p).evaluate(node=>node.open),false,"a temporary collapse is allowed");
    await load();assert.equal(await list(p).evaluate(node=>node.open),true,"saved default overrides the previous temporary collapse");
    if(width===390){
      const dayTools=p.locator("details.pl-extra-today").first();
      await dayTools.locator("summary").first().click();
      assert.equal(await dayTools.getByRole("heading",{name:"Help me start",exact:true}).count(),0);
      await todayOptions(p);
      await b(dlg,"Help me decide").press("Enter");
      const guide=p.getByRole("dialog",{name:"Help me decide",exact:true});
      await guide.getByRole("button",{name:"Low energy",exact:true}).press("Enter");
      await guide.getByRole("button",{name:"Try two minutes",exact:true}).waitFor();
      await guide.getByRole("button",{name:"I started",exact:true}).press("Enter");
      await guide.getByText("Saved.",{exact:true}).waitFor();
      await guide.getByRole("button",{name:"Reschedule",exact:true}).press("Enter");
      await guide.getByText(/move to tomorrow \([A-Z][a-z]+/).waitFor();
      assert.doesNotMatch(await guide.innerText(),/OpenAI|20\d\d-[01]\d-[0-3]\d/);
      await guide.getByRole("button",{name:"Close",exact:true}).press("Enter");
    }
    await todayOptions(p);
    await b(dlg,"Quiet view on this device").press("Enter");
    await check(p).getByRole("heading",{name:"Quiet view",exact:true}).waitFor();
    assert.equal(await list(p).count(),0);
    assert.equal(await p.evaluate(()=>!!localStorage.getItem(Object.keys(localStorage).find(k=>k.endsWith(":rest-date")))),true);
    await shot(p,`rest-today-${width}`);
    await load();await check(p).getByRole("heading",{name:"Quiet view",exact:true}).waitFor();
    assert.equal(filtered(writes).length,0,"temporary rest has no writes of any planned or executed activity");
    if(width===390){
      await switchTo(USER_B);assert.equal(await list(p).evaluate(node=>node.open),false,"same-device second account does not pick up first account's default");
      assert.equal(await b(check(p),"Resume today").count(),0,"other account cannot inherit the Rest view");
      await switchTo(USER_ID);await b(check(p),"Resume today").waitFor();
    }
    await b(check(p),"Resume today").press("Enter");
    assert.equal(await list(p).evaluate(node=>node.open),true);
    await p.waitForFunction(()=>document.activeElement?.textContent==="Options");
    assert.equal(filtered(writes).length,0,"Resume doesn't change today's original check-in");
    assert.deepEqual(data.daily_check_ins[0],savedCheck);
    assert.deepEqual(data.daily_progress.at(-1).completed_keys,["tour-water"]);
    await b(next(p),"Done: "+label).press("Enter");
    const undo=b(check(p),"Undo completion: "+label);
    await undo.waitFor();
    await check(p).getByRole("status").filter({hasText:"Brush my teeth done. Nicely done."}).waitFor();
    assert.equal(await undo.evaluate(e=>e===document.activeElement),true,"focus moves to inline undo after keyboard completion");
    await check(p).getByRole("heading",{name:"Nice work",exact:true}).waitFor();
    assert.equal(await next(p).count(),0,"the next task does not jump under the same tap");
    const crossed=check(p).getByRole("list",{name:"Finished step",exact:true}).locator("s");
    assert.equal(await crossed.innerText(),label,"the just-finished step stays in the hero visibly crossed out");
    assert.equal(await crossed.evaluate(el=>getComputedStyle(el).textDecorationLine),"line-through");
    const future=check(p).getByRole("button",{name:"Done: Short walk outside",exact:true});
    assert.equal(await future.isDisabled(),true,"the next list row cannot be completed during the beat");
    assert.equal(await highlights.count(),0);
    await confirmed(data,date,["tour-water","tour-teeth"]);
    assert.equal(await crossed.count(),1,"the saved check-off doesn’t wait for the animation beat");
    await shot(p,`receipt-${width}`);
    if(width===390){
      await b(next(p),"Done: Short walk outside").waitFor();
      assert.match(await highlights.innerText(),/Short walk outside.*Next up/s);
    }else{
      await check(p).getByRole("heading",{name:/day complete/i}).waitFor();
      assert.equal(await next(p).count(),0,"the soft quota does not start a new task");
    }
    await check(p).getByRole("status").filter({hasText:"Brush my teeth done. Nicely done."}).waitFor();
    assert.equal(await crossed.count(),0,"the crossed-out hero moves on after one beat");
    assert.equal(await undo.evaluate(e=>e===document.activeElement),true,"Undo keeps keyboard focus when the next task appears");
    assert.equal(await p.locator(".pl-badge-toast,#plushlife-growth-toast,#plushlife-mascot-reaction").count(),0);
    await undo.press("Enter");
    await b(next(p),"Done: "+label).waitFor();
    await confirmed(data,date,["tour-water"]);
    if(width===390){
      await b(next(p),"Tiny version").tap();
      await b(next(p),"Done: "+label).tap();
      await crossed.waitFor();
      assert.equal(await crossed.innerText(),"Rinse your mouth","show the Tiny text that was actually checked off");
      await undo.press("Enter");
      await crossed.waitFor({state:"hidden"});
      await b(next(p),"Done: "+label).waitFor();
      await confirmed(data,date,["tour-water"]);
      await p.waitForTimeout(460);
      await b(next(p),"Done: "+label).tap();
      await b(next(p),"Done: Short walk outside").waitFor();
      await b(next(p),"Done: Short walk outside").tap();
      await check(p).getByRole("heading",{name:"Nice work",exact:true}).waitFor();
      await check(p).getByRole("heading",{name:/day complete|Today · all done/i}).waitFor();
      assert.equal(await next(p).count(),0,"the final check-off does not suggest a finished task");
      await b(check(p),"Undo completion: Short walk outside").waitFor();
      await confirmed(data,date,["tour-water","tour-teeth","tour-walk"]);
      await load();
      await check(p).getByRole("heading",{name:"Today · all done",exact:true}).waitFor();
    }
    assert.equal(filtered(writes).some(row=>row.table==="tracker_tasks"||row.table==="rest_days"||row.table==="daily_check_ins"),false);
    assert.deepEqual(errors,[]);
    await ctx.close();
    console.log(width+"px: separate hero and list, keyboard disclosure, matching Tiny/highlight, quiet receipt, and account-default reload. Rest didn't edit tasks, progress or schedules.");
  }
  for(const settings of [{serverRest:true},{rangeRest:true}]){
    const {p,ctx,writes,errors}=await open(390,settings);
    await check(p).getByRole("heading",{name:"Today is for rest",exact:true}).waitFor();
    const options=await todayOptions(p);
    assert.equal(await b(options,"Resume today").count(),0);
    assert.equal(await b(options,"Quiet view on this device").count(),0);
    await options.getByText("Today is a saved Rest day.",{exact:false}).waitFor();
    assert.equal(filtered(writes).length,0);assert.deepEqual(errors,[]);
    await ctx.close();
  }
  console.log("Legacy saved Rest stays untouched and distinct from the reversible Today view.");
  {
    // The old guard relied on a shell marker. Exercise the unmarked listener
    // path using fake completion events and no authenticated provider writes.
    const {p,ctx,writes,errors}=await open(390);
    const before=filtered(writes).length;
    assert.equal(await p.evaluate(()=>!!window.PlushLifeGrowthLoop && !!window.PlushLifeExperiencePolish),true);
    await p.evaluate(()=>{
      document.querySelectorAll("[data-toybox-home]").forEach(node=>node.removeAttribute("data-toybox-home"));
      window.dispatchEvent(new CustomEvent("plushlife:task-completion-feedback",{detail:{completed:true,label:"One synthetic check"}}));
      window.dispatchEvent(new CustomEvent("plushlife:task-completion-feedback",{detail:{completed:true,label:"Another synthetic check"}}));
    });
    await p.waitForTimeout(500);
    assert.equal(await p.locator("#plushlife-growth-toast,#plushlife-mascot-reaction").count(),0);
    assert.equal(filtered(writes).length,before);
    assert.deepEqual(errors,[]);
    await ctx.close();
  }
}finally{await browser.close();server.closeAllConnections();server.close();}
