// Actual app entry; all sessions and records synthetic, all network writes intercepted.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {chromium} from "playwright";
import {answerSupabase, fixtures, keepRealtimeLocal, returningSession, serveWww, SUPABASE_HOST, USER_ID} from "./screen-tour.mjs";
const server=await serveWww();
const base="http://127.0.0.1:"+server.address().port+"/";
const out=process.argv[3]&&path.resolve(process.argv[3]);
if(out)fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
const cleanNotes="Synthetic private journal entry. Not shared.";
const roomState="plushlife:account:"+USER_ID+":room:v1";
const launch=async(root,{width=390,connected=false,at="2026-12-17T16:10:00-06:00",start="today"}={})=>{
  const ctx=await browser.newContext({viewport:{width,height:844},isMobile:width<600,hasTouch:width<600,timezoneId:"America/Chicago",reducedMotion:"reduce",serviceWorkers:"block"});
  const day=at.slice(0,10);
  const data=fixtures({dark_mode:width===320,timezone:"America/Chicago",care_section:"quick"});
  data.private_notes=[{user_id:USER_ID,note_date:day,body:cleanNotes,prompt:"What mattered today?"}];
  if(!data.daily_progress.some(row=>row.progress_date===day)){
    data.daily_progress.push({user_id:USER_ID,progress_date:day,completed_keys:["tour-water"],updated_at:day+"T14:00:00Z"});
  }
  data.daily_check_ins.unshift({user_id:USER_ID,check_date:day,mood:"calm",energy:"medium",capacity:"medium",day_type:"full",created_at:at});
  data.caregiver_links=connected?[{id:"example-guardian",owner_user_id:USER_ID,caregiver_email:"guardian@example.invalid",label:"Guardian",active:true,accepted_at:"2026-10-01"}]:[];
  const writes=[], errors=[];
  await returningSession(ctx);
  await keepRealtimeLocal(ctx);
  if(width===390)await ctx.addInitScript(()=>{
    // Capacitor sets this CSS inset on devices where env() is zero.
    window.addEventListener("DOMContentLoaded",()=>document.documentElement.style.setProperty("--safe-area-inset-top","36px"),{once:true});
  });
  await ctx.addInitScript(({roomState,day})=>{
    if(!localStorage.getItem(roomState))localStorage.setItem(roomState,JSON.stringify({
      days:{[day]:{focus:330}},owned:["plant","stars"],wear:"stars",spent:60,
      layout:{A:{"Left shelf":"plant"}},slot:"A",roomPacks:{A:"stars"},
      memos:[],history:[],look:[],claimedQuests:["nest"],buddy:"nest",
    }));
  },{roomState,day});
  await ctx.route("**/*",r=>{
    const req=r.request(), u=new URL(req.url());
    if(req.url().startsWith(root))return r.continue();
    if(u.hostname!==SUPABASE_HOST)return r.abort();
    const table=u.pathname.split("/").at(-1);
    if(["POST","PATCH","DELETE","PUT"].includes(req.method()))writes.push({table,method:req.method()});
    if(["private_notes","tracker_tasks","daily_progress","caregiver_links","guardian_support_requests"].includes(table)&&!["GET","HEAD","OPTIONS"].includes(req.method()))return r.abort();
    return answerSupabase(r,data);
  });
  const p=await ctx.newPage();p.setDefaultTimeout(8000);
  p.on("pageerror",e=>errors.push(e.message));
  await p.clock.setFixedTime(new Date(at));
  await p.goto(root+"?view="+start);
  return {p,ctx,writes,errors};
};
const get=(p,name)=>p.getByRole("button",{name,exact:true});
const safeTargets=["private_notes","tracker_tasks","daily_progress","caregiver_links","guardian_support_requests"];
const press=async(locator,size=true)=>{
  await locator.waitFor();
  if(size){const box=await locator.boundingBox();assert.ok(box && box.height>=44 && box.width>=44,"Small target "+JSON.stringify(box));}
  await locator.press("Enter");
};
const photo=async(p,name)=>{
 if(out)await p.screenshot({path:path.join(out,name+".png"),animations:"disabled"});
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,name+" horizontal overflow");
};
try{
  for(const width of [320,390,1240]){
    const {p,ctx,writes,errors}=await launch(base,{width,connected:width!==320});
    const nav=width<600?p.getByRole("navigation",{name:"Main navigation"}):p.getByRole("complementary",{name:"Desktop navigation"}), room=p.getByRole("region",{name:"My Plush and Rewards"}), rnav=room.getByRole("navigation",{name:"My Plush and Rewards"});
    const h=word=>p.getByRole("heading",{name:word,exact:true});
    const link=p.locator(".pl-mapfree-destinations");
    await link.waitFor();
    assert.equal(await get(p,"Open My Plush").count(),1);
    assert.equal(await link.getByRole("button",{name:/^Rewards/}).count(),1);
    assert.equal(await p.getByRole("button",{name:/Explore PlushWorld|Visit PlushWorld|Open the old map/}).count(),0);
    assert.equal(await p.getByText(/Private journal ·/).count(),0);
    await photo(p,width+"-today");
    await press(link.getByRole("button",{name:/^Rewards/}));
    await h("Rewards").waitFor();
    if(width===390)await rnav.evaluate(node=>{
      if(node.getBoundingClientRect().top<35.5)throw new Error("Rewards tabs are behind the 36px system top inset.");
    });
    await press(nav.getByRole("button",{name:"Today",exact:true}));
    await press(get(p,"Open My Plush"));
    await h("My Plush").waitFor();
    if(width===390)await rnav.evaluate(node=>{
      if(node.getBoundingClientRect().top<35.5)throw new Error("My Plush tabs are behind the 36px system top inset.");
    });
    await photo(p,width+"-room");
    const snapshot=async()=>p.evaluate(k=>{const a=JSON.parse(localStorage.getItem(k));return [a.owned,a.wear,a.spent,a.slot,a.layout,a.roomPacks,a.sky,a.claimedQuests,a.buddy,a.days]},roomState);
    const before=await snapshot();
    assert.deepEqual(before[0],["plant","stars"]);
    await press(get(p,"Dress up"));
    await h("Dress my plush").waitFor();
    await room.getByRole("button",{name:"Star pin",exact:true}).waitFor();
    await press(rnav.getByRole("button",{name:"My Plush",exact:true}));
    await press(get(p,"Decorate"));
    await h("Decorate my room").waitFor();
    assert.equal(await p.getByLabel("Owned decoration").inputValue(),"plant");
    assert.equal(await get(p,"Save layout").isDisabled(),true);
    await photo(p,width+"-decorate");
    await press(rnav.getByRole("button",{name:"My Plush",exact:true}));
    await press(get(p,"Collection & memories"));
    await h("Your collection").waitFor();
    await press(room.getByRole("button",{name:/^Memories/}));
    await h("Memories").waitFor();
    await press(get(p,"‹ Collection"));
    await press(room.getByRole("button",{name:/^My album/}));
    await h("My album").waitFor();
    await press(get(p,"‹ Collection"));
    const list=p.getByRole("navigation",{name:"Past adventure destinations"});
    await press(room.getByRole("button",{name:/^Past adventures/}));
    await h("Past adventures").waitFor();await list.waitFor();
    const destinations=["Cozy Cottage","Growing Garden","Focus Forest","Sleep sounds","Serenity Beach","Memory Library","Adventure Camp","Together Park","Stitch workshop"];
    assert.deepEqual(await list.getByRole("button").evaluateAll(rows=>rows.map(x=>x.getAttribute("aria-label"))),destinations);
    assert.equal(await p.locator(".pw-map,.pw-path").count(),0);
    await photo(p,width+"-past-adventures");
    for(const name of destinations){
      await press(get(list,name));
      await h(name).waitFor();
      await p.waitForFunction(n=>document.activeElement?.tagName==="H1"&&document.activeElement.textContent===n,name);
      if(name==="Adventure Camp")await get(p,"Visiting · send home").waitFor();
      if(name==="Focus Forest")await p.getByText("1 tree · 5 min 30s",{exact:true}).waitFor();
      await press(get(p,"‹ Past adventures"));
      await list.waitFor();
    }
    await press(get(p,"‹ Collection"));
    await h("Your collection").waitFor();
    if(width===390){
      // Old Progress entry still uses the World tab ID; it lands on the list.
      await press(nav.getByRole("button",{name:"Progress",exact:true}));
      await press(p.locator(".pl-extra-progress > summary"));
      await press(p.locator(".pw-review > summary"));
      await press(get(p,"Past adventures"));
      await h("Past adventures").waitFor();await list.waitFor();
      assert.equal(await p.locator(".pw-map,.pw-path").count(),0);
    }
    assert.deepEqual(await snapshot(),before,"moving through routes does not spend Stitches or change owned/layout/legacy records");
    await press(nav.getByRole("button",{name:"Care",exact:true}));
    await h("Your safe space").waitFor();
    const sections=p.getByRole("group",{name:"Care sections"});
    await press(sections.getByRole("button",{name:"Calm down",exact:true}));
    await press(get(p,"Focus timer"));
    await p.getByRole("dialog",{name:"Gentle timer"}).waitFor();
    await press(get(p,"Close timer"));
    await press(sections.getByRole("button",{name:"Sleep",exact:true}));
    assert.equal(await sections.getByRole("button",{name:"Sleep",exact:true}).getAttribute("aria-pressed"),"true");
    await p.getByText(/Soundscapes/i).first().waitFor();
    await press(sections.getByRole("button",{name:"Feel better",exact:true}));
    assert.equal(await p.getByText(/Private journal ·/).count(),0);
    await press(get(p,"My journal"));
    await p.getByText(cleanNotes,{exact:true}).waitFor();
    await p.getByText(/Private journal · Thursday/).waitFor();
    await press(nav.getByRole("button",{name:"Care",exact:true}));
    if(width===320)await press(p.getByRole("region",{name:"Your people"}).getByRole("button",{name:"Invite",exact:true}));
    else await press(nav.getByRole("button",{name:"Guardian",exact:true}));
    await h("Your Guardians").waitFor();
    assert.deepEqual(errors,[]);
    assert.deepEqual(writes.filter(w=>safeTargets.includes(w.table)),[],"navigation sent no requests and wrote no journals, tasks or progress");
    await ctx.close();
    console.log(width+"px: one My Plush, direct Rewards, owned room/dress/legacy memories, Focus, Sleep, manual private note, optional real-human Guardian.");
  }
}finally{
  await browser.close();server.closeAllConnections?.();server.close();
}
