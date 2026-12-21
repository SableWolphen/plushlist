const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const React=require('react');
const {create,act}=require('react-test-renderer');
const {buildSync}=require('esbuild');
function load(file,replace=[],browser=new EventTarget()){let contents=fs.readFileSync(file,'utf8');for(const [a,b]of replace)contents=contents.replace(a,b);const code=buildSync({stdin:{contents,resolveDir:process.cwd()+'/src/components',loader:'jsx'},bundle:true,format:'cjs',write:false,platform:'node'}).outputFiles[0].text;const context={module:{exports:{}},React,console,window:Object.assign(browser,{scrollTo(){}}),document:{getElementById(){return null;}}};vm.runInNewContext(code,context);return context.module.exports;}
const {SettingsPanel}=load('src/components/organized-settings.jsx',[
 [/import \{ CozyComfortContext \}[^;]+;/,'const CozyComfortContext=React.createContext(null);'],
 [/const LazyWidgetSettings[^;]+;/,'const LazyWidgetSettings=()=>React.createElement("p",null,"Widget controls");'],
 [/import \{ HomeLayoutEditor \}[^;]+;/,'const HomeLayoutEditor=()=>null;'],
 [/import \{ ToolPanel \}[^;]+;/,'const ToolPanel=({children})=>React.createElement("div",null,children);'],
 [/import \{ PlushGoldPreview \}[^;]+;/,'const PlushGoldPreview=()=>null;'],
 [/import \{ RecommendationSettings \}[^;]+;/,'const RecommendationSettings=()=>React.createElement("p",null,"Suggestion privacy");'],
 [/import \{ SafetyPanel \}[^;]+;/,'const SafetyPanel=({open})=>open?React.createElement("p",null,"988 Suicide & Crisis Lifeline"):null;'],
 [/const LazyAppearanceThemePicker[^;]+;/,'const LazyAppearanceThemePicker=()=>React.createElement("p",null,"Themes");'],
]);
const props={open:true,user:{id:'cozy',email:'cozy@example.invalid'},preferences:{},period:{date:'2026-10-20'},dailyCheckIn:{},displayNameDraft:'Cozy',comfortItemDraft:'',restDatesSet:new Set(),restRangeDraft:{start:'',end:''},restDates:[],restoreFileInputRef:{current:null},online:true,syncStatus:'ready'};
let tree;
act(()=>tree=create(React.createElement(SettingsPanel,props)));
const text=()=>JSON.stringify(tree.toJSON());
// Choose a home row by its title span without depending on decorative copy.
const homeRow=title=>tree.root.findAllByType('button').find(n=>n.findAllByType('span').some(s=>s.children.join('')===title));
assert.equal(tree.root.findAllByType('button').length,8,'Settings adds direct Themes without duplicating Guardian');
assert(homeRow('Themes')&&homeRow('Text & accessibility'),'Themes and accessibility are one tap from Settings');
act(()=>homeRow('Appearance & comfort').props.onClick());
assert(homeRow('Text & accessibility'),'Accessibility is a visible destination');
assert(homeRow('Phone widget'),'Widget is a visible destination');
assert(homeRow('Themes'),'Themes are a visible destination');
act(()=>homeRow('Themes').props.onClick());
assert(text().includes('Themes'));
act(()=>tree.root.findByProps({'aria-label':'Back to Appearance'}).props.onClick());
const openCategory=title=>{
  act(()=>tree.root.findByProps({'aria-label':'Back to settings'}).props.onClick());
  act(()=>homeRow(title).props.onClick());
};
openCategory('Notifications & Reminders');
assert(homeRow('Rest & Vacation')&&homeRow('Quiet hours & wording'),'Rest and quiet hours are visible destinations');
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
assert(homeRow('Recommendations'));
openCategory('Help & Feedback');
assert(text().includes('Your feedback'));
assert(!text().includes('988 Suicide & Crisis Lifeline'),'Crisis resources stay closed until asked for');
act(()=>tree.root.findAllByType('button').find(n=>n.children.join('')==='Urgent help & crisis resources').props.onClick());
assert(text().includes('988 Suicide & Crisis Lifeline'),'Help & Feedback opens urgent help and crisis resources');
openCategory('Account & sync');
assert(!text().includes('Your feedback'));
assert(text().includes('Syncs with your account')&&text().includes('Also saved to your account'));
let sessionCalls=0;
act(()=>tree.update(React.createElement(SettingsPanel,{...props,signOutOtherDevices:()=>{sessionCalls++;}})));
const settingsButton=label=>tree.root.findAllByType('button').find(n=>n.children.join('')===label);
act(()=>settingsButton('Sign out other devices').props.onClick());
assert.equal(sessionCalls,0);
assert(text().includes('cozy@example.invalid'));
act(()=>settingsButton('Cancel').props.onClick());
assert.equal(sessionCalls,0);
assert(!settingsButton('Confirm sign out'));
act(()=>settingsButton('Sign out other devices').props.onClick());
act(()=>settingsButton('Confirm sign out').props.onClick());
assert.equal(sessionCalls,1,'only confirming signs out other sessions');

act(()=>tree.root.findAllByType('button').find(n=>n.children.join('')==='Delete account').props.onClick());
assert(tree.root.findAllByProps({id:'delete-account-confirmation'}).length);
act(()=>tree.update(React.createElement(SettingsPanel,{...props,user:{id:'other',email:'other@example.invalid'}})));
assert(!tree.root.findAllByProps({id:'delete-account-confirmation'}).length,'Account switching clears destructive confirmation');
assert.equal(tree.root.findAllByType('button').length,8);
act(()=>tree.unmount());
const {ProgressPanel}=load('src/components/progress-panel.jsx',[
 [/import \{ HabitStudio \}[^;]+;/,'const HabitStudio=()=>null;'],
 [/import \{ hasGoldFeature, isFoundingMember, plusBuyingOpen \}[^;]+;/,'const hasGoldFeature=()=>true,isFoundingMember=()=>false,plusBuyingOpen=()=>false;'],
 [/const LazyExistingProgressPanel[^;]+;/,'const LazyExistingProgressPanel=({hideNavigation})=>React.createElement("p",null,hideNavigation?"Summary only":"Duplicate navigation");'],
 [/const LazyGoldSpacesView[^;]+;/,'const LazyGoldSpacesView=({hideNavigation})=>React.createElement("p",null,hideNavigation?"Areas only":"Duplicate navigation");'],
 [/const LazyGrowthMoments[^;]+;/,'const LazyGrowthMoments=()=>null;'],
]);
const [rosterEmail]=require('node:fs').readFileSync('src/plush-gold.js','utf8').match(/PLUS_TESTER_EMAILS = Object.freeze\(\["([^"]+)"\]/).slice(1);
const native=Object.assign(new EventTarget(),{Capacitor:{Plugins:{PlushBilling:{}}}});
const {plusPlansAvailable}=load('src/components/plus-plans-sheet.jsx',[],native);
assert.equal(plusPlansAvailable({id:'signed-in',email:rosterEmail}),true,'eligible Android account can reach real plans');
assert.equal(plusPlansAvailable({id:'other',email:'other@example.invalid'}),false,'public Android users cannot enter checkout');
assert.equal(plusPlansAvailable({email:rosterEmail}),false,'no account id cannot enter checkout');
assert.equal(load('src/components/plus-plans-sheet.jsx').plusPlansAvailable({id:'signed-in',email:rosterEmail}),false,'web never starts checkout');
act(()=>tree=create(React.createElement(ProgressPanel,{open:true,period:{date:"2026-12-18"}})));
assert.equal(tree.root.findAllByProps({'aria-label':'Progress sections'}).length,0,"No duplicate top-level Progress tools");
assert.equal(tree.root.findAllByProps({'aria-label':'Deep Dive tools'}).length,0,"Nonmembers never mount private tools");
assert(!text().includes('Duplicate navigation'));
const deepDive=tree.root.findByProps({'aria-label':'Preview Deep Dive, Plus'});
assert.equal(tree.root.findAllByType('button').filter(n=>n.children.includes('Explore Plus')).length,0,'Overview has one Plus entry');
act(()=>deepDive.props.onClick({currentTarget:null}));
act(()=>tree.root.findAllByType('button').find(n=>n.children.includes('Explore Plus')).props.onClick());
assert.equal(tree.root.findAllByType('dialog').length,1,'Progress has direct access without visiting Settings');
assert(!text().includes('Restore purchase'),'web does not mount checkout controls');
act(()=>tree.root.findByProps({'aria-label':'Close Plus plans'}).props.onClick());
assert.equal(tree.root.findAllByType('dialog').length,0);
assert.equal(tree.root.findAllByProps({className:"pl-progress-plush-link"}).length,0,"Progress does not duplicate My Plush navigation");
act(()=>tree.unmount());
console.log('Workspace simplicity passed: five settings groups, single back control, related controls, confirmation reset and one Deep Dive entry.');
