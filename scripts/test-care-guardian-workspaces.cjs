const assert = require('node:assert/strict');
const React = require('react');
const {create, act} = require('react-test-renderer');
const {buildSync} = require('esbuild');
const vm = require('node:vm');
const fs = require('node:fs');

// Exercise the actual workspace components; isolate unrelated storage and art.
function load(file, replacements, scope) {
  let source = fs.readFileSync(file, 'utf8');
  for (const [pattern, replacement] of replacements) source = source.replace(pattern, replacement);
  const result = buildSync({stdin:{contents:source,resolveDir:process.cwd()+'/src/components',loader:'jsx'},bundle:true,write:false,format:'cjs',platform:'node'});
  const context = {module:{exports:{}}, React, console, window:scope.window, ...scope};
  vm.runInNewContext(result.outputFiles[0].text,context);
  return context.module.exports;
}
const content = {
  COMFORT_TOOLS:[{id:'breathe',name:'Breathing',icon:'🌿'}],
  PLUSH_PATHS:[{id:'path',title:'Small steps',days:[{}]}],
  SLEEP_TOOLS:[{id:'sleep',title:'Wind down'}], SOUNDSCAPES:[], GENTLE_AFFIRMATIONS:['Rest'], DAYS:[],
};
const pins=new Map();
const scope = {window:{localStorage:{getItem:k=>pins.get(k),setItem:(k,v)=>pins.set(k,v)},PlushLifeContent:content,PlushLifeSchedule:{pathOfTheWeekId:()=> 'path',dayIdForDate:()=> 'tue',formatTime12:x=>x},PlushLifeHelpers:{formatRelativeTime:()=> 'recently'}}};
const {CarePanel} = load('src/components/care-panel.jsx',[
  [/import \{ CozySpace \}[^;]+;/, 'const CozySpace=()=>null;'],
  [/import \{ CareHistory \}[^;]+;/, 'const CareHistory=()=>React.createElement("p",null,"Saved history");'],
  [/import \{ EXTRA_PLUSH_PATHS \}[^;]+;/, 'const EXTRA_PLUSH_PATHS=[];'],
  [/import \{ hasGoldFeature \}[^;]+;/, 'const hasGoldFeature=()=>false;'],
  [/import \{ addCaringDay[^;]+;/, 'const addCaringDay=()=>{},localDay=()=>"2026-10-20",recordMoment=()=>{},recordPathFeedback=()=>{},pathAdaptation=()=>null,sleepMemory=()=>({}),supportMemory=()=>({});'],
  [/import \{ beginRecommendation[^;]+;/, 'const beginRecommendation=()=>{},profileContext=()=>({}),recommendationFit=()=>null,recordRecommendationOutcome=()=>{},syncSessionOutcomes=()=>{};'],
],scope);
(async()=>{
let care, started=[],selectedPaths=[];
function Harness(){const [careSection,setCareSection]=React.useState('quick');return React.createElement(CarePanel,{open:true,user:{id:'cozy'},careSection,setCareSection,HELP_ME_NOW_OPTIONS:[],careSessionHistory:[],pathProgress:[],period:{weekStart:'2026-10-19'},openCareSession:id=>started.push(id),setSleepToolOpen:id=>started.push(id),setSelectedCarePath:id=>selectedPaths.push(id)});}
const text = tree => JSON.stringify(tree.toJSON());
const button = (tree,label) => tree.root.findAllByType('button').find(n=>n.props['aria-label']===label || n.children.filter(c=>typeof c==='string').join('')===label);
act(()=>{care=create(React.createElement(Harness));});
assert.equal(care.root.findAllByProps({'aria-label':'Care sections'}).length,1);
assert.equal(care.root.findAllByProps({'aria-label':'Care library'}).length,0,'No nested section switcher');
assert.equal(care.root.findAllByProps({'aria-label':'Breathe with me'}).length,1,'One big breathing card');
act(()=>button(care,'Start breathing').props.onClick());
assert.deepEqual(started,['breathe']);
const favorites=()=>care.root.findByProps({'aria-label':'Care favorites'});
act(()=>favorites().findByType('input').props.onChange());
assert.equal(pins.get('plushlife:care-favorites:v1:cozy'),'["breathe"]');
act(()=>favorites().findByType('button').props.onClick());
assert.deepEqual(started,['breathe','breathe']);
act(()=>favorites().findByType('input').props.onChange());
assert.equal(favorites().findAllByType('button').length,0);
assert.equal(pins.get('plushlife:care-favorites:v1:cozy'),'[]');
act(()=>button(care,'Sleep').props.onClick());
assert(text(care).includes('Wind down'),'Sleep tools appear directly');
assert(!text(care).includes('How are you feeling?'));
assert(!button(care,'Start breathing'));
assert(button(care,'Urgent help & crisis resources'));
act(()=>care.root.findAllByType('button').find(n=>n.children.includes('Wind down')).props.onClick());
assert.equal(started.at(-1),'sleep');
act(()=>button(care,'Daily paths').props.onClick());
assert(text(care).includes('Small steps'));
act(()=>button(care,'Care history').props.onClick());
assert(text(care).includes('Saved history'));
assert(!text(care).includes('Small steps'),'History replaces tool browsing');
act(()=>care.unmount());

const headerSource=fs.readFileSync('src/components/guardian-space-header.jsx','utf8').replace(/import[^;]+;/,'const CozyScene=()=>null,DesignIcon=()=>null;').replaceAll('export ','');
const {GuardianPanel}=load('src/components/guardian-panel.jsx',[
  [/import \{ CozySharing, SharedCozyCard \}[^;]+;/,'const CozySharing=()=>React.createElement("p",null,"Shared card"),SharedCozyCard=CozySharing;'],
  [/import \{ CozyRewardWishlist \}[^;]+;/,'const CozyRewardWishlist=()=>null;'],
  [/import \{ ToolPanel \}[^;]+;/,'const ToolPanel=({children})=>React.createElement("div",null,children);'],
  [/import \{ (?:GuardianLetter, )?GuardianSpaceHeader \}[^;]+;/,headerSource],
  [/const LazyGuardianInbox[^;]+;/,'import { GuardianInbox as LazyGuardianInbox } from "./guardian-one-ask.jsx";'],
  [/const LazyGuardianOneAsk[^;]+;/,'import { GuardianOneAsk as LazyGuardianOneAsk } from "./guardian-one-ask.jsx";'],
  [/const LazyGuardianAgreements[^;]+;/,'const LazyGuardianAgreements=()=>React.createElement("p",null,"Relationship workspace");'],
  [/import \{ openPlushGuardian, useGuardianState \}[^;]+;/,'const openPlushGuardian=()=>{},useGuardianState=()=>({prefs:{automaticReminders:true}});'],
],scope);
let sent=0,permissionChanges=0,rewardsUsed=[],requestArguments=[];
const link={id:'link',owner_user_id:'cozy',caregiver_email:'guardian@example.invalid',active:true,accepted_at:'date',can_view_progress:true};
const props={open:true,user:{id:'cozy'},guardianLinksReady:true,supportViewMode:'mine',supportOwnerId:'cozy',ownedSupportLinks:[link],period:{date:'2026-10-20'},supportPercent:100,supportWeeklyPercent:100,supportRequestType:'company',supportRequestText:'',supportRewards:[{id:'ready',title:'Ready gift',target_percent:75},{id:'pending',title:'Approval gift',target_percent:75,approval_required:true}],supportNotes:[],supportMessage:'',restDatesSet:new Set(),supportRequestGuardian:'',suggestionSectionsById:{},sendGuardianSupportRequest:args=>{sent++;requestArguments.push(args);return true;},updateCaretakerPermission:()=>permissionChanges++,updateRewardStatus:(reward)=>rewardsUsed.push(reward.id),setSupportRequestGuardian(){},setSupportRequestType(){},setSupportRequestText(){}};
for(const name of ['pendingSupportInvites','supportPeople','invitedSupportLinks','supportRelationships','guardianSupportRequests','supportAchievements','supportDailyEssentialKeys','supportScheduledTodayKeys','taskSuggestions','GUARDIAN_ROLE_PRESETS'])props[name]=[];
let guardian;
act(()=>{guardian=create(React.createElement(GuardianPanel,props));});
assert(!button(guardian,'Send support request'),'Home does not open a composer automatically');
// Every Guardian is listed on Home, with a way to add another.
const people=guardian.root.findAllByProps({className:'pl-guardian-person-row'});
assert.equal(people.length,1,'Home lists each Guardian');
assert(JSON.stringify(people[0].children.map(c=>c.children)).includes('Connected'),'Each Guardian shows whether they are connected');
act(()=>button(guardian,'＋ Add a Guardian').props.onClick());
assert(guardian.root.findAllByProps({'aria-label':'Guardian email address'}).length===1,'Add a Guardian opens the invite form');
assert(button(guardian,'Review invitation').props.disabled,'An empty invite cannot be sent');
assert(!text(guardian).includes('Change what they can see'),'Inviting is separate from changing access');
act(()=>button(guardian,'People').props.onClick());
assert.equal(guardian.root.findAllByProps({className:'pl-guardian-person-row'}).length,1,'People tab returns to the list');
act(()=>guardian.update(React.createElement(GuardianPanel,{...props,ownedSupportLinks:[link,{...link,id:'link2',label:'Grandma',caregiver_email:'gran@example.invalid',accepted_at:null}]})));
const two=guardian.root.findAllByProps({className:'pl-guardian-person-row'});
assert.equal(two.length,2,'More than one Guardian shows as more than one row');
assert(JSON.stringify(two[1].children.map(c=>c.children)).includes('Invite sent'),'An unanswered invite says so');
act(()=>two[1].props.onClick());
const chooser=()=>guardian.root.findByType('select');
assert.equal(chooser().props.value,'link2','Opening a person selects that person');
assert(button(guardian,'Cancel invite') && !button(guardian,'Remove Guardian'));
act(()=>chooser().props.onChange({target:{value:'link'}}));
assert(button(guardian,'Remove Guardian') && !button(guardian,'Cancel invite'));
act(()=>chooser().props.onChange({target:{value:'link2'}}));
act(()=>guardian.update(React.createElement(GuardianPanel,props)));
assert(!button(guardian,'Remove Guardian'),'If a selected person disappears no other controls silently take their place');
act(()=>chooser().props.onChange({target:{value:'link'}}));
act(()=>button(guardian,'Shared').props.onClick());
act(()=>guardian.root.findByProps({'aria-label':'Shared activities'}).findAllByType('button').find(b=>b.findByType('strong').children.includes('Rewards')).props.onClick());
assert.equal(guardian.root.findAllByProps({className:'pl-human-guardian-rewards'}).length,1);
assert(!button(guardian,'Send support request'),'Rewards page holds rewards, not the help composer');
assert.equal(button(guardian,'Use reward 🎁')!==undefined,true);
assert.equal(guardian.root.findAllByType('button').filter(n=>n.children.join('')==='Use reward 🎁').length,1,'Unapproved gift cannot be used');
act(()=>button(guardian,'Use reward 🎁').props.onClick());
assert.deepEqual(rewardsUsed,['ready']);
act(()=>button(guardian,'Permissions').props.onClick());
assert(text(guardian).includes('Change what they can see'));
assert(text(guardian).includes('They can see:'),'Sharing says in plain words what the Guardian sees');
assert(!button(guardian,'Send support request'),'Sharing contains controls, not a second support composer');
assert.equal(sent,0);assert.equal(permissionChanges,0,'Navigation never changes consent');
act(()=>button(guardian,'People').props.onClick());
act(()=>button(guardian,'Ask for help').props.onClick());
assert(button(guardian,'Send support request'),'Support composer is one intentional action away');
assert.equal(guardian.root.findAllByProps({className:'pl-human-guardian-rewards'}).length,0,'Help page does not repeat the rewards list');
await act(async()=>button(guardian,'Send support request').props.onClick());
assert.equal(sent,1,'Only explicit submission sends a request');
act(()=>button(guardian,'Check in with me tonight').props.onClick());
act(()=>button(guardian,'Review ask').props.onClick());
assert(text(guardian).includes('Could you check in with me tonight?'),'Review shows the exact message');
assert(text(guardian).includes('guardian@example.invalid'),'Review shows the destination');
assert.equal(sent,1,'Preview does not send');
await act(async()=>button(guardian,'Send this ask').props.onClick());
assert.equal(sent,2);
assert.deepEqual(JSON.parse(JSON.stringify(requestArguments[1])),{linkId:'link',email:'guardian@example.invalid',preset:'tonight'});
act(()=>button(guardian,'Help me pick a first step').props.onClick());
act(()=>button(guardian,'Review ask').props.onClick());
assert(text(guardian).includes('Could you help me pick one small first step?'));
act(()=>guardian.update(React.createElement(GuardianPanel,{...props,ownedSupportLinks:[{...link,active:false},{...link,id:'link2',caregiver_email:'other@example.invalid'}]})));
assert(!button(guardian,'Send this ask'),'Pausing selected connection invalidates preview even with another active Guardian');
assert(button(guardian,'Review ask').props.disabled,'No silent fallback to another person');
assert.equal(sent,2);
act(()=>guardian.update(React.createElement(GuardianPanel,{...props,user:{id:'other'},ownedSupportLinks:[],supportRewards:[]})));
assert(!text(guardian).includes('guardian@example.invalid'),'Account switch drops previous relationship');
assert(!button(guardian,'Send support request'),'No request sent to a previous account’s Guardian');
act(()=>guardian.update(React.createElement(GuardianPanel,{...props,user:{id:'invited'},ownedSupportLinks:[],pendingSupportInvites:[{id:'request',owner_user_id:'other'}]})));
assert(text(guardian).includes('asked you to be their Guardian'));
act(()=>button(guardian,'People').props.onClick());
const review=guardian.root.findAllByType('button').find(b=>b.children.includes('Review invitations ('));
act(()=>review.props.onClick());
assert(text(guardian).includes('asked you to be their Guardian'),'A waiting invitation remains accessible via People');
const caretaker={...props,user:{id:'guardian',email:'guardian@example.invalid'},supportViewMode:'caretaker',isSupportAdult:true,canViewSupportProgress:true,canSendSupportNotes:true,canAddSupportRewards:true,activeSupportLink:{...link,can_suggest_tasks:true},guardianSupportRequests:[{id:'inbox',owner_user_id:'cozy',caregiver_email:'guardian@example.invalid',status:'open',request_type:'company',message:'Could you check in with me tonight?'},{id:'other-inbox',owner_user_id:'cozy',caregiver_email:'other@example.invalid',status:'open',request_type:'company',message:'hidden from this recipient'}],supportProgress:[],supportProgressView:'daily',selectedSupportName:'Cozy',displayedSupportPercent:25,displayedSupportCompleted:1,displayedSupportPossible:4,supportDailyEssentialCompleted:1,supportScheduledTodayCompleted:0,supportTodayDayLabel:'Tuesday'};
act(()=>guardian.update(React.createElement(GuardianPanel,caretaker)));
act(()=>button(guardian,'See updates and send a note').props.onClick());
assert(text(guardian).includes('" done"'),'Caregiver can intentionally open shared progress');
assert(button(guardian,'Send note 💛'),'One help composer opens by default');
assert(text(guardian).includes('Could you check in with me tonight?'),'Addressed Guardian sees the exact request');
assert(!text(guardian).includes('hidden from this recipient'),'Another recipient’s cached request is hidden');
act(()=>guardian.update(React.createElement(GuardianPanel,{...caretaker,activeSupportLink:{...caretaker.activeSupportLink,active:false}})));
assert(!text(guardian).includes('Could you check in with me tonight?'),'Paused recipient can no longer see previously cached requests');
act(()=>guardian.update(React.createElement(GuardianPanel,caretaker)));
const action = label => guardian.root.findByProps({'aria-label':'Support actions'}).findAllByType('button').find(n=>n.findAllByType('span').at(-1).children.join('')===label);
act(()=>action('To-do idea').props.onClick());
assert(guardian.root.findAllByProps({'aria-label':'Task suggestion'}).length===1);
assert(!button(guardian,'Send note 💛'),'Help forms replace each other');
act(()=>guardian.update(React.createElement(GuardianPanel,{...caretaker,canViewSupportProgress:false,canSendSupportNotes:false,canAddSupportRewards:false,activeSupportLink:{can_suggest_tasks:false}})));
assert(text(guardian).includes('share progress with you'));
assert(!text(guardian).includes('" done"'),'Turning progress off hides the progress bar');
assert(!guardian.root.findAllByProps({'aria-label':'Task suggestion'}).length,'Revocation removes the current composer');
act(()=>guardian.unmount());
console.log('Care/Guardian workspaces passed: direct tools, one menu, default requests, reward approval, sharing isolation and account switching.');
})().catch(error=>{console.error(error);process.exitCode=1;});
