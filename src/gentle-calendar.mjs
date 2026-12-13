// Pure calendar recurrence and gentle planning helpers.
function realDate(value) { const d=new Date(value+"T12:00:00"); return !Number.isNaN(d.getTime()) && [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")===value; }
export function calendarOccurrences(items, start, end) {
  const output = [];
  const valid = /^\d{4}-\d{2}-\d{2}$/;
  if (!valid.test(start || "") || !valid.test(end || "") || start > end || !realDate(start) || !realDate(end)) return output;
  for (const item of items || []) {
    if (!item || !valid.test(item.date || "") || !realDate(item.date) || !["once","daily","weekly","monthly"].includes(item.repeat)) continue;
    const seed = new Date(item.date + "T12:00:00");
    if (Number.isNaN(seed.getTime())) continue;
    let cursor = new Date(start + "T12:00:00");
    const last = new Date(end + "T12:00:00");
    for (let n=0; cursor <= last && n < 370; n++, cursor.setDate(cursor.getDate()+1)) {
      const iso = [cursor.getFullYear(),String(cursor.getMonth()+1).padStart(2,"0"),String(cursor.getDate()).padStart(2,"0")].join("-");
      if (iso < item.date) continue;
      const days = Math.round((Date.UTC(cursor.getFullYear(),cursor.getMonth(),cursor.getDate())-Date.UTC(seed.getFullYear(),seed.getMonth(),seed.getDate()))/86400000);
      const matches = item.repeat === "once" ? iso === item.date :
        item.repeat === "daily" ? true :
        item.repeat === "weekly" ? days >= 0 && days % 7 === 0 :
        cursor.getDate() === Math.min(seed.getDate(),new Date(cursor.getFullYear(),cursor.getMonth()+1,0).getDate());
      if (matches) output.push({ ...item, occurrence: iso });
    }
  }
  return output.sort((a,b)=>a.occurrence.localeCompare(b.occurrence) || (a.time || "").localeCompare(b.time || ""));
}
export const occurrenceKey = event => event.id + ":" + event.occurrence;
export function importantUpcoming(items, today, days=7) {
  const from=new Date(today+"T12:00:00");
  if(Number.isNaN(from.getTime())) return [];
  from.setDate(from.getDate()+Math.max(0,Math.min(60,days)));
  const until=[from.getFullYear(),String(from.getMonth()+1).padStart(2,"0"),String(from.getDate()).padStart(2,"0")].join("-");
  return calendarOccurrences(items,today,until).filter(item=>item.important || item.category==="bill");
}
export function brainDumpLines(raw) {
  const seen=new Set();
  return String(raw||"").split(/\n|;/).map(text=>text.replace(/^[-*•\s]+/,"").trim().slice(0,120)).filter(text=>{const key=text.toLowerCase();if(!text||seen.has(key))return false;seen.add(key);return true;}).slice(0,25);
}
// Two reminders are the same series when they have the same name and repeat
// and land on the same days: the same date (once), every day (daily), the
// same weekday (weekly) or the same day of the month (monthly), whatever day
// each series started. Times only tell them apart when both have one.
// ignoreId leaves out the reminder being edited.
function seriesDay(date, repeat) {
  if (!realDate(date || "")) return null;
  const d = new Date(date + "T12:00:00");
  if (repeat === "once") return date;
  if (repeat === "daily") return "every day";
  if (repeat === "weekly") return "weekday " + d.getDay();
  if (repeat === "monthly") return "day " + d.getDate();
  return null;
}
export function alreadyListed(items, entry, { ignoreId = null } = {}) {
  const name = String(entry?.title || "").trim().toLowerCase();
  const day = seriesDay(entry?.date, entry?.repeat);
  if (!name || !day) return false;
  const time = entry.time || "";
  return (items || []).some(item => item && (ignoreId == null || item.id !== ignoreId) &&
    String(item.title || "").trim().toLowerCase() === name &&
    item.repeat === entry.repeat &&
    seriesDay(item.date, item.repeat) === day &&
    (!(item.time || "") || !time || (item.time || "") === time));
}
export const GENTLE_TEMPLATES = [
 { title:"Pay rent",category:"bill",repeat:"monthly",important:true },
 { title:"Take out trash",category:"home",repeat:"weekly",important:false },
 { title:"Drink some water",category:"care",repeat:"daily",important:false },
 { title:"Check upcoming appointments",category:"life",repeat:"weekly",important:false },
 { title:"Gather keys and wallet",category:"leaving",repeat:"daily",important:false }
];

// Build a single write for the entire selection. Never shift a recurring
// series or either end of an occurrence that already has a completion mark.
export function moveReminders(items, done, ids, date, now = new Date()) {
  const selected = new Set(ids);
  if(!realDate(date) || !selected.size)return {error:"Pick reminders and a valid day."};
  const moving = items.filter(item=>selected.has(item.id));
  if(moving.length!==selected.size || moving.some(item=>item.repeat!=="once" ||
    done[occurrenceKey({...item,occurrence:item.date})] || done[occurrenceKey({...item,occurrence:date})])){
    return {error:"Only unfinished one-time reminders can move. Check your selection."};
  }
  const next = items.map(item=>selected.has(item.id) ? {...item,date,updatedAt:now.toISOString()} : item);
  for(const item of next){
    if(selected.has(item.id)&&alreadyListed(next,item,{ignoreId:item.id})){
      return {error:"That would duplicate “"+item.title+"”. Nothing moved."};
    }
  }
  return {items:next};
}
