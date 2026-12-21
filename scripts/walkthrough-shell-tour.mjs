import assert from "node:assert/strict";
import {chromium} from "playwright";
import {answerSupabase,fixtures,keepRealtimeLocal,returningSession,serveWww,SUPABASE_HOST} from "./screen-tour.mjs";
const server=await serveWww(),base="http://127.0.0.1:"+server.address().port+"/";
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
try{
  for(const [width,dark,theme] of [[320,true,null],[390,false,"pink"],[1024,true,"ocean"],[1240,false,null]]){
    const context=await browser.newContext({viewport:{width,height:845},hasTouch:width<600,isMobile:width<600,serviceWorkers:"block"});
    await returningSession(context);await keepRealtimeLocal(context);
    const data=fixtures({dark_mode:dark,appearance_theme:theme});
    const billing=[],errors=[];
    await context.route("**/*",route=>{
      const u=new URL(route.request().url());
      if(route.request().url().startsWith(base))return route.continue();
      if(/billing|verify.*purchase/i.test(u.pathname)&&route.request().method()!=="GET")billing.push(u.pathname);
      return u.hostname===SUPABASE_HOST ? answerSupabase(route,data) : route.abort();
    });
    const page=await context.newPage();page.on("pageerror",error=>errors.push(error.message));
    for(const view of ["today","week","care","progress","guardian"]){
      await page.goto(base+"?view="+view);
      const plus=page.getByRole("button",{name:"PlushLife Plus",exact:true});
      await plus.waitFor();
      assert.equal(await plus.count(),1,view+": only one visible global entry");
      const bounds=await plus.boundingBox();
      assert.ok(bounds&&bounds.height>=44&&bounds.x>=0&&bounds.x+bounds.width<=width&&bounds.y<350,view+": visible, top-aligned and touch sized");
      if(view==="today"){
        const mascot=page.getByRole("button",{name:"Dress up Plush",exact:true});
        const settings=page.getByRole("button",{name:"Open settings",exact:true});
        assert.ok((await mascot.boundingBox()).x+(await mascot.boundingBox()).width<=bounds.x+1);
        assert.ok(bounds.x+bounds.width<=(await settings.boundingBox()).x+1);
      }
      const dialog=page.getByRole("dialog",{name:/PlushLife Plus/});
      assert.equal(await dialog.count(),0,"no automatic paywall");
      await plus.click();await dialog.waitFor();
      assert.equal(await dialog.getByRole("button",{name:"Close Plus plans",exact:true}).count(),1);
      await page.keyboard.press("Escape");await dialog.waitFor({state:"hidden"});
      // A locator waits for focus without string evaluation (blocked by the app CSP).
      await plus.and(page.locator(":focus")).waitFor();
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    }
    assert.deepEqual(billing,[]);
    assert.deepEqual(errors,[]);
    await context.close();
    console.log(width+"px: five tabs, top Plus, explicit open/close, no checkout or overflow.");
  }
} finally{await browser.close();server.close();}
