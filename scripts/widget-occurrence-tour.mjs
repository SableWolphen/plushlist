import {expandToday} from "./today-options-fixture.mjs";
// Production web entry with a simulated Android bridge/restart. No account,
// provider invocation or network outside this localhost fixture.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { fixtures, returningSession, serveWww, answerSupabase, keepRealtimeLocal, SUPABASE_HOST, USER_ID } from "./screen-tour.mjs";

export async function widgetOccurrenceTour(browser, base) {
  const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:"block"});
  const data=fixtures({});
  const date=data.daily_progress.at(-1).progress_date;
  const errors=[];
  try {
    await returningSession(ctx);
    await keepRealtimeLocal(ctx);
    await ctx.addInitScript(()=>{
      const queue = ()=>JSON.parse(sessionStorage.getItem("synthetic-widget-outbox")||"[]");
      const write = items=>sessionStorage.setItem("synthetic-widget-outbox",JSON.stringify(items));
      const acks=[];
      window.widgetHarness={
        queue,acks,
        push:(action)=>{write([...queue(),action]);document.dispatchEvent(new Event("plushlife-widget-action"));},
      };
      Object.defineProperty(Navigator.prototype,"onLine",{get:()=>sessionStorage.getItem("fixture-widget-offline")!=="yes",configurable:true});
      window.Capacitor={
        isNativePlatform:()=>true,
        getPlatform:()=>"android",
        isPluginAvailable:()=>false,
        PluginHeaders:[{name:"WidgetBridge",methods:[{name:"peekWidgetAction"}]}],
        Plugins:{WidgetBridge:{
          updateWidget:async p=>(window.widgetHarness.snapshot=p,{updated:true}),
          clearWidget:async()=>({}),
          peekWidgetAction:async()=>({action:queue()[0]}),
          acknowledgeWidgetAction:async result=>{
            acks.push(result);
            if(sessionStorage.getItem("fixture-widget-lose-ack")==="yes")return {removed:false};
            if(queue()[0]?.id!==result.id)return {removed:false};
            write(queue().slice(1));
            return {removed:true};
          },
        }},
      };
    });
    await ctx.route("**/*",async route=>{
      const req=route.request(),url=new URL(req.url());
      if(req.url().startsWith(base))return route.continue();
      if(url.hostname!==SUPABASE_HOST)return route.abort();
      if(url.pathname.endsWith("/daily_progress") && ["POST","PATCH"].includes(req.method())){
        throw Error("Synthetic offline widget must never send a write");
      }
      return answerSupabase(route,data);
    });
    const p=await ctx.newPage();
    p.on("pageerror",error=>errors.push(error.message));
    await p.goto(base+"?view=today");
    const until=async(fn,arg)=>{
      for(let i=0;i<120;i++){if(await p.evaluate(fn,arg))return;await new Promise(r=>setTimeout(r,80));}
      throw Error("Widget fixture timed out: "+fn.toString());
    };
    await until(()=>window.widgetHarness.snapshot?.tasks?.length>0);
    const published=await p.evaluate(()=>window.widgetHarness.snapshot);
    assert.equal(published.owner,USER_ID);
    assert.equal(published.day,date);
    const create=(row,patch={})=>({id:`76ec6ffe-2b04-4c79-824e-519a6384533${row}-0`,owner:USER_ID,day:date,taskKey:"tour-teeth",previous:false,completed:true,...patch});
    const queueKey="plushlist-intent-v2-"+USER_ID+":";
    const intents=()=>p.evaluate(prefix=>Object.keys(localStorage).filter(k=>k.startsWith(prefix)).map(k=>JSON.parse(localStorage.getItem(k))).sort((a,b)=>a.order-b.order),queueKey);
    await p.evaluate(()=>{sessionStorage.setItem("fixture-widget-offline","yes");dispatchEvent(new Event("offline"));});
    for(const stale of [create(1,{owner:"00000000-0000-4000-8000-000000000002"}),create(2,{day:"2000-01-01"}),create(3,{taskKey:"removed-key"})]){
      await p.evaluate(action=>window.widgetHarness.push(action),stale);
      await until(id=>window.widgetHarness.acks.some(result=>result.id===id&&!result.saved),stale.id);
      assert.deepEqual(await intents(),[]);
    }
    const tap=create(4);
    await p.evaluate(action=>{
      sessionStorage.setItem("fixture-widget-lose-ack","yes");
      window.widgetHarness.push(action);
    },tap);
    await until(id=>window.widgetHarness.acks.some(result=>result.id===id&&result.saved),tap.id);
    const [first]=await intents();
    assert.deepEqual(first.edits,[{key:"tour-teeth",done:true}]);
    assert.equal(first.progressDate,date);
    assert.equal(await p.evaluate(()=>window.widgetHarness.queue().length),1);
    await p.reload();
    await until(id=>window.widgetHarness.acks.some(result=>result.id===id&&result.saved),tap.id);
    assert.equal((await intents()).length,1,"relaunch after a lost native ack does not repeat the write");
    const undo=p.getByRole("button",{name:"Undo: Brush my teeth",exact:true});
    if(!await undo.isVisible())await expandToday(p);
    await undo.click();
    assert.deepEqual((await intents()).at(-1).edits,[{key:"tour-teeth",done:false}]);
    await p.evaluate(()=>{sessionStorage.removeItem("fixture-widget-lose-ack");document.dispatchEvent(new Event("plushlife-widget-action"));});
    await until(()=>window.widgetHarness.queue().length===0);
    assert.equal((await intents()).length,2,"an ack retry cannot override a newer Undo");
    await p.getByRole("button",{name:"Done: Brush my teeth",exact:true}).waitFor();
    assert.deepEqual(errors,[]);
    console.log("Android widget WebView contract: exact snapshot, wrong owner/date/deleted task rejected, offline restart and lost ack respect Undo.");
  } finally {await ctx.close();}
}

if (process.argv[1]?.endsWith("widget-occurrence-tour.mjs")) {
  const server=await serveWww(), base="http://127.0.0.1:"+server.address().port+"/";
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  try {await widgetOccurrenceTour(browser,base);}
  finally {await browser.close();server.close();}
}
