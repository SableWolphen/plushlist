import { smallerStep } from "./gentle-day.js";
import { weeklyDates, validDate } from "./companion-journey.mjs";
import { seasonFor } from "./world-friend.mjs";

export function blocks(rows, minutes, mode, energy, completed = 0) {
  const cap = {rest:0, tiny:1, soft:2, recovery:2}[energy] ?? Infinity;
  const count = Math.max(0, Math.min(cap - completed, mode==="Overwhelmed" ? 3 : mode==="Low energy" ? 1 : 6));
  const plan=[];
  let cursor=0;
  for(const row of rows){
    if(!row?.key || row.done || row.isBonus || row.sourceTask?.archived_at)continue;
    if(plan.length>=count || cursor>=minutes)break;
    const estimate=Math.ceil(Number(row.sourceTask?.estimated_minutes));
    const size=mode==="Low energy"?2:estimate>0?Math.min(estimate,15):5;
    const end=Math.min(minutes,cursor+size);
    plan.push({row,start:cursor,end,steps:breakdown(row)});
    cursor=end;
  }
  return plan;
}
export function suggestedRoutine(rows,evening,energy,completed){
  const section=evening?"evening":"morning";
  const fallback=evening?["Set one thing out for tomorrow.","Write down one thing that went well.","Dim the lights and settle in."]:["Open a curtain and take a moment.","Choose one thing that matters today.","Leave room for a pause."];
  if(energy==="rest")return [fallback[fallback.length-1]];
  const options=rows.filter(r=>r.sourceTask?.section?.toLowerCase()===section);
  const tasks=blocks(options,30,"Plan my day",energy,completed).slice(0,2);
  return tasks.length?[...tasks.map(b=>b.row.label),fallback[fallback.length-1]]:fallback;
}
export function breakdown(row) {
  const label = row.label.toLowerCase();
  const custom=row.sourceTask?.tiny_label || row.sourceTask?.soft_label;
  if(!custom && /brush.*teeth|toothbrush/.test(label))return ["Get your toothbrush and toothpaste.","Brush your teeth.","Rinse the brush and put it back."];
  if(!custom && /drink.*water|fill.*bottle/.test(label))return ["Find your glass or bottle.","Fill it with water.","Take a sip and keep it nearby."];
  const ideas = [
    [/laundry|wash clothes/,"Sort one small load.","Set a reminder to check the wash."],
    [/tidy|clean|organize/,"Clear one small surface.","Return the supplies and pause."],
    [/email|message|reply/,"Draft just the main point.","Read it once before deciding to send."],
    [/study|read|write/,"Pick one paragraph to work on.","Bookmark the next place to start."],
    [/walk|exercise|workout/,"Choose a comfortable pace.","Pause and decide if that was enough."]
  ].find(([pattern])=>pattern.test(label));
  return [smallerStep(row),...(ideas?.slice(1) || ["Try the first part for two minutes.","Pause and choose what can wait."])];
}
export function recap(days,today) {
  const dates=weeklyDates(today).filter(d=>d<=today);
  const count=(list,key)=>list.filter(d=>days[d]?.[key]>0).length;
  const prior=dates.map(d=>new Date(Date.parse(d)-604800000).toISOString().slice(0,10));
  const steps=count(dates,"steps"), last=count(prior,"steps"), calm=count(dates,"calm");
  const suggestion = steps===0 ? "Try one two-minute start after breakfast." :
    !calm ? "Pair your next task with a quiet pause." :
    steps<last ? "Try a lighter plan with one priority." : "Keep one familiar task and a quiet pause together.";
  return {steps,last,calm,suggestion,comparison:prior.some(d=>days[d]),start:dates[0]};
}
export function memoryPages(days,today) {
  const pages={};
  for(const d of Object.keys(days).filter(d=>validDate(d)&&d<=today&&days[d]).sort().reverse()){
    (pages[d.slice(0,7)]??=[]).push(d);
  }
  return pages;
}
export function tale(today,days,voice,variant=0) {
  const season=seasonFor(today);
  const activity=days[today]||{};
  const [place,encounter,resolution]=[
    ["Lantern Lake","A tired firefly was trying to keep the whole sky bright by itself.","“You can take the night off,” whispered your plush. Together they counted stars until the little light blinked twice and went out."],
    ["a hill of sleepy flowers","A daisy stayed awake to hold a drop of rain for a thirsty bee.","Your plush tucked a leaf beneath the daisy. The drop rolled into the leaf, a little cup for morning. The petals folded shut."],
    ["the library in the willow tree","A little owl had lost the last page of a bedtime book.","Your plush folded a blank page and drew the owl asleep in a nest. By the time the ink dried, a tiny snore came from the next branch."],
    ["a tiny moonlit railway","A mouse in a red cap was waiting for the last passenger.","A snail waved from the far end of the platform. Your plush carried the suitcase, and the little train rolled away with everyone aboard."]
  ][(Number(today.slice(-2))+variant)%4];
  const keepsake=activity.journal?"a folded paper star":activity.calm?"a smooth, cool pebble":activity.steps?"a little brass compass":"a pocketful of soft wool";
  const greeting=voice==="Playful"?"Psst! I packed snacks for two.":voice==="Quiet"?"We can sit here together.":"I saved you a spot by the window.";
  return {title:season.name+" · "+place, greeting, text:[
    season.message+" At dusk, your plush found "+keepsake+" under the windowsill. A note on the glass said, “Follow the last little light.”",
    "The light led all the way to "+place+". "+encounter,
    resolution,
    "On the way home, the moon lit the path. Under a quilt stitched with constellations, your plush left a warm space for you."
  ]};
}

// A single pause between active dates preserves continuity without inventing activity.
export function returnRun(days,today) {
  let count=0, pauses=0;
  for(let i=0;i<=Object.keys(days).length+1;i++){
    const d=new Date(Date.parse(today)-i*86400000).toISOString().slice(0,10);
    if(days[d])count++;
    else if(i>0 && ++pauses>1)break;
  }
  return count;
}
export const charms=["🌠","🐚","🪶","🍀","🎐","🪷","🧶","🍄","🌻","💎","🐳","🦋"];
export function gift(today) {
  return charms[(Math.floor(Date.parse(today)/86400000)*7)%charms.length];
}
