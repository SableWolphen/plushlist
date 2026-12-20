import assert from "node:assert/strict";
import { chromium } from "playwright";
import { fixtures, returningSession, serveWww, answerSupabase, keepRealtimeLocal, SUPABASE_HOST } from "./screen-tour.mjs";

const server=await serveWww(), base="http://127.0.0.1:"+server.address().port+"/";
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
try {
  for(const width of [320,1030,1240]) {
    const ctx=await browser.newContext({viewport:{width,height:844},isMobile:width<480,hasTouch:width<480,serviceWorkers:"block"});
    // WebView 83 (stock Android 11) does not implement these runtime helpers.
    await ctx.addInitScript(() => {
      delete Object.hasOwn;
      delete Array.prototype.at;
      delete String.prototype.replaceAll;
    });
    await returningSession(ctx);
    await keepRealtimeLocal(ctx);
    const data=fixtures({dark_mode:width===1030}), errors=[], payments=[];
    await ctx.route("**/*",r=> {
      const url=new URL(r.request().url());
      if(r.request().url().startsWith(base))return r.continue();
      if(url.hostname!==SUPABASE_HOST)return r.abort();
      if(url.pathname.includes("verify-play-subscription"))payments.push(url.pathname);
      return answerSupabase(r,data);
    });
    const p=await ctx.newPage();
    p.on("pageerror",e=>errors.push(e.message));
    p.setDefaultTimeout(9000);
    const b=name=>p.getByRole("button",{name,exact:true});
    for(const view of ["week","care","progress","guardian"]){
      await p.goto(base+"?view="+view);
      await b("Settings").click();
      await p.getByRole("region",{name:"Settings",exact:true}).waitFor();
      await p.keyboard.press("Escape");
    }
    if(width<1100){
      await p.goto(base+"?view=care");
      await b("Start breathing").click();
      const breath=p.getByRole("dialog",{name:/One-Minute Breath/});
      await breath.waitFor();
      const nav=p.getByRole("navigation",{name:"Main navigation",exact:true});
      const navCovered=()=>nav.evaluate(el=>{
        const r=el.getBoundingClientRect();
        const top=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
        return !el.contains(top);
      });
      assert.equal(await navCovered(),true,"A real overlay covers the fixed nav");
      await breath.getByRole("button",{name:"Close care tool"}).click();
      await breath.waitFor({state:"hidden"});
      assert.equal(await navCovered(),false,"Closing restores navigation without leaving it disabled");
    }
    await p.goto(base+"?view=today");
    assert.deepEqual(await p.evaluate(() => [typeof Object.hasOwn, typeof Array.prototype.at, typeof String.prototype.replaceAll]),
      ["undefined", "undefined", "undefined"]);
    await b("Open settings").click();
    await p.getByRole("region",{name:"Settings",exact:true}).waitFor();
    await p.keyboard.press("Escape");
    await b("Open My Plush").click();
    const room=p.getByRole("region",{name:"My Plush and Rewards",exact:true});
    const switcher=room.getByRole("navigation",{name:"My Plush and Rewards"});
    assert.equal(await room.locator(".tb-playroom-balance").count(),0);
    await room.getByRole("button",{name:"Explore Plus",exact:true}).click();
    const sheet=p.getByRole("dialog",{name:"About PlushLife Plus"});
    assert.equal(await sheet.getByRole("link",{name:"View PlushLife on Google Play"}).getAttribute("href"),"https://play.google.com/store/apps/details?id=com.PlushLife");
    assert.equal(await sheet.getByRole("heading",{name:"About PlushLife Plus"}).count(),1);
    assert.equal(await sheet.getByRole("button",{name:/subscribe|purchase/i}).count(),0);
    await p.keyboard.press("Escape");
    await sheet.waitFor({state:"hidden"});
    await room.getByRole("button",{name:"Stitch Shop",exact:true}).click();
    await room.getByRole("heading",{name:"Stitch Shop",exact:true}).waitFor();
    assert.equal(await switcher.getByRole("button",{name:"My Plush",exact:true}).getAttribute("aria-pressed"),"true");
    await room.getByRole("button",{name:"‹ My Plush",exact:true}).click();
    await room.getByRole("heading",{name:"My Plush",exact:true}).waitFor();
    assert.deepEqual(payments,[],"Preview never enters checkout");
    assert.deepEqual(errors,[]);
    await ctx.close();
    console.log(width+"px: Legacy helper-free Settings from five routes, non-purchasable Plus, official Play link and Shop back matched.");
  }
}finally{await browser.close();server.close();}
