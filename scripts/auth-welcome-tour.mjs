#!/usr/bin/env node
// Runs the built signed-out app against an isolated local auth fixture. No
// mail, tokens, account actions or OAuth requests leave the browser fixture.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { PLUS_SUMMARY, PLUS_WITHOUT } from "../src/plush-gold.js";
import { SUPABASE_HOST, answerSupabase, fixtures, keepRealtimeLocal, serveWww, session } from "./screen-tour.mjs";

const EMAIL = "sam@example.invalid";

export async function authWelcomeTour(browser, base, output) {
  await mkdir(output, {recursive:true});
  for (const [name, size, start] of [
    ["auth-phone", {width:390,height:844}, ""],
    ["auth-narrow", {width:320,height:610}, "login.html?create=1"],
    ["auth-desktop", {width:1200,height:800}, "login.html"],
  ]) {
    const context = await browser.newContext({ viewport:size, reducedMotion:"reduce", serviceWorkers:"block" });
    try {
      const data=fixtures({onboarding_complete:true});
      const requests=[];
      let failedCreateRequest=false;
      const fixture={...session()};
      await keepRealtimeLocal(context);
      await context.route("**/*", async route => {
        const req=route.request(), u=new URL(req.url());
        if (req.url().startsWith(base)) {
          // The home route adds this link after React renders. Prove that a
          // slow but successful download is not mistaken for missing contrast.
          if (name==="auth-phone" && u.pathname.endsWith("/assets/login-redesign.css"))
            await new Promise(resolve=>setTimeout(resolve,650));
          return route.continue();
        }
        if (u.hostname!==SUPABASE_HOST) return route.abort();
        const send=(body,status=200)=>route.fulfill({status,contentType:"application/json",headers:{"access-control-allow-origin":"*"},body:JSON.stringify(body)});
        if (u.pathname==="/auth/v1/otp") {
          const payload=req.postDataJSON();
          requests.push({type:"otp",payload});
          if (!payload.create_user || !failedCreateRequest) {
            if (payload.create_user) failedCreateRequest=true;
            return send({code:"server_error",msg:"Mock unavailable"},400);
          }
          return send({});
        }
        if (u.pathname==="/auth/v1/verify") {
          const payload=req.postDataJSON();
          requests.push({type:"verify",payload});
          return payload.token==="123456" ? send(fixture) : send({code:"otp_expired",msg:"Mock expired"},400);
        }
        if (u.pathname==="/auth/v1/token" && u.searchParams.get("grant_type")==="password") {
          requests.push({type:"password",payload:req.postDataJSON()});
          return send(fixture);
        }
        return answerSupabase(route,data);
      });
      const tab=await context.newPage();
      const errors=[];
      tab.on("pageerror",error=>errors.push(error.message));
      tab.setDefaultTimeout(12000);
      await tab.goto(base+start);
      if (name==="auth-phone") {
        await tab.getByRole("heading",{name:"A cozy habit and routine tracker",exact:true}).waitFor();
        const surface=()=>tab.evaluate(()=>getComputedStyle(document.querySelector(".pl-landing-start-actions")).backgroundColor);
        let loaded=await surface();
        for(let attempt=0;attempt<100 && loaded!=="rgb(255, 250, 241)";attempt++) {
          await new Promise(resolve=>setTimeout(resolve,75));
          loaded=await surface();
        }
        assert.equal(loaded,"rgb(255, 250, 241)");
        const demoEntry=tab.getByRole("button",{name:"Try the demo",exact:true});
        const start=tab.getByRole("region",{name:"Start using PlushLife"}).getByRole("button",{name:"Create account",exact:true});
        const skip=tab.getByRole("link",{name:"Skip to main content",exact:true});
        assert.equal(await skip.getAttribute("href"),"#landing-main-content");
        await tab.keyboard.press("Tab");
        await tab.locator("a.skip-link:focus").waitFor();
        await tab.keyboard.press("Enter");
        await tab.locator("main#landing-main-content:focus").waitFor();
        await tab.keyboard.press("Tab");
        const playEntry=tab.getByRole("region",{name:"Start using PlushLife"}).getByRole("link",{name:"Get it on Google Play",exact:true});
        assert.equal(await playEntry.getAttribute("href"),"https://play.google.com/store/apps/details?id=com.PlushLife");
        assert.equal(await playEntry.evaluate(link=>link===document.activeElement),true);
        assert.ok((await playEntry.boundingBox()).height>=44,"Play entry needs a 44px tap target");
        for (const [name,link] of [["Privacy","./legal.html#privacy"],["Terms","./legal.html#terms"],["Get support","./support.html"]]) {
          const links=tab.getByRole("link",{name,exact:true});
          assert.equal(await links.count(),1,name+" appears once on the public homepage");
          assert.equal(await links.getAttribute("href"),link);
          assert.equal(await tab.getByRole("contentinfo").getByRole("link",{name,exact:true}).count(),1);
        }
        assert.equal(await tab.getByRole("heading",{name:"Invite someone you trust",exact:true}).count(),1);
        for (const target of [demoEntry,start,tab.getByRole("button",{name:"Sign in",exact:true})]) {
          assert.ok((await target.boundingBox()).height>=44,"Public choices need a 44px tap target");
        }
        assert.equal(await tab.getByLabel("Email address").count(),0,"Don't ask for an email before choosing an account action");
        await tab.screenshot({path:path.join(output,name+"-public-home.png")});
        await demoEntry.focus();
        await tab.keyboard.press("Enter");
        await tab.locator("#landing-demo-title:focus").waitFor();
        const checkbox=tab.getByRole("button",{name:"Drink some water",exact:true});
        const progress=tab.getByRole("progressbar",{name:"Demo progress"});
        await tab.getByText("Try a step to wake up Plush.",{exact:true}).waitFor();
        await checkbox.click();
        await tab.getByText("Plush is cheering you on!",{exact:true}).waitFor();
        assert.equal(await tab.locator(".landing-demo-plush img").evaluate(img=>getComputedStyle(img).animationName),"none","Respect reduced motion");
        assert.equal(await checkbox.getAttribute("aria-pressed"),"true");
        assert.equal(await progress.getAttribute("aria-valuenow"),"25");
        await checkbox.click();
        assert.equal(await checkbox.getAttribute("aria-pressed"),"false");
        assert.equal(await progress.getAttribute("aria-valuenow"),"0");
        const demo=tab.getByRole("region",{name:/Try a tiny PlushLife/});
        await checkbox.click();
        await demo.getByRole("button",{name:"Reset",exact:true}).click();
        assert.equal(await progress.getAttribute("aria-valuenow"),"0");
        const finishDemo=async () => {
          for (const task of ["Drink some water","Brush my teeth","Stretch for five minutes","Prepare one thing for tomorrow"]) {
            await demo.getByRole("button",{name:task,exact:true}).click();
          }
        };
        await finishDemo();
        await demo.getByText("You finished the demo!",{exact:true}).waitFor();
        const firstRoutine=demo.getByRole("button",{name:"Create account",exact:true});
        const play=demo.getByRole("link",{name:"Get it on Google Play",exact:true});
        assert.equal(await play.getAttribute("href"),"https://play.google.com/store/apps/details?id=com.PlushLife");
        await tab.setViewportSize({width:320,height:610});
        assert.ok((await firstRoutine.boundingBox()).height>=44);
        assert.equal(await tab.evaluate(()=>document.documentElement.scrollWidth),320);
        await firstRoutine.scrollIntoViewIfNeeded();
        await tab.screenshot({path:path.join(output,name+"-public-demo-finish.png")});
        await demo.getByRole("button",{name:"Try it again",exact:true}).click();
        await tab.locator("#landing-demo-title:focus").waitFor();
        assert.equal(await progress.getAttribute("aria-valuenow"),"0");
        assert.deepEqual(requests,[],"Demo is local only");
        await tab.setViewportSize(size);
        await tab.screenshot({path:path.join(output,name+"-public-demo.png")});
        await finishDemo();
        await firstRoutine.click();
        await tab.locator("h1:focus").filter({hasText:"Create your account"}).waitFor();
        await skip.focus();
        await tab.keyboard.press("Enter");
        await tab.locator("main#landing-main-content:focus").waitFor();
        for (const name of ["Privacy","Terms","Get support"]) {
          assert.equal(await tab.getByRole("navigation",{name:"Account help"}).getByRole("link",{name,exact:true}).count(),1);
        }
        assert.deepEqual(requests,[],"Account entry does not send a network request");
        await tab.getByRole("button",{name:"Back to PlushLife",exact:true}).click();
        const pricingCopy=PLUS_WITHOUT+" Plus adds "+PLUS_SUMMARY;
        await tab.getByText(pricingCopy,{exact:true}).waitFor();
        const support=await context.newPage();
        await support.goto(base+"support.html");
        await support.getByText("What does PlushLife Plus add?",{exact:true}).click();
        await support.getByText(pricingCopy+" You can preview them before subscribing.",{exact:true}).waitFor();
        await support.close();
        await tab.getByRole("button",{name:"I have a Guardian invitation",exact:true}).click();
        await tab.getByRole("heading",{name:"Open your Guardian invitation",exact:true}).waitFor();
        await tab.locator("h1:focus").waitFor();
        assert.equal(await tab.getByLabel("Email address").getAttribute("aria-describedby"),"guardian-auth-guide");
        await tab.getByText("Shared tasks stay private until you accept.",{exact:false}).waitFor();
        assert.deepEqual(requests,[],"opening Guardian guidance does not sign in, create an account or send an email");
        await tab.setViewportSize({width:320,height:610});
        assert.equal(await tab.evaluate(()=>document.documentElement.scrollWidth),320);
        await tab.screenshot({path:path.join(output,name+"-guardian-entry.png")});
        await tab.setViewportSize(size);
        await tab.getByRole("button",{name:"Back to PlushLife",exact:true}).click();
        await tab.getByRole("button",{name:"Sign in",exact:true}).click();
        await tab.getByRole("heading",{name:"Welcome back",exact:true}).waitFor();
        assert.equal(await tab.getByRole("link",{name:"Continue with Google",exact:true}).getAttribute("href"),"./login.html?provider=google");
        await tab.getByRole("button",{name:"Use a password instead",exact:true}).click();
        await tab.getByRole("heading",{name:"Sign in with a password",exact:true}).waitFor();
        await tab.getByLabel("Email address").fill(EMAIL);
        await tab.getByLabel("Password",{exact:true}).fill("fixture-old-password");
        await tab.getByRole("button",{name:"Forgot password? Get a code instead",exact:true}).click();
        await tab.getByRole("heading",{name:"Welcome back",exact:true}).waitFor();
        await tab.locator("input[type=email]:focus").waitFor();
        assert.equal(await tab.getByLabel("Email address").inputValue(),EMAIL);
        assert.equal(await tab.getByLabel("Password",{exact:true}).count(),0);
        assert.deepEqual(requests,[],"opening recovery cannot send mail or submit a password");
        await tab.getByRole("button",{name:"Email me a code",exact:true}).click();
        await tab.getByText("Couldn't send the code. Please try again.",{exact:true}).waitFor();
        assert.equal(requests.shift().payload.create_user,false,"Returning email cannot create an account");
        await tab.getByRole("button",{name:"Back to PlushLife",exact:true}).click();
        await tab.locator("h1:focus").filter({hasText:"A cozy habit and routine tracker"}).waitFor();
        await start.click();
        await tab.locator("h1:focus").filter({hasText:"Create your account"}).waitFor();
        assert.equal(await tab.getByRole("link",{name:"Continue with Google",exact:true}).getAttribute("href"),"./login.html?provider=google&create=1");
      }
      const heading=name==="auth-desktop"?"Welcome back":"Create your account";
      await tab.getByRole("heading",{name:heading,exact:true}).waitFor();
      const layout=()=>tab.evaluate(()=>({
        w:document.documentElement.clientWidth,
        full:document.documentElement.scrollWidth,
        button:document.querySelector(".pl-google-action")?.getBoundingClientRect().height,
        body:getComputedStyle(document.querySelector(".pl-toybox-auth .pl-welcome-auth")).backgroundColor,
      }));
      let dimensions=await layout();
      for(let attempt=0;attempt<100 && dimensions.body!=="rgb(255, 250, 241)";attempt++){
        await new Promise(resolve=>setTimeout(resolve,75));
        dimensions=await layout();
      }
      assert.equal(dimensions.w,dimensions.full,name+" horizontal overflow");
      assert.ok(dimensions.button >= 44);
      assert.equal(dimensions.body,"rgb(255, 250, 241)");
      await tab.screenshot({path:path.join(output,name+"-entry.png")});
      if (name==="auth-desktop") {
        await tab.getByRole("button",{name:"Use a password instead"}).click();
        await tab.getByRole("heading",{name:"Sign in with a password",exact:true}).waitFor();
        assert.equal(await tab.evaluate(()=>document.activeElement.id),"email");
        await tab.getByLabel("Email address").fill(EMAIL);
        await tab.getByLabel("Password",{exact:true}).fill("browser-fixture-only");
        await tab.getByRole("button",{name:"Show password",exact:true}).click();
        assert.equal(await tab.getByLabel("Password",{exact:true}).getAttribute("type"),"text");
        await tab.getByRole("button",{name:"Hide password",exact:true}).click();
        await tab.getByRole("button",{name:"Sign in",exact:true}).click();
        await tab.getByRole("button",{name:"Open My Plush"}).waitFor();
        assert.equal(requests[0]?.type,"password");
      } else {
        if (name==="auth-narrow") {
          const signIn=tab.getByRole("button",{name:"Sign in",exact:true});
          await signIn.focus();
          await tab.keyboard.press("Space");
          await tab.getByRole("heading",{name:"Welcome back",exact:true}).waitFor();
        }
        const create=tab.getByRole("button",{name:"Create account",exact:true});
        await create.focus();
        await tab.keyboard.press("Space");
        assert.ok(await create.evaluate(button=>document.activeElement===button),"Account choice keeps keyboard focus");
        await tab.keyboard.press("Tab");
        await tab.locator(".pl-google-action:focus").waitFor();
        await tab.getByRole("heading",{name:"Create your account",exact:true}).waitFor();
        assert.equal(await tab.getByRole("button",{name:"Create account",exact:true}).getAttribute("aria-pressed"),"true");
        assert.equal(await tab.getByRole("button",{name:"Use a password instead"}).isVisible(),false);
        await tab.screenshot({path:path.join(output,name+"-create.png")});
        const email=tab.getByLabel("Email address");
        await email.fill(EMAIL);
        await tab.getByRole("button",{name:"Email me a code",exact:true}).click();
        await tab.getByText(/^(We )?couldn't send the code\. Please try again\.$/i).waitFor();
        assert.equal(await tab.getByLabel("Email code (6–8 digits)").isVisible(),false);
        await tab.getByRole("button",{name:"Email me a code",exact:true}).click();
        await tab.getByRole("heading",{name:"Check your email",exact:true}).waitFor();
        const code=tab.getByLabel("Email code (6–8 digits)");
        await code.waitFor();
        await tab.locator("input[autocomplete=one-time-code]:focus").waitFor();
        assert.equal(await email.getAttribute("readonly"),"");
        assert.equal(await tab.getByRole("button",{name:/Send again in/}).isEnabled(),false);
        await tab.screenshot({path:path.join(output,name+"-email-code.png")});
        await code.fill("222222");
        await tab.getByRole("button",{name:"Verify and continue"}).click();
        await tab.getByText("That code didn’t work. Check the latest email or request a new code.",{exact:true}).waitFor();
        await tab.getByRole("button",{name:"Change email"}).click();
        await tab.getByRole("heading",{name:"Create your account",exact:true}).waitFor();
        await tab.locator("input[type=email]:focus").waitFor();
        await tab.getByRole("button",{name:"Enter your code",exact:true}).click();
        await tab.getByRole("heading",{name:"Check your email",exact:true}).waitFor();
        await code.fill("123456");
        await tab.getByRole("button",{name:"Verify and continue"}).click();
        await tab.getByRole("button",{name:"Open My Plush"}).waitFor();
        assert.equal(requests.filter(x=>x.type==="otp").length,2,"Already sent code must not issue another OTP request");
        assert.ok(requests.filter(x=>x.type==="otp").every(x=>x.payload.email===EMAIL && x.payload.create_user===true));
      }
      assert.deepEqual(errors,[]);
    } finally { await context.close(); }
  }

  // Check Google button starts the already-supported Google flow, and the
  // conditional native route still opens its PKCE verifier. Do not load a provider.
  for (const native of [false,true]) {
    const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block"});
    try {
      if (native) await context.addInitScript(()=>{
        window.Capacitor={isNativePlatform:()=>true,Plugins:{App:{addListener(){},getLaunchUrl:async()=>null}}};
        window.open=(url,target)=>{window.__mockGoogleOpen={url,target};return {}};
      });
      await keepRealtimeLocal(context);
      const attempted=[], recoveryRequests=[];
      await context.route("**/*", route=>{
        const req=route.request(), u=new URL(req.url());
        if (req.url().startsWith(base)) return route.continue();
        if (u.hostname!==SUPABASE_HOST) return route.abort();
        if(u.pathname==="/auth/v1/otp"){
          recoveryRequests.push(req.postDataJSON());
          return route.fulfill({status:400,json:{msg:"Mock unavailable"},headers:{"access-control-allow-origin":"*"}});
        }
        if(u.pathname==="/auth/v1/authorize"){
          attempted.push(u);
          return route.fulfill({status:200,contentType:"text/html",body:"<title>Mock Google OAuth destination</title>"});
        }
        return answerSupabase(route,fixtures());
      });
      const tab=await context.newPage();
      if(native){
        await tab.goto(base);
        await tab.getByRole("button",{name:"I have a Guardian invitation",exact:true}).click();
        await tab.getByRole("heading",{name:"Open your Guardian invitation",exact:true}).waitFor();
        await tab.getByText("Shared tasks stay private until you accept.",{exact:false}).waitFor();
        assert.deepEqual(recoveryRequests,[],"native Guardian guidance sends no email");
        await tab.goto(base);
        await tab.getByRole("button",{name:"Use a password instead",exact:true}).click();
        await tab.getByLabel("Email address").fill(EMAIL);
        await tab.getByRole("button",{name:"Forgot password? Get a code instead",exact:true}).click();
        await tab.getByText("Use an email code to sign in to your existing account.",{exact:true}).waitFor();
        assert.deepEqual(recoveryRequests,[],"native recovery choice also sends nothing by itself");
        await tab.getByRole("button",{name:"Email me a code",exact:true}).click();
        await tab.getByText("Couldn't send the code. Please try again.",{exact:true}).waitFor();
        assert.equal(recoveryRequests.length,1);
        assert.equal(recoveryRequests[0]?.email,EMAIL);
        assert.equal(recoveryRequests[0]?.create_user,false,"recovering a native account never creates a new one");
      }
      await tab.goto(base+"login.html?create=1");
      await tab.getByRole("button",{name:"Continue with Google",exact:true}).click();
      if (native) {
        let opened;
        for (let checks=0; checks<40 && !opened; checks++) {
          opened=await tab.evaluate(()=>window.__mockGoogleOpen);
          if(!opened) await new Promise(resolve=>setTimeout(resolve,50));
        }
        assert.ok(opened,"Native Google handoff opened");
        const url=new URL(opened.url);
        assert.equal(opened.target,"_system");
        assert.equal(url.searchParams.get("provider"),"google");
        assert.equal(url.searchParams.get("redirect_to"),"plushlife://login-callback");
        assert.equal(url.searchParams.get("code_challenge_method"),"s256");
        assert.ok(url.searchParams.get("code_challenge"));
        assert.equal(attempted.length,0);
      } else {
        await tab.waitForURL(/\/auth\/v1\/authorize/);
        assert.equal(attempted.length,1);
        assert.equal(attempted[0].searchParams.get("provider"),"google");
        assert.equal(attempted[0].searchParams.get("redirect_to"),base);
      }
    } finally { await context.close(); }
  }
  console.log("Auth welcome tour: phones/desktop, email verification + invalid/retry/cooldown/focus, returning password, web Google and native PKCE launch (all mocked).");
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const server=await serveWww(), browser=await chromium.launch();
  try {await authWelcomeTour(browser,`http://127.0.0.1:${server.address().port}/`,path.resolve(process.argv[3]||"auth-welcome-tour"));}
  finally {await browser.close();server.close();}
}
