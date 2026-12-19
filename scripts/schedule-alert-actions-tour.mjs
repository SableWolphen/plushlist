// Signed-in local Chromium + fake Capacitor. No real notification or network.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { answerSupabase, fixtures, keepRealtimeLocal, returningSession, serveWww, SUPABASE_HOST, USER_ID } from "./screen-tour.mjs";
const server=await serveWww();
const base="http://127.0.0.1:"+server.address().port+"/";
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
const now=new Date();
now.setUTCHours(6,0,0,0);
const date=new Date(now.getTime()+86400000).toISOString().slice(0,10);
const dayId=["sun","mon","tue","wed","thu","fri","sat"][new Date(date+"T12:00:00Z").getUTCDay()];
const pageFor=async({mode="on",width=390}={})=>{
  const ctx=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,timezoneId:"UTC",serviceWorkers:"block"});
  await returningSession(ctx);
  await keepRealtimeLocal(ctx);
  await ctx.addInitScript(({key,mode})=>{
    localStorage.setItem(key,mode);
    const listeners={},pending=new Map();
    window.testNotification={listeners,pending};
    window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>"android",isPluginAvailable:()=>false,Plugins:{
      App:{getLaunchUrl:async()=>null,addListener:async()=>({remove:async()=>{}})},
      LocalNotifications:{
        createChannel:async()=>{},registerActionTypes:async()=>{},checkPermissions:async()=>({display:"granted"}),
        getPending:async()=>({notifications:[...pending.values()]}),
        schedule:async({notifications})=>{for(const n of notifications)pending.set(n.id,n);return {notifications};},
        cancel:async({notifications})=>{for(const n of notifications)pending.delete(n.id);},
        removeAllDeliveredNotifications:async()=>{},
        addListener:(kind,cb)=>{listeners[kind]=cb;return Promise.resolve({remove:async()=>{}});},
      },
    }};
  },{key:"plushlife:personal-schedule-alerts:v1:"+USER_ID,mode});
  const data=fixtures({notifications_enabled:true,reminder_times:["13:00"],discreet_notifications:true,quiet_start:"22:00",quiet_end:"07:00"});
  data.tracker_schedules=[{user_id:USER_ID,day_id:dayId,label:"Demo day",entries:[{time:"17:00",text:"Demo walk"},{time:"",text:"No alert, untimed"}]}];
  data.schedule_exceptions=[];
  await ctx.route("**/*",route=>{
    if(route.request().url().startsWith(base))return route.continue();
    if(new URL(route.request().url()).hostname!==SUPABASE_HOST)return route.abort();
    return answerSupabase(route,data);
  });
  const p=await ctx.newPage();
  await p.clock.install({time:now});
  await p.clock.setFixedTime(now);
  await p.goto(base+"?view=today");
  return {p,ctx};
};
const takeKind=async(p,kind)=>p.evaluate(([kind,date])=>[...window.testNotification.pending.values()].find(n=>n.extra?.plushlifeKind===kind&&n.extra.scheduleDate===date),[kind,date]);
const findKind=async(p,kind)=>{
  for(let i=0;i<70;i++){
    if(await takeKind(p,kind))return;
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  const seen=await p.evaluate(()=>[...window.testNotification.pending.values()].map(n=>n.extra?.plushlifeKind).slice(-30));
  throw Error("No scheduled "+kind+" for "+date+"; saw "+JSON.stringify(seen));
};
const tap=async(p,notification)=>p.evaluate(n=>window.testNotification.listeners.localNotificationActionPerformed({actionId:"tap",notification:n}),notification);
try{
  for(const [mode,kind,width] of [["on","personal-schedule-reminder",320],["morning","personal-schedule-summary",390]]){
    const {p,ctx}=await pageFor({mode,width});
    try{
      await findKind(p,kind);
      const n=await takeKind(p,kind);
      assert.ok(n,"found the real scheduled shape in fake native pending alarms");
      assert.doesNotMatch(JSON.stringify(n),/Demo walk|No alert, untimed/,"discreet payload hides names");
      const otherKind=mode==="on"?"personal-schedule-summary":"personal-schedule-reminder";
      assert.equal(await p.evaluate(kind=>[...window.testNotification.pending.values()].some(n=>n.extra?.plushlifeKind===kind),otherKind),false);
      await tap(p,{...n,extra:{...n.extra,owner:"not-the-signed-in-owner"}});
      assert.equal(await p.getByRole("region",{name:"Schedule",exact:true}).count(),0,"foreign notification cannot open a calendar");
      const issued=new Date(n.schedule.at);
      await p.clock.setFixedTime(issued);
      if (mode==="on") {
        await p.evaluate(notification=>window.testNotification.listeners.localNotificationActionPerformed({actionId:"plushlife-schedule-snooze-10",notification}),n);
        await findKind(p,"personal-schedule-snooze");
        const snoozed=await takeKind(p,"personal-schedule-snooze");
        assert.equal(new Date(snoozed.schedule.at).getTime()-issued.getTime(),10*60*1000);
        assert.equal(await p.getByRole("region",{name:"Schedule",exact:true}).count(),0,"snooze does not navigate to the calendar");
        await p.clock.setFixedTime(new Date(snoozed.schedule.at));
        await tap(p,snoozed);
      } else await tap(p,n);
      const schedule=p.getByRole("region",{name:"Schedule",exact:true});
      await schedule.waitFor();
      assert.equal(await p.getByLabel("Schedule date").inputValue(),date);
      await schedule.getByText("Demo walk",{exact:true}).waitFor();
      console.log(width+"px: "+mode+" scheduled, discreet, exclusive; native tap opened the right signed-in date.");
    } finally {await ctx.close();}
  }
} finally {await browser.close();server.close();}
