// Exercise real Settings UI with a fully local Supabase fixture. Do not send
// live feedback or assert delivery when the backend has not confirmed it.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import {
  USER_ID, SUPABASE_HOST, answerSupabase, fixtures, keepRealtimeLocal, returningSession, serveWww,
} from "./screen-tour.mjs";

const server=await serveWww();
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
const base=`http://127.0.0.1:${server.address().port}/`;
const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:"block"});
try {
  await returningSession(context);
  await keepRealtimeLocal(context);
  const data=fixtures({onboarding_complete:true});
  const writes=[];
  await context.route("**/*", route=>{
    const req=route.request(), url=new URL(req.url());
    if(req.url().startsWith(base))return route.continue();
    if(url.hostname!==SUPABASE_HOST)return route.abort();
    if(req.method()==="POST"&&url.pathname==="/rest/v1/feedback_messages"){
      writes.push(req.postDataJSON());
      assert.ok(req.headers().authorization?.startsWith("Bearer "),"feedback is sent under an authenticated session");
      // Permission failure stands in for a rejected request, then retry succeeds.
      if(writes.length===1)return route.fulfill({status:403,json:{code:"42501",message:"Synthetic policy refusal"},headers:{"access-control-allow-origin":"*"}});
    }
    return answerSupabase(route,data);
  });
  const p=await context.newPage();
  const errors=[];
  p.on("pageerror",error=>errors.push(error.message));
  await p.goto(base+"?view=today");
  await p.getByRole("button",{name:"Open settings",exact:true}).click();
  await p.getByRole("button",{name:/Help & Feedback/}).click();
  await p.getByText("Help & Feedback",{exact:true}).waitFor();
  const feedback=p.getByRole("textbox",{name:"Your feedback",exact:true});
  const send=p.getByRole("button",{name:/Send feedback/});
  await send.click();
  await p.getByRole("status").filter({hasText:"Write a little something first"}).waitFor();
  assert.equal(writes.length,0,"empty feedback writes nothing");
  const note="Synthetic feedback: improving room controls.";
  await feedback.fill(" "+note+"  ");
  await send.click();
  await p.getByRole("status").filter({hasText:/Couldn't send that just now. Please try again/}).waitFor();
  assert.equal(await feedback.inputValue()," "+note+"  ","failed send retains the draft for retry");
  assert.equal(await p.getByText("Thank you",{exact:false}).count(),0);
  await send.click();
  await p.getByRole("status").filter({hasText:/Thank you.*this was sent/}).waitFor();
  assert.equal(await feedback.inputValue(),"","only confirmed sends clear the field");
  assert.deepEqual(writes,[{user_id:USER_ID,message:note},{user_id:USER_ID,message:note}]);
  assert.deepEqual(errors,[]);
  console.log("Settings Feedback: authenticated owner, blank blocked, rejection retains draft, successful retry clears.");
} finally {
  await context.close();
  await browser.close();
  server.closeAllConnections();
  server.close();
}
