// node scripts/guardian-privacy-tour.mjs www [output]
// Test actual phone entry points without ever contacting a user or service.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { fixtures, returningSession, serveWww, answerSupabase, keepRealtimeLocal, SUPABASE_HOST, USER_ID } from "./screen-tour.mjs";

const server = await serveWww();
const base = "http://127.0.0.1:" + server.address().port + "/";
const browser = await chromium.launch({ executablePath:process.env.CHROME_BIN });
const friend = (id, extra={}) => ({
  id, owner_user_id:USER_ID, caregiver_email:id+"@example.invalid", label:"Friend", active:true,
  accepted_at:"2026-10-01", can_view_progress:true, ...extra
});
const A = friend("alex"), B = friend("robin");
const waiting = friend("friend-with-an-unusually-long-email", {accepted_at:null});
const paused = friend("morgan", {active:false});
async function start(links, width, dark=false) {
  const ctx = await browser.newContext({ viewport:{width,height:720},isMobile:width<=480,hasTouch:width<=480,serviceWorkers:"block" });
  const data = { ...fixtures({appearance_theme:null,dark_mode:dark}), caregiver_links:links };
  const writes = [], errors = [];
  await returningSession(ctx);
  await keepRealtimeLocal(ctx);
  await ctx.route("**/*", route => {
    const req=route.request(), url = new URL(req.url());
    if (req.url().startsWith(base)) return route.continue();
    if (url.hostname !== SUPABASE_HOST) return route.abort();
    const table = url.pathname.split("/").at(-1);
    if (table==="accept_support_invitation" && req.method()==="POST") {
      const id=req.postDataJSON().link_id;
      writes.push({table,id});
      data.caregiver_links=data.caregiver_links.map(link=>link.id===id?{...link,accepted_at:"2026-12-01"}:link);
    }
    if (table==="support_notes" && req.method()==="GET") {
      const owner=url.searchParams.get("owner_user_id")?.slice(3);
      if (data.delayNotesFor===owner && data.delayNotesFor) return new Promise(resolve=>{data.releaseNotes=()=>Promise.resolve(answerSupabase(route,{...data,support_notes:[]})).finally(resolve);});
      if (owner && data.notesFor?.[owner]) return answerSupabase(route,{...data,support_notes:data.notesFor[owner]});
    }
    if (table === "caregiver_links" && req.method() === "GET") {
      if (data.offline) return route.fulfill({status:403,contentType:"application/json",body:'{"message":"Not available"}',headers:{"access-control-allow-origin":"*"}});
      const id=url.searchParams.get("id")?.slice(3);
      if (id) return answerSupabase(route,{...data,caregiver_links:data.caregiver_links.filter(x=>x.id===id)});
    }
    if (["caregiver_links","guardian_support_requests"].includes(table) && ["PATCH","POST","DELETE"].includes(req.method())) {
      const body = req.postData() ? req.postDataJSON() : {};
      const id = url.searchParams.get("id")?.slice(3);
      writes.push({table,body,id});
      if(table==="caregiver_links"){
        const link=data.caregiver_links.find(x=>x.id===id);
        const matches=link && ["active","accepted_at","owner_user_id","caregiver_email","can_view_tasks"].every(key=>{
          const term=url.searchParams.get(key);
          return !term || (term==="is.null"?link[key]==null:term==="eq."+String(link[key]??false));
        });
        if (req.method()==="PATCH" && matches) data.caregiver_links = data.caregiver_links.map(x=>x.id===id?{...x,...body}:x);
        if (req.method()==="DELETE" && matches) data.caregiver_links = data.caregiver_links.filter(x=>x.id!==id);
        if (req.method()==="POST") data.caregiver_links.push({id:"pending",accepted_at:null,...body});
        else return route.fulfill({status:200,contentType:"application/json",headers:{"access-control-allow-origin":"*"},body:JSON.stringify(matches?[{id}]:[])});
      }
    }
    return answerSupabase(route,data);
  });
  const p = await ctx.newPage();
  p.setDefaultTimeout(5500);
  p.on("pageerror",err=>errors.push(err.message));
  const button = name => p.getByRole("button",{name,exact:true});
  const snap = async name => {
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth <= innerWidth), name+" fits on screen");
    if (process.argv[3]) await p.screenshot({path:process.argv[3]+"/"+name+".png"});
  };
  const close = async () => {await ctx.close(); assert.deepEqual(errors,[]);};
  return {p,data,writes,button,snap,close};
}
try {
  for (const [width,dark] of [[320,false],[360,true],[390,true],[768,false],[1440,true]]) {
    const {p,writes,button,snap,close} = await start([],width,dark);
    await p.goto(base+"?view=care");
    const nav=p.getByRole("navigation",{name:"Main navigation"});
    const desktop=p.getByRole("complementary",{name:"Desktop navigation"});
    const primary=width>=1100?desktop:nav;
    const settings=width>=1100?desktop.getByRole("button",{name:"Settings",exact:true}):p.locator(".pl-mobile-settings-link").getByRole("button",{name:"Settings",exact:true});
    await p.getByRole("region",{name:"Guardian support",exact:true}).getByRole("button",{name:"Open Guardian",exact:true}).waitFor();
    await settings.click();
    const guardianRow=p.getByRole("button",{name:/^Guardian Manage people/});
    await guardianRow.click();
    await button("Back to Settings").click();
    await guardianRow.click();
    await button("Back to Settings").waitFor();
    await primary.getByRole("button",{name:"Care",exact:true}).click();
    await p.getByRole("region",{name:"Guardian support",exact:true}).getByRole("button",{name:"Open Guardian",exact:true}).click();
    assert.equal(await primary.getByRole("button",{name:"Guardian",exact:true}).getAttribute("aria-current"),"page");
    await button("Back to Care").click();
    await p.getByRole("region",{name:"Guardian support",exact:true}).waitFor();
    if(width<=360)await p.evaluate(()=>{
      const root=document.getElementById("main-content");
      root.style.setProperty("--pl-safe-left","13px");
      root.style.setProperty("--pl-safe-right","13px");
      root.style.setProperty("--pl-safe-bottom","16px");
      document.documentElement.style.webkitTextSizeAdjust="140%";
    });
    const destination=primary.getByRole("button",{name:"Guardian",exact:true});
    if(width<1100){
      const labels=await nav.locator(":scope > button").allTextContents();
      assert.deepEqual(labels,["Today","Plan","Care","Progress","Guardian"]);
      for(const button of await nav.locator(":scope > button").all()){
        const metrics=await button.evaluate(el=>{
          const rect=el.getBoundingClientRect(),label=el.querySelector("span:last-child");
          return {x:rect.x,w:rect.width,h:rect.height,right:rect.right,screen:innerWidth,clip:label.scrollWidth>label.clientWidth};
        });
        assert.ok(metrics.x>=0&&metrics.right<=metrics.screen&&metrics.w>=44&&metrics.h>=44&&!metrics.clip,JSON.stringify(metrics));
      }
    }
    await destination.click();
    await button("Invite someone").waitFor();
    assert.equal(await destination.getAttribute("aria-current"),"page");
    if(width<=360){
      await button("Invite someone").click();
      const input=p.getByRole("textbox",{name:"Guardian email address"});
      await input.fill("long-but-valid-synthetic-guardian-address@example.invalid");
      await p.setViewportSize({width,height:385});
      await input.focus();
      await button("Review invitation").click({trial:true});
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await p.setViewportSize({width,height:720});
    }
    await button("Back to Care").click();
    await p.getByRole("region",{name:"Guardian support",exact:true}).waitFor();
    assert.deepEqual(writes,[]);
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await close();
  }
  {
    const {p,writes,button,snap,close} = await start([],320);
    await p.goto(base + "?view=care");
    await p.locator(".pl3-care-people button").click();
    await button("Invite someone").waitFor();
    const nav=p.getByRole("navigation",{name:"Main navigation"});
    assert.equal(await nav.getByRole("button",{name:"Guardian",exact:true}).getAttribute("aria-current"),"page");
    assert.equal(await p.locator(".pl3-back-to-care").count(),0);
    await nav.getByRole("button",{name:"Care",exact:true}).click();
    await p.getByRole("region",{name:"Guardian support",exact:true}).getByRole("button",{name:"Open Guardian",exact:true}).click();
    await button("Invite someone").waitFor();
    const homeRoutes=p.getByRole("group",{name:"Support, on your terms"});
    await homeRoutes.getByRole("button",{name:/Sharing settings/}).click();
    await p.getByRole("heading",{name:"What they can see",exact:true}).waitFor();
    assert.deepEqual(writes,[],"Opening sharing settings does not change access");
    await p.getByRole("navigation",{name:"Guardian sections"}).getByRole("button",{name:"People",exact:true}).click();
    await p.getByRole("region",{name:"What stays yours"}).getByText(/Your journal is private/).waitFor();
    const disclosure=p.locator(".pl-guardian-start summary");
    assert.equal(await disclosure.textContent(),"What can they see?");
    await disclosure.press("Enter");
    await p.getByText(/Nothing from your tracker is shared/).waitFor();
    assert.deepEqual(writes,[],"Reading the explanation does not write or share");
    await disclosure.press("Enter");
    await p.getByText(/Nothing from your tracker is shared/).waitFor({state:"hidden"});
    assert.ok(await p.getByRole("navigation",{name:"Main navigation"}).isVisible());
    await snap("private");
    await button("Invite someone").click();
    await p.getByText(/An invitation doesn’t share your activity/).waitFor();
    await button("Review invitation").scrollIntoViewIfNeeded();
    await snap("invite-before-review");
    const inviteDisclosure=p.getByRole("region",{name:"Guardian sharing"}).locator("summary");
    assert.equal(await inviteDisclosure.textContent(),"What can they see?");
    await inviteDisclosure.press("Enter");
    await p.getByText(/Private journal entries stay private/).waitFor();
    assert.deepEqual(writes,[]);
    await p.getByLabel("Guardian email address").fill("bad-address");
    await button("Review invitation").click();
    assert.equal(await p.evaluate(()=>document.activeElement.type),"email");
    await p.getByLabel("Guardian email address").fill("tour@example.invalid");
    await button("Review invitation").click();
    await button("Send invitation").click();
    await p.getByText(/not your own/).waitFor();
    assert.deepEqual(writes,[]);
    await close();
  }
  {
    const {p,writes,button,snap,close} = await start([A,B,waiting,paused],360,true);
    await p.goto(base+"?view=guardian");
    const rows=p.locator(".pl-guardian-person-row");
    await rows.nth(3).waitFor();
    assert.ok(await p.getByRole("navigation",{name:"Main navigation"}).isVisible());
    await snap("people");
    await rows.nth(2).click();
    await button("Cancel invite").waitFor();
    assert.equal(await button("Remove Guardian").count(),0);
    await snap("waiting");
    const picker=p.getByRole("combobox",{name:"Choose a Guardian"});
    await picker.selectOption(paused.id);
    await button("Turn back on").waitFor();
    await p.getByText(/Nothing is shared through this connection right now/).waitFor();
    assert.equal(await p.locator(".pl-guardian-preview").getByText("They can see:",{exact:true}).count(),0);
    await p.getByText(/Change what they can see and do/).click();
    assert.ok(await p.getByLabel("Today's tasks").isDisabled());
    await picker.selectOption(B.id);
    await p.getByText(/Change what they can see and do/).click();
    assert.deepEqual(writes,[]);
    await p.getByLabel("Today's tasks").click();
    assert.deepEqual(writes,[],"A draft grants nothing until saved");
    await button("Save permissions").click();
    await p.getByText("Guardian permissions updated.").waitFor();
    assert.ok(await p.getByLabel("Today's tasks").isChecked());
    assert.deepEqual(writes,[{table:"caregiver_links",id:B.id,body:{can_view_tasks:true}}]);
    await picker.selectOption(A.id);
    await p.getByText(/Change what they can see and do/).click();
    assert.ok(!(await p.getByLabel("Today's tasks").isChecked()));
    await close();
  }
  {
    const {p,writes,button,snap,close} = await start([A,B],1200);
    await p.goto(base+"?view=guardian");
    await p.locator(".pl-guardian-person-row").nth(1).click();
    await button("Pause").click();
    const dialog = p.getByRole("dialog",{name:"Pause sharing?"});
    await dialog.getByText(/robin@example.invalid won’t be able/).waitFor();
    assert.deepEqual(writes,[]);
    await dialog.getByRole("button",{name:"Never mind"}).click();
    await button("Pause").click();
    await dialog.getByRole("button",{name:"Pause sharing",exact:true}).click();
    await button("Turn back on").waitFor();
    assert.deepEqual(writes,[{table:"caregiver_links",body:{active:false},id:B.id}]);
    await button("Remove Guardian").click();
    const end=p.getByRole("dialog",{name:"Remove this Guardian?"});
    await end.getByText(/Your own tracker history stays/).waitFor();
    assert.equal(writes.length,1);
    await end.getByRole("button",{name:"Remove Guardian",exact:true}).click();
    await p.getByText("Guardian removed.",{exact:true}).waitFor();
    assert.deepEqual(writes[1],{table:"caregiver_links",body:{},id:B.id});
    await snap("desktop-revoked");
    await close();
  }
  {
    const {p,data,writes,button,snap,close} = await start([],390);
    await p.goto(base+"?view=guardian");
    await button("Invite someone").click();
    await p.getByLabel("Guardian email address").fill("preview@example.invalid");
    await button("Review invitation").click();
    await p.getByText("preview@example.invalid",{exact:true}).waitFor();
    assert.deepEqual(writes,[]);
    await snap("review");
    await button("Edit recipient").click();
    await p.getByLabel("Guardian email address").fill("correct@example.invalid");
    await button("Review invitation").click();
    await p.getByText("correct@example.invalid",{exact:true}).waitFor();
    await button("Send invitation").click();
    await p.getByText(/Invitation sent\./).waitFor();
    assert.equal(writes.length,1);
    assert.equal(writes[0].body.caregiver_email,"correct@example.invalid");
    assert.equal(data.caregiver_links.find(x=>x.id==="pending").accepted_at,null);
    assert.deepEqual(Object.entries(writes[0].body).filter(([name])=>name.startsWith("can_")).map(([,value])=>value),Array(8).fill(false));
    await close();
  }
  {
    const from = (id,extra) => friend(id,{owner_user_id:"owner-"+id,caregiver_email:"tour@example.invalid",can_view_progress:false,...extra});
    const incoming=from("alex",{accepted_at:null}), connected=from("robin",{can_send_notes:true}), second=from("casey",{can_send_notes:true});
    const {p,data,writes,button,snap,close}=await start([incoming,connected,second],390);
    data.tracker_profiles.push({user_id:incoming.owner_user_id,display_name:"Alex"},{user_id:connected.owner_user_id,display_name:"Robin"},{user_id:second.owner_user_id,display_name:"Casey"});
    data.notesFor={[connected.owner_user_id]:[{id:"note",body:"A note for Robin only",caregiver_name:"Tour",created_at:"2026-12-01"}]};
    await p.goto(base+"?view=guardian");
    const accept=button("Accept invitation");
    await accept.waitFor();
    await p.getByText(/doesn’t share your activity or start an accountability agreement/).waitFor();
    assert.deepEqual(writes,[]);
    await accept.click();
    await accept.waitFor({state:"hidden"});
    assert.deepEqual(writes,[{table:"accept_support_invitation",id:incoming.id}]);
    assert.equal(await button("Send note 💛").count(),0,"Accepting a default-off invite does not enable new actions");
    const picker=p.getByRole("combobox",{name:"Who you’re supporting"});
    await picker.selectOption(connected.owner_user_id);
    await button("See updates and send a note").click();
    const draft=p.getByPlaceholder(/How are you doing/);
    await draft.fill("For Robin, not Casey");
    await p.getByText("A note for Robin only",{exact:true}).waitFor();
    data.delayNotesFor=second.owner_user_id;
    await picker.selectOption(second.owner_user_id);
    try {
      await p.getByRole("heading",{name:"Supporting Casey",exact:true}).waitFor();
      assert.equal(await draft.inputValue(),"","A new person must never inherit an unfinished note");
      assert.equal(await p.getByText("A note for Robin only",{exact:true}).count(),0,"Old shared content must not appear during loading");
    } finally {await data.releaseNotes?.(); data.delayNotesFor=null;}
    assert.equal(writes.length,1,"Switching recipients does not write consent or send a note");
    await snap("new-recipient");
    await close();
  }
  for (const reason of ["removed","paused","unconfirmed","offline"]) {
    const {p,data,writes,button,snap,close}=await start([A,B,waiting],390);
    await p.goto(base+"?view=guardian");
    await button("Ask for help").click();
    const send=button("Send this ask"), review=button("Review ask"), select=p.getByLabel("Choose Guardian for support request");
    assert.equal(await select.inputValue(),"");
    assert.ok(await review.isDisabled());
    assert.equal(await select.locator("option").count(),3);
    await select.selectOption(B.id);
    await button("Check in with me tonight").click();
    await review.click();
    const exactPreview=p.getByRole("group",{name:"Review your ask"});
    await exactPreview.getByText(B.caregiver_email,{exact:true}).waitFor();
    assert.deepEqual(writes,[],"preview never sends a request");
    if(reason==="removed") await snap("request");
    data.caregiver_links = reason==="removed" ? [A] : [A,{...B,active:reason!=="paused",accepted_at:reason==="unconfirmed"?null:B.accepted_at}];
    data.offline = reason==="offline";
    await send.click();
    if (data.offline) {
      await button("Refresh connections").waitFor();
      assert.equal(await send.count(),0);
      assert.deepEqual(writes,[]);
      data.offline=false;
      await button("Refresh connections").click();
      await review.waitFor();
    } else {
      await p.getByText(/no longer connected/).waitFor();
      assert.equal(await select.inputValue(),"");
      assert.ok(await review.isDisabled());
      assert.deepEqual(writes,[]);
      await select.selectOption(A.id);
      await button("Help me pick a first step").click();
      await review.click();
      await p.getByRole("group",{name:"Review your ask"}).getByText(A.caregiver_email,{exact:true}).waitFor();
      await send.click();
      await p.getByText(/request was saved/).waitFor();
      assert.equal(writes.length,1);
      assert.equal(writes[0].body.caregiver_email,A.caregiver_email);
      assert.deepEqual(Object.keys(writes[0].body).sort(),["caregiver_email","message","owner_user_id","request_type"]);
      assert.equal(writes[0].body.message,"Could you help me pick one small first step?");
      assert.equal(writes[0].body.request_type,"practical_help");
    }
    await close();
  }
  console.log("Guardian: private Care entry, personal and dedicated navigation, per-person controls, paused/pending, no fallback and offline retry passed.");
} finally { await browser.close(); server.close(); }
