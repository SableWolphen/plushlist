const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm');
const React=require('react'),Renderer=require('react-test-renderer'),esbuild=require('esbuild');
global.React=React;
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'gentle-onboarding-'));
esbuild.buildSync({entryPoints:['src/components/gentle-onboarding.jsx'],bundle:true,platform:'node',format:'cjs',outfile:path.join(temp,'panel.cjs')});
const {GentleOnboarding}=require(path.join(temp,'panel.cjs'));
const source=fs.readFileSync('src/app-source.jsx','utf8');
const start=source.indexOf('  const completeOnboarding = async (');
const finish=source.indexOf('  const saveNativePushToken',start);
const completeSource=source.slice(start,finish);
assert.ok(!source.includes('setTimeout(() => setCheckInPopupOpen(true)'), 'sign-in never auto-opens a check-in');
assert.ok(!source.includes('setDailyJournalPromptOpen(true)'), 'evening does not auto-open the journal');
const {dayIdForDate,taskIsScheduledForDate}=require('../assets/plush-schedule.js');
let taskTools,onboardingSensoryPatch;
function fixture({name='Cozy',mode='cozy',tasks=[],failPreferences=false}={}){
  const state={writes:[],messages:[],steps:[],busy:[],preferences:{notifications_enabled:false},failPreferences};
  const context={currentAccountIdRef:{current:'test-owner'},user:{id:'test-owner'},displayNameDraft:name,onboardingMode:mode,onboardingReason:null,onboardingStep:1,comfortItemDraft:'',trackerTasks:tasks,...taskTools,onboardingSensoryPatch,taskAddAttemptsRef:{current:new Map()},crypto:require('node:crypto'),dayIdForDate,preferences:state.preferences,cozyComfort:{status:'error'},onboardingSaving:{current:false},onboardedOnDateRef:{current:null},period:{date:'2026-10-31'},CURRENT_CHANGELOG_VERSION:'test',Date,
    setOnboardingMessage:value=>state.messages.push(value),setOnboardingStep:value=>state.steps.push(value),setOnboardingBusy:value=>state.busy.push(value),setTrackerTasks:value=>context.trackerTasks=value,setPreferences:value=>context.preferences=value,setTrackerProfile:value=>state.profile=value,setSupportViewMode:()=>{},setDashboard:value=>state.dashboard=value,invitedSupportLinks:[],loadSupportOwner:async()=>{},
    supabase:{from(table){let payload;const q={upsert(value){payload=value;return q},insert(value){payload=value;return q},select(){return q},single(){return q},then(resolve,reject){state.writes.push({table,payload});return Promise.resolve().then(async()=>{await state.beforeResponse?.(table);return {data:payload,error:table==='app_preferences'&&state.failPreferences?new Error('offline'):null};}).then(resolve,reject)}};return q;}}};
  vm.createContext(context);vm.runInContext(completeSource+'\nglobalThis.finish=completeOnboarding;',context);
  return {state,context};
}
(async()=>{
  taskTools=await import('../src/task-add-once.mjs');
  ({onboardingSensoryPatch}=await import('../src/onboarding-sensory.mjs'));
  let calls=0,mode;
  let tree;const props={name:'',onName(){},reason:null,onReason(){},mode:'cozy',onMode:value=>mode=value,onFinish:()=>calls++,busy:false};
  await Renderer.act(async()=>{tree=Renderer.create(React.createElement(GentleOnboarding,props));});
  assert.equal(tree.root.findByProps({type:'submit'}).props.disabled,true);
  await Renderer.act(async()=>tree.root.findByType('form').props.onSubmit({preventDefault(){}}));assert.equal(calls,0);
  await Renderer.act(async()=>tree.update(React.createElement(GentleOnboarding,{...props,name:'Sable'})));
  await Renderer.act(async()=>tree.root.findByType('form').props.onSubmit({preventDefault(){}}));assert.equal(calls,1,'optional question can be skipped');
  await Renderer.act(async()=>tree.root.findAllByType('button').find(b=>b.children.join('').includes('Guardian invitations')).props.onClick());assert.equal(mode,'supporter');
  await Renderer.act(async()=>tree.update(React.createElement(GentleOnboarding,{...props,name:'Sable',busy:true})));
  await Renderer.act(async()=>tree.root.findByType('form').props.onSubmit({preventDefault(){}}));assert.equal(calls,1,'busy prevents duplicate submissions');
  await Renderer.act(async()=>tree.unmount());
  let petSaved="",finished=0;
  const naming={...props,name:"Robin",onSavePlushName:async value=>{petSaved=value;return false},onFinish:()=>finished++};
  await Renderer.act(async()=>{tree=Renderer.create(React.createElement(GentleOnboarding,naming));});
  Renderer.act(()=>tree.root.findByProps({placeholder:"Your plush"}).props.onChange({target:{value:"  Acorn "}}));
  await Renderer.act(async()=>tree.root.findByType("form").props.onSubmit({preventDefault(){}}));
  assert.equal(petSaved,"Acorn");assert.equal(finished,0);assert.ok(tree.root.findByProps({role:"alert"}));
  await Renderer.act(async()=>tree.update(React.createElement(GentleOnboarding,{...naming,onSavePlushName:async()=>true})));
  await Renderer.act(async()=>tree.root.findByType("form").props.onSubmit({preventDefault(){}}));
  assert.equal(finished,1);
  Renderer.act(()=>tree.unmount());
  const empty=fixture({name:'  '});await empty.context.finish();assert.equal(empty.state.writes.length,0);
  const blank=fixture();await blank.context.finish();
  assert.equal(blank.context.onboardedOnDateRef.current,'2026-10-31','a brand-new person is not greeted by a second popup on their first day');
  assert.equal(blank.state.steps.at(-1),0);assert.equal(blank.context.trackerTasks.length,0,'No task or habit is added by default');
  assert.equal(blank.context.preferences.notifications_enabled,false);
  assert.ok(!blank.state.writes.some(x=>x.table==='cozy_profiles'),'comfort service cannot block onboarding');

  // Go through the real form, persistence handler and calendar logic. An unfinished
  // draft is part of the submission even if the person never tapped Add.
  const custom=fixture();
  const mount=async (target,extra={})=>Renderer.act(async()=>{
    tree=Renderer.create(React.createElement(GentleOnboarding,{...props,name:"Robin",onFinish:target.context.finish,...extra}));
  });
  const input=()=>tree.root.findByProps({id:"welcome-task"});
  const type=value=>Renderer.act(()=>input().props.onChange({target:{value}}));
  const submit=()=>Renderer.act(async()=>tree.root.findByType("form").props.onSubmit({preventDefault(){}}));
  await mount(custom);
  type("  Walk   the dog  ");
  await submit();
  const [walk]=custom.context.trackerTasks;
  assert.equal(custom.context.trackerTasks.length,1);
  assert.equal(walk.task,"Walk the dog");assert.equal(walk.schedule_type,"once");assert.equal(walk.one_time_date,"2026-10-31");
  assert.equal(taskIsScheduledForDate(walk,'2026-10-31'),true);
  assert.equal(taskIsScheduledForDate(walk,'2026-11-01'),false);
  assert.equal(taskIsScheduledForDate(walk,'2026-11-07'),false,'Today only never becomes a weekly habit');
  Renderer.act(()=>tree.unmount());

  const three=fixture();
  await mount(three);
  type("Read");Renderer.act(()=>input().props.onKeyDown({key:"Enter",preventDefault(){}}));
  type(" READ ");
  assert.equal(tree.root.findByProps({role:'status'}).children.join('').includes('once'),true);
  type("Short walk");
  const button=text=>tree.root.findAllByType('button').find(b=>b.children.join('')===text);
  Renderer.act(()=>button('Add').props.onClick());
  type("Stretch for 2 minutes");
  assert.equal(button('Drink water'),undefined,'The draft reserves the third slot');
  Renderer.act(()=>tree.root.findByType('select').props.onChange({target:{value:'daily'}}));
  await submit();
  assert.deepEqual(Array.from(three.context.trackerTasks,t=>t.task),["Read","Short walk","Stretch for 2 minutes"]);
  assert.equal(new Set(three.context.trackerTasks.map(t=>t.task_key)).size,3);
  for (const task of three.context.trackerTasks) {
    assert.equal(task.day_id,"daily");assert.equal(task.one_time_date,null);
    assert.ok(taskIsScheduledForDate(task,'2026-10-31') && taskIsScheduledForDate(task,'2026-11-01'));
  }
  Renderer.act(()=>tree.unmount());

  const choice={tasks:["Drink water"]};
  const lost=fixture();
  lost.state.beforeResponse=table=>{if(table==='tracker_tasks')throw Error('connection lost');};
  await lost.context.finish(choice);
  assert.equal(lost.context.trackerTasks.length,0);
  lost.state.beforeResponse=null;
  await lost.context.finish(choice);
  const attempts=lost.state.writes.filter(x=>x.table==='tracker_tasks');
  assert.equal(attempts.length,2);
  assert.equal(attempts[0].payload[0].task_key,attempts[1].payload[0].task_key,'Lost-response retries reuse the same task identity');
  assert.equal(lost.context.trackerTasks.length,1);
  const retry=fixture({failPreferences:true});await retry.context.finish(choice);assert.ok(!retry.state.steps.includes(0),'save failure keeps welcome open');assert.equal(retry.state.busy.at(-1),false);retry.state.failPreferences=false;await retry.context.finish(choice);assert.equal(retry.state.writes.filter(x=>x.table==='tracker_tasks').length,1,'retry keeps the saved starter task');assert.equal(retry.state.steps.at(-1),0);
  const existing=fixture({tasks:[{task_key:'saved',task:'My existing habit'}]});await existing.context.finish(choice);assert.equal(existing.context.trackerTasks[0].task_key,'saved');assert.ok(!existing.state.writes.some(x=>x.table==='tracker_tasks'));
  const interrupted=fixture();interrupted.state.beforeResponse=table=>{if(table==='app_preferences')throw Error('connection lost');};await interrupted.context.finish();assert.ok(!interrupted.context.preferences.onboarding_complete,'A thrown settings request must not complete onboarding locally');assert.equal(interrupted.context.onboardedOnDateRef.current,null);assert.equal(interrupted.state.busy.at(-1),false);
  for(const boundary of ['tracker_profiles','tracker_tasks','app_preferences']){
    const switched=fixture();switched.state.beforeResponse=table=>{if(table===boundary)switched.context.currentAccountIdRef.current='another-owner';};await switched.context.finish(choice);
    assert.ok(!switched.state.steps.includes(0),'An old account cannot close the new welcome');assert.equal(switched.state.profile,undefined);assert.equal(switched.context.preferences.onboarding_complete,undefined);
    assert.equal(switched.state.writes.at(-1).table,boundary,'Stop additional writes after an account change');
    if(boundary!=='app_preferences')assert.equal(switched.context.trackerTasks.length,0,'Do not show the old account’s starter task');
  }
  const pending=fixture();let release;pending.state.beforeResponse=table=>table==='app_preferences'?new Promise(resolve=>release=resolve):undefined;
  const saving=pending.context.finish();while(!release)await new Promise(resolve=>setImmediate(resolve));assert.equal(pending.context.preferences.onboarding_complete,undefined,'Wait for settings confirmation before applying completion');
  await pending.context.finish();assert.equal(pending.state.writes.filter(x=>x.table==='app_preferences').length,1,'Ignore repeated finish taps');release();await saving;assert.equal(pending.context.preferences.onboarding_complete,true);
  const guardian=fixture({mode:'supporter'});await guardian.context.finish(choice);assert.equal(guardian.state.dashboard,'guardian');assert.equal(guardian.state.profile.account_type,'caretaker');assert.ok(!guardian.state.writes.some(x=>x.table==='tracker_tasks'));
  console.log('Gentle onboarding passed: optional choices, save failure/retry, existing tasks, comfort-service independence and Guardian routing.');
})().catch(error=>{console.error(error);process.exitCode=1}).finally(()=>fs.rmSync(temp,{recursive:true,force:true}));
