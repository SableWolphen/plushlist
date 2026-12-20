// Exercises real signed-in screens using isolated sample data; never reaches services.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { fixtures, returningSession, serveWww, answerSupabase, keepRealtimeLocal, SUPABASE_HOST } from "./screen-tour.mjs";
const out=process.argv[3] || "/tmp/plush-settings-preview";
mkdirSync(out,{recursive:true});
const server=await serveWww();
const origin="http://127.0.0.1:"+server.address().port+"/";
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
try {
  for(const width of [320,390,1280]){
    const context=await browser.newContext({viewport:{width,height:840},serviceWorkers:"block",reducedMotion:"reduce"});
    await returningSession(context);
    await keepRealtimeLocal(context);
    const data=fixtures({appearance_theme:null});
    const signouts=[];
    await context.route("**/*",route=>{
      const url=new URL(route.request().url());
      if(url.href.startsWith(origin))return route.continue();
      if(url.hostname!==SUPABASE_HOST)return route.abort();
      if(url.pathname=== "/auth/v1/logout" && route.request().method()==="POST"){
        signouts.push(url.searchParams.get("scope"));
        return route.fulfill({status:204,headers:{"access-control-allow-origin":"*"}});
      }
      return answerSupabase(route,data);
    });
    const page=await context.newPage();
    page.setDefaultTimeout(9000);
    const errors=[];
    page.on("pageerror",error=>errors.push(error.message));
    const button=name=>page.getByRole("button",{name,exact:typeof name==="string"});
    await page.goto(origin+"?view=today");
    await button("Open settings").first().click();
    await button(/Help & Feedback/).click();
    const urgent=button("Urgent help & crisis resources");
    await urgent.waitFor();
    const aboveFeedback=await urgent.evaluate(node=>!!(node.compareDocumentPosition(document.querySelector("textarea[aria-label='Your feedback']"))&Node.DOCUMENT_POSITION_FOLLOWING));
    assert.ok(aboveFeedback,"Urgent help is before the feedback form");
    await urgent.click();
    const crisis=page.getByRole("dialog",{name:"💙 PlushSafety"});
    await crisis.getByRole("button",{name:"Call 911",exact:true}).waitFor();
    assert.equal(await crisis.locator("a[href^='tel:']").count(),0);
    await crisis.getByRole("button",{name:"Close 💙 PlushSafety",exact:true}).click();
    await crisis.waitFor({state:"hidden"});
    await button("Back to settings").click();
    await button(/Text & accessibility/).click();
    await page.getByText("Larger text",{exact:true}).waitFor();
    await button("Back to settings").click();
    await button(/Appearance & comfort/).click();
    const appearance=page.getByRole("group",{name:"Appearance options"});
    await appearance.getByRole("button",{name:/Customize Today/}).waitFor();
    assert.equal(await appearance.locator("details").count(),0);
    if(width===390)await page.screenshot({path:out+"/visible-appearance.png"});
    await appearance.getByRole("button",{name:/Phone widget/}).click();
    await page.getByText("Home-screen widget",{exact:false}).first().waitFor();
    await button("Back to settings").click();
    await button(/Notifications & Reminders/).click();
    await button(/Quiet hours & wording/).click();
    await page.getByLabel("Starts",{exact:true}).waitFor();
    await button("Back to Reminders").click();
    await button(/Rest & Vacation/).waitFor();
    await button("Back to settings").click();
    await button(/Account & sync/).click();
    await page.getByText("Syncs with your account",{exact:true}).waitFor();
    await page.getByText("Also saved to your account",{exact:true}).waitFor();
    await button("Sign out other devices").click();
    await page.getByText(/This device stays signed in/).waitFor();
    assert.deepEqual(signouts,[],"review must not sign out devices");
    await button("Cancel").click();
    assert.equal(await button("Confirm sign out").count(),0);
    await button("See backup and restore options").click();
    await page.getByText("Switching devices?",{exact:true}).waitFor();
    await page.getByText(/Habit goals and amounts are for your records only/).waitFor();
    await page.getByText(/It can’t restore anything/).waitFor();
    await button(/Restore from backup/).waitFor();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(width===390)await page.screenshot({path:out+"/backup.png"});
    await button("Check account sync").click();
    await page.getByText("Also saved to your account",{exact:true}).waitFor();
    if(width===390)await page.screenshot({path:out+"/sync.png"});
    assert.deepEqual(errors,[]);
    console.log("Settings clarity passed at "+width+"px");
    await context.close();
  }
} finally {await browser.close(); server.close();}
