import {expandToday} from "./today-options-fixture.mjs";
// Test the built web/Android payload through its real Today entry point.
// Auth, private records, and outbound requests below are synthetic and local.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { FIRST_MINUTE_TASK, FIRST_MINUTE_ROUTINE, FIRST_WIN_EVENT } from "../src/first-minute.mjs";
import { answerSupabase, fixtures, keepRealtimeLocal, session, serveWww, STORAGE_KEY, SUPABASE_HOST, USER_ID } from "./screen-tour.mjs";

const USER_B="00000000-0000-4000-8000-000000000002";
const wait=async (fn,description)=>{
  for(let n=0;n<100;n++){if(await fn())return;await new Promise(r=>setTimeout(r,75));}
  throw Error("Timed out: "+description);
};
function account(owner,{fresh=true,prefs={},tasks=[],guardian=[]}={}){
  const fake=session();
  fake.user={...fake.user,id:owner,email:owner===USER_ID?"new-cozy@example.invalid":"returning-cozy@example.invalid",
    created_at:fresh?new Date(Date.now()-5000).toISOString():fake.user.created_at};
  const parts=fake.access_token.split(".");
  parts[1]=Buffer.from(JSON.stringify({...JSON.parse(Buffer.from(parts[1],"base64url")),
    sub:owner,email:fake.user.email})).toString("base64url");
  fake.access_token=parts.join(".");
  const data=fixtures({onboarding_complete:!fresh,...prefs});
  const day=data.daily_progress.at(-1).progress_date;
  for(const key of ["app_preferences","tracker_profiles","daily_progress","tracker_tasks","daily_check_ins"]) {
    data[key]=data[key].map(row=>({...row,user_id:owner}));
  }
  if(fresh){
    data.tracker_tasks=tasks;
    data.tracker_profiles[0].display_name="";
    data.daily_progress=[{user_id:owner,progress_date:day,completed_keys:[],updated_at:new Date().toISOString()}];
    data.daily_check_ins=[];
  }
  data.caregiver_links=guardian;
  return {owner,day,data,fake,writes:[],lostTask:false,denyTaskRead:false,failPrefs:false};
}
async function device(browser,base,first,{desktop=false,width=390,reducedMotion="no-preference",second}={}){
  const context=await browser.newContext({viewport:desktop?{width:1240,height:900}:{width,height:844},
    isMobile:!desktop,hasTouch:!desktop,reducedMotion,serviceWorkers:"block"});
  const accounts=Object.fromEntries([first,second].filter(Boolean).map(value=>[value.owner,value]));
  await context.addInitScript(({start,all,tokenKey,eventName})=>{
    const owner=sessionStorage.getItem("first-minute-test-owner")||start;
    localStorage.setItem(tokenKey,JSON.stringify(all[owner]));
    const now=new Date();
    localStorage.setItem("plushlife:daily-reflection-journal-saved:"+owner+":"+new Date(Date.UTC(now.getFullYear(),now.getMonth(),now.getDate(),12)).toISOString().slice(0,10),"saved");
    const monday=new Date(Date.UTC(now.getFullYear(),now.getMonth(),now.getDate()-((now.getDay()+6)%7),12));
    localStorage.setItem("plushlife:weekly-kickoff-done:"+monday.toISOString().slice(0,10),"1");
    Object.defineProperty(Navigator.prototype,"onLine",{get:()=>sessionStorage.getItem("first-minute-test-offline")!=="1",configurable:true});
    const old=Storage.prototype.setItem;
    Storage.prototype.setItem=function(key,value){
      if(window.failProgress && key.startsWith("plushlist-intent-v2-"))throw Error("synthetic unwritable progress");
      return old.apply(this,arguments);
    };
    window.setFixtureOnline=online=>{
      sessionStorage.setItem("first-minute-test-offline",online?"0":"1");
      window.dispatchEvent(new Event(online?"online":"offline"));
    };
    window.testFirstWins=[];
    window.testBounces=0;
    window.testChimes=0;
    window.AudioContext=class {
      constructor(){window.testChimes++;this.currentTime=0;this.destination={};}
      createGain(){return {connect:()=>{},gain:{setValueAtTime:()=>{},exponentialRampToValueAtTime:()=>{}}};}
      createOscillator(){return {frequency:{},connect:()=>{},start:()=>{},stop:()=>{}};}
      close(){return Promise.resolve();}
    };
    document.addEventListener("animationstart",event=>{if(event.animationName==="lp-first-win")window.testBounces++;},true);
    window.addEventListener(eventName,event=>{
      window.testFirstWins.push({owner:event.detail.owner,date:event.detail.date,
        durable:Object.keys(localStorage).some(k=>k.startsWith("plushlist-intent-v2-"+owner+":"))});
    });
  },{start:first.owner,all:Object.fromEntries(Object.entries(accounts).map(([id,{fake}])=>[id,fake])),tokenKey:STORAGE_KEY,eventName:FIRST_WIN_EVENT});
  await keepRealtimeLocal(context);
  await context.route("**/*",async route=>{
    const req=route.request(), url=new URL(req.url()), method=req.method(), table=url.pathname.split("/").at(-1);
    if (req.url().startsWith(base)) return route.continue();
    if (url.hostname!==SUPABASE_HOST) return route.abort();
    const token=req.headers().authorization?.split(" ")[1];
    let subject=first.owner;
    if (token?.split(".")[2]==="tour")subject=JSON.parse(Buffer.from(token.split(".")[1],"base64url")).sub;
    const state=accounts[subject];
    assert.ok(state,"fixture must never see an unexpected account id");
    const {owner,data,fake}=state;
    const send=(value,status=200)=>route.fulfill({status,contentType:"application/json",headers:{"access-control-allow-origin":"*"},body:JSON.stringify(value)});
    if(method==="OPTIONS") return answerSupabase(route,data);
    if(url.pathname.startsWith("/auth/v1/user")) return send(fake.user);
    if(url.pathname.startsWith("/auth/v1/token")) return send(fake);
    if(!url.pathname.startsWith("/rest/v1/")||url.pathname.startsWith("/rest/v1/rpc/")) return answerSupabase(route,data);
    const filterKey=url.searchParams.get("task_key")?.slice(3);
    if(method==="GET"){
      if(table==="tracker_tasks"&&filterKey){
        assert.equal(url.searchParams.get("user_id"),"eq."+owner);
        if(state.denyTaskRead)return send({message:"Synthetic read lost"},403);
        return answerSupabase(route,{...data,tracker_tasks:data.tracker_tasks.filter(row=>row.task_key===filterKey && row.user_id===owner)});
      }
      return answerSupabase(route,data);
    }
    if(table==="rest_days" && method==="DELETE")return send([]);
    const record=req.postDataJSON();
    if(table==="daily_check_ins" && method==="POST"){
      assert.equal(record.user_id,owner);
      state.writes.push({table,rows:[record]});
      data.daily_check_ins=[record];
      return send([record],201);
    }
    const rows=[record].flat();
    if (["tracker_tasks","tracker_profiles","app_preferences","tracker_progress","onboarding_events","caregiver_links"].includes(table)) {
      for(const row of rows)assert.equal(row.user_id||row.owner_user_id,owner);
      state.writes.push({table,rows});
      if(table==="tracker_tasks"&&method==="POST") {
        if(rows.some(row=>data.tracker_tasks.some(prev=>prev.task_key===row.task_key)))return send({code:"23505",message:"Duplicate"},409);
        data.tracker_tasks.push(...rows);
        if(state.lostTask){state.lostTask=false;return send({message:"Synthetic response lost after commit"},403);}
      }
      if(table==="tracker_profiles"&&method==="POST")data.tracker_profiles=[...rows];
      if(table==="app_preferences"&&method==="POST") {
        if(state.failPrefs && rows[0].onboarding_complete)return send({message:"Synthetic preferences failure"},403);
        data.app_preferences=[{...data.app_preferences[0],...rows[0]}];
      }
      if(table==="tracker_progress"&&method==="POST"){
        data.tracker_progress=[...(data.tracker_progress||[]).filter(prev=>!rows.some(row=>row.task_key===prev.task_key)),...rows];
      }
      return answerSupabase(route,data);
    }
    if(table==="user_achievements" && method==="POST"){
      assert.equal(rows[0].user_id,owner);
      data.user_achievements=[rows[0]];
      state.writes.push({table,rows});
      return answerSupabase(route,data);
    }
    if(table!=="daily_progress" || !["POST","PATCH"].includes(method))return answerSupabase(route,data);
    const date=record.progress_date||url.searchParams.get("progress_date")?.slice(3);
    assert.equal(record.user_id||url.searchParams.get("user_id")?.slice(3),owner);
    const prior=data.daily_progress.find(row=>row.progress_date===date);
    if(method==="POST"&&prior)return send({code:"23505",message:"Duplicate"},409);
    if(method==="PATCH"&&(!prior||url.searchParams.get("updated_at")!=="eq."+prior.updated_at||
      url.searchParams.get("completed_keys")!=="eq."+JSON.stringify(prior.completed_keys)))return send([]);
    const row={user_id:owner,progress_date:date,updated_at:new Date().toISOString(),...record};
    data.daily_progress=data.daily_progress.filter(prev=>prev.progress_date!==date).concat(row);
    state.writes.push({table,rows:[row]});
    return send([row],method==="POST"?201:200);
  });
  const p=await context.newPage(),errors=[];
  p.setDefaultTimeout(14000);
  p.on("pageerror",error=>errors.push(error.message));
  await p.goto(base+"?view=today");
  const shell=desktop?p.locator(".pl-desktop-navigation"):p.getByRole("navigation",{name:"Main navigation"});
  await shell.waitFor();
  return {p,context,shell,close:async()=>{await context.close();assert.deepEqual(errors,[]);}};
}
const welcome=p=>p.getByRole("dialog",{name:"Start with one small step"});
const oneStep=w=>w.getByRole("button",{name:"Start with one step instead",exact:true}).click();
const step=(p,action,label)=>p.getByRole("button",{name:action+": "+label,exact:true});
const guardian=p=>p.getByRole("complementary",{name:"Optional Guardian support"});
const plush=p=>p.locator(".pl-storybook-mascot .lp-character");
const wins=p=>p.evaluate(()=>window.testFirstWins);
const dayKeys=({data,day})=>data.daily_progress.find(row=>row.progress_date===day)?.completed_keys||[];
const safeWrites=({writes})=>writes.filter(w=>["onboarding_events","caregiver_links"].includes(w.table));
const visit=p=>p.getByRole("dialog",{name:"How would you like to start?"});
async function checklist(p){
  await visit(p).or(p.getByRole("region",{name:"Today's checklist"})).first().waitFor();
  if(await visit(p).isVisible())await visit(p).getByRole("button",{name:"Skip to Today",exact:true}).click();
  await p.getByRole("region",{name:"Today's checklist"}).waitFor();
  await plush(p).waitFor();
  // The warm-cache render is not evidence that a remote baseline has loaded.
  await p.locator(".pl-companion-sync").waitFor({state:"hidden"});
}
export async function firstMinuteTour(browser,base,output){
  if(output)fs.mkdirSync(output,{recursive:true});
  const shot=(p,name)=>output?p.screenshot({path:path.join(output,name+".png")}):null;
  if(process.env.PLUSH_FIRST_VISIT_ONLY!=="1"){
  {
    const a=account(USER_ID,{prefs:{quiet_start:"00:00",quiet_end:"00:00"}}), b=account(USER_B,{fresh:false}),d=await device(browser,base,a,{second:b});
    try {
      const {p}=d, w=welcome(p), name="Drink some water";
      await w.waitFor();
      assert.equal(await w.getByRole("textbox").count(),0,"starter routine needs no typing");
      const theme=await w.evaluate(el=>({backdrop:getComputedStyle(el).backgroundImage,
        button:getComputedStyle(el.querySelector('button[type=submit]')).backgroundColor,width:el.clientWidth,view:innerWidth}));
      assert.match(theme.backdrop,/radial-gradient/,"the actual setup paints an opaque Toybox background, not the generic dimmed dialog");
      assert.equal(theme.button,"rgb(69, 86, 47)");
      assert.equal(theme.width,theme.view);
      assert.equal(await w.getByRole("button").count(),3);
      assert.equal(await guardian(p).count(),0);
      const skip=w.getByRole("button",{name:"Skip for now",exact:true});
      const sensorySummary=w.locator("summary").filter({hasText:"Sensory settings"});
      await p.setViewportSize({width:320,height:568});
      await w.locator("form").evaluate(el=>{el.style.zoom="1.25";el.scrollTop=0;});
      const bounds=await skip.boundingBox();
      assert.ok(bounds&&bounds.y>=0&&bounds.y+bounds.height<=260,"Skip is near the top on a narrow viewport with larger type");
      await shot(p,"first-minute-skip-large-text-320");
      await skip.focus();
      await p.keyboard.press("Tab");
      assert.ok(await sensorySummary.evaluate(el=>el===document.activeElement));
      await p.keyboard.press("Shift+Tab");
      assert.ok(await skip.evaluate(el=>el===document.activeElement));
      await w.locator("form").evaluate(el=>{el.style.zoom="";});
      await p.setViewportSize({width:390,height:844});
      await shot(p,"first-minute-starter-routine");
      await oneStep(w);
      assert.equal(await w.getByRole("textbox").count(),2);
      await w.getByRole("button",{name:"Task",exact:true}).focus();
      await p.keyboard.press("Tab");
      assert.ok(await w.getByRole("button",{name:"Build a habit",exact:true}).evaluate(el=>el===document.activeElement));
      await p.keyboard.press("Tab");
      assert.ok(await w.getByRole("button",{name:"Cut back",exact:true}).evaluate(el=>el===document.activeElement));
      await p.keyboard.press("Tab");
      assert.ok(await w.getByRole("textbox",{name:"Your first step"}).evaluate(el=>el===document.activeElement));
      await shot(p,"first-minute-setup");
      await w.getByRole("textbox",{name:"Your first step",exact:true}).fill(name);
      await w.getByRole("textbox",{name:"Tiny version (optional)",exact:true}).fill("Take one sip");
      await w.getByRole("button",{name:"Add to Today",exact:true}).click();
      await w.waitFor({state:"hidden"});
      await checklist(p);
      const intention=p.getByRole("button",{name:/This week.*Write my intention/i});
      await intention.waitFor();
      assert.ok(await intention.evaluate(button=>{
        const checklist=document.querySelector(".pl-storybook-today");
        return !!checklist && !!(checklist.compareDocumentPosition(button)&Node.DOCUMENT_POSITION_FOLLOWING)
          && checklist.getBoundingClientRect().top<button.getBoundingClientRect().top;
      }),"Next up comes before the optional intention visually and in keyboard order");
      await intention.click();
      await p.getByRole("textbox",{name:"Weekly intention",exact:true}).waitFor();
      await p.getByRole("button",{name:"Close weekly check-in",exact:true}).click();
      await p.getByRole("textbox",{name:"Weekly intention",exact:true}).waitFor({state:"hidden"});
      assert.equal(a.data.tracker_tasks.length,1);
      assert.equal(a.data.tracker_tasks[0].task_key,FIRST_MINUTE_TASK);
      assert.equal(a.data.tracker_tasks[0].schedule_type,"once");
      assert.equal(a.data.tracker_tasks[0].one_time_date,a.day);
      assert.equal(a.data.tracker_tasks[0].tiny_label,"Take one sip");
      assert.deepEqual(dayKeys(a),[]);
      assert.equal(await guardian(p).count(),0);
      await step(p,"Done",name).click();
      await p.locator(".pl-storybook-mascot [data-mood=first-win]").waitFor();
      assert.equal(await guardian(p).count(),0,"a saved win does not show a Guardian promotion");
      assert.deepEqual(await wins(p),[{owner:a.owner,date:a.day,durable:true}]);
      await wait(()=>dayKeys(a).includes(FIRST_MINUTE_TASK),"today's persisted starter completion");
      await wait(()=>p.evaluate(()=>window.testBounces===1),"precisely one bounce");
      await shot(p,"first-minute-win");
      await p.locator(".pl-storybook-mascot [data-mood=first-win]").waitFor({state:"hidden"});
      await wait(()=>a.data.user_achievements?.[0]?.last_celebrated_date===a.day,"ordinary completed-day acknowledgement stays saved");
      await p.getByText("+30 from today’s activities · View details",{exact:true}).waitFor();
      assert.equal(await p.locator("#day-complete-title,.celebration-confetti,#plushlife-growth-toast,#plushlife-mascot-reaction.is-visible").count(),0,
        "the inline pose replaces the big day panel, confetti, and both legacy toasts");
      assert.equal(await p.evaluate(()=>window.testChimes),0,"the first inline pose does not trigger the separate full-day or badge chime");
      assert.equal(await plush(p).getAttribute("data-mood")==="happy",false,"bounce settles instead of replaying");
      assert.equal(await plush(p).getAttribute("data-still"),"yes");
      assert.equal(await plush(p).evaluate(el=>getComputedStyle(el.querySelector(".lp-paw")).animationName),"none",
        "the neutral landing must not trigger an extra greeting wave");
      await d.shell.getByRole("button",{name:"Care",exact:true}).click();
      await p.getByRole("region",{name:"Guardian support"}).getByRole("button",{name:"Open Guardian",exact:true}).click();
      await p.getByRole("button",{name:"Invite someone",exact:true}).click();
      await p.getByRole("textbox",{name:"Guardian email address",exact:true}).fill("person@example.invalid");
      await p.getByRole("button",{name:"Review invitation",exact:true}).click();
      await p.getByText("Pending until they accept",{exact:true}).waitFor();
      assert.ok(await p.getByText(/doesn’t share your tracker activity/).isVisible());
      assert.equal(safeWrites(a).length,0,"Exploring never sends anything or adds tracking");
      await d.shell.getByRole("button",{name:"Today",exact:true}).click();
      await checklist(p);
      assert.equal(await guardian(p).count(),0,"choosing to explore dismisses the optional offer");
      const undo=step(p,"Undo",name);
      if(!await undo.isVisible())await expandToday(p);
      await undo.click();
      await wait(()=>!dayKeys(a).includes(FIRST_MINUTE_TASK),"explicit Undo is saved");
      await p.waitForTimeout(480);
      await step(p,"Done",name).click();
      await wait(()=>dayKeys(a).includes(FIRST_MINUTE_TASK),"re-check is saved normally");
      assert.equal((await wins(p)).length,1,"Undo and re-check does not replay the first win");
      await p.getByText("+30 from today’s activities · View details",{exact:true}).waitFor();
      await p.reload();
      await checklist(p);
      assert.deepEqual(await wins(p),[]);
      assert.equal(await guardian(p).count(),0);
      await p.evaluate(owner=>sessionStorage.setItem("first-minute-test-owner",owner),USER_B);
      await p.reload();
      await checklist(p);
      assert.equal(await welcome(p).count(),0);
      assert.equal(await p.getByText(name,{exact:true}).count(),0);
      assert.deepEqual(await wins(p),[]);
      assert.ok(dayKeys(b).includes("tour-water"),"the returning account retains its saved progress");
      assert.equal(safeWrites(a).length+safeWrites(b).length,0);
    } finally {await d.close();}
  }
  for(const [button,kind] of [["Build a habit","build"],["Cut back","reduce"]]){
    const a=account(USER_ID),d=await device(browser,base,a,{width:kind==="reduce"?320:390});
    try {
      const w=welcome(d.p);
      await oneStep(w);
      const choice=w.getByRole("button",{name:button,exact:true});
      const field=w.getByRole("textbox",{name:"Your first step",exact:true});
      await choice.click();
      assert.equal(await choice.getAttribute("aria-pressed"),"true");
      await w.getByText("Repeats daily. Change it any time in Plan.",{exact:true}).waitFor();
      if(kind==="reduce"){
        assert.equal(await field.inputValue(),"Drink less soda");
        await field.fill("Fewer late coffees");
        await w.getByRole("button",{name:"Task",exact:true}).click();
        assert.equal(await field.inputValue(),"Fewer late coffees","changing kind preserves edited text");
        await choice.click();
        await w.getByRole("textbox",{name:"Tiny version (optional)",exact:true}).fill("Swap one coffee for water");
      }
      await w.getByRole("button",{name:"Add to Today",exact:true}).click();
      await w.waitFor({state:"hidden"});
      await checklist(d.p);
      const [row]=a.data.tracker_tasks;
      assert.equal(row.detail,`[[plushlist-habit:${kind}]]`);
      assert.equal(row.day_id,"daily");
      assert.equal(row.schedule_type,"weekly");
      assert.equal(row.one_time_date,null);
      assert.ok(!row.reminder_time,"no reminder unless a user separately adds one");
      if(kind==="reduce"){
        assert.equal(row.task,"Fewer late coffees");
        assert.equal(row.tiny_label,"Swap one coffee for water");
        await step(d.p,"Done",row.task).waitFor();
        assert.equal(await d.p.locator("[data-focused-step]").getAttribute("data-habit-kind"),"reduce");
      }
    } finally {await d.close();}
  }
  {
    const a=account(USER_ID),d=await device(browser,base,a,{desktop:true,reducedMotion:"reduce"});
    try {
      const {p}=d,w=welcome(p);
      await oneStep(w);
      await w.getByRole("button",{name:"Add to Today",exact:true}).click();
      await w.waitFor({state:"hidden"});
      await p.reload();
      await checklist(p);
      assert.deepEqual(await wins(p),[],"opening Today after setup is not a fictional check-off");
      await p.evaluate(()=>{window.failProgress=true;});
      await step(p,"Done","Drink a glass of water").click();
      assert.deepEqual(await wins(p),[],"do not cheer a check that couldn’t save to the device");
      assert.equal(await guardian(p).count(),0);
      await p.reload();
      await checklist(p);
      await step(p,"Done","Drink a glass of water").click();
      await p.locator(".pl-storybook-mascot [data-mood=first-win]").waitFor();
      const motion=await plush(p).evaluate(el=>getComputedStyle(el.querySelector(".lp-body")).animationName);
      assert.equal(motion,"none","reduced motion keeps the happy pose but removes the bounce");
      assert.equal(await p.evaluate(()=>window.testBounces),0);
      assert.equal(await guardian(p).count(),0);
      assert.equal((await wins(p)).length,1);
      await shot(p,"first-minute-reduced-motion");
      await wait(()=>dayKeys(a).includes(FIRST_MINUTE_TASK),"desktop starter synced");
      assert.equal(safeWrites(a).length,0);
    } finally {await d.close();}
  }
  {
    const a=account(USER_ID),d=await device(browser,base,a,{width:320});
    try {
      const w=welcome(d.p);
      const sensory=w.locator("summary").filter({hasText:"Sensory settings"});
      await sensory.press("Enter");
      await w.getByRole("checkbox",{name:"Reduce animation"}).check();
      await w.getByRole("checkbox",{name:"Higher contrast"}).check();
      await w.getByLabel("Quiet hours start").fill("22:45");
      await w.getByLabel("Quiet hours end").fill("06:15");
      assert.equal(a.writes.filter(x=>x.table==="app_preferences").length,0,"optional choices don't write mid-setup");
      assert.ok(await w.evaluate(el=>el.scrollWidth<=el.clientWidth),"expanded controls fit the smallest phone");
      await shot(d.p,"first-minute-sensory-settings");
      await w.getByRole("button",{name:"Skip for now",exact:true}).click();
      await welcome(d.p).waitFor({state:"hidden"});
      await checklist(d.p);
      assert.equal(a.data.tracker_tasks.length,0);
      assert.ok(!a.writes.some(row=>row.table==="tracker_tasks"),"skip never writes a task");
      const saved=a.data.app_preferences[0];
      assert.deepEqual([saved.reduced_motion,saved.high_contrast,saved.quiet_start,saved.quiet_end], [true,true,"22:45","06:15"]);
      assert.equal(saved.notifications_enabled,false,"saving sensory preferences does not opt into reminders");
      const sensoryWrite=a.writes.filter(x=>x.table==="app_preferences").at(-1);
      assert.ok(sensoryWrite?.rows?.[0] && !Object.hasOwn(sensoryWrite.rows[0],"notifications_enabled"), "sensory setup sends no notification preference patch");
      await d.p.reload();
      await checklist(d.p);
      assert.equal(await welcome(d.p).count(),0);
      assert.equal(await guardian(d.p).count(),0);
      assert.equal(safeWrites(a).length,0);
    } finally {await d.close();}
  }
  {
    const a=account(USER_ID),d=await device(browser,base,a);
    try {
      const w=welcome(d.p);
      await oneStep(w);
      a.lostTask=true;
      a.denyTaskRead=true;
      await w.getByRole("textbox",{name:"Your first step",exact:true}).fill("A real saved step");
      await w.getByRole("button",{name:"Add to Today",exact:true}).click();
      await w.getByText(/couldn’t check if your step saved/i).waitFor();
      assert.equal(a.data.tracker_tasks.length,1);
      await w.getByRole("button",{name:"Skip for now",exact:true}).click();
      await w.getByText(/couldn’t check if your step saved/i).waitFor();
      assert.equal(a.data.app_preferences[0].onboarding_complete,false);
      a.denyTaskRead=false;
      a.failPrefs=true;
      await w.getByRole("textbox",{name:"Your first step",exact:true}).fill("This retry cannot replace the saved step");
      await w.getByRole("button",{name:"Add to Today",exact:true}).click();
      await w.getByText(/your first step was already saved/i).waitFor();
      await w.getByRole("button",{name:"Go to Today",exact:true}).click();
      await w.getByText(/settings couldn’t be saved yet|settings couldn't be saved yet/i).waitFor();
      a.failPrefs=false;
      await d.p.reload();
      await w.getByText("A real saved step",{exact:true}).waitFor();
      await w.getByRole("button",{name:"Go to Today",exact:true}).click();
      await w.waitFor({state:"hidden"});
      await checklist(d.p);
      assert.equal(a.data.tracker_tasks.length,1,"reload or duplicate response cannot create a second starter");
      assert.equal(a.data.tracker_tasks[0].task,"A real saved step");
      await d.p.evaluate(()=>window.setFixtureOnline(false));
      await step(d.p,"Done","A real saved step").click();
      await d.p.getByRole("button",{name:"Undo completion: A real saved step",exact:true}).waitFor();
      assert.deepEqual(await wins(d.p),[],"an offline check does not play a pending animation");
      await d.p.evaluate(()=>window.setFixtureOnline(true));
      await wait(()=>dayKeys(a).includes(FIRST_MINUTE_TASK),"the offline starter completion syncs later");
      assert.deepEqual(await wins(d.p),[],"reconnect does not re-play any pose");
      assert.equal(await guardian(d.p).count(),0);
      assert.equal(safeWrites(a).length,0);
    } finally {await d.close();}
  }
  {
    const a=account(USER_ID),d=await device(browser,base,a,{width:320});
    try {
      const {p}=d,w=welcome(p);
      await w.waitFor();
      const routine=w.getByRole("list",{name:"Starter routine",exact:true});
      assert.deepEqual(await routine.locator("strong").allTextContents(),FIRST_MINUTE_ROUTINE.map(item=>item.title));
      assert.ok(await w.evaluate(el=>el.scrollWidth<=el.clientWidth));
      assert.equal(a.writes.filter(write=>write.table==="tracker_tasks").length,0);
      a.lostTask=true;
      a.failPrefs=true;
      await w.getByRole("button",{name:"Use this routine",exact:true}).click();
      await w.getByText(/settings couldn’t be saved yet|settings couldn't be saved yet/i).waitFor();
      assert.deepEqual(a.data.tracker_tasks.map(row=>row.task_key),FIRST_MINUTE_ROUTINE.map(item=>item.key));
      assert.deepEqual(a.data.tracker_tasks.map(row=>row.section),["Morning","Care","Evening"]);
      assert.ok(a.data.tracker_tasks.every(row=>row.day_id==="daily"&&row.schedule_type==="weekly"&&
        row.one_time_date===null&&!row.reminder_time&&row.detail==="[[plushlist-habit:build]]"));
      assert.equal(a.writes.filter(write=>write.table==="tracker_tasks").length,1,"one atomic batch");
      a.failPrefs=false;
      await p.reload();
      await w.getByText(/Your starter routine is saved/).waitFor();
      await w.getByRole("button",{name:"Go to Today",exact:true}).click();
      await w.waitFor({state:"hidden"});
      await checklist(p);
      const first=FIRST_MINUTE_ROUTINE[0];
      const target=step(p,"Done",first.title);
      if(!await target.isVisible())await expandToday(p);
      await target.click();
      await wait(async()=> (await wins(p)).length===1,"one plush cheer for the first of three steps");
      await wait(()=>dayKeys(a).includes(FIRST_MINUTE_TASK),"routine checkmark saved");
      await p.reload();
      await checklist(p);
      assert.equal(await welcome(p).count(),0);
      assert.equal(a.writes.filter(write=>write.table==="tracker_tasks").length,1);
      assert.equal(a.data.app_preferences[0].notifications_enabled,false);
      assert.deepEqual(await wins(p),[],"reopening never replays a first cheer");
    } finally {await d.close();}
  }
  {
    const invited=account(USER_ID,{guardian:[{id:1,owner_user_id:USER_B,caregiver_email:"new-cozy@example.invalid",
      active:true,accepted_at:null,label:"Guardian",created_at:new Date().toISOString()}]});
    const d=await device(browser,base,invited);
    try {
      const old=d.p.getByRole("dialog",{name:"Let’s start small."});
      await old.waitFor();
      assert.equal(await welcome(d.p).count(),0);
      await old.getByRole("button",{name:/Here to support someone\? Guardian invitations/}).click();
      await old.getByPlaceholder("Your name or nickname").fill("Fixture Guardian");
      await old.getByRole("button",{name:"Open Guardian invitations",exact:true}).click();
      await old.waitFor({state:"hidden"});
      await d.p.getByRole("button",{name:"Accept invitation",exact:true}).waitFor();
      assert.equal(invited.data.tracker_tasks.length,0,"an inbound invite needs no personal task");
      assert.deepEqual(dayKeys(invited),[]);
      assert.equal(invited.writes.some(w=>w.table==="caregiver_links"),false,"reviewing does not send or accept an invite");
    } finally {await d.close();}
  }
  }
  for(const choice of ["soft","reset","skip"]){
    const a=account(USER_ID),d=await device(browser,base,a,{width:320,reducedMotion:"reduce"});
    try{
      const {p}=d,w=welcome(p);
      await w.getByRole("button",{name:"Skip for now",exact:true}).click();
      const first=visit(p);
      await first.waitFor();
      await p.setViewportSize({width:320,height:290});
      // Let the mobile visual viewport and native dialog settle after rotation.
      await first.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
      const box=await first.evaluate(el=>({scroll:el.scrollWidth,width:el.clientWidth,bottom:el.getBoundingClientRect().bottom,height:innerHeight}));
      assert.ok(box.scroll<=box.width&&box.bottom<=box.height,JSON.stringify(box));
      assert.equal(await p.evaluate(()=>document.querySelectorAll("dialog[open]").length),1);
      if(choice==="soft"){
        await first.getByRole("button",{name:"Try a Soft Day",exact:true}).click();
        await first.waitFor({state:"hidden"});
        assert.equal(a.data.daily_check_ins[0].day_type,"soft");
      }else if(choice==="reset"){
        await p.clock.install();
        await first.getByRole("button",{name:"Try a 60-second Reset",exact:true}).click();
        const reset=p.getByRole("dialog",{name:"60-second Reset"});
        await reset.waitFor();
        await p.clock.fastForward(61000);
        await reset.getByRole("status").filter({hasText:"Reset complete"}).waitFor();
        await reset.getByRole("button",{name:"Go to Today",exact:true}).click();
        assert.equal(a.writes.some(w=>w.table==="daily_check_ins"),false);
      }else {
        await p.keyboard.press("Escape");
        await first.waitFor({state:"hidden"});
      }
      assert.equal(a.writes.some(w=>w.table==="tracker_tasks"),false);
      await p.reload();
      await checklist(p);
      assert.equal(await first.count(),0);
      assert.deepEqual(await wins(p),[]);
    }finally{await d.close();}
  }
  console.log("First-visit Soft Day, Reset, Escape, and reload passed.");
  if(process.env.PLUSH_FIRST_VISIT_ONLY!=="1")console.log("First minute passed: real setup, skip, retries, lost acknowledgements, no duplicate starter, durable first check, Undo/reconnect/reload, Guardian privacy, and synthetic phone/desktop motion and account isolation.");
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const server=await serveWww(),browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  try {await firstMinuteTour(browser,"http://127.0.0.1:"+server.address().port+"/",process.argv[3]);}
  finally {await browser.close();server.close();}
}
