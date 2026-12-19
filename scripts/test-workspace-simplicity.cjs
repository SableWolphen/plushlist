const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const React=require('react');
const {create,act}=require('react-test-renderer');
const {buildSync}=require('esbuild');
function load(file,replace=[]){let contents=fs.readFileSync(file,'utf8');for(const [a,b]of replace)contents=contents.replace(a,b);const code=buildSync({stdin:{contents,resolveDir:process.cwd()+'/src/components',loader:'jsx'},bundle:true,format:'cjs',write:false,platform:'node'}).outputFiles[0].text;const context={module:{exports:{}},React,console,window:new EventTarget()};vm.runInNewContext(code,context);return context.module.exports;}
const {SettingsPanel}=load('src/components/organized-settings.jsx',[
 [/import \{ CozyComfortContext \}[^;]+;/,'const CozyComfortContext=React.createContext(null);'],
 [/const LazyWidgetSettings[^;]+;/,'const LazyWidgetSettings=()=>React.createElement("p",null,"Widget controls");'],
 [/import \{ HomeLayoutEditor \}[^;]+;/,'const HomeLayoutEditor=()=>null;'],
 [/import \{ ToolPanel \}[^;]+;/,'const ToolPanel=({children})=>React.createElement("div",null,children);'],
 [/import \{ PlushGoldPreview \}[^;]+;/,'const PlushGoldPreview=()=>null;'],
 [/import \{ RecommendationSettings \}[^;]+;/,'const RecommendationSettings=()=>React.createElement("p",null,"Suggestion privacy");'],
 [/const LazyAppearanceThemePicker[^;]+;/,'const LazyAppearanceThemePicker=()=>React.createElement("p",null,"Themes");'],
]);
const props={open:true,user:{id:'cozy',email:'cozy@example.invalid'},preferences:{},period:{date:'2026-10-20'},dailyCheckIn:{},displayNameDraft:'Cozy',comfortItemDraft:'',restDatesSet:new Set(),restRangeDraft:{start:'',end:''},restDates:[],restoreFileInputRef:{current:null},online:true,syncStatus:'ready'};
let tree;
act(()=>tree=create(React.createElement(SettingsPanel,props)));
const text=()=>JSON.stringify(tree.toJSON());
// Choose a home row by its title span without depending on decorative copy.
const homeRow=title=>tree.root.findAllByType('button').find(n=>n.findAllByType('span').some(s=>s.children.join('')===title));
assert.equal(tree.root.findAllByType('button').length,6,'Settings starts with six clear choices when Guardian is unavailable');
act(()=>homeRow('Appearance & comfort').props.onClick());
assert(text().includes('Larger text'),'Accessibility lives with appearance');
assert(text().includes('Widget controls'));
const openCategory=title=>{
  act(()=>tree.root.findByProps({'aria-label':'Back to settings'}).props.onClick());
  act(()=>homeRow(title).props.onClick());
};
openCategory('Notifications & Reminders');
assert(text().includes('Protected rest'),'Rest settings live beside reminders');
assert(text().includes("available in the Android app"),"web does not promise a phone alert");
let scheduleChoice=null;
const scheduleToggle=()=>tree.root.findAllByType("input").find(n=>n.type==="input" && n.props.type==="checkbox" && n.parent.findAllByType("label").some(label=>label.children.includes("Remind me about my schedule")));
act(()=>tree.update(React.createElement(SettingsPanel,{...props,scheduleAlertsAvailable:true,onToggleScheduleAlerts:value=>{scheduleChoice=value;return true;}})));
assert.equal(scheduleToggle().props.disabled,true,"master reminders remain opt-in");
act(()=>tree.update(React.createElement(SettingsPanel,{...props,preferences:{notifications_enabled:true},scheduleAlertsAvailable:true,onToggleScheduleAlerts:value=>{scheduleChoice=value;return true;}})));
assert.equal(scheduleToggle().props.checked,false,"calendar alerts start off");
act(()=>scheduleToggle().props.onChange({target:{checked:true}}));
assert.equal(scheduleChoice,true,"only explicit use of the toggle changes the phone choice");
assert.equal(tree.root.findAllByProps({name:"schedule-alert-mode"}).length,0,"mode controls stay out of the way when schedule alerts are off");
act(()=>tree.update(React.createElement(SettingsPanel,{...props,preferences:{notifications_enabled:true},scheduleAlertsAvailable:true,scheduleAlertsEnabled:true,scheduleAlertMode:"each",onChangeScheduleAlertMode:value=>{scheduleChoice=value;return true;}})));
const modes = tree.root.findAllByProps({name:"schedule-alert-mode"});
assert.equal(modes.length,2);
assert.equal(modes[0].props.checked,true);
assert.equal(modes[1].props.checked,false);
act(()=>modes[1].props.onChange());
assert.equal(scheduleChoice,"morning","mode changes only when explicitly selected");


assert.equal(tree.root.findAllByProps({'aria-label':'Back to settings'}).length,1,'Related settings do not repeat navigation');
openCategory('Privacy & Data');
assert(text().includes('Suggestion privacy'));
openCategory('Help & Feedback');
assert(text().includes('Your feedback'));
openCategory('Account & sync');
assert(!text().includes('Your feedback'));
act(()=>tree.root.findAllByType('button').find(n=>n.children.join('')==='Delete account').props.onClick());
assert(tree.root.findAllByProps({id:'delete-account-confirmation'}).length);
act(()=>tree.update(React.createElement(SettingsPanel,{...props,user:{id:'other',email:'other@example.invalid'}})));
assert(!tree.root.findAllByProps({id:'delete-account-confirmation'}).length,'Account switching clears destructive confirmation');
assert.equal(tree.root.findAllByType('button').length,6);
act(()=>tree.unmount());
const {ProgressPanel}=load('src/components/progress-panel.jsx',[
 [/import \{ HabitStudio \}[^;]+;/,'const HabitStudio=()=>null;'],
 [/import \{ hasGoldAccess, hasGoldFeature, isFoundingMember, plusBuyingOpen \}[^;]+;/,'const hasGoldAccess=()=>true,hasGoldFeature=()=>true,isFoundingMember=()=>false,plusBuyingOpen=()=>false;'],
 [/const LazyExistingProgressPanel[^;]+;/,'const LazyExistingProgressPanel=({hideNavigation})=>React.createElement("p",null,hideNavigation?"Summary only":"Duplicate navigation");'],
 [/const LazyGoldStoryView[^;]+;/,'const LazyGoldStoryView=({hideNavigation})=>React.createElement("p",null,hideNavigation?"Story only":"Duplicate navigation");'],
 [/const LazyGoldSpacesView[^;]+;/,'const LazyGoldSpacesView=({hideNavigation})=>React.createElement("p",null,hideNavigation?"Areas only":"Duplicate navigation");'],
 [/const LazyGrowthMoments[^;]+;/,'const LazyGrowthMoments=()=>null;'],
]);
let chosen=[],plush=0;
for(const view of ['overview','story','areas']){
 act(()=>tree=create(React.createElement(ProgressPanel,{open:true,progressView:view,setProgressView:id=>chosen.push(id),onOpenPlush:()=>plush++})));
 assert.equal(tree.root.findAllByProps({'aria-label':'Progress sections'}).length,1);
 assert(!text().includes('Duplicate navigation'));
 const buttons=tree.root.findByProps({'aria-label':'Progress sections'}).findAllByType('button');
 assert.equal(buttons.filter(b=>b.props['aria-pressed']).length,1);
 act(()=>buttons[2].props.onClick());
 const shortcut=tree.root.findAllByProps({className:"pl-progress-plush-link"});
 assert.equal(shortcut.length,1,"One persistent Rewards shortcut regardless of tool view");
 if(view==="overview")act(()=>shortcut[0].props.onClick());
 act(()=>tree.unmount());
}
assert.deepEqual(chosen,['areas','areas','areas']);assert.equal(plush,1);
console.log('Workspace simplicity passed: five settings groups, single back control, related controls, confirmation reset and consistent Progress navigation.');
