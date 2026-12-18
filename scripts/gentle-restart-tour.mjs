// Run after web:sync. This browser's account and API traffic are fixture-only.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { answerSupabase, fixtures, keepRealtimeLocal, returningSession, serveWww, SUPABASE_HOST, USER_ID } from "./screen-tour.mjs";
const server=await serveWww(), base="http://127.0.0.1:"+server.address().port+"/";
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
const date="2026-12-18";
try {
  for(const [width,mode] of [[320,"dismiss"],[390,"done"],[1240,"no-tiny"],[390,"empty"]]){
    const context=await browser.newContext({viewport:{width,height:844},isMobile:width<600,hasTouch:width<600,timezoneId:"UTC",reducedMotion:"reduce",serviceWorkers:"block"});
    const data=fixtures({dark_mode:width===320});
    data.user_achievements=[{user_id:USER_ID,last_visit_date:"2026-12-14",unlocked_ids:["classic"],earned_badge_ids:[]}];
    data.daily_progress=[{user_id:USER_ID,progress_date:date,completed_keys:[],updated_at:"2026-12-18T09:00:00Z"}];
    data.daily_check_ins=[{user_id:USER_ID,check_date:date,day_type:"full",mood:"calm",energy:"medium",capacity:"medium"}];
    if(mode!=="no-tiny")data.tracker_tasks.find(task=>task.task_key==="tour-teeth").tiny_label="Rinse your mouth";
    if(mode==="empty")data.tracker_tasks=[];
    const writeKeys=[];
    await returningSession(context);await keepRealtimeLocal(context);
    await context.route("**/*",route=>{
      const req=route.request(),url=new URL(req.url());
      if(req.url().startsWith(base))return route.continue();
      if(url.hostname!==SUPABASE_HOST)return route.abort();
      if(req.method()!=="GET"&&url.pathname.endsWith("/daily_progress")){
        const rows=[req.postDataJSON()].flat();
        for(const row of rows)if(Array.isArray(row.completed_keys))writeKeys.push(row.completed_keys);
      }
      return answerSupabase(route,data);
    });
    const p=await context.newPage();p.setDefaultTimeout(10000);
    await p.clock.setFixedTime(new Date(date+"T15:00:00Z"));
    await p.goto(base+"?view=today");
    const list=p.getByRole("region",{name:"Today's checklist",exact:true});
    const heading=list.getByRole("heading",{name:"Gentle restart",exact:true});
    const next=list.getByRole("list",{name:"Next up",exact:true});
    if(mode==="empty"){
      await list.getByText(/Nothing planned yet/).waitFor();
      assert.equal(await heading.count(),0,"no empty reset prompt");
    }else{
      await heading.waitFor();
      assert.equal(await next.count(),1,"no extra check-off card");
      if(mode==="no-tiny")assert.equal(await next.getByRole("button",{name:"Tiny version",exact:true}).count(),0);
      else await next.getByText("Rinse your mouth",{exact:true}).waitFor();
      assert.equal(writeKeys.length,0,"showing restart doesn't save completion");
      if(mode==="dismiss"){
        await list.getByRole("button",{name:"Swap",exact:true}).press("Enter");
        assert.equal(await next.getByText("Rinse your mouth",{exact:true}).count(),0);
        await list.getByRole("button",{name:"Dismiss",exact:true}).press("Enter");
        await heading.waitFor({state:"hidden"});
        assert.equal(writeKeys.length,0,"swap and dismiss never save completion");
      }
      if(mode==="done"){
        await next.getByRole("button",{name:"Done: Brush my teeth",exact:true}).press("Enter");
        await list.getByRole("button",{name:"Undo completion: Brush my teeth",exact:true}).waitFor();
        assert.equal(await heading.count(),0,"return to the ordinary Today after saving");
        assert.ok(writeKeys.some(keys=>keys.includes("tour-teeth")));
        await list.getByRole("button",{name:"Undo completion: Brush my teeth",exact:true}).press("Enter");
        await list.getByRole("button",{name:"Undo completion: Brush my teeth",exact:true}).waitFor({state:"hidden"});
      }
    }
    assert.ok(await p.evaluate(()=>document.scrollingElement.scrollWidth<=window.innerWidth+1));
    console.log(width+"px: "+mode+" restart passed");
    await context.close();
  }
}finally{
  await browser.close();
  server.closeAllConnections?.();server.close();
}
