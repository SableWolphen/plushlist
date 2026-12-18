const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const React=require('react');
const {create,act}=require('react-test-renderer');
const {buildSync}=require('esbuild');
function load(file,changes=[],scope={}) {
 let source=fs.readFileSync(file,'utf8');for(const [a,b]of changes)source=source.replace(a,b);
 const code=buildSync({stdin:{contents:source,resolveDir:process.cwd()+'/src/components',loader:'jsx'},bundle:true,write:false,format:'cjs',platform:'node'}).outputFiles[0].text;
 const context={module:{exports:{}},React,console,requestAnimationFrame:fn=>fn(),...scope};vm.runInNewContext(code,context);return context.module.exports;
}
const {QuickCapture}=load('src/components/quick-capture.jsx');
const byLabel=(tree,label)=>tree.root.findByProps({'aria-label':label});
const button=(tree,label)=>tree.root.findAllByType('button').find(b=>b.children.join('')===label);
(async()=>{
 const timing=tree=>tree.root.findByProps({className:'pl-task-fold pl-task-fold-button'});
 const openTiming=tree=>act(()=>timing(tree).props.onClick());
 const press=(tree,label)=>act(()=>button(tree,label).props.onClick());
 for(const habit of [false,true]) {
  let tree,saved=[];act(()=>{tree=create(React.createElement(QuickCapture,{habit,onQuickAdd:async(...a)=>{saved.push(a);return true;}}));});
  const label=habit?'Quickly add a habit':'Quickly add a task';
  const add=habit?'Add habit':'Add task';
  assert.equal(tree.root.findAllByType('input').filter(i=>i.props.type!=='time').length,2,'name and a single optional Tiny field');
  assert.equal(tree.root.findAllByProps({'aria-label':'Reminder time'}).length,0,'Reminder is folded and off by default');
  assert.equal(timing(tree).props['aria-expanded'],false);
  assert.equal(button(tree,add).props.disabled,true);
  act(()=>byLabel(tree,label).props.onChange({target:{value:'  Drink water  '}}));
  act(()=>byLabel(tree,'Tiny task version').props.onChange({target:{value:'One sip'}}));
  openTiming(tree);
  const reminder=tree.root.findAllByType('button').find(x=>x.children[0]==='Reminder');
  assert(reminder);act(()=>reminder.props.onClick());
  const set=tree.root.findAllByType('button').find(x=>x.children[0]==='Set a time');
  assert(set);act(()=>set.props.onClick());
  const time=byLabel(tree,'Reminder time');assert.equal(time.props.type,'time');
  act(()=>time.props.onChange({target:{value:'08:45'}}));press(tree,'Use this time');
  assert.equal(saved.length,0,'Draft reminder does not save the item');
  press(tree,'Use this schedule');
  await act(async()=>button(tree,add).props.onClick());
  assert.equal(saved[0][2].reminder,'08:45');assert.equal(saved[0][2].tinyLabel,'One sip');
  assert.equal(saved[0][0],'Drink water');assert.equal(saved[0][1],'today');
  assert.equal(saved[0][2].kind,habit?'build':'regular');assert.equal(saved[0][2].repeat,habit?'daily':'once');
  assert.equal(byLabel(tree,label).props.value,'');
  assert.equal(timing(tree).props['aria-expanded'],false);
  act(()=>byLabel(tree,label).props.onChange({target:{value:'Keep this draft'}}));
  if(habit)press(tree,'Cut back');
  openTiming(tree);if(!habit)press(tree,'Repeating');press(tree,'Weekdays');press(tree,'Use this schedule');
  await act(async()=>byLabel(tree,label).props.onKeyDown({key:'Enter',preventDefault(){}}));
  assert.equal(saved[1][2].repeat,'weekdays');if(habit)assert.equal(saved[1][2].kind,'reduce');
  assert.match(tree.root.findByProps({role:'status'}).children.join(''),/Weekdays/);
  assert.match(timing(tree).findByType('small').children.join(''),habit?/Every day/:/Just once/,'A new task does not inherit a custom repeat');
  act(()=>tree.unmount());
 }
 let tomorrow;act(()=>{tomorrow=create(React.createElement(QuickCapture,{selectedDate:"2026-10-21",isTomorrow:true,quickAddMessage:"Previous view error"}));});
 assert.equal(tomorrow.root.findAllByProps({role:"status"}).length,0,"No errors from a different composer");
 assert.equal(tomorrow.root.findAllByProps({role:"alert"}).length,0);
 assert.match(timing(tomorrow).findByType('small').children.join(''),/Tomorrow · Just once · No reminder/);
 openTiming(tomorrow);
 assert.equal(tomorrow.root.findAllByType('button').find(x=>x.children[0]==='Tomorrow').props['aria-pressed'],true);
 assert(tomorrow.root.findAllByType('button').some(x=>x.children[0]==='Selected day in Plan'));
 act(()=>tomorrow.unmount());
 let failed;act(()=>{failed=create(React.createElement(QuickCapture,{onQuickAdd:async()=>{throw Error('offline');}}));});
 act(()=>byLabel(failed,'Quickly add a task').props.onChange({target:{value:'Retry me'}}));
 await act(async()=>button(failed,'Add task').props.onClick());assert.equal(byLabel(failed,'Quickly add a task').props.value,'Retry me');assert(failed.root.findByProps({role:'alert'}));act(()=>failed.unmount());
 // A backend can reject a save by returning false without throwing.
 for(const rejectedResult of [false,undefined]) {
  let rejected,attempts=0,saveSucceeds=false;
  act(()=>{rejected=create(React.createElement(QuickCapture,{onQuickAdd:async()=>{attempts++;return saveSucceeds ? true : rejectedResult;}}));});
  const input=()=>byLabel(rejected,'Quickly add a task');
  act(()=>input().props.onChange({target:{value:'Keep my task'}}));
  await act(async()=>button(rejected,'Add task').props.onClick());
  assert.equal(input().props.value,'Keep my task','Rejected save must preserve the draft');
  assert.equal(attempts,1);
  assert.match(rejected.root.findByProps({role:'alert'}).children.join(''),/try again/i);
  act(()=>input().props.onChange({target:{value:'Keep my task updated'}}));
  assert.equal(rejected.root.findAllByProps({role:'alert'}).length,0,'Editing clears stale errors');
  saveSucceeds=true;
  await act(async()=>button(rejected,'Add task').props.onClick());
  assert.equal(input().props.value,'','Successful retry clears input');
  assert.equal(attempts,2);
  assert.equal(rejected.root.findAllByProps({role:'alert'}).length,0);
  act(()=>rejected.unmount());
 }
 let resolvePending,submitCount=0;
 const pendingSave=new Promise(resolve=>{resolvePending=resolve;});
 let repeated;
 act(()=>{repeated=create(React.createElement(QuickCapture,{onQuickAdd:async()=>{submitCount++;return pendingSave;}}));});
 act(()=>byLabel(repeated,'Quickly add a task').props.onChange({target:{value:'Only one copy'}}));
 await act(async()=>{
  const first=button(repeated,'Add task').props.onClick();
  const second=button(repeated,'Add task').props.onClick();
  assert.equal(submitCount,1,'Double-tapping Add must never duplicate an in-flight save');
  resolvePending(true);
  await Promise.all([first,second]);
 });
 assert.equal(submitCount,1);
 assert.equal(byLabel(repeated,'Quickly add a task').props.value,'');
 act(()=>repeated.unmount());
 const {quickTaskSchedule}=await import('../src/quick-task-schedule.mjs');
 const source=fs.readFileSync('src/app-source.jsx','utf8');
 const onceHelpers=await import('../src/task-add-once.mjs');
 const body=source.slice(source.indexOf('const quickAddTrackerTask = ('),source.indexOf('  const [recentlyDeletedTask'));
 async function save(when,options,ownerChanged=false,error=null) {
  let inserted=[],state=[],invalidated=0;
  const context={...onceHelpers,batchSaveInFlightRef:{current:new Set()},taskAddAttemptsRef:{current:new Map()},quickTaskSchedule,user:{id:'cozy'},currentAccountIdRef:{current:ownerChanged?'guardian':'cozy'},trackerTasks:[],setQuickAddMessage(){},dayIdForDate:()=> 'wed',offsetDate:require('../assets/plush-schedule.js').offsetDate,period:{date:'2026-10-20'},todayDayId:'tue',SUPPORTER_FEATURES_ENABLED:false,taskSectionsForDay:()=>['Morning'],sectionIsOptional:()=>false,encodeTaskDetail:x=>x,crypto:{randomUUID:()=> 'test'},supabase:{from:()=>({insert:async row=>{inserted.push(row);return {error};}})},warmStartCacheKey:()=> 'cache',window:{localStorage:{removeItem(){invalidated++;}}},setTrackerTasks:update=>{state=update([]);}};
  vm.createContext(context);vm.runInContext(body+';this.save=quickAddTrackerTask;',context);
  const ok=await context.save(' Test name ',when,options);
  return {ok,row:inserted[0],state,invalidated};
 }
 for(const when of ['today','tomorrow','someday']) {
  const result=await save(when);assert(result.ok);assert.equal(result.row.user_id,'cozy');assert.equal(result.row.task,'Test name');
  assert.equal(result.row.schedule_type,when==='someday'?'weekly':'once');assert.equal(result.row.one_time_date,when==='today'?'2026-10-20':when==='tomorrow'?'2026-10-21':null);assert.equal(result.invalidated,1);
 }
 const {editorTimingFromTask,applyEditorTiming,taskTimingProblem,timingSummary}=await import('../src/task-editor-model.mjs');
 const legacy={day_id:'tue',schedule_type:'weekly',schedule_days:[],reminder_time:'07:15:30',soft_label:' old ',tiny_label:'small'};
 const clockOnly=applyEditorTiming(legacy,{...editorTimingFromTask(legacy),reminder:'09:00'},'2026-10-20','');
 assert.deepEqual(clockOnly,{...legacy,reminder_time:'09:00'});
 const daily=applyEditorTiming(legacy,{...editorTimingFromTask(legacy),repeat:'daily',days:[]},'2026-10-20','');
 assert.equal(daily.schedule_days.length,7,'Choosing Every day for an old Tuesday list must actually recur daily');
 assert.equal(daily.day_id,'tue','A repeat need not relocate the original list');
 const moving=applyEditorTiming(legacy,{repeat:'once',day:'date',date:'2026-10-21'},'2026-10-20','');
 assert.equal(moving.day_id,'wed');
 assert.equal(taskTimingProblem({repeat:'custom',days:[]}),'Pick at least one repeating day.');
 assert.match(timingSummary(editorTimingFromTask({...legacy,paused_until:'2099-12-31'})),/^Someday · No reminder$/);
 const selected=await save('selected',{selectedDate:'2026-10-28'});
 assert.equal(selected.row.one_time_date,'2026-10-28');
 assert.equal(selected.row.day_id,'wed');
 for (const selectedDate of [undefined,'2026-02-29','2026-13-42','invalid']) {
  const result=await save('selected',{selectedDate});
  assert.equal(result.ok,false);
  assert.equal(result.row,undefined,'Invalid dates never silently fall back to today');
 }
 assert.equal((await save('tomorrow',{reminder:'08:45',tinyLabel:'One sip'})).row.tiny_label,'One sip');
 assert.equal((await save('tomorrow',{reminder:'08:45'})).row.reminder_time,'08:45');
 assert.equal((await save('someday',{reminder:'08:45'})).row.reminder_time,null);
 assert.equal((await save('today',{reminder:'27:99'})).row.reminder_time,null);
 for(const kind of ['build','reduce']) {
  assert.equal((await save('today',{kind,repeat:'once'})).row,undefined,'A habit set to once is rejected, not silently made daily');
  const result=await save('today',{kind,repeat:'weekdays'});assert(result.ok);assert.equal(result.row.day_id,'daily');assert.equal(result.row.detail,kind);assert.equal(result.row.one_time_date,null);assert.equal(result.row.schedule_type,'weekly');assert.equal(result.row.schedule_days.join(','),'mon,tue,wed,thu,fri');assert.equal(result.state[0].task_key,result.row.task_key);
 }
 assert.equal((await save('today',{},true)).state.length,0,'Account switching must not show another account’s save');
 assert.equal((await save('today',{},false,'offline')).ok,false);
 // Exercise the full task creator against a persisted store. Ordering is a
 // secondary write: its failure must never delete a successfully saved task.
 const createBody=source.slice(source.indexOf('  const addTrackerTask = ('),source.indexOf('  // Quick capture:',source.indexOf('  const addTrackerTask = (')));
 async function createTask({orderError=false,orderThrows=false,switchAt=null}={}) {
  const persisted=[],messages=[],shown=[];let updates=0;
  const context={...onceHelpers,batchSaveInFlightRef:{current:new Set()},taskAddAttemptsRef:{current:new Map()},user:{id:'cozy'},currentAccountIdRef:{current:'cozy'},newTaskName:'Read a page',newTaskDay:'daily',newTaskSection:'Morning',newTaskCustomSection:'',newTaskSectionOptions:[],trackerTasks:[{task_key:'morning',day_id:'daily',section:'Morning',task:'Water',sort_order:1},{task_key:'evening',day_id:'daily',section:'Evening',task:'Rest',sort_order:2}],SUPPORTER_FEATURES_ENABLED:false,crypto:{randomUUID:()=> 'new'},newTaskKind:'regular',newTaskScheduleType:'weekly',newTaskScheduleDays:[],newTaskReminderTime:'',newTaskWhy:'',newTaskSoftLabel:'',newTaskTinyLabel:'',newTaskEstimatedMinutes:'',newTaskEssentialOnLow:false,encodeTaskDetail:x=>x,sectionIsOptional:()=>false,trackerProfile:{},period:{date:'2026-11-14'},dateForDayId:()=> '2026-11-14',setTaskMessage:x=>messages.push(x),setTrackerTasks:fn=>shown.push(...fn(context.trackerTasks))};
  for(const name of ['setNewTaskName','setNewTaskKind','setNewTaskWhy','setNewTaskSoftLabel','setNewTaskTinyLabel','setNewTaskEstimatedMinutes','setNewTaskEssentialOnLow','setNewTaskScheduleDays','setNewTaskReminderTime','setNaturalScheduleText','setNaturalSchedulePreview','setNewTaskSection','setNewTaskCustomSection','setActive','setSelectedProgressDate'])context[name]=()=>{};
  context.supabase={from:()=>({insert:async row=>{persisted.push(row);if(switchAt==='insert')context.currentAccountIdRef.current='other';return {error:null};},update(){updates++;const chain={eq(){return chain;},then(resolve,reject){if(switchAt==='order')context.currentAccountIdRef.current='other';return (orderThrows?Promise.reject(Error('offline')):Promise.resolve({error:orderError?Error('offline'):null})).then(resolve,reject);}};return chain;},delete(){throw Error('A saved task must not be deleted after an ordering failure');}})};
  vm.createContext(context);vm.runInContext(createBody+';this.createTask=addTrackerTask;',context);await context.createTask();return {persisted,messages,shown,updates};
 }
 for(const options of [{orderError:true},{orderThrows:true},{}]){
  const result=await createTask(options);assert.equal(result.persisted.length,1);assert(result.shown.some(x=>x.task==='Read a page'));assert.equal(result.updates,1);
  assert.match(result.messages.at(-1),options.orderError||options.orderThrows?/Saved.*group order/:/Added/);
 }
 for(const boundary of ['insert','order']){const result=await createTask({switchAt:boundary});assert.equal(result.shown.length,0,'Do not publish old-account tasks after an account switch');if(boundary==='insert')assert.equal(result.updates,0);}
 // Android release safety: no legacy plugin and both code/resource optimization.
 const pkg=JSON.parse(fs.readFileSync('package.json'));assert(!pkg.dependencies['@capacitor/status-bar']);
 const config=JSON.parse(fs.readFileSync('capacitor.config.json'));assert.equal(config.plugins.SystemBars.insetsHandling,'css');assert(!config.plugins.Keyboard.resizeOnFullScreen);
 const gradle=fs.readFileSync('android/app/build.gradle','utf8');assert(gradle.includes('minifyEnabled true'));assert(gradle.includes('shrinkResources true'));
 assert(fs.readFileSync('android/build.gradle','utf8').includes('com.android.tools.build:gradle:9.0.1'));
 assert(fs.readFileSync('android/gradle/wrapper/gradle-wrapper.properties','utf8').includes('gradle-9.1.0-all.zip'));
 assert(fs.readFileSync('android/gradle.properties','utf8').includes('android.r8.optimizedResourceShrinking=true'));
 const rules=fs.readFileSync('android/app/proguard-rules.pro','utf8');
 assert(rules.includes('implements com.google.firebase.components.ComponentRegistrar') && rules.includes('public <init>();'),'Firebase reflective constructors must survive strict R8 mode');
 for(const sdk of ['com.google.firebase.**','com.google.android.gms.**','com.google.android.play.core.**'])assert(!rules.includes('-keep class '+sdk),'Do not disable optimization for entire Google SDKs');
 console.log('Short task flow passed: one-field task/habit creation, optional schedules, retry, real save payloads and account-switch guard.');
})().catch(error=>{console.error(error);process.exitCode=1;});
