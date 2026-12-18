import {expandToday} from "./today-options-fixture.mjs";
// Built-app exercise with synthetic storage and a loopback web server only.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { answerSupabase, fixtures, keepRealtimeLocal, returningSession, serveWww, SUPABASE_HOST, USER_ID } from './screen-tour.mjs';
const server=await serveWww();
const origin=`http://127.0.0.1:${server.address().port}/`;
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
const screenshots=process.argv[3]&&path.resolve(process.argv[3]);
if(screenshots)await fs.mkdir(screenshots,{recursive:true});
const ownerKey=`plushlife:habit-studio:${USER_ID}:v1`;
const otherKey='plushlife:habit-studio:another-fixture-owner:v1';
const sequence=['tour-teeth','tour-walk','tour-read'];
const button=(scope,name)=>scope.getByRole('button',{name,exact:true});
const dialog=p=>p.getByRole('dialog').filter({has:button(p,'Back to Today')});
const allRows=expandToday;
async function start(width,{own=true,routine=sequence,offline=false,rest=false,prior=false,nativeBridge=false}={}){
  const ctx=await browser.newContext({viewport:{width,height:844},isMobile:width<600,hasTouch:width<600,reducedMotion:'reduce',serviceWorkers:'block'});
  const data=fixtures({dark_mode:width===320,appearance_theme:width===320?'ocean':null}), writes=[];
  const day=data.daily_progress.at(-1).progress_date,yesterday=data.daily_progress[0].progress_date;
  const original=JSON.stringify(data.daily_progress.slice(0,-1));
  const amount={amount:2,minimum:true,stretch:false,unit:'pages',note:'',at:yesterday+'T12:00:00Z'};
  const seed={routine,logs:{[yesterday]:{'tour-read':amount}},
    ...(prior?{routineRun:{date:yesterday,keys:sequence,visits:{'tour-teeth':'done'},paused:true,last:'tour-teeth'}}:{})};
  if(rest)data.daily_check_ins.push({user_id:USER_ID,check_date:day,mood:'tired',energy:'low',capacity:'low',day_type:'rest'});
  await returningSession(ctx);await keepRealtimeLocal(ctx);
  await ctx.addInitScript(({ownerKey,otherKey,seed,own})=>{
    if(!sessionStorage.getItem('routine-fixture-seeded')){
      sessionStorage.setItem('routine-fixture-seeded','1');
      if(own)localStorage.setItem(ownerKey,JSON.stringify(seed));
      localStorage.setItem(otherKey,JSON.stringify({routine:['tour-water']}));
    }
  },{ownerKey,otherKey,seed,own});
  await ctx.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url()),method=request.method();
    if(request.url().startsWith(origin))return route.continue();
    if(url.hostname!==SUPABASE_HOST)return route.abort();
    if(method==='GET'&&url.pathname.endsWith('/daily_check_ins')&&url.searchParams.get('check_date')?.startsWith('eq.')){
      const entries=data.daily_check_ins.filter(row=>row.check_date===url.searchParams.get('check_date').slice(3));
      if(entries.length)return route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(entries[0])});
    }
    if(['POST','PATCH','DELETE'].includes(method)){
      const name=url.pathname.split('/').at(-1);
      writes.push({name,method});
      if(name==='daily_progress'){
        const body=request.postDataJSON(),date=url.searchParams.get('progress_date')?.slice(3)||body.progress_date;
        const item=data.daily_progress.find(row=>row.progress_date===date);
        if(item&&method==='PATCH')Object.assign(item,body);
        if(!item&&method==='POST')data.daily_progress.push(body);
        const result=data.daily_progress.find(row=>row.progress_date===date);
        if(result)return route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify([result])});
      }
    }
    return answerSupabase(route,data);
  });
  if(nativeBridge)await ctx.addInitScript(()=>{
    const trace=window.__routineBackTrace={history:0,exit:0};
    window.history.back=()=>{trace.history++;};
    window.Capacitor={
      isNativePlatform:()=>true,getPlatform:()=>'android',
      Plugins:{App:{
        addListener:(name,listener)=>{
          if(name==='backButton')window.__routineNativeBack=listener;
          return Promise.resolve({remove:()=>Promise.resolve()});
        },
        exitApp:()=>{trace.exit++;return Promise.resolve();}
      }}
    };
  });
  const p=await ctx.newPage();p.setDefaultTimeout(5000);
  await p.goto(origin+'?view=today', {waitUntil:'networkidle'});
  await p.getByRole('region',{name:"Today's checklist"}).waitFor();
  if(offline){
    await ctx.setOffline(true);
    await p.waitForFunction(()=>!navigator.onLine);
  }
  return {ctx,p,data,writes,day,yesterday,amount,original};
}
async function local(p,key=ownerKey){return p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);}
async function testTap(target){const b=await target.boundingBox();assert.ok(b&&b.width>=44&&b.height>=44,JSON.stringify(b));}
try{
  for(const width of [320,390,1240]){
    const native=width===390;
    const {ctx,p,data,writes,day,yesterday,amount,original}=await start(width,{nativeBridge:native});
    const shortcut=button(p,'Start my routine');await shortcut.waitFor();await testTap(shortcut);
    assert.equal(await p.locator('.pl-routine-shortcut').count(),1);
    assert.equal((await local(p)).routineRun,undefined,'view does not start the routine');
    if(native){
      await p.waitForFunction(()=>typeof window.__routineNativeBack==='function');
      assert.deepEqual(await p.evaluate(()=>{window.__routineNativeBack({canGoBack:true});return window.__routineBackTrace;}),{history:1,exit:0},'ordinary Back still uses history when no routine is open');
    }
    assert.ok(await shortcut.evaluate(el=>el.closest('.pl-storybook-today')),'shortcut belongs within compact checklist');
    await shortcut.press('Enter');
    const sheet=dialog(p); await sheet.waitFor();
    await sheet.getByRole('heading',{name:'Brush my teeth'}).waitFor();
    for(const item of await sheet.getByRole('button').all())await testTap(item);
    const backHit=await button(sheet,'Back to Today').evaluate(el=>{const b=el.getBoundingClientRect();return el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));});
    assert.equal(backHit,true,'native top layer keeps Back above fixed navigation');
    assert.ok(await sheet.evaluate(el=>el.matches(':modal')));

    assert.equal(await sheet.evaluate(el=>el.getBoundingClientRect().left<0||el.getBoundingClientRect().right>innerWidth+1),false);
    assert.equal(await sheet.evaluate(el=>document.activeElement===el||el.contains(document.activeElement)),true);
    await p.keyboard.press('Tab');
    assert.equal(await sheet.evaluate(el=>el.contains(document.activeElement)),true);
    await p.keyboard.press('Escape');await sheet.waitFor({state:'hidden'});
    assert.equal((await local(p)).routineRun.date,day);
    const continueButton=button(p,'Continue my routine');
    assert.equal(await continueButton.evaluate(el=>document.activeElement===el),true,'Escape restores focus');
    await continueButton.press('Enter');await sheet.getByRole('heading',{name:'Brush my teeth'}).waitFor();
    if(native)assert.deepEqual(await p.evaluate(()=>{window.__routineNativeBack({canGoBack:true});return window.__routineBackTrace;}),{history:1,exit:0},'actual built bridge dispatch closes the routine without route back or exit');
    else assert.equal(await p.evaluate(()=>{
      const escape=new KeyboardEvent('keydown',{key:'Escape'});
      document.dispatchEvent(escape);
      return escape.plushlifeHandled===true;
    }),true,'document Escape contract consumed');
    await sheet.waitFor({state:'hidden'});
    assert.equal(await continueButton.evaluate(el=>document.activeElement===el),true,'hardware Back restores focus');
    assert.equal((await local(p)).routineRun.date,day,'hardware Back does not discard the saved step');
    if(native)assert.deepEqual(await p.evaluate(()=>{window.__routineNativeBack({canGoBack:true});return window.__routineBackTrace;}),{history:2,exit:0},'ordinary Back resumes after the one dismissal');
    await continueButton.press('Enter');await sheet.getByRole('heading',{name:'Brush my teeth'}).waitFor();
    if(screenshots)await p.screenshot({path:path.join(screenshots,`routine-${width}.png`),animations:'disabled'});
    if(width===390){
      const storedBeforePark=await local(p);
      const networkBeforePark=writes.filter(item=>item.name==='daily_progress').length;
      await button(sheet,'Park for later').press('Enter');
      const parkedTitle=sheet.getByRole('heading',{name:'Short walk outside'});await parkedTitle.waitFor();
      for(let i=0;i<20&&!await parkedTitle.evaluate(el=>el===document.activeElement);i++)await p.waitForTimeout(30);
      const headingFocus=await parkedTitle.evaluate(el=>({focused:el===document.activeElement,outline:getComputedStyle(el).outlineStyle,boxShadow:getComputedStyle(el).boxShadow}));
      assert.deepEqual(headingFocus,{focused:true,outline:'none',boxShadow:'none'},'heading focus announces the step without an input-like ring');
      assert.deepEqual((await local(p)).routineRun.keys,['tour-walk','tour-read','tour-teeth']);
      assert.deepEqual((await local(p)).routineRun.visits,{});
      assert.deepEqual((await local(p)).routine,sequence,'parking does not edit the reusable routine');
      assert.equal(writes.filter(item=>item.name==='daily_progress').length,networkBeforePark);
      if(screenshots)await p.screenshot({path:path.join(screenshots,'routine-park-390.png'),animations:'disabled'});
      await button(sheet,'Undo park').press('Enter');
      await sheet.getByRole('heading',{name:'Brush my teeth'}).waitFor();
      assert.deepEqual(await local(p),storedBeforePark);
      await button(sheet,'Pause routine').click();
      await sheet.getByRole('heading',{name:'My routine is paused'}).waitFor();
      assert.equal((await local(p)).routineRun.paused,true);
      await p.reload({waitUntil:'networkidle'});
      await button(p,'Resume my routine').click();await sheet.getByRole('heading',{name:'Brush my teeth'}).waitFor();
      await button(sheet,'Done · next step').click();
      await sheet.getByRole('heading',{name:'Short walk outside'}).waitFor();
      assert.equal((await local(p)).routineRun.visits['tour-teeth'],'done');
      const checkWrites=writes.filter(x=>x.name==='daily_progress').length;
      assert.equal(checkWrites,1,'One check records one existing progress operation');
      await button(sheet,'Skip this step').click();
      await sheet.getByRole('heading',{name:'Read a few pages'}).waitFor();
      assert.equal((await local(p)).routineRun.visits['tour-walk'],'skip');
      assert.equal(writes.filter(x=>x.name==='daily_progress').length,checkWrites,'skip has no checkoff write');
      await button(sheet,'Done · finish routine').click();
      await sheet.getByRole('heading',{name:'Routine finished'}).waitFor();
      await sheet.getByText('2 done · 1 skipped',{exact:true}).waitFor();
      await sheet.getByText(/^Earned today: \d+ Stitches$/).waitFor();
      assert.equal(await p.locator('.pl-badge-toast,#plushlife-growth-toast').count(),0);
      assert.deepEqual(data.daily_progress.at(-1).completed_keys,['tour-water','tour-teeth','tour-read']);
      assert.equal(JSON.stringify(data.daily_progress.slice(0,-1)),original,'prior habit history unchanged');
      assert.deepEqual((await local(p)).logs[yesterday]['tour-read'],amount,'private partial log untouched');
      assert.deepEqual(await local(p,otherKey),{routine:['tour-water']},'other owner storage untouched');
      await button(sheet,'Back to Today').click();await sheet.waitFor({state:'hidden'});
      await button(p,'View my routine result').click();await sheet.getByText('2 done · 1 skipped',{exact:true}).waitFor();
      assert.equal(writes.filter(x=>x.name==='daily_progress').length,2,'opening result does not duplicate the checkoff');
      if(screenshots)await p.screenshot({path:path.join(screenshots,'routine-result-390.png'),animations:'disabled'});
    }
    console.log(`${width}px: 44px targets, keyboard, focus restore, one shortcut.`);
    await ctx.close();
  }
  for(const config of [{own:false},{routine:['not-on-this-date']},{rest:true}]){
    const {ctx,p}=await start(390,config);
    await allRows(p);
    assert.equal(await p.locator('.pl-routine-shortcut').count(),0,`ineligible routine is not filler: ${JSON.stringify(config)}`);
    await ctx.close();
  }
  const {ctx,p,day,writes}=await start(390,{offline:true,prior:true});
  await button(p,'Start my routine').click();const sheet=dialog(p);
  await sheet.getByRole('heading',{name:'Brush my teeth'}).waitFor();
  assert.equal((await local(p)).routineRun.date,day,'prior paused run does not become debt');
  await button(sheet,'Done · next step').click();
  await sheet.getByRole('heading',{name:'Short walk outside'}).waitFor();
  assert.equal((await local(p)).routineRun.visits['tour-teeth'],'done');
  assert.equal(writes.filter(x=>x.name==='daily_progress').length,0,'offline work does not make a request');
  await ctx.close();
  console.log('Pass: saved start/pause/reload/resume/skip/finish/result, no ritual filler, private history/account isolation, and offline day rollover.');
} finally{
  await browser.close();server.closeAllConnections();server.close();
}
