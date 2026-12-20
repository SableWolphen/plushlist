// Read only the exact dates we're about to show. Never modify a schedule
// or infer an unchecked day from partial/offline history.
const validDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value || "") &&
  Number.isFinite(Date.parse(value+"T12:00:00Z")) &&
  new Date(value+"T12:00:00Z").toISOString().slice(0,10)===value;
export function priorOneTimeTasks(tasks,today) {
  if(!validDate(today)) return [];
  return (tasks || []).filter(task=>task.task_key&&!task.archived_at&&task.schedule_type==="once"&&
    validDate(task.one_time_date)&&task.one_time_date<today)
    .sort((a,b)=>b.one_time_date.localeCompare(a.one_time_date)||String(a.task).localeCompare(String(b.task)));
}
export async function loadCompletedForCandidateDates(client,owner,dates) {
  if(!owner||!client||dates.some(date=>!validDate(date)))throw Error("Completion history unavailable");
  const uniq=[...new Set(dates)];
  const completed=new Map();
  for(let i=0;i<uniq.length;i+=40) {
    const batch=uniq.slice(i,i+40);
    const {data,error}=await client.from("daily_progress").select("progress_date, completed_keys")
      .eq("user_id",owner).in("progress_date",batch);
    if(error||!Array.isArray(data))throw Error("Completion history unavailable");
    for(const row of data) {
      if(!batch.includes(row.progress_date)||!Array.isArray(row.completed_keys))throw Error("Unverified completion history");
      completed.set(row.progress_date,new Set(row.completed_keys));
    }
  }
  return completed;
}
