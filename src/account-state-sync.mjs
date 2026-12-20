// Keeps everything PlushLife saves on a device backed up to the signed-in
// account (public.account_state) and brings it back on a new phone or browser.
//
// Covered: every per-account key (anything whose storage key contains the
// account id — Stitches and room, outfits, Habit Studio goals/amounts and
// routines, Plus sleep mixes and packs, appearance choice, memories, focus
// resume, etc.) plus a few device-wide personal choices listed in GLOBAL_KEYS.
// Not covered on purpose: sign-in tokens, caches of server data, and queues of
// changes that are already on their way to their own tables.

export const ACCOUNT_STATE_TABLE = "account_state";
export const MAX_VALUE_BYTES = 262144;
const UID = "{uid}";
const ROOM_KEY = `plushlife:account:${UID}:room:v1`;
const DEVICE_KEY = "plushlife:device-id:v1";
const metaKey = userId => `plushlife:account-state-meta:v1:${userId}`;

export const GLOBAL_KEYS = Object.freeze([
  "plushlife:appearance-mode:v1",
  "plushlife:onboarding-arc:v1",
  "plushlife:comeback-reminder:v1",
  "plushlife:growth-loop:v1",
  "plushlist-calendar-view",
]);
const DENY = [
  /-auth-token$/,
  /^plushlife:account-state-meta:/,
  /^plushlife:device-id:/,
  /:warm-start:/,                    // cache of server rows
  /^plushlife:profile:v2:[^:]+:pending$/, // queue already headed to its own table
  /^plushlist-pending-/,             // offline completions queue
  /^plushlife-offline-draft:/,
  /waiting-completions/,
  /^plushlife_runtime_metrics/,
];

const validUser = userId => typeof userId === "string" && /^[0-9a-f-]{32,40}$/i.test(userId);

// Storage key -> account key (account id replaced by {uid}), or null.
export function cloudKeyFor(key, userId) {
  if (typeof key !== "string" || !validUser(userId)) return null;
  if (DENY.some(rule => rule.test(key))) return null;
  if (GLOBAL_KEYS.includes(key)) return `global:${key}`;
  if (!key.includes(userId)) return null;
  const generic = key.split(userId).join(UID);
  return generic.length <= 200 ? generic : null;
}
export function localKeyFor(cloudKey, userId) {
  if (typeof cloudKey !== "string" || !validUser(userId)) return null;
  if (cloudKey.startsWith("backup:")) return null;
  if (cloudKey.startsWith("global:")) {
    const key = cloudKey.slice(7);
    return GLOBAL_KEYS.includes(key) ? key : null;
  }
  if (!cloudKey.includes(UID)) return null;
  const key = cloudKey.split(UID).join(userId);
  return cloudKeyFor(key, userId) === cloudKey ? key : null;
}

const record = value => value && typeof value === "object" && !Array.isArray(value);
const parse = text => { try { return JSON.parse(text); } catch { return undefined; } };
const union = (a, b) => [...new Set([...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])])];

// Rewards never go backwards: daily credits keep the higher value per field,
// owned items and claimed quests are combined, and spent keeps the larger
// total. Everything else (layout, outfit being worn, settings) follows the
// newer copy.
export function mergeRoom(older, newer) {
  const a = parse(older), b = parse(newer);
  if (!record(a) || !record(b) || !record(a.days) || !record(b.days)) return newer;
  const days = { ...a.days };
  for (const [date, day] of Object.entries(b.days)) {
    if (!record(day)) continue;
    const merged = { ...(record(days[date]) ? days[date] : {}) };
    for (const [field, value] of Object.entries(day)) {
      merged[field] = typeof value === "number" && typeof merged[field] === "number" ? Math.max(value, merged[field]) : value ?? merged[field];
    }
    days[date] = merged;
  }
  const spentA = Number.isSafeInteger(a.spent) ? a.spent : 0, spentB = Number.isSafeInteger(b.spent) ? b.spent : 0;
  return JSON.stringify({
    ...a, ...b, days,
    owned: union(a.owned, b.owned),
    claimedQuests: Array.isArray(a.claimedQuests) || Array.isArray(b.claimedQuests) ? union(a.claimedQuests, b.claimedQuests) : undefined,
    spent: Math.max(spentA, spentB),
  });
}

// local: Map(cloudKey -> {value: string|null, at: ms (0 = age unknown)})
// cloud: [{key, value, updated_at}]
// Returns what to write locally and what to upload. Nothing is ever dropped:
// when a device has data of unknown age that disagrees with the account, the
// account copy wins and the device copy is uploaded as a "backup:" row.
export function planSync(local, cloud, deviceId = "device") {
  const toLocal = [], toCloud = [];
  const remote = new Map();
  for (const row of Array.isArray(cloud) ? cloud : []) {
    if (row && typeof row.key === "string") remote.set(row.key, { value: row.value ?? null, at: Date.parse(row.updated_at) || 0 });
  }
  const keys = new Set([...local.keys(), ...remote.keys()]);
  for (const key of keys) {
    if (key.startsWith("backup:")) continue;
    const mine = local.get(key), theirs = remote.get(key);
    if (!theirs) { if (mine && mine.value != null) toCloud.push({ key, value: mine.value, at: mine.at || Date.now() }); continue; }
    if (!mine) { if (theirs.value != null) toLocal.push({ key, value: theirs.value, at: theirs.at }); continue; }
    if (mine.value === theirs.value) continue;
    if (key === ROOM_KEY && mine.value != null && theirs.value != null) {
      const [older, newer] = mine.at > theirs.at ? [theirs.value, mine.value] : [mine.value, theirs.value];
      const merged = mergeRoom(older, newer);
      const at = Math.max(mine.at, theirs.at, Date.now());
      if (merged !== mine.value) toLocal.push({ key, value: merged, at });
      if (merged !== theirs.value) toCloud.push({ key, value: merged, at });
      continue;
    }
    if (!mine.at) {
      // Age unknown (saved before syncing existed): keep the account copy, back up this one.
      if (mine.value != null) toCloud.push({ key: `backup:${deviceId}:${key}`.slice(0, 200), value: mine.value, at: Date.now() });
      toLocal.push({ key, value: theirs.value, at: theirs.at });
    } else if (mine.at > theirs.at) {
      toCloud.push({ key, value: mine.value, at: mine.at });
    } else {
      toLocal.push({ key, value: theirs.value, at: theirs.at });
    }
  }
  return { toLocal, toCloud };
}

// ---------------------------------------------------------------------------
// Browser runtime

const SUPABASE_URL = "https://pvitdhixycegmcovapyh.supabase.co";
const SUPABASE_KEY = "sb_publishable_SScDCEHovc68ITiEUu6lCg_mHPe2oaI";
const AUTH_KEY = "sb-pvitdhixycegmcovapyh-auth-token";

function session(storage) {
  try {
    const saved = JSON.parse(storage.getItem(AUTH_KEY) || "null");
    const current = saved?.currentSession || saved;
    const token = current?.access_token, userId = current?.user?.id;
    return typeof token === "string" && validUser(userId) ? { token, userId } : null;
  } catch { return null; }
}

export function startAccountStateSync({ win = globalThis.window, fetchImpl = globalThis.fetch, now = () => Date.now() } = {}) {
  if (!win || typeof fetchImpl !== "function" || win.__plushAccountStateSync) return win?.__plushAccountStateSync || null;
  let storage;
  try { storage = win.localStorage; storage.getItem("x"); } catch { return null; }
  const proto = Object.getPrototypeOf(storage);
  const rawSet = proto.setItem, rawRemove = proto.removeItem;
  const write = (key, value) => value == null ? rawRemove.call(storage, key) : rawSet.call(storage, key, value);
  let deviceId = storage.getItem(DEVICE_KEY);
  if (!deviceId) { deviceId = Math.random().toString(36).slice(2, 10); rawSet.call(storage, DEVICE_KEY, deviceId); }

  const dirty = new Set();
  let timer = null, pulling = null, account = null;
  const readMeta = userId => { try { return JSON.parse(storage.getItem(metaKey(userId)) || "{}") || {}; } catch { return {}; } };
  const saveMeta = (userId, meta) => { try { rawSet.call(storage, metaKey(userId), JSON.stringify(meta)); } catch {} };

  const api = (token, path, options = {}) => fetchImpl(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...options,
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(options.headers || {}) },
  });
  const upload = async (auth, rows, keepalive = false) => {
    const body = rows.filter(row => row.value == null || new Blob([row.value]).size <= MAX_VALUE_BYTES)
      .map(row => ({ user_id: auth.userId, key: row.key, value: row.value, updated_at: new Date(row.at).toISOString() }));
    if (!body.length) return true;
    const response = await api(auth.token, `${ACCOUNT_STATE_TABLE}?on_conflict=user_id,key`, {
      method: "POST", keepalive, headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(body),
    });
    return response.ok;
  };

  const localSnapshot = (userId, meta) => {
    const map = new Map();
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i), cloudKey = cloudKeyFor(key, userId);
      if (cloudKey) map.set(cloudKey, { value: storage.getItem(key), at: meta[cloudKey] || 0 });
    }
    return map;
  };

  async function pull({ allowReload = false } = {}) {
    const auth = session(storage);
    if (!auth) return { applied: 0 };
    if (pulling) return pulling;
    pulling = (async () => {
      account = auth.userId;
      const response = await api(auth.token, `${ACCOUNT_STATE_TABLE}?select=key,value,updated_at&user_id=eq.${encodeURIComponent(auth.userId)}`);
      if (!response.ok) return { applied: 0 };
      const meta = readMeta(auth.userId);
      const plan = planSync(localSnapshot(auth.userId, meta), await response.json(), deviceId);
      for (const item of plan.toLocal) {
        const key = localKeyFor(item.key, auth.userId);
        if (!key) continue;
        write(key, item.value);
        meta[item.key] = item.at;
      }
      for (const item of plan.toCloud) if (!item.key.startsWith("backup:")) meta[item.key] = item.at;
      saveMeta(auth.userId, meta);
      if (plan.toCloud.length) await upload(auth, plan.toCloud);
      const applied = plan.toLocal.length;
      // Screens read their saved data when they open; restart once so they see what just arrived.
      const flag = `plushlife:account-state-reloaded:${auth.userId}`;
      if (applied && allowReload && !win.sessionStorage?.getItem(flag)) {
        try { win.sessionStorage.setItem(flag, "1"); } catch {}
        win.location?.reload();
      }
      return { applied, uploaded: plan.toCloud.length };
    })().catch(() => ({ applied: 0 })).finally(() => { pulling = null; });
    return pulling;
  }

  async function flush(keepalive = false) {
    clearTimeout(timer); timer = null;
    const auth = session(storage);
    if (!auth || !dirty.size) return;
    if (account && account !== auth.userId) { dirty.clear(); account = auth.userId; return; }
    const meta = readMeta(auth.userId);
    const rows = [...dirty].map(cloudKey => {
      const key = localKeyFor(cloudKey, auth.userId);
      return { key: cloudKey, value: key ? storage.getItem(key) : null, at: meta[cloudKey] || now() };
    });
    dirty.clear();
    try { if (!(await upload(auth, rows, keepalive))) rows.forEach(row => dirty.add(row.key)); }
    catch { rows.forEach(row => dirty.add(row.key)); }
  }

  function changed(key) {
    const auth = session(storage);
    const cloudKey = auth && cloudKeyFor(key, auth.userId);
    if (!cloudKey) return;
    const meta = readMeta(auth.userId);
    meta[cloudKey] = now();
    saveMeta(auth.userId, meta);
    dirty.add(cloudKey);
    clearTimeout(timer);
    timer = setTimeout(() => flush(), 1500);
  }

  proto.setItem = function (key, value) { rawSet.call(this, key, value); if (this === storage) changed(String(key)); };
  // Removals are not sent: signing out clears an account's copies from the
  // device on purpose, and that must never erase the account's backup.

  win.addEventListener?.("online", () => { flush(); pull(); });
  win.addEventListener?.("pagehide", () => flush(true));
  win.document?.addEventListener?.("visibilitychange", () => { if (win.document.visibilityState === "hidden") flush(true); else pull(); });
  const poll = setInterval(() => pull(), 5 * 60 * 1000);
  // Sign-in finishes after the app loads on a new device; check until an account appears.
  let waited = 0;
  const waitForAccount = setInterval(() => { waited++; if (session(storage) || waited > 120) { clearInterval(waitForAccount); pull({ allowReload: true }); } }, 1000);

  const controller = { pull, flush, stop() { clearInterval(poll); clearInterval(waitForAccount); proto.setItem = rawSet; delete win.__plushAccountStateSync; } };
  win.__plushAccountStateSync = controller;
  if (session(storage)) { clearInterval(waitForAccount); pull({ allowReload: true }); }
  return controller;
}
