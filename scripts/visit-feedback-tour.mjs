import assert from "node:assert/strict";
import { chromium } from "playwright";
import { fixtures, returningSession, keepRealtimeLocal, serveWww, answerSupabase, SUPABASE_HOST, USER_ID } from "./screen-tour.mjs";
const server=await serveWww();
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
try {
  for (const dismissal of [false,true]) {
    const data=fixtures({timezone:"UTC"});
    const ctx=await browser.newContext({viewport:{width:320,height:560},timezoneId:"UTC",serviceWorkers:"block",isMobile:true,hasTouch:true});
    await returningSession(ctx);
    await keepRealtimeLocal(ctx);
    const key="plushlife:account:"+USER_ID+":gentle-ask:stop-question:v1";
    await ctx.addInitScript(key=>{if (!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify({days:["2025-01-01","2025-01-02"]}));},key);
    const calls=[];
    await ctx.route("https://"+SUPABASE_HOST+"/**", async route=>{
      const req=route.request();
      if (new URL(req.url()).pathname.endsWith("/feedback_messages")) {
        assert.equal(req.method(),"POST");
        calls.push(req.postDataJSON());
        return route.fulfill({status:calls.length===1?503:201,contentType:"application/json",body:calls.length===1?'{"message":"Try again"}':'[]'});
      }
      return answerSupabase(route,data);
    });
    const page=await ctx.newPage();
    await page.goto("http://127.0.0.1:"+server.address().port+"/?view=today");
    const card=page.getByRole("region",{name:"Feedback",exact:true});
    await card.getByText("How did that feel?").waitFor();
    const dimensions=await card.boundingBox();
    assert.ok(dimensions.x>=0 && dimensions.x+dimensions.width <=321);
    assert.equal(await page.getByRole("dialog").count(),0);
    if (dismissal) await card.getByRole("button",{name:"Not now"}).click();
    else {
      const send=card.getByRole("button",{name:"Send feedback"});
      assert.ok(await send.isDisabled());
      await card.getByRole("button",{name:"Confusing"}).click();
      await card.getByRole("textbox").fill("Finding a feature was hard.");
      assert.equal(calls.length,0);
      await send.click();
      await card.getByRole("alert").getByText("Couldn’t send your feedback. Try again.").waitFor();
      assert.equal(await card.getByRole("textbox").inputValue(),"Finding a feature was hard.");
      await send.click();
      await card.getByText("Thanks. Your feedback was sent.").waitFor();
      assert.deepEqual(calls,[{user_id:USER_ID,message:"[First visits] Confusing · Finding a feature was hard."},{user_id:USER_ID,message:"[First visits] Confusing · Finding a feature was hard."}]);
    }
    await page.reload();
    await page.getByRole("region",{name:"Today's checklist"}).waitFor();
    assert.equal(await card.count(),0);
    assert.equal(calls.length,dismissal?0:2);
    await ctx.close();
  }
  console.log("Visit feedback: 320px nonmodal, explicit payload, retry, skip and no duplicate.");
} finally { await browser.close(); server.close(); }
