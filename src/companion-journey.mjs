// Read only earned days, without accessing any task, journal or mood text.
export function summarize(days,prefix){
  const dates=Object.keys(days).filter(d=>d.startsWith(prefix)).sort();
  const sum=key=>dates.reduce((n,d)=>n+Number(days[d][key]||0),0);
  return {count:dates.length,steps:sum("steps"),checks:sum("hello"),notes:sum("journal"),pauses:sum("calm")};
}
export const friendship=[
  [1,"New Friends","Room and first shelf"],
  [5,"Snuggle Buddies","Peach pillow"],
  [10,"Cozy Companions","Mint pajamas"],
  [15,"Little Explorers","Camp lantern"],
  [20,"Best Buddies","Little fox"],
  [30,"Forever Friends","Tree house view"],
  [50,"Cozy Family","Panda friend"],
  [100,"PlushLife Legend","Shooting star"]
];
export const badges=[
  ["First hello",s=>s.count>=1],["Seven caring days",s=>s.count>=7],
  ["25 little steps",s=>s.steps>=25],["100 little steps",s=>s.steps>=100],
  ["A quiet minute",s=>s.pauses>=1],["Ten check-ins",s=>s.checks>=10],
  ["First reflection",s=>s.notes>=1],["A year of care",s=>s.count>=365]
];
export const stickerSet=Array.from("🍓🌈🐧🧁🌷🐝🌙🐳🐾🦊🪁🦄🐚🍄🌻🐢🍋🍂☕🦋🧩🍉🎀🧸🪐🌸🌲⭐🐈🍪🦕");
export const stickerFor=date=>stickerSet[(Number(date.slice(8))-1+Number(date.slice(5,7))*3)%stickerSet.length];
export function validDate(date){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return false;
  const d=new Date(date+"T12:00:00Z");
  return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===date;
}
export function weeklyDates(today){
  const end=new Date(today+"T12:00:00Z");
  end.setUTCDate(end.getUTCDate()-(end.getUTCDay()+6)%7);
  return Array.from({length:7},(_,i)=>new Date(end.getTime()+86400000*i).toISOString().slice(0,10));
}
