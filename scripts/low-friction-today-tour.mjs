// Exact built app, synthetic signed-in records, never sends/invites anyone.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright';
import {answerSupabase, fixtures, keepRealtimeLocal, returningSession, serveWww, SUPABASE_HOST, USER_ID, verifyTabBar} from './screen-tour.mjs';
import {todayOptions,expandToday} from './today-options-fixture.mjs';
const server=await serveWww(), origin=`http://127.0.0.1:${server.address().port}/`;
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
const screenshots=process.argv[3]&&path.resolve(process.argv[3]);
if(screenshots)await fs.mkdir(screenshots,{recursive:true});
const button=(root,name)=>root.getByRole('button',{name,exact:true});
const list=p=>p.getByRole('region',{name:"Today's checklist",exact:true});
const nav=p=>p.viewportSize().width>=1000?p.getByRole('complementary',{name:'Desktop navigation',exact:true}):p.getByRole('navigation',{name:'Main navigation',exact:true});
const shot=async(p,name)=>{if(screenshots)await p.screenshot({path:path.join(screenshots,name+'.png'),animations:'disabled'});};
async function device(width,{invite=false,caretaker=false}={}){
  const ctx=await browser.newContext({viewport:{width,height:844},isMobile:width<600,hasTouch:width<600,reducedMotion:'reduce',serviceWorkers:'block'});
  const data=fixtures({dark_mode:width===320,appearance_theme:width===320?'ocean':null});
  const teeth=data.tracker_tasks.find(t=>t.task_key==='tour-teeth');
  teeth.tiny_label='Rinse your mouth';teeth.essential_on_low_capacity=true;
  if(caretaker)data.tracker_profiles[0].account_type='caretaker';
  if(invite){
    data.caregiver_links=[{id:'incoming-review',owner_user_id:'different-owner',caregiver_email:'tour@example.invalid',label:'Friendly test invite',active:true,accepted_at:null,can_view_progress:false,can_view_tasks:false}];
  }
  const errors=[], writes=[];
  await returningSession(ctx);await keepRealtimeLocal(ctx);
  await ctx.route('**/*',route=>{
    const req=route.request(), u=new URL(req.url()),method=req.method();
    if(req.url().startsWith(origin))return route.continue();
    if(u.hostname!==SUPABASE_HOST)return route.abort();
    if(['POST','PATCH','DELETE'].includes(method))writes.push(u.pathname.split('/').at(-1));
    return answerSupabase(route,data);
  });
  const p=await ctx.newPage();p.setDefaultTimeout(9000);p.on('pageerror',e=>errors.push(e.message));
  await p.goto(origin+'?view=today',{waitUntil:'networkidle'});
  await nav(p).waitFor();
  return {ctx,p,data,errors,writes};
}
async function stableTabs(p){
  if(p.viewportSize().width<1000)await verifyTabBar(p,5);
  // The desktop sidebar also has a Plus shortcut, but it isn't a destination tab.
  assert.deepEqual(await nav(p).locator(':scope > button:not(.pl-shell-plus-entry)').allTextContents(),
    ['Today','Plan','Care','Progress','Guardian']);
}
try{
  for(const width of [320,390,1240]){
    const {ctx,p,errors,writes}=await device(width);
    await stableTabs(p);
    const shell=p.locator('#main-content');
    const banner=p.locator('.pl-storybook-banner');
    assert.equal(await shell.getAttribute('data-pl-dark'),width===320?'true':'false');
    if(width!==320)assert.equal(await shell.getAttribute('data-pl-world'),'none');
    assert.equal(await banner.locator('.pl-storybook-sky,.pl-felt-theme-patch').count(),0);
    assert.match(await banner.locator('h1').evaluate(e=>getComputedStyle(e).fontFamily),/Quicksand/i);
    const tools=banner.getByRole('button',{name:/^(Dress up Plush|PlushLife Plus|Open settings)$/});
    for(const control of await tools.all()){
      const box=await control.boundingBox();
      assert.ok(box&&box.width>=44&&box.height>=44);
    }
    assert.equal(await tools.count(),3);
    const next=list(p).locator('[data-focused-step=true]');
    const tiny=button(next,'Tiny version');
    await tiny.waitFor();
    assert.equal(await next.count(),1);
    const done=button(next,'Done: Brush my teeth');
    assert.equal((await done.innerText()).trim(),'');
    assert.equal((await button(list(p),'Finish next step: Brush my teeth').innerText()).trim(),'Done');
    for(const control of [button(list(p),'Options'),tiny,done]){
      const box=await control.boundingBox();assert.ok(box&&box.width>=44&&box.height>=44);
    }
    assert.equal(await list(p).getByRole('button',{name:'2 min timer'}).count(),0);
    assert.equal(await list(p).getByRole('button',{name:'Help me decide'}).count(),0);
    assert.equal(await p.locator('.pl-first-minute-support,.pl-badge-toast,#plushlife-growth-toast').count(),0);
    assert.equal(await p.getByRole('button',{name:'Review Guardian invitation'}).count(),0);
    const plush=button(p,'Open My Plush');
    assert.ok(await plush.isVisible());
    const [nextBox,plushBox]=await Promise.all([next.boundingBox(),plush.boundingBox()]);
    assert.ok(nextBox&&plushBox&&nextBox.y+nextBox.height<=plushBox.y,'Next up is visually ahead of My Plush at '+width+'px');
    await tiny.press('Enter');
    assert.equal(await tiny.getAttribute('aria-pressed'),'true');
    await next.getByText('Rinse your mouth',{exact:true}).waitFor();
    assert.equal(await done.count(),1);
    assert.equal(await next.getByText('Tiny version of Brush my teeth. Uses the same checkmark.',{exact:true}).count(),1);
    await shot(p,`tiny-${width}`);
    const options=await todayOptions(p);
    assert.ok(await options.evaluate(d=>d.matches(':modal')));
    if(width===390)await shot(p,'options-390');
    await button(options,'Skip for now').press('Enter');
    await options.waitFor({state:'hidden'});
    assert.equal(await button(list(p),'Options').evaluate(e=>e===document.activeElement),true);
    assert.equal(await button(list(p),'Tiny version').count(),0);
    assert.equal(writes.filter(t=>['tracker_tasks','daily_progress','caregiver_links'].includes(t)).length,0);
    assert.ok(await expandToday(p));
    assert.ok(await list(p).getByRole('button',{name:/^Done:/}).count()>=2);
    await stableTabs(p);
    await button(nav(p),'Care').click();
    const people=p.getByRole('region',{name:'Guardian support',exact:true});
    await people.waitFor();
    await button(people,'Open Guardian').click();
    await p.getByRole('heading',{name:'Your Guardians',exact:true}).waitFor();
    assert.equal(await button(nav(p),'Guardian').getAttribute('aria-current'),'page');
    await stableTabs(p);
    await button(nav(p),'Today').click();
    await button(p,'Open settings').click();
    await p.getByRole('button',{name:/Guardian Manage people you trust/}).click();
    await p.getByRole('heading',{name:'Your Guardians',exact:true}).waitFor();
    await stableTabs(p);
    assert.deepEqual(errors,[]);
    await ctx.close();
    console.log(`${width}px: visible Done and configured Tiny, real Options, local suggestion rotation, stable five tabs, and working Care/Settings Guardian links.`);
  }
  for(const caretaker of [false,true]){
    const {ctx,p,errors,writes}=await device(390,{invite:true,caretaker});
    await stableTabs(p);
    if(caretaker){
      await button(nav(p),'Care').click();
      await button(p.getByRole('region',{name:'Guardian support',exact:true}),'Review invitation').click();
    }else{
      await button(p,'Review Guardian invitation').click();
    }
    await button(p,'Accept invitation').waitFor();
    assert.equal(await button(p,'Decline').count(),1);
    assert.deepEqual(writes.filter(t=>t==='caregiver_links'),[]);
    await stableTabs(p);assert.deepEqual(errors,[]);
    await ctx.close();
  }
  console.log('Real pending invitations remain reviewable for both roles; no sharing changes or messages sent.');
}finally{await browser.close();server.closeAllConnections();server.close();}
