// Synthetic web UI exercise. No backend requests are allowed to leave this test.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { answerSupabase, fixtures, keepRealtimeLocal, returningSession, serveWww, SUPABASE_HOST, USER_ID } from "./screen-tour.mjs";

const server=await serveWww();
const base="http://127.0.0.1:"+server.address().port+"/";
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
try {
  for (const width of [320, 390, 1240]) {
    const viewport={width,height:844};
    const ctx=await browser.newContext({viewport,isMobile:width<700,hasTouch:width<700,serviceWorkers:"block"});
    const data=fixtures({large_text:width===320,dark_mode:width===390});
    const dates=[];
    const day=new Date();
    const date=[day.getFullYear(),String(day.getMonth()+1).padStart(2,"0"),String(day.getDate()).padStart(2,"0")].join("-");
    data.daily_check_ins=[{user_id:USER_ID,check_date:date,mood:"tired",capacity:"low",energy:"low",day_type:"soft",soft_day:true}];
    await returningSession(ctx);
    await keepRealtimeLocal(ctx);
    let fail=false, failLoad=false;
    const changes=[], writes=[], errors=[];
    const send=(route,body,status=200)=>route.fulfill({status,contentType:"application/json",headers:{"access-control-allow-origin":"*"},body:JSON.stringify(body)});
    await ctx.route("**/*",async route=>{
      const request=route.request(),url=new URL(request.url());
      if (request.url().startsWith(base)) return route.continue();
      if(url.hostname!==SUPABASE_HOST)return route.abort();
      const table=url.pathname.split("/")[3];
      if(!["GET","HEAD","OPTIONS"].includes(request.method()))writes.push(table);
      if (table==="daily_check_ins" && request.method()==="POST") {
        const payload=request.postDataJSON();
        const row=Array.isArray(payload)?payload[0]:payload;
        changes.push(row);
        if(fail){fail=false;return send(route,{message:"Synthetic save failure"},400);}
        data.daily_check_ins=data.daily_check_ins.filter(existing=>existing.check_date!==row.check_date).concat(row);
        return send(route,[row],201);
      }
      if (table==="daily_check_ins" && request.method()==="GET" && url.searchParams.get("check_date")?.startsWith("eq.")) {
        if (failLoad) { failLoad=false; return send(route,{message:"Synthetic load failure"},400); }
        const dayKey=url.searchParams.get("check_date").slice(3);
        dates.push(dayKey);
        return send(route,data.daily_check_ins.filter(row=>row.check_date===dayKey));
      }
      return answerSupabase(route,data);
    });
    const page=await ctx.newPage();
    page.on("pageerror",err=>errors.push(err.message));
    const b=(loc,name)=>loc.getByRole("button",{name,exact:true});
    await page.goto(base+"?view=today");
    const quickCheck=page.locator(".pl-quick-check");
    const summary=quickCheck.locator("summary");
    await summary.filter({hasText:"Tired"}).waitFor();
    if (!await quickCheck.evaluate(el=>el.open)) await summary.press("Enter");
    assert.equal(await page.locator(".pl-checkin-moods").count(),0,"Today has no second editor");
    await page.goto(base+"?view=care");
    await b(page,"Log my mood Save a private check-in").click();
    const editor=page.getByRole("region",{name:"How are you feeling today?",exact:true});
    const close=()=>b(page.getByRole("region",{name:"How are you today?",exact:true}),"Close").click();
    await editor.getByText("Saved mood: Tired",{exact:true}).waitFor();
    assert.equal(await b(editor,"Tired").getAttribute("aria-pressed"),"true");
    assert.ok(await b(editor,"Calm").isVisible());
    assert.ok(await b(editor,"Okay").isVisible());
    assert.equal(changes.length,0,"Opening the check-in saves nothing");
    fail=true;
    await b(editor,"Okay").press("Enter");
    await editor.getByRole("alert").waitFor();
    assert.equal(await b(editor,"Tired").getAttribute("aria-pressed"),"true","A failed save keeps the existing selection");
    assert.equal(await b(editor,"Okay").getAttribute("aria-pressed"),"false");
    await b(editor,"Okay").press("Enter");
    await editor.getByText("Saved mood: Okay",{exact:true}).waitFor();
    assert.equal(await b(editor,"Okay").getAttribute("aria-pressed"),"true");
    assert.ok(changes.every(row=>row.user_id===USER_ID && row.check_date===date && row.mood==="okay"));
    await close();
    await page.goto(base+"?view=today");
    await summary.filter({hasText:"Okay"}).waitFor();
    failLoad=width===1240;
    await page.goto(base+"?view=care");
    await b(page,"Log my mood Save a private check-in").click();
    if(width===1240) {
      await editor.getByRole("alert").getByText("Couldn’t load your saved check-in.").waitFor();
      assert.ok(await b(editor,"Okay").isDisabled(),"Never replace a saved mood if the initial read failed");
      await b(editor,"Retry loading check-in").click();
    }
    await editor.getByText("Saved mood: Okay",{exact:true}).waitFor();
    await b(editor,"More feelings").click();
    assert.ok(await b(editor,"Overwhelmed").isVisible());
    assert.ok(!(await b(editor,"Overwhelmed").textContent()).includes("\u200d"),"Uses a single display glyph");
    await b(editor,"Fewer feelings").click();
    assert.equal(await b(editor,"Overwhelmed").count(),0);
    assert.ok(await b(editor,"Okay").isVisible());
    await close();
    assert.equal(changes.length,2,"Only two explicit save attempts");
    assert.ok(!writes.some(table=>["caregiver_links","guardian_support_requests","private_notes"].includes(table)));
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    assert.ok(dates.includes(date),"Fetched the same saved day that was updated");
    assert.deepEqual(errors,[]);
    await ctx.close();
    console.log(width+"px: Today and Care share one editor; Okay saves, remains selected, and failed saves are not shown as saved.");
  }
} finally { await browser.close(); server.close(); }
