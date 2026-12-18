// Real app + native dialog, synthetic accounts and owner-scoped local HTTP only.
// Usage: node scripts/monday-week-tour.mjs www [screen output]
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { answerSupabase, fixtures, keepRealtimeLocal, session, serveWww, STORAGE_KEY, SUPABASE_HOST, USER_ID } from "./screen-tour.mjs";
const B="00000000-0000-4000-8000-000000000004";
const PRIOR="2026-12-07", CURRENT="2026-12-14", MON="2026-12-14T09:00:00-06:00";
const names={week:"Your week with Plush",look:"Look back on last week",write:"My weekly intention"};
const server=await serveWww();
const base="http://127.0.0.1:"+server.address().port+"/";
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
if(process.argv[3])fs.mkdirSync(process.argv[3],{recursive:true});
const modal=(p,name)=>p.getByRole("dialog",{name,exact:true});
const one=(p,name)=>p.getByRole("button",{name,exact:true});
const enter=async(p,name,min=44)=>{
  const hit=one(p,name);await hit.waitFor();
  const box=await hit.boundingBox();assert.ok(box && Math.min(box.width,box.height)>=min,name+" must meet the tap target "+JSON.stringify(box));
  await hit.press("Enter");
};
const shot=async(p,name)=>{
 const el=p.locator(".pl-week-paper");
 assert.ok(await el.evaluate(x=>x.scrollWidth<=x.clientWidth+1));
 if(process.argv[3])await p.screenshot({path:path.join(process.argv[3],name+".png"),animations:"disabled"});
};
function synthetic(owner,role="little"){
 const token=session();
 token.user={...token.user,id:owner,email:owner===USER_ID?"alice@example.invalid":"charlie@example.invalid"};
 const parts=token.access_token.split(".");
 token.expires_at=Math.floor(Date.now()/1000)+120*86400;
 parts[1]=Buffer.from(JSON.stringify({...JSON.parse(Buffer.from(parts[1],"base64url")),sub:owner,email:token.user.email,exp:token.expires_at})).toString("base64url");
 token.access_token=parts.join(".");
 return {owner,role,token, writes:[], reads:[], prev:owner===USER_ID?"Leave five quiet minutes for drawing.":"Take a short walk after lunch."};
}
async function device({width=390,clock=MON,timezone="America/Chicago",entry="today",owner=USER_ID,caretaker=false,withPrevious=true,pendingProfile=false}={}){
 const alice=synthetic(USER_ID,caretaker?"caretaker":"little"), charlie=synthetic(B);
 const users={[USER_ID]:alice,[B]:charlie};
 const init=owner?users[owner].token:null;
 const inTime=new Intl.DateTimeFormat("en-CA",{timeZone:timezone,year:"numeric",month:"2-digit",day:"2-digit"});
 const ctx=await browser.newContext({viewport:{width,height:880},timezoneId:timezone,isMobile:width<600,hasTouch:width<600,
  reducedMotion:width===320?"reduce":"no-preference",serviceWorkers:"block"});
 const day=inTime.format(new Date(clock));
 const errors=[], external=[];
 for(const who of Object.values(users)){
   const data=fixtures({timezone,last_seen_changelog:"",dark_mode:width===320,weekly_intention_intro_seen:true,onboarding_complete:true});
   // Preserve unrelated navigation without introducing a changelog overlay.
   delete data.app_preferences[0].last_seen_changelog;
   for(const k of ["app_preferences","tracker_profiles","tracker_tasks","daily_progress","daily_check_ins"])data[k]=data[k].map(r=>({...r,user_id:who.owner}));
   data.tracker_profiles[0].account_type=who.role;data.tracker_profiles[0].display_name=who.owner===USER_ID?"Alice":"Charlie";
   data.private_notes=[{user_id:who.owner,body:"Private daily journal for "+data.tracker_profiles[0].display_name,prompt:"What mattered?",note_date:day}];
   data.weekly_intentions=withPrevious?[{user_id:who.owner,week_start:PRIOR,body:who.prev}]:[];
   data.weekly_intention_checkins=[];
   data.daily_progress.push({user_id:who.owner,progress_date:day,completed_keys:[],updated_at:new Date(clock).toISOString()});
   data.daily_check_ins.unshift({user_id:who.owner,check_date:day,day_type:"full",energy:"medium",mood:"calm",capacity:"medium"});
   who.data=data;
 }
 await ctx.addInitScript(([key,t])=>{
    if(t&&!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(t));
    localStorage.setItem("plushlife:local-product-loop:v1",JSON.stringify({visits:9,completions:8}));
 },[STORAGE_KEY,init]);
 await keepRealtimeLocal(ctx);
 let unlockProfile;
 const profileDelay=pendingProfile?new Promise(r=>unlockProfile=r):null;
 await ctx.route("**/*",async route=>{
   const request=route.request(), method=request.method(), u=new URL(request.url());
   if(request.url().startsWith(base))return route.continue();
   if(u.hostname!==SUPABASE_HOST){if(u.pathname.includes("/api/week-plan"))external.push(u.pathname);return route.abort();}
   const token=request.headers().authorization?.split(" ")[1];
   let who=users[owner]||alice;
   if(token?.split(".")[2]==="tour")who=users[JSON.parse(Buffer.from(token.split(".")[1],"base64url")).sub];
   assert.ok(who);
   const table=u.pathname.split("/").at(-1);
   const json=(value,status=200)=>route.fulfill({status,contentType:"application/json",headers:{"access-control-allow-origin":"*"},body:JSON.stringify(value)});
   if(u.pathname==="/auth/v1/user")return json(who.token.user);
   if(u.pathname==="/auth/v1/token")return json(who.token);
   if(table==="tracker_profiles" && profileDelay && method==="GET")await profileDelay;
   const weekly=["weekly_intentions","weekly_intention_checkins"].includes(table);
   if(weekly || table==="private_notes"){
     if(method==="GET"){
       assert.equal(u.searchParams.get("user_id"),"eq."+who.owner);
       let rows=who.data[table];
       const week=u.searchParams.get("week_start"), date=u.searchParams.get("note_date"), single=request.headers().accept?.includes("vnd.pgrst.object");
       if(week?.startsWith("eq."))rows=rows.filter(x=>x.week_start===week.slice(3));
       if(date?.startsWith("eq."))rows=rows.filter(x=>x.note_date===date.slice(3));
       who.reads.push({table,week,date});
       if(who.failRead===table){who.failRead="";return json({message:"Synthetic denied"},403);}
       if(who.deferRead===table){await new Promise(r=>who.finishRead=r);who.deferRead="";}
       return single?json(rows[0]??null):json(rows);
     }
     if(method==="POST"){
       const payload=request.postDataJSON();
       assert.equal(payload.user_id,who.owner);
       assert.equal(u.searchParams.get("on_conflict"),"user_id,week_start");
       who.writes.push({table,payload});
       if(who.deferSave){await new Promise(r=>who.finishSave=r);who.deferSave=false;}
       if(who.fail===table){who.fail="";return json({message:"Synthetic unavailable"},403);}
       who.data[table]=[...who.data[table].filter(record=>record.week_start!==payload.week_start),payload];
       return json([],201);
     }
   }
   return answerSupabase(route,who.data);
 });
 const p=await ctx.newPage();p.setDefaultTimeout(9500);p.on("pageerror",e=>errors.push(e.message));
 await p.clock.setFixedTime(new Date(clock));
 await p.goto(base+"?view="+entry);
 return {p,ctx,alice,charlie,errors,external,unlockProfile,
  switchTo:who=>p.evaluate(([key,auth])=>{
   if(auth)localStorage.setItem(key,JSON.stringify(auth));else localStorage.removeItem(key);
   const c=new BroadcastChannel(key);c.postMessage({event:auth?"SIGNED_IN":"SIGNED_OUT",session:auth});c.close();
  },[STORAGE_KEY,who?.token??null])};
}
const chooseRating=async(p,label)=>{
 await enter(p,"Look back");const view=modal(p,names.look);await view.waitFor();
 await view.getByRole("button",{name:label,exact:true}).waitFor();
 await enter(p,label);
 assert.equal(await one(p,label).getAttribute("aria-pressed"),"true");
};
const editPlan=async(p,body)=>{
 await enter(p,"Set an intention");await modal(p,names.write).waitFor();
 const box=p.getByRole("textbox",{name:"Weekly intention",exact:true});
 assert.equal(await box.evaluate(x=>document.activeElement===x),true);
 await box.fill(body);
};
const waitReceipt=async(p,label)=>{
 const w=modal(p,names.week);await w.getByRole("status").filter({hasText:label}).waitFor();
 assert.ok(await w.evaluate(x=>x.matches(":modal")));
};
const initialDate=(p,key=CURRENT,id=USER_ID)=>p.evaluate(([date,owner])=>localStorage.getItem("plushlife:weekly-kickoff-done:"+date+":"+owner),[key,id]);
const ready=async p=>p.locator("#main-content").waitFor();
const manual=async(p,w)=>{
 if(w>=600)await enter(p.getByRole("complementary",{name:"Desktop navigation"}),"Progress");
 else await enter(p.getByRole("navigation",{name:"Main navigation"}),"Progress");
 const journal=p.locator(".pl-notebook-reflect");
 await journal.locator(":scope > summary").press("Enter");
 await enter(journal,"My weekly intention");
};
const signalsOK=async(f)=>{
 assert.deepEqual(f.errors,[]);
 assert.deepEqual(f.external,[],"Monday never opens the AI suggestion provider");
 assert.equal(await f.p.getByText(/Private journal ·/).count(),0);
};
try {
 for(const [width,order] of [[320,"rate"],[390,"intention"],[1240,"rate"]]){
   const f=await device({width}),{p,ctx,alice}=f;
   const weekly=modal(p,names.week);
   await weekly.waitFor();await shot(p,width+"-week");
   assert.equal(await weekly.locator(".pl-week-choice").first().getAttribute("aria-label"),"Set an intention");
   for(const label of ["Look back","Set an intention"]) {
     assert.equal(await one(p,label).evaluate(button=>getComputedStyle(button).borderStyle),"solid");
   }
   assert.equal(await p.getByText(alice.prev,{exact:true}).isVisible(),false);
   assert.equal(await initialDate(p),"1","acknowledge only when this modal actually opens");
   await p.evaluate(()=>window.dispatchEvent(new Event("plushlife:weekly-reflection-request")));
   assert.equal(await p.locator("#plushlife-weekly-reflection-ready").count(),0);
   assert.equal(await p.locator(".pl-week-dialog[open]").count(),1);
   assert.equal(await one(p,"Help me plan my week").count(),0);
   const rate=async()=>{
     if(width===320) {
       alice.failRead="weekly_intention_checkins";await enter(p,"Look back");
       await p.getByRole("alert").filter({hasText:"Couldn’t load your saved reflection."}).waitFor();
       await enter(p,"Try again");await one(p,"Pretty good").waitFor();
       await enter(p,"Back to week");
     }
     await chooseRating(p,"Pretty good");await p.getByText(alice.prev,{exact:true}).waitFor();await shot(p,width+"-look");
     assert.equal(alice.writes.filter(x=>x.table==="weekly_intention_checkins").length,0);
     if(width===320)alice.fail="weekly_intention_checkins";
     await enter(p,"Save reflection");
     if(width===320){await p.getByRole("alert").filter({hasText:/try again/i}).waitFor();assert.equal(await one(p,"Pretty good").getAttribute("aria-pressed"),"true");await enter(p,"Save reflection");}
     await waitReceipt(p,"Last week’s reflection saved.");
     assert.equal(alice.data.weekly_intention_checkins.length,1);
     assert.deepEqual(alice.data.weekly_intention_checkins[0],{user_id:USER_ID,week_start:PRIOR,feeling:"pretty_good"});
   };
   const save=async()=>{
     await editPlan(p,"Make a little time to draw.");await shot(p,width+"-write");
     if(width===390)alice.fail="weekly_intentions";
     await enter(p,"Save intention");
     if(width===390){await p.getByRole("alert").filter({hasText:/try again/i}).waitFor();assert.equal(await p.getByRole("textbox",{name:"Weekly intention"}).inputValue(),"Make a little time to draw.");await enter(p,"Save intention");}
     await waitReceipt(p,"This week’s intention saved.");
     assert.equal(alice.data.weekly_intentions.find(r=>r.week_start===CURRENT).body,"Make a little time to draw.");
     assert.equal(alice.data.weekly_intentions.find(r=>r.week_start===PRIOR).body,alice.prev);
   };
   if(order==="rate"){await rate();await save();}else{await save();await rate();}
   await shot(p,width+"-saved");
   await enter(p,"Look back");await modal(p,names.look).waitFor();assert.equal(await one(p,"Pretty good").getAttribute("aria-pressed"),"true");
   assert.equal(await one(p,"Save reflection").isDisabled(),true);
   await enter(p,"A little");await enter(p,"Save reflection");await waitReceipt(p,"Last week’s reflection saved.");
   assert.equal(alice.data.weekly_intention_checkins.length,1);
   assert.equal(alice.data.weekly_intention_checkins[0].feeling,"a_little");
   assert.equal(alice.data.weekly_intention_checkins[0].week_start,PRIOR);
   await enter(p,"Not now");await weekly.waitFor({state:"detached"});
   await p.reload();await ready(p);await p.waitForTimeout(450);
   assert.equal(await weekly.count(),0);
   const shortcut=p.locator(".garden-intention");
   await shortcut.waitFor({state:"visible"});
   assert.match(await shortcut.innerText(),/Make a little time to draw/);
   await shortcut.click();
   await modal(p,names.write).waitFor();
   assert.equal(await p.getByRole("textbox",{name:"Weekly intention"}).inputValue(),"Make a little time to draw.");
   await enter(p,"Cancel");
   await modal(p,names.write).waitFor({state:"detached"});
   await manual(p,width);
   assert.equal(await p.getByRole("textbox",{name:"Weekly intention"}).inputValue(),"Make a little time to draw.");
   await p.getByRole("textbox",{name:"Weekly intention"}).fill("Unsaved edit");
   await enter(p,"Back to week");await modal(p,"Discard this draft?").waitFor();
   await enter(p,"Keep writing");assert.equal(await p.getByRole("textbox",{name:"Weekly intention"}).inputValue(),"Unsaved edit");
   await enter(p,"Back to week");await enter(p,"Discard draft");await weekly.waitFor();
   await enter(p,"Look back");await modal(p,names.look).waitFor();await one(p,"A little").waitFor();assert.equal(await one(p,"A little").getAttribute("aria-pressed"),"true");
   assert.ok(alice.reads.some(x=>x.table==="weekly_intention_checkins"&&x.week==="eq."+PRIOR));
   await enter(p,"Back to week");await enter(p,"Not now");
   await signalsOK(f);await ctx.close();
   console.log(width+"px: "+order+" first, two saves in one modal, retry, edit stored rating, optional reopen and draft discard.");
 }
 {
  const f=await device({withPrevious:false});const {p,ctx,alice}=f;
  const weekly=modal(p,names.week);
  await weekly.waitFor();
  const rewards=p.locator("button.tr-link");
  assert.equal(await rewards.count(),1);
  await rewards.evaluate(button=>button.focus());
  assert.ok(await weekly.evaluate(dialog=>dialog.contains(document.activeElement)),"Monday's native modal keeps background Rewards inert");
  assert.equal(await p.locator("dialog[open]").count(),1);
  await enter(p,"Look back");
  await p.getByText("You didn’t save an intention for that week.",{exact:true}).waitFor();
  assert.equal(await one(p,"Save reflection").count(),0);
  await enter(p,"Back to week");await enter(p,"Not now");
  await p.reload();await ready(p);await p.waitForTimeout(600);
  assert.equal(await modal(p,names.week).count(),0);assert.deepEqual(alice.writes,[]);
  await rewards.press("Enter");
  await enter(p,"Shop with Stitches");await enter(p,"Preview Buttercup Clip");
  await p.getByText("Preview only",{exact:true}).waitFor();
  assert.equal(await p.locator("dialog[open]").count(),0,"ordinary shop previews are inline");
  await enter(p,"Expand preview");
  const look=modal(p,"Expanded shop preview");
  await look.getByText("Buttercup Clip · Nothing saved or spent.",{exact:true}).waitFor();
  assert.equal(await p.locator("dialog[open]").count(),1,"expanded shop has one native modal without a competing Monday prompt");
  assert.equal(await weekly.count(),0);
  await enter(look,"Close preview");assert.deepEqual(alice.writes,[]);
  await p.goto(base+"?view=today");await ready(p);
  const more=p.locator("details.pl-extra-today.pl-home-extras > summary");assert.equal(await more.count(),1);
  await more.press("Enter");await enter(p,"Reflect on my week · optional");
  const legacy=p.locator("#plushlife-weekly-reflection-ready");
  await legacy.waitFor();await enter(legacy,"Not now");
  await enter(p.getByRole("navigation",{name:"Main navigation"}),"Care");
  await enter(p,"Reset");
  assert.equal(await p.getByText(/Private journal ·/).count(),0);
  await enter(p,"My journal");
  await p.getByText("Private daily journal for Alice",{exact:true}).waitFor();
  assert.deepEqual(alice.writes,[]);
  await ctx.close();console.log("Skip: no records or repeat; native Monday and Wardrobe dialogs do not overlap; older manual summary and private dated journal still work.");
 }
 {
  const f=await device({pendingProfile:true,caretaker:true});await ready(f.p);
  assert.equal(await modal(f.p,names.week).count(),0);f.unlockProfile();await f.p.waitForTimeout(1600);
  assert.equal(await modal(f.p,names.week).count(),0);assert.deepEqual(f.alice.writes,[]);assert.equal(await initialDate(f.p),null);
  await f.ctx.close();
  const signedOut=await device({owner:null});await signedOut.p.getByRole("button",{name:/Sign in/i}).first().waitFor();
  assert.equal(await modal(signedOut.p,names.week).count(),0);await signedOut.ctx.close();
  console.log("Waiting role, confirmed Guardian and signed out never auto-open or acknowledge the Cozy check-in.");
 }
 {
  const f=await device();const {p,alice,charlie}=f;
  await modal(p,names.week).waitFor();await editPlan(p,"Only Alice may save this.");
  alice.deferSave=true;await enter(p,"Save intention");
  for(let i=0;i<60&&!alice.finishSave;i++)await p.waitForTimeout(30);assert.ok(alice.finishSave);
  await f.switchTo(charlie);
  await modal(p,names.week).waitFor();
  await enter(p,"Look back");await p.getByText(charlie.prev,{exact:true}).waitFor();
  alice.finishSave();await p.waitForTimeout(450);
  assert.equal(await p.getByText(alice.prev,{exact:true}).count(),0);
  assert.equal(await p.getByText("Only Alice may save this.",{exact:true}).count(),0);
  assert.equal(await p.getByText("This week’s intention saved.",{exact:true}).count(),0);
  assert.deepEqual(charlie.writes,[]);
  await f.switchTo(null);await modal(p,names.look).waitFor({state:"detached"});
  assert.equal(await p.getByText(charlie.prev,{exact:true}).count(),0);
  await signalsOK(f);await f.ctx.close();
  console.log("Delayed write after account switch can't surface old text, next week's pane, or success in another account.");
 }
 {
  const f=await device();const {p,alice,charlie}=f;
  alice.data.weekly_intention_checkins=[{user_id:alice.owner,week_start:PRIOR,feeling:"yes"}];
  charlie.data.weekly_intention_checkins=[{user_id:charlie.owner,week_start:PRIOR,feeling:"a_little"}];
  alice.deferRead="weekly_intention_checkins";
  await enter(p,"Look back");await p.getByText("Opening your reflection…",{exact:true}).waitFor();
  for(let i=0;i<60&&!alice.finishRead;i++)await p.waitForTimeout(30);assert.ok(alice.finishRead);
  await f.switchTo(charlie);await modal(p,names.week).waitFor();await enter(p,"Look back");
  await p.getByText(charlie.prev,{exact:true}).waitFor();await one(p,"A little").waitFor();
  assert.equal(await one(p,"A little").getAttribute("aria-pressed"),"true");
  alice.finishRead();await p.waitForTimeout(460);
  assert.equal(await one(p,"A little").getAttribute("aria-pressed"),"true");
  assert.equal(await one(p,"I did it").getAttribute("aria-pressed"),"false");
  assert.deepEqual(alice.writes,[]);assert.deepEqual(charlie.writes,[]);
  await signalsOK(f);await f.ctx.close();
  console.log("Delayed read after account switch cannot show the old owner's saved rating.");
 }
 {
  // An installed device using Europe/London follows the
  // built Today/date engine as before; it does not use a UTC-only boundary.
  const f=await device({timezone:"Europe/London",clock:"2026-12-13T23:59:00Z"});await ready(f.p);
  assert.equal(await modal(f.p,names.week).count(),0);
  await f.p.clock.setFixedTime(new Date("2026-12-14T00:01:00Z"));await f.p.evaluate(()=>window.dispatchEvent(new Event("focus")));
  await modal(f.p,names.week).waitFor();
  await f.p.clock.setFixedTime(new Date("2026-12-15T00:01:00Z"));await f.p.evaluate(()=>window.dispatchEvent(new Event("focus")));
  await modal(f.p,names.week).waitFor({state:"detached"});
  await f.p.waitForTimeout(1800);
  assert.equal(await f.p.locator("#plushlife-weekly-reflection-ready").count(),0);
  assert.equal(await modal(f.p,names.week).count(),0);assert.deepEqual(f.alice.writes,[]);
  await signalsOK(f);await f.ctx.close();
  console.log("Device-local Sunday→Monday→Tuesday: existing gate, no second weekly popup or implicit writes.");
 }
}finally {await browser.close();server.closeAllConnections?.();server.close();}
