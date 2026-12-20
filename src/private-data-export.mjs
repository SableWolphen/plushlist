// Read-only portability, not a sync queue, guest profile or encrypted recovery snapshot.
const PAGE = 200;
const MAX_ROWS = 20000;
const MAX_BYTES = 12000000;
const OWNER = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const spec = (key, table, order, columns) => ({key, table, order, fields:("user_id " + columns).split(" ")});
const DAILY = spec("daily_progress","daily_progress","progress_date","progress_date completed_keys updated_at");
const REST = spec("rest_days","rest_days","rest_date","rest_date created_at");
const JSON_TABLES = [
  spec("tasks","tracker_tasks","task_key","task_key day_id section task detail sort_order is_bonus schedule_type start_date end_date one_time_date why_note soft_label tiny_label estimated_minutes essential_on_low_capacity archived_at archive_reason schedule_days reminder_time paused_since paused_until pause_reason created_at"),
  spec("schedules","tracker_schedules","day_id","day_id label wake morning work workout home entries updated_at"),
  DAILY, REST,
  spec("private_reflections","private_notes","note_date","note_date body prompt updated_at"),
  spec("mood_and_energy_check_ins","daily_check_ins","check_date","check_date capacity mood energy day_type support_preference soft_day custom_essentials next_step_skip_key created_at updated_at"),
  spec("weekly_intentions","weekly_intentions","week_start","week_start body updated_at"),
  spec("weekly_intention_checkins","weekly_intention_checkins","week_start","week_start feeling created_at"),
  spec("task_completion_history","tracker_progress","task_key","task_key completed updated_at"),
  spec("care_session_history","care_session_logs","id","id session_id session_kind started_at completed_at outcome check_date"),
  spec("plush_path_progress","plush_path_progress","path_id","path_id current_day completed_days status started_at updated_at"),
];

class ExportStop extends Error {
  constructor(code) { super(code); this.code = code; }
}
const safeRecord = value => value != null && typeof value === "object" && !Array.isArray(value);
const date = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value+"T00:00:00Z")) && new Date(value+"T00:00:00Z").toISOString().slice(0,10) === value;
const scalar = value => value === null || typeof value === "string" || typeof value === "boolean" || Number.isFinite(value);
const textList = value => Array.isArray(value) && value.every(item => typeof item === "string");
const blocked = context => {
  if (context.signal?.aborted) throw new ExportStop("stopped");
  if (!context.online()) throw new ExportStop("offline");
};

export async function verifyExportOwner(client, context) {
  blocked(context);
  if (!OWNER.test(context.userId || "") || !client?.auth?.getUser) throw new ExportStop("account");
  // The server authenticates this user; a persisted session alone is not proof.
  const { data, error } = await client.auth.getUser();
  blocked(context);
  if (error || data?.user?.id !== context.userId || data.user.is_anonymous === true) throw new ExportStop("account");
}

function projectRow(input, table) {
  const projected = {};
  for (const key of table.fields) {
    if (!Object.prototype.hasOwnProperty.call(input,key)) throw new ExportStop("incomplete");
    const value = input[key];
    if (key === "entries" && Array.isArray(value)) {
      if (!value.every(row => safeRecord(row) && typeof row.time === "string" && typeof row.text === "string")) throw new ExportStop("incomplete");
      projected[key] = value.map(({time,text}) => ({time,text}));
    } else if (key === "completed_keys") {
      if (!textList(value)) throw new ExportStop("incomplete");
      projected[key] = value;
    } else if ((["custom_essentials","schedule_days"].includes(key) && textList(value))
        || (key === "completed_days" && Array.isArray(value) && value.every(Number.isSafeInteger))
        || scalar(value)) {
      projected[key] = value;
    } else throw new ExportStop("incomplete");
  }
  return projected;
}

async function readRows(client, table, context, limit) {
  const rows = [];
  const keys = new Set();
  let total;
  do {
    blocked(context);
    const start = rows.length;
    let query = client.from(table.table).select(table.fields.join(","), {count:"exact"})
      .eq("user_id",context.userId).order(table.order,{ascending:true}).range(start,start+PAGE-1);
    if (context.signal) query = query.abortSignal(context.signal);
    const {data,error,count} = await query;
    blocked(context);
    if (error || !Array.isArray(data) || !Number.isSafeInteger(count) || count < 0 ||
        (total !== undefined && count !== total) || data.length !== Math.min(PAGE,count-start)) throw new ExportStop("incomplete");
    total = count;
    if (total > MAX_ROWS) throw new ExportStop("large");
    for (const row of data) {
      if (!safeRecord(row) || row.user_id !== context.userId) throw new ExportStop("account");
      const key = row[table.order];
      if (typeof key !== "string" || !key || keys.has(key) ||
          (["progress_date","rest_date","check_date","note_date","week_start"].includes(table.order) && !date(key))) throw new ExportStop("incomplete");
      keys.add(key);
      const projected = projectRow(row,table);
      limit.bytes += JSON.stringify(projected).length * 2;
      if (limit.bytes > MAX_BYTES) throw new ExportStop("large");
      rows.push(projected);
    }
  } while (rows.length < total);
  return rows;
}

const habitFields = ["minimum","stretch","unit","direction","weeklyTarget","weeklyMode","weeklySince"];
const logFields = ["amount","unit","minimum","stretch","lighter","at"];
function localMap(values, fields, numeric) {
  if (!safeRecord(values)) throw new ExportStop("local");
  return Object.fromEntries(Object.entries(values).map(([key, value]) => {
    if (!key || key.length > 120 || !safeRecord(value) || !numeric.every(field => (Number.isFinite(value[field]) && value[field] >= 0)
        || (field === "amount" && value.lighter === true && value.amount === null))) throw new ExportStop("local");
    return [key,Object.fromEntries(fields.filter(field=>Object.prototype.hasOwnProperty.call(value,field)).map(field=>{
      if (!scalar(value[field])) throw new ExportStop("local");
      return [field,value[field]];
    }))];
  }));
}

function readOwnHabits(storage, userId, localPlatform, syncedTaskKeys) {
  try {
    // Never enumerate localStorage and never use the guest or most-recent key.
    if (!storage) throw new ExportStop("local");
    const raw = storage.getItem("plushlife:habit-studio:"+userId+":v1");
    const source = localPlatform === "android" ? "this Android app, this account" : "this browser, this account";
    if (raw === null) return {source,status:"no_records"};
    if (raw.length * 2 > MAX_BYTES) throw new ExportStop("large");
    const data = JSON.parse(raw);
    if (!safeRecord(data) || data.version !== 1 || !safeRecord(data.logs)) throw new ExportStop("local");
    const routine=data.routine;
    if (routine!==undefined && (!Array.isArray(routine) || routine.length>8 || new Set(routine).size!==routine.length ||
        !routine.every(key=>typeof key==="string" && key && key===key.trim() && key.length<=120 &&
          !/[\u0000-\u001f\u007f]/.test(key) && !["__proto__","prototype","constructor"].includes(key)))) throw new ExportStop("local");
    return {source,status:"saved",version:1,
      ...(routine?.length && routine.every(key=>syncedTaskKeys.has(key)) ? {routine:[...routine]} : {}),
      goals:localMap(data.goals,habitFields,["minimum","stretch"]),
      amount_logs:Object.fromEntries(Object.entries(data.logs).map(([day,logs])=>{
        if (!date(day)) throw new ExportStop("local");
        return [day,localMap(logs,logFields,["amount"])];
      }))};
  } catch (error) {
    if (error instanceof ExportStop) throw error;
    throw new ExportStop("local");
  }
}

function dailyCsv(records) {
  const checked = new Map(records.daily_progress.map(row=>[row.progress_date,new Set(row.completed_keys).size]));
  const rest = new Set(records.rest_days.map(row=>row.rest_date));
  const dates = [...new Set([...checked.keys(),...rest])].sort();
  return "date,completed_steps,rest_day\r\n" + dates.map(day=>[day,checked.get(day)||0,rest.has(day)?"yes":"no"].join(",")).join("\r\n") + (dates.length?"\r\n":"");
}

export async function preparePrivateExport(client, {format, userId, includeHabits=false, storage, localPlatform, signal, online=()=>true, now=()=>new Date()}={}) {
  const context = {userId,signal,online};
  try {
    if (!["json","csv"].includes(format)) throw new ExportStop("incomplete");
    await verifyExportOwner(client,context);
    const selected = format === "csv" ? [DAILY, REST] : JSON_TABLES;
    const limit = {bytes:0};
    const records = {};
    for (const table of selected) records[table.key] = await readRows(client,table,context,limit);
    await verifyExportOwner(client,context);
    const local = format === "json" && includeHabits ? readOwnHabits(storage,userId,localPlatform,new Set(records.tasks.map(task=>task.task_key))) : null;
    const stamp = now().toISOString();
    const content = format === "csv" ? dailyCsv(records) : JSON.stringify({
      exported_at:stamp,
      export_manifest:{version:1,owner_id:userId,source:"synced account records for the listed categories; not a single database snapshot",
        records:Object.fromEntries(Object.entries(records).map(([key,rows])=>[key,rows.length])),
        exclusions:["Guardian-linked data","account credentials and device tokens","billing","preferences and room inventory","legacy private chats","offline changes waiting to sync","other on-device data"],
        on_device_habits:local?.status || "not_requested"},
      ...records,
      ...(local ? {on_device_habit_amounts:local}:{}),
    },null,2);
    if (content.length * 2 > MAX_BYTES) throw new ExportStop("large");
    blocked(context);
    return {content,mime:format === "csv"?"text/csv;charset=utf-8":"application/json",
      filename:"plushlife-"+(format==="csv"?"daily-progress":"private-copy")+"-"+stamp.slice(0,10)+"."+format,
      noLocal:local?.status==="no_records"};
  } catch (error) {
    if (error instanceof ExportStop) throw error;
    blocked(context);
    throw new ExportStop("incomplete");
  }
}
