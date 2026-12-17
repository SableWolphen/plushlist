// Run against a local web:sync build using the Playwright install for screen-tour.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {chromium} from "playwright";
import {fixtures, returningSession, serveWww, answerSupabase, keepRealtimeLocal, SUPABASE_HOST, USER_ID} from "./screen-tour.mjs";
import {companionAccountKey} from "../src/companion-account-storage.mjs";

const out=path.resolve(process.argv[3] || "mascot-tour");
fs.mkdirSync(out,{recursive:true});
const server=await serveWww();
const base="http://127.0.0.1:"+server.address().port+"/";
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
try {
  for (const [width,mode] of [[390,"standard"],[320,"system"],[360,"app"]]) {
    const context=await browser.newContext({
      viewport:{width,height:800},isMobile:true,hasTouch:true,serviceWorkers:"block",
      deviceScaleFactor:2,reducedMotion:mode==="system"?"reduce":"no-preference"
    });
    const data=fixtures({dark_mode:mode==="system", reduced_motion:mode==="app"});
    await returningSession(context);
    if(mode==="app")await context.addInitScript(key=>{
      if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({
        days:{},owned:["cloth-1-3"],accessory:"cloth-1-3",layout:{},patches:{0:0},blanket:0
      }));
    },companionAccountKey("room:v1",USER_ID));
    await context.route("**/*",route=>{
      const url=new URL(route.request().url());
      if(url.href.startsWith(base))return route.continue();
      return url.hostname===SUPABASE_HOST?answerSupabase(route,data):route.abort();
    });
    await keepRealtimeLocal(context);
    const tab=await context.newPage();
    const errors=[];
    tab.on("pageerror",error=>errors.push(error.message));
    tab.setDefaultTimeout(6500);
    const date=new Date();
    date.setHours(14,0,0,0);
    await tab.clock.setFixedTime(date);
    const click=name=>tab.getByRole("button",{name, exact:true}).click();
    const shot=async(name,mood)=>{
      const mascot=tab.locator('.lp-character[data-mood="'+mood+'"]:visible').first();
      await mascot.waitFor();
      await mascot.scrollIntoViewIfNeeded();
      const observed=await mascot.evaluate(el=>({
        hidden:el.getAttribute("aria-hidden"),
        width:el.getBoundingClientRect().width,
        motions:el.getAnimations({subtree:true}).map(a=>a.animationName || a.transitionProperty),
        looping:el.getAnimations({subtree:true}).some(a=>!isFinite(a.effect.getTiming().iterations)),
        expression:!!el.querySelector(".lp-moment"),
        overflow:document.scrollingElement.scrollWidth-document.documentElement.clientWidth
      }));
      assert.equal(observed.hidden,"true");
      assert.ok(observed.width>40);
      assert.ok(observed.overflow<=1);
      assert.equal(observed.looping,false);
      assert.equal(observed.expression,["hug","dance","win"].includes(mood));
      if(mode!=="standard"||mood==="sleep"||mood==="rest")assert.deepEqual(observed.motions,[]);
      assert.deepEqual(errors,[]);
      if(mode==="standard")await tab.waitForTimeout(380);
      await tab.screenshot({path:path.join(out,mode+"-"+name+".png")});
      console.log(mode,name,observed.width,observed.motions.join(" "));
    };
    try {
      await tab.goto(base+"?view=today");
      await shot("welcome","hello");
      await click("Done: Brush my teeth");
      await shot("win","win");
      await tab.locator(".pl-storybook-mascot").click();
      await shot("room","hello");
      await click("Give your plush a hug");
      await shot("hug","hug");
      await click("Spend time together");
      await click("Dance");
      await tab.locator(".tr-scene").scrollIntoViewIfNeeded();
      await shot("dance","dance");
      await click("Tuck in");
      await tab.locator(".tr-scene").scrollIntoViewIfNeeded();
      await shot("bedtime","sleep");
      assert.equal(await tab.locator(".tr-scene .lp-blanket").evaluate(el=>getComputedStyle(el).display!=="none"),mode!=="app");
      if(mode==="app"){
        await tab.locator(".tr-scene .pw-quilt").waitFor();
        await click("Today");
        await shot("tucked-today","sleep");
        await tab.locator(".pl-storybook-mascot .pw-quilt").waitFor();
        await tab.locator(".pl-storybook-mascot .pw-cut1").waitFor();
      }
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
  server.close();
}
