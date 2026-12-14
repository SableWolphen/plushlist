(function () {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (window.__plushlifeWeeklyReflectionWindowInstalled) return;
  window.__plushlifeWeeklyReflectionWindowInstalled = true;

  const STORAGE_PREFIX = "plushlife:weekly-reflection-ready:v1";
  const LOOP_KEY = "plushlife:local-product-loop:v1";
  const GROWTH_KEY = "plushlife:growth-loop:v1";
  const HABIT_STATE_KEY = "plushlife:habit-coach:v1";
  let checkTimer = null;
  let shownThisSession = false;

  function localDateKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function mondayOfWeek(date) {
    const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12, 0, 0, 0);
    const day = copy.getDay();
    const delta = day === 0 ? -6 : 1 - day;
    copy.setDate(copy.getDate() + delta);
    return copy;
  }

  function reflectionWeekKey(now) {
    const currentMonday = mondayOfWeek(now);
    if (now.getDay() === 0) return localDateKey(currentMonday);
    const previousMonday = new Date(currentMonday);
    previousMonday.setDate(previousMonday.getDate() - 7);
    return localDateKey(previousMonday);
  }

  function inReflectionWindow(now) {
    const day = now.getDay();
    if (day === 0) return now.getHours() >= 18;
    return day === 1 || day === 2;
  }

  function safeJson(key, fallback) {
    if (!key) return fallback;
    try { return JSON.parse(window.localStorage.getItem(key) || "null") || fallback; }
    catch (_error) { return fallback; }
  }

  // Match the account device keys used by the habit coach and Monday dialog.
  function accountKey(base) {
    try {
      const saved = JSON.parse(window.localStorage.getItem("sb-pvitdhixycegmcovapyh-auth-token") || "null");
      const session = saved && (saved.currentSession || saved);
      const userId = session && session.access_token && session.user && session.user.id;
      return typeof userId === "string" && /^[0-9a-z-]{12,}$/i.test(userId) ? base + ":" + userId : null;
    } catch (_error) {
      return null;
    }
  }

  function habitStateKey() { return accountKey(HABIT_STATE_KEY); }

  function nurseryModeVisible() {
    return Boolean(document.querySelector('.baby-arrival-ritual,.mamas-corner,[aria-label="Little space arrival"]'));
  }

  function hasEnoughHistory() {
    const loop = safeJson(LOOP_KEY, {});
    const growth = safeJson(GROWTH_KEY, {});
    const state = safeJson(habitStateKey(), {});
    const profiles = Object.values(state.meta?.__background_engine?.habitProfiles || {});
    return Number(loop.visits || 0) >= 3 || Number(loop.completions || 0) >= 3 || Object.keys(growth.choicesByDate || {}).length >= 3 || profiles.some((profile) => Number(profile?.observedDays || 0) >= 3);
  }

  function adaptationLine() {
    const growth = safeJson(GROWTH_KEY, {});
    const choices = growth.choicesByDate || {};
    const weekStart = mondayOfWeek(new Date());
    weekStart.setDate(weekStart.getDate() - 7);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 6);
    const counts = { full: 0, soft: 0, tiny: 0 };
    Object.entries(choices).forEach(([key, mode]) => {
      const date = new Date(`${key}T12:00:00`);
      if (date < weekStart || date > weekEnd || counts[mode] == null) return;
      counts[mode] += 1;
    });
    const adapted = counts.soft + counts.tiny;
    const total = counts.full + adapted;
    if (!total) return "";
    if (adapted > 0) return `💜 You adapted ${adapted} day${adapted === 1 ? "" : "s"} instead of forcing the same plan every day.`;
    return `☀️ You chose Full on ${counts.full} day${counts.full === 1 ? "" : "s"} and kept working one step at a time.`;
  }

  function reflectionLines() {
    const state = safeJson(habitStateKey(), {});
    const loop = safeJson(LOOP_KEY, {});
    const engine = state.meta?.__background_engine || {};
    const profiles = Object.values(engine.habitProfiles || {}).filter(Boolean);
    const cross = engine.crossPatterns || {};
    const recovery = engine.recovery || {};
    const lines = [];

    const adapted = adaptationLine();
    if (adapted) lines.push(adapted);

    const timed = profiles.filter((profile) => profile.preferredPeriod && profile.confidence !== "learning").sort((a, b) => (b.evidence || 0) - (a.evidence || 0))[0];
    if (timed) lines.push(`🕒 “${timed.label}” has been landing best around ${timed.preferredPeriod}.`);

    const steady = profiles.filter((profile) => profile.confidence === "strong" && profile.stability === "Steady").sort((a, b) => (b.evidence || 0) - (a.evidence || 0))[0];
    if (steady) lines.push(`🌿 “${steady.label}” is looking steadier than it used to.`);

    const fragile = profiles.filter((profile) => profile.confidence !== "learning" && ["Fragile", "Recovering"].includes(profile.stability)).sort((a, b) => (b.evidence || 0) - (a.evidence || 0))[0];
    if (fragile) lines.push(`🌱 “${fragile.label}” may work better with a gentler version or easier timing.`);

    if (cross.confidence !== "learning" && Number.isFinite(cross.lowEnergyCompletion) && Number.isFinite(cross.usualEnergyCompletion) && Math.abs(cross.usualEnergyCompletion - cross.lowEnergyCompletion) >= 10) {
      lines.push(`🌙 Low-energy days landed at ${cross.lowEnergyCompletion}% versus ${cross.usualEnergyCompletion}% on your usual-energy days.`);
    }

    if (recovery.usualReturnDays) lines.push(`↺ After a break, you usually find your rhythm again in about ${recovery.usualReturnDays} day${recovery.usualReturnDays === 1 ? "" : "s"}.`);

    if (!lines.length && Number(loop.completions || 0) > 0) lines.push(`💜 You have ${Number(loop.completions || 0)} caring completion${Number(loop.completions || 0) === 1 ? "" : "s"} in the local pattern history so far.`);
    if (!lines.length) lines.push("✨ PlushLife is still gathering enough repeated days to tell a real pattern from a one-off week.");
    return lines.slice(0, 3);
  }

  function nurseryLines(lines) {
    return lines.map((line) => line
      .replace("You adapted", "You made")
      .replace("instead of forcing the same plan every day", "so the plan could stay soft enough for you")
      .replace("has been landing best around", "seems happiest around")
      .replace("is looking steadier than it used to", "is getting easier to tuck in")
      .replace("may work better with a gentler version or easier timing", "might like a tinier, softer version")
      .replace("Low-energy days landed at", "Sleepy-energy days landed at")
      .replace("on your usual-energy days", "on your more-awake days")
      .replace("After a break, you usually find your rhythm again in about", "After time away, you usually settle back in within about")
      .replace("caring completion", "cozy win"));
  }

  function storageKey(now) { return `${STORAGE_PREFIX}:${reflectionWeekKey(now)}`; }
  function alreadySurfaced(now) {
    try { return window.localStorage.getItem(storageKey(now)) === "shown"; }
    catch (_error) { return shownThisSession; }
  }
  function markSurfaced(now) {
    shownThisSession = true;
    try { window.localStorage.setItem(storageKey(now), "shown"); } catch (_error) {}
  }

  function findGrowthControl() {
    const candidates = Array.from(document.querySelectorAll("button,[role='tab'],a"));
    return candidates.find((node) => /plushgrowth/i.test(String(node.textContent || ""))) || candidates.find((node) => /growth/i.test(String(node.textContent || "")));
  }

  function closeModal(modal) { if (modal?.isConnected) modal.remove(); }
  function openGrowth(modal) {
    const growth = findGrowthControl();
    closeModal(modal);
    if (growth) return growth.click();
    window.location.hash = "growth";
  }

  function shareWeek(modal) {
    closeModal(modal);
    if (window.PlushLifeGrowthLoop?.showShareCard) return window.PlushLifeGrowthLoop.showShareCard();
    const text = "I adapted my week with PlushLife instead of forcing every day to look the same. 💜";
    if (navigator.share) navigator.share({ title: "My PlushLife week", text }).catch(() => {});
    else navigator.clipboard?.writeText?.(text).catch(() => {});
  }

  function showWeeklyReflection(now) {
    if (document.getElementById("plushlife-weekly-reflection-ready")) return;
    const nursery = nurseryModeVisible();
    const lines = nursery ? nurseryLines(reflectionLines()) : reflectionLines();
    const modal = document.createElement("div");
    modal.id = "plushlife-weekly-reflection-ready";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-labelledby", "plushlife-weekly-reflection-title");
    modal.innerHTML = `
      <div class="plushlife-weekly-reflection-card${nursery ? " is-nursery" : ""}">
        <button type="button" class="plushlife-weekly-reflection-close" aria-label="Close weekly reflection">×</button>
        <div class="plushlife-weekly-reflection-icon" aria-hidden="true">${nursery ? "🧸" : "💜"}</div>
        <div class="plushlife-weekly-reflection-kicker">${nursery ? "YOUR COZY WEEK" : "YOUR WEEK IS READY"}</div>
        <h2 id="plushlife-weekly-reflection-title">${nursery ? "Look what your little week taught us" : "You adapted instead of giving up"}</h2>
        <div class="plushlife-weekly-reflection-lines">${lines.map((line) => `<div>${line}</div>`).join("")}</div>
        <p>${nursery ? "No catching up, baby. These are just little clues about what felt easiest and coziest." : "No score. No catching up. The useful part is noticing what made your week more doable."}</p>
        <button type="button" class="plushlife-weekly-reflection-open">${nursery ? "See my cozy week" : "See the full week"}</button>
        <button type="button" class="plushlife-weekly-reflection-share">Share a private-safe win</button>
        <button type="button" class="plushlife-weekly-reflection-later">Not now</button>
      </div>`;
    document.body.appendChild(modal);
    markSurfaced(now);

    const close = () => closeModal(modal);
    modal.querySelector(".plushlife-weekly-reflection-close")?.addEventListener("click", close);
    modal.querySelector(".plushlife-weekly-reflection-later")?.addEventListener("click", close);
    modal.querySelector(".plushlife-weekly-reflection-open")?.addEventListener("click", () => openGrowth(modal));
    modal.querySelector(".plushlife-weekly-reflection-share")?.addEventListener("click", () => shareWeek(modal));
    modal.addEventListener("click", (event) => { if (event.target === modal) close(); });
    modal.addEventListener("keydown", (event) => { if (event.key === "Escape") close(); });
    window.requestAnimationFrame(() => modal.querySelector(".plushlife-weekly-reflection-open")?.focus());
  }

  function maybeShow() {
    if (shownThisSession) return;
    const now = new Date();
    if (!inReflectionWindow(now) || alreadySurfaced(now) || !hasEnoughHistory()) return;
    // On Mondays "A new week begins" goes first. Until it has been handled,
    // the look-back waits for a later visit (it stays available through Tuesday).
    if (now.getDay() === 1) {
      let kickoffDone = false;
      const key = accountKey(`plushlife:weekly-kickoff-done:${localDateKey(mondayOfWeek(now))}`);
      try { kickoffDone = key && window.localStorage.getItem(key) === "1"; } catch (_error) {}
      if (!kickoffDone) return;
    }
    if (!findGrowthControl()) return;
    showWeeklyReflection(now);
  }

  const style = document.createElement("style");
  style.id = "plushlife-weekly-reflection-style";
  style.textContent = `
    #plushlife-weekly-reflection-ready {position:fixed;inset:0;z-index:2147482500;display:grid;place-items:center;padding:max(18px,var(--pl-safe-top,0px)) max(14px,var(--pl-safe-right,0px)) max(18px,var(--pl-safe-bottom,0px)) max(14px,var(--pl-safe-left,0px));background:rgba(45,31,55,.42);backdrop-filter:blur(5px);-webkit-backdrop-filter:blur(5px);box-sizing:border-box;}
    .plushlife-weekly-reflection-card {position:relative;box-sizing:border-box;width:min(92vw,430px);max-height:min(80dvh,620px);overflow:auto;padding:24px 20px 18px;border:1px solid #e3caed;border-radius:22px;background:linear-gradient(150deg,#fffafd,#f8f2ff 72%,#f3fbf8);color:#594766;box-shadow:0 24px 70px rgba(35,20,45,.30);font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;text-align:center;}
    .plushlife-weekly-reflection-card.is-nursery{background:linear-gradient(150deg,#fff9fc,#fff4f8 58%,#f4fbf8);border-color:#efd5e3;}
    .plushlife-weekly-reflection-close {position:absolute;right:10px;top:10px;width:44px;height:44px;border:1px solid #dfcbe8;border-radius:13px;background:#fff;color:#805296;font-size:27px;line-height:1;cursor:pointer;}
    .plushlife-weekly-reflection-icon {font-size:30px;line-height:1;margin-bottom:8px;}
    .plushlife-weekly-reflection-kicker {font-size:10px;letter-spacing:.14em;font-weight:900;color:#9b55b7;}
    .plushlife-weekly-reflection-card h2 {margin:7px auto 0;max-width:330px;font-size:22px;line-height:1.18;color:#594266;}
    .plushlife-weekly-reflection-lines {display:grid;gap:7px;margin:13px 0 0;text-align:left;}
    .plushlife-weekly-reflection-lines > div {padding:9px 10px;border:1px solid #eadff0;border-radius:11px;background:rgba(255,255,255,.74);font-size:11.5px;line-height:1.42;color:#695875;}
    .plushlife-weekly-reflection-card p {margin:11px auto 0;max-width:350px;font-size:11.5px;line-height:1.48;color:#88778f;}
    .plushlife-weekly-reflection-open,.plushlife-weekly-reflection-share,.plushlife-weekly-reflection-later {width:100%;min-height:46px;border-radius:12px;font-weight:900;cursor:pointer;}
    .plushlife-weekly-reflection-open {margin-top:16px;border:0;background:#a65dc1;color:white;}.plushlife-weekly-reflection-share {margin-top:7px;border:1px solid #d8c1e2;background:#fff;color:#805f90}.plushlife-weekly-reflection-later {margin-top:7px;border:1px solid #dfcbe8;background:transparent;color:#805f90;}
    html[data-plushlife-color-mode="dark"] .plushlife-weekly-reflection-card {background:linear-gradient(150deg,#352747,#281e39 72%,#24343a);border-color:#715584;color:#f5edf8;}html[data-plushlife-color-mode="dark"] .plushlife-weekly-reflection-card h2 {color:#fff7ff;}html[data-plushlife-color-mode="dark"] .plushlife-weekly-reflection-card p {color:#d8cadf;}html[data-plushlife-color-mode="dark"] .plushlife-weekly-reflection-lines > div {background:#30243e;border-color:#604b70;color:#e3d7e8;}html[data-plushlife-color-mode="dark"] .plushlife-weekly-reflection-close {background:#413052;border-color:#715584;color:#f2c7ff;}html[data-plushlife-color-mode="dark"] .plushlife-weekly-reflection-share,html[data-plushlife-color-mode="dark"] .plushlife-weekly-reflection-later {background:#30243e;border-color:#715584;color:#e7d6ed;}
    @media (max-width:420px) {.plushlife-weekly-reflection-card {width:calc(100vw - 28px);padding:22px 16px 16px;border-radius:20px;}.plushlife-weekly-reflection-card h2 {font-size:20px;}}
    @media (max-height:520px) and (orientation:landscape){.plushlife-weekly-reflection-card{max-height:calc(100dvh - 24px);padding-top:18px}.plushlife-weekly-reflection-icon{display:none}}
    @media (prefers-reduced-motion:reduce) {#plushlife-weekly-reflection-ready * {scroll-behavior:auto!important;transition:none!important;}}
  `;
  document.head.appendChild(style);

  // Surface the weekly journal automatically in its reflection window, but
  // never stack it on top of another PlushLife dialog. Retry quietly until
  // the current popup is gone.
  function scheduleMaybeShow(delay = 1400) {
    if (checkTimer) window.clearTimeout(checkTimer);
    checkTimer = window.setTimeout(() => {
      checkTimer = null;
      if (document.querySelector('[role="dialog"][aria-modal="true"]') || document.documentElement.dataset.plushlifePopup) {
        scheduleMaybeShow(1800);
        return;
      }
      // If the app already showed one of its own pop-ups this visit (for
      // example "A new week begins"), save the week for the next visit
      // instead of showing a second card straight after it.
      if (window.__plushlifeAutoPopupShownThisVisit) return;
      maybeShow();
    }, delay);
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => scheduleMaybeShow(), { once: true });
  } else {
    scheduleMaybeShow();
  }
  window.addEventListener("plushlife:weekly-reflection-request", () => showWeeklyReflection(new Date()));
  window.addEventListener("plushlife:weekly-reflection-recheck", () => scheduleMaybeShow(250));
  window.PlushLifeWeeklyReflection = { open: () => showWeeklyReflection(new Date()), inWindow: inReflectionWindow, weekKey: reflectionWeekKey, lines: reflectionLines, maybeShow: scheduleMaybeShow };
})();
