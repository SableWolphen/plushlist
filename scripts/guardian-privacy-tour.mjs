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
  const ctx = await browser.newContext({ viewport:{width,height:720},isMobile:true,hasTouch:true,serviceWorkers:"block" });
  const data = { ...fixtures({appearance_theme:null,dark_mode:dark}), caregiver_links:links };
  const writes = [], errors = [];
  await returningSession(ctx);
  await keepRealtimeLocal(ctx);
  await ctx.route("**/*", route => {
    const req=route.request(), url = new URL(req.url());
    if (req.url().startsWith(base)) return route.continue();
    if (url.hostname !== SUPABASE_HOST) return route.abort();
    const table = url.pathname.split("/").at(-1);
    if (table === "caregiver_links" && req.method() === "GET") {
      if (data.offline) return route.fulfill({status:403,contentType:"application/json",body:'{"message":"Not available"}',headers:{"access-control-allow-origin":"*"}});
      const id=url.searchParams.get("id")?.slice(3);
      if (id) return answerSupabase(route,{...data,caregiver_links:data.caregiver_links.filter(x=>x.id===id)});
    }
    if (["caregiver_links","guardian_support_requests"].includes(table) && ["PATCH","POST","DELETE"].includes(req.method())) {
      const body = req.postData() ? req.postDataJSON() : {};
      const id = url.searchParams.get("id")?.slice(3);
      writes.push({table,body,id});
      if (table==="caregiver_links" && req.method()==="PATCH") data.caregiver_links = data.caregiver_links.map(x=>x.id===id?{...x,...body}:x);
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
  {
    const {p,writes,button,snap,close} = await start([],320);
    await p.goto(base + "?view=care");
    await p.locator(".pl3-care-people button").click();
    await button("Invite someone").waitFor();
    assert.equal(await p.locator(".pl-app-bottom-nav button").count(),4);
    await snap("private");
    await button("Invite someone").click();
    await p.getByLabel("Guardian email address").fill("bad-address");
    await button("Send invite").click();
    assert.equal(await p.evaluate(()=>document.activeElement.type),"email");
    await p.getByLabel("Guardian email address").fill("tour@example.invalid");
    await button("Send invite").click();
    await p.getByText(/not your own/).waitFor();
    assert.deepEqual(writes,[]);
    await close();
  }
  {
    const {p,writes,button,snap,close} = await start([A,B,waiting,paused],360,true);
    await p.goto(base+"?view=guardian");
    const rows=p.locator(".pl-guardian-person-row");
    await rows.nth(3).waitFor();
    assert.equal(await p.locator(".pl-app-bottom-nav button").count(),5);
    await snap("people");
    await rows.nth(2).click();
    await button("Cancel invite").waitFor();
    assert.equal(await button("Remove Guardian").count(),0);
    await snap("waiting");
    const picker=p.getByRole("combobox",{name:"Choose a Guardian"});
    await picker.selectOption(paused.id);
    await button("Turn back on").waitFor();
    await p.getByText(/Change what they can see and do/).click();
    assert.ok(await p.getByLabel("Today's tasks").isDisabled());
    await picker.selectOption(B.id);
    await p.getByText(/Change what they can see and do/).click();
    assert.deepEqual(writes,[]);
    await p.getByLabel("Today's tasks").click();
    await p.getByText("Guardian permissions updated.").waitFor();
    assert.ok(await p.getByLabel("Today's tasks").isChecked());
    assert.deepEqual(writes,[{table:"caregiver_links",id:B.id,body:{can_view_tasks:true}}]);
    await picker.selectOption(A.id);
    await p.getByText(/Change what they can see and do/).click();
    assert.ok(!(await p.getByLabel("Today's tasks").isChecked()));
    await close();
  }
  for (const reason of ["removed","paused","unconfirmed","offline"]) {
    const {p,data,writes,button,snap,close}=await start([A,B,waiting],390);
    await p.goto(base+"?view=guardian");
    await button("Ask for help").click();
    const send=button("Send support request"), select=p.getByLabel("Choose Guardian for support request");
    assert.equal(await select.inputValue(),"");
    assert.ok(await send.isDisabled());
    assert.equal(await select.locator("option").count(),3);
    await select.selectOption(B.id);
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
      await send.waitFor();
    } else {
      await p.getByText(/no longer connected/).waitFor();
      assert.equal(await select.inputValue(),"");
      assert.ok(await send.isDisabled());
      assert.deepEqual(writes,[]);
      await select.selectOption(A.id);
      await send.click();
      await p.getByText(/request is saved/).waitFor();
      assert.equal(writes.length,1);
      assert.equal(writes[0].body.caregiver_email,A.caregiver_email);
    }
    await close();
  }
  console.log("Guardian: private Care entry, 4/5 tabs, per-person controls, paused/pending, no fallback and offline retry passed.");
} finally { await browser.close(); server.close(); }
