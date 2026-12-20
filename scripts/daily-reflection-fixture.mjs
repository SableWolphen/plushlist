// Independent tours model returning users who have already seen the automatic
// invitation. Manual check-in entry points remain testable; the dedicated
// daily-reflection tour does not use this helper.
export function seedDailyReflectionSeen(context,{owners,timezone,clock=null,extraDays=0}) {
  return context.addInitScript(({owners,timezone,clock,extraDays})=>{
    const date=clock ? new Date(clock) : new Date();
    const day=new Intl.DateTimeFormat("en-CA",{timeZone:timezone,year:"numeric",month:"2-digit",day:"2-digit"}).format(date);
    const noon=new Date(day+"T12:00:00Z");
    for(let offset=0;offset<=extraDays;offset++){
      const key=new Date(noon.getTime()+offset*86400000).toISOString().slice(0,10);
      for(const owner of owners) localStorage.setItem("plushlife:daily-reflection-prompt:"+owner+":"+key,"shown");
    }
  },{owners,timezone,clock,extraDays});
}
