import { cleanQuickTaskDays } from "./quick-task-schedule.mjs";

export const taskEditorKinds = [["regular","Task"],["build","Build a habit"],["reduce","Cut back"]];
export const taskEditorDays = [["mon","Monday"],["tue","Tuesday"],["wed","Wednesday"],["thu","Thursday"],["fri","Friday"],["sat","Saturday"],["sun","Sunday"]];
const ALL = taskEditorDays.map(([id])=>id);
const WEEKDAYS = ALL.slice(0,5);
export const isSomedayEdit = task => task?.paused_until === "2099-12-31";
export function actualDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value||"")) return false;
  const date=new Date(value+"T12:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10)===value;
}
export function taskEditorDateLabel(date, year=false) {
  return actualDate(date) ? new Date(date+"T12:00:00Z").toLocaleDateString(undefined,{weekday:"long",month:"long",day:"numeric",...(year?{year:"numeric"}:{}),timeZone:"UTC"}) : "";
}
export const editorReminderClock = value => /^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?$/.test(value||"") ? String(value).slice(0,5) : "";
const clockCopy = value => {
  const valid=editorReminderClock(value);
  if (!valid) return "";
  const [hour,mins]=valid.split(":");
  return (Number(hour)%12||12)+":"+mins+(Number(hour)<12?" AM":" PM");
};
const dayNames = days => new Intl.ListFormat(undefined,{type:"conjunction"}).format(ALL.filter(id=>days.includes(id)).map(id=>taskEditorDays.find(([key])=>key===id)[1]));
export function timingSummary(value, selectedDate="") {
  const {repeat, day, days=[], date="", start="", end="", reminder}=value;
  const time=day==="someday" || repeat==="someday" ? "" : clockCopy(reminder);
  const name=repeat==="once" ? (
    day==="selected" ? (taskEditorDateLabel(selectedDate)||"Selected day") : day==="date" ? (taskEditorDateLabel(date)||"Choose a date") :
    day==="tomorrow" ? "Tomorrow" : day==="someday" ? "Someday" : "Today"
  ) : repeat==="daily" ? "Every day" : repeat==="weekdays" ? "Weekdays" : repeat==="range" ?
    ((taskEditorDateLabel(start)||"Start date")+" to "+(taskEditorDateLabel(end)||"end date")) : repeat==="someday" ? "Someday" :
    days.length ? "Repeats on "+dayNames(days) : "Choose repeating days";
  return [name,...(repeat==="once"&&day!=="someday"?["Just once"]:[]),time?"Reminder "+time:"No reminder"].join(" · ");
}
export function editorTimingFromTask(task) {
  if (isSomedayEdit(task)) return {repeat:"someday",day:"someday",days:[],reminder:""};
  if (task.schedule_type==="once") return {repeat:"once",day:"date",date:task.one_time_date||"",days:[],reminder:task.reminder_time||""};
  if (task.schedule_type==="range") return {repeat:"range",day:"today",start:task.start_date||"",end:task.end_date||"",days:[],reminder:task.reminder_time||""};
  const legacy=cleanQuickTaskDays(task.schedule_days);
  const days=legacy.length?legacy:ALL.includes(task.day_id)?[task.day_id]:[];
  return {repeat:days.length===0||days.length===7?"daily":days.length===5&&WEEKDAYS.every(id=>days.includes(id))?"weekdays":"custom",
    day:"today",days,reminder:task.reminder_time||""};
}
const dateDay = date => taskEditorDays[(new Date(date+"T12:00:00Z").getUTCDay()+6)%7][0];
export function applyEditorTiming(task,value,today,selectedDate) {
  if (isSomedayEdit(task)||taskTimingProblem(value)) return task;
  const next={...task,reminder_time:value.reminder||null};
  const prior=editorTimingFromTask(task);
  // A time-only edit must not rewrite legacy weekdays, ranges or their order.
  const sameTiming=prior.repeat===value.repeat && prior.day===value.day &&
    (prior.date||"")===(value.date||"") && (prior.start||"")===(value.start||"") && (prior.end||"")===(value.end||"") &&
    cleanQuickTaskDays(prior.days).join()===cleanQuickTaskDays(value.days).join();
  if (sameTiming) return next;
  if (value.repeat==="once") {
    const date=value.day==="selected"?selectedDate:value.day==="today"?today:value.date;
    if (!actualDate(date)) return task;
    return {...next,schedule_type:"once",one_time_date:date,start_date:null,end_date:null,
      day_id:task.day_id==="daily"?"daily":dateDay(date),schedule_days:[]};
  }
  if (value.repeat==="range") return {...next,schedule_type:"range",start_date:value.start,end_date:value.end,one_time_date:null,schedule_days:[]};
  const days=value.repeat==="daily"?(task.day_id==="daily"?[]:ALL):value.repeat==="weekdays"?WEEKDAYS:cleanQuickTaskDays(value.days);
  return {...next,schedule_type:"weekly",schedule_days:days,one_time_date:null,start_date:null,end_date:null};
}
export function taskTimingProblem(value) {
  if (value.repeat==="custom" && !cleanQuickTaskDays(value.days).length) return "Pick at least one repeating day.";
  if (value.repeat==="range" && (!actualDate(value.start)||!actualDate(value.end)||value.end<value.start)) return "Choose a valid start and end date.";
  if (value.repeat==="once" && value.day==="date" && !actualDate(value.date)) return "Choose a valid date.";
  return "";
}
