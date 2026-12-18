// Built Settings entry only, with synthetic auth, readback and Play bridge.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { fixtures,serveWww,answerSupabase,keepRealtimeLocal,SUPABASE_HOST,session,STORAGE_KEY,USER_ID } from "./screen-tour.mjs";
import { PLUS_TESTER_EMAILS } from "../src/plush-gold.js";

const www=path.resolve(process.argv[2]||"www");
const tester="synthetic-store@example.invalid";
const allowed=fs.readdirSync(path.join(www,"assets","chunks")).filter(file=>file.endsWith(".js")&&fs.readFileSync(path.join(www,"assets","chunks",file),"utf8").includes(PLUS_TESTER_EMAILS[0]));
assert.ok(allowed.length);
const server=await serveWww(www);
const base="http://127.0.0.1:"+server.address().port+"/";
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
for(const variant of ["public","no-config","cancel","verify-readback","unconfirmed","entitlement-error"]){
  const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:"block"});
  try{
    const actor=session();actor.user.email=variant==="public"?"normal@example.invalid":tester;
    const parts=actor.access_token.split(".");
    parts[1]=Buffer.from(JSON.stringify({...JSON.parse(Buffer.from(parts[1],"base64url")),email:actor.user.email})).toString("base64url");
    actor.access_token=parts.join(".");
    const data=fixtures({}), calls=[];
    await ctx.addInitScript(({actor,key,variant})=>{
      localStorage.setItem(key,JSON.stringify(actor));
      window.fixtureCalls=[];
      window.Capacitor={getPlatform:()=>"android",isNativePlatform:()=>true,isPluginAvailable:()=>false, Plugins:{
        PlushBilling:{
          getProducts:async()=>{
            window.fixtureCalls.push("native-prices");
            return { productId:"plushlife_plus",plans:[{basePlanId:"plus-yearly",offerId:null,pricingPhases:[
              {formattedPrice:"CA$42.99",priceAmountMicros:42990000,currencyCode:"CAD",billingPeriod:"P1Y",recurrenceMode:1}
            ]},{basePlanId:"plus-monthly",offerId:"unreviewed-trial",pricingPhases:[
              {formattedPrice:"Free",priceAmountMicros:0,currencyCode:"CAD",billingPeriod:"P1M",recurrenceMode:2}
            ]}] };
          },
          purchase:async()=>{window.fixtureCalls.push("native-sheet");return variant==="cancel"?{status:"cancelled"}:{status:"purchased",purchaseToken:"synthetic-purchase"};},
        }
      }};
    },{actor,key:STORAGE_KEY,variant});
    await keepRealtimeLocal(ctx);
    await ctx.route("**/*",route=>{
      const request=route.request(),url=new URL(request.url()),file=url.pathname.split("/").at(-1);
      const reply=(payload,status=200)=>route.fulfill({status,json:payload,headers:{"access-control-allow-origin":"*","cache-control":"no-store"}});
      if(request.url().startsWith(base)){
        if(allowed.includes(file))return route.fulfill({contentType:"text/javascript",body:fs.readFileSync(path.join(www,"assets","chunks",file),"utf8").replaceAll(PLUS_TESTER_EMAILS[0],tester)});
        return route.continue();
      }
      if(url.hostname!==SUPABASE_HOST)return route.abort();
      if(request.method()==="OPTIONS")return route.fulfill({status:204,headers:{"access-control-allow-origin":"*","access-control-allow-headers":"*"}});
      if(url.pathname.startsWith("/auth/v1/"))return reply(url.pathname.includes("/token")?actor:actor.user);
      if(url.pathname.endsWith("/entitlements")){
        assert.equal(url.searchParams.get("user_id"),"eq."+USER_ID);
        calls.push("status");
        return variant==="entitlement-error"?reply({message:"synthetic event error"},500):reply(data.entitlements||[]);
      }
      if(url.pathname.endsWith("/verify-play-subscription")){
        const body=request.postDataJSON();calls.push(body.action);
        if(body.action==="readiness")return variant==="no-config"?reply({ok:false,reason:"not_open"},503):reply({ok:true,checkoutReady:true});
        assert.equal(body.purchaseToken,"synthetic-purchase");
        if(variant==="verify-readback")data.entitlements=[{user_id:USER_ID,provider:"google_play",product_id:"plushlife_plus:plus-yearly",
          status:"active",expires_at:"2099-01-01T00:00:00Z",last_verified_at:new Date().toISOString()}];
        return reply({ok:true,plan:"plushplus"});
      }
      return answerSupabase(route,data);
    });
    const p=await ctx.newPage(),errors=[];
    p.on("pageerror",error=>errors.push(error.message));p.setDefaultTimeout(10000);
    await p.goto(base+"?view=today");
    await p.getByRole("button",{name:"Open settings",exact:true}).first().click();
    await p.getByRole("textbox",{name:"Search settings"}).fill("PlushLife Plus");
    await p.getByRole("button",{name:/PlushLife Plus/}).first().click();
    const store=p.getByRole("region",{name:"PlushLife Plus plan"});
    if(variant==="public"){
      await store.getByRole("button",{name:"Purchases aren’t open yet"}).waitFor();
      assert.deepEqual(calls,[]);
      assert.deepEqual(await p.evaluate(()=>window.fixtureCalls),[]);
    }else if(variant==="entitlement-error"){
      await store.getByRole("button",{name:"Retry access check"}).waitFor();
      assert.ok(!calls.includes("readiness"));
      assert.deepEqual(await p.evaluate(()=>window.fixtureCalls),[]);
    }else{
      const check=store.getByRole("button",{name:"Check Google Play prices"});
      await check.waitFor();
      assert.ok(!calls.includes("readiness"),"opening Settings alone does not preflight");
      assert.deepEqual(await p.evaluate(()=>window.fixtureCalls),[]);
      await check.click();
      if(variant==="no-config"){
        await store.getByText(/No purchase was opened/).waitFor();
        assert.deepEqual(await p.evaluate(()=>window.fixtureCalls),[]);
      }else{
        const quote=store.getByRole("button",{name:"Yearly · CA$42.99 (CAD) every year"});
        await quote.waitFor();
        assert.equal(await store.getByRole("button",{name:/Monthly|free for the first/}).count(),0);
        await quote.click();
        if(variant==="cancel"){
          await store.getByText("No purchase made.",{exact:true}).waitFor();
          assert.equal(calls.includes("verify"),false);
        }else if(variant==="verify-readback"){
          await store.getByRole("button",{name:"Manage subscription"}).waitFor().catch(async e=>{console.log(calls,await store.innerText(),errors);throw e;});
          assert.ok(calls.lastIndexOf("status")>calls.indexOf("verify"));
        }else{
          await store.getByText(/Plus isn’t confirmed yet/).waitFor();
          assert.equal(await store.getByRole("button",{name:"Manage subscription"}).count(),0);
          assert.equal(await check.count(),0,"no repeat buy after an unconfirmed payment");
        }
        assert.deepEqual(await p.evaluate(()=>window.fixtureCalls),["native-prices","native-sheet"]);
      }
    }
    assert.deepEqual(errors,[]);console.log("Plus Settings synthetic browser passed:",variant);
  } finally {await ctx.close();}
}
await browser.close();server.close();
