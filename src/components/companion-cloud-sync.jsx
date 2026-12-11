import { companionAccountKey } from "../companion-account-storage.mjs";
const AUTH_KEY = "sb-pvitdhixycegmcovapyh-auth-token";
const SUPABASE_URL = "https://pvitdhixycegmcovapyh.supabase.co";
const SUPABASE_KEY = "sb_publishable_SScDCEHovc68ITiEUu6lCg_mHPe2oaI";
const FIRST_SEEN_KEY = "plushlife:companion:first-seen:v1";
const HISTORY_KEY = "plushlife:companion:history:v1";
const HABIT_STATE_KEY = "plushlife:habit-coach:v1";
const SYNCED_DAYS = 45;
const FALLBACK_SYNC_MS = 120000;

function safeJson(value, fallback = null) {
  try { return JSON.parse(value); } catch (_error) { return fallback; }
}
function storageJson(key, fallback) {
  try { const value = localStorage.getItem(key); return value === null ? fallback : safeJson(value, fallback); } catch (_error) { return fallback; }
}
function storageHas(key) { try { return localStorage.getItem(key) !== null; } catch (_error) { return false; } }
function storageSet(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (_error) {} }
function plainObject(value) { return value && typeof value === "object" && !Array.isArray(value) ? value : {}; }

function findAccessToken(value, depth = 0) {
  if (!value || depth > 4) return "";
  if (typeof value === "string") {
    if (value.split(".").length === 3) return value;
    const parsed = safeJson(value, null);
    return parsed ? findAccessToken(parsed, depth + 1) : "";
  }
  if (Array.isArray(value)) {
    for (const item of value) { const token = findAccessToken(item, depth + 1); if (token) return token; }
    return "";
  }
  if (typeof value === "object") {
    if (typeof value.access_token === "string") return value.access_token;
    for (const item of Object.values(value)) { const token = findAccessToken(item, depth + 1); if (token) return token; }
  }
  return "";
}
function currentAccessToken() { try { return findAccessToken(localStorage.getItem(AUTH_KEY)); } catch (_error) { return ""; } }
function userIdFromToken(token) {
  try {
    const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = payload + "=".repeat((4 - payload.length % 4) % 4);
    return safeJson(atob(padded), {})?.sub || "";
  } catch (_error) { return ""; }
}
function isoDateOffset(days) {
  const now = new Date(); const date = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() + days, 12)); return date.toISOString().slice(0, 10);
}

function localCompanionState(userId) {
  const days = {};
  for (let offset = -(SYNCED_DAYS - 1); offset <= 1; offset += 1) {
    const date = isoDateOffset(offset);
    const gentleKey = companionAccountKey(`plushlife:gentle-day:${date}`, userId);
    const windDownKey = companionAccountKey(`plushlife:wind-down:${date}`, userId);
    const supportKey = companionAccountKey(`plushlife:support-need:${date}`, userId);
    const day = {};
    if (storageHas(gentleKey)) day.gentle_done = storageJson(gentleKey, {});
    if (storageHas(windDownKey)) day.wind_down = storageJson(windDownKey, {});
    if (storageHas(supportKey)) day.support_need = storageJson(supportKey, "");
    if (Object.keys(day).length) days[date] = day;
  }
  return {
    version: 2,
    first_seen: storageJson(companionAccountKey(FIRST_SEEN_KEY, userId), "") || "",
    history: Array.isArray(storageJson(companionAccountKey(HISTORY_KEY, userId), [])) ? storageJson(companionAccountKey(HISTORY_KEY, userId), []).slice(0, SYNCED_DAYS) : [],
    days,
    // Never upload the shared legacy habit-coach key: its owner cannot be established.
    habit_coach: plainObject(storageJson(companionAccountKey(HABIT_STATE_KEY, userId), {})),
    updated_at: new Date().toISOString(),
  };
}

function mergeHistory(cloud = [], local = []) {
  const byDate = new Map();
  for (const item of cloud) if (item?.date) byDate.set(item.date, item);
  for (const item of local) if (item?.date) byDate.set(item.date, { ...(byDate.get(item.date) || {}), ...item });
  return [...byDate.values()].sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, SYNCED_DAYS);
}
function mergeHabitHistory(cloud = {}, local = {}) {
  const merged = { ...plainObject(cloud) };
  for (const [date, localDay] of Object.entries(plainObject(local))) merged[date] = { ...(plainObject(cloud)?.[date] || {}), ...(plainObject(localDay)) };
  return merged;
}
function newerObject(cloud = {}, local = {}) {
  cloud = plainObject(cloud); local = plainObject(local);
  const cloudTime = Date.parse(cloud?.updated_at || "") || 0;
  const localTime = Date.parse(local?.updated_at || "") || 0;
  return cloudTime > localTime ? { ...local, ...cloud } : { ...cloud, ...local };
}
function mergeEventList(cloud = [], local = [], limit = 180) {
  const map = new Map();
  for (const item of [...(Array.isArray(cloud) ? cloud : []), ...(Array.isArray(local) ? local : [])]) if (item?.id) map.set(item.id, { ...(map.get(item.id) || {}), ...item });
  return [...map.values()].sort((a,b)=>String(a.date || "").localeCompare(String(b.date || "")) || Number(a.hour || 0)-Number(b.hour || 0) || Number(a.minute || 0)-Number(b.minute || 0)).slice(-limit);
}
function mergeBackgroundEngine(cloud = {}, local = {}) {
  cloud = plainObject(cloud); local = plainObject(local);
  const preferred = newerObject(cloud, local);
  const checkIns = { ...plainObject(cloud?.checkIns) };
  for (const [date, item] of Object.entries(plainObject(local?.checkIns))) checkIns[date] = newerObject(checkIns[date] || {}, item || {});
  const habitProfiles = { ...plainObject(cloud?.habitProfiles), ...plainObject(local?.habitProfiles) };
  const experiments = { ...plainObject(cloud?.experiments), ...plainObject(local?.experiments) };
  return {
    ...preferred,
    version: Math.max(Number(cloud?.version || 0), Number(local?.version || 0), 3),
    completionEvents: mergeEventList(cloud?.completionEvents || [], local?.completionEvents || []),
    checkIns,
    habitProfiles,
    experiments,
    learning: preferred.learning || {},
    suggestions: Array.isArray(preferred.suggestions) ? preferred.suggestions : [],
    userChoices: { ...plainObject(cloud?.userChoices), ...plainObject(local?.userChoices) },
    maintenance: newerObject(cloud?.maintenance || {}, local?.maintenance || {}),
    updated_at: new Date().toISOString(),
  };
}
function mergeNestedMeta(cloud = {}, local = {}) {
  cloud = plainObject(cloud); local = plainObject(local);
  const merged = { ...cloud, ...local };
  const background = mergeBackgroundEngine(cloud?.__background_engine || {}, local?.__background_engine || {});
  if (Object.keys(background).length) merged.__background_engine = background;
  for (const key of ["__retention", "__resilience"]) {
    if (cloud?.[key] || local?.[key]) merged[key] = newerObject(cloud?.[key] || {}, local?.[key] || {});
  }
  return merged;
}

function mergeHabitCoach(cloud = {}, local = {}) {
  cloud = plainObject(cloud); local = plainObject(local);
  const cloudExperiments = Array.isArray(cloud?.experiments) ? cloud.experiments : [];
  const localExperiments = Array.isArray(local?.experiments) ? local.experiments : [];
  const experiments = new Map();
  for (const item of cloudExperiments) if (item?.id) experiments.set(item.id, item);
  for (const item of localExperiments) if (item?.id) experiments.set(item.id, { ...(experiments.get(item.id) || {}), ...item });
  const cloudPaths = plainObject(cloud?.paths);
  const localPaths = plainObject(local?.paths);
  const active = localPaths.active || cloudPaths.active || null;
  const completed = [...new Set([...(Array.isArray(cloudPaths.completed) ? cloudPaths.completed : []), ...(Array.isArray(localPaths.completed) ? localPaths.completed : [])])];
  return {
    version: 1,
    anchors: { ...plainObject(cloud?.anchors), ...plainObject(local?.anchors) },
    goals: { ...plainObject(cloud?.goals), ...plainObject(local?.goals) },
    meta: mergeNestedMeta(cloud?.meta || {}, local?.meta || {}),
    experiments: [...experiments.values()].slice(-40),
    paths: { ...cloudPaths, ...localPaths, active, completed },
    reviews: { ...plainObject(cloud?.reviews), ...plainObject(local?.reviews) },
    history: mergeHabitHistory(cloud?.history || {}, local?.history || {}),
    measurements: mergeHabitHistory(cloud?.measurements || {}, local?.measurements || {}),
    recovery: { ...plainObject(cloud?.recovery), ...plainObject(local?.recovery) },
    updated_at: new Date().toISOString(),
  };
}

function mergeState(cloud = {}, local = {}) {
  cloud = plainObject(cloud); local = plainObject(local);
  const cloudDays = plainObject(cloud?.days);
  const localDays = plainObject(local?.days);
  const days = { ...cloudDays };
  for (const [date, localDay] of Object.entries(localDays)) days[date] = { ...plainObject(cloudDays[date]), ...plainObject(localDay) };
  const candidates = [cloud?.first_seen, local?.first_seen].filter(Boolean).sort();
  return {
    version: 2,
    first_seen: candidates[0] || "",
    history: mergeHistory(Array.isArray(cloud?.history) ? cloud.history : [], Array.isArray(local?.history) ? local.history : []),
    days,
    habit_coach: mergeHabitCoach(cloud?.habit_coach || {}, local?.habit_coach || {}),
    updated_at: new Date().toISOString(),
  };
}

function hydrateLocal(state, userId) {
  if (!state || typeof state !== "object" || Array.isArray(state)) return;
  if (state.first_seen) storageSet(companionAccountKey(FIRST_SEEN_KEY, userId), state.first_seen);
  if (Array.isArray(state.history)) storageSet(companionAccountKey(HISTORY_KEY, userId), state.history.slice(0, SYNCED_DAYS));
  for (const [date, day] of Object.entries(plainObject(state.days))) {
    if (day && Object.prototype.hasOwnProperty.call(day, "gentle_done")) storageSet(companionAccountKey(`plushlife:gentle-day:${date}`, userId), day.gentle_done || {});
    if (day && Object.prototype.hasOwnProperty.call(day, "wind_down")) storageSet(companionAccountKey(`plushlife:wind-down:${date}`, userId), day.wind_down || {});
    if (day && Object.prototype.hasOwnProperty.call(day, "support_need")) storageSet(companionAccountKey(`plushlife:support-need:${date}`, userId), day.support_need || "");
  }
  if (state.habit_coach && typeof state.habit_coach === "object" && !Array.isArray(state.habit_coach)) {
    storageSet(companionAccountKey(HABIT_STATE_KEY, userId), state.habit_coach);
    try { window.dispatchEvent(new CustomEvent("plushlife:habit-coach-hydrated")); } catch (_error) {}
  }
}

async function request(path, token, options = {}) {
  return fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...options,
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(options.headers || {}) },
  });
}
async function readCloud(token, userId) {
  const response = await request(`app_preferences?select=companion_state&user_id=eq.${encodeURIComponent(userId)}&limit=1`, token);
  if (!response.ok) throw new Error(`read ${response.status}`);
  const rows = await response.json();
  return rows?.[0]?.companion_state || {};
}
async function writeCloud(token, userId, state, keepalive = false) {
  const response = await request("app_preferences?on_conflict=user_id", token, {
    method: "POST", keepalive,
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ user_id: userId, companion_state: state, updated_at: new Date().toISOString() }),
  });
  if (!response.ok) throw new Error(`write ${response.status}`);
}

export function useCompanionCloudSync(active, accountId) {
  const [ready, setReady] = React.useState(false);
  const [status, setStatus] = React.useState("local");
  React.useEffect(() => {
    let cancelled = false;
    let debounceTimer = null;
    let fallbackTimer = null;
    let hydratedState = null;
    let syncing = false;
    let queued = false;

    const sync = async (initial = false, keepalive = false) => {
      if (syncing && !initial) { queued = true; return; }
      const token = currentAccessToken();
      const userId = userIdFromToken(token);
      if (!token || !userId || userId !== accountId || !navigator.onLine) {
        if (!cancelled) { setStatus(token ? "offline" : "local"); if (initial) setReady(true); }
        return;
      }
      syncing = true;
      try {
        if (initial) {
          const cloud = await readCloud(token, userId);
          if (cancelled) return;
          const merged = mergeState(cloud, localCompanionState(userId));
          hydrateLocal(merged, userId);
          hydratedState = merged;
          await writeCloud(token, userId, merged);
          try { window.PlushLifeRuntime?.metric("companion-sync-ready", performance.now()); } catch (_error) {}
        } else {
          const local = localCompanionState(userId);
          const merged = mergeState(hydratedState || {}, local);
          hydratedState = merged;
          await writeCloud(token, userId, merged, keepalive);
        }
        if (!cancelled) setStatus("synced");
      } catch (_error) {
        if (!cancelled) setStatus("local");
      } finally {
        syncing = false;
        if (initial && !cancelled) setReady(true);
        if (queued && !cancelled) {
          queued = false;
          window.setTimeout(() => sync(false), 250);
        }
      }
    };

    const scheduleSync = (delay = 900) => {
      if (cancelled) return;
      if (debounceTimer) window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(() => { debounceTimer = null; sync(false); }, delay);
    };

    if (!active) { setReady(false); return () => {}; }
    sync(true);
    fallbackTimer = window.setInterval(() => sync(false), FALLBACK_SYNC_MS);

    const onOnline = () => sync(false);
    const onPageHide = () => sync(false, true);
    const onVisibility = () => {
      if (document.visibilityState === "hidden") sync(false, true);
      else scheduleSync(250);
    };
    const onHabitChanged = () => scheduleSync(700);
    const onStorage = (event) => {
      const key = String(event?.key || "");
      if (accountId && key?.startsWith(`plushlife:account:${accountId}:`)) scheduleSync(900);
    };

    window.addEventListener("online", onOnline);
    window.addEventListener("pagehide", onPageHide);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("plushlife:habit-coach-updated", onHabitChanged);
    window.addEventListener("storage", onStorage);
    return () => {
      cancelled = true;
      if (debounceTimer) window.clearTimeout(debounceTimer);
      if (fallbackTimer) window.clearInterval(fallbackTimer);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("pagehide", onPageHide);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("plushlife:habit-coach-updated", onHabitChanged);
      window.removeEventListener("storage", onStorage);
    };
  }, [active, accountId]);
  return { ready, status };
}
