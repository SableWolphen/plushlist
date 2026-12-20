// node scripts/sign-in-tour.mjs www [output]
// Both real mobile entry points, the bundled SDK and only local, synthetic replies.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { fixtures, session, serveWww, answerSupabase, keepRealtimeLocal, SUPABASE_HOST } from "./screen-tour.mjs";

const server=await serveWww();
const base="http://127.0.0.1:"+server.address().port+"/";
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
async function test(path,width,height,mode) {
  const ctx=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,serviceWorkers:"block"});
  try {
    const data=fixtures({}), calls=[], errors=[];
    await keepRealtimeLocal(ctx);
    await ctx.route("**/*", route=>{
      const request=route.request(), url=new URL(request.url());
      if (request.url().startsWith(base)) return route.continue();
      if (url.hostname!==SUPABASE_HOST) return route.abort();
      if (request.method()==="POST" && url.pathname.startsWith("/auth/v1/")) {
        const body=request.postDataJSON(), endpoint=url.pathname.split("/").at(-1);
        calls.push(endpoint);
        const rejected=endpoint==="verify" && body.token!=="345678" || endpoint==="token" && body.password!=="fixture-success";
        const throttled=mode==="limited" && endpoint==="otp";
        return route.fulfill({
          status:throttled?429:rejected?400:200,contentType:"application/json",headers:{"access-control-allow-origin":"*"},
          body:JSON.stringify(throttled ? {message:"rate limit, after 42 seconds",code:"over_email_send_rate_limit"} : rejected ? {message:"invalid",code:"invalid_credentials"} : endpoint==="otp"?{}:session())
        });
      }
      return answerSupabase(route,data);
    });
    if (mode==="limited") await ctx.addInitScript(()=>{
      localStorage.setItem("plushlife:appearance-mode:v1","dark");
      localStorage.setItem("plushlife-login-theme",JSON.stringify({world:"dino"}));
    });
    if (mode==="native") await ctx.addInitScript(()=>{
      window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>"android",Plugins:{}};
    });
    const p=await ctx.newPage();
    p.setDefaultTimeout(8500);
    p.on("pageerror",e=>errors.push(e.message));
    await p.goto(base+path);
    const form=p.locator(".pl-welcome-auth"), email=form.getByLabel("Email address",{exact:true});
    const btn=name=>form.getByRole("button",{name,exact:true});
    const status=form.getByRole("status");
    const check=async stage=>{
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),stage+" should fit");
      assert.ok(await form.locator("button:visible,a:visible,input:visible").evaluateAll(els=>els.every(el=>
        el.getBoundingClientRect().height>=44 && (el.innerText || el.getAttribute("aria-label") || el.labels?.length)
      )),stage+" all interactive controls need a name and 44px height");
      if(process.argv[3]) await p.screenshot({path:process.argv[3]+"/"+(path?"login":"home")+"-"+width+"-"+stage+".png"});
    };
    if (!path && mode!=="native") {
      await p.getByRole("heading",{name:"A cozy habit and routine tracker",exact:true}).waitFor();
      await p.getByRole("button",{name:"Sign in",exact:true}).click();
    }
    await btn("Sign in").waitFor();
    await check("initial");
    assert.match(await form.locator(".pl-auth-privacy").innerText(),/Guardian invite\? Use the email your friend entered\./);
    if (mode==="native") {
      await p.waitForSelector("html.plushlife-native-landing");
      assert.equal(await p.locator(".landing-detail-section:visible").count(),0);
    }
    await btn("Email me a code").click();
    assert.equal(await email.evaluate(el=>el===document.activeElement),true);
    assert.deepEqual(calls,[]);
    if (mode==="password") {
      await email.fill("mock@example.invalid");
      await btn("Use a password instead").click();
      const password=form.getByLabel("Password",{exact:true});
      await password.fill("not-a-real-password");
      await btn("Show password").click();
      assert.equal(await password.getAttribute("type"),"text");
      await btn("Hide password").click();
      assert.equal(await password.getAttribute("type"),"password");
      await check("password");
      await password.press("Enter");
      await status.filter({hasText:/didn’t work/}).waitFor();
      await password.fill("fixture-success");
      await password.press("Enter");
      await p.locator(".pl-app-bottom-nav").waitFor();
      assert.deepEqual(calls,["token","token"]);
    } else {
      await btn("Create account").focus();
      await p.keyboard.press("Enter");
      assert.equal(await btn("Create account").getAttribute("aria-pressed"),"true");
      assert.equal(await btn("Use a password instead").count(),0);
      await email.fill("mock@example.invalid");
      await email.press("Enter");
      const code=form.getByLabel(/Email code/);
      await code.waitFor();
      await p.waitForFunction(()=>document.activeElement?.autocomplete==="one-time-code");
      assert.ok(await email.evaluate(el=>el.readOnly));
      await check("code");
      assert.deepEqual(calls,["otp"]);
      assert.ok(await btn(/Send again in/).isDisabled());
      if(mode==="limited") assert.match(await status.innerText(),/Too many requests/);
      await code.fill("1x2");
      await code.press("Enter");
      await status.filter({hasText:/6–8 digit/}).waitFor();
      assert.deepEqual(calls,["otp"]);
      await btn("Change email").click();
      assert.ok(await email.isEditable());
      await email.fill("other@example.invalid");
      assert.ok(await form.getByRole("button",{name:/Send again in/}).isDisabled());
      await email.fill("mock@example.invalid");
      await btn("Enter your code").click();
      await code.fill("123456");
      await code.press("Enter");
      await status.filter({hasText:/didn’t work/}).waitFor();
      await code.fill("345678");
      await code.press("Enter");
      await p.locator(".pl-app-bottom-nav").waitFor();
      assert.equal(calls.filter(x=>x==="otp").length,1);
    }
    assert.deepEqual(errors,[]);
    console.log("OK",path||"/",width,mode,calls.join(","));
  } finally {await ctx.close();}
}
try {
  for(const path of ["","login.html"]) {
    await test(path,320,640,"password");
    await test(path,360,720,"otp");
    await test(path,390,844, path ? "limited" : "native");
  }
} finally {await browser.close();server.close();}
