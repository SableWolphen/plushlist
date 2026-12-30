import assert from "node:assert/strict";
import fs from "node:fs";
import { buildSync } from "esbuild";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createRequire } from "node:module";
const source=fs.readFileSync("src/components/storybook-home.jsx","utf8");
const page=fs.readFileSync("src/components/today-panel-core.jsx","utf8");
const css=fs.readFileSync("assets/storybook-themes.css","utf8");
const html=fs.readFileSync("index.html","utf8");
const sync=fs.readFileSync("scripts/sync-www.js","utf8");
const app=fs.readFileSync("src/app-source.jsx","utf8");
const theme=fs.readFileSync("src/components/theme-world.jsx","utf8");
const build=buildSync({entryPoints:["src/components/storybook-home.jsx"],bundle:true,write:false,format:"esm",platform:"browser",target:"es2022",loader:{".jsx":"jsx"}});
assert.ok(build.outputFiles?.[0]?.text.includes("Good morning, Cozy!"),"Storyboard JSX must bundle");
assert.ok(page.includes("<StorybookHome ") && page.includes(" world={babyMode"),"Real Home must render storyboard");
assert.ok(page.includes("<CozyDayHome focusOnly userId="),"Adaptive Focus must remain reachable");
assert.ok(!source.includes("pl-day-size-tools") && source.includes("Quiet view on this device"), "Today separates saved Day size from the existing local view");
for(const mode of ["baby","dino","soft","meadow","strawberry","twilight"]) {
 assert.ok(source.includes(mode+":"),"World "+mode+" must have unique copy");
 assert.ok(css.includes('data-pl-world="'+mode+'"'),"World "+mode+" must have page atmosphere rules");
}
assert.ok(source.includes("<ThemeScene decorative focus"),"Use the actual repository mascot instead of introducing a rabbit image");
assert.ok(theme.includes('const mascotWorld = "soft"'),"Mascot identity remains locked");
assert.ok(source.includes("toggle?.(row.key,period?.date,!row.done,true)")&&source.includes("viewDone[row.key]"),"Checkmarks must use saved task state");
assert.ok(source.includes("onClick={onOpenMood}")&&source.includes("Journal and weekly reflection in Progress"));
assert.ok(source.includes('startFocusTimer({minutes:2'),"A task’s optional timer remains available");
assert.ok(source.includes("goToDashboard?.(\"week\")"),"Date button must open real calendar");
assert.ok(!source.includes('src="data:'),"Never inline simulated task screenshots");
assert.ok(html.includes('storybook-themes.css'),"The theme stylesheet must actually ship");
assert.ok(sync.includes("BOOT_RECOVERY_SCRIPT"),"App shell must not freeze with no recovery");
assert.ok(sync.includes('id="plush-boot-retry"')||sync.includes('retry.id = "plush-boot-retry"'),"Retry should be available to the user");
assert.ok(app.includes('authWait = window.setTimeout'),"Session startup needs a bounded wait");
assert.ok(app.includes('setSyncStatus(status => status === "loading" ? "signed-out" : status)'));
globalThis.React = React;
globalThis.window = { PlushLifeThemeCopy: { worlds: {} } };
window.PlushLifeSchedule=createRequire(import.meta.url)('../assets/plush-schedule.js');
const { StorybookHome, storybookRows, storybookGreeting, homeTaskPriority } = await import('data:text/javascript;base64,' + Buffer.from(build.outputFiles[0].text).toString('base64'));
const tasks = Array.from({length:16}, (_,i)=>({key:'task-'+i,label:'Task '+i}));
assert.equal(storybookRows(tasks).length, 3, 'Home keeps a manageable three-task preview');
const prioritized = [
  {key:"later",label:"Later task"},
  {key:"small",label:"Quick task",sourceTask:{estimated_minutes:5}},
  {key:"urgent",label:"Timed",sourceTask:{reminder_time:"12:10"}},
  {key:"essential",label:"Essential",sourceTask:{essential:true}},
];
assert.deepEqual(storybookRows(prioritized,{},3,12*60).map(row=>row.key),["essential","urgent","small"],"Home highlights essentials, nearby reminders and smaller wins");
assert.ok(homeTaskPriority(prioritized[3]) > homeTaskPriority(prioritized[0]));
assert.ok(source.includes("pl-storybook-world-win"), "Completed days celebrate in the chosen theme");
assert.ok(!source.includes("weeklyCozyStory"), "Today doesn’t duplicate the activity recap");
assert.ok(source.includes("Journal and weekly reflection in Progress"), "Today links to the existing weekly reflection");
assert.ok(app.includes("dailyCheckInHistory={dailyCheckInHistory}"), "Weekly story must only use the signed-in Cozy check-ins");
assert.ok(source.includes('!quietDay&&!focusOnly&&<div'), "Rest days must show no pressured task list");
assert.ok(source.includes('dayType==="tiny"?<p className="pl3-list-note">One small step is enough for today.'), "Tiny days must show just one suggested task");
assert.ok(source.includes('total&&["soft","recovery"].includes(dayType)'), "Soft days need at most two suggestions");
assert.ok(source.includes('Your tasks are safe. You can come back when you are ready.'), "Rest day must be reassuring instead of an empty-task prompt");
assert.ok(page.includes('dayType={dailyCheckIn?.day_type || "full"}'), "Home must receive real daily capacity from Care");
const habitSource={task_key:'water',detail:'[[plushlist-habit:build]] Drink a glass after breakfast'};
const habitGoal={target:3,unit:'cups',value:1};
const habitPreview=storybookRows([{key:'water',label:'Drink water',sourceTask:habitSource,goal:habitGoal},{key:'scroll',label:'Less scrolling',habitType:'reduce'}]);
assert.equal(habitPreview[0].habitType,'build','Home must preserve habit identity from persisted task metadata');
assert.equal(habitPreview[0].sourceTask,habitSource);
assert.equal(habitPreview[0].goal,habitGoal,'Home must preserve real measurement progress');
assert.equal(habitPreview[1].habitType,'reduce');
assert.deepEqual(storybookRows(tasks, {'task-0':true}).map(row=>row.key), ['task-1','task-2','task-3'], 'Completing a task brings the next unfinished task into Home');
assert.ok(storybookRows(tasks, Object.fromEntries(tasks.map(row=>[row.key,true]))).every(row=>row.done), 'An entirely completed day still shows real completed state');
assert.deepEqual(storybookRows([{key:'bonus',label:'Bonus',isBonus:true},{key:'old',label:'Old',sourceTask:{archived_at:'2026-10-13'}},{key:'next',label:'Next'}]).map(row=>row.key), ['next']);
assert.equal(storybookGreeting(8), 'Good morning, Cozy!');
assert.equal(storybookGreeting(15), 'Good afternoon, Cozy!');
assert.equal(storybookGreeting(23), 'Good evening, Cozy!');
assert.equal(storybookGreeting(9, 'Sable'), 'Good morning, Sable!', 'Home greets people by the name they chose');
assert.equal(storybookGreeting(9, '   '), 'Good morning, Cozy!', 'A blank name falls back to Cozy');
const atmosphereBuild=buildSync({entryPoints:['src/theme-atmosphere.js'],bundle:true,write:false,format:'esm'});
const {THEME_ATMOSPHERES,themeAtmosphere,DARK_THEME_PALETTES}=await import('data:text/javascript;base64,'+Buffer.from(atmosphereBuild.outputFiles[0].text).toString('base64'));
assert.equal(themeAtmosphere('none').scene,null);
assert.equal(themeAtmosphere('unknown').scene,null,'Unknown settings must fall back to a neutral world');
const scenes=Object.entries(THEME_ATMOSPHERES).filter(([,value])=>value.scene);
assert.equal(new Set(scenes.map(([,value])=>value.scene)).size,scenes.length,'Themes cannot share the same backdrop');
for(const [world,atmosphere] of scenes){
  assert.ok(fs.existsSync('assets/worlds/'+atmosphere.scene+'.svg'),world+' needs shipped scenery');
  assert.ok(DARK_THEME_PALETTES[world]?.surface,world+' needs its own dark palette');
}
console.log("Teddy Storybook Home and startup-recovery regressions passed.");

window.PlushLifeThemeCopy.worlds.soft = {asset:"soft"};
const homeMarkup = (rows, dayType) => renderToStaticMarkup(React.createElement(StorybookHome, {
  userId:'home-test', rows, dayType, period:{date:'2026-10-20'}, viewDone:{}
}));
const openCapture = /<details class="pl-storybook-capture" open/;
assert.doesNotMatch(homeMarkup([], "full"), openCapture, "An empty Today keeps the editor closed until Quick Add is requested");
assert.match(homeMarkup([], "full"), /Today’s steps/, "Empty Today still has a clear checklist heading");
assert.match(homeMarkup([], "full"), /Quick add/, "Empty Today still offers direct task capture");
assert.doesNotMatch(homeMarkup([], "rest"), openCapture, "Rest days stay quiet");
assert.doesNotMatch(homeMarkup(tasks,"full"), openCapture);
const compactHome=homeMarkup(tasks,"full");
assert.match(compactHome, /aria-label="Done: Task 0"[^>]*aria-pressed="false"[^>]*><span aria-hidden="true"><\/span>/);
assert.match(compactHome, /aria-label="Finish next step: Task 0"[^>]*>Done<\/button>/);
assert.match(compactHome, />Show 13 more<\/button>/);
assert.match(compactHome, /<h2>Next up<\/h2>/);
assert.match(compactHome, /pl-storybook-task-title">Task 0<\/span>/);
assert.match(compactHome, /pl-today-options-button[^>]*>Options.*pl-approved-next-card.*pl-today-toolbar[^>]*>.*Quick add.*pl-today-blocks/s);
for (const [dayType,count] of [["tiny",1],["soft",2],["recovery",2]]) {
  const home=done=>renderToStaticMarkup(React.createElement(StorybookHome,{userId:'home-test',rows:tasks,period:{date:'2026-10-20'},dayType,viewDone:done}));
  const full=home(Object.fromEntries(tasks.slice(0,count).map(row=>[row.key,true])));
  assert.ok(full.includes(count+" of "+count+" done"));
  assert.ok(full.includes("Day complete") && full.includes("Options"));
  assert.ok(full.includes("pl-today-blocks") && !full.includes("Show today’s list"),'Day size does not hide the list or misstate what is finished');
  assert.ok(full.includes('That’s enough for today. You can still see your full list below.'),'A completed low-energy goal remains encouraging');
  assert.ok(!full.includes("2 min timer"));
  assert.ok(home({}).includes("Next up"),"undo restores a start, with no phantom completion");
}
const expanded = storybookRows(tasks, {'task-0':true,'task-4':true}, tasks.length, 720, true);
assert.equal(expanded.length,tasks.length,'Expanded Today includes the whole list, without leaving the page');
assert(expanded.slice(-2).every(row=>row.done),'Completed tasks stay visible at the end of the expanded list');
assert.equal(storybookRows([{key:'bonus',label:'Bonus',isBonus:true},{key:'old',label:'Old',sourceTask:{archived_at:'2026-10-13'}}],{},100,720,true).length,0);
let dailyMarkup;
try { dailyMarkup = renderToStaticMarkup(React.createElement(StorybookHome,{userId:'home-test',rows:tasks,period:{date:'2026-10-20'},schedulePreview:React.createElement('p',null,'09:00 Test schedule')})); } catch(error) { throw new Error('Today render failed: '+error.message); }
assert(dailyMarkup.includes('Today options')||dailyMarkup.includes('class="pl-today-options-button"'),'Today offers optional expansion without showing every tool');
assert(dailyMarkup.includes('Quickly add a task'),'The real task input is present in Today');
assert(!dailyMarkup.includes('09:00 Test schedule'),'Today never duplicates the planning schedule');
assert(!dailyMarkup.includes('When should this happen'),'Today capture avoids timing choices');
assert(!dailyMarkup.includes('More options ↓'),'Today capture avoids another setup menu');
// Simplified Today: energy picker, one "Next up" card, then the checklist.
const pickProps={userId:'home-test',rows:tasks,period:{date:'2026-10-20'},dayType:'soft',selectDayType:()=>true,pickEasierSuggestion:()=>{},toggle:()=>{}};
const pickMarkup=renderToStaticMarkup(React.createElement(StorybookHome,pickProps));
assert(!pickMarkup.includes('Day size · '),'Day size is not on the Today page');
assert(!pickMarkup.includes('data-plushlife-day-type'),'Picker opens only on demand');
assert(pickMarkup.includes('pl3-row-next') && pickMarkup.includes('Next up') && pickMarkup.includes('Options'),'Home offers a different next step');
assert.equal((pickMarkup.match(/aria-label="Finish next step:/g)||[]).length,1,'A soft day has one primary suggestion without hiding the checklist');
assert(!renderToStaticMarkup(React.createElement(StorybookHome,{...pickProps,rows:tasks.slice(0,1)})).includes(">Tiny version</button>"), "No pretend saved Tiny version is offered for an unconfigured task");
assert(pickMarkup.indexOf('class="pl-storybook-today"') >= 0 && pickMarkup.indexOf('pl3-row-next') > pickMarkup.indexOf('class="pl-storybook-today"'),'Next up sits inside the checklist (redesign option A)');
assert.equal((pickMarkup.match(/pl3-row-next"/g)||[]).length,1,'Only one step is marked Next up');
const smallerMarkup=renderToStaticMarkup(React.createElement(StorybookHome,{...pickProps,rows:[{key:'task-3',label:'Task 3',sourceTask:{tiny_label:'Just open the app'}}]}));
assert(smallerMarkup.includes('>Tiny version</button>')&&!smallerMarkup.includes('Just open the app')&&!smallerMarkup.includes('2 min timer'),'Saved Tiny is offered explicitly while recommendations and timers stay out of the way');
const restMarkup=renderToStaticMarkup(React.createElement(StorybookHome,{...pickProps,dayType:'rest'}));
assert(pickMarkup.includes('pl3-row-next') && !restMarkup.includes('pl3-row-next'),'Rest days show no Next up nudge');
assert(!dailyMarkup.includes('Day size · '),'Without a way to save, the energy picker stays hidden');
console.log('Today hub passed: energy picker, Next up, inline task list, retained completions, compact capture and schedule.');
