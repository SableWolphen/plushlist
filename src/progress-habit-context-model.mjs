import {habitCivilDate} from "./habit-studio-week.mjs";

export const MIN_CONTEXT_DAYS=5;
const text=value=>value.charAt(0).toUpperCase()+value.slice(1);
const moods=new Set(["happy","calm","okay","tired","stressed","anxious","sad","angry","lonely","overwhelmed","numb","sick"]);
const levels=new Set(["empty","low","steady","high"]);

// The caller passes only the owner-validated days in the most recent complete period.
export function habitContext({rows=[],habit="",mode="mood",pair="",first="",second=""}={}){
  const byDate=new Map();
  if(!habit)return {choices:[],groups:[],ready:false,lead:null};
  for(const row of rows)if(row?.record&&!row.rest&&habitCivilDate(row.date)&&row.keys instanceof Set)byDate.set(row.date,row);
  const days=[...byDate.values()].sort((a,b)=>b.date.localeCompare(a.date));
  const moodDays=days.filter(row=>moods.has(row.mood));
  const choices=[...new Set(moodDays.map(row=>row.mood))]
    .map(key=>({key,label:text(key),count:moodDays.filter(row=>row.mood===key).length}))
    .sort((a,b)=>b.count-a.count||a.label.localeCompare(b.label));
  let selected=[],groups=[];
  const group=(key,label,population,include)=>{
    const dates=population.filter(include).map(row=>({date:row.date,marked:row.keys.has(habit)}));
    return {key,label,total:dates.length,marked:dates.filter(row=>row.marked).length,dates};
  };
  if(mode==="mood"){
    const keys=choices.map(choice=>choice.key);
    const enough=key=>choices.some(choice=>choice.key===key&&choice.count>=MIN_CONTEXT_DAYS);
    const defaults=enough("happy")&&enough("tired")?["happy","tired"]:keys;
    const left=keys.includes(first)?first:defaults[0];
    const right=keys.includes(second)&&second!==left?second:defaults.find(key=>key!==left);
    selected=[left,right].filter(Boolean);
    groups=selected.map(key=>group(key,text(key),moodDays,row=>row.mood===key));
  }else if(mode==="energy"){
    const population=days.filter(row=>levels.has(row.energy));
    const low=row=>row.energy==="empty"||row.energy==="low";
    groups=[group("low","Low",population,low),group("higher","Higher",population,row=>!low(row))];
  }else if(mode==="pair"&&pair&&pair!==habit){
    groups=[group("with","With this habit",days,row=>row.keys.has(pair)),group("without","No checkmark for it",days,row=>!row.keys.has(pair))];
  }
  const ready=groups.length===2&&groups.every(g=>g.total>=MIN_CONTEXT_DAYS);
  const delta=ready?groups[0].marked/groups[0].total-groups[1].marked/groups[1].total:0;
  // A descriptive nudge only: never claim significance, causality or advice from a tiny gap.
  const lead=Math.abs(delta)>=0.2?(delta>0?groups[0]:groups[1]):null;
  return {choices,selected,groups,ready,lead,total:groups.reduce((n,g)=>n+g.total,0)};
}
