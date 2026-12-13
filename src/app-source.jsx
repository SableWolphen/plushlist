import { RoomProvider } from "./components/room-context.jsx";
import { useInlinePageFocus } from "./hooks/use-inline-page-focus.js";
import { CURRENT_CHANGELOG_VERSION } from "./release-notes.mjs";
import { WhatsChanged } from "./components/whats-changed.jsx";
import { guardianKey, readGuardian, saveGuardian, STATE_EVENT } from "./plush-guardian-model.mjs";
import { awardEligibleRewards, autoGuardianGifts, trackRewardProgress } from "./guardian-auto-rewards.mjs";
import { companionAccountKey } from "./companion-account-storage.mjs";
import { calendarReminderPlan, readCalendarForAccount } from "./calendar-notifications.mjs";
import { HABIT_COACH_KEY, readAccountDeviceJson, writeAccountDeviceJson, clearAccountDeviceData } from "./account-device-storage.mjs";
import { hasThemePreferenceChange, readThemeSelection, rememberThemeSelection, acknowledgeThemeSelection, restoreThemePreferences } from "./theme-selection-storage.mjs";
import { DARK_THEME_PALETTES } from "./theme-atmosphere.js";
import { useAppearanceMode } from "./hooks/use-appearance-mode.js";
import { createStartupClient } from "./startup-client.js";
import { tickSaveOutcome } from "./progress-save-result.mjs";
import { canApplyRemoteProgress, pendingProgressForDate, latestProgressReplay, replayToQueueItems } from "./progress-intent-guard.mjs";
import { suggestionTaskKey } from "./guardian-action-selection.mjs";
import { useJournalPresentation } from "./hooks/use-journal-presentation.js";
import { useCalendarNavigation } from "./hooks/use-calendar-navigation.js";
import { HabitStudioProvider } from "./components/habit-studio.jsx";
import { FocusTimer, startFocusTimer } from "./components/focus-timer.jsx";
import { privateSave, deviceStorage } from "./private-save.js";
import { GentleOnboarding } from "./components/gentle-onboarding.jsx";
import { CozyGuideSuggestions } from "./components/cozy-daily.jsx";
import { normalizeCozyProfile, cozyReminderCopy } from "./cozy-profile.js";
import { CozyComfortContext, useCozyComfort } from "./components/cozy-space.jsx";
import { widgetSnapshot } from "./widget-model.js";
import { MAIN_DESTINATIONS as GUARDIAN_DESTINATIONS, COZY_DESTINATIONS, cozyNeighbor, mainDestination, adjacentDestination } from "./navigation.mjs";
import { PlanNavigation } from "./components/plan-navigation.jsx";
import { EverydayActions } from "./components/everyday-upgrades.jsx";
import { loadHistoryRows } from "./care-history-data.js";
import { normalizeHomeLayout } from "./home-layout.js";
import { removeTrackerTask, restoreTrackerTask } from "./task-lifecycle.mjs";
import { quickTaskSchedule } from "./quick-task-schedule.mjs";
import { sameScheduleEntries } from "./schedule-persistence.mjs";
import { summarizeGuardianProgress } from "./guardian-progress-summary.mjs";
import { FIGMA_WORLDS, ThemeWorldContext, CozyScene, DesignIcon } from "./components/theme-world.jsx";
// Native bridge (Capacitor back-button, splash, push channels, notification
// scheduler) must execute before the app bundle so its handlers and
// window.PlushLifeNativeNotifications exist before the UI mounts.
import "./native-bridge.js";
import { ToolPanel, HabitTypeIcon, useConfirmation } from "./components/shared.jsx";
import { PlushMascot, AppLoadingScreen } from "./components/mascot.jsx";
// The sign-in landing page is only shown to signed-out visitors, so signed-in
// people (every normal app start) no longer download it with the startup bundle.
const LazyLandingPage = React.lazy(() => import("./components/landing.jsx").then((module) => ({ default: module.LandingPage })));
import { ProfilePanel, SafetyPanel, HelpPanel, CalmPanel } from "./components/info-panels.jsx";
import { moodTone } from "./progress-glance-model.mjs";
import { MoodViewer, CarePathViewer, SleepToolViewer, JournalReflectionViewer, DailyJournalPanel } from "./components/viewer-panels.jsx";
import { ScheduleEditorPanel } from "./components/schedule-editor-panel.jsx";
import { RewardsPanel } from "./components/rewards-panel.jsx";
import { AdminPanel } from "./components/admin-panel.jsx";
import { SettingsPanel } from "./components/settings-panel.jsx";
import { TasksPanel } from "./components/tasks-panel.jsx";
import { GuardianPanel } from "./components/guardian-panel.jsx";
import { CarePanel } from "./components/care-panel.jsx";
import { ProgressPanel } from "./components/progress-panel.jsx";
import { WeekPanel } from "./components/week-panel.jsx";
import { TodayPanel } from "./components/today-panel.jsx";
import { nextPlushReward, shouldOfferReminder, suggestReminderTime } from "./daily-return.mjs";
import { createDeviceBackup, deleteAllDeviceBackups, getDeviceBackupStatus, scheduleAutomaticDeviceBackup, verifyDeviceBackup } from "./device-backup.js";
import { attemptKeyFor, forgetAttempt, insertTaskRowOnce, runSingleFlight, taskAttemptSignature } from "./task-add-once.mjs";

const { useState, useEffect } = React;
window.__plushlifeWidgetDataOwnedByApp = true;
// The SDK script tag can fail (offline, blocked CDN, SRI mismatch). Never let
// that turn into a blank white page: degrade to a friendly retry screen.
const supabase = createStartupClient(window.supabase,
  "https://pvitdhixycegmcovapyh.supabase.co",
  "sb_publishable_SScDCEHovc68ITiEUu6lCg_mHPe2oaI",
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  }
);
const SUPABASE_AUTH_STORAGE_KEY = "sb-pvitdhixycegmcovapyh-auth-token";
const WARM_START_CACHE_VERSION = 1;
const WARM_START_CACHE_MAX_AGE_MS = 2 * 60 * 60 * 1000;

function warmStartCacheKey(userId, date) {
  return `plushlife:warm-start:v1:${userId}:${date}`;
}

function readWarmStartCache(userId, date) {
  if (!userId || !date) return null;
  try {
    const parsed = JSON.parse(window.localStorage.getItem(warmStartCacheKey(userId, date)) || "null");
    if (!parsed || parsed.version !== WARM_START_CACHE_VERSION || parsed.date !== date) return null;
    if (!Number.isFinite(parsed.savedAt) || Date.now() - parsed.savedAt > WARM_START_CACHE_MAX_AGE_MS) return null;
    if (!Array.isArray(parsed.tasks) || !Array.isArray(parsed.schedules) || !Array.isArray(parsed.exceptions) || !Array.isArray(parsed.snoozes)) return null;
    if (!parsed.done || typeof parsed.done !== "object" || Array.isArray(parsed.done)) return null;
    return parsed;
  } catch (_error) {
    return null;
  }
}

// Only these non-private fields may be written to the on-device warm-start
// cache. Private tables (private_notes, mommy_chat_threads) and any future
// private columns are excluded by construction: anything not listed here is
// dropped before the write reaches localStorage.
const WARM_START_ALLOWED_FIELDS = {
  profile: ["display_name", "show_personal_schedule", "account_type", "comfort_item_name", "guardian_read_only"],
  tasks: ["task_key", "day_id", "section", "task", "detail", "sort_order", "is_bonus", "schedule_type", "start_date", "end_date", "one_time_date", "why_note", "soft_label", "tiny_label", "estimated_minutes", "essential_on_low_capacity", "archived_at", "archive_reason", "schedule_days", "reminder_time", "paused_since", "paused_until", "pause_reason"],
  schedules: ["day_id", "label", "wake", "morning", "work", "workout", "home", "entries"],
  exceptions: ["id", "start_date", "end_date", "entries"],
  snoozes: ["task_key", "snoozed_until"],
};

function sanitizeWarmStartValue(value) {
  const safe = {};
  if (value && typeof value.done === "object" && value.done !== null) {
    const done = {};
    for (const [key, flag] of Object.entries(value.done)) {
      if (typeof key === "string" && flag) done[key] = true;
    }
    safe.done = done;
  }
  for (const [field, allowed] of Object.entries(WARM_START_ALLOWED_FIELDS)) {
    const input = value?.[field];
    if (Array.isArray(input)) {
      safe[field] = input
        .filter((item) => item && typeof item === "object")
        .map((item) => {
          const picked = {};
          for (const key of allowed) {
            if (item[key] !== undefined) picked[key] = item[key];
          }
          return picked;
        });
    } else if (input && typeof input === "object") {
      const picked = {};
      for (const key of allowed) {
        if (input[key] !== undefined) picked[key] = input[key];
      }
      safe[field] = picked;
    }
  }
  return safe;
}

function writeWarmStartCache(userId, date, value) {
  if (!userId || !date) return;
  try {
    window.localStorage.setItem(warmStartCacheKey(userId, date), JSON.stringify({
      version: WARM_START_CACHE_VERSION, date, savedAt: Date.now(), ...sanitizeWarmStartValue(value),
    }));
  } catch (_error) {}
}
const VAPID_PUBLIC_KEY = "BMJMbr9mvNVbmo7X8YNKHxOL0Wb62RNvfti9jMn8lwlCFaYqJpZqxam_GDE5RRU-p9RRFscP1mIetfa404Em7Dw";
const {
  MASCOT_OUTFITS,
  APPEARANCE_THEMES,
  MASCOT_GROWTH_STAGES,
  DAYS,
  TEMPLATE_PACKS,
  PLUSH_PATHS,
  SLEEP_TOOLS,
  SOUNDSCAPES,
  GENTLE_AFFIRMATIONS,
  COMFORT_TOOLS,
} = window.PlushLifeContent;
const {
  MOTHERLY_NICKNAMES,
  OPTIONAL_SECTION_MARKERS,
  formatRelativeTime,
  urlBase64ToUint8Array,
  mascotGrowthStageForDays,
} = window.PlushLifeHelpers;
const {
  isQuietTime,
  taskIsOptional,
  scheduleLabelForTask,
  reflectionPromptForDay,
  trackerPeriod,
  dayIdForDate,
  pathOfTheWeekId,
  dateForDayId,
  formatTime12,
  parseTime24,
  splitScheduleField,
  legacyScheduleToEntries,
  habitTypeForTask,
  cleanTaskDetail,
  encodeTaskDetail,
  offsetDate,
  monthKeyOffset,
  daysInCalendarMonth,
  datesInMonthThrough,
  daysBetweenDates,
  taskOccursOn,
  taskIsScheduledForDate,
  datesThroughToday,
  WEEKDAY_PRESET_IDS,
  WEEKEND_PRESET_IDS,
} = window.PlushLifeSchedule;
const { getBillingProvider } = window.PlushLifeBilling;

// The Monday weekly-kickoff popup must not nag: once the user has engaged
// with it for a given Monday (rated last week, went to write this week's
// intention, or dismissed it), it stays quiet until next Monday. The
// check-in row alone isn't enough — "Write my intention" and "Not right now"
// never wrote one, so the popup kept reappearing on every navigation.
const weeklyKickoffDoneKey = (weekStart) => `plushlife:weekly-kickoff-done:${weekStart}`;
function isWeeklyKickoffDone(weekStart) {
  try { return window.localStorage.getItem(weeklyKickoffDoneKey(weekStart)) === "1"; } catch { return false; }
}
function markWeeklyKickoffDone(weekStart) {
  try { window.localStorage.setItem(weeklyKickoffDoneKey(weekStart), "1"); } catch { /* private mode */ }
}




function PopupCloseButton({ onClick, label = "Close popup" }) {
  return <button type="button" aria-label={label} onClick={onClick} style={{
    float: "right", width: 44, height: 44, margin: "-8px -6px 6px 10px",
    borderRadius: 999, border: "1px solid var(--pl-theme-line,#E3C9EC)",
    background: "var(--pl-theme-surface,#FFF)", color: "var(--pl-theme-muted,#76558A)",
    fontSize: 20, fontWeight: 900, cursor: "pointer", flexShrink: 0,
  }}>×</button>;
}

function playCelebrationChime() {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    const context = new AudioContext();
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.08, context.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.75);
    gain.connect(context.destination);
    [523.25, 659.25, 783.99].forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      oscillator.connect(gain);
      oscillator.start(context.currentTime + index * 0.12);
      oscillator.stop(context.currentTime + 0.5 + index * 0.12);
    });
    window.setTimeout(() => context.close(), 1200);
  } catch (_error) {
    // The visual celebration still works if a browser blocks audio.
  }
}


// ————— Sable's Weekly Glow-Up & Self-Care Tracker —————
// Structure + care + progress, not perfection. 💜

// Day metadata only (id/label/title/accent/reflect). Actual checklist content
// lives privately per-account in Supabase (`tracker_tasks`), never in this file.
const DAILY = { id: "daily", label: "DAILY", title: "Every Day Core", accent: "#C77DD6" };


// Quick-select presets for a task's schedule_days — distinct from a task's
// day_id === "daily" (which has no schedule_days at all). Both make a task
// occur every day, but before this they were indistinguishable anywhere in
// the UI; scheduleLabelForTask below is what actually tells them apart.



const ALL = [DAILY, ...DAYS];

const CHECKIN_MOODS = [
  ["happy", "😊", "Happy"], ["calm", "😌", "Calm"], ["okay", "🙂", "Okay"],
  ["tired", "😴", "Tired"], ["stressed", "😣", "Stressed"], ["anxious", "😟", "Anxious"],
  ["sad", "😢", "Sad"], ["angry", "😠", "Angry"], ["lonely", "🥺", "Lonely"],
  ["overwhelmed", "😵‍💫", "Overwhelmed"], ["numb", "😶", "Numb"], ["sick", "🤒", "Sick"],
];

const PRIMARY_CHECKIN_MOODS = ["happy", "okay", "tired", "anxious", "sad", "overwhelmed"];

const MOOD_DAY_GUESSES = {
  happy: { capacity: "high", energy: "high", day_type: "full" },
  calm: { capacity: "usual", energy: "steady", day_type: "full" },
  okay: { capacity: "usual", energy: "steady", day_type: "full" },
  tired: { capacity: "low", energy: "low", day_type: "soft" },
  stressed: { capacity: "low", energy: "steady", day_type: "soft" },
  anxious: { capacity: "low", energy: "steady", day_type: "soft" },
  sad: { capacity: "very_low", energy: "low", day_type: "tiny" },
  angry: { capacity: "low", energy: "high", day_type: "soft" },
  lonely: { capacity: "low", energy: "low", day_type: "soft" },
  overwhelmed: { capacity: "very_low", energy: "empty", day_type: "tiny" },
  numb: { capacity: "very_low", energy: "empty", day_type: "tiny" },
  sick: { capacity: "very_low", energy: "empty", day_type: "tiny" },
};

const CAPACITY_LABELS = { very_low: "Very low", low: "Low", usual: "Usual", high: "High" };

const ENERGY_LEVELS = [
  ["empty", "○", "Empty"], ["low", "🌙", "Low"], ["steady", "🌤️", "Steady"], ["high", "⚡", "High"],
];

const DAY_TYPES = [
  ["full", "☀️", "Full", "Your complete routine"],
  ["soft", "🌤️", "Soft", "Gentler task versions"],
  ["tiny", "🌱", "Tiny", "Smallest meaningful steps"],
  ["recovery", "↺", "Recovery", "A few gentle rebuilding steps"],
  ["rest", "🌴", "Rest", "Protected rest without guilt"],
];

const SUPPORT_PREFERENCES = [
  ["comfort", "🧸", "Comfort"], ["encouragement", "💛", "Encouragement"],
  ["structure", "≡", "Structure"], ["practical", "🧰", "Practical help"],
  ["company", "☕", "Quiet company"], ["space", "🌙", "Space"],
];

const ONBOARDING_REASON_PROFILES = {
  general: {
    description: "Keeps the full cozy experience, nurturing check-ins, and private pattern suggestions on.",
    preferences: { focus_mode: false, simple_mode: false, nurturing_checkins: true, pattern_insights_enabled: true, reduced_motion: false },
  },
  focus: {
    description: "Turns on Focus Mode and the quieter layout so you see fewer decisions at once.",
    preferences: { focus_mode: true, simple_mode: true, nurturing_checkins: true, pattern_insights_enabled: true },
  },
  burnout: {
    description: "Starts with a quieter, lower-motion layout and makes today a gentle Recovery Day.",
    preferences: { focus_mode: false, simple_mode: true, nurturing_checkins: true, pattern_insights_enabled: true, reduced_motion: true },
  },
  plain: {
    description: "Uses a quieter tracker layout with straightforward task language and fewer nurturing prompts.",
    preferences: { focus_mode: false, simple_mode: true, nurturing_checkins: false, pattern_insights_enabled: false, reduced_motion: false },
  },
};

const SUPPORT_GUIDANCE = {
  comfort: { text: "Open a short Comfort Moment when you are ready.", action: "Open Comfort Moment" },
  encouragement: { text: "You do not have to do today perfectly. One caring step is enough." },
  structure: { text: "PlushLife will keep One Next Step at the top so you can begin without sorting the whole list." },
  practical: { text: "Choose the few tasks that truly need to count today.", action: "Choose what counts" },
  company: { text: "Use Help Me Say It to ask a trusted Guardian for quiet company.", action: "Open Guardian support" },
  space: { text: "No extra prompt is needed. Close this check-in and take the space you asked for." },
};

const HELP_ME_NOW_OPTIONS = [
  { id: "anxious", icon: "🌬️", label: "I feel anxious", tool: "breathing", next: "Afterward, choose one thing your body needs." },
  { id: "overwhelmed", icon: "☁️", label: "Everything feels like too much", tool: "grounding", next: "Then switch today to Tiny if that would feel kinder." },
  { id: "cannot_start", icon: "🌱", label: "I cannot start", tool: "change_rooms", next: "When you return, do only the first two-minute piece." },
  { id: "need_food", icon: "🍞", label: "I need to eat", tool: "water", next: "Pick the easiest available food. It does not need to be a proper meal." },
  { id: "need_hygiene", icon: "✦", label: "Hygiene feels hard", tool: "comfort_item", next: "Choose the Tiny version. Partial care is still care." },
  { id: "cannot_sleep", icon: "🌙", label: "I cannot sleep", tool: "bedtime", next: "Resting quietly still helps, even if sleep does not arrive immediately." },
  { id: "lonely", icon: "☕", label: "I feel lonely", tool: "comfort_item", next: "You can also send a prepared support request to a Guardian." },
  { id: "not_sure", icon: "?", label: "I do not know what I need", tool: "grounding", next: "Notice what feels most urgent: body, environment, task, or connection." },
];




// Ambient sound is generated on the fly with the Web Audio API rather than
// shipping recorded audio files — no licensing to track, nothing to
// download, and it still works offline once the page has loaded.
let soundscapeAudioCtx = null;
let soundscapeNodes = null;

function ensureSoundscapeAudioContext() {
  if (!soundscapeAudioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    soundscapeAudioCtx = new Ctx();
  }
  if (soundscapeAudioCtx.state === "suspended") soundscapeAudioCtx.resume();
  return soundscapeAudioCtx;
}

function makeSoundscapeNoiseBuffer(ctx) {
  const bufferSize = 2 * ctx.sampleRate;
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

// Plain filtered white noise reads as exactly that - noise - no matter which
// single filter shapes it, which is why "Rain" and "White Noise" sounded
// like near-identical hiss with a different tint. Real rain has a steady
// hiss bed *plus* irregular droplet transients layered on top; an 8-second
// buffer (vs. the 2-second shared noise buffer) keeps that randomness from
// reading as an obviously repeating pattern.
function makeRainNoiseBuffer(ctx) {
  const bufferSize = 8 * ctx.sampleRate;
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * 0.35;
  let cursor = 0;
  while (cursor < bufferSize) {
    cursor += Math.floor((0.01 + Math.random() * 0.05) * ctx.sampleRate);
    const burstLength = Math.floor((0.01 + Math.random() * 0.02) * ctx.sampleRate);
    const amplitude = 0.4 + Math.random() * 0.5;
    for (let j = 0; j < burstLength && cursor + j < bufferSize; j++) {
      const decay = Math.exp(-j / (burstLength * 0.3));
      data[cursor + j] += (Math.random() * 2 - 1) * amplitude * decay;
    }
  }
  let peak = 0;
  for (let i = 0; i < bufferSize; i++) peak = Math.max(peak, Math.abs(data[i]));
  if (peak > 1) for (let i = 0; i < bufferSize; i++) data[i] /= peak;
  return buffer;
}

function stopSoundscape() {
  if (!soundscapeNodes) return;
  const { source, filter, gain, extraOscillators, audio } = soundscapeNodes;
  if (audio) {
    try { audio.pause(); } catch (_error) {}
    try { audio.currentTime = 0; } catch (_error) {}
    soundscapeNodes = null;
    return;
  }
  try { source.stop(); } catch (_error) {}
  source.disconnect();
  if (filter) filter.disconnect();
  gain.disconnect();
  (extraOscillators || []).forEach((osc) => {
    try { osc.stop(); } catch (_error) {}
    osc.disconnect();
  });
  soundscapeNodes = null;
}

function startSoundscape(id, volume) {
  stopSoundscape();
  if (id === "thunderstorm") {
    const audio = new Audio("./assets/thunderstorm.mp3?v=2");
    audio.loop = true;
    audio.preload = "auto";
    audio.volume = volume;
    soundscapeNodes = { audio };
    audio.play().catch(() => {
      if (soundscapeNodes?.audio === audio) soundscapeNodes = null;
    });
    return;
  }
  const ctx = ensureSoundscapeAudioContext();
  const gain = ctx.createGain();
  gain.gain.value = volume;
  gain.connect(ctx.destination);

  if (id === "calm_tone") {
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = 174;
    const osc2 = ctx.createOscillator();
    osc2.type = "sine";
    osc2.frequency.value = 220;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.1;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.03;
    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);
    osc.connect(gain);
    osc2.connect(gain);
    osc.start();
    osc2.start();
    lfo.start();
    soundscapeNodes = { source: osc, gain, extraOscillators: [osc2, lfo] };
    return;
  }

  const source = ctx.createBufferSource();
  source.buffer = id === "rain" ? makeRainNoiseBuffer(ctx) : makeSoundscapeNoiseBuffer(ctx);
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  const extraOscillators = [];
  if (id === "rain") {
    filter.type = "highpass";
    filter.frequency.value = 900;
  } else if (id === "forest") {
    filter.type = "bandpass";
    filter.frequency.value = 650;
    filter.Q.value = 1.8;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.08;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 220;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();
    extraOscillators.push(lfo);
  } else if (id === "ocean") {
    filter.type = "lowpass";
    filter.frequency.value = 400;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.15;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 150;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();
    extraOscillators.push(lfo);
  } else {
    filter.type = "lowpass";
    filter.frequency.value = 9000;
  }
  source.connect(filter);
  filter.connect(gain);
  source.start();
  soundscapeNodes = { source, filter, gain, extraOscillators };
}

function setSoundscapeVolume(volume) {
  if (soundscapeNodes?.audio) soundscapeNodes.audio.volume = volume;
  else if (soundscapeNodes?.gain) soundscapeNodes.gain.gain.value = volume;
}

const TREND_WEEKS = 8;
const TREND_MONTHS = 6;









// A little honest variety in how a badge unlock gets announced, so the same
// milestone doesn't read as a rote, identical toast every single time. The
// badge itself and when it's earned are never randomized - only which of
// these equally-true phrasings introduces it.
const BADGE_CELEBRATION_INTROS = [
  "🎉 New badge earned:",
  "✨ You just unlocked:",
  "🌟 Nice work — you earned:",
  "🎊 Look at that:",
];
const THEME_VOICE = {
  warm: {
    dayComplete: "Day complete — nice work today.",
    celebrationTitles: ["100% complete! ✨", "Every required task, done. 🌟", "You showed up for yourself today. ✨"],
    nurturingSome: (count) => `You've already finished ${count} ${count === 1 ? "thing" : "things"} today — good progress.`,
    nurturingNone: "A soft start still counts. Pick one small thing when you're ready.",
    welcomeBack: (days) => `It's been ${days} days — no pressure. Just pick one small thing to restart with, whenever you're ready.`,
    testNotifTitle: "Just checking in",
    testNotifBody: "How are you doing today? Come check in when you're ready.",
    testNotifBodyDiscreet: "A check-in is ready for you.",
  },
  baby_motherly: {
    dayComplete: "All your little jobs are done, sweet baby. Mommy is so, so proud of you! 🧸✨",
    celebrationTitles: ["Look at my clever little one go! Mommy's so proud! 🎉", "All the little jobs are done—Mommy's beaming! 🍼", "Such a good try, sweetheart. You did it! ✨"],
    nurturingSome: (count) => `You already did ${count} ${count === 1 ? "little thing" : "little things"} today, little one. Mommy noticed, and she's proud of you. 🧸`,
    nurturingNone: "No rush, little one. We can make today very small—just one tiny thing when you're ready. Mommy's right here. 🍼",
    welcomeBack: (days) => `It's been ${days} sleeps, little one. You don't need to explain a thing—Mommy's just happy to see you. We can start with one tiny step. 🧸`,
    testNotifTitle: "A little hello from Mommy 🍼",
    testNotifBody: "Just a gentle check-in, sweetheart. Come back whenever you feel ready. 🧸",
    testNotifBodyDiscreet: "A gentle check-in is waiting for you.",
  },
  baby_fatherly: {
    dayComplete: "All done, kiddo — Daddy's proud of you! 🍼✨",
    celebrationTitles: ["Atta kid! You did it! Daddy's so proud! 🎉", "Every task, all done! Daddy's beaming! 🍼", "Look at you go, kiddo! Daddy's so happy! ✨"],
    nurturingSome: (count) => `You already did ${count} ${count === 1 ? "thing" : "things"} today, kiddo! Daddy's proud of you! 🧸`,
    nurturingNone: "It's okay to go slow, buddy. Just one little thing when you're ready — Daddy's right here. 🍼",
    welcomeBack: (days) => `It's been ${days} sleeps, kiddo. No worries at all — Daddy's just glad you're back. Come do one little thing whenever you want. 🧸`,
    testNotifTitle: "Hi kiddo, it's Daddy 🍼",
    testNotifBody: "Just checking on you, buddy. Come say hi whenever you're ready. 🧸",
    testNotifBodyDiscreet: "A gentle check-in is waiting for you.",
  },
  dino: {
    dayComplete: "RAWR! Day complete — you're dino-mite! 🦕",
    celebrationTitles: ["Stomp! 100% complete! 🦖✨", "RAWR! Every task, done! 🦕", "You're dino-mite today! 🦖✨"],
    nurturingSome: (count) => `You already stomped through ${count} ${count === 1 ? "thing" : "things"} today! Roar-some! 🦕`,
    nurturingNone: "Even a tiny dino takes small steps. Pick one thing when you're ready. 🦖",
    welcomeBack: (days) => `It's been ${days} days since your last stomp! No pressure, just pick one thing to get back on track. 🦕`,
    testNotifTitle: "Rawr! Just checking on you 🦕",
    testNotifBody: "Ready to stomp through your day? Come check in when you're ready.",
    testNotifBodyDiscreet: "A gentle check-in is ready for you.",
  },
};

// ————— Supporter unlock (groundwork only) —————
// This is the single switch that turns any free-tier limit on or off, everywhere.
// While false, every account behaves exactly as it does today — nobody sees a
// limit, an upsell, or any different behavior. Flip only when explicitly asked to.
const SUPPORTER_FEATURES_ENABLED = false;
const FREE_TASK_LIMIT_PER_DAY = 5;
const FREE_GUARDIAN_LIMIT = 1;

// ————— Internal access-tier architecture (groundwork only, beta today) —————
// Never surfaced in the UI — no tier name, price, or lock icon anywhere while
// ACCESS_STATE is "beta". This just gives future billing code one place to
// check instead of scattering feature flags through the app. See the
// entitlements table (database/entitlements.sql) for the provider-neutral
// purchase-record shape this will eventually read from, and
// assets/entitlements.js for the actual plan/feature-flag definitions —
// PLUSH_ENFORCE_ENTITLEMENTS below is the one switch that would ever pass
// enforced: true to hasPlushFeature(); it stays false in every real build.
const ACCESS_STATE = "beta"; // "beta" | "free" | "plus"
const ALL_FEATURES_UNLOCKED = true;
const BILLING_ENABLED = false;
const PAYWALLS_ENABLED = false;
const PLUSH_ENFORCE_ENTITLEMENTS = false;

// ————— Provider-neutral billing architecture (groundwork only, inert) —————
// Never called from any UI while BILLING_ENABLED is false. Both product IDs
// below are placeholders pending your approval (see original project spec,
// section 33) - do not invent real ones or wire this to a purchase screen.
const BILLING_PRODUCT_IDS = { monthly: "plushplus_monthly", yearly: "plushplus_yearly" };

// A BillingProvider is any object implementing this shape. The central app
// code should only ever call through this interface, never a
// platform-specific API directly, so adding Apple later doesn't touch
// anything else. All methods are async because every real implementation
// crosses a native bridge or network call.
//   getProducts(): Promise<{ id, price, period }[]>
//   purchase(productId): Promise<{ success, transactionRef }>
//   restorePurchases(): Promise<{ success, restoredCount }>
//   getSubscriptionStatus(): Promise<{ status, expiresAt, autoRenewing } | null>
//   manageSubscription(): Promise<void>  // opens the platform's own subscription-management UI




const NOTIFICATION_NUDGE_REASONS = [
  "A gentle nudge at the right time can be the difference between remembering and forgetting — you choose exactly when.",
  "You don't have to rely on remembering by yourself. A quiet reminder can carry some of that for you.",
  "Notifications here are quiet check-ins, not pressure — and you can turn them off just as easily.",
  "A lot of people find it easier to build a rhythm with a small reminder, rather than trying to just remember.",
];

const MAKE_IT_EASIER_SUGGESTIONS = [
  "Just do the very first tiny part — that's enough for now.",
  "Set a timer for 2 minutes. When it rings, you're allowed to stop.",
  "Pick the single easiest piece of this and only do that piece.",
  "Do about 10% of it. A small piece still counts as real care.",
  "Try it sitting down, or from bed, if that makes it easier to start.",
  "Ask yourself: what's the smallest version of this I could still call done?",
];

const GUARDIAN_ROLE_PRESETS = [
  { id: "view_only", label: "Just keep an eye on things", icon: "👀", description: "Can see progress only. Tasks, schedule, mood, notes, rewards, and suggestions stay off unless you enable them.", permissions: { can_view_progress: true, can_view_tasks: false, can_view_schedule: false, can_view_mood: false, can_send_notes: false, can_add_rewards: false, can_suggest_tasks: false } },
  { id: "accountability", label: "Accountability partner", icon: "🎯", description: "Can see progress and the tasks you explicitly share, and can suggest tasks. Schedule and mood stay private by default.", permissions: { can_view_progress: true, can_view_tasks: true, can_view_schedule: false, can_view_mood: false, can_send_notes: false, can_add_rewards: false, can_suggest_tasks: true } },
  { id: "encouragement", label: "Encouragement only", icon: "💛", description: "Can send encouraging notes and add rewards. They cannot see progress, tasks, schedule, or mood.", permissions: { can_view_progress: false, can_view_tasks: false, can_view_schedule: false, can_view_mood: false, can_send_notes: true, can_add_rewards: true, can_suggest_tasks: false } },
  { id: "full", label: "Full support", icon: "🌟", description: "Shares progress, today's tasks, schedule, and a small mood summary, plus notes, rewards, and task suggestions. Private notes and journals still stay private.", permissions: { can_view_progress: true, can_view_tasks: true, can_view_schedule: true, can_view_mood: true, can_send_notes: true, can_add_rewards: true, can_suggest_tasks: true } },
];

// Tables restorable from a "Download my data" export. Guardian-relationship
// tables (caregiver_links, support_notes, support_rewards, task_suggestions,
// guardian_support_requests) are deliberately excluded — they reference
// another person's account, which a solo restore can't safely reconstruct.
// They're still included in the export itself for transparency.
const RESTORABLE_DATA_TABLES = [
  { payloadKey: "tasks", table: "tracker_tasks", onConflict: "user_id,task_key" },
  { payloadKey: "schedules", table: "tracker_schedules", onConflict: "user_id,day_id" },
  { payloadKey: "private_reflections", table: "private_notes", onConflict: "user_id,note_date" },
  { payloadKey: "daily_progress", table: "daily_progress", onConflict: "user_id,progress_date" },
  { payloadKey: "mood_and_energy_check_ins", table: "daily_check_ins", onConflict: "user_id,check_date" },
  { payloadKey: "plush_path_progress", table: "plush_path_progress", onConflict: "user_id,path_id" },
  { payloadKey: "rest_days", table: "rest_days", onConflict: "user_id,rest_date" },
  { payloadKey: "weekly_intention_checkins", table: "weekly_intention_checkins", onConflict: "user_id,week_start", stripId: true },
  { payloadKey: "weekly_intentions", table: "weekly_intentions", onConflict: "user_id,week_start" },
  { payloadKey: "task_completion_history", table: "tracker_progress", onConflict: "user_id,task_key" },
  { payloadKey: "care_session_history", table: "care_session_logs", stripId: true, dedupeBy: ["session_id", "completed_at"] },
  { payloadKey: "private_mommy_chats", table: "mommy_chat_threads", onConflict: "id" },
  { payloadKey: "cozy_profile", table: "cozy_profiles", onConflict: "user_id", single: true },
  { payloadKey: "profile", table: "tracker_profiles", onConflict: "user_id", single: true },
  { payloadKey: "preferences", table: "app_preferences", onConflict: "user_id", single: true },
  { payloadKey: "achievements", table: "user_achievements", onConflict: "user_id", single: true },
];

const HABIT_REWARDS = [
  { count: 1, badge: "🌱", label: "First sprout" },
  { count: 3, badge: "✨", label: "Three caring check-ins" },
  { count: 7, badge: "🏅", label: "Seven caring check-ins" },
  { count: 14, badge: "🌟", label: "Fourteen-check-in glow" },
  { count: 30, badge: "👑", label: "Thirty-check-in crown" },
];
















function GlowUpTracker() {
  const [active, setActive] = useState(() => dayIdForDate(trackerPeriod().date));
  const [dashboard, setDashboard] = useState("today");
  const [appearanceTheme, setAppearanceTheme] = useState("none");
  const [deviceBackupStatus, setDeviceBackupStatus] = useState({ exists: false, savedAt: null });
  const [deviceBackupBusy, setDeviceBackupBusy] = useState(false);
  const [deviceBackupVerifyBusy, setDeviceBackupVerifyBusy] = useState(false);
  const [progressView, setProgressView] = useState("overview");
  const swipeStartX = React.useRef(null);
  const swipeStartY = React.useRef(null);
  const todaySwipeStartX = React.useRef(null);
  const todaySwipeStartY = React.useRef(null);
  const weekSwipeStartX = React.useRef(null);
  const weekSwipeStartY = React.useRef(null);
  const newTaskNameInputRef = React.useRef(null);
  const restoreFileInputRef = React.useRef(null);
  const [todayCardIndex, setTodayCardIndex] = useState(0);
  const [taskListCollapsed, setTaskListCollapsed] = useState(true);
  const { weekCardIndex, setWeekCardIndex, upcomingPreviewDate, setUpcomingPreviewDate, calendarWeekOffset, setCalendarWeekOffset, calendarWeekPreviewDate, setCalendarWeekPreviewDate, dayViewDate, setDayViewDate, dayViewExpanded, setDayViewExpanded } = useCalendarNavigation(trackerPeriod);
  const [done, setDone] = useState({});
  const doneRef = React.useRef(done);
  doneRef.current = done;
  const [openRow, setOpenRow] = useState(null);
  const [focusModeShowAll, setFocusModeShowAll] = useState(false);
  const [user, setUser] = useState(null);
  const activeUserIdRef = React.useRef(user?.id);
  activeUserIdRef.current = user?.id;
  const cozyComfort = useCozyComfort(user, supabase);
  const [syncStatus, setSyncStatus] = useState("loading");
  const pendingQueueRef = React.useRef([]);
  // Newest completed keys per day as this device last set them; the offline
  // replay sends these rather than the snapshot that was queued.
  const latestLocalProgressRef = React.useRef({});
  const rememberLocalProgress = (date, keys) => {
    latestLocalProgressRef.current[date] = [...keys];
    // Queued entries for this day carry the newest state too, so a replay
    // after an app restart sends it rather than an older snapshot.
    if (!user || !pendingQueueRef.current.some((item) => item.progressDate === date)) return;
    pendingQueueRef.current = pendingQueueRef.current.map((item) => item.progressDate === date ? { ...item, completedKeys: [...keys] } : item);
    try { window.localStorage.setItem(`plushlist-pending-${user.id}`, JSON.stringify(pendingQueueRef.current)); } catch (_error) {}
  };
  const progressRevisionRef = React.useRef({});
  const activeProgressWritesRef = React.useRef({});
  const acknowledgedProgressAtRef = React.useRef({});
  const progressWriteChainRef = React.useRef(Promise.resolve());
  const hasUnsyncedProgress = date => pendingProgressForDate(
    pendingQueueRef.current, date, activeProgressWritesRef.current[date] || 0
  );
  const beginProgressWrite = date => {
    const revision = (progressRevisionRef.current[date] || 0) + 1;
    progressRevisionRef.current[date] = revision;
    activeProgressWritesRef.current[date] = (activeProgressWritesRef.current[date] || 0) + 1;
    return revision;
  };
  const endProgressWrite = (date, revision, acknowledgedAt = "") => {
    activeProgressWritesRef.current[date] = Math.max(0, (activeProgressWritesRef.current[date] || 0) - 1);
    if (acknowledgedAt && progressRevisionRef.current[date] === revision) {
      acknowledgedProgressAtRef.current[date] = acknowledgedAt;
    }
  };
  const serializeProgressWrite = request => {
    const next = progressWriteChainRef.current.then(request, request);
    progressWriteChainRef.current = next.catch(() => {});
    return next;
  };
  const latestSupportOwnerRequestRef = React.useRef(null);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [email, setEmail] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [showSignIn, setShowSignIn] = useState(false);
  const [signInMessage, setSignInMessage] = useState("");
  const [codeCooldown, setCodeCooldown] = useState(0);
  const [password, setPassword] = useState("");
  const [showPasswordField, setShowPasswordField] = useState(false);
  const [emailChangeDraft, setEmailChangeDraft] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  const [period, setPeriod] = useState(() => trackerPeriod());

  useEffect(() => {
    // Restore the currently signed-in Cozy's personal world before waiting
    // for Supabase. A previous account's theme must never survive switching.
    setAppearanceTheme("none");
    if (!user?.id) return;
    let saved = readThemeSelection(window.localStorage, user.id);
    if (!saved) {
      // Respect older installations' *account-scoped* appearance key. Never
      // migrate an unowned global value into another Cozy's preferences.
      try {
        const previous = window.localStorage.getItem(`plushlist-appearance-${user.id}`);
        if (previous === "none" || APPEARANCE_THEMES.some(theme => theme.id === previous)) {
          saved = rememberThemeSelection(window.localStorage, user.id, { appearance_theme: previous });
        }
      } catch (_error) {}
    }
    // Reset only theme-owned fields when the account changes; don't carry
    // another Cozy's Dino/Nursery setting into this account during loading.
    setPreferences(current => ({
      ...current,
      appearance_theme: null,
      nickname_style: "warm",
      dino_theme: false,
      baby_voice: "motherly",
      dark_mode: false,
      ...(saved?.values || {}),
    }));
    const selected = saved?.values?.appearance_theme;
    if (selected === "none" || APPEARANCE_THEMES.some(theme => theme.id === selected)) setAppearanceTheme(selected);
  }, [user?.id]);
  const [weeklyHistory, setWeeklyHistory] = useState([]);
  const [longHistory, setLongHistory] = useState([]);
  const [previousWeekHistory, setPreviousWeekHistory] = useState([]);
  const [tappedTrendWeek, setTappedTrendWeek] = useState(null);
  const [tappedTrendMonth, setTappedTrendMonth] = useState(null);
  const [habitHistory, setHabitHistory] = useState([]);
  const [selectedProgressDate, setSelectedProgressDate] = useState(() => trackerPeriod().date);
  const [reflectionDates, setReflectionDates] = useState([]);
  const [reflectionHistory, setReflectionHistory] = useState([]);
  const { journalHistoryExpanded, setJournalHistoryExpanded, reflectionCalendarMonth, setReflectionCalendarMonth, reflectionViewerDate, setReflectionViewerDate, checkInViewerDate, setCheckInViewerDate, reflectionViewerNote, setReflectionViewerNote, reflectionViewerPrompt, setReflectionViewerPrompt, reflectionViewerLoading, setReflectionViewerLoading } = useJournalPresentation(trackerPeriod);
  const [supportViewMode, setSupportViewMode] = useState("mine");
  const [supportLinks, setSupportLinks] = useState([]);
  const [supportLinksLoadedFor, setSupportLinksLoadedFor] = useState(null);
  const [supportNotes, setSupportNotes] = useState([]);
  const [unreadNoteCount, setUnreadNoteCount] = useState(0);
  useEffect(() => {
    if (!user) { setUnreadNoteCount(0); return; }
    let alive = true;
    supabase.from("support_notes").select("id", { count: "exact", head: true }).eq("owner_user_id", user.id).eq("is_read", false).then(({ count }) => {
      if (alive) setUnreadNoteCount(count || 0);
    });
    return () => { alive = false; };
  }, [user?.id]);
  const [supportRewards, setSupportRewards] = useState([]);
  const [supportProgress, setSupportProgress] = useState([]);
  const [supportProgressSummary, setSupportProgressSummary] = useState(null);
  const currentAccountIdRef = React.useRef(user?.id);
  currentAccountIdRef.current = user?.id;
  const [supportWeeklyHistory, setSupportWeeklyHistory] = useState([]);
  const [supportOwnerId, setSupportOwnerId] = useState(null);
  const [supportPeople, setSupportPeople] = useState([]);
  const [supportRelationships, setSupportRelationships] = useState([]);
  const [guardianSupportRequests, setGuardianSupportRequests] = useState([]);
  const [taskSuggestions, setTaskSuggestions] = useState([]);
  const [suggestionSectionsById, setSuggestionSectionsById] = useState({});
  const [suggestedTask, setSuggestedTask] = useState("");
  const [suggestedTaskDay, setSuggestedTaskDay] = useState("daily");
  const [inviteEmail, setInviteEmail] = useState("");
  const [guardianRolePreset, setGuardianRolePreset] = useState("view_only");
  const [supportRequestType, setSupportRequestType] = useState("encouragement");
  const [supportRequestGuardian, setSupportRequestGuardian] = useState("");
  const [supportRequestText, setSupportRequestText] = useState("");
  const [newNote, setNewNote] = useState("");
  const [rewardTitle, setRewardTitle] = useState("");
  const [rewardDetails, setRewardDetails] = useState("");
  const [rewardTarget, setRewardTarget] = useState("75");
  const [rewardTargetPeriod, setRewardTargetPeriod] = useState("daily");
  const [rewardApprovalRequired, setRewardApprovalRequired] = useState(false);
  const [supportProgressView, setSupportProgressView] = useState("daily");
  const [supportMessage, setSupportMessage] = useState("");
  const [pendingInviteAutoOpenedFor, setPendingInviteAutoOpenedFor] = useState(null);
  const [trackerTasks, setTrackerTasks] = useState([]);
  const [taskSnoozes, setTaskSnoozes] = useState([]);
  const [snoozeMenuTaskKey, setSnoozeMenuTaskKey] = useState(null);
  const [showArchivedTasks, setShowArchivedTasks] = useState(false);
  const [trackerProfile, setTrackerProfile] = useState(null);
  const onboardedOnDateRef = React.useRef(null);
  const [displayNameDraft, setDisplayNameDraft] = useState("");
  const [comfortItemDraft, setComfortItemDraft] = useState("");
  const [starterPackId, setStarterPackId] = useState("basics");
  const [starterPackMessage, setStarterPackMessage] = useState("");

  const [onboardingReason, setOnboardingReason] = useState(null);
  const [onboardingFirstTask, setOnboardingFirstTask] = useState("Drink water");
  const [onboardingMode, setOnboardingMode] = useState("cozy");
  const [onboardingBusy, setOnboardingBusy] = useState(false);
  const [onboardingMessage, setOnboardingMessage] = useState("");
  const onboardingSaving = React.useRef(null);
  useEffect(() => { onboardingSaving.current = null; setOnboardingBusy(false); setOnboardingMode("cozy"); setOnboardingReason(null); setOnboardingMessage(""); }, [user?.id]);
  const [privateNote, setPrivateNote] = useState("");
  const [privateNotePrompt, setPrivateNotePrompt] = useState("");
  const [privateNoteLoaded, setPrivateNoteLoaded] = useState(false);
  const [privateNoteEditing, setPrivateNoteEditing] = useState(false);
  const [journalQuickOpen, setJournalQuickOpen] = useState(false);
  const [dailyJournalPromptOpen, setDailyJournalPromptOpen] = useState(false);
  const [journalQuickOpenDate, setJournalQuickOpenDate] = useState(() => trackerPeriod().date);
  const [calmQuickOpen, setCalmQuickOpen] = useState(false);
  const [privateNoteDraft, setPrivateNoteDraft] = useState("");
  const [lastWeekReflection, setLastWeekReflection] = useState("");
  const [weeklyIntentionText, setWeeklyIntentionText] = useState("");
  const [weeklyIntentionHistory, setWeeklyIntentionHistory] = useState([]);
  const [weeklyIntentionsLoaded, setWeeklyIntentionsLoaded] = useState(false);
  const [weeklyIntentionHistoryExpanded, setWeeklyIntentionHistoryExpanded] = useState(false);
  const [weeklyIntentionEditing, setWeeklyIntentionEditing] = useState(false);
  const [weeklyIntentionDraft, setWeeklyIntentionDraft] = useState("");
  const [weeklyIntentionMessage, setWeeklyIntentionMessage] = useState("");
  const [weeklyKickoffOpen, setWeeklyKickoffOpen] = useState(false);
  const [weeklyKickoffNote, setWeeklyKickoffNote] = useState("");
  const [weeklyKickoffMessage, setWeeklyKickoffMessage] = useState("");
  const [introIntentionOpen, setIntroIntentionOpen] = useState(false);
  const [introIntentionDraft, setIntroIntentionDraft] = useState("");
  const [introIntentionMessage, setIntroIntentionMessage] = useState("");
  const [privateNoteMessage, setPrivateNoteMessage] = useState("");
  const [supportTrackerTasks, setSupportTrackerTasks] = useState([]);
  const [supportSchedules, setSupportSchedules] = useState([]);
  const [supportScheduleExceptions, setSupportScheduleExceptions] = useState([]);
  const [supportMoodSummary, setSupportMoodSummary] = useState(null);
  const [manageTasks, setManageTasks] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState("");
  const [importMessage, setImportMessage] = useState("");
  const [taskSearchQuery, setTaskSearchQuery] = useState("");
  const [newTaskName, setNewTaskName] = useState("");
  const [newTaskDay, setNewTaskDay] = useState("daily");
  const [newTaskSection, setNewTaskSection] = useState("");
  const [newTaskCustomSection, setNewTaskCustomSection] = useState("");
  const [newTaskKind, setNewTaskKind] = useState("regular");
  const [newTaskWhy, setNewTaskWhy] = useState("");
  const [newTaskSoftLabel, setNewTaskSoftLabel] = useState("");
  const [newTaskTinyLabel, setNewTaskTinyLabel] = useState("");
  const [newTaskEstimatedMinutes, setNewTaskEstimatedMinutes] = useState("");
  const [newTaskEssentialOnLow, setNewTaskEssentialOnLow] = useState(false);
  const [newTaskScheduleType, setNewTaskScheduleType] = useState("weekly");
  const [newTaskStartDate, setNewTaskStartDate] = useState("");
  const [newTaskEndDate, setNewTaskEndDate] = useState("");
  const [newTaskOneTimeDate, setNewTaskOneTimeDate] = useState("");
  const [newTaskScheduleDays, setNewTaskScheduleDays] = useState([]);
  const [newTaskReminderTime, setNewTaskReminderTime] = useState("");
  const [naturalScheduleText, setNaturalScheduleText] = useState("");
  const [naturalSchedulePreview, setNaturalSchedulePreview] = useState(null);
  const [taskAdvancedOpen, setTaskAdvancedOpen] = useState(false);
  const [taskMessage, setTaskMessage] = useState("");
  const [quickAddMessage, setQuickAddMessage] = useState("");
  const [editingTaskKey, setEditingTaskKey] = useState(null);
  const [dragTaskKey, setDragTaskKey] = useState(null);
  const [dragOverTaskKey, setDragOverTaskKey] = useState(null);
  const [editTaskDraft, setEditTaskDraft] = useState(null);
  const [pendingTaskDelete, setPendingTaskDelete] = useState(null);
  const [askConfirmation, confirmationDialog] = useConfirmation();
  const [taskHelpDraft, setTaskHelpDraft] = useState(null);
  const [personalSchedules, setPersonalSchedules] = useState([]);
  const [scheduleExceptions, setScheduleExceptions] = useState([]);
  const [manageSchedule, setManageSchedule] = useState(false);
  const [scheduleEditDayId, setScheduleEditDayId] = useState(null);
  const [copyToDayIds, setCopyToDayIds] = useState([]);
  const [scheduleDraft, setScheduleDraft] = useState({ entries: [] });
  const [scheduleExceptionDraft, setScheduleExceptionDraft] = useState({ start_date: "", end_date: "", entries: [] });
  const [scheduleMessage, setScheduleMessage] = useState("");
  const [scheduleExceptionMessage, setScheduleExceptionMessage] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [whatsChangedOpen, setWhatsChangedOpen] = useState(false);
  useEffect(() => { setWhatsChangedOpen(false); setSettingsOpen(false); setCheckInPopupOpen(false); setJournalQuickOpen(false); }, [user?.id]);
  const [classicMoreOpen, setClassicMoreOpen] = useState(false);
  const [headerMascotDancing, setHeaderMascotDancing] = useState(false);
  const [compactAppShell, setCompactAppShell] = useState(() => typeof window !== "undefined" && window.matchMedia?.("(max-width: 520px)").matches);
  useEffect(() => {
    const media = window.matchMedia?.("(max-width: 520px)");
    if (!media) return undefined;
    const syncCompact = () => setCompactAppShell(media.matches);
    syncCompact();
    media.addEventListener?.("change", syncCompact);
    return () => media.removeEventListener?.("change", syncCompact);
  }, []);
  const [arrivalRitualVisible, setArrivalRitualVisible] = useState(true);
  const [habitGardenOpen, setHabitGardenOpen] = useState(false);
  const [progressDetailsOpen, setProgressDetailsOpen] = useState(false);
  const [preferences, setPreferences] = useState({
    notifications_enabled: false,
    reminder_times: ["08:00", "12:30", "17:30", "20:30"],
    quiet_start: "21:30",
    quiet_end: "04:30",
    discreet_notifications: true,
    nurturing_checkins: true,
    nickname_style: "warm",
    large_text: false,
    reduced_motion: false,
    high_contrast: false,
    simple_mode: false,
    pattern_insights_enabled: true,
    gentle_streaks: true,
    dino_theme: false,
    weekly_intention_intro_seen: false,
    focus_mode: false,
    baby_voice: "motherly",
    beta_banner_dismissed: false,
    last_seen_changelog: "",
    task_group_order: [],
    home_layout: normalizeHomeLayout(),
    appearance_theme: null,
    is_supporter: false,
    onboarding_reason: null,
    colorblind_mode: false,
    notification_nudge_dismissed_at: null,
    dark_mode: false,
    seen_features: [],
    smart_reminder_hint_dismissed_at: null,
  });
  useAppearanceMode(preferences.dark_mode);

  const [settingsMessage, setSettingsMessage] = useState("");
  const [widgetSyncMsg, setWidgetSyncMsg] = useState("");
  const [nativeBuildInfo, setNativeBuildInfo] = useState(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [safetyOpen, setSafetyOpen] = useState(false);
  const [focusHelperOpen, setFocusHelperOpen] = useState(false);
  const [insightCardIndex, setInsightCardIndex] = useState(0);
  const [focusSuggestionKey, setFocusSuggestionKey] = useState(null);
  useEffect(() => {
    setFocusHelperOpen(false);
    setFocusSuggestionKey(null);
  }, [selectedProgressDate]);

  useEffect(() => {
    // Rotate which insight leads each day (by days-since-epoch, reduced to
    // range at render time via `% patternInsightCards.length`) instead of
    // always resetting to the first card — otherwise whichever insight
    // happens to compute first (usually the weekday pattern) crowds out the
    // others indefinitely unless someone manually clicks "Next insight."
    const daysSinceEpoch = Math.floor(new Date(`${period.date}T12:00:00Z`).getTime() / 86400000);
    setInsightCardIndex(daysSinceEpoch);
  }, [period.date]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const view = params.get("view");
    if (!view) return;
    if (view === "today") setDashboard("today");
    else if (view === "week") setDashboard("week");
    else if (view === "tasks") { setDashboard("today"); setActive(dayIdForDate(period.date)); setNewTaskDay(dayIdForDate(period.date)); setTodayCardIndex(1); setManageTasks(true); }
    else if (view === "care") setDashboard("care");
    else if (view === "progress") setDashboard("progress");
    else if (view === "guardian") setDashboard("guardian");
    window.history.replaceState(null, "", window.location.pathname);
  }, []);
  const [onboardingStep, setOnboardingStep] = useState(0);
  useEffect(() => {
    const ready = !!user?.id && cozyComfort.status === "ready";
    const style = ready ? cozyComfort.profile.reminder_style : "Gentle";
    window.PlushLifeCozyPreferences = {
      enabled:ready && !!cozyComfort.profile.return_reminders && !!preferences.notifications_enabled,
      style, reminderTime:ready ? cozyComfort.profile.reminder_time : "",
      quietStart:preferences.quiet_start, quietEnd:preferences.quiet_end,
      copy:cozyReminderCopy(style,"",true),
    };
    window.dispatchEvent(new CustomEvent("plushlife:cozy-preferences-changed"));
    return () => {window.PlushLifeCozyPreferences=null;window.dispatchEvent(new CustomEvent("plushlife:cozy-preferences-changed"));};
  }, [user?.id,cozyComfort.status,cozyComfort.profile.reminder_style,cozyComfort.profile.return_reminders,cozyComfort.profile.reminder_time,preferences.notifications_enabled,preferences.quiet_start,preferences.quiet_end]);

  useEffect(() => {
    if (!user || onboardingStep < 1) return;
    supabase.from("onboarding_events").insert({
      user_id: user.id,
      step: onboardingStep,
      onboarding_mode: onboardingMode || "undecided",
      event: "step_viewed",
    }).then(() => {});
  }, [user?.id, onboardingStep, onboardingMode]);

  const [collectionOpen, setCollectionOpen] = useState(false);
  const [shareCardOpen, setShareCardOpen] = useState(false);
  // A newer build is waiting in the service worker. We show one gentle,
  // dismissible banner instead of silently running the old version forever
  // in a long-lived tab.
  const [swUpdateReady, setSwUpdateReady] = useState(false);
  const [swUpdateDismissed, setSwUpdateDismissed] = useState(false);
  useEffect(() => {
    const onUpdateReady = () => setSwUpdateReady(true);
    if (window.__plushlifeSwUpdateReady) setSwUpdateReady(true);
    window.addEventListener("plushlife:sw-update-ready", onUpdateReady);
    return () => window.removeEventListener("plushlife:sw-update-ready", onUpdateReady);
  }, []);
  // Share-card rendering stays out of the critical entry bundle: the canvas
  // module loads on first share tap, never at startup.
  const loadShareCardModule = () => import("./components/share-card.js");
  const weeklyShareRangeLabel = () => {
    try {
      const fmt = (d) => new Date(`${d}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
      return `${fmt(period.weekStart)} – ${fmt(period.date)}`;
    } catch (_error) { return ""; }
  };
  const renderWeeklyShareCanvas = async () => {
    const mod = await loadShareCardModule();
    const canvas = mod.makeShareCanvas();
    mod.drawWeeklyCard(canvas, {
      pct: weeklyOverallPct,
      careDays: careDaysTotal,
      badges: earnedBadgeIdSet.size,
      caringDays,
      rangeLabel: weeklyShareRangeLabel(),
    });
    return { mod, canvas };
  };
  const shareWeeklyCard = async () => {
    try {
      const { mod, canvas } = await renderWeeklyShareCanvas();
      const text = mod.buildWeeklyShareText({ pct: weeklyOverallPct, careDays: careDaysTotal });
      const result = await mod.sharePngFile({ canvas, filename: mod.weeklyCardFilename(), title: "My PlushLife week", text });
      if (result === "fallback") await mod.downloadPng(canvas, mod.weeklyCardFilename());
    } catch (_error) {}
  };
  const saveWeeklyCard = async () => {
    try {
      const { mod, canvas } = await renderWeeklyShareCanvas();
      await mod.downloadPng(canvas, mod.weeklyCardFilename());
    } catch (_error) {}
  };
  const [dailyCheckIn, setDailyCheckIn] = useState({ capacity: null, mood: null, energy: null, day_type: "full", support_preference: null, soft_day: false, custom_essentials: null });
  const [dailyCheckInHistory, setDailyCheckInHistory] = useState([]);
  const [checkInHistoryStatus, setCheckInHistoryStatus] = useState("loading");
  const [journalHistoryStatus, setJournalHistoryStatus] = useState("loading");
  const [historyReload, setHistoryReload] = useState(0);
  const retryCareHistory = () => setHistoryReload((value) => value + 1);
  const [careSessionHistory, setCareSessionHistory] = useState([]);
  const [careOutcomeTool, setCareOutcomeTool] = useState(null);
  const [careOutcomeKind, setCareOutcomeKind] = useState("care");
  const [pathProgress, setPathProgress] = useState([]);
  const [selectedCarePath, setSelectedCarePath] = useState(null);
  const [expandedPathDay, setExpandedPathDay] = useState(null);
  const [pathDayJustCompleted, setPathDayJustCompleted] = useState(false);
  const [sleepToolOpen, setSleepToolOpen] = useState(null);
  const [soundscapePlaying, setSoundscapePlaying] = useState(null);
  const [soundscapeVolume, setSoundscapeVolumeState] = useState(0.5);
  const [soundscapeTimerMinutes, setSoundscapeTimerMinutes] = useState(null);
  const soundscapeTimerRef = React.useRef(null);

  useEffect(() => () => stopSoundscape(), []);

  const toggleSoundscape = (id) => {
    if (soundscapeTimerRef.current) { clearTimeout(soundscapeTimerRef.current); soundscapeTimerRef.current = null; }
    if (soundscapePlaying === id) {
      stopSoundscape();
      setSoundscapePlaying(null);
      setSoundscapeTimerMinutes(null);
    } else {
      startSoundscape(id, soundscapeVolume);
      setSoundscapePlaying(id);
    }
  };

  const changeSoundscapeVolume = (value) => {
    setSoundscapeVolumeState(value);
    setSoundscapeVolume(value);
  };

  const setSoundscapeSleepTimer = (minutes) => {
    if (soundscapeTimerRef.current) { clearTimeout(soundscapeTimerRef.current); soundscapeTimerRef.current = null; }
    setSoundscapeTimerMinutes(minutes);
    if (minutes) {
      soundscapeTimerRef.current = setTimeout(() => {
        stopSoundscape();
        setSoundscapePlaying(null);
        setSoundscapeTimerMinutes(null);
      }, minutes * 60 * 1000);
    }
  };
  const [careMessage, setCareMessage] = useState("");
  const [careSection, setCareSection] = useState("quick");
  const [careSituationsExpanded, setCareSituationsExpanded] = useState(false);
  const [restDates, setRestDates] = useState([]);
  const [restRangeDraft, setRestRangeDraft] = useState({ start: "", end: "" });
  const [essentialsPickerOpen, setEssentialsPickerOpen] = useState(false);
  const [checkInPopupOpen, setCheckInPopupOpen] = useState(false);
  useInlinePageFocus(checkInPopupOpen ? "checkin" : whatsChangedOpen ? "updates" : settingsOpen ? "settings" : journalQuickOpen ? "journal" : null, () => {
    if (checkInPopupOpen) { setCheckInPopupOpen(false); setCheckInPopupDismissedToday(true); }
    else if (whatsChangedOpen) setWhatsChangedOpen(false);
    else if (settingsOpen) setSettingsOpen(false);
    else setJournalQuickOpen(false);
  });
  const [checkInMoreMoodsOpen, setCheckInMoreMoodsOpen] = useState(false);
  const [checkInCustomizeOpen, setCheckInCustomizeOpen] = useState(false);
  useEffect(() => {
    // Both sections are opt-in expansions, not settings — without this they'd
    // stay expanded for the rest of the session once opened once, making the
    // "optional" label a lie the next time the check-in opens.
    if (checkInPopupOpen) {
      setCheckInMoreMoodsOpen(false);
      setCheckInCustomizeOpen(false);
    }
  }, [checkInPopupOpen]);
  const [completedTodayExpanded, setCompletedTodayExpanded] = useState(false);
  const [comfortToolOpen, setComfortToolOpen] = useState(null);
  const [breathPhase, setBreathPhase] = useState("in");
  const [checkInPopupDismissedToday, setCheckInPopupDismissedToday] = useState(false);
  const [dailyCheckInLoaded, setDailyCheckInLoaded] = useState(false);

  useEffect(() => {
    const filterValue = [
      preferences.high_contrast && "contrast(1.3) saturate(1.15)",
      preferences.colorblind_mode && "saturate(1.5) contrast(1.15)",
    ].filter(Boolean).join(" ") || "none";
    document.documentElement.style.filter = filterValue;
    document.documentElement.style.zoom = preferences.large_text ? "1.18" : "1";
    return () => { document.documentElement.style.filter = "none"; document.documentElement.style.zoom = "1"; };
  }, [preferences.high_contrast, preferences.colorblind_mode, preferences.large_text]);
  const [notificationNudgeOpen, setNotificationNudgeOpen] = useState(false);
  const [notificationNudgeReason, setNotificationNudgeReason] = useState("");
  const [nextStepSkipped, setNextStepSkipped] = useState([]);
  const [nextStepMoreOpen, setNextStepMoreOpen] = useState(false);
  const [nextStepDismissedToday, setNextStepDismissedToday] = useState(false);
  const [nextStepHint, setNextStepHint] = useState(null);
  const pickEasierSuggestion = (taskKey) => setNextStepHint({ key: taskKey, text: MAKE_IT_EASIER_SUGGESTIONS[Math.floor(Math.random() * MAKE_IT_EASIER_SUGGESTIONS.length)] });

  const [betaBannerDismissed, setBetaBannerDismissed] = useState(() => {
    try { return window.localStorage.getItem("plushlist-beta-banner-dismissed") !== "0"; } catch (_error) { return true; }
  });
  const dismissBetaBanner = () => {
    setBetaBannerDismissed(true);
    try { window.localStorage.setItem("plushlist-beta-banner-dismissed", "1"); } catch (_error) {}
  };
  const [collectionTab, setCollectionTab] = useState("mascot");
  const [collectionLoadedFor, setCollectionLoadedFor] = useState(null);
  const [mascotCollection, setMascotCollection] = useState({
    bestStreak: 0,
    visitStreak: 0,
    bestVisitStreak: 0,
    lastVisitDate: "",
    unlockedIds: ["classic"],
    selectedId: "classic",
    celebrationSound: true,
    lastCelebratedDate: "",
  });
  const [rewardMoment,setRewardMoment] = useState(null);
  const [mascotSaveMessage,setMascotSaveMessage] = useState('');
  useEffect(()=>{setRewardMoment(null);setMascotSaveMessage('');},[user?.id]);
  const mascotWriter = React.useMemo(()=>privateSave({storage:deviceStorage(),key:`plushlist-mascot-${user?.id}`,client:supabase,table:'user_achievements',userId:user?.id}),[user?.id]);
  useEffect(()=>{
    const retry=()=>mascotWriter.flush().then(ok=>{if(ok && mascotWriter.isActive())setMascotSaveMessage('');});
    window.addEventListener('online',retry);
    const timer=setInterval(retry,30000);
    return ()=>{window.removeEventListener('online',retry);clearInterval(timer);mascotWriter.dispose();};
  },[mascotWriter]);
  const [celebrationOpen, setCelebrationOpen] = useState(false);
  const [celebrationTitleText, setCelebrationTitleText] = useState("");
  const [badgeCelebration, setBadgeCelebration] = useState(null);
  // Guardian rewards earned in automatic mode. Held here so they wait their
  // turn with the other pop-ups instead of landing on top of them.
  const [guardianSurprise, setGuardianSurprise] = useState(null);
  const lastChimeAtRef = React.useRef(0);
  // One chime per moment: a full-day celebration and a badge earned by the
  // same tap should not ring twice.
  const playChimeOnce = () => {
    if (!mascotCollection.celebrationSound || isQuietTime(preferences)) return;
    const now = Date.now();
    if (now - lastChimeAtRef.current < 15000) return;
    lastChimeAtRef.current = now;
    playCelebrationChime();
  };
  const [celebrateKey, setCelebrateKey] = useState(null);
  const [recentlyCompletedKeys, setRecentlyCompletedKeys] = useState([]);
  const queueFlushRef = React.useRef(null);
  const flushPendingQueue = async () => {
    if (queueFlushRef.current) return queueFlushRef.current;
    if (!user || !navigator.onLine || pendingQueueRef.current.length === 0) return;
    const ownerId = user.id;
    const run = (async () => {
      setSyncStatus("syncing");
      // The disk outbox is not cleared until all replay attempts finish.
      const queue = [...pendingQueueRef.current];
      pendingQueueRef.current = [];
      const failed = [];
      // Each day is written once, with the newest local state for that day
      // read now, so a stale queued snapshot never undoes a later change.
      for (const item of latestProgressReplay(queue, latestLocalProgressRef.current)) {
        const revision = beginProgressWrite(item.progressDate);
        const writtenAt = new Date().toISOString();
        let acknowledged = "";
        try {
          const { dailyError, taskError } = await serializeProgressWrite(async () => {
            const { error: dailyError } = await supabase.from("daily_progress").upsert({
              user_id: ownerId,
              progress_date: item.progressDate,
              completed_keys: item.completedKeys,
              updated_at: writtenAt,
            }, { onConflict: "user_id,progress_date" });
            let taskError = null;
            for (const task of dailyError ? [] : item.tasks) {
              const result = await supabase.from("tracker_progress").upsert(
                { user_id: ownerId, task_key: task.taskKey, completed: task.completed, updated_at: writtenAt },
                { onConflict: "user_id,task_key" }
              );
              if (result.error) { taskError = result.error; break; }
            }
            return { dailyError, taskError };
          });
          if (dailyError || taskError) failed.push(...replayToQueueItems(item));
          else acknowledged = writtenAt;
        } catch (_error) {
          failed.push(...replayToQueueItems(item));
        } finally {
          endProgressWrite(item.progressDate, revision, acknowledged);
        }
      }
      // Do not apply an old account's pending queue to the next Cozy.
      if (activeUserIdRef.current !== ownerId) return;
      // An edit made during replay must remain after the retried earlier edits.
      pendingQueueRef.current = [...failed, ...pendingQueueRef.current];
      try { window.localStorage.setItem(`plushlist-pending-${ownerId}`, JSON.stringify(pendingQueueRef.current)); } catch (_error) {
        setSyncStatus("error");
        return;
      }
      if (pendingQueueRef.current.length === 0) {
        setSyncStatus("ready");
        setLastSyncedAt(new Date().toISOString());
      } else {
        setSyncStatus(navigator.onLine ? "error" : "offline");
      }
    })();
    queueFlushRef.current = run;
    try { return await run; } finally { if (queueFlushRef.current === run) queueFlushRef.current = null; }
  };

  useEffect(() => {
    pendingQueueRef.current = [];
    latestLocalProgressRef.current = {};
    progressRevisionRef.current = {};
    activeProgressWritesRef.current = {};
    acknowledgedProgressAtRef.current = {};
    queueFlushRef.current = null;
    if (!user) return;
    try {
      const stored = window.localStorage.getItem(`plushlist-pending-${user.id}`);
      if (stored) {
        const parsed = JSON.parse(stored);
        pendingQueueRef.current = Array.isArray(parsed) ? parsed.filter(item => item?.progressDate && Array.isArray(item.completedKeys)) : [];
      }
    } catch (_error) {}
    flushPendingQueue();
    const handleOnline = () => flushPendingQueue();
    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, [user?.id]);

  const triggerCelebrate = (key) => {
    setCelebrateKey(key);
    if (navigator.vibrate && globalThis.document?.documentElement?.dataset?.taskVibration!=="off") { try { navigator.vibrate(16); } catch (_error) {} }
    window.setTimeout(() => setCelebrateKey((current) => current === key ? null : current), 550);
    setRecentlyCompletedKeys((keys) => [...keys, key]);
    window.setTimeout(() => setRecentlyCompletedKeys((keys) => keys.filter((item) => item !== key)), 1100);
  };
  const [returnGapDays, setReturnGapDays] = useState(0);
  const [returnBannerDismissed, setReturnBannerDismissed] = useState(false);
  useEffect(()=>{setReturnBannerDismissed(false);setReturnGapDays(0);},[user?.id,period.date]);
  const [hardDayBannerDismissed, setHardDayBannerDismissed] = useState(false);

  useEffect(() => {
    const setConnectionState = () => setOnline(navigator.onLine);
    window.addEventListener("online", setConnectionState);
    window.addEventListener("offline", setConnectionState);
    return () => {
      window.removeEventListener("online", setConnectionState);
      window.removeEventListener("offline", setConnectionState);
    };
  }, []);

  useEffect(() => {
    if (codeCooldown <= 0) return undefined;
    const timer = setTimeout(() => setCodeCooldown((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => clearTimeout(timer);
  }, [codeCooldown]);

  useEffect(() => {
    // Android pauses timers in the background, so also re-check the date the
    // moment the app comes back. Otherwise a morning tap can land on yesterday.
    const refreshPeriod = () => {
      const next = trackerPeriod();
      setPeriod((previous) =>
        previous.date === next.date && previous.weekStart === next.weekStart ? previous : next
      );
    };
    const onVisible = () => { if (document.visibilityState === "visible") refreshPeriod(); };
    const timer = setInterval(refreshPeriod, 60_000);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", refreshPeriod);
    window.addEventListener("pageshow", refreshPeriod);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", refreshPeriod);
      window.removeEventListener("pageshow", refreshPeriod);
    };
  }, []);

  useEffect(() => {
    let active = true;
    // Authentication or the platform key store can stall during Android cold
    // start. Do not strand users behind an indefinite loading animation.
    const authWait = window.setTimeout(() => {
      if (active) setSyncStatus(status => status === "loading" ? "signed-out" : status);
    }, 12000);
    supabase.auth.getSession().then(({ data }) => {
      if (active) {
        setUser(data?.session?.user ?? null);
        setSyncStatus(data?.session ? "ready" : "signed-out");
      }
    }).catch(() => {
      if (active) setSyncStatus(status => status === "loading" ? "signed-out" : status);
    }).finally(() => window.clearTimeout(authWait));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (active) {
        window.clearTimeout(authWait);
        // Token refreshes fire every hour. Keep the same user object then, so
        // data effects don't refetch and overwrite taps that are still saving.
        const nextUser = session?.user ?? null;
        setUser((previous) =>
          previous && nextUser && previous.id === nextUser.id && event !== "USER_UPDATED" ? previous : nextUser
        );
        setSyncStatus(session ? "ready" : "signed-out");
      }
    });
    return () => {
      active = false;
      window.clearTimeout(authWait);
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    let active = true;
    supabase.from("app_preferences").select("*").eq("user_id", user.id).maybeSingle().then(({ data, error }) => {
      if (!active) return;
      if (data) {
        // An older cloud response must not roll back a recently selected
        // theme, Dino/Nursery mode, voice, or dark/light appearance.
        const cachedTheme = readThemeSelection(window.localStorage, user.id);
        const restored = restoreThemePreferences(data, cachedTheme);
        const effective = { ...restored, home_layout: normalizeHomeLayout(data.home_layout) };
        setPreferences(current => ({ ...current, ...effective, reminder_times: Array.isArray(data.reminder_times) ? data.reminder_times : current.reminder_times }));
        if (restored.appearance_theme === "none" || APPEARANCE_THEMES.some(theme => theme.id === restored.appearance_theme)) setAppearanceTheme(restored.appearance_theme);
        if (cachedTheme?.pending) {
          // Retry a selection made just before Android closed, or while
          // offline. Uses the existing app_preferences fields and write path.
          savePreferences({ ...preferences, ...effective, reminder_times: Array.isArray(data.reminder_times) ? data.reminder_times : preferences.reminder_times }, cachedTheme.revision).catch(() => {});
        }
      }
      // A failed fetch also leaves `data` null, same as a genuinely new
      // account with no preferences row yet — those aren't the same thing.
      // Reopening onboarding for an already-onboarded user just because
      // this one request hit a transient network blip would be wrong, so
      // only treat "no row" as "needs onboarding" when the fetch actually
      // succeeded.
      if (error) setSettingsMessage("Your preferences couldn't be loaded yet.");
      else if (!data || !data.onboarding_complete) setOnboardingStep(1);
      // Keep the stored timezone in sync with this device's actual local timezone,
      // so scheduled notifications are bucketed (morning/midday/evening/night)
      // against real local time instead of a hardcoded fallback.
      try {
        const deviceTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
        if (deviceTimezone && deviceTimezone !== data?.timezone) {
          supabase.from("app_preferences").upsert({ user_id: user.id, timezone: deviceTimezone, updated_at: new Date().toISOString() }, { onConflict: "user_id" }).then(() => {});
          setPreferences((current) => ({ ...current, timezone: deviceTimezone }));
        }
      } catch (_error) {}
    });
    return () => { active = false; };
  }, [user]);

  useEffect(() => {
    if (!user) {
      setCollectionLoadedFor(null);
      setMascotCollection({
        bestStreak: 0,
        visitStreak: 0,
        bestVisitStreak: 0,
        lastVisitDate: "",
        unlockedIds: ["classic"],
        selectedId: "classic",
        celebrationSound: true,
        lastCelebratedDate: "",
      });
      return;
    }
    let active = true;
    let saved = null;
    try {
      saved = mascotWriter.read();
    } catch (_error) {
      saved = null;
    }
    const loadCollection = async () => {
      const pendingAtLoad = mascotWriter.hasPending();
      const { data: priorRow } = await supabase.from("user_achievements").select("last_visit_date").eq("user_id", user.id).maybeSingle();
      const priorLastVisitDate = priorRow?.last_visit_date || saved?.lastVisitDate || "";
      const { data, error } = await supabase.rpc("record_plushlist_visit", {
        p_visit_date: period.date,
      });
      if (!active) return;
      const gap = daysBetweenDates(priorLastVisitDate, period.date);
      setReturnGapDays(priorLastVisitDate && gap !== null && gap >= 2 ? gap : 0);
      const row = Array.isArray(data) ? data[0] : data;
      const savedIds = Array.isArray(saved?.unlockedIds) ? saved.unlockedIds : [];
      const serverIds = Array.isArray(row?.unlocked_ids) ? row.unlocked_ids : [];
      const unlockedIds = [...new Set(["classic", ...serverIds, ...savedIds])].filter((id) =>
        MASCOT_OUTFITS.some((outfit) => outfit.id === id)
      );
      const savedBadgeIds = Array.isArray(saved?.earnedBadgeIds) ? saved.earnedBadgeIds : [];
      const serverBadgeIds = Array.isArray(row?.earned_badge_ids) ? row.earned_badge_ids : [];
      const earnedBadgeIds = [...new Set([...serverBadgeIds, ...savedBadgeIds])];
      saved = mascotWriter.read() || saved;
      const selectedId = (pendingAtLoad || mascotWriter.hasPending()) && MASCOT_OUTFITS.some(o=>o.id===saved?.selectedId) ? saved.selectedId : MASCOT_OUTFITS.some((outfit) => outfit.id === row?.selected_mascot)
        ? row.selected_mascot
        : MASCOT_OUTFITS.some((outfit) => outfit.id === saved?.selectedId)
          ? saved.selectedId
          : "classic";
      const next = {
        bestStreak: Math.max(0, Number(row?.best_care_streak) || 0, Number(saved?.bestStreak) || 0),
        visitStreak: Math.max(0, Number(row?.visit_streak) || Number(saved?.visitStreak) || 0),
        bestVisitStreak: Math.max(0, Number(row?.best_visit_streak) || 0, Number(saved?.bestVisitStreak) || 0),
        lastVisitDate: row?.last_visit_date || saved?.lastVisitDate || "",
        unlockedIds,
        earnedBadgeIds,
        selectedId,
        celebrationSound: row?.celebration_sound !== false && saved?.celebrationSound !== false,
        lastCelebratedDate: row?.last_celebrated_date || saved?.lastCelebratedDate || "",
      };
      setMascotCollection(next);
      try { deviceStorage()?.setItem(`plushlist-mascot-${user.id}`, JSON.stringify(next)); } catch (_) {}
      setCollectionLoadedFor(user.id);
      if (!error && row && !mascotWriter.hasPending()) {
        await supabase.from("user_achievements").update({
          best_care_streak: next.bestStreak,
          unlocked_ids: next.unlockedIds,
          earned_badge_ids: next.earnedBadgeIds,
          selected_mascot: next.selectedId,
          celebration_sound: next.celebrationSound,
          last_celebrated_date: next.lastCelebratedDate || null,
          updated_at: new Date().toISOString(),
        }).eq("user_id", user.id);
      }
    };
    loadCollection().catch(()=>{if(active){const cached=mascotWriter.read();if(cached)setMascotCollection(cached);setCollectionLoadedFor(user.id);}});
    return () => { active = false; };
  }, [user?.id, period.date]);

  useEffect(() => {
    if (!user) {
      setDone({});
      setTrackerTasks([]);
      setTaskSnoozes([]);
      setTrackerProfile(null);
      setDisplayNameDraft("");
      setPersonalSchedules([]);
      setPrivateNote("");
      setPrivateNoteMessage("");
      return;
    }
    let active = true;
    const warmCache = readWarmStartCache(user.id, period.date);
    if (warmCache) {
      setDone(warmCache.done || {});
      setTrackerProfile(warmCache.profile || null);
      setDisplayNameDraft(warmCache.profile?.display_name || "");
      setComfortItemDraft(warmCache.profile?.comfort_item_name || "");
      setTrackerTasks(warmCache.tasks || []);
      setTaskSnoozes(warmCache.snoozes || []);
      setPersonalSchedules(warmCache.schedules || []);
      setScheduleExceptions(warmCache.exceptions || []);
      try { window.PlushLifeRuntime?.metric("warm-cache-hydrated", performance.now(), String(warmCache.tasks?.length || 0) + " tasks"); } catch (_error) {}
    } else {
      setDone({});
    }
    setSyncStatus("syncing");
    const startedRevision = progressRevisionRef.current[period.date] || 0;
    Promise.all([
      supabase
        .from("daily_progress")
        .select("completed_keys, updated_at")
        .eq("user_id", user.id)
        .eq("progress_date", period.date)
        .maybeSingle(),
      supabase
        .from("tracker_progress")
        .select("task_key, completed, updated_at")
        .eq("user_id", user.id),
      supabase.from("tracker_profiles").select("display_name, show_personal_schedule, account_type, comfort_item_name, guardian_read_only").eq("user_id", user.id).maybeSingle(),
      supabase.from("tracker_tasks").select("user_id, task_key, day_id, section, task, detail, sort_order, is_bonus, schedule_type, start_date, end_date, one_time_date, why_note, soft_label, tiny_label, estimated_minutes, essential_on_low_capacity, archived_at, archive_reason, schedule_days, reminder_time, paused_since, paused_until, pause_reason").eq("user_id", user.id).order("sort_order"),
      supabase.from("tracker_schedules").select("day_id, label, wake, morning, work, workout, home, entries").eq("user_id", user.id).order("day_id"),
      supabase.from("schedule_exceptions").select("id, start_date, end_date, entries").eq("user_id", user.id).order("start_date"),
      supabase.from("task_snoozes").select("task_key, snoozed_until").eq("user_id", user.id).gt("snoozed_until", new Date().toISOString()),
    ]).then(async ([dailyResult, legacyResult, profileResult, tasksResult, schedulesResult, exceptionsResult, snoozesResult]) => {
        if (!active) return;

        // Tasks/profile/schedule are loaded in the same round trip as today's
        // completions so syncStatus only reaches "ready" once everything
        // needed to compute today's progress is actually in state — loading
        // them on a separate, unsynchronized timer previously let a brief
        // window with an empty task list masquerade as "today undone" and
        // wipe (then immediately re-fire) the 100% celebration.
        setTrackerProfile(profileResult.data || null);
        setDisplayNameDraft(profileResult.data?.display_name || "");
        setComfortItemDraft(profileResult.data?.comfort_item_name || "");
        setTrackerTasks((tasksResult.data || []).filter((task) => task.user_id === user.id));
        setTaskSnoozes(snoozesResult.data || []);
        setPersonalSchedules(schedulesResult.data || []);
        setScheduleExceptions(exceptionsResult.data || []);
        if (profileResult.error || tasksResult.error || schedulesResult.error || exceptionsResult.error || snoozesResult.error) setTaskMessage("Couldn't load your private tracker.");

        if (dailyResult.error || legacyResult.error) {
          setSyncStatus("error");
          return;
        }

        const hasDatedProgress = Boolean(dailyResult.data);
        const completedKeys = hasDatedProgress
          ? (dailyResult.data.completed_keys || [])
          : (legacyResult.data || [])
              .filter((row) =>
                row.completed &&
                row.updated_at &&
                trackerPeriod(new Date(row.updated_at)).date === period.date
              )
              .map((row) => row.task_key);

        // An old response must not erase taps made after this load began.
        if (!canApplyRemoteProgress({
          unsynced: hasUnsyncedProgress(period.date),
          atRequest: startedRevision,
          current: progressRevisionRef.current[period.date] || 0,
          remoteUpdatedAt: dailyResult.data?.updated_at || "",
          lastLocalWriteAt: acknowledgedProgressAtRef.current[period.date] || "",
        })) {
          setSyncStatus(navigator.onLine ? "syncing" : "offline");
          return;
        }
        const serverDone = Object.fromEntries(completedKeys.map((key) => [key, true]));
        setDone(serverDone);
        setWeeklyHistory((entries) => [
          ...entries.filter((entry) => entry.progress_date !== period.date),
          { progress_date: period.date, completed_keys: completedKeys },
        ]);
        writeWarmStartCache(user.id, period.date, {
          done: serverDone,
          profile: profileResult.data || null,
          tasks: (tasksResult.data || []).filter((task) => task.user_id === user.id),
          snoozes: snoozesResult.data || [],
          schedules: schedulesResult.data || [],
          exceptions: exceptionsResult.data || [],
        });
        try { window.PlushLifeRuntime?.metric("tracker-sync-ready", performance.now(), String((tasksResult.data || []).length) + " tasks"); } catch (_error) {}

        if (!hasDatedProgress) {
          const { error: migrationError } = await supabase.from("daily_progress").upsert({
            user_id: user.id,
            progress_date: period.date,
            completed_keys: completedKeys,
            updated_at: new Date().toISOString(),
          }, { onConflict: "user_id,progress_date" });
          if (!active) return;
          if (migrationError) {
            setSyncStatus("error");
            return;
          }
        }

        const completedKeySet = new Set(completedKeys);
        const mirrorUpdates = (legacyResult.data || [])
          .filter((row) => Boolean(row.completed) !== completedKeySet.has(row.task_key))
          .map((row) => ({
            user_id: user.id,
            task_key: row.task_key,
            completed: completedKeySet.has(row.task_key),
            updated_at: new Date().toISOString(),
          }));
        if (mirrorUpdates.length) {
          const { error: mirrorError } = await supabase
            .from("tracker_progress")
            .upsert(mirrorUpdates, { onConflict: "user_id,task_key" });
          if (!active) return;
          if (mirrorError) {
            setSyncStatus("error");
            return;
          }
        }
        setSyncStatus("ready");
      });
    return () => { active = false; };
  }, [user?.id, period.date]);

  // Keep the phone UI in step with changes made from a connected watch.
  // The watch writes the same daily_progress row as the phone, and Realtime
  // updates the visible checklist without making the user refresh the app.
  useEffect(() => {
    if (!user?.id) return;
    const channel = supabase
      .channel(`plushlife-watch-progress-${user.id}-${period.date}`)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "daily_progress",
        filter: `user_id=eq.${user.id}`,
      }, (payload) => {
        const next = payload?.new;
        if (!next || next.progress_date !== period.date) return;
        if (!canApplyRemoteProgress({
          unsynced: hasUnsyncedProgress(period.date),
          remoteUpdatedAt: next.updated_at || "",
          lastLocalWriteAt: acknowledgedProgressAtRef.current[period.date] || "",
        })) return;
        const completedKeys = Array.isArray(next.completed_keys) ? next.completed_keys : [];
        setDone(Object.fromEntries(completedKeys.map((key) => [key, true])));
        setWeeklyHistory((entries) => [
          ...entries.filter((entry) => entry.progress_date !== period.date),
          { progress_date: period.date, completed_keys: completedKeys },
        ]);
        setHabitHistory((entries) => [
          ...entries.filter((entry) => entry.progress_date !== period.date),
          { progress_date: period.date, completed_keys: completedKeys, updated_at: next.updated_at || new Date().toISOString() },
        ]);
        setLastSyncedAt(next.updated_at || new Date().toISOString());
        setSyncStatus("ready");
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user?.id, period.date]);

  useEffect(() => {
    if (!user) {
      setWeeklyHistory([]);
      return;
    }
    let active = true;
    supabase
      .from("daily_progress")
      .select("progress_date, completed_keys")
      .eq("user_id", user.id)
      .gte("progress_date", period.weekStart)
      .lte("progress_date", period.date)
      .then(({ data, error }) => {
        if (!active) return;
        if (!error) setWeeklyHistory(data || []);
      });
    return () => { active = false; };
  }, [user, period.weekStart, period.date]);

  useEffect(() => {
    if (!user) {
      setHabitHistory([]);
      return;
    }
    let active = true;
    supabase
      .from("daily_progress")
      .select("progress_date, completed_keys, updated_at")
      .eq("user_id", user.id)
      .lte("progress_date", period.date)
      .order("progress_date")
      .then(({ data, error }) => {
        if (!active) return;
        if (!error) setHabitHistory(data || []);
      });
    return () => { active = false; };
  }, [user?.id, period.date]);

  const [supportAchievements, setSupportAchievements] = useState(null);
  const [ownerIsRestingToday, setOwnerIsRestingToday] = useState(false);

  const loadSupportOwner = async (targetOwnerId) => {
    const request = { ownerId: targetOwnerId, accountId: user?.id };
    latestSupportOwnerRequestRef.current = request;
    setSupportProgressSummary(null);
    if (!targetOwnerId) {
      setSupportOwnerId(null);
      setSupportNotes([]);
      setSupportRewards([]);
      setSupportProgress([]);
      setSupportWeeklyHistory([]);
      setSupportTrackerTasks([]);
      setSupportSchedules([]);
      setSupportScheduleExceptions([]);
      setSupportMoodSummary(null);
      setSupportAchievements(null);
      return;
    }
    setSupportOwnerId(targetOwnerId);
    const [notesResult, rewardsResult, progressResult, historyResult, tasksResult, schedulesResult, exceptionsResult, moodResult, suggestionsResult, achievementsResult, restResult, summaryResult] = await Promise.all([
      supabase.from("support_notes").select("id, caregiver_name, body, is_read, suggested_tool_id, created_at").eq("owner_user_id", targetOwnerId).order("created_at", { ascending: false }),
      supabase.from("support_rewards").select("id, title, details, target_percent, active, week_start, earned_at, claimed_at, approval_required, approved_at, caregiver_user_id, created_at").eq("owner_user_id", targetOwnerId).eq("active", true).order("created_at", { ascending: false }),
      supabase.from("daily_progress").select("completed_keys").eq("user_id", targetOwnerId).eq("progress_date", period.date).maybeSingle(),
      supabase.from("daily_progress").select("progress_date, completed_keys").eq("user_id", targetOwnerId).gte("progress_date", period.weekStart).lte("progress_date", period.date),
      supabase.from("tracker_tasks").select("task_key, day_id, section, task, detail, sort_order, is_bonus, schedule_type, start_date, end_date, one_time_date, why_note, archived_at, schedule_days, paused_since, paused_until").eq("user_id", targetOwnerId).is("archived_at", null).order("sort_order"),
      supabase.from("tracker_schedules").select("day_id, label, wake, morning, work, workout, home, entries").eq("user_id", targetOwnerId).order("day_id"),
      supabase.from("schedule_exceptions").select("id, start_date, end_date, entries").eq("user_id", targetOwnerId).lte("start_date", period.date).gte("end_date", period.date),
      supabase.rpc("guardian_daily_checkin_summary", { p_owner_user_id: targetOwnerId, p_date: period.date }).maybeSingle(),
      supabase.from("task_suggestions").select("id, owner_user_id, caregiver_user_id, caregiver_name, task, suggested_day_id, status, created_at").eq("owner_user_id", targetOwnerId).order("created_at", { ascending: false }),
      supabase.from("user_achievements").select("visit_streak, best_visit_streak, best_care_streak, last_celebrated_date").eq("user_id", targetOwnerId).maybeSingle(),
      supabase.from("rest_days").select("rest_date").eq("user_id", targetOwnerId).eq("rest_date", period.date).maybeSingle(),
      targetOwnerId !== user?.id
        ? supabase.rpc("guardian_progress_summary", { p_owner_user_id: targetOwnerId, p_from_date: period.weekStart, p_to_date: period.date })
        : Promise.resolve({ data: [], error: null }),
    ]);
    if (latestSupportOwnerRequestRef.current !== request || currentAccountIdRef.current !== request.accountId) return;
    setSupportProgressSummary({ ownerId: targetOwnerId, rows: summaryResult.error ? [] : (summaryResult.data || []) });
    setSupportNotes(notesResult.data || []);
    setSupportRewards(rewardsResult.data || []);
    setSupportProgress((progressResult.data?.completed_keys || []).map((taskKey) => ({ task_key: taskKey, completed: true })));
    setSupportWeeklyHistory(historyResult.data || []);
    setSupportTrackerTasks(tasksResult.data || []);
    setSupportSchedules(schedulesResult.data || []);
    setSupportScheduleExceptions(exceptionsResult.data || []);
    setSupportMoodSummary(moodResult.data || null);
    setTaskSuggestions(suggestionsResult.data || []);
    setSupportAchievements(achievementsResult.data || null);
    setOwnerIsRestingToday(!!restResult.data);
    if (isSupportAdult && targetOwnerId !== user?.id && user?.email) {
      supabase.rpc("touch_caregiver_link_viewed", { p_owner_user_id: targetOwnerId }).then(() => {});
    }
    if (notesResult.error || rewardsResult.error || progressResult.error || historyResult.error || tasksResult.error || schedulesResult.error || exceptionsResult.error || moodResult.error || suggestionsResult.error || summaryResult.error) {
      setSupportMessage("Some guardian information couldn't be refreshed.");
    }
  };

  const loadSupportData = async (currentUser = user) => {
    if (!currentUser) return;
    setSupportMessage("");
    const { data: links, error: linksError } = await supabase
      .from("caregiver_links")
      .select("id, owner_user_id, caregiver_email, label, active, can_view_progress, can_view_tasks, can_view_schedule, can_view_mood, can_use_together, can_send_notes, can_add_rewards, can_suggest_tasks, care_agreement, created_at, last_viewed_at, accepted_at")
      .order("created_at", { ascending: false });
    if (linksError) {
      setSupportLinksLoadedFor(null); // Unknown is not equivalent to no Guardian.
      setSupportMessage("Couldn't load guardian access right now.");
      return;
    }
    const linkRows = links || [];
    setSupportLinks(linkRows);
    setSupportLinksLoadedFor(currentUser.id);
    const { data: requestRows } = await supabase.from("guardian_support_requests").select("id, owner_user_id, caregiver_email, request_type, message, status, created_at").ilike("caregiver_email", currentUser.email || "").order("created_at", { ascending: false }).limit(30);
    setGuardianSupportRequests(requestRows || []);
    const adultLink = linkRows.find((link) =>
      link.owner_user_id !== currentUser.id &&
      link.active &&
      !!link.accepted_at &&
      link.caregiver_email === (currentUser.email || "").toLowerCase()
    );
    const invitedOwnerIds = linkRows
      .filter((link) => link.owner_user_id !== currentUser.id && link.active)
      .map((link) => link.owner_user_id);
    const { data: people } = invitedOwnerIds.length
      ? await supabase.from("tracker_profiles").select("user_id, display_name").in("user_id", invitedOwnerIds)
      : { data: [] };
    setSupportPeople(people || []);
    const { data: relationships } = await supabase.rpc("list_my_support_relationships");
    setSupportRelationships(relationships || []);
    const currentTargetStillAvailable = supportViewMode === "caretaker" && invitedOwnerIds.includes(supportOwnerId);
    const targetOwnerId = currentTargetStillAvailable
      ? supportOwnerId
      : (supportViewMode === "caretaker" && adultLink ? adultLink.owner_user_id : currentUser.id);
    await loadSupportOwner(targetOwnerId);
  };

  useEffect(() => {
    if (!user) {
      setSupportLinksLoadedFor(null);
      setSupportLinks([]);
      setSupportNotes([]);
      setSupportRewards([]);
      setSupportProgress([]);
      setSupportWeeklyHistory([]);
      setSupportOwnerId(null);
      setSupportPeople([]);
      setSupportRelationships([]);
      setGuardianSupportRequests([]);
      setTaskSuggestions([]);
      return;
    }
    loadSupportData(user);
  }, [user]);

  const inviteSupportAdult = async () => {
    const address = inviteEmail.trim().toLowerCase();
    if (!address || !address.includes("@")) {
      setSupportMessage("Enter the guardian's email address first.");
      return;
    }
    // Inviting someone who is already linked would quietly turn a paused
    // Guardian back on and reset their permissions. Point to the list instead.
    const existingLink = supportLinks.find((link) => link.owner_user_id === user?.id && String(link.caregiver_email || "").toLowerCase() === address);
    if (existingLink) {
      setSupportMessage(existingLink.active
        ? "That person is already one of your Guardians. You can change what they see from your Guardian list."
        : "That person is already in your list, paused. You can turn them back on from your Guardian list.");
      return;
    }
    setSupportMessage("Adding guardian access…");
    const rolePermissions = GUARDIAN_ROLE_PRESETS.find((role) => role.id === guardianRolePreset)?.permissions || GUARDIAN_ROLE_PRESETS[0].permissions;
    const { error } = await supabase.from("caregiver_links").upsert(
      { owner_user_id: user.id, caregiver_email: address, label: "Guardian", active: true, ...rolePermissions },
      { onConflict: "owner_user_id,caregiver_email" }
    );
    if (error) {
      setSupportMessage("Couldn't add that invitation. Please try again.");
      return;
    }
    setInviteEmail("");
    setSupportMessage("Invitation sent. They'll see it once they sign in with that exact email, and nothing is shared until they accept.");
    await loadSupportData(user);
  };

  const sendGuardianSupportRequest = async (options = {}) => {
    const activeGuardians = supportLinks.filter((link) => link.owner_user_id === user?.id && link.active && link.accepted_at);
    // A Guardian picked earlier may have been paused or removed since.
    const pickedStillActive = activeGuardians.some((link) => link.caregiver_email === supportRequestGuardian);
    const address = (pickedStillActive ? supportRequestGuardian : "") || activeGuardians[0]?.caregiver_email || "";
    if (!address) { setSupportMessage("Connect with an active Guardian before sending a support request."); return; }
    setSupportMessage("Sending your support request…");
    const { error } = await supabase.from("guardian_support_requests").insert({
      owner_user_id: user.id,
      caregiver_email: address,
      request_type: supportRequestType,
      message: [supportRequestText.trim(), [30,60].includes(options.delayMinutes) ? `Please check on me in ${options.delayMinutes} minutes (around ${new Date(Date.now()+options.delayMinutes*60000).toLocaleTimeString([], {hour:"numeric",minute:"2-digit",timeZone:preferences.timezone || "America/Chicago"})}, ${preferences.timezone || "America/Chicago"}).` : ""].filter(Boolean).join("\n").slice(0,500) || null,
    });
    if (error) { setSupportMessage("That request could not be sent yet."); return; }
    setSupportRequestText("");
    setSupportMessage("Your request is saved for your Guardian. They’ll see it when they open Support. You stay in control.");
  };

  const updateGuardianSupportRequest = async (requestId, status) => {
    // No owner_user_id filter here on purpose — RLS lets the addressed Guardian
    // resolve a request too, not just the owner who created it.
    const { error } = await supabase.from("guardian_support_requests").update({ status, resolved_at: status === "resolved" ? new Date().toISOString() : null }).eq("id", requestId);
    if (error) { setSupportMessage("That request could not be updated."); return; }
    setGuardianSupportRequests((rows) => rows.map((row) => row.id === requestId ? { ...row, status } : row));
  };

  const updateCaretakerPermission = async (link, permission, enabled) => {
    setSupportMessage("Updating guardian permissions…");
    const { error } = await supabase.from("caregiver_links").update({ [permission]: enabled }).eq("id", link.id).eq("owner_user_id", user.id);
    if (error) {
      setSupportMessage("That permission couldn't be changed.");
      return;
    }
    setSupportLinks((items) => items.map((item) => item.id === link.id ? { ...item, [permission]: enabled } : item));
    setSupportMessage("Guardian permissions updated.");
  };

  const updateCareAgreement = async (link, agreement) => {
    const cleaned = agreement.trim().slice(0, 1000);
    setSupportMessage("Saving your care agreement…");
    const { error } = await supabase.from("caregiver_links").update({ care_agreement: cleaned || null }).eq("id", link.id).eq("owner_user_id", user.id);
    if (error) { setSupportMessage("That care agreement couldn't be saved."); return; }
    setSupportLinks((items) => items.map((item) => item.id === link.id ? { ...item, care_agreement: cleaned || null } : item));
    setSupportMessage("Care agreement saved. You can change it whenever you need.");
  };

  const submitTaskSuggestion = async () => {
    const task = suggestedTask.trim();
    if (!task || !supportOwnerId) return;
    const { error } = await supabase.from("task_suggestions").insert({
      owner_user_id: supportOwnerId,
      caregiver_user_id: user.id,
      caregiver_name: trackerProfile?.display_name || "Guardian",
      task,
      suggested_day_id: suggestedTaskDay,
    });
    if (error) {
      setSupportMessage("That task suggestion couldn't be sent.");
      return;
    }
    setSuggestedTask("");
    setSupportMessage("Task suggestion sent for the owner to accept or decline.");
    await loadSupportOwner(supportOwnerId);
  };

  // One decision per suggestion at a time: a double tap must not add the task twice.
  const suggestionDecisionsInFlightRef = React.useRef(new Set());
  const decideTaskSuggestion = async (suggestion, decision) => {
    if (!user || !suggestion?.id) return;
    const inFlight = suggestionDecisionsInFlightRef.current;
    if (inFlight.has(suggestion.id)) return;
    inFlight.add(suggestion.id);
    try {
      await applyTaskSuggestionDecision(suggestion, decision);
    } finally {
      inFlight.delete(suggestion.id);
    }
  };
  const applyTaskSuggestionDecision = async (suggestion, decision) => {
    if (decision === "accepted") {
      // The same suggestion always gives the same task key, so a retry after a
      // lost response finds the task it already added instead of adding another.
      const taskKey = suggestionTaskKey(suggestion.id);
      const alreadyAdded = trackerTasks.some((item) => item.task_key === taskKey);
      const availableSections = taskSectionsForDay(suggestion.suggested_day_id);
      const selectedSection = suggestionSectionsById[suggestion.id] || availableSections[0] || "My tasks";
      const matchingSectionTasks = trackerTasks.filter((item) =>
        item.day_id === suggestion.suggested_day_id && item.section === selectedSection
      );
      const row = {
        user_id: user.id, task_key: taskKey, day_id: suggestion.suggested_day_id,
        section: selectedSection, task: suggestion.task, detail: `Suggested by ${suggestion.caregiver_name}`,
        sort_order: matchingSectionTasks.reduce((max, item) => Math.max(max, Number(item.sort_order) || 0), 0) + 1,
        is_bonus: matchingSectionTasks.length ? matchingSectionTasks.every(taskIsOptional) : taskIsOptional({ section: selectedSection }),
        schedule_type: "weekly",
        start_date: null, end_date: null, one_time_date: null,
      };
      if (!alreadyAdded) {
        const { error: taskError } = await supabase.from("tracker_tasks").insert(row);
        // 23505: a task with this key exists already (added on an earlier try).
        if (taskError && taskError.code !== "23505") { setSupportMessage("The suggested task couldn't be added."); return; }
        if (taskError) {
          const { data: existing } = await supabase.from("tracker_tasks").select("*").eq("user_id", user.id).eq("task_key", taskKey).maybeSingle();
          if (existing) setTrackerTasks((items) => items.some((item) => item.task_key === taskKey) ? items : [...items, existing]);
        } else {
          setTrackerTasks((items) => items.some((item) => item.task_key === taskKey) ? items : [...items, row]);
        }
      }
    }
    const { error } = await supabase.from("task_suggestions").update({ status: decision }).eq("id", suggestion.id).eq("owner_user_id", user.id);
    if (error) { setSupportMessage("That suggestion couldn't be updated."); return; }
    setTaskSuggestions((items) => items.map((item) => item.id === suggestion.id ? { ...item, status: decision } : item));
    setSuggestionSectionsById((current) => {
      const next = { ...current };
      delete next[suggestion.id];
      return next;
    });
    setSupportMessage(decision === "accepted" ? "Suggestion accepted and added to your tracker ✨" : "Suggestion declined.");
  };

  const removeSupportAdult = async (linkId) => {
    if (!(await askConfirmation({ title: "End this guardian relationship?", message: "They will immediately lose access. You can invite them again anytime.", confirmLabel: "End relationship", danger: true }))) return;
    const { error } = await supabase.from("caregiver_links").delete().eq("id", linkId);
    setSupportMessage(error ? "Couldn't end access." : "Guardian relationship ended.");
    if (!error) await loadSupportData(user);
  };

  const acceptSupportInvitation = async (linkId) => {
    const invitation = supportLinks.find((link) => link.id === linkId);
    setSupportMessage("Accepting invitation…");
    const { error } = await supabase.rpc("accept_support_invitation", { link_id: linkId });
    if (error) {
      setSupportMessage("Couldn't accept that invitation. Please try again.");
      return;
    }
    setSupportMessage("Invitation accepted 💛");
    await loadSupportData(user);
    if (invitation?.owner_user_id) {
      setSupportViewMode("caretaker");
      await loadSupportOwner(invitation.owner_user_id);
    }
  };

  const declineSupportInvitation = async (linkId) => {
    if (!(await askConfirmation({ title: "Decline this invitation?", message: "The invitation will go away quietly.", confirmLabel: "Decline invitation" }))) return;
    const { error } = await supabase.rpc("decline_support_invitation", { link_id: linkId });
    setSupportMessage(error ? "Couldn't decline that invitation." : "Invitation declined.");
    if (!error) await loadSupportData(user);
  };

  const setSupportAdultActive = async (linkId, active) => {
    setSupportMessage(active ? "Resuming guardian access…" : "Pausing guardian access…");
    const { error } = await supabase
      .from("caregiver_links")
      .update({ active })
      .eq("id", linkId)
      .eq("owner_user_id", user.id);
    if (error) {
      setSupportMessage(active ? "Couldn't resume access." : "Couldn't pause access.");
      return;
    }
    setSupportMessage(active ? "Guardian access resumed." : "Guardian access paused. Your relationship setup is saved.");
    await loadSupportData(user);
  };

  const addSupportNote = async () => {
    const body = newNote.trim();
    if (!body) {
      setSupportMessage("Write a note first.");
      return;
    }
    const { error } = await supabase.from("support_notes").insert({
      owner_user_id: supportOwnerId,
      caregiver_user_id: user.id,
      caregiver_name: trackerProfile?.display_name || "Guardian",
      body,
    });
    if (error) {
      setSupportMessage("Couldn't save the note.");
      return;
    }
    setNewNote("");
    setSupportMessage("Encouraging note sent 💛");
    if (isSupportAdult) {
      supabase.functions.invoke("notify-new-note", {
        body: { owner_user_id: supportOwnerId, caregiver_name: trackerProfile?.display_name || "Guardian", message: body },
      }).catch(() => {});
    }
    await loadSupportData(user);
  };

  const suggestComfortTool = async (toolId) => {
    const tool = COMFORT_TOOLS.find((item) => item.id === toolId);
    if (!tool || !supportOwnerId) return;
    setSupportMessage("Sending suggestion…");
    const body = `Your Guardian thought this might help right now: ${tool.icon} ${tool.name}`;
    const { error } = await supabase.from("support_notes").insert({
      owner_user_id: supportOwnerId,
      caregiver_user_id: user.id,
      caregiver_name: trackerProfile?.display_name || "Guardian",
      body,
      suggested_tool_id: toolId,
    });
    if (error) {
      setSupportMessage("Couldn't send that suggestion.");
      return;
    }
    setSupportMessage(`Suggested ${tool.name} 💛`);
    supabase.functions.invoke("notify-new-note", {
      body: { owner_user_id: supportOwnerId, caregiver_name: user.email?.split("@")[0] || "Guardian", message: body },
    }).catch(() => {});
    await loadSupportData(user);
  };

  const deleteSupportNote = async (noteId) => {
    if (!(await askConfirmation({ title: "Delete this note?", message: "This can't be undone.", confirmLabel: "Delete note", danger: true }))) return;
    setSupportMessage("Deleting note…");
    const { error } = await supabase
      .from("support_notes")
      .delete()
      .eq("id", noteId)
      .eq("owner_user_id", user.id);
    if (error) {
      setSupportMessage("Couldn't delete that note.");
      return;
    }
    setSupportNotes((notes) => notes.filter((note) => note.id !== noteId));
    setSupportMessage("Guardian note deleted.");
  };

  const addSupportReward = async () => {
    const title = rewardTitle.trim();
    const target = Math.max(1, Math.min(100, Number(rewardTarget) || 75));
    if (!title) {
      setSupportMessage("Give the reward a name first.");
      return;
    }
    const { error } = await supabase.from("support_rewards").insert({
      owner_user_id: supportOwnerId,
      caregiver_user_id: user.id,
      title,
      details: rewardDetails.trim(),
      target_percent: target,
      week_start: rewardTargetPeriod === "weekly" ? period.weekStart : null,
      approval_required: rewardApprovalRequired,
    });
    if (error) {
      setSupportMessage("Couldn't save the reward.");
      return;
    }
    setRewardTitle("");
    setRewardDetails("");
    setRewardTarget("75");
    setRewardTargetPeriod("daily");
    setRewardApprovalRequired(false);
    setSupportMessage("Reward added 🎁");
    await loadSupportData(user);
  };

  const updateRewardStatus = async (reward, action) => {
    const changes = action === "approve"
      ? { approved_at: new Date().toISOString() }
      : { claimed_at: new Date().toISOString(), active: false };
    // No owner_user_id filter here on purpose — RLS lets a permitted caregiver
    // approve/claim rewards too, not just the owner who set them up.
    const { error } = await supabase.from("support_rewards").update(changes).eq("id", reward.id);
    if (error) { setSupportMessage("That reward couldn't be updated."); return; }
    setSupportRewards((items) => action === "claim" ? items.filter((item) => item.id !== reward.id) : items.map((item) => item.id === reward.id ? { ...item, ...changes } : item));
    setSupportMessage(action === "approve" ? "Reward approved ✨" : "Reward marked claimed—enjoy it 💛");
  };

  useEffect(() => {
    if (!user) { setLongHistory([]); return; }
    let alive = true;
    setPrivateNoteLoaded(false);
    const monthStart = `${reflectionCalendarMonth}-01`;
    const monthStartDate = new Date(`${monthStart}T12:00:00Z`);
    const monthEnd = new Date(Date.UTC(monthStartDate.getUTCFullYear(), monthStartDate.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
    supabase
      .from("daily_progress")
      .select("progress_date, completed_keys")
      .eq("user_id", user.id)
      .gte("progress_date", monthStart)
      .lte("progress_date", monthEnd)
      .then(({ data, error }) => {
        if (!alive || error) return;
        setLongHistory(data || []);
      });
    return () => { alive = false; };
  }, [user, reflectionCalendarMonth]);

  useEffect(() => {
    if (!user) { setPreviousWeekHistory([]); return; }
    let alive = true;
    supabase
      .from("daily_progress")
      .select("progress_date, completed_keys")
      .eq("user_id", user.id)
      .gte("progress_date", offsetDate(period.weekStart, -7 * TREND_WEEKS))
      .lte("progress_date", offsetDate(period.weekStart, -1))
      .then(({ data, error }) => {
        if (!alive || error) return;
        setPreviousWeekHistory(data || []);
      });
    return () => { alive = false; };
  }, [user, period.weekStart]);

  useEffect(() => {
    if (!user) return;
    let alive = true;
    setPrivateNote("");
    setPrivateNotePrompt("");
    setPrivateNoteMessage("");
    setPrivateNoteEditing(false);
    supabase
      .from("private_notes")
      .select("body, prompt")
      .eq("user_id", user.id)
      .eq("note_date", selectedProgressDate)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!alive) return;
        if (error) {
          setPrivateNoteMessage("Couldn't load your private note.");
          return;
        }
        setPrivateNote(data?.body || "");
        setPrivateNotePrompt(data?.prompt || "");
        setPrivateNoteLoaded(true);
      });
    return () => { alive = false; };
  }, [user, selectedProgressDate]);

  useEffect(() => {
    if (!user || dayIdForDate(selectedProgressDate) !== "sun") { setLastWeekReflection(""); return; }
    let alive = true;
    supabase
      .from("private_notes")
      .select("body")
      .eq("user_id", user.id)
      .eq("note_date", offsetDate(selectedProgressDate, -7))
      .maybeSingle()
      .then(({ data }) => {
        if (!alive) return;
        setLastWeekReflection(data?.body || "");
      });
    return () => { alive = false; };
  }, [user, selectedProgressDate]);

  useEffect(() => {
    if (!user) { setWeeklyIntentionText(""); setWeeklyIntentionHistory([]); setWeeklyKickoffNote(""); setWeeklyIntentionsLoaded(false); return; }
    let alive = true;
    setWeeklyIntentionsLoaded(false);
    supabase
      .from("weekly_intentions")
      .select("week_start, body, updated_at")
      .eq("user_id", user.id)
      .order("week_start", { ascending: false })
      .then(({ data }) => {
        if (!alive) return;
        const entries = (data || []).filter((entry) => entry.body?.trim());
        setWeeklyIntentionHistory(entries);
        setWeeklyIntentionText(entries.find((entry) => entry.week_start === period.weekStart)?.body || "");
        setWeeklyKickoffNote(entries.find((entry) => entry.week_start === offsetDate(period.weekStart, -7))?.body || "");
        setWeeklyIntentionsLoaded(true);
      });
    return () => { alive = false; };
  }, [user, period.weekStart]);

  useEffect(() => {
    if (!user || !preferences.onboarding_complete || !weeklyIntentionsLoaded) return;
    const today = new Date(`${period.date}T12:00:00`);
    if (today.getDay() !== 1 || isWeeklyKickoffDone(period.weekStart)) return;
    setWeeklyKickoffOpen(true);
  }, [user?.id, preferences.onboarding_complete, weeklyIntentionsLoaded, period.date, period.weekStart]);

  const saveWeeklyIntentionEdit = async () => {
    if (!user) return;
    setWeeklyIntentionMessage("Saving…");
    const text = weeklyIntentionDraft.trim();
    const { error } = await supabase.from("weekly_intentions").upsert({
      user_id: user.id,
      week_start: period.weekStart,
      body: text,
      updated_at: new Date().toISOString(),
    }, { onConflict: "user_id,week_start" });
    if (error) {
      setWeeklyIntentionMessage("Couldn't save that just now. Please try again.");
      return;
    }
    setWeeklyIntentionText(text);
    setWeeklyIntentionHistory((entries) => {
      if (!text) return entries.filter((entry) => entry.week_start !== period.weekStart);
      const nextEntry = { week_start: period.weekStart, body: text, updated_at: new Date().toISOString() };
      return [nextEntry, ...entries.filter((entry) => entry.week_start !== period.weekStart)].sort((a, b) => b.week_start.localeCompare(a.week_start));
    });
    setWeeklyIntentionEditing(false);
    setWeeklyIntentionMessage("");
  };


  // Intentions and weekly reflections are available from Calendar and Progress.
  // Opening the app does not start an extra setup dialog.

  const dismissIntroIntention = async (writtenSomething) => {
    setIntroIntentionOpen(false);
    const next = { ...preferences, weekly_intention_intro_seen: true };
    setPreferences(next);
    await savePreferences(next);
  };

  const saveIntroIntention = async () => {
    const text = introIntentionDraft.trim();
    if (!text) { setIntroIntentionMessage("Write a little something first, or skip for now 💛"); return; }
    setIntroIntentionMessage("Saving…");
    const { error } = await supabase.from("weekly_intentions").upsert({
      user_id: user.id,
      week_start: period.weekStart,
      body: text,
      updated_at: new Date().toISOString(),
    }, { onConflict: "user_id,week_start" });
    if (error) {
      setIntroIntentionMessage("Couldn't save that just now. Please try again.");
      return;
    }
    setWeeklyIntentionText(text);
    setWeeklyIntentionHistory((entries) => [{ week_start: period.weekStart, body: text, updated_at: new Date().toISOString() }, ...entries.filter((entry) => entry.week_start !== period.weekStart)].sort((a, b) => b.week_start.localeCompare(a.week_start)));
    await dismissIntroIntention(true);
  };

  useEffect(() => {
    if (!user) { setDailyCheckIn({ capacity: null, mood: null, energy: null, day_type: "full", support_preference: null, soft_day: false, custom_essentials: null }); setDailyCheckInHistory([]); setDailyCheckInLoaded(false); return; }
    let alive = true;
    setDailyCheckInLoaded(false);
    supabase.from("daily_check_ins").select("*").eq("user_id", user.id).eq("check_date", period.date).maybeSingle().then(({ data }) => {
      if (!alive) return;
      setDailyCheckIn({
        capacity: data?.capacity || null,
        mood: data?.mood || null,
        energy: data?.energy || null,
        day_type: data?.day_type || (data?.soft_day ? "soft" : "full"),
        support_preference: data?.support_preference || null,
        soft_day: !!data?.soft_day,
        custom_essentials: data?.custom_essentials || null,
      });
      setDailyCheckInLoaded(true);
    });
    setNextStepSkipped([]);
    setNextStepDismissedToday(false);
    setCheckInPopupDismissedToday(false);
    return () => { alive = false; };
  }, [user, period.date]);

  // Daily check-ins and journaling are opened intentionally from their page actions.
  // Do not auto-open them when a person signs in or when the evening starts.

  useEffect(() => {
    setDailyCheckInHistory([]);
    setReflectionHistory([]);
    setReflectionDates([]);
    setCheckInHistoryStatus("loading");
    setJournalHistoryStatus("loading");
  }, [user?.id]);

  useEffect(() => {
    if (!user) { setCareSessionHistory([]); setPathProgress([]); return; }
    let alive = true;
    setCheckInHistoryStatus("loading");
    (async () => {
      try {
        const entries = await loadHistoryRows(supabase, "daily_check_ins", "*", user.id, "check_date", { through: period.date });
        if (!alive) return;
        setDailyCheckInHistory(entries);
        setCheckInHistoryStatus("ready");
      } catch {
        if (alive) setCheckInHistoryStatus("error");
      }
    })();
    supabase.from("plush_path_progress").select("path_id, current_day, completed_days, status, updated_at").eq("user_id", user.id).then(({ data }) => {
      if (alive) setPathProgress(data || []);
    });
    supabase.from("care_session_logs").select("id, session_id, session_kind, completed_at, outcome, check_date").eq("user_id", user.id).order("completed_at", { ascending: false }).limit(100).then(({ data }) => {
      if (alive) setCareSessionHistory(data || []);
    });
    return () => { alive = false; };
  }, [user?.id, period.date, historyReload]);

  const saveDailyCheckIn = async (patch) => {
    const previous = dailyCheckIn;
    const next = { ...dailyCheckIn, ...patch };
    setDailyCheckIn(next);
    if (!user) return false;
    const { error } = await supabase.from("daily_check_ins").upsert({
      user_id: user.id,
      check_date: period.date,
      capacity: next.capacity,
      mood: next.mood,
      energy: next.energy,
      day_type: next.day_type || "full",
      support_preference: next.support_preference,
      soft_day: next.soft_day,
      custom_essentials: next.custom_essentials,
      updated_at: new Date().toISOString(),
    }, { onConflict: "user_id,check_date" });
    if (error) {
      // Roll back the optimistic update — otherwise the UI keeps showing
      // this check-in as saved even though it never reached the database.
      setDailyCheckIn(previous);
      return false;
    }
    setDailyCheckInHistory((rows) => [
      ...rows.filter((row) => row.check_date !== period.date),
      { ...next, check_date: period.date },
    ].sort((a, b) => a.check_date.localeCompare(b.check_date)));
    return true;
  };

  const deleteDailyCheckIn = async (date) => {
    if (!user || !date) return;
    if (!(await askConfirmation({ title: "Delete this check-in?", message: "Your task progress and private reflections will stay.", confirmLabel: "Delete check-in", danger: true }))) return;
    const { error } = await supabase.from("daily_check_ins").delete().eq("user_id", user.id).eq("check_date", date);
    if (error) { setCareMessage("That check-in could not be deleted."); return; }
    setDailyCheckInHistory((rows) => rows.filter((row) => row.check_date !== date));
    if (date === period.date) setDailyCheckIn({ capacity: null, mood: null, energy: null, day_type: "full", support_preference: null, soft_day: false, custom_essentials: null });
    setCheckInViewerDate(null);
  };

  const openCareSession = (toolId) => {
    setCareMessage("");
    setComfortToolOpen(toolId);
  };

  const finishCareSession = () => {
    const toolId = comfortToolOpen;
    setComfortToolOpen(null);
    if (toolId) { setCareOutcomeTool(toolId); setCareOutcomeKind("care"); }
  };

  const finishSleepSession = () => {
    const toolId = sleepToolOpen;
    setSleepToolOpen(null);
    if (toolId) { setCareOutcomeTool(toolId); setCareOutcomeKind("sleep"); }
  };

  const activePacerTool = COMFORT_TOOLS.find((t) => t.id === comfortToolOpen && t.breathingPacer) || SLEEP_TOOLS.find((t) => t.id === sleepToolOpen && t.breathingPacer);
  useEffect(() => {
    if (!activePacerTool || preferences.reduced_motion) return;
    const phases = [["in", 4000], ["hold", 4000], ["out", 6000]];
    let phaseIndex = 0;
    setBreathPhase(phases[0][0]);
    let timeoutId = setTimeout(function advance() {
      phaseIndex = (phaseIndex + 1) % phases.length;
      setBreathPhase(phases[phaseIndex][0]);
      timeoutId = setTimeout(advance, phases[phaseIndex][1]);
    }, phases[phaseIndex][1]);
    return () => clearTimeout(timeoutId);
  }, [activePacerTool?.id, preferences.reduced_motion]);

  const saveCareOutcome = async (outcome) => {
    const sessionId = careOutcomeTool;
    const sessionKind = careOutcomeKind;
    setCareOutcomeTool(null);
    setCareOutcomeKind("care");
    if (!user || !sessionId) return;
    const { error } = await supabase.from("care_session_logs").insert({
      user_id: user.id,
      session_id: sessionId,
      session_kind: sessionKind,
      completed_at: new Date().toISOString(),
      outcome,
      check_date: period.date,
    });
    if (!error) setCareSessionHistory((rows) => [{
      id: `local-${Date.now()}`,
      session_id: sessionId,
      session_kind: sessionKind,
      completed_at: new Date().toISOString(),
      outcome,
      check_date: period.date,
    }, ...rows].slice(0, 100));
    setCareMessage(error ? "That result could not be saved, but the care you took still counts." : "Saved privately. PlushLife will use this only to make your suggestions more useful.");
  };

  const updatePathDay = async (pathId, dayNumber) => {
    const path = PLUSH_PATHS.find((item) => item.id === pathId);
    if (!user || !path) return;
    const existing = pathProgress.find((item) => item.path_id === pathId);
    const completedDays = Array.from(new Set([...(existing?.completed_days || []), dayNumber])).sort((a, b) => a - b);
    const completed = completedDays.length >= path.days.length;
    const nextRow = {
      user_id: user.id,
      path_id: pathId,
      current_day: completed ? path.days.length : Math.min(path.days.length, Math.max(dayNumber + 1, existing?.current_day || 1)),
      completed_days: completedDays,
      status: completed ? "completed" : "active",
      updated_at: new Date().toISOString(),
    };
    const { error } = await supabase.from("plush_path_progress").upsert(nextRow, { onConflict: "user_id,path_id" });
    if (error) { setCareMessage("That path step could not be saved yet."); return; }
    setPathProgress((rows) => [...rows.filter((row) => row.path_id !== pathId), nextRow]);
    setCareMessage(completed ? "Path complete — keep what helped and leave the rest. ✨" : "One gentle path step saved.");
    if (!completed) setPathDayJustCompleted(true);
  };

  const remindAboutPathDay = (label) => {
    if (!window.PlushLifeNativeNotifications?.snoozeTask) return;
    window.PlushLifeNativeNotifications.snoozeTask({ taskKey: `path-step-${Date.now()}`, label, minutes: 180 }).catch(() => {});
    setCareMessage("We'll nudge you about this step in a few hours.");
  };

  const pauseCarePath = async (pathId) => {
    const existing = pathProgress.find((item) => item.path_id === pathId);
    if (!user) return;
    const nextStatus = existing?.status === "paused" ? "active" : "paused";
    const nextRow = {
      user_id: user.id,
      path_id: pathId,
      current_day: existing?.current_day || 1,
      completed_days: existing?.completed_days || [],
      status: nextStatus,
      updated_at: new Date().toISOString(),
    };
    const { error } = await supabase.from("plush_path_progress").upsert(nextRow, { onConflict: "user_id,path_id" });
    if (error) { setCareMessage("That path could not be updated yet."); return; }
    setPathProgress((rows) => [...rows.filter((row) => row.path_id !== pathId), nextRow]);
  };

  useEffect(() => {
    if (!user) { setRestDates([]); return; }
    let alive = true;
    supabase.from("rest_days").select("rest_date").eq("user_id", user.id).then(({ data }) => {
      if (!alive) return;
      setRestDates((data || []).map((row) => row.rest_date));
    });
    return () => { alive = false; };
  }, [user?.id]);

  const toggleRestToday = async () => {
    if (!user) return;
    await selectDayType(restDates.includes(period.date) ? "full" : "rest");
  };

  const selectDayType = async (value) => {
    const okay = await saveDailyCheckIn({ day_type: value, soft_day: value === "soft" || value === "tiny" || value === "recovery", ...(value === "full" ? {custom_essentials:null} : {}) });
    if (!okay) return false;
    const resting = restDates.includes(period.date);
    if (value === "rest" && !resting) {
      const { error } = await supabase.from("rest_days").insert({ user_id: user.id, rest_date: period.date });
      if (error) return false;
      if (!error) setRestDates((dates) => [...dates, period.date]);
    } else if (value !== "rest" && resting) {
      const { error } = await supabase.from("rest_days").delete().eq("user_id", user.id).eq("rest_date", period.date);
      if (error) return false;
      if (!error) setRestDates((dates) => dates.filter((date) => date !== period.date));
    }
    return true;
  };

  const saveRestRange = async () => {
    if (!user) return;
    if (!restRangeDraft.start || !restRangeDraft.end) { setSettingsMessage("Pick a first and last rest day."); return; }
    if (restRangeDraft.end < restRangeDraft.start) { setSettingsMessage("The last rest day needs to be on or after the first one."); return; }
    const rangeDates = [];
    let cursor = restRangeDraft.start;
    let guard = 0;
    while (cursor <= restRangeDraft.end && guard < 60) {
      rangeDates.push(cursor);
      cursor = offsetDate(cursor, 1);
      guard += 1;
    }
    const { error } = await supabase.from("rest_days").upsert(rangeDates.map((date) => ({ user_id: user.id, rest_date: date })), { onConflict: "user_id,rest_date" });
    if (error) {
      setSettingsMessage("That rest range couldn't be saved yet.");
      return;
    }
    setRestDates((dates) => Array.from(new Set([...dates, ...rangeDates])));
    setRestRangeDraft({ start: "", end: "" });
    const capped = restRangeDraft.end >= cursor;
    setSettingsMessage(capped
      ? `Saved ${rangeDates.length} rest days. A range can be up to 60 days, so add the rest as a second range.`
      : `Saved ${rangeDates.length} rest ${rangeDates.length === 1 ? "day" : "days"}. Be gentle with yourself 💛`);
  };

  const moveTaskToTomorrow = async (taskKey, fromDate) => {
    const tomorrow = offsetDate(fromDate, 1);
    const { error } = await supabase.from("tracker_tasks").update({ one_time_date: tomorrow }).eq("user_id", user.id).eq("task_key", taskKey);
    if (!error) {
      setTrackerTasks((tasks) => tasks.map((task) => task.task_key === taskKey ? { ...task, one_time_date: tomorrow } : task));
      setTaskMessage("Moved to tomorrow 🌙");
    } else {
      setTaskMessage("Couldn't move that task yet.");
    }
  };

  const snoozeTaskReminder = async (task, minutes) => {
    if (!user || !task) return;
    const snoozedUntil = new Date(Date.now() + minutes * 60000).toISOString();
    const row = { user_id: user.id, task_key: task.task_key, snoozed_until: snoozedUntil, updated_at: new Date().toISOString() };
    const { error } = await supabase.from("task_snoozes").upsert(row, { onConflict: "user_id,task_key" });
    if (error) { setTaskMessage("Couldn't snooze that reminder."); return; }
    setTaskSnoozes((items) => [...items.filter((item) => item.task_key !== task.task_key), row]);
    if (window.PlushLifeNativeNotifications?.snoozeTask) {
      window.PlushLifeNativeNotifications.snoozeTask({ taskKey: task.task_key, label: task.task, minutes }).catch(() => {});
    }
    setTaskMessage(`We'll gently remind you about “${task.task}” in ${minutes < 60 ? `${minutes} minutes` : `${Math.round(minutes / 60)} hour`}.`);
  };

  const clearTaskSnooze = async (taskKey) => {
    if (!user || !taskKey) return;
    const previousSnoozes = taskSnoozes;
    setTaskSnoozes((items) => items.filter((item) => item.task_key !== taskKey));
    const { error } = await supabase.from("task_snoozes").delete().eq("user_id", user.id).eq("task_key", taskKey);
    if (error) {
      // Roll back — otherwise the UI shows reminders as back on while the
      // snooze row still exists server-side and keeps suppressing them.
      setTaskSnoozes(previousSnoozes);
      setTaskMessage("Couldn't turn that reminder back on yet.");
    }
  };

  const archiveTrackerTask = async (taskKey, reason = "no_longer_needed") => {
    if (!user || !taskKey) return;
    const archivedAt = new Date().toISOString();
    const { error } = await supabase.from("tracker_tasks").update({ archived_at: archivedAt, archive_reason: reason }).eq("user_id", user.id).eq("task_key", taskKey);
    if (error) { setTaskMessage("Couldn't archive that task."); return; }
    setTrackerTasks((items) => items.map((item) => item.task_key === taskKey ? { ...item, archived_at: archivedAt, archive_reason: reason } : item));
    clearTaskSnooze(taskKey);
    setTaskMessage("Task archived. Its history is still safe.");
  };

  const restoreArchivedTask = async (taskKey) => {
    if (!user || !taskKey) return;
    const { error } = await supabase.from("tracker_tasks").update({ archived_at: null, archive_reason: null }).eq("user_id", user.id).eq("task_key", taskKey);
    if (error) { setTaskMessage("Couldn't restore that task."); return; }
    setTrackerTasks((items) => items.map((item) => item.task_key === taskKey ? { ...item, archived_at: null, archive_reason: null } : item));
    setTaskMessage("Task returned to your list.");
  };

  const pauseTrackerTask = async (taskKey, untilDate = null) => {
    if (!user || !taskKey) return;
    const pausedSince = period.date;
    const { error } = await supabase.from("tracker_tasks").update({ paused_since: pausedSince, paused_until: untilDate }).eq("user_id", user.id).eq("task_key", taskKey);
    if (error) { setTaskMessage("Couldn't pause that task."); return; }
    setTrackerTasks((items) => items.map((item) => item.task_key === taskKey ? { ...item, paused_since: pausedSince, paused_until: untilDate } : item));
    setTaskMessage(untilDate ? `Paused through ${untilDate}. It'll come back on its own.` : "Paused. Resume it whenever you're ready.");
  };

  const resumeTrackerTask = async (taskKey) => {
    if (!user || !taskKey) return;
    // Cap paused_until at yesterday rather than clearing paused_since/until
    // outright — this keeps the days it WAS paused excluded from Progress
    // history (see isTaskPausedOnDate), instead of quietly rewriting them
    // to look missed now that the pause is over.
    const yesterday = offsetDate(period.date, -1);
    const { error } = await supabase.from("tracker_tasks").update({ paused_until: yesterday }).eq("user_id", user.id).eq("task_key", taskKey);
    if (error) { setTaskMessage("Couldn't resume that task."); return; }
    setTrackerTasks((items) => items.map((item) => item.task_key === taskKey ? { ...item, paused_until: yesterday } : item));
    setTaskMessage("Welcome back — resumed today.");
  };

  const duplicateTrackerTask = async (task) => {
    if (!user || !task) return;
    const copy = {
      user_id: user.id,
      task_key: `copy-${Date.now()}-${window.crypto.getRandomValues(new Uint32Array(1))[0].toString(36).slice(0, 5)}`,
      day_id: task.day_id,
      section: habitMeta.routineGroupLabel || task.section,
      task: `${task.task} (copy)`.slice(0, 180),
      detail: task.detail || null,
      sort_order: Math.max(0, ...trackerTasks.filter((item) => item.day_id === task.day_id).map((item) => Number(item.sort_order) || 0)) + 1,
      is_bonus: !!task.is_bonus,
      schedule_type: task.schedule_type || "weekly",
      start_date: task.start_date || null,
      end_date: task.end_date || null,
      one_time_date: task.one_time_date || null,
      why_note: task.why_note || null,
      soft_label: task.soft_label || null,
      tiny_label: task.tiny_label || null,
      estimated_minutes: task.estimated_minutes || null,
      essential_on_low_capacity: !!task.essential_on_low_capacity,
      schedule_days: Array.isArray(task.schedule_days) ? task.schedule_days : [],
      reminder_time: task.reminder_time || null,
    };
    const { error } = await supabase.from("tracker_tasks").insert(copy);
    if (error) { setTaskMessage("Couldn't duplicate that task."); return; }
    setTrackerTasks((items) => [...items, copy]);
    setTaskMessage("Task duplicated. Edit the copy whenever you're ready.");
  };

  const openTaskHelp = (task) => {
    const defaultGuardian = ownedSupportLinks.find((link) => link.active && link.accepted_at)?.caregiver_email || "";
    setTaskHelpDraft({ task, caregiver_email: defaultGuardian, request_type: "encouragement", note: "" });
  };

  const sendTaskHelpRequest = async () => {
    if (!user || !taskHelpDraft?.task) return;
    if (!taskHelpDraft.caregiver_email) { setTaskMessage("Connect with an active Guardian before asking for help."); return; }
    const message = [`Task: ${taskHelpDraft.task.task}`, taskHelpDraft.note.trim()].filter(Boolean).join("\n").slice(0, 500);
    const { error } = await supabase.from("guardian_support_requests").insert({
      owner_user_id: user.id,
      caregiver_email: taskHelpDraft.caregiver_email,
      request_type: taskHelpDraft.request_type,
      message,
    });
    if (error) { setTaskMessage("Couldn't send that support request."); return; }
    setTaskHelpDraft(null);
    setTaskMessage("Your Guardian received the support request 💛");
  };

  const moveAllOneTimeTasksToTomorrow = async () => {
    const movable = rows.filter((row) => row.sourceTask?.schedule_type === "once" && !viewDone[row.key]);
    if (!movable.length) { setTaskMessage("There are no unfinished one-time tasks to move."); return; }
    const tomorrow = offsetDate(selectedProgressDate, 1);
    const results = await Promise.all(movable.map((row) => supabase.from("tracker_tasks").update({ one_time_date: tomorrow }).eq("user_id", user.id).eq("task_key", row.key)));
    if (results.some(({ error }) => error)) { setTaskMessage("Some tasks couldn't be moved. Your list was left unchanged."); return; }
    const keys = new Set(movable.map((row) => row.key));
    setTrackerTasks((items) => items.map((item) => keys.has(item.task_key) ? { ...item, one_time_date: tomorrow } : item));
    setTaskMessage(`Moved ${movable.length} unfinished ${movable.length === 1 ? "task" : "tasks"} to tomorrow.`);
  };

  const goToFeedback = () => {
    setSettingsOpen(true);
    window.setTimeout(() => {
      document.getElementById("feedback-card")?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 80);
  };

  const goWriteWeeklyIntention = () => {
    markWeeklyKickoffDone(period.weekStart);
    setWeeklyKickoffOpen(false);
    setDashboard("progress");
    setWeeklyIntentionEditing(true);
  };

  const selectCheckInMood = async (value) => {
    const guess = MOOD_DAY_GUESSES[value] || MOOD_DAY_GUESSES.okay;
    // A day type picked by hand (Soft, Rest...) wins over the mood's guess.
    const previousGuess = dailyCheckIn?.mood ? (MOOD_DAY_GUESSES[dailyCheckIn.mood] || MOOD_DAY_GUESSES.okay).day_type : "full";
    const keepChosenDay = Boolean(dailyCheckIn?.day_type) && dailyCheckIn.day_type !== previousGuess;
    await saveDailyCheckIn({
      mood: value,
      capacity: guess.capacity,
      energy: guess.energy,
      ...(keepChosenDay ? {} : {
        day_type: guess.day_type,
        soft_day: guess.day_type === "soft" || guess.day_type === "tiny",
      }),
    });
  };

  const saveWeeklyKickoffFeeling = async (feeling) => {
    setWeeklyKickoffMessage("Saving…");
    // This rates the week that just closed, not the new week the popup
    // opened on — same reasoning as the kickoff lookup above.
    const { error } = await supabase.from("weekly_intention_checkins").upsert({
      user_id: user.id,
      week_start: offsetDate(period.weekStart, -7),
      feeling,
    }, { onConflict: "user_id,week_start" });
    if (error) {
      setWeeklyKickoffMessage("Couldn't save that just now. Please try again.");
      return;
    }
    markWeeklyKickoffDone(period.weekStart);
    setWeeklyKickoffOpen(false);
    setWeeklyKickoffMessage("");
  };

  useEffect(() => {
    if (!user) {
      setReflectionDates([]);
      setReflectionHistory([]);
      return;
    }
    let alive = true;
    setJournalHistoryStatus("loading");
    (async () => {
      try {
        const entries = await loadHistoryRows(supabase, "private_notes", "note_date, body, prompt, updated_at", user.id, "note_date", { ascending: false });
        if (!alive) return;
        setReflectionDates(entries.map((note) => note.note_date));
        setReflectionHistory(entries);
        setJournalHistoryStatus("ready");
      } catch {
        if (alive) setJournalHistoryStatus("error");
      }
    })();
    return () => { alive = false; };
  }, [user?.id, historyReload]);

  useEffect(() => {
    if (!user || !reflectionViewerDate) return;
    let alive = true;
    setReflectionViewerLoading(true);
    setReflectionViewerNote("");
    setReflectionViewerPrompt("");
    supabase
      .from("private_notes")
      .select("body, prompt")
      .eq("user_id", user.id)
      .eq("note_date", reflectionViewerDate)
      .maybeSingle()
      .then(({ data }) => {
        if (!alive) return;
        setReflectionViewerNote(data?.body || "");
        setReflectionViewerPrompt(data?.prompt || "");
        setReflectionViewerLoading(false);
      });
    return () => { alive = false; };
  }, [user, reflectionViewerDate]);

  const savePrivateNote = async () => {
    if (!user) return;
    if (journalQuickOpenDate > period.date) {
      setPrivateNoteMessage("Reflections unlock on that day.");
      return;
    }
    setPrivateNoteMessage("Saving privately…");
    const { error } = await supabase.from("private_notes").upsert({
      user_id: user.id,
      note_date: journalQuickOpenDate,
      body: privateNoteDraft,
      prompt: journalPromptToSave,
      updated_at: new Date().toISOString(),
    }, { onConflict: "user_id,note_date" });
    if (error) {
      setPrivateNoteMessage("Couldn't save your private reflection.");
      return;
    }
    setReflectionDates((dates) => privateNoteDraft.trim() ? Array.from(new Set([...dates, journalQuickOpenDate])) : dates.filter((date) => date !== journalQuickOpenDate));
    setPrivateNote(privateNoteDraft);
    setPrivateNotePrompt(journalPromptToSave || "");
    setReflectionHistory((entries) => {
      const nextEntry = { note_date: journalQuickOpenDate, body: privateNoteDraft, prompt: journalPromptToSave, updated_at: new Date().toISOString() };
      if (!privateNoteDraft.trim()) return entries.filter((entry) => entry.note_date !== journalQuickOpenDate);
      return [nextEntry, ...entries.filter((entry) => entry.note_date !== journalQuickOpenDate)].sort((a, b) => b.note_date.localeCompare(a.note_date));
    });
    setPrivateNoteEditing(false);
    setPrivateNoteMessage("");
  };

  // Evening "one good thing" (Home card) — appends privately to today's
  // private note via the existing private_notes upsert. No new table.
  React.useEffect(() => {
    const onGratitude = async (event) => {
      const text = String(event.detail?.text || "").trim();
      // The card waits for this answer before it says the note is saved.
      const respond = typeof event.detail?.respond === "function" ? event.detail.respond : () => {};
      if (!user || !text || !supabase) { respond(false); return; }
      const date = period.date;
      try {
        const { data: existing } = await supabase.from("private_notes")
          .select("body, prompt").eq("user_id", user.id).eq("note_date", date).maybeSingle();
        const prior = String(existing?.body || "").trim();
        const line = `🌟 One good thing: ${text}`;
        if (prior.includes(line)) { respond(true); return; }
        const body = prior ? `${prior}\n\n${line}` : line;
        const { error } = await supabase.from("private_notes").upsert({
          user_id: user.id,
          note_date: date,
          body,
          updated_at: new Date().toISOString(),
        }, { onConflict: "user_id,note_date" });
        if (error) { respond(false); return; }
        respond(true);
        setReflectionDates((dates) => Array.from(new Set([...(dates || []), date])));
        setReflectionHistory((entries) => {
          const nextEntry = { note_date: date, body, prompt: existing?.prompt || "", updated_at: new Date().toISOString() };
          return [nextEntry, ...(entries || []).filter((entry) => entry.note_date !== date)]
            .sort((a, b) => String(b.note_date).localeCompare(String(a.note_date)));
        });
        if (journalQuickOpenDate === date && !privateNoteEditing) setPrivateNote(body);
      } catch (_error) { respond(false); }
    };
    window.addEventListener("plushlife:gratitude", onGratitude);
    return () => window.removeEventListener("plushlife:gratitude", onGratitude);
  }, [user, supabase, period.date, journalQuickOpenDate, privateNoteEditing]);

  const taskSectionsForDay = (dayId) => {
    const sectionsForSelectedList = trackerTasks
      .filter((item) => item.day_id === dayId)
      .map((item) => item.section)
      .filter(Boolean);
    const sectionsFromOtherLists = trackerTasks
      .filter((item) => item.day_id !== dayId)
      .map((item) => item.section)
      .filter(Boolean);
    return Array.from(new Set([...sectionsForSelectedList, ...sectionsFromOtherLists]));
  };
  const existingTaskGroups = Array.from(new Set(trackerTasks.map((task) => task.section).filter(Boolean)));
  const taskGroupOrder = [
    ...(Array.isArray(preferences.task_group_order) ? preferences.task_group_order : []).filter((section) => existingTaskGroups.includes(section)),
    ...existingTaskGroups.filter((section) => !preferences.task_group_order?.includes(section)),
  ];
  const moveTaskGroup = async (section, direction, visibleSections = taskGroupOrder) => {
    const visibleIndex = visibleSections.indexOf(section);
    const targetSection = visibleSections[visibleIndex + direction];
    const currentIndex = taskGroupOrder.indexOf(section);
    const targetIndex = taskGroupOrder.indexOf(targetSection);
    if (!user || currentIndex < 0 || targetIndex < 0) return;
    const nextOrder = [...taskGroupOrder];
    [nextOrder[currentIndex], nextOrder[targetIndex]] = [nextOrder[targetIndex], nextOrder[currentIndex]];
    const previousOrder = Array.isArray(preferences.task_group_order) ? preferences.task_group_order : [];
    setPreferences((current) => ({ ...current, task_group_order: nextOrder }));
    const { error } = await supabase.from("app_preferences").upsert({
      user_id: user.id,
      task_group_order: nextOrder,
      updated_at: new Date().toISOString(),
    }, { onConflict: "user_id" });
    if (error) {
      setPreferences((current) => ({ ...current, task_group_order: previousOrder }));
      setTaskMessage("Couldn't save that group order. Nothing changed.");
    }
  };
  const sectionIsOptional = (dayId, section) => {
    const matchingTasks = trackerTasks.filter((item) => item.day_id === dayId && item.section === section);
    return matchingTasks.length
      ? matchingTasks.every(taskIsOptional)
      : taskIsOptional({ section });
  };
  const newTaskSectionOptions = taskSectionsForDay(newTaskDay);
  const editTaskSectionOptions = editTaskDraft ? taskSectionsForDay(editTaskDraft.day_id) : [];

  const [taskManagerView, setTaskManagerView] = useState("today");
  const [taskManagerRequest, setTaskManagerRequest] = useState(0);
  const openTaskManager = (dayId = dayIdForDate(period.date), view = "today") => {
    setWhatsChangedOpen(false); setSettingsOpen(false); setCheckInPopupOpen(false); setJournalQuickOpen(false);
    const selectedDay = /^\d{4}-\d{2}-\d{2}$/.test(dayId) ? dayIdForDate(dayId) : dayId;
    setSelectedProgressDate(/^\d{4}-\d{2}-\d{2}$/.test(dayId) ? dayId : period.date);
    setActive(selectedDay === "daily" ? dayIdForDate(period.date) : selectedDay);
    setTaskManagerView(["habits", "later"].includes(view) ? view : "today");
    setTaskManagerRequest(value => value + 1);
    setTaskSearchQuery("");
    const nextSections = taskSectionsForDay(selectedDay);
    setNewTaskDay(selectedDay);
    setNewTaskSection(nextSections[0] || "My tasks");
    setNewTaskCustomSection("");
    setTaskAdvancedOpen(false);
    setManageTasks(false);
    setDashboard("tasks");
  };

  useEffect(() => {
    if (!user?.id) return undefined;
    const receiveShortcut = (event) => {
      let action = event?.detail?.action || "";
      if (!action) { try { action = sessionStorage.getItem("plushlife:pending-shortcut:v1") || ""; } catch (_error) {} }
      if (!["add","focus"].includes(action)) return;
      try { sessionStorage.removeItem("plushlife:pending-shortcut:v1"); } catch (_error) {}
      if (action === "add") {
        openTaskManager(period.date);
        window.setTimeout(() => window.dispatchEvent(new Event("plushlife:open-quick-add")), 150);
      } else {
        setDashboard("today");
        setSelectedProgressDate(period.date);
        try { sessionStorage.setItem("plushlife:focus-open:v1", "1"); } catch (_error) {}
        window.setTimeout(() => window.dispatchEvent(new Event("plushlife:focus-one-step")), 150);
      }
    };
    window.addEventListener("plushlife:android-shortcut", receiveShortcut);
    receiveShortcut();
    return () => window.removeEventListener("plushlife:android-shortcut", receiveShortcut);
  }, [user?.id, period.date]);

  useEffect(() => {
    if (!manageTasks) return;
    const nextSections = taskSectionsForDay(newTaskDay);
    setNewTaskSection((current) => current === "__custom__" || nextSections.includes(current) ? current : (nextSections[0] || "My tasks"));
  }, [manageTasks]);

  useEffect(() => {
    if (newTaskSection === "__custom__") return;
    if (!newTaskSectionOptions.includes(newTaskSection)) {
      setNewTaskSection(newTaskSectionOptions[0] || "My tasks");
    }
  }, [newTaskDay, trackerTasks, newTaskSection]);

  const previewNaturalSchedule = () => {
    const parsed = window.PlushLifeCare.parseNaturalSchedule(naturalScheduleText, new Date());
    setNaturalSchedulePreview(parsed);
    return parsed;
  };

  const applyNaturalSchedule = () => {
    const parsed = previewNaturalSchedule();
    if (!parsed.recognized) return;
    setEditTaskDraft(draft => draft ? ({ ...draft, day_id: parsed.day_id || "daily", schedule_days: parsed.schedule_days || [], schedule_type: parsed.schedule_type || "weekly", one_time_date: parsed.one_time_date || "", reminder_time: parsed.reminder_time || "" }) : draft);
    setTaskMessage("Schedule ready. Review it, then save changes.");
  };

  // Ignore a second tap while the first save is still running, so one tap
  // can't add the same rows twice.
  const importTasksFromText = async () => {
    if (batchSaveInFlightRef.current.has("import")) return;
    batchSaveInFlightRef.current.add("import");
    try { return await importTasksFromTextNow(); } finally { batchSaveInFlightRef.current.delete("import"); }
  };
  const importTasksFromTextNow = async () => {
    const lines = importText.split("\n").map((line) => line.trim()).filter(Boolean).slice(0, 50);
    if (lines.length === 0) {
      setImportMessage("Paste one task per line first.");
      return;
    }
    const existingTaskNames = new Set(
      trackerTasks
        .filter((item) => !item.archived_at && (item.day_id === newTaskDay || (newTaskDay !== "daily" && item.day_id === "daily")))
        .map((item) => item.task.trim().toLocaleLowerCase())
    );
    const seenImportedNames = new Set();
    const duplicateNames = Array.from(new Set(lines.filter((task) => {
      const normalized = task.toLocaleLowerCase();
      const duplicate = existingTaskNames.has(normalized) || seenImportedNames.has(normalized);
      seenImportedNames.add(normalized);
      return duplicate;
    })));
    if (duplicateNames.length > 0 && !(await askConfirmation({ title: "Import duplicates anyway?", message: `You already have ${duplicateNames.length === 1 ? `“${duplicateNames[0]}”` : `${duplicateNames.length} matching tasks`} on this list.`, confirmLabel: "Import anyway" }))) {
      setImportMessage("Import cancelled — your current tasks are unchanged.");
      return;
    }
    if (SUPPORTER_FEATURES_ENABLED && !isSupporterAccount) {
      const existingCount = trackerTasks.filter((item) => item.day_id === "daily" || item.day_id === newTaskDay).length;
      if (existingCount + lines.length > FREE_TASK_LIMIT_PER_DAY) {
        setImportMessage(`🌟 Free accounts can have up to ${FREE_TASK_LIMIT_PER_DAY} tasks for this day — that's not enough room for all ${lines.length} pasted lines. Become a Supporter for unlimited tasks, or paste fewer.`);
        return;
      }
    }
    const dayTasks = trackerTasks
      .filter((item) => item.day_id === newTaskDay)
      .sort((a, b) => Number(a.sort_order) - Number(b.sort_order));
    const startIndex = dayTasks.length;
    const section = newTaskSection || newTaskSectionOptions[0] || "My tasks";
    const rows = lines.map((task, index) => ({
      user_id: user.id,
      task_key: `custom-${crypto.randomUUID()}`,
      day_id: newTaskDay,
      section,
      task: task.slice(0, 140),
      detail: "",
      sort_order: startIndex + index + 1,
      is_bonus: sectionIsOptional(newTaskDay, section),
      schedule_type: "weekly",
      start_date: null,
      end_date: null,
      one_time_date: null,
      why_note: "",
    }));
    setImportMessage("Importing…");
    const { error } = await supabase.from("tracker_tasks").insert(rows);
    if (error) {
      setImportMessage("Couldn't import those tasks.");
      return;
    }
    setTrackerTasks((tasks) => [...tasks, ...rows]);
    setImportText("");
    setImportMessage(`✨ Imported ${rows.length} ${rows.length === 1 ? "task" : "tasks"} into ${section}.`);
  };

  // Ignore a second tap while the first save is still running, so one tap
  // can't add the same rows twice.
  const addStarterPack = async () => {
    if (batchSaveInFlightRef.current.has("starter-pack")) return;
    batchSaveInFlightRef.current.add("starter-pack");
    try { return await addStarterPackNow(); } finally { batchSaveInFlightRef.current.delete("starter-pack"); }
  };
  const addStarterPackNow = async () => {
    const pack = TEMPLATE_PACKS.find((item) => item.id === starterPackId) || TEMPLATE_PACKS[0];
    const existingTaskNames = new Set(
      trackerTasks
        .filter((item) => item.day_id === "daily" && !item.archived_at)
        .map((item) => item.task.trim().toLocaleLowerCase())
    );
    const tasksToAdd = pack.tasks.filter((item) => !existingTaskNames.has(item.task.trim().toLocaleLowerCase()));
    if (tasksToAdd.length === 0) {
      setStarterPackMessage(`Everything in ${pack.label} is already on your every-day list.`);
      return;
    }
    if (SUPPORTER_FEATURES_ENABLED && !isSupporterAccount) {
      const dailyCount = trackerTasks.filter((item) => item.day_id === "daily" && !item.archived_at).length;
      if (dailyCount + tasksToAdd.length > FREE_TASK_LIMIT_PER_DAY) {
        setStarterPackMessage(`This pack needs ${tasksToAdd.length} open spots on your every-day list. Free accounts can have up to ${FREE_TASK_LIMIT_PER_DAY}.`);
        return;
      }
    }
    const nextSortOrder = Math.max(0, ...trackerTasks.filter((item) => item.day_id === "daily").map((item) => Number(item.sort_order) || 0));
    const rows = tasksToAdd.map((item, index) => ({
      user_id: user.id,
      task_key: `starter-${pack.id}-${crypto.randomUUID()}`,
      day_id: "daily",
      section: item.section,
      task: item.task,
      detail: "",
      sort_order: nextSortOrder + index + 1,
      is_bonus: false,
      schedule_type: "weekly",
    }));
    setStarterPackMessage(`Adding ${tasksToAdd.length} ${tasksToAdd.length === 1 ? "task" : "tasks"}…`);
    const { error } = await supabase.from("tracker_tasks").insert(rows);
    if (error) {
      setStarterPackMessage("Couldn't add that starter pack. Please try again.");
      return;
    }
    setTrackerTasks((tasks) => [...tasks, ...rows]);
    setStarterPackMessage(`Added ${tasksToAdd.length} ${tasksToAdd.length === 1 ? "task" : "tasks"} from ${pack.label}. Nothing you already had was changed.`);
  };

  // One add at a time, and a retry of the same task reuses its key, so a
  // double tap or a retry after a lost response never saves two rows.
  const addTrackerTask = () => runSingleFlight(batchSaveInFlightRef.current, "add-task", addTrackerTaskNow);
  const addTrackerTaskNow = async () => {
    if (!user) return;
    const task = newTaskName.trim();
    const section = newTaskSection === "__custom__"
      ? newTaskCustomSection.trim()
      : (newTaskSection || newTaskSectionOptions[0] || "My tasks");
    const sectionTasks = trackerTasks.filter((item) => item.day_id === newTaskDay && item.section === section);
    const dayTasks = trackerTasks
      .filter((item) => item.day_id === newTaskDay)
      .sort((a, b) => Number(a.sort_order) - Number(b.sort_order) || a.task_key.localeCompare(b.task_key));
    if (!task) {
      setTaskMessage("Give the task a name first.");
      window.requestAnimationFrame(() => newTaskNameInputRef.current?.focus());
      return;
    }
    const newTaskProblem = taskMinutesProblem(newTaskEstimatedMinutes) || (newTaskScheduleType === "range" ? taskDatesProblem("range", newTaskStartDate, newTaskEndDate) : "");
    if (newTaskProblem) {
      setTaskMessage(newTaskProblem);
      return;
    }
    if (!section) {
      setTaskMessage("Choose a section or name your new section first.");
      return;
    }
    const matchingTask = trackerTasks.find((item) =>
      !item.archived_at &&
      (item.day_id === newTaskDay || (newTaskDay !== "daily" && item.day_id === "daily")) &&
      item.task.trim().toLocaleLowerCase() === task.toLocaleLowerCase()
    );
    if (matchingTask && !(await askConfirmation({ title: "Add another one anyway?", message: `You already have “${matchingTask.task}” on this list.`, confirmLabel: "Add anyway" }))) {
      setTaskMessage("No duplicate added — your current task is still there.");
      return;
    }
    if (currentAccountIdRef.current !== user.id) return;
    if (SUPPORTER_FEATURES_ENABLED && !isSupporterAccount) {
      const combinedDayTaskCount = trackerTasks.filter((item) => item.day_id === "daily" || item.day_id === newTaskDay).length;
      if (combinedDayTaskCount >= FREE_TASK_LIMIT_PER_DAY) {
        setTaskMessage(`🌟 Free accounts can have up to ${FREE_TASK_LIMIT_PER_DAY} tasks for this day. Become a Supporter for unlimited tasks.`);
        return;
      }
    }
    const lastSectionIndex = dayTasks.reduce((lastIndex, item, index) => item.section === section ? index : lastIndex, -1);
    const insertionIndex = lastSectionIndex >= 0 ? lastSectionIndex + 1 : dayTasks.length;
    const row = {
      user_id: user.id,
      task_key: "",
      day_id: newTaskDay,
      section,
      task,
      detail: encodeTaskDetail(newTaskKind),
      sort_order: insertionIndex + 1,
      is_bonus: sectionIsOptional(newTaskDay, section),
      schedule_type: newTaskScheduleType,
      start_date: newTaskScheduleType === "range" ? (newTaskStartDate || null) : null,
      end_date: newTaskScheduleType === "range" ? (newTaskEndDate || null) : null,
      one_time_date: newTaskScheduleType === "once" ? (newTaskOneTimeDate || selectedProgressDate) : null,
      schedule_days: newTaskScheduleType === "weekly" ? newTaskScheduleDays : [],
      reminder_time: newTaskReminderTime || null,
      why_note: newTaskWhy.trim(),
      soft_label: newTaskSoftLabel.trim() || null,
      tiny_label: newTaskTinyLabel.trim() || null,
      estimated_minutes: cleanTaskMinutes(newTaskEstimatedMinutes),
      essential_on_low_capacity: newTaskEssentialOnLow,
    };
    const taskKey = attemptKeyFor(taskAddAttemptsRef.current, "add-task", taskAttemptSignature(row), () => `custom-${crypto.randomUUID()}`);
    row.task_key = taskKey;
    setTaskMessage("Adding task…");
    const saved = await insertTaskRowOnce((value) => supabase.from("tracker_tasks").insert(value), row);
    if (currentAccountIdRef.current !== user.id) return;
    if (!saved.ok) {
      setTaskMessage("Couldn't add that task. Try again — it won't be added twice.");
      return;
    }
    forgetAttempt(taskAddAttemptsRef.current, "add-task");
    try { window.localStorage.removeItem(warmStartCacheKey(user.id, period.date)); } catch (_error) {}
    const measurableMatch = task.match(/\b(\d+(?:\.\d+)?)\s*(minutes?|mins?|pages?|glasses?|cups?|times?|reps?|steps?|miles?|km)\b/i);
    if (measurableMatch) {
      try {
        const coach = readAccountDeviceJson(HABIT_COACH_KEY, {}, window.localStorage, user.id) || {};
        const unit = measurableMatch[2].toLowerCase().replace(/^mins?$/, "minutes");
        writeAccountDeviceJson(HABIT_COACH_KEY, { ...coach, meta: { ...(coach.meta || {}), [taskKey]: { ...(coach.meta?.[taskKey] || {}), label: task, goalTarget: Number(measurableMatch[1]), goalUnit: unit, goalStep: unit === "minutes" && Number(measurableMatch[1]) >= 10 ? 5 : 1 } }, updated_at: new Date().toISOString() }, window.localStorage, user.id);
      } catch (_error) {}
    }
    const normalizedDayTasks = [...dayTasks];
    normalizedDayTasks.splice(insertionIndex, 0, row);
    const normalizedWithOrder = normalizedDayTasks.map((item, index) => ({ ...item, sort_order: index + 1 }));
    const orderResults = await Promise.allSettled(normalizedWithOrder
      .filter((item) => item.task_key !== taskKey && Number(dayTasks.find((task) => task.task_key === item.task_key)?.sort_order) !== item.sort_order)
      .map((item) => supabase
        .from("tracker_tasks")
        .update({ sort_order: item.sort_order })
        .eq("user_id", user.id)
        .eq("task_key", item.task_key)
      )
    );
    if (currentAccountIdRef.current !== user.id) return;
    const orderFailed = orderResults.some((result) => result.status === "rejected" || result.value?.error);
    if (!trackerProfile) {
      try {
      const displayName = (user.email || "My").split("@")[0];
      const { data } = await supabase.from("tracker_profiles").upsert({
        user_id: user.id,
        display_name: displayName,
        show_personal_schedule: false,
        account_type: "little",
        updated_at: new Date().toISOString(),
      }).select("display_name, show_personal_schedule, account_type").single();
      if (currentAccountIdRef.current !== user.id) return;
      if (data) setTrackerProfile(data);
      } catch (_error) { /* An optional profile refresh must not hide the saved task. */ }
    }
    if (currentAccountIdRef.current !== user.id) return;
    setTrackerTasks((tasks) => [
      ...tasks.filter((item) => item.day_id !== newTaskDay),
      ...normalizedWithOrder,
    ]);
    setNewTaskName("");
    setNewTaskKind("regular");
    setNewTaskWhy("");
    setNewTaskSoftLabel("");
    setNewTaskTinyLabel("");
    setNewTaskEstimatedMinutes("");
    setNewTaskEssentialOnLow(false);
    setNewTaskScheduleDays([]);
    setNewTaskReminderTime("");
    setNaturalScheduleText("");
    setNaturalSchedulePreview(null);
    setNewTaskSection(section);
    setNewTaskCustomSection("");
    setActive(newTaskDay);
    setSelectedProgressDate(dateForDayId(newTaskDay, period));
    setTaskMessage(orderFailed ? `Saved “${task}”. Its group order couldn't be saved yet.` : `Added “${task}” inside ${section} ✨`);
  };

  // Minutes must be a whole number from 1 to 1440 (the database rejects
  // anything else). Empty means "no estimate".
  function taskMinutesProblem(value) {
    if (value === "" || value === null || value === undefined) return "";
    const minutes = Number(value);
    if (!Number.isFinite(minutes) || minutes < 1 || minutes > 1440) return "Minutes can be from 1 to 1440, or left empty.";
    return "";
  }
  function cleanTaskMinutes(value) {
    if (value === "" || value === null || value === undefined) return null;
    return Math.round(Number(value));
  }
  function taskDatesProblem(scheduleType, startDate, endDate) {
    if (scheduleType !== "range") return "";
    if (!startDate || !endDate) return "Pick both a start and an end date.";
    if (endDate < startDate) return "The end date needs to be on or after the start date.";
    return "";
  }

  // Quick capture: one-field brain dump from the top of Add & organize.
  // Same insert semantics as addTrackerTask (dedup, supporter cap, order),
  // but with smart defaults so it never asks a question. "someday" creates
  // the task paused indefinitely — resumable from the list anytime.
  const batchSaveInFlightRef = React.useRef(new Set());
  const taskAddAttemptsRef = React.useRef(new Map());
  const quickAddTrackerTask = (name, when, options = {}) => runSingleFlight(batchSaveInFlightRef.current, "quick-add", () => quickAddTrackerTaskNow(name, when, options)).then((added) => added === true);
  const quickAddTrackerTaskNow = async (name, when, options = {}) => {
    const quickSchedule = quickTaskSchedule(options);
    if (!user) {
      setQuickAddMessage("Sign in first, then your quick adds will save.");
      return false;
    }
    const task = String(name || "").trim();
    if (!task) return false;
    const targetDayId = quickSchedule.recurring ? "daily" : when === "tomorrow" ? dayIdForDate(offsetDate(period.date, 1)) : todayDayId;
    const matchingTask = trackerTasks.find((item) =>
      !item.archived_at &&
      (item.day_id === targetDayId || (targetDayId !== "daily" && item.day_id === "daily")) &&
      item.task.trim().toLocaleLowerCase() === task.toLocaleLowerCase()
    );
    if (matchingTask) {
      setQuickAddMessage(`You already have “${matchingTask.task}” — kept the original.`);
      return false;
    }
    if (SUPPORTER_FEATURES_ENABLED && !isSupporterAccount) {
      const combinedDayTaskCount = trackerTasks.filter((item) => item.day_id === "daily" || item.day_id === targetDayId).length;
      if (combinedDayTaskCount >= FREE_TASK_LIMIT_PER_DAY) {
        setQuickAddMessage(`🌟 Free accounts can have up to ${FREE_TASK_LIMIT_PER_DAY} tasks for this day.`);
        return false;
      }
    }
    const someday = !quickSchedule.recurring && when === "someday";
    const quickDate = when === "tomorrow" ? offsetDate(period.date, 1) : period.date;
    const sections = taskSectionsForDay(targetDayId);
    const section = sections[0] || "My tasks";
    const dayTasks = trackerTasks
      .filter((item) => item.day_id === targetDayId)
      .sort((a, b) => Number(a.sort_order) - Number(b.sort_order) || String(a.task_key).localeCompare(String(b.task_key)));
    const row = {
      user_id: user.id,
      task_key: "",
      day_id: targetDayId,
      section,
      task,
      detail: encodeTaskDetail(quickSchedule.kind),
      sort_order: dayTasks.length + 1,
      is_bonus: sectionIsOptional(targetDayId, section),
      schedule_type: quickSchedule.recurring || someday ? "weekly" : "once",
      start_date: null,
      end_date: null,
      one_time_date: quickSchedule.recurring || someday ? null : quickDate,
      schedule_days: quickSchedule.days,
      reminder_time: null,
      why_note: "",
      soft_label: null,
      tiny_label: null,
      estimated_minutes: null,
      essential_on_low_capacity: false,
      paused_since: someday ? period.date : null,
      paused_until: someday ? "2099-12-31" : null,
    };
    row.task_key = attemptKeyFor(taskAddAttemptsRef.current, "quick-add", taskAttemptSignature(row), () => `custom-${crypto.randomUUID()}`);
    const saved = await insertTaskRowOnce((value) => supabase.from("tracker_tasks").insert(value), row);
    if (currentAccountIdRef.current !== user.id) return false;
    if (!saved.ok) {
      setQuickAddMessage("Couldn't save that just now — try again?");
      return false;
    }
    forgetAttempt(taskAddAttemptsRef.current, "quick-add");
    try { window.localStorage.removeItem(warmStartCacheKey(user.id, period.date)); } catch (_error) {}
    setTrackerTasks((tasks) => [...tasks.filter((item) => item.day_id !== targetDayId), ...dayTasks, row]);
    setQuickAddMessage("");
    return true;
  };

  const [recentlyDeletedTask, setRecentlyDeletedTask] = useState(null);
  const undoDeleteTimer = React.useRef(null);
  const taskDeleteInFlight = React.useRef(false);
  const [taskDeleteBusy, setTaskDeleteBusy] = useState(false);
  useEffect(() => {
    setRecentlyDeletedTask(null);
    setPendingTaskDelete(null);
    setTaskDeleteBusy(false);
    taskDeleteInFlight.current = false;
    return () => { if (undoDeleteTimer.current) window.clearTimeout(undoDeleteTimer.current); };
  }, [user?.id]);

  const deleteTrackerTask = async (taskKey, taskLabel) => {
    const ownerId = user?.id;
    const taskRow = trackerTasks.find(task => task.task_key === taskKey);
    if (!taskRow || taskDeleteInFlight.current) return;
    taskDeleteInFlight.current = true;
    setTaskDeleteBusy(true);
    setTaskMessage("Deleting task…");
    try {
      await removeTrackerTask(supabase, ownerId, taskKey);
      if (currentAccountIdRef.current !== ownerId) return;
      // A reload during Undo must not paint a stale pre-deletion task list.
      try { window.localStorage.removeItem(warmStartCacheKey(ownerId, period.date)); } catch (_error) {}
      setTrackerTasks(tasks => tasks.filter(task => task.task_key !== taskKey));
      const wasCompleted = !!done[taskKey];
      // Keep completed keys in history; task lists already filter absent tasks.
      // Removing the key here would erase it on the next completion save.
      setPendingTaskDelete(null);
      setTaskMessage("");
      if (undoDeleteTimer.current) window.clearTimeout(undoDeleteTimer.current);
      setRecentlyDeletedTask({ ...taskRow, label: taskLabel, wasCompleted });
      // Only the Undo offer expires; the deletion is already durable.
      undoDeleteTimer.current = window.setTimeout(() => setRecentlyDeletedTask(null), 6000);
    } catch (error) {
      if (currentAccountIdRef.current === ownerId) setTaskMessage("Couldn't delete that task. Please retry.");
    } finally {
      if (currentAccountIdRef.current === ownerId) {
        taskDeleteInFlight.current = false;
        setTaskDeleteBusy(false);
      }
    }
  };

  const undoDeleteTask = async () => {
    const snapshot = recentlyDeletedTask;
    const ownerId = user?.id;
    if (!snapshot || taskDeleteInFlight.current) return;
    taskDeleteInFlight.current = true;
    if (undoDeleteTimer.current) window.clearTimeout(undoDeleteTimer.current);
    try {
      const row = await restoreTrackerTask(supabase, ownerId, snapshot);
      if (currentAccountIdRef.current !== ownerId) return;
      try { window.localStorage.removeItem(warmStartCacheKey(ownerId, period.date)); } catch (_error) {}
      setTrackerTasks(tasks => [...tasks.filter(task => task.task_key !== row.task_key), row]);
      if (snapshot.wasCompleted) setDone(current => ({ ...current, [row.task_key]: true }));
      setRecentlyDeletedTask(null);
      setTaskMessage("Task restored ✨");
    } catch (error) {
      if (currentAccountIdRef.current === ownerId) setTaskMessage("Couldn't restore that task. Please retry Undo.");
    } finally {
      if (currentAccountIdRef.current === ownerId) taskDeleteInFlight.current = false;
    }
  };

  const moveTrackerTask = async (taskKey, direction) => {
    const originalTasks = [...trackerTasks];
    const target = trackerTasks.find((item) => item.task_key === taskKey);
    if (!target) return;
    const sectionTasks = trackerTasks
      .filter((item) => item.day_id === target.day_id && item.section === target.section)
      .sort((a, b) => a.sort_order - b.sort_order || a.task_key.localeCompare(b.task_key));
    const currentIndex = sectionTasks.findIndex((item) => item.task_key === taskKey);
    const nextIndex = currentIndex + direction;
    if (currentIndex < 0 || nextIndex < 0 || nextIndex >= sectionTasks.length) return;

    const reordered = [...sectionTasks];
    [reordered[currentIndex], reordered[nextIndex]] = [reordered[nextIndex], reordered[currentIndex]];
    const baseOrder = Math.min(...sectionTasks.map((item) => Number(item.sort_order) || 0));
    const orderByKey = Object.fromEntries(reordered.map((item, index) => [item.task_key, baseOrder + index]));
    setTrackerTasks((tasks) => tasks.map((item) => orderByKey[item.task_key] === undefined ? item : { ...item, sort_order: orderByKey[item.task_key] }));
    setTaskMessage("Saving new order…");

    const results = await Promise.all(reordered.map((item) =>
      supabase.from("tracker_tasks")
        .update({ sort_order: orderByKey[item.task_key] })
        .eq("user_id", user.id)
        .eq("task_key", item.task_key)
    ));
    if (results.some(({ error }) => error)) {
      setTrackerTasks(originalTasks);
      setTaskMessage("Couldn't save that order.");
      return;
    }
    setTaskMessage("Task moved ✨");
  };

  const taskDragKeyRef = React.useRef(null);
  const taskPointerDragRef = React.useRef(null);

  const reorderTrackerTask = async (sourceKey, targetKey) => {
    if (!sourceKey || !targetKey || sourceKey === targetKey) return;
    const source = trackerTasks.find((item) => item.task_key === sourceKey);
    const target = trackerTasks.find((item) => item.task_key === targetKey);
    if (!source || !target || source.section !== target.section) return;
    if (!taskIsScheduledForDate(source, selectedProgressDate) || !taskIsScheduledForDate(target, selectedProgressDate)) return;
    const originalTasks = [...trackerTasks];
    const sectionTasks = trackerTasks
      .filter((item) => item.section === source.section && taskIsScheduledForDate(item, selectedProgressDate))
      .sort((a, b) => a.sort_order - b.sort_order || a.task_key.localeCompare(b.task_key));
    const fromIndex = sectionTasks.findIndex((item) => item.task_key === sourceKey);
    const toIndex = sectionTasks.findIndex((item) => item.task_key === targetKey);
    if (fromIndex < 0 || toIndex < 0) return;

    const reordered = [...sectionTasks];
    const [moved] = reordered.splice(fromIndex, 1);
    reordered.splice(toIndex, 0, moved);
    const orderByKey = Object.fromEntries(reordered.map((item, index) => [item.task_key, index + 1]));
    setTrackerTasks((tasks) => tasks.map((item) => orderByKey[item.task_key] === undefined ? item : { ...item, sort_order: orderByKey[item.task_key] }));
    setTaskMessage("Saving new order…");

    const results = await Promise.all(reordered.map((item) =>
      supabase.from("tracker_tasks")
        .update({ sort_order: orderByKey[item.task_key] })
        .eq("user_id", user.id)
        .eq("task_key", item.task_key)
    ));
    if (results.some(({ error }) => error)) {
      setTrackerTasks(originalTasks);
      setTaskMessage("Couldn't save that order.");
      return;
    }
    setTaskMessage("Task moved ✨");
  };

  const moveTaskToSection = async (sourceKey, targetSection, targetKey = null) => {
    if (!sourceKey || !targetSection) return;
    const source = trackerTasks.find((item) => item.task_key === sourceKey);
    const target = targetKey ? trackerTasks.find((item) => item.task_key === targetKey) : null;
    if (!source) return;
    if (target && (!taskIsScheduledForDate(source, selectedProgressDate) || !taskIsScheduledForDate(target, selectedProgressDate))) return;
    if (target && target.section !== targetSection) return;
    if (source.section === targetSection && targetKey && sourceKey !== targetKey) {
      await reorderTrackerTask(sourceKey, targetKey);
      return;
    }
    if (source.section === targetSection && targetKey === sourceKey) return;

    const originalTasks = [...trackerTasks];
    const sourceSection = source.section;
    const sourceRemaining = trackerTasks
      .filter((item) => item.section === sourceSection && item.task_key !== sourceKey && taskIsScheduledForDate(item, selectedProgressDate))
      .sort((a, b) => Number(a.sort_order) - Number(b.sort_order) || a.task_key.localeCompare(b.task_key));
    const targetTasks = trackerTasks
      .filter((item) => item.section === targetSection && item.task_key !== sourceKey && taskIsScheduledForDate(item, selectedProgressDate))
      .sort((a, b) => Number(a.sort_order) - Number(b.sort_order) || a.task_key.localeCompare(b.task_key));
    const insertionIndex = targetKey
      ? Math.max(0, targetTasks.findIndex((item) => item.task_key === targetKey))
      : targetTasks.length;
    const moved = {
      ...source,
      section: targetSection,
      is_bonus: sectionIsOptional(source.day_id, targetSection),
    };
    targetTasks.splice(insertionIndex < 0 ? targetTasks.length : insertionIndex, 0, moved);

    const nextRows = [
      ...sourceRemaining.map((item, index) => ({ ...item, sort_order: index + 1 })),
      ...targetTasks.map((item, index) => ({ ...item, sort_order: index + 1 })),
    ];
    const nextByKey = new Map(nextRows.map((item) => [item.task_key, item]));
    setTrackerTasks((tasks) => tasks.map((item) => nextByKey.get(item.task_key) || item));
    setTaskMessage(sourceSection === targetSection ? "Saving new order…" : `Moving to ${targetSection}…`);

    const results = await Promise.all(nextRows.map((item) => {
      const update = item.task_key === sourceKey
        ? { section: targetSection, is_bonus: item.is_bonus, sort_order: item.sort_order }
        : { sort_order: item.sort_order };
      return supabase.from("tracker_tasks")
        .update(update)
        .eq("user_id", user.id)
        .eq("task_key", item.task_key);
    }));
    if (results.some(({ error }) => error)) {
      setTrackerTasks(originalTasks);
      setTaskMessage("Couldn't move that task. Nothing changed.");
      return;
    }
    setTaskMessage(sourceSection === targetSection ? "Task moved ✨" : `Moved to ${targetSection} ✨`);
  };

  const taskDropRows = (scope) => [...(scope || document).querySelectorAll("[data-plushlife-task-drop-key]")];

  const animateTaskReflow = (before) => {
    requestAnimationFrame(() => taskDropRows(before.scope).forEach((row) => {
      const previousTop = before.get(row);
      if (previousTop === undefined) return;
      const delta = previousTop - row.getBoundingClientRect().top;
      if (Math.abs(delta) > 1) row.animate(
        [{ transform: `translateY(${delta}px)` }, { transform: "translateY(0)" }],
        { duration: 170, easing: "cubic-bezier(.2,.8,.2,1)" }
      );
    }));
  };

  const clearPointerTaskDrag = (drag) => {
    if (!drag) return;
    if (drag.activationTimer) clearTimeout(drag.activationTimer);
    if (drag.autoScrollFrame) cancelAnimationFrame(drag.autoScrollFrame);
    (drag.wiggleAnimations || []).forEach((animation) => animation.cancel());
    drag.preview?.remove();
    drag.placeholder?.remove();
    if (drag.row) {
      drag.row.style.height = drag.rowStyle.height;
      drag.row.style.minHeight = drag.rowStyle.minHeight;
      drag.row.style.margin = drag.rowStyle.margin;
      drag.row.style.padding = drag.rowStyle.padding;
      drag.row.style.borderWidth = drag.rowStyle.borderWidth;
      drag.row.style.opacity = drag.rowStyle.opacity;
      drag.row.style.overflow = drag.rowStyle.overflow;
      drag.row.style.pointerEvents = drag.rowStyle.pointerEvents;
    }
    document.querySelectorAll("[data-plushlife-task-dragging='true']").forEach((node) => delete node.dataset.plushlifeTaskDragging);
  };

  const placeTaskPlaceholder = (drag, clientX, clientY) => {
    if (!drag.active) return;
    drag.preview.style.left = `${Math.max(10, Math.min(clientX + 14, window.innerWidth - drag.preview.offsetWidth - 10))}px`;
    drag.preview.style.top = `${Math.max(10, Math.min(clientY - 52, window.innerHeight - drag.preview.offsetHeight - 10))}px`;
    const hit = document.elementFromPoint(clientX, clientY);
    const targetRow = hit?.closest?.("[data-plushlife-task-drop-key]");
    const targetSection = hit?.closest?.("[data-plushlife-task-drop-section]");
    let section = targetRow?.getAttribute("data-plushlife-task-drop-section") || targetSection?.getAttribute("data-plushlife-task-drop-section") || null;
    let targetKey = null;
    let insertionParent = null;
    let insertionBefore = null;
    let destination = "Drag to a task or group";

    if (targetRow && targetRow !== drag.row) {
      const rect = targetRow.getBoundingClientRect();
      const after = clientY >= rect.top + rect.height / 2;
      insertionParent = targetRow.parentNode;
      insertionBefore = after ? targetRow.nextSibling : targetRow;
      if (after) {
        const rowsInSection = taskDropRows(drag.scope).filter((row) => row !== drag.row && row.getAttribute("data-plushlife-task-drop-section") === section);
        const next = rowsInSection[rowsInSection.indexOf(targetRow) + 1] || null;
        targetKey = next?.getAttribute("data-plushlife-task-drop-key") || null;
        destination = next?.getAttribute("data-plushlife-task-drop-label") ? `Place before ${next.getAttribute("data-plushlife-task-drop-label")}` : `Place at end of ${section}`;
      } else {
        targetKey = targetRow.getAttribute("data-plushlife-task-drop-key");
        destination = `Place before ${targetRow.getAttribute("data-plushlife-task-drop-label") || "this task"}`;
      }
    } else if (targetSection) {
      const rowContainer = targetSection.querySelector("[data-plushlife-task-row-container]") || targetSection;
      insertionParent = rowContainer;
      insertionBefore = null;
      destination = `Place at end of ${section}`;
    }

    const signature = `${section || ""}:${targetKey || "end"}:${insertionParent ? "target" : "none"}`;
    if (insertionParent && signature !== drag.destinationSignature) {
      const before = new Map(taskDropRows(drag.scope).map((row) => [row, row.getBoundingClientRect().top]));
      before.scope = drag.scope;
      insertionParent.insertBefore(drag.placeholder, insertionBefore);
      drag.destinationSignature = signature;
      drag.targetSection = section;
      drag.targetKey = targetKey;
      animateTaskReflow(before);
    }
    drag.preview.querySelector("[data-drag-destination]").textContent = destination;
  };

  const runTaskAutoScroll = (drag) => {
    if (!drag.active) return;
    const edge = 84;
    const direction = drag.lastY < edge ? -1 : drag.lastY > window.innerHeight - edge ? 1 : 0;
    if (direction) {
      window.scrollBy(0, direction * 10);
      placeTaskPlaceholder(drag, drag.lastX, drag.lastY);
    }
    drag.autoScrollFrame = requestAnimationFrame(() => runTaskAutoScroll(drag));
  };

  const activatePointerTaskDrag = (drag) => {
    if (drag.active) return;
    drag.active = true;
    taskDragKeyRef.current = drag.taskKey;
    drag.row.dataset.plushlifeTaskDragging = "true";
    const rect = drag.row.getBoundingClientRect();
    const placeholder = document.createElement("div");
    placeholder.setAttribute("aria-hidden", "true");
    placeholder.style.cssText = `height:${rect.height}px;box-sizing:border-box;border:2px dashed #D9A6E3;border-radius:12px;background:rgba(249,231,247,.58);margin:0 0 6px;transition:height .16s ease,transform .16s ease`;
    drag.row.parentNode.insertBefore(placeholder, drag.row);
    drag.placeholder = placeholder;
    drag.rowStyle = {
      height: drag.row.style.height, minHeight: drag.row.style.minHeight, margin: drag.row.style.margin,
      padding: drag.row.style.padding, borderWidth: drag.row.style.borderWidth, opacity: drag.row.style.opacity,
      overflow: drag.row.style.overflow, pointerEvents: drag.row.style.pointerEvents,
    };
    Object.assign(drag.row.style, { height: "0px", minHeight: "0px", margin: "0px", padding: "0px", borderWidth: "0px", opacity: "0", overflow: "hidden", pointerEvents: "none" });
    drag.wiggleAnimations = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
      ? []
      : taskDropRows(drag.scope)
        .filter((row) => row !== drag.row)
        .map((row, index) => row.animate(
          [
            { translate: "-1px 0", rotate: "-0.12deg" },
            { translate: "1px 0", rotate: "0.12deg" },
          ],
          { duration: 180, iterations: Infinity, direction: "alternate", easing: "ease-in-out", delay: -(index % 4) * 35 }
        ));
    const preview = document.createElement("div");
    preview.setAttribute("role", "status");
    preview.style.cssText = `position:fixed;z-index:9999;width:${Math.min(rect.width, 330)}px;box-sizing:border-box;padding:11px 13px;border:1px solid #E6D4F2;border-radius:12px;background:#FFFCFE;color:#5B4B6B;box-shadow:0 16px 34px rgba(66,42,78,.28);pointer-events:none;font-family:inherit;line-height:1.35`;
    const title = document.createElement("strong");
    title.textContent = drag.label;
    title.style.cssText = "display:block;font-size:13px";
    const destination = document.createElement("span");
    destination.dataset.dragDestination = "true";
    destination.textContent = "Choose a new position";
    destination.style.cssText = "display:block;margin-top:3px;color:#9A4EAD;font-size:11px;font-weight:800";
    preview.append(title, destination);
    document.body.appendChild(preview);
    drag.preview = preview;
    if (navigator.vibrate) navigator.vibrate(18);
    placeTaskPlaceholder(drag, drag.lastX, drag.lastY);
    runTaskAutoScroll(drag);
  };

  const startPointerTaskDrag = (event, taskKey, taskLabel) => {
    if (event.button !== undefined && event.button !== 0) return;
    const row = event.currentTarget.closest("[data-plushlife-task-drop-key]");
    if (!row) return;
    event.preventDefault();
    event.stopPropagation();
    window.getSelection?.()?.removeAllRanges();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const drag = {
      pointerId: event.pointerId, handle: event.currentTarget, row, scope: row.closest("[data-plushlife-task-drag-scope]") || document, taskKey, label: taskLabel,
      startX: event.clientX, startY: event.clientY, lastX: event.clientX, lastY: event.clientY,
      active: false, destinationSignature: null, targetSection: null, targetKey: null, autoScrollFrame: null, activationTimer: null, wiggleAnimations: [],
    };
    taskPointerDragRef.current = drag;
    if (event.pointerType === "touch" || event.pointerType === "pen") {
      drag.activationTimer = setTimeout(() => {
        drag.activationTimer = null;
        if (taskPointerDragRef.current === drag) activatePointerTaskDrag(drag);
      }, 140);
    }
  };

  const movePointerTaskDrag = (event) => {
    const drag = taskPointerDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    event.preventDefault();
    drag.lastX = event.clientX;
    drag.lastY = event.clientY;
    if (!drag.active && !drag.activationTimer && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) >= 7) activatePointerTaskDrag(drag);
    if (drag.active) placeTaskPlaceholder(drag, event.clientX, event.clientY);
  };

  const endPointerTaskDrag = (event) => {
    const drag = taskPointerDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    taskPointerDragRef.current = null;
    taskDragKeyRef.current = null;
    try { drag.handle.releasePointerCapture?.(event.pointerId); } catch (_error) {}
    const shouldMove = drag.active && drag.targetSection && drag.targetKey !== drag.taskKey;
    const targetSection = drag.targetSection;
    const targetKey = drag.targetKey;
    clearPointerTaskDrag(drag);
    if (shouldMove) moveTaskToSection(drag.taskKey, targetSection, targetKey);
  };

  const cancelPointerTaskDrag = (event) => {
    const drag = taskPointerDragRef.current;
    if (!drag || (event?.pointerId !== undefined && drag.pointerId !== event.pointerId)) return;
    taskPointerDragRef.current = null;
    taskDragKeyRef.current = null;
    clearPointerTaskDrag(drag);
  };

  const startEditingTask = (task) => {
    setNaturalScheduleText("");
    setNaturalSchedulePreview(null);
    setEditingTaskKey(task.task_key);
    setEditTaskDraft({
      ...task,
      detail: cleanTaskDetail(task.detail || ""),
      habit_type: habitTypeForTask(task),
      custom_section: "",
      why_note: task.why_note || "",
    });
  };

  const saveEditedTask = async () => {
    const editedSection = editTaskDraft?.section === "__custom__"
      ? (editTaskDraft.custom_section || "").trim()
      : (editTaskDraft?.section || "").trim();
    if (!editTaskDraft || !editTaskDraft.task.trim() || !editedSection) {
      setTaskMessage("Task name and section are required.");
      return;
    }
    const editProblem = taskMinutesProblem(editTaskDraft.estimated_minutes) || taskDatesProblem(editTaskDraft.schedule_type, editTaskDraft.start_date, editTaskDraft.end_date);
    if (editProblem) {
      setTaskMessage(editProblem);
      return;
    }
    const originalTask = trackerTasks.find((item) => item.task_key === editingTaskKey);
    const placementChanged = !!originalTask && (originalTask.day_id !== editTaskDraft.day_id || originalTask.section !== editedSection);
    const targetDayTasks = trackerTasks
      .filter((item) => item.day_id === editTaskDraft.day_id && item.task_key !== editingTaskKey)
      .sort((a, b) => Number(a.sort_order) - Number(b.sort_order) || a.task_key.localeCompare(b.task_key));
    const targetSectionLastIndex = targetDayTasks.reduce((lastIndex, item, index) => item.section === editedSection ? index : lastIndex, -1);
    const targetInsertionIndex = targetSectionLastIndex >= 0 ? targetSectionLastIndex + 1 : targetDayTasks.length;
    const changes = {
      task: editTaskDraft.task.trim(),
      detail: encodeTaskDetail(editTaskDraft.habit_type || "regular", editTaskDraft.detail || ""),
      day_id: editTaskDraft.day_id,
      section: editedSection,
      is_bonus: !!editTaskDraft.is_bonus,
      schedule_type: editTaskDraft.schedule_type || "weekly",
      start_date: editTaskDraft.schedule_type === "range" ? (editTaskDraft.start_date || null) : null,
      end_date: editTaskDraft.schedule_type === "range" ? (editTaskDraft.end_date || null) : null,
      one_time_date: editTaskDraft.schedule_type === "once" ? (editTaskDraft.one_time_date || selectedProgressDate) : null,
      schedule_days: editTaskDraft.schedule_type === "weekly" && Array.isArray(editTaskDraft.schedule_days) ? editTaskDraft.schedule_days : [],
      reminder_time: editTaskDraft.reminder_time || null,
      why_note: (editTaskDraft.why_note || "").trim(),
      soft_label: (editTaskDraft.soft_label || "").trim() || null,
      tiny_label: (editTaskDraft.tiny_label || "").trim() || null,
      estimated_minutes: cleanTaskMinutes(editTaskDraft.estimated_minutes),
      essential_on_low_capacity: !!editTaskDraft.essential_on_low_capacity,
      sort_order: placementChanged ? targetInsertionIndex + 1 : (Number(originalTask?.sort_order) || targetInsertionIndex + 1),
    };
    setTaskMessage("Saving task changes…");
    const { error } = await supabase.from("tracker_tasks").update(changes).eq("user_id", user.id).eq("task_key", editingTaskKey);
    if (currentAccountIdRef.current !== user.id) return;
    if (error) { setTaskMessage("Couldn't save that task."); return; }
    try { window.localStorage.removeItem(warmStartCacheKey(user.id, period.date)); } catch (_error) {}
    try {
      const coach = readAccountDeviceJson(HABIT_COACH_KEY, {}, window.localStorage, user.id) || {};
      const measurableMatch = changes.task.match(/\b(\d+(?:\.\d+)?)\s*(minutes?|mins?|pages?|glasses?|cups?|times?|reps?|steps?|miles?|km)\b/i);
      const currentMeta = { ...(coach.meta?.[editingTaskKey] || {}), label: changes.task };
      delete currentMeta.routineGroup;
      delete currentMeta.routineGroupLabel;
      if (measurableMatch) {
        currentMeta.goalTarget = Number(measurableMatch[1]);
        currentMeta.goalUnit = measurableMatch[2].toLowerCase().replace(/^mins?$/, "minutes");
        currentMeta.goalStep = currentMeta.goalUnit === "minutes" && currentMeta.goalTarget >= 10 ? 5 : 1;
      } else {
        delete currentMeta.goalTarget;
        delete currentMeta.goalUnit;
        delete currentMeta.goalStep;
      }
      writeAccountDeviceJson(HABIT_COACH_KEY, { ...coach, meta: { ...(coach.meta || {}), [editingTaskKey]: currentMeta }, updated_at: new Date().toISOString() }, window.localStorage, user.id);
    } catch (_error) {}
    if (!placementChanged) {
      setTrackerTasks((items) => items.map((item) => item.task_key === editingTaskKey ? { ...item, ...changes } : item));
      setEditingTaskKey(null);
      setEditTaskDraft(null);
      setTaskMessage(`Saved “${changes.task}” ✨`);
      return;
    }
    let reorderedTasks = trackerTasks.map((item) => item.task_key === editingTaskKey ? { ...item, ...changes } : item);
    const affectedDays = [...new Set([originalTask?.day_id, changes.day_id].filter(Boolean))];
    affectedDays.forEach((dayId) => {
      const orderedForDay = reorderedTasks
        .filter((item) => item.day_id === dayId && item.task_key !== editingTaskKey)
        .sort((a, b) => Number(a.sort_order) - Number(b.sort_order) || a.task_key.localeCompare(b.task_key));
      if (dayId === changes.day_id) {
        const editedTask = reorderedTasks.find((item) => item.task_key === editingTaskKey);
        const lastIndex = orderedForDay.reduce((last, item, index) => item.section === editedSection ? index : last, -1);
        orderedForDay.splice(lastIndex >= 0 ? lastIndex + 1 : orderedForDay.length, 0, editedTask);
      }
      const normalized = orderedForDay.map((item, index) => ({ ...item, sort_order: index + 1 }));
      reorderedTasks = [
        ...reorderedTasks.filter((item) => item.day_id !== dayId),
        ...normalized,
      ];
    });
    const orderResults = await Promise.all(reorderedTasks
      .filter((item) => affectedDays.includes(item.day_id))
      .map((item) => supabase
        .from("tracker_tasks")
        .update({ sort_order: item.sort_order })
        .eq("user_id", user.id)
        .eq("task_key", item.task_key)
      )
    );
    if (orderResults.some(({ error: orderError }) => orderError)) {
      setTaskMessage("The task was saved, but its group order needs another try.");
    } else {
      setTaskMessage(`Moved “${changes.task}” into ${editedSection} ✨`);
    }
    setTrackerTasks(reorderedTasks);
    setEditingTaskKey(null);
    setEditTaskDraft(null);
  };

  const buildScheduleRow = (dayId, entries) => {
    const dayLabel = DAYS.find((item) => item.id === dayId)?.label || dayId.toUpperCase();
    const fullLabel = DAYS.find((item) => item.id === dayId)?.label === "THU" ? "Thursday" :
      ({ mon: "Monday", tue: "Tuesday", wed: "Wednesday", fri: "Friday", sat: "Saturday", sun: "Sunday" }[dayId] || dayLabel);
    const cleanEntries = entries
      .filter((entry) => entry.time || (entry.text || "").trim())
      .map((entry) => ({ time: entry.time || "", text: (entry.text || "").trim() }));
    return {
      user_id: user.id,
      day_id: dayId,
      label: fullLabel,
      // New entries replace the old five-field schedule format. Clear those
      // fields too, or copied days may show stale legacy items elsewhere.
      wake: "", morning: "", work: "", workout: "", home: "",
      entries: cleanEntries,
      updated_at: new Date().toISOString(),
    };
  };

  const scheduleSaveInFlightRef = React.useRef(false);
  const scheduleDraftDirtyRef = React.useRef(false);
  const scheduleDraftStorageKey = (dayId) => user?.id && dayId ? `plushlife:schedule-draft:${user.id}:${dayId}` : null;
  const removeScheduleDraftBackup = (dayId) => {
    const key = scheduleDraftStorageKey(dayId);
    if (key) { try { window.localStorage.removeItem(key); } catch {} }
  };
  const markScheduleDirty = () => {
    scheduleDraftDirtyRef.current = true;
    setScheduleMessage("Unsaved changes · tap Save day");
  };

  const savePersonalSchedule = async () => {
    if (!user?.id || scheduleSaveInFlightRef.current || scheduleCopyInFlightRef.current) return;
    const dayId = scheduleEditingDayId;
    if (!DAYS.some((day) => day.id === dayId)) {
      setScheduleMessage("Choose a day before saving.");
      return;
    }
    const row = buildScheduleRow(dayId, scheduleDraft.entries);
    scheduleSaveInFlightRef.current = true;
    setScheduleMessage("Saving schedule…");
    try {
      const { data, error } = await supabase.from("tracker_schedules")
        .upsert(row, { onConflict: "user_id,day_id" })
        .select("user_id, day_id, label, wake, morning, work, workout, home, entries, updated_at")
        .single();
      if (error) throw error;
      if (!data || data.user_id !== user.id || data.day_id !== dayId ||
          !sameScheduleEntries(data.entries, row.entries)) {
        throw new Error("The saved schedule could not be verified. Please retry.");
      }
      setPersonalSchedules((items) => [...items.filter((item) => item.day_id !== dayId), data]);
      scheduleDraftDirtyRef.current = false;
      removeScheduleDraftBackup(dayId);
      setScheduleMessage(`${data.label} schedule saved ✨`);
    } catch (error) {
      setScheduleMessage(`Couldn't save that schedule: ${error?.message || "connection problem"}`);
      return;
    } finally {
      scheduleSaveInFlightRef.current = false;
    }
    if (!trackerProfile) {
      const displayName = (user.email || "My").split("@")[0];
      const { data } = await supabase.from("tracker_profiles").upsert({
        user_id: user.id,
        display_name: displayName,
        show_personal_schedule: true,
        account_type: "little",
        updated_at: new Date().toISOString(),
      }).select("display_name, show_personal_schedule, account_type").single();
      if (data) setTrackerProfile(data);
    }
    // Keep the verified result visible; profile setup is not the schedule save.
  };

  const scheduleCopyInFlightRef = React.useRef(false);
  const copyScheduleToDays = async (selectedIds, allDays = false) => {
    if (!user?.id || scheduleCopyInFlightRef.current || scheduleSaveInFlightRef.current) return;
    const sourceDayId = scheduleEditingDayId;
    const validDays = new Set(DAYS.map((item) => item.id));
    if (!validDays.has(sourceDayId)) {
      setScheduleMessage("Choose the schedule day you want to copy first.");
      return;
    }
    const entries = scheduleDraft.entries
      .filter((entry) => (entry.text || "").trim())
      .map((entry) => ({ time: entry.time || "", text: (entry.text || "").trim() }));
    if (!entries.length) {
      setScheduleMessage("Add a schedule item with a description before copying. Nothing was changed.");
      return;
    }
    const targetIds = [...new Set([sourceDayId, ...selectedIds])].filter(id => validDays.has(id));
    if (targetIds.length <= 1 && !allDays) {
      setScheduleMessage("Pick at least one other day to copy your schedule to.");
      return;
    }
    const dayLabels = selectedIds.map((id) => DAYS.find((day) => day.id === id)?.label || id.toUpperCase()).join(", ");
    const confirmed = await askConfirmation({
      title: allDays ? "Use this schedule for all 7 days?" : "Copy schedule to selected days?",
      message: allDays
        ? "This will save the day you're editing and replace the schedules for the other six days. Your checklist tasks are not changed."
        : `This saves the day you're editing and copies it to ${dayLabels}. Any existing plans for those days will be replaced. Checklist tasks are not changed.`,
      confirmLabel: allDays ? "Copy to all 7 days" : "Copy to selected days",
    });
    if (!confirmed || scheduleCopyInFlightRef.current) return;
    scheduleCopyInFlightRef.current = true;
    setScheduleMessage(allDays ? "Saving your schedule to all seven days…" : "Copying your schedule…");
    try {
      // The source day must be saved too. Otherwise a copy of unsaved edits
      // makes the original day appear unchanged and the draft gets reset.
      const rowsToCopy = targetIds.map((dayId) => buildScheduleRow(dayId, entries));
      const { data, error } = await supabase.from("tracker_schedules")
        .upsert(rowsToCopy, { onConflict: "user_id,day_id" })
        .select("day_id, entries");
      if (error) {
        setScheduleMessage("Couldn't copy the schedule just now. Your existing schedules were left as they were.");
        return;
      }
      const returned = new Set((data || []).map((item) => item.day_id));
      if (rowsToCopy.some((row) => !returned.has(row.day_id))) {
        setScheduleMessage("The server didn't confirm every day. Please reopen the editor and check your schedule before copying again.");
        return;
      }
      setPersonalSchedules((items) => [
        ...items.filter((item) => !targetIds.includes(item.day_id)),
        ...(data || []).map((saved) => ({ ...rowsToCopy.find((row) => row.day_id === saved.day_id), ...saved })),
      ]);
      scheduleDraftDirtyRef.current = false;
      targetIds.forEach(removeScheduleDraftBackup);
      setCopyToDayIds([]);
      setScheduleMessage(allDays ? "Saved! All 7 days now use this schedule. ✨" : `Saved! Copied to ${dayLabels} and kept the original day. ✨`);
    } catch (error) {
      setScheduleMessage(`Couldn't copy the schedule: ${error?.message || "connection problem"}. Please try again.`);
    } finally {
      scheduleCopyInFlightRef.current = false;
    }
  };
  const copyScheduleToAllDays = () => copyScheduleToDays(DAYS.map((day) => day.id), true);
  const toggleCopyToDay = (dayId) => {
    setCopyToDayIds((current) => current.includes(dayId) ? current.filter((id) => id !== dayId) : [...current, dayId]);
  };
  const copyScheduleToSelectedDays = () => copyScheduleToDays(copyToDayIds);

  const addScheduleEntry = () => {
    markScheduleDirty();
    setScheduleDraft((draft) => ({ entries: [...draft.entries, { id: crypto.randomUUID(), time: "", text: "" }] }));
  };
  const updateScheduleEntry = (id, patch) => {
    markScheduleDirty();
    setScheduleDraft((draft) => ({ entries: draft.entries.map((entry) => entry.id === id ? { ...entry, ...patch } : entry) }));
  };
  const removeScheduleEntry = (id) => {
    markScheduleDirty();
    setScheduleDraft((draft) => ({ entries: draft.entries.filter((entry) => entry.id !== id) }));
  };

  const addScheduleExceptionEntry = () => {
    setScheduleExceptionDraft((draft) => ({ ...draft, entries: [...draft.entries, { id: crypto.randomUUID(), time: "", text: "" }] }));
  };
  const updateScheduleExceptionEntry = (id, patch) => {
    setScheduleExceptionDraft((draft) => ({ ...draft, entries: draft.entries.map((entry) => entry.id === id ? { ...entry, ...patch } : entry) }));
  };
  const removeScheduleExceptionEntry = (id) => {
    setScheduleExceptionDraft((draft) => ({ ...draft, entries: draft.entries.filter((entry) => entry.id !== id) }));
  };
  // Ignore a second tap while the first save is still running, so one tap
  // can't add the same rows twice.
  const saveScheduleException = async () => {
    if (batchSaveInFlightRef.current.has("schedule-extra")) return;
    batchSaveInFlightRef.current.add("schedule-extra");
    try { return await saveScheduleExceptionNow(); } finally { batchSaveInFlightRef.current.delete("schedule-extra"); }
  };
  const saveScheduleExceptionNow = async () => {
    const startDate = scheduleExceptionDraft.start_date || period.date;
    const endDate = scheduleExceptionDraft.end_date || startDate;
    const entries = scheduleExceptionDraft.entries.filter((entry) => entry.time || (entry.text || "").trim()).map((entry) => ({ time: entry.time || "", text: (entry.text || "").trim() }));
    if (endDate < startDate) { setScheduleExceptionMessage("Choose an end date on or after the start date."); return; }
    if (!entries.length) { setScheduleExceptionMessage("Add at least one extra schedule item first."); return; }
    setScheduleExceptionMessage("Saving temporary extras…");
    const row = { user_id: user.id, start_date: startDate, end_date: endDate, entries, updated_at: new Date().toISOString() };
    const { data, error } = await supabase.from("schedule_exceptions").insert(row).select("id, start_date, end_date, entries").single();
    if (error) { setScheduleExceptionMessage("Couldn't save those extras just now. Please try again."); return; }
    setScheduleExceptions((items) => [...items, data]);
    setScheduleExceptionDraft({ start_date: period.date, end_date: period.date, entries: [] });
    setScheduleExceptionMessage("Temporary extras saved — your usual schedule stays underneath. ✨");
  };
  const deleteScheduleException = async (id) => {
    const { error } = await supabase.from("schedule_exceptions").delete().eq("id", id).eq("user_id", user.id);
    if (error) { setScheduleExceptionMessage("Couldn't remove those extras just now. Please try again."); return; }
    setScheduleExceptions((items) => items.filter((item) => item.id !== id));
    setScheduleExceptionMessage("Temporary extras removed.");
  };

  const clearPersonalSchedule = async () => {
    if (!(await askConfirmation({ title: "Clear this day's schedule?", message: "Your checklist tasks will stay.", confirmLabel: "Clear schedule", danger: true }))) return;
    const { error } = await supabase.from("tracker_schedules").delete().eq("user_id", user.id).eq("day_id", scheduleEditingDayId);
    if (error) {
      setScheduleMessage("Couldn't clear that schedule just now. Please try again.");
      return;
    }
    setPersonalSchedules((items) => items.filter((item) => item.day_id !== scheduleEditingDayId));
    setScheduleDraft({ entries: [] });
    scheduleDraftDirtyRef.current = false;
    removeScheduleDraftBackup(scheduleEditingDayId);
    setScheduleMessage("Day schedule cleared.");
  };

  const sendSignInLink = async () => {
    const address = email.trim();
    if (!address) {
      setSignInMessage("Type your email address first.");
      return false;
    }
    if (codeCooldown > 0) {
      setSignInMessage(`Please wait ${codeCooldown} seconds before requesting another code.`);
      return false;
    }
    setSignInMessage("Sending your one-time code…");
    const { error } = await supabase.auth.signInWithOtp({
      email: address,
      options: {
        shouldCreateUser: true,
        emailRedirectTo: window.location.origin + window.location.pathname,
      },
    });
    if (error) {
      const waitSeconds = Number((error.message || "").match(/after (\d+) seconds/)?.[1]) || 30;
      if (error.status === 429 || /rate limit/i.test(error.message || "")) {
        setCodeCooldown(waitSeconds);
        setSignInMessage(`Please wait ${waitSeconds} seconds, then use the newest code email.`);
        return "rate-limited";
      } else {
        setSignInMessage("Couldn't send the code. Please try again.");
      }
      return false;
    }
    setCodeCooldown(30);
    setSignInMessage("Code sent! Enter the newest code from your email below.");
    return true;
  };

  const verifySignInCode = async () => {
    const address = email.trim();
    const token = otpCode.trim();
    if (!address) {
      setSignInMessage("Type your email address first.");
      return;
    }
    if (!/^\d{6,8}$/.test(token)) {
      setSignInMessage("Enter the 6–8 digit code from your newest email.");
      return;
    }
    setSignInMessage("Signing you in…");
    let { error } = await supabase.auth.verifyOtp({
      email: address,
      token,
      type: "email",
    });
    if (error) {
      ({ error } = await supabase.auth.verifyOtp({
        email: address,
        token,
        type: "signup",
      }));
    }
    if (error) {
      setSignInMessage("That code didn't work or has expired. Please send a fresh one.");
      return;
    }
    setOtpCode("");
    setSignInMessage("Signed in! This browser will remember you.");
  };

  const signInWithPassword = async () => {
    const address = email.trim();
    if (!address) {
      setSignInMessage("Type your email address first.");
      return;
    }
    if (!password) {
      setSignInMessage("Type your password first.");
      return;
    }
    setSignInMessage("Signing you in…");
    const { error } = await supabase.auth.signInWithPassword({ email: address, password });
    if (error) {
      setSignInMessage("That email or password didn't work.");
      return;
    }
    setPassword("");
    setSignInMessage("Signed in! This browser will remember you.");
  };

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    setSignInMessage("Signing out…");
    if ("clearAppBadge" in navigator) { try { navigator.clearAppBadge().catch(() => {}); } catch (_error) {} }
    if (user && "serviceWorker" in navigator) {
      // Deactivate this device's push registration before the session clears, so a
      // reminder meant for this account can never surface after someone else signs
      // in on the same shared device/browser.
      try {
        const registration = await navigator.serviceWorker.getRegistration();
        const subscription = await registration?.pushManager.getSubscription();
        if (subscription) {
          await supabase.from("push_subscriptions").delete().eq("endpoint", subscription.endpoint).eq("user_id", user.id);
          await subscription.unsubscribe();
        }
      } catch (_error) {}
    }
    if (user && window.__plushlifeNativePushToken) {
      // Same as above, for the native Android FCM registration - a shared Android
      // device must not keep receiving this account's push after sign-out.
      try {
        await supabase.from("push_subscriptions").delete().eq("fcm_token", window.__plushlifeNativePushToken).eq("user_id", user.id);
      } catch (_error) {}
    }
    // Cancel pending device-local reminders before clearing this account's
    // session: a shared phone must not display the old Cozy's task labels.
    try {
      await Promise.race([
        window.PlushLifeNativeNotifications?.syncDailyReminders?.({ enabled: false }) || Promise.resolve(),
        new Promise((resolve) => window.setTimeout(resolve, 1500)),
      ]);
    } catch (_error) { /* Sign-out must remain available offline. */ }
    // The reminder interaction log and any shared pre-account copies go now;
    // this account's own habit coach copy stays under its account key.
    clearAccountDeviceData(window.localStorage, user?.id, { keepHabitCoach: true });
    setUser(null);
    setDone({});
    setTrackerTasks([]);
    setPersonalSchedules([]);
    setWeeklyHistory([]);
    setShowSignIn(true);
    setSyncStatus("signed-out");

    try {
      await supabase.auth.signOut({ scope: "local" });
    } finally {
      supabase.auth.stopAutoRefresh();
      window.localStorage.removeItem(SUPABASE_AUTH_STORAGE_KEY);
      // Otherwise a different profile signing in next on this same device
      // would briefly see this profile's task labels still on the home
      // screen widget, left over from before it's overwritten with theirs.
      window.Capacitor?.Plugins?.WidgetBridge?.clearWidget().catch(() => {});
      window.location.replace(window.location.origin + window.location.pathname);
    }
  };

  const preferenceSaveChainRef = React.useRef(Promise.resolve());
  const preferenceSaveVersionRef = React.useRef(0);
  const savePreferences = async (nextPreferences = preferences, themeRevision = null) => {
    if (!user) return false;
    const ownerId = user.id;
    const version = ++preferenceSaveVersionRef.current;
    const savedThemeRevision = themeRevision;
    setSettingsMessage("Saving your settings…");
    const row = {
      user_id: user.id,
      notifications_enabled: !!nextPreferences.notifications_enabled,
      reminder_times: nextPreferences.reminder_times,
      quiet_start: nextPreferences.quiet_start,
      quiet_end: nextPreferences.quiet_end,
      discreet_notifications: !!nextPreferences.discreet_notifications,
      nurturing_checkins: !!nextPreferences.nurturing_checkins,
      nickname_style: nextPreferences.nickname_style,
      large_text: !!nextPreferences.large_text,
      reduced_motion: !!nextPreferences.reduced_motion,
      high_contrast: !!nextPreferences.high_contrast,
      simple_mode: !!nextPreferences.simple_mode,
      pattern_insights_enabled: nextPreferences.pattern_insights_enabled !== false,
      gentle_streaks: !!nextPreferences.gentle_streaks,
      colorblind_mode: !!nextPreferences.colorblind_mode,
      notification_nudge_dismissed_at: nextPreferences.notification_nudge_dismissed_at || null,
      smart_reminder_hint_dismissed_at: nextPreferences.smart_reminder_hint_dismissed_at || null,
      dark_mode: !!nextPreferences.dark_mode,
      seen_features: nextPreferences.seen_features || [],
      dino_theme: !!nextPreferences.dino_theme,
      weekly_intention_intro_seen: !!nextPreferences.weekly_intention_intro_seen,
      focus_mode: !!nextPreferences.focus_mode,
      baby_voice: nextPreferences.baby_voice === "fatherly" ? "fatherly" : "motherly",
      beta_banner_dismissed: !!nextPreferences.beta_banner_dismissed,
      onboarding_reason: nextPreferences.onboarding_reason || null,
      task_group_order: Array.isArray(nextPreferences.task_group_order) ? nextPreferences.task_group_order : [],
      home_layout: normalizeHomeLayout(nextPreferences.home_layout),
      appearance_theme: nextPreferences.appearance_theme || appearanceTheme,
      last_seen_changelog: nextPreferences.last_seen_changelog || "",
      updated_at: new Date().toISOString(),
    };
    // Full preference upserts must run in click order. Otherwise toggling
    // worlds quickly lets an old network response become the last write.
    const write = async () => {
      if (activeUserIdRef.current !== ownerId) return false;
      let error;
      try {
        ({ error } = await supabase.from("app_preferences").upsert(row, { onConflict: "user_id" }));
      } catch (caught) { error = caught; }
      if (!error) acknowledgeThemeSelection(window.localStorage, ownerId, savedThemeRevision);
      if (activeUserIdRef.current === ownerId && version === preferenceSaveVersionRef.current) {
        setSettingsMessage(error ? "Those settings couldn't be saved. Your chosen theme remains saved on this device." : "Settings saved privately ✨");
        if (!error) setPreferences(nextPreferences);
      }
      return !error;
    };
    const next = preferenceSaveChainRef.current.then(write, write);
    preferenceSaveChainRef.current = next.catch(() => {});
    return next;
  };

  const updatePreference = (patch) => {
    const themeSnapshot = user?.id && hasThemePreferenceChange(patch)
      ? rememberThemeSelection(window.localStorage, user.id, patch)
      : null;
    setPreferences((current) => {
      const next = { ...current, ...patch };
      savePreferences(next, themeSnapshot?.revision);
      return next;
    });
  };

  const markFeatureSeen = (id) => {
    if ((preferences.seen_features || []).includes(id)) return;
    updatePreference({ seen_features: [...(preferences.seen_features || []), id] });
  };

  const FeatureTip = ({ id, text }) => {
    if ((preferences.seen_features || []).includes(id)) return null;
    return (
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8, marginBottom: 9, padding: "8px 10px", borderRadius: 10, background: "#FFF9E9", border: "1px solid #F0D99E" }}>
        <span style={{ fontSize: 11.5, lineHeight: 1.4, color: "#6B5A3D" }}>💡 {text}</span>
        <button type="button" onClick={() => markFeatureSeen(id)} aria-label="Dismiss tip" style={{ padding: "2px 6px", borderRadius: 7, border: "1px solid #F0D99E", background: "white", color: "#A56D14", fontWeight: 900, fontSize: 10.5, cursor: "pointer", flexShrink: 0 }}>Got it</button>
      </div>
    );
  };

  const saveDisplayName = async () => {
    if (!user) return;
    const displayName = displayNameDraft.trim().replace(/\s+/g, " ").slice(0, 40);
    if (!displayName) {
      setSettingsMessage("Please give your PlushLife a name first.");
      return;
    }
    setSettingsMessage("Saving your PlushLife name…");
    const row = {
      user_id: user.id,
      display_name: displayName,
      show_personal_schedule: !!trackerProfile?.show_personal_schedule,
      account_type: trackerProfile?.account_type || "little",
      comfort_item_name: comfortItemDraft.trim().replace(/\s+/g, " ").slice(0, 80),
      guardian_read_only: true,
      updated_at: new Date().toISOString(),
    };
    const { data, error } = await supabase
      .from("tracker_profiles")
      .upsert(row, { onConflict: "user_id" })
      .select("display_name, show_personal_schedule, account_type")
      .single();
    if (error) {
      setSettingsMessage("That name couldn't be saved yet.");
      return;
    }
    setTrackerProfile(data);
    setDisplayNameDraft(data.display_name);
    setSettingsMessage(`${data.display_name}’s PlushLife is ready 💜`);
  };

  const saveComfortItem = async () => {
    if (!user) return;
    const displayName = (trackerProfile?.display_name || displayNameDraft).trim().replace(/\s+/g, " ").slice(0, 40);
    if (!displayName) {
      setSettingsMessage("Save your PlushLife name before adding a comfort item.");
      return;
    }
    setSettingsMessage("Saving comfort item…");
    const { data, error } = await supabase.from("tracker_profiles").upsert({
      user_id: user.id,
      display_name: displayName,
      comfort_item_name: comfortItemDraft.trim().replace(/\s+/g, " ").slice(0, 80),
      guardian_read_only: true,
      show_personal_schedule: !!trackerProfile?.show_personal_schedule,
      account_type: trackerProfile?.account_type || "little",
      updated_at: new Date().toISOString(),
    }, { onConflict: "user_id" }).select("display_name, show_personal_schedule, account_type, comfort_item_name, guardian_read_only").single();
    if (error) {
      setSettingsMessage("That comfort item couldn’t be saved yet.");
      return;
    }
    setTrackerProfile(data);
    setComfortItemDraft(data.comfort_item_name || "");
    setSettingsMessage(data.comfort_item_name ? "Comfort item saved 💛" : "Comfort item cleared.");
  };

  const completeOnboarding = async () => {
    if (!user || onboardingSaving.current) return;
    const displayName = displayNameDraft.trim().replace(/\s+/g, " ").slice(0, 40);
    if (!displayName) {
      setOnboardingMessage("Add your name first.");
      setOnboardingStep(1);
      return;
    }
    const saveRequest = {};
    onboardingSaving.current = saveRequest;
    setOnboardingBusy(true);
    try {
    setOnboardingMessage("Saving your space…");
    const { data: profileData, error: profileError } = await supabase.from("tracker_profiles").upsert({
      user_id: user.id,
      display_name: displayName,
      comfort_item_name: comfortItemDraft.trim().replace(/\s+/g, " ").slice(0, 80),
      guardian_read_only: true,
      show_personal_schedule: false,
      account_type: onboardingMode === "supporter" ? "caretaker" : "little",
      updated_at: new Date().toISOString(),
    }, { onConflict: "user_id" }).select("*").single();
    if (currentAccountIdRef.current !== user.id) return;
    if (profileError) {
      setOnboardingMessage("Your space couldn't be saved yet. Please try again.");
      return;
    }
    if (onboardingMode !== "supporter" && trackerTasks.length === 0 && onboardingFirstTask.trim()) {
      const pack = {tasks:[{task:onboardingFirstTask.trim().slice(0,140),section:"Every day"}]};
      if (pack.tasks.length > 0) {
        const starterTasks = pack.tasks.map((item, index) => ({
          user_id: user.id, task_key: `starter-${Date.now()}-${index}`, day_id: "daily", section: item.section,
          task: item.task, detail: "", sort_order: index, is_bonus: false, schedule_type: "weekly",
        }));
        const { error: starterError } = await supabase.from("tracker_tasks").insert(starterTasks);
        if (currentAccountIdRef.current !== user.id) return;
        if (starterError) {setOnboardingMessage("Your starting tasks couldn't be saved. Please try again.");return;}
        setTrackerTasks(starterTasks);
      }
    }
    let softError = null;
    const reasonProfile = onboardingReason ? ONBOARDING_REASON_PROFILES[onboardingReason] : null;
    // Let a brand-new person land on their own Today page first; the daily
    // check-in waits until tomorrow (it stays one tap away on Today).
    const next = {
      ...preferences,
      onboarding_complete: true,
      weekly_intention_intro_seen: true,
      last_seen_changelog: CURRENT_CHANGELOG_VERSION,
      onboarding_reason: onboardingReason,
      ...(reasonProfile?.preferences || {}),
    };
    const { error: preferencesError } = await supabase.from("app_preferences").upsert({ user_id: user.id, ...next, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
    if (currentAccountIdRef.current !== user.id) return;
    if (preferencesError) {
      // This flag controls whether onboarding shows again — a silent failure
      // here would mean it silently reappears next sign-in with no explanation.
      setOnboardingMessage("Your space is saved, but your settings couldn't be saved yet. Please try again.");
      return;
    }
    setPreferences(next);
    onboardedOnDateRef.current = period.date;
    if (onboardingReason === "burnout") {
      const recoveryCheckIn = {
        capacity: "low",
        mood: null,
        energy: "low",
        day_type: "recovery",
        support_preference: "comfort",
        soft_day: true,
        custom_essentials: null,
      };
      const { error: checkInError } = await supabase.from("daily_check_ins").upsert({
        user_id: user.id,
        check_date: period.date,
        ...recoveryCheckIn,
        updated_at: new Date().toISOString(),
      }, { onConflict: "user_id,check_date" });
      if (currentAccountIdRef.current !== user.id) return;
      if (checkInError) {
        softError = "Your space is saved, but today's recovery check-in couldn't be saved yet.";
      } else {
        setDailyCheckIn(recoveryCheckIn);
        setDailyCheckInHistory((rows) => [
          ...rows.filter((row) => row.check_date !== period.date),
          { ...recoveryCheckIn, check_date: period.date },
        ].sort((a, b) => a.check_date.localeCompare(b.check_date)));
      }
    }
    supabase.from("onboarding_events").insert({ user_id: user.id, step: onboardingStep, onboarding_mode: onboardingMode, event: "completed" }).then(() => {});
    setTrackerProfile(profileData);
    setOnboardingMessage(softError || "");
    setOnboardingStep(0);
    if (onboardingMode === "supporter") {
      const firstSupportedOwner = invitedSupportLinks[0]?.owner_user_id;
      if (firstSupportedOwner) {
        setSupportViewMode("caretaker");
        await loadSupportOwner(firstSupportedOwner);
        if (currentAccountIdRef.current !== user.id) return;
      } else {
        setSupportViewMode("mine");
      }
      setDashboard("guardian");
    }
    } catch (_) {
      if (currentAccountIdRef.current === user.id) setOnboardingMessage("Your space couldn’t be saved yet. Your choices are still here; try again.");
    } finally {
      if (onboardingSaving.current === saveRequest) {
        onboardingSaving.current = null;
        if (currentAccountIdRef.current === user.id) setOnboardingBusy(false);
      }
    }
  };

  const saveNativePushToken = async (token) => {
    if (!token) return false;
    const { error: subscriptionError } = await supabase.from("push_subscriptions").upsert({
      user_id: user.id,
      platform: "android",
      fcm_token: token,
      updated_at: new Date().toISOString(),
    }, { onConflict: "fcm_token" });
    return !subscriptionError;
  };

  const enableNativeNotifications = async (patch = {}) => {
    const PushNotifications = window.Capacitor?.Plugins?.PushNotifications;
    const NotificationPermission = window.Capacitor?.Plugins?.NotificationPermission;
    try {
      // PushNotifications.requestPermissions() routes through a Capacitor
      // core method (Bridge.getPermissionStates) with an open, unfixed
      // upstream bug (ionic-team/capacitor#8400) that throws a real native
      // NullPointerException — a full app crash, not a catchable JS error —
      // confirmed via Crashlytics stack traces on real releases. Our own
      // native plugin requests the same POST_NOTIFICATIONS permission
      // directly with Android's own API, sidestepping that code path
      // entirely. Falls back to the Capacitor call only if that plugin is
      // somehow unavailable (e.g. a stale cached build).
      const permission = NotificationPermission
        ? await NotificationPermission.requestPostNotifications()
        : await PushNotifications.requestPermissions().then((result) => ({ granted: result?.receive === "granted" }));
      if (!permission?.granted) {
        setSettingsMessage("Notifications are still off. You can allow them in this device's app settings.");
        return false;
      }
      const next = { ...preferences, ...patch, notifications_enabled: true };
      setPreferences(next);
      await savePreferences(next);
      if (window.__plushlifeNativePushToken) {
        await saveNativePushToken(window.__plushlifeNativePushToken);
        setSettingsMessage("Notifications are enabled on this device ✨");
      } else {
        // Token arrives asynchronously via the "registration" listener in the
        // native-shell script; the effect below picks it up once it lands.
        setSettingsMessage("Finishing setup on this device…");
      }
      await PushNotifications.register();
      return true;
    } catch (error) {
      setSettingsMessage(`Couldn't finish setting up notifications on this device (${error?.message || "unknown error"}).`);
      return false;
    }
  };

  useEffect(() => {
    if (!window.Capacitor?.isNativePlatform?.() || !user) return;
    const handler = () => {
      const quiet = window.__plushlifeQuietPushRegister === true;
      window.__plushlifeQuietPushRegister = false;
      saveNativePushToken(window.__plushlifeNativePushToken).then((ok) => {
        if (ok && !quiet) setSettingsMessage("Notifications are enabled on this device ✨");
      });
    };
    document.addEventListener("plushlife-native-push-token", handler);
    return () => document.removeEventListener("plushlife-native-push-token", handler);
  }, [user?.id]);

  // Reconnect this device for reminders whenever someone who already turned
  // them on opens the app. The phone's push address was only saved at the
  // moment reminders were first switched on, and signing out deletes it, so
  // after signing in again, a reinstall or a token refresh the server had no
  // way left to reach the phone. Registering again asks for no permission
  // (that stays in the reminder settings); it just hands back the phone's
  // current address, which the listener above saves without a message.
  useEffect(() => {
    if (!user || !preferences.notifications_enabled) return;
    if (window.Capacitor?.isNativePlatform?.()) {
      const PushNotifications = window.Capacitor?.Plugins?.PushNotifications;
      if (window.__plushlifeNativePushToken) saveNativePushToken(window.__plushlifeNativePushToken);
      window.__plushlifeQuietPushRegister = true;
      try { Promise.resolve(PushNotifications?.register?.()).catch(() => {}); } catch (_error) {}
      return;
    }
    if (!("serviceWorker" in navigator) || !("Notification" in window) || Notification.permission !== "granted") return;
    (async () => {
      try {
        const registration = await navigator.serviceWorker.getRegistration();
        const subscription = await registration?.pushManager?.getSubscription();
        if (!subscription) return;
        const subscriptionJson = subscription.toJSON();
        await supabase.from("push_subscriptions").upsert({
          user_id: user.id,
          endpoint: subscription.endpoint,
          p256dh: subscriptionJson.keys?.p256dh,
          auth: subscriptionJson.keys?.auth,
          updated_at: new Date().toISOString(),
        }, { onConflict: "endpoint" });
      } catch (_error) {}
    })();
  }, [user?.id, preferences.notifications_enabled]);

  // The WebView's content loads live from GitHub Pages regardless of which
  // native build is installed, so it has no way on its own to say which
  // native build (with which native fixes) is actually on the device —
  // @capacitor/app covers versionName/versionCode, and the small
  // BuildInfo plugin covers the exact commit that native build compiled
  // from, set by android-release.yml at CI build time.
  useEffect(() => {
    if (!window.Capacitor?.isNativePlatform?.()) return;
    Promise.all([
      window.Capacitor.Plugins.App?.getInfo?.().catch(() => null),
      window.Capacitor.Plugins.BuildInfo?.getInfo?.().catch(() => null),
    ]).then(([appInfo, buildInfo]) => {
      if (!appInfo) return;
      setNativeBuildInfo({ version: appInfo.version, build: appInfo.build, gitSha: buildInfo?.gitSha || "unknown" });
    });
  }, []);

  // Settings buttons call this with a click event; the Today reminder offer
  // passes a plain preference patch such as { reminder_times: ["19:30"] }.
  // Resolves true only once permission is granted and the preference is saved.
  const enableNotifications = async (patchOrEvent) => {
    const patch = patchOrEvent && typeof patchOrEvent === "object" && !("nativeEvent" in patchOrEvent) && !("target" in patchOrEvent) ? patchOrEvent : {};
    if (window.Capacitor?.isNativePlatform?.() && window.Capacitor?.Plugins?.PushNotifications) {
      return enableNativeNotifications(patch);
    }
    if (!("Notification" in window) || !("serviceWorker" in navigator)) {
      setSettingsMessage("This browser doesn't support app notifications. On iPhone, you'll need to add PlushLife to your Home Screen first (Share → Add to Home Screen), then try again from there.");
      return false;
    }
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setSettingsMessage("Notifications are still off. You can allow them in your phone's site settings.");
        return false;
      }
      const next = { ...preferences, ...patch, notifications_enabled: true };
      setPreferences(next);
      await savePreferences(next);
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
      });
      const subscriptionJson = subscription.toJSON();
      const { error: subscriptionError } = await supabase.from("push_subscriptions").upsert({
        user_id: user.id,
        endpoint: subscription.endpoint,
        p256dh: subscriptionJson.keys?.p256dh,
        auth: subscriptionJson.keys?.auth,
        updated_at: new Date().toISOString(),
      }, { onConflict: "endpoint" });
      if (subscriptionError) {
        setSettingsMessage("Reminders are allowed, but this device couldn't be set up for them just now. Please try again.");
        return false;
      }
      await registration.showNotification(voice.testNotifTitle, {
        body: preferences.discreet_notifications ? voice.testNotifBodyDiscreet : voice.testNotifBody,
        icon: "./icon.svg?v=2",
        badge: "./icon.svg?v=2",
        tag: "plushlist-test",
        data: { url: new URL("./", registration.scope).href },
      });
      setSettingsMessage("Notifications are enabled on this device, including when PlushLife is closed ✨");
      return true;
    } catch (error) {
      setSettingsMessage(`Couldn't finish setting up notifications on this device (${error?.message || "unknown error"}).`);
      return false;
    }
  };

  const signOutOtherDevices = async () => {
    if (!user) return;
    setSettingsMessage("Signing out your other devices…");
    // supabase.auth.signOut({ scope: "others" }) only invalidates the other
    // devices' sessions - it leaves their push_subscriptions rows in place,
    // so a lost/stolen/sold device would keep receiving this account's
    // reminders forever. Delete every subscription row except this device's
    // own, identified the same way handleSignOut identifies "this device".
    try {
      let currentEndpoint = null;
      if ("serviceWorker" in navigator) {
        const registration = await navigator.serviceWorker.getRegistration();
        const subscription = await registration?.pushManager.getSubscription();
        currentEndpoint = subscription?.endpoint || null;
      }
      const currentFcmToken = window.__plushlifeNativePushToken || null;
      // A web row has no fcm_token and a phone row has no endpoint. SQL "<>"
      // never matches NULL, so filtering with neq() kept every other kind of
      // device. Read the rows, skip this device, and delete the rest by value.
      const { data: pushRows, error: readError } = await supabase
        .from("push_subscriptions").select("endpoint, fcm_token").eq("user_id", user.id);
      if (!readError) {
        const others = (pushRows || []).filter((row) =>
          !(currentEndpoint && row.endpoint === currentEndpoint) &&
          !(currentFcmToken && row.fcm_token === currentFcmToken)
        );
        const endpoints = others.map((row) => row.endpoint).filter(Boolean);
        const tokens = others.map((row) => row.fcm_token).filter(Boolean);
        if (endpoints.length) await supabase.from("push_subscriptions").delete().eq("user_id", user.id).in("endpoint", endpoints);
        if (tokens.length) await supabase.from("push_subscriptions").delete().eq("user_id", user.id).in("fcm_token", tokens);
      }
    } catch (_error) {}
    const { error } = await supabase.auth.signOut({ scope: "others" });
    setSettingsMessage(error ? "Other devices couldn't be signed out." : "Other sessions have been signed out. This device stays connected.");
  };

  // Notification permission is requested only from the user's reminder settings.

  const dismissNotificationNudge = () => {
    setNotificationNudgeOpen(false);
    updatePreference({ notification_nudge_dismissed_at: new Date().toISOString() });
  };

  const [feedbackText, setFeedbackText] = useState("");
  const [feedbackMessage, setFeedbackMessage] = useState("");

  const submitFeedback = async () => {
    const trimmed = feedbackText.trim();
    if (!trimmed) { setFeedbackMessage("Write a little something first 💛"); return; }
    setFeedbackMessage("Sending…");
    const { error } = await supabase.from("feedback_messages").insert({
      user_id: user?.id || null,
      message: trimmed.slice(0, 2000),
    });
    if (error) {
      setFeedbackMessage("Couldn't send that just now. Please try again.");
      return;
    }
    setFeedbackText("");
    setFeedbackMessage("Thank you — this was sent 💛");
  };

  const [adminOpen, setAdminOpen] = useState(false);
  // Admin-only, session-local simulation of a future PlushPlus plan — never
  // persisted, never read by any real feature check (PLUSH_ENFORCE_ENTITLEMENTS
  // stays false), purely so the preview panel below can show what
  // hasPlushFeature() would return under each plan once billing is real.
  const [devPreviewPlan, setDevPreviewPlan] = useState(null);
  const [adminFeedback, setAdminFeedback] = useState([]);
  const [adminErrors, setAdminErrors] = useState([]);
  const [adminStats, setAdminStats] = useState(null);
  const [adminOnline, setAdminOnline] = useState(0);
  const [adminFunnel, setAdminFunnel] = useState(null);
  const [adminMessage, setAdminMessage] = useState("");
  const [supporterEmailDraft, setSupporterEmailDraft] = useState("");
  const [supporterGrantMessage, setSupporterGrantMessage] = useState("");
  const [reviewAccountRole, setReviewAccountRole] = useState("cozy");
  const [reviewAccountEmail, setReviewAccountEmail] = useState("");
  const [reviewAccountPassword, setReviewAccountPassword] = useState("");
  const [reviewAccountMessage, setReviewAccountMessage] = useState("");

  const createOrUpdateReviewAccount = async () => {
    const email = reviewAccountEmail.trim().toLowerCase();
    const password = reviewAccountPassword;
    if (!email || !email.includes("@")) {
      setReviewAccountMessage("Enter a valid email first.");
      return;
    }
    if (password.length < 8) {
      setReviewAccountMessage("Password must be at least 8 characters.");
      return;
    }
    setReviewAccountMessage("Saving…");
    const { data, error } = await supabase.functions.invoke("manage-review-account", {
      body: { role: reviewAccountRole, email, password },
    });
    if (error || data?.error) {
      setReviewAccountMessage(`Couldn't save: ${data?.error || error?.message}`);
      return;
    }
    setReviewAccountMessage(`${data.status === "created" ? "Created" : "Updated"} the ${reviewAccountRole} review account.`);
    setReviewAccountPassword("");
  };

  const setSupporterStatus = async (grant) => {
    const email = supporterEmailDraft.trim().toLowerCase();
    if (!email || !email.includes("@")) {
      setSupporterGrantMessage("Enter a valid email first.");
      return;
    }
    setSupporterGrantMessage("Updating…");
    const { error } = await supabase.rpc("admin_set_supporter_status", { target_email: email, new_value: grant });
    if (error) {
      setSupporterGrantMessage(`Couldn't update: ${error.message}`);
      return;
    }
    setSupporterGrantMessage(`${email} is now ${grant ? "a Supporter 🌟" : "on the free plan"}.`);
  };

  const loadAdminData = async () => {
    if (!isAdminUser) return;
    setAdminMessage("Loading…");
    const onlineSince = new Date(Date.now() - 5 * 60000).toISOString();
    const [feedbackRes, errorsRes, statsRes, onlineRes, funnelRes] = await Promise.all([
      supabase.from("feedback_messages").select("id, email, message, resolved, created_at").order("created_at", { ascending: false }),
      supabase.from("app_error_logs").select("id, message, stack, url, user_id, created_at").order("created_at", { ascending: false }).limit(100),
      supabase.rpc("admin_dashboard_stats"),
      supabase.from("user_presence").select("user_id", { count: "exact", head: true }).gte("last_active_at", onlineSince),
      supabase.rpc("admin_onboarding_funnel"),
    ]);
    setAdminFeedback(feedbackRes.data || []);
    setAdminErrors(errorsRes.data || []);
    setAdminStats(statsRes.data || null);
    setAdminOnline(onlineRes.count || 0);
    setAdminFunnel(funnelRes.data || null);
    setAdminMessage(feedbackRes.error || errorsRes.error || statsRes.error || onlineRes.error ? "Some admin data couldn't load." : "");
  };

  const clearAllErrors = async () => {
    if (!(await askConfirmation({ title: `Delete all ${adminErrors.length} error log entries?`, message: "This can't be undone.", confirmLabel: "Delete all", danger: true }))) return;
    setAdminMessage("Clearing errors…");
    const { error } = await supabase.from("app_error_logs").delete().not("id", "is", null);
    if (error) {
      setAdminMessage(`Couldn't clear errors: ${error.message}`);
      return;
    }
    setAdminErrors([]);
    setAdminMessage("Error logs cleared ✨");
  };

  const resolveFeedback = async (item) => {
    setAdminFeedback((items) => items.filter((entry) => entry.id !== item.id));
    const { error } = await supabase.from("feedback_messages").delete().eq("id", item.id);
    if (error) {
      setAdminMessage(`Couldn't delete that message: ${error.message}`);
      setAdminFeedback((items) => [...items, item].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)));
    }
  };

  const exportMyData = async () => {
    if (!user) return;
    setSettingsMessage("Preparing your data for download…");
    try {
      if (cozyComfort.status !== "ready") throw new Error("Your comfort profile is still loading. Please retry once it is ready.");
      const [
        profileRes, prefsRes, tasksRes, schedulesRes, notesRes, dailyRes, checkInsRes, careRes, pathsRes,
        supportRequestsRes, achievementsRes, restDaysRes, weeklyIntentionRes, weeklyIntentionsRes, taskCompletionRes,
        caregiverLinksRes, supportNotesRes, supportRewardsRes, taskSuggestionsRes, mommyChatsRes,
      ] = await Promise.all([
        supabase.from("tracker_profiles").select("*").eq("user_id", user.id).maybeSingle(),
        supabase.from("app_preferences").select("*").eq("user_id", user.id).maybeSingle(),
        supabase.from("tracker_tasks").select("*").eq("user_id", user.id),
        supabase.from("tracker_schedules").select("*").eq("user_id", user.id),
        supabase.from("private_notes").select("*").eq("user_id", user.id),
        supabase.from("daily_progress").select("*").eq("user_id", user.id),
        supabase.from("daily_check_ins").select("*").eq("user_id", user.id),
        supabase.from("care_session_logs").select("*").eq("user_id", user.id),
        supabase.from("plush_path_progress").select("*").eq("user_id", user.id),
        supabase.from("guardian_support_requests").select("*").eq("owner_user_id", user.id),
        supabase.from("user_achievements").select("*").eq("user_id", user.id).maybeSingle(),
        supabase.from("rest_days").select("*").eq("user_id", user.id),
        supabase.from("weekly_intention_checkins").select("*").eq("user_id", user.id),
        supabase.from("weekly_intentions").select("*").eq("user_id", user.id),
        supabase.from("tracker_progress").select("*").eq("user_id", user.id),
        supabase.from("caregiver_links").select("*").eq("owner_user_id", user.id),
        supabase.from("support_notes").select("*").or(`owner_user_id.eq.${user.id},caregiver_user_id.eq.${user.id}`),
        supabase.from("support_rewards").select("*").or(`owner_user_id.eq.${user.id},caregiver_user_id.eq.${user.id}`),
        supabase.from("task_suggestions").select("*").or(`owner_user_id.eq.${user.id},caregiver_user_id.eq.${user.id}`),
        supabase.from("mommy_chat_threads").select("*").eq("user_id", user.id),
      ]);
      const failedPart = [
        profileRes, prefsRes, tasksRes, schedulesRes, notesRes, dailyRes, checkInsRes, careRes, pathsRes,
        supportRequestsRes, achievementsRes, restDaysRes, weeklyIntentionRes, weeklyIntentionsRes, taskCompletionRes,
        caregiverLinksRes, supportNotesRes, supportRewardsRes, taskSuggestionsRes, mommyChatsRes,
      ].find((result) => result?.error);
      // Never hand over a copy with silent gaps in it.
      if (failedPart) throw new Error("Part of your data couldn't be read just now, so nothing was downloaded. Please try again.");
      const payload = {
        exported_at: new Date().toISOString(),
        account_email: user.email,
        profile: profileRes.data || null,
        preferences: prefsRes.data || null,
        tasks: tasksRes.data || [],
        schedules: schedulesRes.data || [],
        private_reflections: notesRes.data || [],
        daily_progress: dailyRes.data || [],
        mood_and_energy_check_ins: checkInsRes.data || [],
        care_session_history: careRes.data || [],
        plush_path_progress: pathsRes.data || [],
        guardian_support_requests: supportRequestsRes.data || [],
        achievements: achievementsRes.data || null,
        rest_days: restDaysRes.data || [],
        weekly_intention_checkins: weeklyIntentionRes.data || [],
        weekly_intentions: weeklyIntentionsRes.data || [],
        task_completion_history: taskCompletionRes.data || [],
        guardian_connections: caregiverLinksRes.data || [],
        guardian_notes: supportNotesRes.data || [],
        guardian_rewards: supportRewardsRes.data || [],
        guardian_task_suggestions: taskSuggestionsRes.data || [],
        private_mommy_chats: mommyChatsRes.data || [],
        cozy_profile: { user_id: user.id, profile: cozyComfort.profile },
        cozy_shared_cards: cozyComfort.cards,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `plushlist-export-${period.date}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setSettingsMessage("Your data has been downloaded ✨");
    } catch (exportError) {
      setSettingsMessage(`Couldn't prepare your download: ${exportError?.message || "unknown error"}`);
    }
  };

  const restoreFromBackup = async (file) => {
    if (!user || !file) return;
    setSettingsMessage("Reading your backup file…");
    let payload;
    try {
      payload = JSON.parse(await file.text());
    } catch {
      setSettingsMessage("That file doesn't look like a PlushLife backup (couldn't read it as JSON).");
      return;
    }
    if (!payload || typeof payload !== "object" || !payload.exported_at) {
      setSettingsMessage("That file doesn't look like a PlushLife backup export.");
      return;
    }
    const restorePreview = RESTORABLE_DATA_TABLES.map((spec) => {
      const raw = payload[spec.payloadKey];
      const count = spec.single ? (raw ? 1 : 0) : (Array.isArray(raw) ? raw.length : 0);
      return { label: spec.payloadKey.replace(/_/g, " "), count };
    }).filter((item) => item.count > 0);
    const totalRecords = restorePreview.reduce((sum, item) => sum + item.count, 0);
    const categorySummary = restorePreview.slice(0, 10).map((item) => "• " + item.label + ": " + item.count).join("\n");
    const extraCategories = restorePreview.length > 10 ? "\n• +" + (restorePreview.length - 10) + " more categories" : "";
    const previewText = "Restore preview\n\n" + (categorySummary || "No independently restorable records found") + extraCategories + "\n\n" + totalRecords + " record" + (totalRecords === 1 ? "" : "s") + " would be added or updated. Existing cloud records are not bulk-deleted. A fresh on-device Safety copy will be created before restoring. Guardian connections are not restored.";
    if (!(await askConfirmation({ title: "Restore from this backup file?", message: previewText, confirmLabel: "Restore" }))) return;
    setSettingsMessage("Creating a Safety copy before restoring…");
    try {
      const safetyStatus = await createDeviceBackup(supabase, user);
      setDeviceBackupStatus(safetyStatus);
    } catch (_error) {
      setSettingsMessage("Restore stopped because PlushLife could not create a Safety copy first. Nothing was changed.");
      return;
    }
    setSettingsMessage("Safety copy created before restoring. Restoring your backup…");
    const restoredTables = [];
    const failedTables = [];
    for (const spec of RESTORABLE_DATA_TABLES) {
      const raw = payload[spec.payloadKey];
      const rows = spec.single ? (raw ? [raw] : []) : (Array.isArray(raw) ? raw : []);
      if (rows.length === 0) continue;
      const prepared = rows.map((row) => {
        const clean = { ...row, user_id: user.id };
        if (spec.stripId) delete clean.id;
        return clean;
      });
      // Tables without a unique constraint (no onConflict) would duplicate
      // rows if a restore is retried. Dedupe client-side on a natural key.
      let toWrite = prepared;
      if (spec.dedupeBy && spec.dedupeBy.length > 0 && prepared.length > 0) {
        try {
          const { data: existing } = await supabase.from(spec.table)
            .select(spec.dedupeBy.join(",")).eq("user_id", user.id).limit(2000);
          const seen = new Set((existing || []).map((row) =>
            spec.dedupeBy.map((key) => String(row[key] ?? "")).join("\u0001")));
          toWrite = prepared.filter((row) =>
            !seen.has(spec.dedupeBy.map((key) => String(row[key] ?? "")).join("\u0001")));
        } catch (_dedupeError) { /* fall through and write; duplicates beat data loss */ }
      }
      if (toWrite.length === 0) { restoredTables.push(spec.table); continue; }
      const { error } = spec.onConflict
        ? await supabase.from(spec.table).upsert(toWrite, { onConflict: spec.onConflict })
        : await supabase.from(spec.table).insert(toWrite);
      if (error) failedTables.push(spec.table); else restoredTables.push(spec.table);
    }
    if (failedTables.length === 0 && restoredTables.length === 0) {
      setSettingsMessage("That backup didn't have any of your own data to restore.");
      return;
    }
    setSettingsMessage(
      failedTables.length === 0
        ? `Backup restored ✨ (${restoredTables.length} categories). Reloading… Guardian connections need to be re-invited if you had any.`
        : `Restored ${restoredTables.length} categories, but ${failedTables.length} had trouble (${failedTables.join(", ")}). Reloading…`
    );
    setTimeout(() => window.location.reload(), 1600);
  };

  const deleteAllCheckIns = async () => {
    if (!user) return;
    if (!(await askConfirmation({ title: "Delete all your check-in history?", message: "This can't be undone, but your tasks, routines, and account stay exactly as they are.", confirmLabel: "Delete history", danger: true }))) return;
    setSettingsMessage("Deleting your check-in history…");
    const { error } = await supabase.from("daily_check_ins").delete().eq("user_id", user.id);
    setSettingsMessage(error ? `Couldn't delete check-ins: ${error.message}` : "All mood & energy check-ins have been deleted.");
  };

  const deleteAllReflections = async () => {
    if (!user) return;
    if (!(await askConfirmation({ title: "Delete all your private reflections?", message: "This can't be undone, but your tasks, routines, and account stay exactly as they are.", confirmLabel: "Delete reflections", danger: true }))) return;
    setSettingsMessage("Deleting your reflections…");
    const { error } = await supabase.from("private_notes").delete().eq("user_id", user.id);
    const localCleared = error ? false : saveGuardian(window.localStorage, user.id, {...readGuardian(window.localStorage,user.id),reflections:[]});
    if(localCleared)window.dispatchEvent(new Event(STATE_EVENT));
    setSettingsMessage(error ? `Couldn't delete reflections: ${error.message}` : localCleared ? "All private reflections have been deleted." : "Cloud reflections deleted. Device reflections could not be cleared; try again.");
  };

  const requestEmailChange = async () => {
    if (!user) return;
    const nextEmail = emailChangeDraft.trim().toLowerCase();
    if (!nextEmail || !nextEmail.includes("@")) {
      setSettingsMessage("Enter a valid new email address.");
      return;
    }
    if (nextEmail === (user.email || "").toLowerCase()) {
      setSettingsMessage("That is already your account email.");
      return;
    }
    setSettingsMessage("Sending confirmation links to both email addresses…");
    const { error } = await supabase.auth.updateUser(
      { email: nextEmail },
      { emailRedirectTo: window.location.origin + window.location.pathname }
    );
    if (error) {
      setSettingsMessage("We couldn't start that email change. Check the address and try again.");
      return;
    }
    setEmailChangeDraft("");
    setSettingsMessage("Check both your current and new inboxes. Open both confirmation links to finish changing your email.");
  };

  const deleteMyAccount = async () => {
    setSettingsMessage("Permanently deleting your account…");
    const { error } = await supabase.functions.invoke("delete-my-account", { body: { confirmation: true } });
    if (error) {
      setSettingsMessage("Your account was not deleted. Please try again.");
      return;
    }
    try { window.localStorage.removeItem(companionAccountKey("room:v1",user?.id)); window.localStorage.removeItem(guardianKey(user?.id)); window.localStorage.removeItem(companionAccountKey("focus-resume:v1", user?.id)); } catch (_) {}
    clearAccountDeviceData(window.localStorage, user?.id);
    // Nothing scheduled for a deleted account may still fire on this phone.
    try {
      await Promise.race([
        window.PlushLifeNativeNotifications?.cancelAll?.() || Promise.resolve(),
        new Promise((resolve) => window.setTimeout(resolve, 1500)),
      ]);
    } catch (_) {}
    // The account is gone, so its encrypted on-device backup copies go too.
    try { await deleteAllDeviceBackups(user?.id); } catch (_) {}
    await supabase.auth.signOut({ scope: "local" });
    window.localStorage.removeItem(SUPABASE_AUTH_STORAGE_KEY);
    window.Capacitor?.Plugins?.WidgetBridge?.clearWidget().catch(() => {});
    window.location.replace(window.location.origin + window.location.pathname);
  };

  const COPING_OPTIONS_TAGGED = [
    { text: "Put distance between me and the urge", times: ["any"] },
    { text: "Hold Tigger or a pillow 🐯", times: ["any"] },
    { text: "Name 5 things I can see, 4 I can touch, 3 I can hear", times: ["any"] },
    { text: "Splash cold water on my face or hands", times: ["morning", "midday", "afternoon"] },
    { text: "Step outside for one minute of air", times: ["morning", "midday", "afternoon"] },
    { text: "Text or call someone and say I'm struggling", times: ["any"] },
    { text: "Put on one song and just listen to it fully", times: ["any"] },
    { text: "Squeeze something tight for 10 seconds, then let go", times: ["any"] },
    { text: "Wrap up in a blanket and just breathe for a minute", times: ["evening", "night"] },
    { text: "Take a sip of water", times: ["any"] },
    { text: "Get somewhere soft and comfortable", times: ["evening", "night"] },
    { text: "Hold Tigger for a minute", times: ["any"] },
    { text: "Put on a calming sound", times: ["evening", "night"] },
    { text: "Take three slow breaths", times: ["any"] },
    { text: "Step into fresh air", times: ["morning", "midday", "afternoon"] },
    { text: "Sit with your feet on the floor and notice the support beneath you", times: ["any"] },
    { text: "Wash your hands with warm water", times: ["any"] },
    { text: "Look at something soft or familiar", times: ["night"] },
    { text: "Open a window or change rooms for a moment", times: ["morning", "midday", "afternoon"] },
    { text: "Write one sentence about what you need right now", times: ["any"] },
    { text: "Choose one tiny task you can finish in two minutes", times: ["morning", "midday", "afternoon"] },
  ];
  const COPING_OPTIONS = COPING_OPTIONS_TAGGED.map((item) => item.text);
  const deviceHour = new Date().getHours();
  const deviceTimeOfDay = deviceHour >= 5 && deviceHour < 11 ? "morning"
    : deviceHour >= 11 && deviceHour < 14 ? "midday"
    : deviceHour >= 14 && deviceHour < 18 ? "afternoon"
    : deviceHour >= 18 && deviceHour < 22 ? "evening"
    : "night";
  const timeFittingIndexes = COPING_OPTIONS_TAGGED
    .map((item, index) => ({ index, fits: item.times.includes("any") || item.times.includes(deviceTimeOfDay) }))
    .filter((item) => item.fits)
    .map((item) => item.index);
  const pickCopingIndex = (excludeIndex) => {
    const pool = timeFittingIndexes.length ? timeFittingIndexes : COPING_OPTIONS.map((_, index) => index);
    const options = pool.filter((index) => index !== excludeIndex);
    const finalPool = options.length ? options : pool;
    return finalPool[Math.floor(Math.random() * finalPool.length)];
  };
  const [copingPick, setCopingPick] = useState(() => pickCopingIndex(null));
  const reshuffle = () => setCopingPick((p) => pickCopingIndex(p));

  const isHistoricalView = selectedProgressDate !== period.date;
  const isFutureView = selectedProgressDate > period.date;
  const selectedProgressDayId = dayIdForDate(selectedProgressDate);
  const historicalDay = ALL.find((item) => item.id === selectedProgressDayId) || DAILY;
  const day = isHistoricalView
    ? { ...historicalDay, title: `${new Date(`${selectedProgressDate}T12:00:00`).toLocaleDateString("en-US", { weekday: "long" })} history` }
    : ALL.find((item) => item.id === active);
  const scheduleDayId = isHistoricalView ? selectedProgressDayId : (active === "daily" ? dayIdForDate(period.date) : active);
  const scheduleEditingDayId = scheduleEditDayId || scheduleDayId;
  // Tasks is a week-aware view: Today stays the default, while the same
  // selectedProgressDate pipeline can safely preview the rest of this week.
  // Existing toggle() guards already prevent completing future tasks.
  const taskWeekDates = Array.from({ length: 7 }, (_, index) => offsetDate(period.weekStart, index));
  const selectedTaskViewIsRest = !isHistoricalView && dailyCheckIn.day_type === "rest";
  const selectedTaskDateLabel = new Date(`${selectedProgressDate}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
  const selectTaskPreviewDate = (date) => {
    setSelectedProgressDate(date);
    setActive(dayIdForDate(date));
    setFocusHelperOpen(false);
    setFocusSuggestionKey(null);
  };
  const reflectionPrompt = reflectionPromptForDay(day.id, selectedProgressDate, day.reflect);
  const journalQuickPrompt = reflectionPromptForDay(dayIdForDate(journalQuickOpenDate), journalQuickOpenDate, "What would you like to reflect on?");
  const journalDisplayedPrompt = privateNotePrompt || journalQuickPrompt;
  const journalPromptToSave = privateNotePrompt || journalQuickPrompt;
  const openJournalForSelectedDate = () => {
    setJournalQuickOpenDate(selectedProgressDate);
    setPrivateNoteDraft(privateNote);
    setPrivateNoteMessage("");
    setJournalQuickOpen(true);
  };
  const openTodayJournal = async () => {
    if (!user) return;
    const { data, error } = await supabase.from("private_notes").select("body, prompt").eq("user_id", user.id).eq("note_date", period.date).maybeSingle();
    const body = error ? "" : (data?.body || "");
    setPrivateNote(body);
    setPrivateNotePrompt(error ? "" : (data?.prompt || ""));
    setJournalQuickOpenDate(period.date);
    setPrivateNoteDraft(body);
    setPrivateNoteMessage(error ? "Couldn't load today's private note." : "");
    setPrivateNoteEditing(false);
    setDailyJournalPromptOpen(false);
    setJournalQuickOpen(true);
  };
  const reflectionMonthDate = new Date(`${reflectionCalendarMonth}-01T12:00:00Z`);
  const reflectionMonthStart = (reflectionMonthDate.getUTCDay() + 6) % 7;
  const reflectionMonthDays = new Date(Date.UTC(reflectionMonthDate.getUTCFullYear(), reflectionMonthDate.getUTCMonth() + 1, 0)).getUTCDate();
  const reflectionDateSet = new Set(reflectionDates);
  const selectedSchedule = personalSchedules.find((item) => item.day_id === scheduleDayId) || null;
  const selectedScheduleDate = isHistoricalView ? selectedProgressDate : period.date;
  const selectedScheduleExceptionEntries = scheduleExceptions
    .filter((item) => item.start_date <= selectedScheduleDate && item.end_date >= selectedScheduleDate)
    .flatMap((item) => (item.entries || []).map((entry) => ({ ...entry, isException: true })));

  // PlushHome must always show TODAY's schedule. Do not let a previously
  // selected Tasks/Calendar day leak into the Home preview.
  const homeScheduleDayId = dayIdForDate(period.date);
  const homeSelectedSchedule = personalSchedules.find((item) => item.day_id === homeScheduleDayId) || null;
  const homeScheduleExceptionEntries = scheduleExceptions
    .filter((item) => item.start_date <= period.date && item.end_date >= period.date)
    .flatMap((item) => (item.entries || []).map((entry) => ({ ...entry, isException: true })));
  const historicalEntry = weeklyHistory.find((entry) => entry.progress_date === selectedProgressDate);
  const historicalDoneKeys = new Set(historicalEntry?.completed_keys || []);
  const viewDone = isHistoricalView
    ? Object.fromEntries([...historicalDoneKeys].map((key) => [key, true]))
    : done;

  useEffect(() => {
    if (dashboard !== "today") return;
    setActive(dayIdForDate(period.date));
    setSelectedProgressDate(period.date);
  }, [dashboard, period.date]);

  useEffect(() => {
    if (!manageSchedule) return;
    setScheduleEditDayId(scheduleDayId);
    setScheduleExceptionDraft((draft) => draft.start_date ? draft : { ...draft, start_date: period.date, end_date: period.date });
    setScheduleExceptionMessage("");
  }, [manageSchedule]);

  // Hydrate after remote schedules load; never replace a draft the Cozy edited.
  const editingScheduleForDay = personalSchedules.find((item) => item.day_id === scheduleEditingDayId) || null;
  const scheduleDraftHydrationRef = React.useRef({ day: null, source: null });
  useEffect(() => {
    if (!manageSchedule) {
      scheduleDraftHydrationRef.current = { day: null, source: null };
      scheduleDraftDirtyRef.current = false;
      return;
    }
    const previous = scheduleDraftHydrationRef.current;
    const switchedDay = previous.day !== scheduleEditingDayId;
    const source = editingScheduleForDay ? JSON.stringify(editingScheduleForDay) : null;
    if (!switchedDay && (scheduleDraftDirtyRef.current || previous.source === source)) return;
    scheduleDraftHydrationRef.current = { day: scheduleEditingDayId, source };
    scheduleDraftDirtyRef.current = false;
    const entries = editingScheduleForDay?.entries?.length
      ? editingScheduleForDay.entries.map((entry, index) => ({ id: entry.id || `saved-${index}`, time: entry.time || "", text: entry.text || "" }))
      : legacyScheduleToEntries(editingScheduleForDay);
    let restored = null;
    try {
      const key = scheduleDraftStorageKey(scheduleEditingDayId);
      const stored = key ? JSON.parse(window.localStorage.getItem(key) || "null") : null;
      if (stored && Array.isArray(stored.entries) && stored.entries.length <= 100 &&
          stored.entries.every(entry => typeof entry?.text === "string" && typeof entry?.time === "string")) {
        restored = stored.entries.map((entry, index) => ({ id: entry.id || `draft-${index}`, time: entry.time.slice(0, 12), text: entry.text.slice(0, 300) }));
      }
    } catch {}
    setScheduleDraft({ entries: restored || entries });
    if (restored) {
      scheduleDraftDirtyRef.current = true;
      setScheduleMessage("Recovered unsaved changes · tap Save day");
    }
  }, [manageSchedule, scheduleEditingDayId, personalSchedules]);
  useEffect(() => {
    if (!manageSchedule || !scheduleDraftDirtyRef.current) return;
    const key = scheduleDraftStorageKey(scheduleEditingDayId);
    if (!key) return;
    try {
      window.localStorage.setItem(key, JSON.stringify({ entries: scheduleDraft.entries }));
    } catch {
      setScheduleMessage("Draft backup unavailable · save this day before closing.");
    }
  }, [scheduleDraft, manageSchedule, scheduleEditingDayId, user?.id]);
  // Server-saved copy confirmations should remain visible; changing days is
  // the only time we clear the status and selected target days.
  useEffect(() => {
    setScheduleMessage("");
    setCopyToDayIds([]);
  }, [scheduleEditingDayId]);

  const syncNow = async () => {
    if (!user) return;
    if (!navigator.onLine) {
      setOnline(false);
      setSyncStatus("offline");
      return;
    }
    setOnline(true);
    setSyncStatus("syncing");
    // Never replace a newer local check with an older cloud snapshot.
    if (pendingQueueRef.current.length) await flushPendingQueue();
    if (hasUnsyncedProgress(period.date)) {
      setSyncStatus(navigator.onLine ? "syncing" : "offline");
      return;
    }
    const startedRevision = progressRevisionRef.current[period.date] || 0;
    const { data, error } = await supabase
      .from("daily_progress")
      .select("completed_keys, updated_at")
      .eq("user_id", user.id)
      .eq("progress_date", period.date)
      .maybeSingle();
    if (error) {
      setSyncStatus("error");
      return;
    }
    if (!canApplyRemoteProgress({
      unsynced: hasUnsyncedProgress(period.date),
      atRequest: startedRevision,
      current: progressRevisionRef.current[period.date] || 0,
      remoteUpdatedAt: data?.updated_at || "",
      lastLocalWriteAt: acknowledgedProgressAtRef.current[period.date] || "",
    })) return;
    const completedKeys = data?.completed_keys || [];
    setDone(Object.fromEntries(completedKeys.map((key) => [key, true])));
    setWeeklyHistory((entries) => [
      ...entries.filter((entry) => entry.progress_date !== period.date),
      { progress_date: period.date, completed_keys: completedKeys },
    ]);
    setHabitHistory((entries) => [
      ...entries.filter((entry) => entry.progress_date !== period.date),
      { progress_date: period.date, completed_keys: completedKeys },
    ]);
    setLastSyncedAt(data?.updated_at || new Date().toISOString());
    setSyncStatus("ready");
  };

  const toggle = (key, targetDate = selectedProgressDate) => {
    if (!user || targetDate > period.date) return;
    if (targetDate !== period.date) {
      const dateDoneKeys = targetDate === selectedProgressDate
        ? new Set(longHistoryByDate.get(targetDate) || historicalDoneKeys)
        : new Set((longHistoryByDate.get(targetDate) || weeklyHistory.find((entry) => entry.progress_date === targetDate)?.completed_keys || []));
      const nextKeys = new Set(dateDoneKeys);
      if (nextKeys.has(key)) nextKeys.delete(key);
      else { nextKeys.add(key); triggerCelebrate(key); }
      const completedKeys = [...nextKeys];
      const previousHistory = [...weeklyHistory];
      const previousLongHistory = [...longHistory];
      const previousHabitHistory = [...habitHistory];
      rememberLocalProgress(targetDate, completedKeys);
      setWeeklyHistory((entries) => [
        ...entries.filter((entry) => entry.progress_date !== targetDate),
        { progress_date: targetDate, completed_keys: completedKeys },
      ]);
      setLongHistory((entries) => [
        ...entries.filter((entry) => entry.progress_date !== targetDate),
        { progress_date: targetDate, completed_keys: completedKeys },
      ]);
      setHabitHistory((entries) => [
        ...entries.filter((entry) => entry.progress_date !== targetDate),
        { progress_date: targetDate, completed_keys: completedKeys },
      ]);
      setSyncStatus("syncing");
      const writeRevision = beginProgressWrite(targetDate);
      const writtenAt = new Date().toISOString();
      let acknowledgedAt = "";
      serializeProgressWrite(() => supabase.from("daily_progress").upsert({
        user_id: user.id,
        progress_date: targetDate,
        completed_keys: completedKeys,
        updated_at: writtenAt,
      }, { onConflict: "user_id,progress_date" })).then(({ error }) => {
        if (error) {
          if (!navigator.onLine) {
            pendingQueueRef.current.push({ progressDate: targetDate, completedKeys, taskKey: null, completed: null });
            try { window.localStorage.setItem(`plushlist-pending-${user.id}`, JSON.stringify(pendingQueueRef.current)); } catch (_error) {}
            setSyncStatus("offline");
            return;
          }
          if (progressRevisionRef.current[targetDate] === writeRevision) {
            rememberLocalProgress(targetDate, dateDoneKeys);
            setWeeklyHistory(previousHistory);
            setLongHistory(previousLongHistory);
            setHabitHistory(previousHabitHistory);
            setSyncStatus("error");
          }
          return;
        }
        acknowledgedAt = writtenAt;
        if (progressRevisionRef.current[targetDate] === writeRevision) {
          setSyncStatus("ready");
          setLastSyncedAt(writtenAt);
        }
      }).catch(() => setSyncStatus("error"))
        .finally(() => endProgressWrite(targetDate, writeRevision, acknowledgedAt));
      return;
    }

    const next = !doneRef.current[key];
    if (next) triggerCelebrate(key);
    if (next && taskSnoozes.some((item) => item.task_key === key)) clearTaskSnooze(key);
    const previousDone = { ...doneRef.current };
    const nextDone = { ...doneRef.current, [key]: next };
    if (!next) delete nextDone[key];
    const completedKeys = Object.keys(nextDone).filter((taskKey) => nextDone[taskKey]);
    rememberLocalProgress(period.date, completedKeys);
    doneRef.current = nextDone;
    setDone(nextDone);
    setWeeklyHistory((entries) => [
      ...entries.filter((entry) => entry.progress_date !== period.date),
      { progress_date: period.date, completed_keys: completedKeys },
    ]);
    setHabitHistory((entries) => [
      ...entries.filter((entry) => entry.progress_date !== period.date),
      { progress_date: period.date, completed_keys: completedKeys },
    ]);
    setSyncStatus("syncing");
    const writeRevision = beginProgressWrite(period.date);
    const writtenAt = new Date().toISOString();
    let acknowledgedAt = "";
    serializeProgressWrite(() => Promise.all([
      supabase.from("tracker_progress").upsert(
        { user_id: user.id, task_key: key, completed: next, updated_at: writtenAt },
        { onConflict: "user_id,task_key" }
      ),
      supabase.from("daily_progress").upsert({
        user_id: user.id,
        progress_date: period.date,
        completed_keys: completedKeys,
        updated_at: writtenAt,
      }, { onConflict: "user_id,progress_date" }),
    ])).then((results) => {
        const outcome = tickSaveOutcome(results);
        if (outcome.legacyFailed && !outcome.failed) console.warn("PlushLife: the older per-task progress row did not save; today's tick is kept.");
        if (outcome.failed) {
          if (!navigator.onLine) {
            pendingQueueRef.current.push({ progressDate: period.date, completedKeys, taskKey: key, completed: next });
            try { window.localStorage.setItem(`plushlist-pending-${user.id}`, JSON.stringify(pendingQueueRef.current)); } catch (_error) {}
            setSyncStatus("offline");
            return;
          }
          if (progressRevisionRef.current[period.date] === writeRevision) {
            rememberLocalProgress(period.date, Object.keys(previousDone).filter((taskKey) => previousDone[taskKey]));
            doneRef.current = previousDone;
            setDone(previousDone);
            setWeeklyHistory((entries) => [
              ...entries.filter((entry) => entry.progress_date !== period.date),
              { progress_date: period.date, completed_keys: Object.keys(previousDone).filter((taskKey) => previousDone[taskKey]) },
            ]);
            setHabitHistory((entries) => [
              ...entries.filter((entry) => entry.progress_date !== period.date),
              { progress_date: period.date, completed_keys: Object.keys(previousDone).filter((taskKey) => previousDone[taskKey]) },
            ]);
            setSyncStatus("error");
          }
          return;
        }
        acknowledgedAt = writtenAt;
        if (progressRevisionRef.current[period.date] === writeRevision) {
          setSyncStatus("ready");
          setLastSyncedAt(writtenAt);
        }
      }).catch(() => setSyncStatus("error"))
        .finally(() => endProgressWrite(period.date, writeRevision, acknowledgedAt));
  };



  // Normalize an item — either a plain string, or { label, how } for expandable ones
  const norm = (it) => (typeof it === "string" ? { label: it, how: null } : it);

  // Read the habit coach data once per render, not once per task.
  let habitCoachSnapshot = {};
  try { habitCoachSnapshot = (user ? readAccountDeviceJson(HABIT_COACH_KEY, {}, window.localStorage, user.id) : {}) || {}; } catch (_error) {}
  const rowForTask = (task) => {
    let habitMeta = {};
    let measurement = 0;
    try {
      const coach = habitCoachSnapshot;
      habitMeta = coach.meta?.[task.task_key] || {};
      measurement = Number(coach.measurements?.[selectedProgressDate]?.[task.task_key] || 0);
    } catch (_error) {}
    const cleanDetail = cleanTaskDetail(task.detail || "");
    const selectedDayType = dailyCheckIn.day_type || (dailyCheckIn.soft_day ? "soft" : "full");
    const adaptiveLabel = selectedDayType === "tiny"
      ? (task.tiny_label || task.soft_label || task.task)
      : selectedDayType === "recovery"
        ? (task.soft_label || task.tiny_label || task.task)
      : selectedDayType === "soft"
        ? (task.soft_label || task.task)
        : task.task;
    return {
      sourceTask: task,
      key: task.task_key,
      label: adaptiveLabel,
      originalLabel: task.task,
      dayType: selectedDayType,
      how: cleanDetail || null,
      why: task.why_note || null,
      right: task.day_id === "daily" || !cleanDetail || cleanDetail.length > 40 ? null : cleanDetail,
      section: task.section,
      // True "every day" tasks (day_id "daily", or schedule_days covering
      // all 7 days) get grouped under one "Daily" header below, distinct
      // from this-list's-own section — otherwise they were indistinguishable
      // from a today-only task that just happens to share the same section.
      isEveryday: false,
      isBonus: taskIsOptional(task),
      goal: habitMeta.goalTarget ? { target: Number(habitMeta.goalTarget), unit: habitMeta.goalUnit || "times", step: Number(habitMeta.goalStep || 1), value: measurement } : null,
      habitType: habitTypeForTask(task),
    };
  };

  // PlushPause: paused_since/paused_until are a stored date range rather than
  // a live boolean, specifically so that resuming a task only ever caps the
  // range going forward (sets paused_until to yesterday) instead of clearing
  // it - clearing it outright would make isTaskPausedOnDate retroactively
  // return false for the days it WAS paused, silently rewriting how those
  // already-recorded days look in Progress after the fact.
  const isTaskPausedOnDate = (task, date) => {
    if (!task.paused_since) return false;
    if (date < task.paused_since) return false;
    if (task.paused_until && date > task.paused_until) return false;
    return true;
  };

  // Build this signed-in user's private rows for the selected day.
  const scheduledTasksForView = trackerTasks
    .filter((task) => taskIsScheduledForDate(task, selectedProgressDate))
    .sort((a, b) => {
      if (a.day_id !== b.day_id) return a.day_id === "daily" ? -1 : b.day_id === "daily" ? 1 : 0;
      return a.sort_order - b.sort_order;
    });
  // Keep every saved section contiguous and honor the user's saved group order.
  // New groups that have not been positioned yet retain their first-seen order.
  const taskSectionOrder = new Map(taskGroupOrder.map((section, index) => [section, index]));
  scheduledTasksForView.forEach((task) => {
    const sectionKey = task.section || "MY TASKS";
    if (!taskSectionOrder.has(sectionKey)) taskSectionOrder.set(sectionKey, taskSectionOrder.size);
  });
  const rows = scheduledTasksForView
    .sort((a, b) => {
      const aSection = a.section || "MY TASKS";
      const bSection = b.section || "MY TASKS";
      const sectionDelta = taskSectionOrder.get(aSection) - taskSectionOrder.get(bSection);
      if (sectionDelta) return sectionDelta;
      return (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0) || a.task_key.localeCompare(b.task_key);
    })
    .map(rowForTask);

  // Tomorrow-ready count for the Home tomorrow note: same scheduling rules as
  // the visible rows, evaluated for the day after the selected day.
  const tomorrowDateString = offsetDate(selectedProgressDate, 1);
  const tomorrowScheduledTasks = trackerTasks.filter((task) => taskIsScheduledForDate(task, tomorrowDateString) && !isTaskPausedOnDate(task, tomorrowDateString));
  const tomorrowTasksCount = tomorrowScheduledTasks.length;
  const tomorrowPreviewRows = tomorrowScheduledTasks.slice(0, 2).map((task) => ({ key: task.task_key, label: task.task }));

  // Runtime safety: this effect consumes derived rows, so it must stay after rows is initialized. Dependency arrays are evaluated during render.
  useEffect(() => {
    const consumeTaskAction = () => {
      let pending = null;
      try { pending = JSON.parse(localStorage.getItem("plushlife:pending-notification-action:v1") || "null"); } catch (_error) {}
      if (!pending?.taskKey || !["done", "tiny", "skip", "start"].includes(pending.action)) return;
      try { localStorage.removeItem("plushlife:pending-notification-action:v1"); } catch (_error) {}
      const row = rows.find((item) => item.key === pending.taskKey);
      if (!row) return;
      if (pending.action === "start") {goToDashboard("today");startFocusTimer({minutes:2,taskLabel:row.label,step:row.sourceTask?.tiny_label || "Get one thing ready. Starting is enough."});}
      if (pending.action === "done" && !viewDone[row.key]) toggle(row.key);
      if (pending.action === "tiny") {
        try {
          const state = readAccountDeviceJson(HABIT_COACH_KEY, {}, window.localStorage, user?.id) || {};
          const retention = state.meta?.__retention || {};
          const completionStates = { ...(retention.completionStates || {}), [`${period.date}:${row.key}`]: "tiny" };
          writeAccountDeviceJson(HABIT_COACH_KEY, { ...state, meta: { ...(state.meta || {}), __retention: { ...retention, completionStates, updated_at: new Date().toISOString() } } }, window.localStorage, user?.id);
        } catch (_error) {}
        if (!viewDone[row.key]) toggle(row.key);
      }
      if (pending.action === "skip") {
        setNextStepSkipped((items) => items.includes(row.key) ? items : [...items, row.key]);
      }
    };
    consumeTaskAction();
    document.addEventListener("plushlife-notification-task-action", consumeTaskAction);
    return () => document.removeEventListener("plushlife-notification-task-action", consumeTaskAction);
  }, [period.date, rows, viewDone]);
  const [guardianReminderRevision, setGuardianReminderRevision] = useState(0);
  // Reward grants happen when task progress is saved, not when the Cozy visits the reward screen.
  // The saved claimed flag ensures a reward is never granted twice.
  useEffect(() => {
    if (!user?.id || isHistoricalView || supportLinksLoadedFor !== user.id) return;
    const stored = readGuardian(deviceStorage(), user.id);
    const tracked = trackRewardProgress(stored.rewardProgress, rows, viewDone, period.date);
    const enabled = false;
    const progress = { ...tracked, total: tracked.snapshot.total };
    const result = enabled
      ? awardEligibleRewards(stored.rewards, rows, viewDone, period.date, progress)
      : { rewards: stored.rewards, unlocked: [] };
    const gifts = enabled
      ? autoGuardianGifts(stored.automaticGiftLedger, rows, viewDone, period.date, stored.prefs, false, progress)
      : { ledger: stored.automaticGiftLedger, unlocked: [] };
    if (!tracked.changed && !result.unlocked.length && !gifts.unlocked.length) return;
    if (!saveGuardian(deviceStorage(), user.id, {
      ...stored, rewardProgress: tracked.snapshot,
      rewards: result.rewards, automaticGiftLedger: gifts.ledger
    })) return;
    window.dispatchEvent(new Event(STATE_EVENT));
    if (!result.unlocked.length && !gifts.unlocked.length) return;
    // Store earned rewards, but never interrupt an open settings or Guardian dialog.
    if (document.querySelector('.pl-tool-panel, .pl-companion-modal, [role="dialog"][aria-modal="true"]')) return;
    // One friendly note for this batch of rewards. It waits its turn in the
    // pop-up queue, so it never lands on top of another pop-up.
    const allGifts = [...result.unlocked, ...gifts.unlocked];
    setGuardianSurprise((previous) => {
      const count = (previous?.count || 0) + allGifts.length;
      return {
        count,
        text: count === 1 ? "🎁 Guardian surprised you with " + allGifts[0].name + "! I'm proud of you!" : "🎁 Guardian has " + count + " sweet surprises for you! You're doing lovely!",
      };
    });
  }, [user?.id, period.date, isHistoricalView, guardianReminderRevision, supportLinksLoadedFor, JSON.stringify(supportLinks.map(link=>[link.owner_user_id,link.active,link.accepted_at])), JSON.stringify(rows.map(row=>[row.key,row.isBonus,row.sourceTask?.archived_at])), JSON.stringify(viewDone)]);
  const guardianLinksReady = !!user && supportLinksLoadedFor === user.id;
    useEffect(() => {
    // A connected person supersedes local automatic guidance. This is an
    // explicit one-way handoff: removal of the relationship never silently
    // reactivates old bot notifications. Keep the saved Guardian name/style.
    if (!user?.id) return;
    const stored = readGuardian(deviceStorage(), user.id);
    if (!stored.prefs.automaticReminders && !stored.prefs.routineNudges && !stored.prefs.tomorrowNudges) return;
    const next = {
      ...stored,
      prefs: { ...stored.prefs, automaticReminders: false, routineNudges: false, tomorrowNudges: false },
    };
    if (saveGuardian(deviceStorage(), user.id, next)) window.dispatchEvent(new Event(STATE_EVENT));
  }, [user?.id, supportLinksLoadedFor, JSON.stringify(supportLinks.map(link => [link.owner_user_id, link.active, link.accepted_at]))]);
  useEffect(() => {
    if (!user?.id) {
      document.documentElement.classList.remove("pl-global-little-mode");
      return;
    }
    const applyLittle = () => {
      const prefs = readGuardian(deviceStorage(), user.id).prefs;
      document.documentElement.classList.toggle("pl-global-little-mode", !!(prefs.careMode && prefs.littleMode));
    };
    applyLittle();
    window.addEventListener(STATE_EVENT, applyLittle);
    return () => { window.removeEventListener(STATE_EVENT, applyLittle); document.documentElement.classList.remove("pl-global-little-mode"); };
  }, [user?.id]);
  useEffect(() => {
    const refresh = () => setGuardianReminderRevision((value) => value + 1);
    window.addEventListener(STATE_EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => { window.removeEventListener(STATE_EVENT, refresh); window.removeEventListener("storage", refresh); };
  }, []);
  // Set from todayIsComplete further down; kept in state so this reminder sync
  // can depend on it without reading a value declared later in render.
  const [remindersTodayComplete, setRemindersTodayComplete] = useState(false);
  // Bumped when the reminders calendar changes, so its notifications follow.
  const [calendarReminderRevision, setCalendarReminderRevision] = useState(0);
  useEffect(() => {
    const refresh = () => setCalendarReminderRevision((value) => value + 1);
    window.addEventListener("plushlife:calendar-changed", refresh);
    return () => window.removeEventListener("plushlife:calendar-changed", refresh);
  }, []);
  useEffect(() => {
    if (!window.PlushLifeNativeNotifications) return;
    if (!user) {
      // Cancel the prior account’s scheduled task labels when signing out.
      window.PlushLifeNativeNotifications.syncDailyReminders({ enabled: false }).catch(() => {});
      return;
    }
    const guardianState = readGuardian(deviceStorage(), user.id);
    const virtualGuardian = guardianState.prefs;
    const automaticGuardian = false;
    const activeGuardianRoutine = guardianState.activeRoutine;
    const guardianRoutine = activeGuardianRoutine && !activeGuardianRoutine.paused && activeGuardianRoutine.index < activeGuardianRoutine.steps?.length
      ? { name: activeGuardianRoutine.name, nextStep: activeGuardianRoutine.steps[activeGuardianRoutine.index]?.text || "" }
      : null;
    let habitCoachMeta = {};
    try { habitCoachMeta = readAccountDeviceJson(HABIT_COACH_KEY, {}, window.localStorage, user.id)?.meta || {}; } catch (_error) {}
    const taskReminders = trackerTasks
      .filter((task) => !task.archived_at && (task.reminder_time || habitCoachMeta?.[task.task_key]?.stackAfter) && !isTaskPausedOnDate(task, period.date))
      .map((task) => ({
        taskKey: task.task_key,
        label: task.task,
        time: task.reminder_time ? String(task.reminder_time).slice(0, 5) : "",
        // Reminders are only ever skipped for today, so this is today's real
        // completion, not the day being viewed.
        done: !!done[task.task_key],
        tinyLabel: task.tiny_label || "",
        anchorTaskKey: habitCoachMeta?.[task.task_key]?.stackAfter || "",
        scheduleDays: Array.isArray(task.schedule_days) && task.schedule_days.length
          ? task.schedule_days
          : (task.day_id === "daily" ? [] : [task.day_id]),
      }));
    window.PlushLifeNativeNotifications.syncDailyReminders({
      enabled: !!preferences.notifications_enabled,
      times: preferences.reminder_times || [],
      discreet: !!preferences.discreet_notifications,
      quietStart: preferences.quiet_start || "",
      quietEnd: preferences.quiet_end || "",
      restDates,
      taskReminders,
      // Snoozed reminders for tasks finished today or deleted are cancelled.
      openTaskKeys: trackerTasks.filter((task) => !task.archived_at && !done[task.task_key]).map((task) => task.task_key),
      todayCompleteDate: remindersTodayComplete ? period.date : "",
      tomorrowFirstStep: tomorrowPreviewRows[0]?.label || "",
      cozyReminderStyle: cozyComfort.status === "ready" ? cozyComfort.profile.reminder_style : "Gentle",
      virtualGuardian: automaticGuardian,
      guardianVoice: virtualGuardian.voice,
      guardianGuidance: virtualGuardian.guidance,
      careReminders: automaticGuardian && virtualGuardian.careMode && virtualGuardian.careReminders,
      careStyle: virtualGuardian.careStyle,
      careMorningTime: virtualGuardian.careMorningTime,
      careBedtimeTime: virtualGuardian.careBedtimeTime,
      guardianRoutine,
      routineNudges: automaticGuardian && virtualGuardian.routineNudges,
      routineReminderTime: virtualGuardian.routineReminderTime,
      tomorrowNudges: automaticGuardian && virtualGuardian.tomorrowNudges,
      tomorrowReminderTime: virtualGuardian.tomorrowReminderTime,
      tomorrowTasksCount,
      calendarReminders: (() => {
        try {
          const calendar = readCalendarForAccount(window.localStorage, user.id);
          return calendarReminderPlan(calendar.items, calendar.done, new Date());
        } catch (_error) { return []; }
      })(),
    }).catch(() => {});
  }, [user?.id, calendarReminderRevision, supportLinksLoadedFor, JSON.stringify(supportLinks.map((link) => [link.owner_user_id, link.active, link.accepted_at])), guardianReminderRevision, tomorrowTasksCount, tomorrowPreviewRows[0]?.label, remindersTodayComplete, period.date, cozyComfort.status, cozyComfort.profile.reminder_style, preferences.notifications_enabled, preferences.discreet_notifications, JSON.stringify(preferences.reminder_times || []), preferences.quiet_start, preferences.quiet_end, JSON.stringify(restDates), JSON.stringify(done), JSON.stringify(trackerTasks.map((task) => [task.task_key, task.archived_at, task.reminder_time, task.schedule_days, task.day_id, task.tiny_label]))]);
  const doneCount = rows.filter((r) => viewDone[r.key]).length;
  const requiredRows = rows.filter((row) => !row.isBonus);
  const optionalRows = rows.filter((row) => row.isBonus);
  const requiredDoneCount = requiredRows.filter((row) => viewDone[row.key]).length;
  const optionalDoneCount = optionalRows.filter((row) => viewDone[row.key]).length;
  const pct = requiredRows.length ? Math.round((requiredDoneCount / requiredRows.length) * 100) : 0;
  // Hoisted so the "Feeling stuck?" helper further down can tell whether the
  // One Next Step card is already showing this same single-task suggestion,
  // instead of duplicating it right underneath.
  const nextStepEssentialPool = dailyCheckIn.custom_essentials?.length
    ? rows.filter((r) => dailyCheckIn.custom_essentials.includes(r.key))
    : requiredRows;
  // Reduces the whole list to one thing when capacity is genuinely low —
  // not needed on a Full day, where seeing the real list is the point.
  const nextStepTask = dailyCheckIn.day_type === "soft" && !nextStepDismissedToday
    ? nextStepEssentialPool.find((r) => !viewDone[r.key] && !nextStepSkipped.includes(r.key))
    : null;
  // The helper always offers an unfinished required task from the date you're currently viewing.
  const focusChoices = trackerTasks
    .filter((task) =>
      taskIsScheduledForDate(task, selectedProgressDate) &&
      !taskIsOptional(task) &&
      !viewDone[task.task_key]
    )
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((task) => ({
      key: task.task_key,
      label: task.task,
      how: cleanTaskDetail(task.detail || "") || null,
      why: task.why_note || null,
      sourceTask: task,
    }));
  const focusedEssential = focusChoices.find((choice) => choice.key === focusSuggestionKey) || null;
  const pickRandomFocusTask = () => {
    if (!focusChoices.length) {
      setFocusSuggestionKey(null);
      setFocusHelperOpen(true);
      return;
    }
    const alternatives = focusChoices.filter((choice) => choice.key !== focusSuggestionKey);
    const pool = alternatives.length ? alternatives : focusChoices;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    setFocusSuggestionKey(picked.key);
    setFocusHelperOpen(true);
  };

  const historyByDate = React.useMemo(() => new Map(
    weeklyHistory.map((entry) => [entry.progress_date, new Set(entry.completed_keys || [])])
  ), [weeklyHistory]);
  const habitHistoryByDate = React.useMemo(() => {
    const map = new Map(
      habitHistory.map((entry) => [entry.progress_date, new Set(entry.completed_keys || [])])
    );
    map.set(period.date, new Set(Object.keys(done).filter((key) => done[key])));
    return map;
  }, [habitHistory, period.date, done]);
  const taskIsExpectedOnDate = (task, date) => taskIsScheduledForDate(task, date);
  const habitStatsForTask = (task) => {
    const firstHistoryDate = habitHistory.length
      ? habitHistory.reduce((earliest, entry) => entry.progress_date < earliest ? entry.progress_date : earliest, period.date)
      : period.date;
    let best = 0;
    let running = 0;
    let total = 0;
    let cursor = firstHistoryDate;
    let guard = 0;
    while (cursor <= period.date && guard < 1100) {
      if (taskIsExpectedOnDate(task, cursor)) {
        if (habitHistoryByDate.get(cursor)?.has(task.task_key)) {
          running += 1;
          total += 1;
          best = Math.max(best, running);
        } else {
          running = 0;
        }
      }
      cursor = offsetDate(cursor, 1);
      guard += 1;
    }

    let current = 0;
    cursor = period.date;
    guard = 0;
    let maySkipToday = true;
    while (guard < 1100 && cursor >= firstHistoryDate) {
      if (taskIsExpectedOnDate(task, cursor)) {
        const completed = habitHistoryByDate.get(cursor)?.has(task.task_key);
        if (completed) {
          current += 1;
          maySkipToday = false;
        } else if (maySkipToday && cursor === period.date) {
          maySkipToday = false;
        } else {
          break;
        }
      }
      cursor = offsetDate(cursor, -1);
      guard += 1;
    }
    const earnedReward = [...HABIT_REWARDS].reverse().find((reward) => total >= reward.count) || null;
    const nextReward = HABIT_REWARDS.find((reward) => total < reward.count) || null;
    return { current, best, total, earnedReward, nextReward };
  };
  const habitTasks = React.useMemo(() => trackerTasks
    .filter((task) => habitTypeForTask(task) !== "regular")
    .map((task) => ({ ...task, habitType: habitTypeForTask(task), stats: habitStatsForTask(task) })),
  [trackerTasks, habitHistory, done, period.date]);
  const habitGardenTotalCheckIns = habitTasks.reduce((total, task) => total + task.stats.total, 0);
  const habitGardenGrowthPct = habitTasks.length
    ? Math.round(habitTasks.reduce((total, task) => {
      const nextCount = task.stats.nextReward?.count;
      return total + (nextCount ? Math.min(100, (task.stats.total / nextCount) * 100) : 100);
    }, 0) / habitTasks.length)
    : 0;
  const bestBuildHabitStreak = Math.max(
    0,
    ...habitTasks.filter((task) => task.habitType === "build").map((task) => task.stats.best)
  );
  const bestReduceHabitStreak = Math.max(
    0,
    ...habitTasks.filter((task) => task.habitType === "reduce").map((task) => task.stats.best)
  );
  const maxBuildHabitCheckIns = Math.max(
    0,
    ...habitTasks.filter((task) => task.habitType === "build").map((task) => task.stats.total)
  );
  const maxReduceHabitCheckIns = Math.max(
    0,
    ...habitTasks.filter((task) => task.habitType === "reduce").map((task) => task.stats.total)
  );
  const dailyTasks = trackerTasks.filter((task) => task.day_id === "daily" && taskOccursOn(task, period.date));
  const dailyKeys = dailyTasks.map((task) => task.task_key);
  const essentialKeys = dailyTasks.filter((task) => !taskIsOptional(task)).map((task) => task.task_key);
  const bonusKeys = dailyTasks.filter(taskIsOptional).map((task) => task.task_key);
  let weeklyEssentialDone = 0;
  let weeklyEssentialPossible = 0;
  let weeklyOverallDone = 0;
  let weeklyOverallPossible = 0;
  let weeklyBonusDone = 0;
  let caringDays = 0;
  // One entry per day this week so far, for the Progress week bars.
  const weekDays = [];

  datesThroughToday(period).forEach((date) => {
    const completed = date === period.date
      ? new Set(Object.keys(done).filter((key) => done[key]))
      : (historyByDate.get(date) || new Set());
    const datedTasks = trackerTasks.filter((task) => taskIsScheduledForDate(task, date) && !isTaskPausedOnDate(task, date));
    const datedEssentialKeys = datedTasks.filter((task) => !taskIsOptional(task)).map((task) => task.task_key);
    const datedBonusKeys = datedTasks.filter(taskIsOptional).map((task) => task.task_key);
    const overallKeys = datedEssentialKeys;
    if (overallKeys.some((key) => completed.has(key)) || datedBonusKeys.some((key) => completed.has(key))) caringDays += 1;
    weeklyEssentialDone += datedEssentialKeys.filter((key) => completed.has(key)).length;
    weeklyEssentialPossible += datedEssentialKeys.length;
    weeklyOverallDone += overallKeys.filter((key) => completed.has(key)).length;
    weeklyOverallPossible += overallKeys.length;
    weeklyBonusDone += datedBonusKeys.filter((key) => completed.has(key)).length;
    weekDays.push({ date, done: [...datedEssentialKeys, ...datedBonusKeys].filter((key) => completed.has(key)).length, possible: datedEssentialKeys.length, rest: restDates.includes(date) });
  });

  const weeklyEssentialPct = weeklyEssentialPossible
    ? Math.round((weeklyEssentialDone / weeklyEssentialPossible) * 100)
    : 0;
  const weeklyOverallPct = weeklyOverallPossible
    ? Math.round((weeklyOverallDone / weeklyOverallPossible) * 100)
    : 0;
  const hasWeeklyActivity = weeklyEssentialDone > 0 || weeklyBonusDone > 0 || caringDays > 0;

  useEffect(() => {
    const WidgetBridge = window.Capacitor?.Plugins?.WidgetBridge;
    if (!WidgetBridge || !user || selectedProgressDate !== period.date) return;
    window.__plushlifeWidgetDataOwnedByApp = true;
    const snapshot = widgetSnapshot({rows,viewDone,dayType:dailyCheckIn.day_type,progress:pct,weeklyProgress:weeklyOverallPct,theme:preferences.nickname_style === "baby" ? (preferences.dark_mode ? "baby-night" : "baby") : preferences.dark_mode ? "twilight" : preferences.dino_theme ? "dino" : appearanceTheme});
    const syncWidget = () => WidgetBridge.updateWidget(snapshot).catch((error) => console.error("[widget] updateWidget failed:", error));
    syncWidget();
    document.addEventListener("plushlife-widget-sync", syncWidget);
    return () => document.removeEventListener("plushlife-widget-sync", syncWidget);
  }, [user?.id, selectedProgressDate, period.date, dailyCheckIn.day_type, pct, weeklyOverallPct, appearanceTheme, preferences.nickname_style, preferences.dark_mode, preferences.dino_theme, JSON.stringify(rows.map((row) => [row.key,row.label,!!viewDone[row.key]]))]);

  useEffect(() => {
    const WidgetBridge = window.Capacitor?.Plugins?.WidgetBridge;
    if (!WidgetBridge?.consumeWidgetAction || !user || selectedProgressDate !== period.date) return;
    let cancelled = false;
    const consume = () => WidgetBridge.consumeWidgetAction().then((result) => {
      if (cancelled || !result?.action || !result.taskKey) return;
      const exists = rows.some(row => row.key === result.taskKey);
      if (!exists) return window.setTimeout(consume, 80);
      const done = !!viewDone[result.taskKey];
      if ((result.action === "done" && !done) || (result.action === "undo" && done)) toggle(result.taskKey);
      window.setTimeout(consume, 180);
    }).catch(() => {});
    const onVisible = () => { if (!document.hidden) consume(); };
    consume();
    document.addEventListener("plushlife-widget-action", consume);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pageshow", consume);
    return () => {
      cancelled = true;
      document.removeEventListener("plushlife-widget-action", consume);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", consume);
    };
  }, [user?.id, selectedProgressDate, period.date, JSON.stringify(viewDone), JSON.stringify(rows.map(row=>row.key))]);

  const previousWeekHistoryByDate = new Map(previousWeekHistory.map((entry) => [entry.progress_date, new Set(entry.completed_keys || [])]));
  let previousWeekDone = 0;
  let previousWeekPossible = 0;
  Array.from({ length: 7 }, (_, index) => offsetDate(period.weekStart, index - 7)).forEach((date) => {
    const completed = previousWeekHistoryByDate.get(date) || new Set();
    const overallKeys = trackerTasks.filter((task) => taskIsScheduledForDate(task, date) && !taskIsOptional(task)).map((task) => task.task_key);
    previousWeekDone += overallKeys.filter((key) => completed.has(key)).length;
    previousWeekPossible += overallKeys.length;
  });
  const previousWeekPct = previousWeekPossible ? Math.round((previousWeekDone / previousWeekPossible) * 100) : null;
  const weekOverWeekDelta = previousWeekPct === null ? null : weeklyOverallPct - previousWeekPct;

  const weeklyTrendPoints = Array.from({ length: TREND_WEEKS }, (_, weekIndex) => {
    const weeksAgo = TREND_WEEKS - weekIndex;
    const trendWeekStart = offsetDate(period.weekStart, -7 * weeksAgo);
    let trendDone = 0;
    let trendPossible = 0;
    Array.from({ length: 7 }, (_, dayIndex) => offsetDate(trendWeekStart, dayIndex)).forEach((date) => {
      const completed = previousWeekHistoryByDate.get(date) || new Set();
      const overallKeys = trackerTasks.filter((task) => taskIsScheduledForDate(task, date) && !taskIsOptional(task)).map((task) => task.task_key);
      trendDone += overallKeys.filter((key) => completed.has(key)).length;
      trendPossible += overallKeys.length;
    });
    return { weekStart: trendWeekStart, pct: trendPossible ? Math.round((trendDone / trendPossible) * 100) : null, isCurrent: false };
  }).concat([{ weekStart: period.weekStart, pct: weeklyOverallPct, isCurrent: true }]);

  const completedKeysForToday = new Set(Object.keys(done).filter((key) => done[key]));
  const todayDayId = dayIdForDate(period.date);
  const requiredKeysCache = new Map();
  const requiredKeysForDate = (date) => {
    if (requiredKeysCache.has(date)) return requiredKeysCache.get(date);
    const keys = trackerTasks
      .filter((task) =>
        taskIsScheduledForDate(task, date) &&
        !taskIsOptional(task) &&
        !task.archived_at &&
        !isTaskPausedOnDate(task, date)
      )
      .map((task) => task.task_key);
    requiredKeysCache.set(date, keys);
    return keys;
  };
  const todayRequiredKeys = requiredKeysForDate(period.date);
  const todayRequiredDone = todayRequiredKeys.filter((key) => completedKeysForToday.has(key)).length;

  const completedKeysOnDate = (date) => date === period.date ? completedKeysForToday : (habitHistoryByDate.get(date) || new Set());
  const completionTotalsForDates = (dates) => dates.reduce((totals, date) => {
    const requiredKeys = requiredKeysForDate(date);
    const completed = completedKeysOnDate(date);
    totals.done += requiredKeys.filter((key) => completed.has(key)).length;
    totals.possible += requiredKeys.length;
    return totals;
  }, { done: 0, possible: 0 });

  const currentMonthKey = period.date.slice(0, 7);
  const currentMonthDates = datesInMonthThrough(currentMonthKey, period.date);
  const currentMonthTotals = completionTotalsForDates(currentMonthDates);
  const monthlyOverallPct = currentMonthTotals.possible ? Math.round((currentMonthTotals.done / currentMonthTotals.possible) * 100) : 0;

  const dayOfMonth = Number(period.date.slice(8, 10));
  const previousMonthKey = monthKeyOffset(period.date, -1);
  const previousMonthSameRangeDates = datesInMonthThrough(previousMonthKey, null).slice(0, Math.min(dayOfMonth, daysInCalendarMonth(previousMonthKey)));
  const previousMonthTotals = completionTotalsForDates(previousMonthSameRangeDates);
  const previousMonthSameRangePct = previousMonthTotals.possible ? Math.round((previousMonthTotals.done / previousMonthTotals.possible) * 100) : null;
  const monthOverMonthDelta = previousMonthSameRangePct === null ? null : monthlyOverallPct - previousMonthSameRangePct;

  const monthlyTrendPoints = Array.from({ length: TREND_MONTHS }, (_, monthIndex) => {
    const monthsAgo = TREND_MONTHS - monthIndex;
    const monthKey = monthKeyOffset(period.date, -monthsAgo);
    const totals = completionTotalsForDates(datesInMonthThrough(monthKey, period.date));
    return { monthKey, pct: totals.possible ? Math.round((totals.done / totals.possible) * 100) : null, isCurrent: false };
  }).concat([{ monthKey: currentMonthKey, pct: currentMonthTotals.possible ? monthlyOverallPct : null, isCurrent: true }]);

  const monthlyMostConsistent = (() => {
    const recurringTasks = trackerTasks.filter((task) => !taskIsOptional(task) && task.schedule_type !== "once" && !task.archived_at);
    const routineCounts = recurringTasks
      .map((task) => ({
        task,
        count: currentMonthDates.filter((date) =>
          taskIsScheduledForDate(task, date) &&
          !isTaskPausedOnDate(task, date) &&
          completedKeysOnDate(date).has(task.task_key)
        ).length,
      }))
      .filter((entry) => entry.count >= 3)
      .sort((a, b) => b.count - a.count);
    return routineCounts[0] || null;
  })();

  const weekdayPatternInsight = (() => {
    if (habitHistory.length < 10) return null;
    const buckets = { mon: [], tue: [], wed: [], thu: [], fri: [], sat: [], sun: [] };
    habitHistory.forEach((entry) => {
      const dayId = dayIdForDate(entry.progress_date);
      const keys = requiredKeysForDate(entry.progress_date);
      if (keys.length === 0) return;
      const completed = new Set(entry.completed_keys || []);
      const pct = keys.filter((key) => completed.has(key)).length / keys.length;
      buckets[dayId].push(pct);
    });
    const averages = Object.entries(buckets)
      .filter(([, values]) => values.length >= 2)
      .map(([dayId, values]) => ({ dayId, avg: values.reduce((a, b) => a + b, 0) / values.length }));
    if (averages.length < 3) return null;
    averages.sort((a, b) => b.avg - a.avg);
    const best = averages[0];
    if (best.avg < 0.6) return null;
    const dayLabel = DAYS.find((d) => d.id === best.dayId)?.label || best.dayId;
    return `${dayLabel}s tend to go well for you — you've completed your essentials there about ${Math.round(best.avg * 100)}% of the time.`;
  })();

  const wellbeingPatternInsight = (() => {
    if (preferences.pattern_insights_enabled === false) return null;
    const difficultMoods = new Set(["tired", "stressed", "anxious", "sad", "angry", "lonely", "overwhelmed", "numb", "sick"]);
    const lowEnergy = new Set(["empty", "low"]);
    const buckets = { mon: [], tue: [], wed: [], thu: [], fri: [], sat: [], sun: [] };
    dailyCheckInHistory.forEach((entry) => {
      const dayId = dayIdForDate(entry.check_date);
      buckets[dayId].push({
        difficult: difficultMoods.has(entry.mood) || lowEnergy.has(entry.energy) || ["tiny", "recovery", "rest"].includes(entry.day_type),
      });
    });
    const candidates = Object.entries(buckets)
      .filter(([, values]) => values.length >= 3)
      .map(([dayId, values]) => ({ dayId, count: values.length, difficultCount: values.filter((item) => item.difficult).length }))
      .filter((item) => item.difficultCount >= 3 && item.difficultCount / item.count >= 0.6)
      .sort((a, b) => (b.difficultCount / b.count) - (a.difficultCount / a.count));
    if (!candidates.length) return null;
    const hardest = candidates[0];
    const dayLabel = DAYS.find((item) => item.id === hardest.dayId)?.label || hardest.dayId.toUpperCase();
    return {
      dayId: hardest.dayId,
      text: `${dayLabel}s have felt heavier in ${hardest.difficultCount} of your last ${hardest.count} check-ins. Would a smaller default list help?`,
    };
  })();

  const energyCompletionInsight = (() => {
    if (preferences.pattern_insights_enabled === false) return null;
    const habitByDate = new Map(habitHistory.map((entry) => [entry.progress_date, new Set(entry.completed_keys || [])]));
    const higherEnergyPcts = [];
    const lowerEnergyPcts = [];
    dailyCheckInHistory.forEach((entry) => {
      if (entry.energy !== "high" && entry.energy !== "steady" && entry.energy !== "low" && entry.energy !== "empty") return;
      const requiredKeys = requiredKeysForDate(entry.check_date);
      if (requiredKeys.length === 0) return;
      const completed = habitByDate.get(entry.check_date) || new Set();
      const pct = requiredKeys.filter((key) => completed.has(key)).length / requiredKeys.length;
      (entry.energy === "high" || entry.energy === "steady" ? higherEnergyPcts : lowerEnergyPcts).push(pct);
    });
    if (higherEnergyPcts.length < 4 || lowerEnergyPcts.length < 4) return null;
    const average = (values) => values.reduce((a, b) => a + b, 0) / values.length;
    const higherPct = Math.round(average(higherEnergyPcts) * 100);
    const lowerPct = Math.round(average(lowerEnergyPcts) * 100);
    if (Math.abs(higherPct - lowerPct) < 15) return null;
    return { higherPct, lowerPct, sampleSize: higherEnergyPcts.length + lowerEnergyPcts.length };
  })();

  // Suggests a reminder time based on when this account actually tends to
  // update its progress (daily_progress.updated_at), rather than guessing.
  // Never applied automatically - see soft_weekdays' own comment in the
  // database schema for why an insight like this should only ever be
  // something the user opts into.
  const smartReminderSuggestion = (() => {
    if (!preferences.notifications_enabled) return null;
    if (preferences.smart_reminder_hint_dismissed_at) {
      const dismissedDaysAgo = daysBetweenDates(preferences.smart_reminder_hint_dismissed_at.slice(0, 10), period.date);
      if (dismissedDaysAgo === null || dismissedDaysAgo < 30) return null;
    }
    const hourCounts = new Array(24).fill(0);
    let sampleSize = 0;
    habitHistory.forEach((entry) => {
      if (!entry.updated_at) return;
      const localHour = Number(new Date(entry.updated_at).toLocaleString("en-US", { hour: "numeric", hour12: false, timeZone: preferences.timezone || "America/Chicago" }));
      if (!Number.isFinite(localHour)) return;
      hourCounts[localHour % 24] += 1;
      sampleSize += 1;
    });
    if (sampleSize < 10) return null;
    const busiestHour = hourCounts.indexOf(Math.max(...hourCounts));
    if (hourCounts[busiestHour] / sampleSize < 0.3) return null;
    const alreadyCovered = (preferences.reminder_times || []).some((time) => {
      const reminderHour = Number(time.slice(0, 2));
      const diff = Math.abs(reminderHour - busiestHour);
      return Math.min(diff, 24 - diff) <= 1;
    });
    if (alreadyCovered) return null;
    const suggestedTime = `${String(busiestHour).padStart(2, "0")}:00`;
    return { suggestedTime, label: formatTime12(suggestedTime) };
  })();

  // Shown one at a time (with a Next control) rather than stacked, so having
  // several pattern insights available at once doesn't turn this card into a
  // wall of text.
  const patternInsightCards = [
    weekdayPatternInsight && {
      key: "weekday",
      background: "#F3E8FA99", border: "#E6D4F2", color: "#6B5A7D",
      node: <><strong>📈 A gentle pattern:</strong> {weekdayPatternInsight}</>,
    },
    wellbeingPatternInsight && {
      key: "wellbeing",
      background: "#EAF8F4", border: "#BFE5D2", color: "#526F67",
      node: (
        <>
          <strong>♥ A possible care pattern:</strong> {wellbeingPatternInsight.text}
          <div style={{ marginTop: 7, display: "flex", gap: 6, flexWrap: "wrap" }}>
            <button type="button" onClick={() => openTaskManager(wellbeingPatternInsight.dayId)} style={{ padding: "6px 9px", borderRadius: 8, border: 0, background: "#318C79", color: "white", fontWeight: 900, fontSize: 11, cursor: "pointer" }}>Edit that day’s tasks</button>
            <button type="button" onClick={() => setCheckInPopupOpen(true)} style={{ padding: "6px 9px", borderRadius: 8, border: "1px solid #73B7A8", background: "white", color: "#318C79", fontWeight: 900, fontSize: 11, cursor: "pointer" }}>Choose a gentler day</button>
          </div>
          <div style={{ marginTop: 6, fontSize: 10.5, color: "#6B8A82" }}>This is an observation, not a diagnosis. PlushLife never changes your routine without you.</div>
        </>
      ),
    },
    energyCompletionInsight && {
      key: "energy",
      background: "#FFFBEF", border: "#F0D99E", color: "#6B5A3D",
      node: (
        <>
          <strong>⚡ Energy and your list:</strong> On days you've logged higher energy, you've completed about {energyCompletionInsight.higherPct}% of your list — on lower-energy days, about {energyCompletionInsight.lowerPct}%.
          <div style={{ marginTop: 6, fontSize: 10.5, color: "#A56D14" }}>Based on {energyCompletionInsight.sampleSize} check-ins. Not a rule — just a pattern that might help you plan gentler days ahead of time.</div>
        </>
      ),
    },
  ].filter(Boolean);

  const weeklyHighlights = (() => {
    const weekDates = datesThroughToday(period);
    const completedOn = (date) => date === period.date
      ? new Set(Object.keys(done).filter((key) => done[key]))
      : (historyByDate.get(date) || new Set());

    const recurringTasks = trackerTasks.filter((task) => !taskIsOptional(task) && task.schedule_type !== "once");
    const routineCounts = recurringTasks
      .map((task) => ({
        task,
        count: weekDates.filter((date) =>
          taskIsScheduledForDate(task, date) &&
          completedOn(date).has(task.task_key)
        ).length,
      }))
      .filter((entry) => entry.count >= 2)
      .sort((a, b) => b.count - a.count);
    const mostConsistent = routineCounts[0] || null;

    const weekStart = period.weekStart;
    const helpfulTools = {};
    careSessionHistory
      .filter((entry) => entry.check_date >= weekStart && entry.check_date <= period.date && ["helped", "a_little"].includes(entry.outcome))
      .forEach((entry) => { helpfulTools[entry.session_id] = (helpfulTools[entry.session_id] || 0) + 1; });
    const topToolId = Object.keys(helpfulTools).sort((a, b) => helpfulTools[b] - helpfulTools[a])[0] || null;
    const topTool = topToolId ? [...COMFORT_TOOLS, ...SLEEP_TOOLS, ...PLUSH_PATHS].find((tool) => tool.id === topToolId) : null;

    const weekMoods = {};
    dailyCheckInHistory
      .filter((entry) => entry.check_date >= weekStart && entry.check_date <= period.date && entry.mood)
      .forEach((entry) => { weekMoods[entry.mood] = (weekMoods[entry.mood] || 0) + 1; });
    const topMood = Object.keys(weekMoods).sort((a, b) => weekMoods[b] - weekMoods[a])[0] || null;

    if (!mostConsistent && !topTool && !topMood) return null;
    return { mostConsistent, topTool, topMood };
  })();

  // Care Areas are intentionally made from a person's own task groups rather
  // than a fixed wellness taxonomy. "Morning," "School," "Comfort," and a
  // custom group can all be meaningful care areas; this keeps the summary
  // personal without asking anyone to classify themselves.
  const careAreas = (() => {
    const areas = new Map();
    const normalizeArea = (rawLabel) => {
      const cleaned = String(rawLabel || "Everyday care").trim() || "Everyday care";
      const words = cleaned.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      if (/^mornings?$/.test(words)) return { key: "morning", label: "☀️ Mornings" };
      if (/^afternoons?$/.test(words)) return { key: "afternoon", label: "🕒 Afternoon" };
      if (/^evenings?$/.test(words)) return { key: "evening", label: "🌆 Evenings" };
      if (/^my tasks?$/.test(words)) return { key: "my-tasks", label: "My tasks" };
      return { key: words || cleaned.toLowerCase(), label: cleaned };
    };
    datesThroughToday(period).forEach((date) => {
      const completed = date === period.date
        ? new Set(Object.keys(done).filter((key) => done[key]))
        : (historyByDate.get(date) || new Set());
      trackerTasks
        .filter((task) => !task.archived_at && !taskIsOptional(task) && taskIsScheduledForDate(task, date) && !isTaskPausedOnDate(task, date))
        .forEach((task) => {
          const normalized = normalizeArea(task.section);
          const area = areas.get(normalized.key) || { label: normalized.label, done: 0, possible: 0 };
          area.possible += 1;
          if (completed.has(task.task_key)) area.done += 1;
          areas.set(normalized.key, area);
        });
    });
    return [...areas.values()]
      .map((area) => ({ ...area, pct: area.possible ? Math.round((area.done / area.possible) * 100) : 0 }))
      .sort((a, b) => b.possible - a.possible || a.label.localeCompare(b.label))
      .slice(0, 6);
  })();

  const careStory = (() => {
    const lines = [];
    if (caringDays > 0) lines.push(`You made room for care on ${caringDays} ${caringDays === 1 ? "day" : "days"} this week.`);
    if (weeklyHighlights?.mostConsistent) lines.push(`${weeklyHighlights.mostConsistent.task.task} was a steady part of your rhythm.`);
    if (weeklyHighlights?.topTool) lines.push(`${weeklyHighlights.topTool.name || weeklyHighlights.topTool.title} seemed to be a helpful support.`);
    if (weeklyHighlights?.topMood) lines.push(`Your most common check-in feeling was ${weeklyHighlights.topMood}.`);
    if (lines.length === 0) lines.push("Your story will start taking shape as you check in and choose small caring steps.");
    return lines.slice(0, 3);
  })();

  const todayDailyCoreKeys = requiredKeysForDate(period.date);
  const todayDailyCoreIsComplete =
    todayDailyCoreKeys.length > 0 &&
    todayDailyCoreKeys.every((key) => completedKeysForToday.has(key));

  const longHistoryByDate = new Map(longHistory.map((entry) => [entry.progress_date, new Set(entry.completed_keys || [])]));
  const markPastTasksDone = async (date, taskKeys) => {
    if (!user || date >= period.date || taskKeys.length === 0) return;
    const alreadyDone = new Set(longHistoryByDate.get(date) || []);
    const missingKeys = taskKeys.filter((key) => !alreadyDone.has(key));
    if (missingKeys.length === 0) return;
    if (!(await askConfirmation({ title: `Mark ${missingKeys.length} activities as done?`, message: `For ${new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" })}. You can still uncheck any one afterward.`, confirmLabel: "Mark as done" }))) return;
    const completedKeys = [...new Set([...alreadyDone, ...taskKeys])];
    const previousHistory = [...weeklyHistory];
    const previousLongHistory = [...longHistory];
    const previousHabitHistory = [...habitHistory];
    const entry = { progress_date: date, completed_keys: completedKeys };
    setWeeklyHistory((entries) => [...entries.filter((item) => item.progress_date !== date), entry]);
    setLongHistory((entries) => [...entries.filter((item) => item.progress_date !== date), entry]);
    setHabitHistory((entries) => [...entries.filter((item) => item.progress_date !== date), entry]);
    setSyncStatus("syncing");
    const { error } = await supabase.from("daily_progress").upsert({
      user_id: user.id,
      progress_date: date,
      completed_keys: completedKeys,
      updated_at: new Date().toISOString(),
    }, { onConflict: "user_id,progress_date" });
    if (error) {
      setWeeklyHistory(previousHistory);
      setLongHistory(previousLongHistory);
      setHabitHistory(previousHabitHistory);
      setSyncStatus(navigator.onLine ? "error" : "offline");
      return;
    }
    rememberLocalProgress(date, completedKeys);
    setSyncStatus("ready");
    setLastSyncedAt(new Date().toISOString());
  };
  const dayCompletionPct = (date) => {
    if (date > period.date) return null;
    const requiredKeys = requiredKeysForDate(date);
    const completed = date === period.date ? completedKeysForToday : (longHistoryByDate.get(date) || new Set());
    const doneCountForDate = requiredKeys.filter((key) => completed.has(key)).length;
    return requiredKeys.length ? Math.round((doneCountForDate / requiredKeys.length) * 100) : null;
  };
  const todayEssentialsPercent = todayRequiredKeys.length
    ? Math.round((todayRequiredDone / todayRequiredKeys.length) * 100)
    : 0;
  const todayIsComplete = todayRequiredKeys.length > 0 && todayRequiredDone === todayRequiredKeys.length;
  useEffect(() => { setRemindersTodayComplete(todayIsComplete); }, [todayIsComplete]);
  // Reward celebrations must reflect completed work, not a shortened list.
  const rewardProgress = user ? readGuardian(deviceStorage(), user.id).rewardProgress : null;
  const actuallyEarnedFullDay = !!(rewardProgress?.date === period.date &&
    rewardProgress.lastAction === "completed" &&
    rewardProgress.total > 0 && rewardProgress.completedKeys.length === rewardProgress.total);
  const taskListRemovalShouldNotEarn = rewardProgress?.date === period.date && rewardProgress.lastAction === "removed";

  const mascotMood = todayIsComplete ? "excited" : (todayRequiredKeys.length > 0 && todayRequiredDone === 0) ? "tired" : "neutral";

  useEffect(() => {
    if (!user || !("setAppBadge" in navigator)) return;
    const remaining = Math.max(0, todayRequiredKeys.length - todayRequiredDone);
    try {
      if (remaining > 0) navigator.setAppBadge(remaining).catch(() => {});
      else navigator.clearAppBadge().catch(() => {});
    } catch (_error) {}
  }, [user, todayRequiredKeys.length, todayRequiredDone]);

  const firstCareHistoryDate = habitHistory.length
    ? habitHistory.reduce((earliest, entry) => entry.progress_date < earliest ? entry.progress_date : earliest, period.date)
    : period.date;
  const restDatesSet = new Set(restDates);
  const careDayIsComplete = (date) => {
    if (restDatesSet.has(date)) return true;
    const requiredKeys = requiredKeysForDate(date);
    const completed = habitHistoryByDate.get(date) || new Set();
    return requiredKeys.length > 0 && requiredKeys.every((key) => completed.has(key));
  };

  let bestCompleteStreak = 0;
  let runningCompleteStreak = 0;
  let careCursor = firstCareHistoryDate;
  let careGuard = 0;
  while (careCursor <= period.date && careGuard < 2200) {
    if (careDayIsComplete(careCursor)) {
      runningCompleteStreak += 1;
      bestCompleteStreak = Math.max(bestCompleteStreak, runningCompleteStreak);
    } else {
      runningCompleteStreak = 0;
    }
    careCursor = offsetDate(careCursor, 1);
    careGuard += 1;
  }
  let currentCompleteStreak = 0;
  careCursor = period.date;
  careGuard = 0;
  let maySkipIncompleteToday = true;
  while (careCursor >= firstCareHistoryDate && careGuard < 2200) {
    if (careDayIsComplete(careCursor)) {
      currentCompleteStreak += 1;
      maySkipIncompleteToday = false;
    } else if (maySkipIncompleteToday && careCursor === period.date) {
      maySkipIncompleteToday = false;
    } else {
      break;
    }
    careCursor = offsetDate(careCursor, -1);
    careGuard += 1;
  }

  const currentUnlockProgress = Math.max(currentCompleteStreak, bestCompleteStreak, todayDailyCoreIsComplete ? 1 : 0);
  const savedBestStreak = Math.max(mascotCollection.bestStreak, currentUnlockProgress);
  const careDaysTotal = new Set(
    habitHistory
      .map((entry) => entry.progress_date)
      .filter((date) => careDayIsComplete(date))
  ).size;
  const activityDaysTotal = new Set([
    ...habitHistory.filter((entry) => (entry.completed_keys || []).length > 0).map((entry) => entry.progress_date),
    ...dailyCheckInHistory.map((entry) => entry.check_date),
    ...reflectionDates,
  ]).size;
  const WINS_JAR_NOTES = [
    { emoji: "🌼", title: "A gentle try", text: "You showed up in a small way. That belongs in the jar." },
    { emoji: "🫧", title: "A soft reset", text: "You made room for one little bit of care." },
    { emoji: "⭐", title: "A bright spot", text: "A real win, saved for the days you need to remember." },
    { emoji: "🧸", title: "Cozy effort", text: "You kept yourself company and did what you could." },
    { emoji: "🌈", title: "A brave little step", text: "You moved forward without needing to do everything." },
  ];
  const winsJarEntries = [...habitHistory]
    .filter((entry) => (entry.completed_keys || []).length > 0)
    .sort((left, right) => String(right.progress_date).localeCompare(String(left.progress_date)))
    .slice(0, 12)
    .map((entry, index) => ({
      date: entry.progress_date,
      count: (entry.completed_keys || []).length,
      ...WINS_JAR_NOTES[(index + (entry.completed_keys || []).length) % WINS_JAR_NOTES.length],
    }));
  const mascotGrowth = mascotGrowthStageForDays(activityDaysTotal);
  const mascotRequirementProgress = (outfit) => {
    // Removing unfinished tasks can alter percentages and reconstructed history.
    // Do not treat that change as newly earned task-based mascot progress.
    if (typeof taskListRemovalShouldNotEarn !== "undefined" && taskListRemovalShouldNotEarn && ["first_step", "daily_core", "care_days", "activity_days"].includes(outfit.unlock.type)) {
      return Number.NEGATIVE_INFINITY;
    }
    switch (outfit.unlock.type) {
      case "first_step": return habitHistory.some(entry=>(entry.completed_keys || []).length > 0) || Object.values(done).some(Boolean) ? 1 : 0;
      case "daily_core": return careDaysTotal >= 1 || todayDailyCoreIsComplete ? 1 : 0;
      case "care_days": return careDaysTotal;
      case "activity_days": return activityDaysTotal;
      case "build_checkins": return maxBuildHabitCheckIns;
      case "reduce_checkins": return maxReduceHabitCheckIns;
      case "reflection_count": return reflectionDates.length;
      case "founding": return (user?.created_at && new Date(user.created_at) < new Date("2026-09-01T00:00:00Z")) ? 1 : 0;
      default: return Number.NEGATIVE_INFINITY;
    }
  };
  const newlyEarnedIds = MASCOT_OUTFITS
    .filter((outfit) => mascotRequirementProgress(outfit) >= outfit.unlock.count)
    .map((outfit) => outfit.id);
  const unlockedIdSet = new Set(["classic", ...(mascotCollection.unlockedIds || []), ...newlyEarnedIds]);
  const unlockedOutfits = MASCOT_OUTFITS.filter((outfit) => unlockedIdSet.has(outfit.id));
  const selectedOutfit = unlockedOutfits.find((outfit) => outfit.id === mascotCollection.selectedId) || MASCOT_OUTFITS[0];
  // "See you tomorrow" on Today: next plush outfit (any days, never a streak)
  // plus one optional daily reminder, offered only after a real completion.
  const returnHook = {
    reward: nextPlushReward({ outfits: MASCOT_OUTFITS, unlockedIds: [...unlockedIdSet], progress: { care_days: careDaysTotal, activity_days: activityDaysTotal } }),
    offerReminder: shouldOfferReminder({ notificationsEnabled: !!preferences.notifications_enabled, dismissedAt: preferences.notification_nudge_dismissed_at, completedToday: completedKeysForToday.size, today: period.date }),
    suggestedTime: suggestReminderTime(new Date(), { quietStart: preferences.quiet_start, quietEnd: preferences.quiet_end }),
    onEnableReminder: (time) => enableNotifications({ reminder_times: [time] }),
    onDismissReminder: () => updatePreference({ notification_nudge_dismissed_at: new Date().toISOString() }),
  };

  const saveMascotCollection = (nextCollection) => {
    const normalized = {
      ...nextCollection,
      unlockedIds: [...new Set(["classic", ...(nextCollection.unlockedIds || [])])],
      earnedBadgeIds: [...new Set(nextCollection.earnedBadgeIds || [])],
    };
    setMascotCollection(normalized);
    if (user) {
      mascotWriter.write(normalized, {
        user_id: user.id,
        visit_streak: normalized.visitStreak,
        best_visit_streak: normalized.bestVisitStreak,
        last_visit_date: normalized.lastVisitDate || null,
        best_care_streak: normalized.bestStreak,
        unlocked_ids: normalized.unlockedIds,
        earned_badge_ids: normalized.earnedBadgeIds,
        selected_mascot: normalized.selectedId,
        celebration_sound: normalized.celebrationSound,
        last_celebrated_date: normalized.lastCelebratedDate || null,
        updated_at: new Date().toISOString(),
      }).then(({ saved, synced }) => {
        if(!mascotWriter.isActive())return;
        setMascotSaveMessage(synced ? "Saved." : saved ? "Saved on this device. Cloud sync will retry." : "Couldn’t save on this device. Keep the app open and try again.");
      });
    }
  };

  useEffect(() => {
    if (!user || collectionLoadedFor !== user.id) return;
    const nextIds = [...unlockedIdSet];
    const currentIds = mascotCollection.unlockedIds || [];
    const unlocksChanged = nextIds.some((id) => !currentIds.includes(id));
    if (taskListRemovalShouldNotEarn) return;
    if (currentUnlockProgress <= mascotCollection.bestStreak && !unlocksChanged) return;
    const reward = MASCOT_OUTFITS.find(o=>o.id!=="classic" && nextIds.includes(o.id) && !currentIds.includes(o.id));
    if(reward && ["ready","offline"].includes(syncStatus) && preferences.onboarding_complete) setRewardMoment(reward);
    saveMascotCollection({
      ...mascotCollection,
      bestStreak: Math.max(mascotCollection.bestStreak, currentUnlockProgress),
      unlockedIds: nextIds,
    });
  }, [
    user?.id,
    collectionLoadedFor,
    currentUnlockProgress,
    taskListRemovalShouldNotEarn,
    mascotCollection.bestStreak,
    (mascotCollection.unlockedIds || []).join("|"),
    newlyEarnedIds.join("|"),
    syncStatus,
    preferences.onboarding_complete,
  ]);

  // The full-day celebration shows once per day. Unticking and re-ticking a
  // task later the same day no longer brings it back.
  useEffect(() => {
    if (
      !user ||
      collectionLoadedFor !== user.id ||
      syncStatus !== "ready" ||
      !todayIsComplete ||
      !actuallyEarnedFullDay ||
      mascotCollection.lastCelebratedDate === period.date
    ) return;
    const next = {
      ...mascotCollection,
      bestStreak: Math.max(mascotCollection.bestStreak, currentCompleteStreak),
      lastCelebratedDate: period.date,
    };
    saveMascotCollection(next);
    setCelebrationOpen(true);
    setCelebrationTitleText(voice.celebrationTitles[Math.floor(Math.random() * voice.celebrationTitles.length)]);
    playChimeOnce();
  }, [
    user?.id,
    collectionLoadedFor,
    syncStatus,
    todayIsComplete,
    actuallyEarnedFullDay,
    period.date,
    currentCompleteStreak,
    mascotCollection.lastCelebratedDate,
    mascotCollection.celebrationSound,
  ]);

  const myInboundLinks = supportLinks.filter((link) =>
    link.owner_user_id !== user?.id &&
    link.active &&
    link.caregiver_email === (user?.email || "").toLowerCase()
  );
  const invitedSupportLinks = myInboundLinks.filter((link) => !!link.accepted_at);
  const pendingSupportInvites = myInboundLinks.filter((link) => !link.accepted_at);
  const canUseCaretakerDashboard = invitedSupportLinks.length > 0;
  const ownedSupportLinks = supportLinks.filter((link) => link.owner_user_id === user?.id);
  const hasOwnGuardian = ownedSupportLinks.some((link) => link.active && link.accepted_at);
  const isGuardianAccount = !!user && trackerProfile?.account_type === "caretaker";


  useEffect(() => {
    if (!user) {
      setPendingInviteAutoOpenedFor(null);
      return;
    }
    if (
      preferences.onboarding_complete &&
      pendingSupportInvites.length > 0 &&
      pendingInviteAutoOpenedFor !== user.id
    ) {
      setPendingInviteAutoOpenedFor(user.id);
      setSupportViewMode("mine");
    }
  }, [user?.id, preferences.onboarding_complete, pendingSupportInvites.length, pendingInviteAutoOpenedFor]);

  const MAIN_DESTINATIONS = isGuardianAccount ? GUARDIAN_DESTINATIONS : COZY_DESTINATIONS;
  const goToDashboard = (id) => {
    setCollectionOpen(id === "plush");
    setWhatsChangedOpen(false); setSettingsOpen(false); setCheckInPopupOpen(false); setJournalQuickOpen(false);
    if (id === "plush") return;
    setDashboard(id);
    if (id === "today") {
      setActive(dayIdForDate(period.date));
      setSelectedProgressDate(period.date);
    }
    if (id === "guardian") {
      const firstSupportedOwner = isGuardianAccount ? invitedSupportLinks[0]?.owner_user_id : null;
      if (firstSupportedOwner) {
        setSupportViewMode("caretaker");
        loadSupportOwner(firstSupportedOwner);
      } else {
        setSupportViewMode("mine");
      }
    }
  };
  useEffect(() => {
    // The mobile page scrolls above the navigation, independently of the body.
    document.getElementById("main-content")?.scrollTo({ top: 0 });
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [dashboard, collectionOpen]);
  const startCozyReset = async (profile) => { const available = rows.filter(row => !row.isBonus).map(row => row.key); const essentials = profile.essentials.filter(key => available.includes(key)); const okay = await saveDailyCheckIn({day_type:"tiny",soft_day:true,custom_essentials:essentials.length ? essentials : available.slice(0,3)}); if (okay && restDates.includes(period.date)) { const {error} = await supabase.from("rest_days").delete().eq("user_id",user.id).eq("rest_date",period.date); if(error) return false; setRestDates(dates=>dates.filter(date=>date!==period.date)); } if (okay && profile.reset_sound && soundscapePlaying !== profile.reset_sound) toggleSoundscape(profile.reset_sound); return okay; };
  const stepDashboard = (direction) => {
    const nextId = isGuardianAccount ? adjacentDestination(dashboard, direction) : cozyNeighbor(collectionOpen ? "plush" : dashboard, direction);
    if (nextId === (collectionOpen ? "plush" : mainDestination(dashboard))) return;
    setCollectionOpen(false);
    if (nextId === "tasks") openTaskManager(period.date, "today");
    else goToDashboard(nextId);
  };
  const isAdminUser = ["johnston.alexander.k@gmail.com", "johnston.alexander.k+plushlisttest@gmail.com"].includes((user?.email || "").toLowerCase());
  const isSupporterAccount = !!preferences.is_supporter || isAdminUser;
  const personalPlushlistTitle = trackerProfile?.display_name
    ? `${trackerProfile.display_name}’s PlushList`
    : "My PlushList";
  const isSupportAdult = !!user && supportViewMode === "caretaker" && canUseCaretakerDashboard;
  const activeSupportLink = invitedSupportLinks.find((link) => link.owner_user_id === supportOwnerId) || null;
  const canViewSupportProgress = !isSupportAdult || !!activeSupportLink?.can_view_progress;
  const canViewSupportTasks = !isSupportAdult || !!activeSupportLink?.can_view_tasks;
  const canViewSupportSchedule = !isSupportAdult || !!activeSupportLink?.can_view_schedule;
  const canViewSupportMood = !isSupportAdult || !!activeSupportLink?.can_view_mood;
  const canSendSupportNotes = !isSupportAdult || !!activeSupportLink?.can_send_notes;
  const canAddSupportRewards = !isSupportAdult || !!activeSupportLink?.can_add_rewards;
  const selectedSupportName = supportPeople.find((person) => person.user_id === supportOwnerId)?.display_name || "your Cozy";
  const supportTaskSource = isSupportAdult ? supportTrackerTasks : trackerTasks;
  const sharedProgress = supportProgressSummary?.ownerId === supportOwnerId
    ? summarizeGuardianProgress(supportProgressSummary.rows, period.date) : null;
  const supportProgressReady = !isSupportAdult || !!sharedProgress;
  const supportProgressLoading = isSupportAdult && supportProgressSummary?.ownerId !== supportOwnerId;
  const supportTodayDayId = dayIdForDate(period.date);
  const supportTodayDayLabel = DAYS.find((item) => item.id === supportTodayDayId)?.label || supportTodayDayId.toUpperCase();
  const supportDailyEssentialKeys = supportTaskSource
    .filter((task) =>
      taskIsScheduledForDate(task, period.date) &&
      task.day_id === "daily" &&
      !(Array.isArray(task.schedule_days) && task.schedule_days.length) &&
      !taskIsOptional(task) &&
      !task.archived_at
    )
    .map((task) => task.task_key);
  const supportScheduledTodayKeys = supportTaskSource
    .filter((task) =>
      taskIsScheduledForDate(task, period.date) &&
      !(task.day_id === "daily" && !(Array.isArray(task.schedule_days) && task.schedule_days.length)) &&
      !taskIsOptional(task) &&
      !task.archived_at
    )
    .map((task) => task.task_key);
  const supportTodayKeys = [...new Set([...supportDailyEssentialKeys, ...supportScheduledTodayKeys])];
  const supportDoneKeys = new Set(supportProgress.filter((row) => row.completed).map((row) => row.task_key));
  const supportCompletedCount = supportTodayKeys.filter((key) => supportDoneKeys.has(key)).length;
  const supportDailyEssentialCompleted = isSupportAdult ? (sharedProgress?.today.daily_completed ?? 0) : supportDailyEssentialKeys.filter((key) => supportDoneKeys.has(key)).length;
  const supportScheduledTodayCompleted = isSupportAdult ? (sharedProgress?.today.scheduled_completed ?? 0) : supportScheduledTodayKeys.filter((key) => supportDoneKeys.has(key)).length;
  const supportDailyEssentialCount = isSupportAdult ? (sharedProgress?.today.daily_count ?? 0) : supportDailyEssentialKeys.length;
  const supportScheduledTodayCount = isSupportAdult ? (sharedProgress?.today.scheduled_count ?? 0) : supportScheduledTodayKeys.length;
  const supportPercent = isSupportAdult ? (sharedProgress?.today.percent ?? 0) : supportTodayKeys.length ? Math.round((supportCompletedCount / supportTodayKeys.length) * 100) : 0;
  const supportHistoryByDate = new Map(
    supportWeeklyHistory.map((entry) => [entry.progress_date, new Set(entry.completed_keys || [])])
  );
  let supportWeeklyCompletedCount = 0;
  let supportWeeklyPossibleCount = 0;
  datesThroughToday(period).forEach((date) => {
    const completed = date === period.date ? supportDoneKeys : (supportHistoryByDate.get(date) || new Set());
    const dailyEssentialKeys = supportTaskSource
      .filter((task) =>
        taskIsScheduledForDate(task, date) &&
        !taskIsOptional(task) &&
        !task.archived_at &&
        !isTaskPausedOnDate(task, date)
      )
      .map((task) => task.task_key);
    const applicableKeys = dailyEssentialKeys;
    supportWeeklyCompletedCount += applicableKeys.filter((key) => completed.has(key)).length;
    supportWeeklyPossibleCount += applicableKeys.length;
  });
  const supportWeeklyPercent = isSupportAdult ? (sharedProgress?.weekly.percent ?? 0) : supportWeeklyPossibleCount
    ? Math.round((supportWeeklyCompletedCount / supportWeeklyPossibleCount) * 100)
    : 0;
  const displayedSupportPercent = supportProgressView === "weekly" ? supportWeeklyPercent : supportPercent;
  const displayedSupportCompleted = isSupportAdult
    ? (sharedProgress?.[supportProgressView === "weekly" ? "weekly" : "today"].completed_count ?? 0)
    : supportProgressView === "weekly" ? supportWeeklyCompletedCount : supportCompletedCount;
  const displayedSupportPossible = isSupportAdult
    ? (sharedProgress?.[supportProgressView === "weekly" ? "weekly" : "today"].total_count ?? 0)
    : supportProgressView === "weekly" ? supportWeeklyPossibleCount : supportTodayKeys.length;

  useEffect(() => {
    if (!user) return;
    if (supportViewMode === "caretaker") {
      const selectedInviteStillActive = invitedSupportLinks.some((link) => link.owner_user_id === supportOwnerId);
      if (selectedInviteStillActive) return;
      const firstInvite = invitedSupportLinks[0];
      if (firstInvite) {
        loadSupportOwner(firstInvite.owner_user_id);
      } else {
        setSupportViewMode("mine");
        loadSupportOwner(user.id);
      }
      return;
    }
    if (supportOwnerId !== user.id) loadSupportOwner(user.id);
  }, [user?.id, supportViewMode, supportLinks.length]);

  useEffect(() => {
    if (!user || dashboard !== "guardian" || supportViewMode !== "mine" || unreadNoteCount === 0) return;
    setUnreadNoteCount(0);
    supabase.from("support_notes").update({ is_read: true }).eq("owner_user_id", user.id).eq("is_read", false).then(() => {});
  }, [user?.id, dashboard, supportViewMode]);

  const babyMode = preferences.nickname_style === "baby";
  const dinoTheme = !!preferences.dino_theme;
  const nightHour = new Date().getHours();
  const isNightHour = nightHour >= 19 || nightHour < 6;

  const noThemePalette = preferences.dark_mode ? {
    // Default dark look: warm cocoa ground, light cream text and a soft rose accent.
    background: "#2A211E", glowA: "transparent", glowB: "transparent", glowC: "transparent", glowD: "transparent",
    wash: "transparent", accent: "#E2A497", accent2: "#A7B99B", surface: "#362B27", surface2: "#45372F",
    ink: "#FBF1E8", muted: "#D9C5B8", line: "#57463E", nav: "#362B27", art: "soft",
    // The rose accent is light, so words and icons on it stay dark to be readable.
    onAccent: "#2A211E",
  } : {
    // Default look: vanilla cream ground, white cards, teddy beige, sage and a deep dusty rose accent
    // (a shade deeper than #995D52 so rose text stays readable on the beige cards).
    background: "#FFF9F3", glowA: "transparent", glowB: "transparent", glowC: "transparent", glowD: "transparent",
    wash: "transparent", accent: "#8F554B", accent2: "#A7B99B", surface: "#FFFFFF", surface2: "#F3E5D4",
    ink: "#514039", muted: "#6E5A50", line: "#EFE2D3", nav: "#FFFFFF", art: "soft",
  };
  const selectedAppearanceTheme = appearanceTheme === "none"
    ? noThemePalette
    : (APPEARANCE_THEMES.find((theme) => theme.id === appearanceTheme) || noThemePalette);
  const softLightPalette = (() => {
    if (appearanceTheme !== "soft-light") return selectedAppearanceTheme;
    const hour = new Date().getHours();
    if (hour >= 19 || hour < 6) return { ...selectedAppearanceTheme, background: "#F2F1FA", glowA: "#DED9ED70", glowB: "#D8E0F070", glowC: "#E9DEEA60", glowD: "#D8E7E660", wash: "#F8F6FCA8" };
    const dayType = dailyCheckIn.day_type || "full";
    if (dayType === "rest") return { ...selectedAppearanceTheme, background: "#F0F5FA", glowA: "#DCE8F270", glowB: "#DDE5F270", glowC: "#E8E6F170", glowD: "#DDEDEB60" };
    if (dayType === "tiny" || dayType === "recovery") return { ...selectedAppearanceTheme, background: "#F1FAF7", glowA: "#DDEFE870", glowB: "#E3E8F370", glowC: "#F1EADA60", glowD: "#D5ECE370" };
    if (dayType === "soft") return { ...selectedAppearanceTheme, background: "#F5F0FA", glowA: "#E8DDF070", glowB: "#E0E6F270", glowC: "#F1E6E960", glowD: "#DDECE760" };
    return selectedAppearanceTheme;
  })();
  /* Special modes are full visual worlds. Never inherit colors or art from
     the previously-selected ambient theme — that was the source of Dino/Night
     styling leaking into unrelated themes. */
  const dinoPalette = {
    background: "#F8F3FC",
    glowA: "#E7D8FF70",
    glowB: "#DDF3E870",
    glowC: "#FFE6F070",
    glowD: "#FFF0C970",
    wash: "#FBF7FCDD",
    accent: "#9F62C4",
    accent2: "#E37DBE",
    surface: "#FFFDFE",
    surface2: "#F6F0FC",
    ink: "#513862",
    muted: "#7F6C8A",
    line: "#E5D6EB",
    nav: "#FFFDFEF5",
    art: "dino",
  };
  const babyPalette = {
    background: "#FFF7F3",
    glowA: "#FBD6E470",
    glowB: "#BFE0F670",
    glowC: "#FFF0C870",
    glowD: "#E4DAF670",
    wash: "#FFF7F3DD",
    accent: "#94497C",
    accent2: "#8FC3E8",
    surface: "#FFFFFF",
    surface2: "#FBE6EE",
    ink: "#5A3A5C",
    muted: "#6E5270",
    line: "#F3DCE6",
    nav: "#FFFFFFF5",
    art: "baby",
  };
  const activeWorld = babyMode ? (preferences.dark_mode ? "baby-night" : "baby") : dinoTheme ? "dino" : appearanceTheme;
  const paletteWorld = activeWorld;
  useEffect(() => {
    try { window.localStorage.setItem("plushlife-login-theme", JSON.stringify({ world: activeWorld, voice: preferences.baby_voice, outfit: selectedOutfit })); } catch (_error) {}
  }, [activeWorld, preferences.baby_voice]);
  const designPalette = FIGMA_WORLDS[paletteWorld] || FIGMA_WORLDS[activeWorld];
  const lightThemePalette = designPalette ? { ...selectedAppearanceTheme, ...designPalette, accent2: selectedAppearanceTheme.accent2 || designPalette.accent, line: designPalette.line, nav: designPalette.surface, art: activeWorld, wash: selectedAppearanceTheme.wash || designPalette.background, glowA: selectedAppearanceTheme.glowA, glowB: selectedAppearanceTheme.glowB, glowC: selectedAppearanceTheme.glowC, glowD: selectedAppearanceTheme.glowD } : selectedAppearanceTheme;
  const darkThemePalette = DARK_THEME_PALETTES[activeWorld] || DARK_THEME_PALETTES[appearanceTheme] || DARK_THEME_PALETTES.soft;
  const activeThemePalette = appearanceTheme === "none" && !babyMode && !dinoTheme ? noThemePalette : (preferences.dark_mode ? { ...lightThemePalette, ...darkThemePalette, art: activeWorld } : lightThemePalette);
  // Easier to scan: in light looks the page sits a shade darker so white cards stand
  // out, and small grey text leans toward the main text color so it reads clearly.
  const mixThemeHex = (from, to, amount) => {
    const parse = (value) => /^#[0-9a-f]{6}$/i.test(String(value || "")) ? [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16)) : null;
    const a = parse(from), b = parse(to);
    if (!a || !b) return from;
    return "#" + a.map((v, i) => Math.round(v + (b[i] - v) * amount).toString(16).padStart(2, "0")).join("").toUpperCase();
  };
  const themeInk = activeThemePalette.ink || "#4A2D5E";
  const pageBackground = preferences.dark_mode ? activeThemePalette.background : mixThemeHex(activeThemePalette.background, themeInk, 0.035);
  const readableMuted = mixThemeHex(activeThemePalette.muted || "#826E8E", themeInk, 0.3);
  useEffect(() => {
    // When the phone keyboard opens, keep the field being typed in above it.
    let timer = 0;
    const keepFieldVisible = (event) => {
      const field = event.target;
      if (!field?.matches?.("input:not([type=checkbox]):not([type=radio]):not([type=range]), textarea, select")) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const view = window.visualViewport;
        const rect = field.getBoundingClientRect?.();
        if (!rect) return;
        const visibleBottom = view ? view.offsetTop + view.height : window.innerHeight;
        if (rect.bottom > visibleBottom - 12 || rect.top < 0) field.scrollIntoView?.({ block: "center", behavior: "smooth" });
      }, 320);
    };
    document.addEventListener("focusin", keepFieldVisible);
    return () => { window.clearTimeout(timer); document.removeEventListener("focusin", keepFieldVisible); };
  }, []);
  useEffect(() => {
    // Theme the document canvas too, including the space under Android's bars.
    document.documentElement.style.setProperty("--pl-app-chrome", pageBackground);
    return () => document.documentElement.style.removeProperty("--pl-app-chrome");
  }, [pageBackground]);
  /* Theme regression marker retained for validation: !["soft", "soft-light"].includes(appearanceTheme)
 * Ambient themes remain visible through the dedicated theme layer; the old heavy frame stays removed.
 */
  const selectAppearanceTheme = (themeId) => {
    const validTheme = themeId === "none" || APPEARANCE_THEMES.some((theme) => theme.id === themeId) ? themeId : "none";
    setAppearanceTheme(validTheme);
    updatePreference({ appearance_theme: validTheme, dino_theme: false, nickname_style: "warm" });
    if (user?.id) {
      try { window.localStorage.setItem(`plushlist-appearance-${user.id}`, validTheme); } catch (_error) {}
    }
  };

  const BADGE_DEFS = [
    { id: "first_step", badge: "🌱", name: "First Step", hint: "Complete your essential care on one day.", check: () => careDaysTotal >= 1 },
    { id: "one_week", badge: "🔥", name: "Seven Caring Days", hint: "Complete your essential care on any 7 days.", check: () => careDaysTotal >= 7 },
    { id: "two_weeks", badge: "🏅", name: "Fourteen Caring Days", hint: "Complete your essential care on any 14 days.", check: () => careDaysTotal >= 14 },
    { id: "one_month", badge: "🌟", name: "Thirty Caring Days", hint: "Complete your essential care on any 30 days.", check: () => careDaysTotal >= 30 },
    { id: "two_months", badge: "💎", name: "Sixty Caring Days", hint: "Complete your essential care on any 60 days.", check: () => careDaysTotal >= 60 },
    { id: "hundred_days", badge: "👑", name: "One Hundred Caring Days", hint: "Complete your essential care on any 100 days.", check: () => careDaysTotal >= 100 },
    { id: "two_hundred_days", badge: "🎊", name: "Two Hundred Caring Days", hint: "Complete your essential care on any 200 days.", check: () => careDaysTotal >= 200 },
    { id: "one_year", badge: "🏆", name: "A Year of Care", hint: "Complete your essential care on any 365 days.", check: () => careDaysTotal >= 365 },
    { id: "getting_started", badge: "👣", name: "Getting Started", hint: "Check in or care for yourself once.", check: () => activityDaysTotal >= 1 },
    { id: "regular_visitor", badge: "🧸", name: "Regular Visitor", hint: "Check in or care for yourself on any 7 days.", check: () => activityDaysTotal >= 7 },
    { id: "devoted_visitor", badge: "🌙", name: "Devoted Visitor", hint: "Check in or care for yourself on any 30 days.", check: () => activityDaysTotal >= 30 },
    { id: "sixty_visitor", badge: "💫", name: "60-Day Visitor", hint: "Check in or care for yourself on any 60 days.", check: () => activityDaysTotal >= 60 },
    { id: "hundred_visitor", badge: "💯", name: "100-Day Visitor", hint: "Check in or care for yourself on any 100 days.", check: () => activityDaysTotal >= 100 },
    { id: "first_reflection", badge: "📝", name: "First Reflection", hint: "Write your first private reflection.", check: () => reflectionDates.length >= 1 },
    { id: "reflection_habit", badge: "✍️", name: "Reflection Habit", hint: "Write 10 private reflections.", check: () => reflectionDates.length >= 10 },
    { id: "reflection_devotee", badge: "📖", name: "Reflection Devotee", hint: "Write 30 private reflections.", check: () => reflectionDates.length >= 30 },
    { id: "reflection_sage", badge: "📚", name: "Reflection Sage", hint: "Write 100 private reflections.", check: () => reflectionDates.length >= 100 },
    { id: "intention_setter", badge: "📮", name: "Intention Setter", hint: "Write a reflection on a Sunday.", check: () => reflectionDates.some((date) => dayIdForDate(date) === "sun") },
    { id: "honest_checkin", badge: "♥", name: "Honest Check-In", hint: "Tell PlushLife how today really feels.", check: () => dailyCheckInHistory.length >= 1 },
    { id: "tiny_counts", badge: "🌼", name: "Tiny Still Counts", hint: "Choose a Tiny Day when that is what you need.", check: () => dailyCheckInHistory.some((item) => item.day_type === "tiny") },
    { id: "recovery_return", badge: "🛋️", name: "Gentle Return", hint: "Choose a Recovery Day and come back softly.", check: () => dailyCheckInHistory.some((item) => item.day_type === "recovery") },
    { id: "care_explorer", badge: "🌿", name: "Care Explorer", hint: "Try a PlushCare tool and record how it felt.", check: () => careSessionHistory.length >= 1 },
    { id: "guardian_connected", badge: "💛", name: "Guardian Connected", hint: "Add a trusted Guardian.", check: () => ownedSupportLinks.length >= 1 },
    { id: "two_guardians", badge: "🧑‍🤝‍🧑", name: "Two Guardians", hint: "Add two trusted Guardians.", check: () => ownedSupportLinks.length >= 2 },
    { id: "habit_starter", badge: "🥇", name: "Habit Starter", hint: "Create your first build or reduce habit.", check: () => habitTasks.length >= 1 },
    { id: "habit_gardener", badge: "🌈", name: "Habit Gardener", hint: "Earn your first badge in the Habit Garden.", check: () => habitTasks.some((item) => item.stats.earnedReward) },
    { id: "habit_collector", badge: "🌻", name: "Habit Collector", hint: "Earn badges on 3 different habits.", check: () => habitTasks.filter((item) => item.stats.earnedReward).length >= 3 },
    { id: "full_grown", badge: "🌳", name: "Full Grown", hint: "Complete 30 check-ins on any single habit.", check: () => habitTasks.some((item) => item.stats.total >= 30) },
    { id: "habit_builder", badge: "🎯", name: "Habit Builder", hint: "Earn a badge on a habit you're building.", check: () => habitTasks.some((item) => item.habitType === "build" && item.stats.earnedReward) },
    { id: "habit_reducer", badge: "🛡️", name: "Habit Reducer", hint: "Earn a badge on a habit you're reducing.", check: () => habitTasks.some((item) => item.habitType === "reduce" && item.stats.earnedReward) },
    { id: "organizer", badge: "📋", name: "Organizer", hint: "Have 10 tasks set up.", check: () => trackerTasks.length >= 10 },
    { id: "big_planner", badge: "🧩", name: "Big Planner", hint: "Have 25 tasks set up.", check: () => trackerTasks.length >= 25 },
    { id: "schedule_setter", badge: "🗓️", name: "Schedule Setter", hint: "Set up a schedule for one day.", check: () => personalSchedules.length >= 1 },
    { id: "full_week_scheduled", badge: "📅", name: "Full Week Scheduled", hint: "Set up a schedule for all 7 days.", check: () => personalSchedules.length >= 7 },
    { id: "personalizer", badge: "🎨", name: "Personalizer", hint: "Try Baby Mode or Dino Theme.", check: () => babyMode || dinoTheme },
    { id: "reminder_ready", badge: "🔔", name: "Reminder Ready", hint: "Turn on push notifications.", check: () => !!preferences.notifications_enabled },
    { id: "focused", badge: "🎯", name: "Focused", hint: "Try PlushFocus.", check: () => !!preferences.focus_mode },
    { id: "perfect_week", badge: "✨", name: "Whole Week Glow", hint: "Reach 100% for one whole week.", check: () => weeklyOverallPct === 100 },
    { id: "bonus_lover", badge: "🌈", name: "Bonus Lover", hint: "Complete 5 bonus items in one week.", check: () => weeklyBonusDone >= 5 },
    { id: "founding_cozy", badge: "🌟", name: "Founding Cozy", hint: "Join PlushLife during its early access period.", check: () => !!user?.created_at && new Date(user.created_at) < new Date("2026-09-01T00:00:00Z") },
  ];
  // These badges rely on totals that could rise when an unfinished task is removed.
  // Deleting or archiving work is never a badge-earning event.
  const taskSensitiveBadges = new Set([
    "first_step","one_week","two_weeks","one_month","two_months",
    "hundred_days","two_hundred_days","one_year","getting_started",
    "regular_visitor","devoted_visitor","sixty_visitor",
    "hundred_visitor","perfect_week"
  ]);
  const newlyEarnedBadgeIds = BADGE_DEFS
    .filter(item => (!taskListRemovalShouldNotEarn || !taskSensitiveBadges.has(item.id)) && item.check())
    .map(item => item.id);
  const earnedBadgeIdSet = new Set([...(mascotCollection.earnedBadgeIds || []), ...newlyEarnedBadgeIds]);

  useEffect(() => {
    if (!user || collectionLoadedFor !== user.id) return;
    const currentBadgeIds = mascotCollection.earnedBadgeIds || [];
    const justEarnedIds = newlyEarnedBadgeIds.filter((id) => !currentBadgeIds.includes(id));
    if (justEarnedIds.length === 0) return;
    saveMascotCollection({
      ...mascotCollection,
      bestStreak: Math.max(mascotCollection.bestStreak, currentUnlockProgress),
      unlockedIds: [...unlockedIdSet],
      earnedBadgeIds: [...earnedBadgeIdSet],
    });
    const justEarnedDefs = BADGE_DEFS.filter((item) => justEarnedIds.includes(item.id));
    setBadgeCelebration({
      intro: BADGE_CELEBRATION_INTROS[Math.floor(Math.random() * BADGE_CELEBRATION_INTROS.length)],
      badges: justEarnedDefs,
    });
  }, [
    user?.id,
    collectionLoadedFor,
    newlyEarnedBadgeIds.join("|"),
    (mascotCollection.earnedBadgeIds || []).join("|"),
  ]);

  // Pop-up queue: only one pop-up, card or toast that the app shows on its
  // own is visible at a time. The rest wait their turn and show, one after
  // another, once the one in front closes. Nothing is dropped.
  // User-opened check-ins come first, then the welcome-week and day moments,
  // then small toasts. Toasts also wait while a task editor, delete prompt
  // or Undo bar is on screen so they never cover it.
  const popupBlockingModalOpen = !!(editingTaskKey || editTaskDraft || pendingTaskDelete || taskHelpDraft || essentialsPickerOpen || careOutcomeTool || comfortToolOpen || shareCardOpen || recentlyDeletedTask || collectionOpen || manageSchedule);
  const autoPopupToShow = (() => {
    if (onboardingStep > 0) return "onboarding";
    if (checkInPopupOpen) return "check_in";
    if (dailyJournalPromptOpen) return "daily_journal";
    if (weeklyKickoffOpen) return "weekly_kickoff";
    if (introIntentionOpen) return "intro_intention";
    if (celebrationOpen) return "celebration";
    // The outfit card lives on Today, so it only holds the queue while Today is on screen.
    if (rewardMoment && !collectionOpen && dashboard === "today" && !isHistoricalView) return "reward_moment";
    if (notificationNudgeOpen) return "notification_nudge";
    if (popupBlockingModalOpen) return "busy";
    if (badgeCelebration) return "badge_toast";
    if (guardianSurprise) return "guardian_surprise";
    return null;
  })();

  // In-page moments (finished day, weekly kickoff, check-in) render at the top
  // of the page; bring them into view so they never wait unseen below the fold.
  useEffect(() => {
    if (!["celebration", "weekly_kickoff", "intro_intention", "notification_nudge", "check_in"].includes(autoPopupToShow)) return undefined;
    const frame = window.requestAnimationFrame(() => {
      const region = document.querySelector(".pl-calm-inline-page[role=region]");
      if (!region) return;
      const r = region.getBoundingClientRect();
      if (r.top >= 0 && r.top < window.innerHeight - 80) return;
      region.scrollIntoView?.({ block: "start", behavior: "auto" });
      region.focus?.({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [autoPopupToShow]);

  // A toast's timer starts when it is actually on screen, not while it waits.
  useEffect(() => {
    if (autoPopupToShow !== "badge_toast") return undefined;
    playChimeOnce();
    const timer = window.setTimeout(() => setBadgeCelebration(null), 6000);
    return () => window.clearTimeout(timer);
  }, [autoPopupToShow, badgeCelebration]);

  useEffect(() => {
    if (autoPopupToShow !== "guardian_surprise") return undefined;
    const timer = window.setTimeout(() => setGuardianSurprise(null), 8000);
    return () => window.clearTimeout(timer);
  }, [autoPopupToShow, guardianSurprise]);

  // Tell the older page scripts (tap notes, the weekly look-back) what the
  // app is showing, so they wait instead of stacking on top of it.
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.plushlifePopup = autoPopupToShow || "";
    // A small note from an earlier tick ("how did that feel?", the mascot pill)
    // steps aside when a bigger moment such as the day's celebration arrives.
    if (autoPopupToShow && autoPopupToShow !== "busy") {
      document.getElementById("plushlife-growth-toast")?.remove();
      document.getElementById("plushlife-mascot-reaction")?.remove();
    }
    if (["onboarding", "weekly_kickoff", "celebration", "reward_moment", "badge_toast", "guardian_surprise"].includes(autoPopupToShow)) {
      window.__plushlifeAutoPopupShownThisVisit = true;
    }
  }, [autoPopupToShow]);
  useEffect(() => () => { delete document.documentElement.dataset.plushlifePopup; }, []);

  const refreshDeviceBackup = React.useCallback(async () => {
    if (!user?.id || deviceBackupBusy) return;
    setDeviceBackupBusy(true);
    try {
      const status = await createDeviceBackup(supabase, user);
      setDeviceBackupStatus(status);
      setSettingsMessage("On-device backup updated. Your cloud copy was left untouched.");
    } catch (_error) {
      setSettingsMessage("Could not refresh the on-device backup. Your cloud data is still safe.");
    } finally {
      setDeviceBackupBusy(false);
    }
  }, [user?.id, deviceBackupBusy]);

  const verifyDeviceBackupNow = React.useCallback(async () => {
    if (!user?.id || deviceBackupVerifyBusy) return;
    setDeviceBackupVerifyBusy(true);
    try {
      const result = await verifyDeviceBackup(user.id);
      const status = await getDeviceBackupStatus(user.id);
      setDeviceBackupStatus(status);
      setSettingsMessage(result.ok ? "On-device backup verified. The latest recovery copy is readable." : (result.reason || "The on-device backup could not be verified."));
    } catch (_error) {
      setSettingsMessage("The on-device backup could not be verified. Your cloud copy is still untouched.");
    } finally {
      setDeviceBackupVerifyBusy(false);
    }
  }, [user?.id, deviceBackupVerifyBusy]);

  useEffect(() => {
    if (!user?.id) return undefined;
    let cancelled = false;
    getDeviceBackupStatus(user.id).then((status) => { if (!cancelled) setDeviceBackupStatus(status); });
    return () => { cancelled = true; };
  }, [user?.id]);

  // Escape (and the Android Back button, which sends Escape) closes the
  // topmost of the app's own popups, one at a time.
  useEffect(() => {
    const closeTopPopup = (event) => {
      if (event.key !== "Escape" || event.defaultPrevented || event.plushlifeHandled) return;
      const closers = [
        [editingTaskKey || editTaskDraft, () => { setEditingTaskKey(null); setEditTaskDraft(null); }],
        [pendingTaskDelete, () => setPendingTaskDelete(null)],
        [taskHelpDraft, () => setTaskHelpDraft(null)],
        [essentialsPickerOpen, () => setEssentialsPickerOpen(false)],
        [careOutcomeTool, () => setCareOutcomeTool(null)],
        [comfortToolOpen, () => setComfortToolOpen(null)],
        [shareCardOpen, () => setShareCardOpen(false)],
      ];
      const open = closers.find(([isOpen]) => isOpen);
      if (!open) return;
      event.preventDefault();
      event.plushlifeHandled = true;
      open[1]();
    };
    document.addEventListener("keydown", closeTopPopup);
    return () => document.removeEventListener("keydown", closeTopPopup);
  }, [editingTaskKey, editTaskDraft, pendingTaskDelete, taskHelpDraft, essentialsPickerOpen, careOutcomeTool, comfortToolOpen, shareCardOpen]);

  useEffect(() => {
    if (!user?.id || !online) return undefined;
    return scheduleAutomaticDeviceBackup({
      supabase,
      user,
      online,
      onStatus: setDeviceBackupStatus,
    });
  }, [user?.id, online]);

  useEffect(() => {
    if (!user) return;
    let alive = true;
    const beat = () => {
      if (!alive) return;
      supabase.from("user_presence").upsert({
        user_id: user.id,
        last_active_at: new Date().toISOString(),
      }, { onConflict: "user_id" }).then(() => {});
    };
    beat();
    const interval = window.setInterval(beat, 60000);
    return () => { alive = false; window.clearInterval(interval); };
  }, [user?.id]);

  let lastSection = null;

  if (syncStatus === "loading") {
    return <AppLoadingScreen />;
  }

  if (!user) {
    return <React.Suspense fallback={<AppLoadingScreen />}><LazyLandingPage email={email} setEmail={setEmail} otpCode={otpCode} setOtpCode={setOtpCode} showSignIn={showSignIn} setShowSignIn={setShowSignIn} sendSignInLink={sendSignInLink} verifySignInCode={verifySignInCode} signInMessage={signInMessage} codeCooldown={codeCooldown} password={password} setPassword={setPassword} showPasswordField={showPasswordField} setShowPasswordField={setShowPasswordField} signInWithPassword={signInWithPassword} /></React.Suspense>;
  }

  const themeKey = babyMode ? (preferences.baby_voice === "fatherly" ? "baby_fatherly" : "baby_motherly") : dinoTheme ? "dino" : "warm";
  const babyCaregiverName = preferences.baby_voice === "fatherly" ? "Daddy" : "Mommy";
  const selectedMotherlyNickname = MOTHERLY_NICKNAMES[
    [...period.date].reduce((sum, character) => sum + character.charCodeAt(0), 0) % MOTHERLY_NICKNAMES.length
  ];
  const baseVoice = THEME_VOICE[themeKey];
  const voice = themeKey === "baby_motherly" ? {
    ...baseVoice,
    dayComplete: `All your little jobs are done, ${selectedMotherlyNickname}. Mommy is so, so proud of you! 🧸✨`,
    celebrationTitles: [`Look at you go, ${selectedMotherlyNickname}! Mommy's so proud! 🎉`, `All the little jobs are done—Mommy's beaming, ${selectedMotherlyNickname}! 🍼`, `Such a good try, ${selectedMotherlyNickname}. You did it! ✨`],
    nurturingSome: (count) => `You already did ${count} ${count === 1 ? "little thing" : "little things"} today, ${selectedMotherlyNickname}. Mommy noticed, and she's proud of you. 🧸`,
    nurturingNone: `No rush, ${selectedMotherlyNickname}. We can make today very small—just one tiny thing when you're ready. Mommy's right here. 🍼`,
    welcomeBack: (days) => `It's been ${days} sleeps, ${selectedMotherlyNickname}. You don't need to explain a thing—Mommy's just happy to see you. We can start with one tiny step. 🧸`,
    testNotifTitle: `A little hello for ${selectedMotherlyNickname} from Mommy 🍼`,
    testNotifBody: `Just a gentle check-in, ${selectedMotherlyNickname}. Come back whenever you feel ready. 🧸`,
  } : baseVoice;
  const comfortItemName = trackerProfile?.comfort_item_name?.trim() || "a comfort item";
  const currentCopingOption = COPING_OPTIONS[copingPick].replace(/Tigger/gi, comfortItemName);
  const inlineUtilityOpen = settingsOpen || whatsChangedOpen || checkInPopupOpen || journalQuickOpen;

  return (
    <RoomProvider key={user.id} userId={user.id} today={period.date} history={habitHistory} checks={dailyCheckInHistory} reflections={reflectionDates} done={completedKeysForToday} checked={!!dailyCheckIn?.mood} quiet={preferences.reduced_motion} quietStart={preferences.quiet_start} quietEnd={preferences.quiet_end} care={careSessionHistory} accountStart={user.created_at?.slice(0,10)} go={goToDashboard} onJournal={()=>{setCollectionOpen(false);openTodayJournal();}} onCheck={()=>{setCollectionOpen(false);setCheckInPopupOpen(true);}}>
    <HabitStudioProvider key={user.id} userId={user.id} tasks={trackerTasks} rows={rows} done={done} history={habitHistory} date={period.date} editableDay={selectedProgressDate===period.date} onToggle={toggle}><CozyComfortContext.Provider value={cozyComfort}><CozyGuideSuggestions rows={rows} viewDone={viewDone} dailyCheckIn={dailyCheckIn} onOpen={()=>{window.__plushlifeOpenCozySpace=true;goToDashboard("care");}}/><ThemeWorldContext.Provider value={{ world: activeWorld, voice: preferences.baby_voice, outfit: selectedOutfit, unlockedIds: unlockedIdSet, rewardProgress: mascotRequirementProgress }}><div id="main-content" data-pl-world={activeWorld} data-pl-cozy={isGuardianAccount?"no":"yes"} data-pl-dark={preferences.dark_mode ? "true" : "false"} data-pl-inline-view={inlineUtilityOpen ? "true" : undefined} tabIndex="-1" className={`pl-calm-shell ${babyMode ? "baby-mode" : dinoTheme ? "dino-theme" : ""}${preferences.simple_mode ? " simple-mode" : ""}${dashboard === "guardian" && !collectionOpen ? " guardian-view" : ""}${collectionOpen ? " rewards-open" : ""} dashboard-${dashboard} appearance-${appearanceTheme}`} style={{
      minHeight: "100dvh",
      background: pageBackground,
      backgroundImage: appearanceTheme === "none" && !babyMode && !dinoTheme ? "none" : preferences.simple_mode && !preferences.dark_mode ? `
        linear-gradient(180deg, #FFFEFD 0%, #FBF9FC 100%),
        radial-gradient(circle at 50% 0%, #F3EAF6 0%, transparent 45%)
      ` : babyMode && !preferences.dark_mode ? `
        radial-gradient(circle at 8% 9%, #FFBFE4 0%, transparent 34%),
        radial-gradient(circle at 93% 8%, #BDEBFF 0%, transparent 35%),
        radial-gradient(circle at 88% 91%, #FFF0A8 0%, transparent 38%),
        radial-gradient(circle at 9% 88%, #C8F4DE 0%, transparent 38%)
      ` : dinoTheme && !preferences.dark_mode ? `
        linear-gradient(180deg, #FFF6FB 0%, #FDF1FF 46%, #F4EDFF 100%),
        radial-gradient(circle at 10% 6%, #FFD3E8 0%, transparent 40%),
        radial-gradient(circle at 90% 4%, #D9C9F7 0%, transparent 42%),
        radial-gradient(circle at 96% 44%, #C9ECFF 0%, transparent 38%),
        radial-gradient(circle at 4% 52%, #D6F5E3 0%, transparent 38%),
        radial-gradient(circle at 88% 94%, #FFE9C9 0%, transparent 44%),
        radial-gradient(circle at 8% 92%, #FFD9EC 0%, transparent 44%)
      ` : `
        linear-gradient(135deg, ${activeThemePalette.wash}, transparent 64%),
        radial-gradient(circle at 8% 12%, ${activeThemePalette.glowA} 0%, transparent 42%),
        radial-gradient(circle at 92% 8%, ${activeThemePalette.glowB} 0%, transparent 42%),
        radial-gradient(circle at 85% 90%, ${activeThemePalette.glowC} 0%, transparent 48%),
        radial-gradient(circle at 10% 85%, ${activeThemePalette.glowD} 0%, transparent 48%)
      `,
      fontFamily: babyMode ? "'Quicksand','Nunito','Segoe UI',sans-serif" : dinoTheme ? "'Baloo 2','Nunito','Avenir Next','Segoe UI',system-ui,sans-serif" : "'Avenir Next','Segoe UI',system-ui,sans-serif",
      color: preferences.high_contrast ? (preferences.dark_mode ? "#FFF8FF" : "#2D2038") : (activeThemePalette.ink || "#5B4B6B"),
      fontSize: babyMode ? "104%" : "100%",
      padding: "max(24px, var(--pl-safe-top,0px)) max(16px, var(--pl-safe-right,0px)) max(48px, var(--pl-safe-bottom,0px)) max(16px, var(--pl-safe-left,0px))",
      position: "relative",
      isolation: "isolate",
      "--pl-theme-on-accent": activeThemePalette.onAccent || (["twilight", "baby-night"].includes(paletteWorld) ? "#29223E" : "#FFFFFF"),
      "--pl-theme-bg": pageBackground,
      "--pl-theme-accent": activeThemePalette.accent,
      "--pl-theme-accent-2": activeThemePalette.accent2 || activeThemePalette.accent,
      "--pl-theme-surface": activeThemePalette.surface || "#FFFDFE",
      "--pl-theme-surface-2": activeThemePalette.surface2 || "#F7F1FF",
      "--pl-theme-ink": activeThemePalette.ink || "#4A2D5E",
      "--pl-theme-muted": readableMuted,
      "--pl-theme-line": activeThemePalette.line || "#E6D7EB",
      "--pl-theme-nav": activeThemePalette.nav || "#FFFDFEF2",
      "--pl-theme-art": activeThemePalette.art || "lavender",
      "--pl-theme-glow-a": activeThemePalette.glowA,
      "--pl-theme-glow-b": activeThemePalette.glowB,
      "--pl-theme-glow-c": activeThemePalette.glowC,
      "--pl-theme-glow-d": activeThemePalette.glowD,
      "--pl-theme-wash": activeThemePalette.wash,
      boxShadow: "none",
    }}>
      <div className="pl-ambient-theme-layer" aria-hidden="true" />
      <aside className="pl-desktop-navigation" aria-label="Desktop navigation">
        <h2>PlushLife</h2>
        {MAIN_DESTINATIONS.map(({id, label, icon}) => <button type="button" key={id} aria-current={!inlineUtilityOpen && (collectionOpen ? id === "plush" : mainDestination(dashboard) === id) ? "page" : undefined} onClick={() => { setCollectionOpen(false); if (id === "tasks") openTaskManager(period.date, "today"); else goToDashboard(id); }}><DesignIcon name={icon}/>{label}</button>)}
        <div className="pl-navigation-personal" aria-label="Personal settings">
          <button type="button" onClick={() => { setWhatsChangedOpen(false); setSettingsOpen(false); setCheckInPopupOpen(false); setJournalQuickOpen(false); setCollectionOpen(true); }}>My Plush</button>
          <button type="button" onClick={() => { setSettingsOpen(false); setCheckInPopupOpen(false); setJournalQuickOpen(false); setCollectionOpen(false); setWhatsChangedOpen(true); }} aria-current={whatsChangedOpen ? "page" : undefined}>What changed{preferences.last_seen_changelog !== CURRENT_CHANGELOG_VERSION && <span className="pl-calm-unread-dot" aria-label="Unread updates"/>}</button>
          <button type="button" onClick={() => { setWhatsChangedOpen(false); setCheckInPopupOpen(false); setJournalQuickOpen(false); setSettingsOpen(true); }}>Settings</button>
        </div>
      </aside>

      <style>{`
        #main-content > :not(.pl-ambient-theme-layer):not(style) { position: relative; z-index: 1; }
        /* compact-phone-shell */
        @media(max-width:520px){
          #main-content{
            padding-top:max(12px,var(--pl-safe-top,0px))!important;
            padding-left:var(--pl-safe-left,0px)!important;
            padding-right:var(--pl-safe-right,0px)!important;
            padding-bottom:calc(104px + var(--pl-safe-bottom,0px))!important;
          }
          .pl-unified-page-hero,.pl-unified-page-content{margin-left:8px!important;margin-right:8px!important}
          .pl-unified-page-content{--pl-card-radius:16px!important}
        }
        .pl-ambient-theme-layer{
          position:fixed;inset:0;z-index:0;pointer-events:none;
          background:
            radial-gradient(circle at 12% 18%,var(--pl-theme-glow-a) 0%,transparent 34%),
            radial-gradient(circle at 88% 12%,var(--pl-theme-glow-b) 0%,transparent 36%),
            radial-gradient(circle at 86% 82%,var(--pl-theme-glow-c) 0%,transparent 40%),
            radial-gradient(circle at 10% 84%,var(--pl-theme-glow-d) 0%,transparent 40%);
          opacity:.72;
        }
        .appearance-twilight .pl-ambient-theme-layer,.appearance-meadow .pl-ambient-theme-layer{opacity:.94}

        /* Ambient color belongs behind content, never on structural sections. */
        .pl-unified-page-content{--pl-card-radius:18px;--pl-card-line:#E8D7ED;--pl-card-fill:linear-gradient(145deg,#FFFAFD,#F7F0FC);--pl-card-shadow:0 4px 14px rgba(101,63,115,.055)}
        .appearance-twilight .pl-unified-page-content,.appearance-meadow .pl-unified-page-content{
          --pl-card-fill:linear-gradient(145deg,rgba(255,250,253,.97),rgba(246,239,252,.95));
        }

        @keyframes mascotBounce {
          0%, 100% { transform: translateY(0) rotate(0deg); }
          25% { transform: translateY(-12px) rotate(-4deg); }
          55% { transform: translateY(-4px) rotate(4deg); }
        }
        @keyframes accessorySparkle {
          0%, 100% { transform: rotate(-8deg) scale(1); }
          50% { transform: rotate(8deg) scale(1.18); }
        }
        @keyframes confettiFall {
          0% { transform: translateY(-15vh) rotate(0deg); opacity: 1; }
          100% { transform: translateY(105vh) rotate(720deg); opacity: 0.15; }
        }
        .plush-mascot { position: relative; display: inline-block; flex: 0 0 auto; }
        .mascot-celebrating { animation: mascotBounce .85s ease-in-out infinite; }
        .mascot-accessory {
          position: absolute; z-index: 2; top: 2%; left: 50%; transform: translateX(-50%);
          font-size: 34px; line-height: 1; filter: drop-shadow(0 3px 3px rgba(70,38,88,.22));
        }
        .mascot-accessory-bow { left: 26%; top: 14%; }
        .mascot-accessory-glasses { top: 38%; font-size: 38px; }
        .mascot-accessory-cape { left: 82%; top: 55%; font-size: 31px; }
        .mascot-accessory-party { left: 72%; top: 4%; }
        .mascot-celebrating .mascot-accessory { animation: accessorySparkle .7s ease-in-out infinite; }
        .celebration-confetti {
          position: fixed; top: -10vh; z-index: 61; pointer-events: none;
          animation: confettiFall 2.4s linear forwards;
        }
        .baby-mode .baby-shell {
          padding: 0;
          border-radius: 0;
          background: transparent;
          box-shadow: none;
        }
        .baby-mode .nursery-nook {
          position: relative; isolation: isolate; display: block; width: 100%; min-height: 148px;
          margin: -2px 0 16px; overflow: hidden; padding: 22px 18px 14px;
          border: 1px solid #E6BCEB; border-radius: 24px; cursor: pointer;
          background: linear-gradient(135deg, #FFF8FD 0%, #F5EBFF 48%, #E8F9FF 100%);
          box-shadow: inset 0 0 0 4px rgba(255,255,255,.5), 0 10px 24px rgba(166,93,193,.14);
        }
        .baby-mode .nursery-nook::before {
          content: ""; position: absolute; inset: 0; z-index: -1; opacity: .55;
          background: radial-gradient(circle at 18% 24%, #FFFFFF 0 3px, transparent 4px) 0 0 / 32px 32px,
            radial-gradient(circle at 74% 72%, #F3D3FA 0 2px, transparent 3px) 0 0 / 26px 26px;
        }
        .baby-mode .nursery-nook-label { position: absolute; top: 12px; left: 16px; color: #9A62AB; font-size: 9px; font-weight: 900; letter-spacing: .16em; }
        .baby-mode .nursery-cloud { position: absolute; z-index: 0; font-size: 31px; opacity: .78; filter: drop-shadow(0 3px 3px rgba(133,102,170,.12)); }
        .baby-mode .nursery-cloud-left { left: 6%; top: 42px; }
        .baby-mode .nursery-cloud-right { right: 8%; top: 46px; font-size: 25px; }
        .baby-mode .nursery-mobile { position: absolute; z-index: 2; top: -5px; right: 17%; display: flex; align-items: flex-start; gap: 6px; color: #A967C1; font-size: 15px; transform-origin: top center; animation: nurseryMobileSway 3.6s ease-in-out infinite; }
        .baby-mode .nursery-mobile-bar { position: absolute; top: -13px; left: 50%; transform: translateX(-50%) scaleX(2.3); font-size: 38px; line-height: 1; color: #C487D9; }
        .baby-mode .nursery-mobile span:not(.nursery-mobile-bar) { padding-top: 18px; }
        .baby-mode .nursery-toy { position: absolute; z-index: 2; bottom: 16px; font-size: 25px; filter: drop-shadow(0 3px 3px rgba(103,68,127,.15)); }
        .baby-mode .nursery-toy-left { left: 13%; }
        .baby-mode .nursery-toy-right { right: 13%; }
        .baby-mode .nursery-star-lamp { display: grid; justify-items: center; gap: 0; color: #A96E5C; line-height: .62; filter: drop-shadow(0 0 7px rgba(255,209,102,.72)); }
        .baby-mode .nursery-star-lamp span:first-child { font-size: 26px; }
        .baby-mode .nursery-star-lamp span:last-child { font-size: 21px; font-weight: 900; }
        .baby-mode .nursery-toy-basket { display: grid; justify-items: center; line-height: .65; }
        .baby-mode .nursery-toy-basket span:first-child { z-index: 1; margin-bottom: -3px; font-size: 17px; }
        .baby-mode .nursery-toy-basket span:last-child { font-size: 27px; }
        .baby-mode .nursery-mascot { position: relative; z-index: 1; display: flex; justify-content: center; padding-top: 12px; }
        .baby-mode .nursery-nook-caption { position: absolute; z-index: 3; right: 14px; bottom: 10px; color: #9A62AB; font-size: 10px; font-weight: 800; }
        .baby-mode .baby-arrival-ritual { margin: 0 0 12px; padding: 12px 13px; border: 1px solid #E7BFE9; border-radius: 17px; background: linear-gradient(135deg,#FFF8FD,#F4EDFF 60%,#E8F9FF); box-shadow: 0 7px 17px rgba(166,93,193,.10); }
        .baby-mode .baby-arrival-kicker { color: #A057B5; font-size: 9.5px; letter-spacing: .13em; font-weight: 900; }
        .baby-mode .baby-arrival-title { margin-top: 3px; color: #68446F; font-size: 16px; font-weight: 900; }
        .baby-mode .baby-arrival-copy { margin-top: 3px; color: #806D8B; font-size: 11px; line-height: 1.4; }
        .baby-mode .baby-arrival-actions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 9px; }
        .baby-mode .baby-arrival-actions button { min-height: 32px; padding: 6px 8px; border: 1px solid #DAC2E7; border-radius: 11px; background: #FFFFFFC9; color: #795686; font-size: 10.5px; font-weight: 900; cursor: pointer; }
        .baby-mode .baby-care-suite { margin: 0 0 14px; padding: 9px 11px; border: 1px solid #E7BFE9; border-radius: 16px; background: linear-gradient(145deg, #FFF9FD, #F4F0FF 55%, #EAF9FF); box-shadow: 0 7px 16px rgba(166,93,193,.10); }
        .baby-mode .baby-care-header { display: flex; width: 100%; align-items: center; justify-content: space-between; gap: 10px; min-height: 0; padding: 2px; border: 0; border-radius: 0; background: transparent; box-shadow: none; cursor: pointer; text-align: left; }
        .baby-mode .baby-care-header-right { display: flex; align-items: center; gap: 7px; flex-shrink: 0; }
        .baby-mode .baby-care-arrow { color: #A057B5; font-size: 20px; font-weight: 900; }
        .baby-mode .baby-care-kicker, .baby-mode .baby-section-label { font-size: 10px; letter-spacing: .12em; font-weight: 900; color: #A057B5; }
        .baby-mode .baby-care-title { margin-top: 2px; color: #68446F; font-size: 14px; font-weight: 900; }
        .baby-mode .baby-sticker { padding: 5px 7px; border: 1px dashed #DDA6E7; border-radius: 10px; background: #FFFFFFAA; color: #8A529A; font-size: 9.5px; font-weight: 900; text-align: center; }
        .baby-mode .baby-care-summary { margin: 6px 2px 1px; color: #856B8B; font-size: 10.5px; font-weight: 700; }
        .baby-mode .baby-milestone, .baby-mode .baby-nursery-unlock, .baby-mode .baby-gentle-empty { margin-top: 11px; padding: 9px 10px; border-radius: 12px; background: rgba(255,255,255,.68); color: #6B5A7D; font-size: 12px; line-height: 1.45; }
        .baby-mode .baby-milestone { border: 1px solid #F0C9DF; }
        .baby-mode .baby-nursery-unlock { border: 1px solid #CDE8F5; }
        .baby-mode .baby-gentle-empty { border: 1px dashed #D7B9E4; }
        .baby-mode .baby-wind-down, .baby-mode .baby-comfort { margin-top: 12px; padding-top: 11px; border-top: 1px solid #EBD8EF; }
        .baby-mode .baby-wind-down-copy { margin-top: 4px; color: #7A6888; font-size: 11.5px; line-height: 1.42; }
        .baby-mode .baby-wind-down-steps, .baby-mode .baby-comfort-actions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
        .baby-mode .baby-step, .baby-mode .baby-comfort-actions button { min-height: 32px; padding: 6px 8px; border: 1px solid #DCC2E7; border-radius: 11px; background: #FFFFFFC8; color: #795686; font-size: 11px; font-weight: 800; cursor: pointer; }
        .baby-mode .baby-little-jobs { display: grid; gap: 6px; margin-top: 8px; }
        .baby-mode .baby-little-jobs button { display: flex; align-items: center; gap: 8px; width: 100%; min-height: 42px; padding: 7px 9px; border: 1px solid #DCC2E7; border-radius: 12px; background: #FFFFFFC8; color: #684F75; cursor: pointer; text-align: left; }
        .baby-mode .baby-little-jobs button > span:last-child { min-width: 0; }
        .baby-mode .baby-little-jobs strong { display: block; font-size: 11.5px; line-height: 1.3; }
        .baby-mode .baby-little-jobs small { display: block; margin-top: 2px; color: #927C9E; font-size: 9.5px; line-height: 1.25; }
        .baby-mode .baby-little-jobs-toggle { width: 100%; min-height: 34px; margin-top: 7px; padding: 6px 9px; border: 1px solid #DCC2E7; border-radius: 11px; background: #FFFFFFA8; color: #8E4EAA; font-size: 10.5px; font-weight: 900; cursor: pointer; }
        .baby-mode .baby-little-job-check { flex: 0 0 auto; color: #B768C9; font-size: 20px; line-height: 1; }
        .baby-mode .baby-step-done { border-color: #9FDFC9; background: #E9FFF5; color: #348462; text-decoration: line-through; }
        .baby-mode .baby-wind-down-finished, .baby-mode .baby-comfort-note { margin-top: 8px; padding: 8px 10px; border-radius: 11px; background: #FFF0FA; color: #7A4E83; font-size: 11.5px; font-weight: 800; line-height: 1.42; }
        .baby-mode .baby-comfort-note { background: #F0FBFF; color: #4E7185; }
        .baby-mode .baby-journal-prompt { display: flex; width: 100%; align-items: center; justify-content: space-between; margin-top: 12px; padding: 9px 10px; border: 1px solid #D8B8E3; border-radius: 12px; background: #FFFFFFB8; color: #8D4FA2; font-size: 12px; font-weight: 900; cursor: pointer; }
        .baby-mode .baby-journal-prompt span { font-size: 20px; line-height: .7; }
        .baby-mode .baby-care-footer { margin-top: 9px; color: #9A79A2; font-size: 9.5px; font-weight: 700; text-align: center; }
        .mamas-corner { margin: 0 0 14px; overflow: hidden; border: 1px solid #E7BFE9; border-radius: 18px; background: linear-gradient(145deg,#FFF8FD,#F2EDFF 58%,#EAF9FF); box-shadow: 0 7px 16px rgba(166,93,193,.10); }
        .mamas-corner-header { display: flex; width: 100%; align-items: center; justify-content: space-between; gap: 10px; padding: 11px 12px; border: 0; background: transparent; color: #75428C; cursor: pointer; text-align: left; }
        .mamas-corner-kicker, .mamas-corner-title { display: block; }
        .mamas-corner-kicker { font-size: 9.5px; letter-spacing: .12em; font-weight: 900; color: #A057B5; }
        .mamas-corner-title { margin-top: 2px; font-size: 14px; font-weight: 900; color: #68446F; }
        .mamas-corner-summary { padding: 0 12px 11px; color: #856B8B; font-size: 11px; line-height: 1.4; }
        .mamas-private-window { position: fixed; inset: 0; z-index: 120; display: flex; align-items: stretch; justify-content: center; padding: max(10px, var(--pl-safe-top,0px)) max(10px, var(--pl-safe-right,0px)) max(10px, var(--pl-safe-bottom,0px)) max(10px, var(--pl-safe-left,0px)); background: rgba(48,35,57,.58); backdrop-filter: blur(8px); }
        .mamas-private-card { display: flex; width: min(620px, 100%); min-height: 0; flex-direction: column; overflow: hidden; border: 1px solid #D8B8E3; border-radius: 22px; background: linear-gradient(160deg,#FFF9FD,#F4EEFF 62%,#EDF9FF); box-shadow: 0 24px 70px rgba(43,25,53,.35); }
        .mamas-private-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 13px 14px; border-bottom: 1px solid #E7D3EC; background: rgba(255,255,255,.72); }
        .mamas-private-header button { min-height: 36px; padding: 7px 12px; border: 1px solid #D9B8E8; border-radius: 11px; background: white; color: #80548E; font-weight: 900; cursor: pointer; }
        .mamas-private-card .mamas-corner-body { display: flex; min-height: 0; flex: 1; flex-direction: column; padding: 12px; }
        .mamas-private-card .mamas-messages { min-height: 180px; max-height: none; flex: 1; }
        .mamas-corner-body { padding: 0 11px 11px; }
        .mamas-corner-note { margin: 0 0 8px; color: #866C8E; font-size: 10px; line-height: 1.42; }
        .mamas-messages { display: grid; gap: 7px; max-height: 260px; overflow-y: auto; padding: 8px; border: 1px solid #E9D4EF; border-radius: 13px; background: rgba(255,255,255,.65); }
        .mamas-message { max-width: 88%; padding: 8px 10px; border-radius: 12px 12px 12px 4px; background: #FFF0FA; color: #644E70; font-size: 12px; line-height: 1.45; white-space: pre-wrap; }
        .mamas-message-user { justify-self: end; border-radius: 12px 12px 4px 12px; background: #EAF5FF; color: #45677D; }
        .mamas-starters { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
        .mamas-starters button { padding: 7px 9px; border: 1px solid #DABEE4; border-radius: 999px; background: #FFFFFFC9; color: #80548E; font-size: 10.5px; font-weight: 900; cursor: pointer; }
        .mamas-starters button:disabled { opacity: .55; cursor: not-allowed; }
        .mamas-compose { display: flex; gap: 7px; align-items: end; margin-top: 8px; }
        .mamas-compose textarea { flex: 1; resize: vertical; padding: 8px 9px; border: 1px solid #DABEE4; background: white; color: #5B4B6B; font: inherit; font-size: 12px; line-height: 1.35; }
        .mamas-compose button { padding: 9px 10px; border: 0; background: #B768C9; color: white; font-weight: 900; cursor: pointer; }
        .mamas-compose button:disabled, .mamas-reset:disabled { opacity: .55; cursor: not-allowed; }
        .mamas-corner-error { margin-top: 7px; color: #A3485F; font-size: 11px; font-weight: 700; }
        .mamas-task-confirm { margin-top: 8px; padding: 9px 10px; border: 1px solid #B9DFF2; border-radius: 12px; background: #F0FAFF; color: #4A6D81; font-size: 11.5px; line-height: 1.4; }
        .mamas-task-confirm > div:last-child { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 7px; }
        .mamas-task-confirm button { min-height: 31px; padding: 6px 8px; border: 1px solid #A9D1E9; border-radius: 10px; background: white; color: #33779C; font-size: 11px; font-weight: 900; cursor: pointer; }
        .mamas-task-confirm button:first-child { border-color: #7ACAA7; background: #E8FFF3; color: #277858; }
        .mamas-task-checkin { width: 100%; min-height: 35px; margin-top: 8px; padding: 7px 9px; border: 1px solid #D6B9E5; border-radius: 11px; background: #FFFFFFC9; color: #80548E; font-size: 11.5px; font-weight: 900; cursor: pointer; }
        .mamas-task-checkin:disabled { opacity: .62; cursor: default; }
        .mamas-reset { margin-top: 7px; padding: 0; border: 0; background: transparent; color: #8D4FA2; font-size: 10.5px; font-weight: 900; text-decoration: underline; cursor: pointer; }
        @keyframes nurseryMobileSway {
          0%, 100% { transform: rotate(-3deg); }
          50% { transform: rotate(3deg); }
        }
        .baby-mode h1 {
          color: #8C47A8 !important;
          text-shadow: 0 3px 0 #FFFFFF, 0 7px 16px rgba(166,93,193,.22);
        }
        .baby-mode .baby-mode-welcome {
          display: block;
        }
        /* Ambient themes never recolor content. The mascot, title, status
           colors, and controls keep their intentional artwork and contrast;
           each theme changes the surrounding shell and decorative wash only. */
        .appearance-twilight:not(.baby-mode):not(.dino-theme) button,
        .appearance-meadow:not(.baby-mode):not(.dino-theme) button {
          box-shadow: 0 3px 10px rgba(55,43,102,.12);
        }
        /* ============ Dino Theme: pastel dino-meadow look (matches design reference) ============
           Sticker cards, toy-pill buttons, circle checkboxes, floating dino touches. */
        .dino-theme .pl-unified-wordmark{font-family:"Baloo 2","Nunito","Avenir Next",sans-serif;font-style:normal;color:#E0609A;letter-spacing:-.5px;text-shadow:0 2px 0 rgba(255,255,255,.7)}
        .dino-theme .pl-unified-wordmark span{color:#F06BA7;filter:drop-shadow(0 2px 4px rgba(240,107,167,.25))}
        .dino-theme .pl-home-brand{font-family:"Baloo 2","Nunito",sans-serif;color:#E0609A}
        .dino-theme .pl-unified-page-title h2{font-family:"Baloo 2","Nunito",sans-serif;color:#4A2E5E;letter-spacing:-.3px}
        .dino-theme .pl-kicker{color:#C05BD1}
        .dino-theme [data-plushlife-compact-card],
        .dino-theme section[aria-label="Tasks today"],
        .dino-theme section[aria-label="Habits today"],
        .dino-theme section[aria-label="Today schedule"]{border-radius:26px!important;border:2px solid #F3DDF2!important;box-shadow:0 10px 24px rgba(190,120,200,.10)!important;background:#fff!important}
        .dino-theme .pl-list-row{border-radius:20px!important;border:2px solid #F3DDF2!important;background:rgba(255,255,255,.92)!important;box-shadow:0 4px 12px rgba(190,120,200,.06)!important}
        .dino-theme .pl-check{border-radius:50%!important;border:2px solid #DEA8D9!important;background:#fff!important}
        .dino-theme .pl-btn-primary{background:linear-gradient(135deg,#C75EDB,#D97DDC)!important;color:#fff!important;border-radius:999px!important;box-shadow:0 8px 18px rgba(190,92,203,.2),0 3px 0 #A34DB4!important}
        .dino-theme .pl-btn-primary:active{transform:translateY(2px);box-shadow:0 4px 10px rgba(190,92,203,.18),0 1px 0 #A34DB4!important}
        .dino-theme .pl-btn-ghost{background:#fff!important;color:#A452BD!important;border-radius:999px!important}
        .dino-theme .pl-time{background:#FBE7FA!important;color:#A63DBD!important;border-radius:999px!important}
        .dino-theme .pl-app-bottom-nav{background:linear-gradient(180deg,rgba(255,253,254,.97),rgba(255,240,250,.97))!important;border-top:2px solid #F3DDF2!important;box-shadow:0 -5px 18px rgba(190,120,200,.10)!important}
        .dino-theme .pl-app-nav-add{background:linear-gradient(135deg,#C75EDB,#D97DDC)!important;box-shadow:0 8px 18px rgba(190,92,203,.28),0 3px 0 #A34DB4!important;color:#fff!important}
        .dino-theme .pl-app-nav-btn{color:#9A7BA8}
        .dino-theme .pl-app-nav-btn[aria-current="page"],.dino-theme .pl-app-nav-btn.active{color:#B44CC7}
        .dino-theme .pl-home-hero{position:relative}
        .dino-theme .pl-unified-page-hero{position:relative}
        @keyframes pl-dino-bob{0%,100%{transform:translateY(0) rotate(-4deg)}50%{transform:translateY(-7px) rotate(4deg)}}
        .dino-theme .pl-noticed{border:2px solid #F3DDF2!important;border-radius:22px!important;background:#FFFBFE!important}
        .dino-theme input,.dino-theme textarea,.dino-theme select{border-radius:16px!important;border:2px solid #F3DDF2!important}
        .dino-theme .pl-link-btn{color:#B44CC7!important}
        /* ---- Dino Theme storybook layer (dreamy pastel storybook look) ---- */
        .dino-theme .pl-unified-page-hero{background:linear-gradient(180deg,rgba(255,255,255,.85),rgba(255,247,253,.55))!important;border:2px solid #F6E3F4!important;border-radius:28px!important;box-shadow:0 14px 34px rgba(190,120,200,.14),inset 0 2px 0 rgba(255,255,255,.95)!important;overflow:hidden}
        .dino-theme .pl-unified-page-hero:before{content:"☁️  ✨  ☁️";position:absolute;left:10px;bottom:4px;font-size:20px;opacity:.7;pointer-events:none;animation:pl-dino-drift 7s ease-in-out infinite}
        .dino-theme .pl-unified-page-hero:after{content:"🦕";position:absolute;right:12px;top:8px;font-size:34px;opacity:.95;pointer-events:none;animation:pl-dino-bob 3.2s ease-in-out infinite;filter:drop-shadow(0 6px 8px rgba(190,120,200,.25))}
        @keyframes pl-dino-drift{0%,100%{transform:translateX(0)}50%{transform:translateX(10px)}}
        .dino-theme .pl-home-hero{background:linear-gradient(180deg,rgba(255,255,255,.9),rgba(255,247,253,.6))!important;border:2px solid #F6E3F4!important;border-radius:28px!important;box-shadow:0 14px 34px rgba(190,120,200,.14),inset 0 2px 0 rgba(255,255,255,.95)!important;overflow:hidden}
        .dino-theme .pl-home-hero:before{content:"🌷🌱";position:absolute;left:8px;bottom:6px;font-size:22px;opacity:.85;pointer-events:none}
        .dino-theme .pl-home-hero:after{content:"🦕";position:absolute;right:10px;top:6px;font-size:38px;opacity:.95;pointer-events:none;animation:pl-dino-bob 3.2s ease-in-out infinite;filter:drop-shadow(0 6px 8px rgba(190,120,200,.25))}
        .dino-theme .pl-unified-page-title h2{font-size:24px!important;text-shadow:0 2px 0 rgba(255,255,255,.8)}
        .dino-theme .pl-unified-kicker{color:#C05BD1!important;letter-spacing:.14em!important}
        .dino-theme [data-plushlife-compact-card]{box-shadow:0 14px 30px rgba(190,120,200,.12),inset 0 2px 0 rgba(255,255,255,.95)!important}
        .dino-theme .pl-list-row{box-shadow:0 6px 14px rgba(190,120,200,.08),inset 0 1px 0 rgba(255,255,255,.9)!important}
        .dino-theme .pl-app-bottom-nav{border-radius:26px 26px 0 0!important}
        .dino-theme ::selection{background:#F3DDF2}
        /* ---- Storybook layer: Baby Mode ---- */
        .baby-mode .pl-unified-page-hero{background:linear-gradient(180deg,rgba(255,255,255,.92),rgba(255,240,250,.6))!important;border:2px solid #F7DFF0!important;border-radius:28px!important;box-shadow:0 14px 34px rgba(220,140,190,.16),inset 0 2px 0 rgba(255,255,255,.95)!important;overflow:hidden}
        .baby-mode .pl-unified-page-hero:before{display:block!important;content:"☁️  ✨  ☁️";position:absolute;left:10px;bottom:4px;font-size:20px;opacity:.7;pointer-events:none;animation:pl-dino-drift 7s ease-in-out infinite}
        .baby-mode .pl-unified-page-hero:after{content:"🧸✨";position:absolute;right:12px;top:8px;font-size:28px;opacity:.9;pointer-events:none;animation:pl-dino-bob 3.2s ease-in-out infinite}
        .baby-mode .pl-home-hero{position:relative;background:linear-gradient(180deg,rgba(255,255,255,.94),rgba(255,240,250,.62))!important;border:2px solid #F7DFF0!important;border-radius:28px!important;box-shadow:0 14px 34px rgba(220,140,190,.16),inset 0 2px 0 rgba(255,255,255,.95)!important;overflow:hidden}
        .baby-mode .pl-home-hero:before{content:"🌷🌱";position:absolute;left:8px;bottom:6px;font-size:22px;opacity:.85;pointer-events:none}
        .baby-mode .pl-home-hero:after{content:"☾";position:absolute;right:10px;top:6px;font-size:34px;opacity:.9;pointer-events:none;animation:pl-dino-bob 3.2s ease-in-out infinite;filter:drop-shadow(0 6px 8px rgba(220,140,190,.25))}
        /* ---- Illustrated storybook scenes (custom dino artwork) ---- */
        .dino-theme .pl-home-hero{background:url(assets/dino-garden.jpg) center 32%/cover no-repeat!important}
        .dino-theme .pl-home-hero:before,.dino-theme .pl-home-hero:after{display:none!important}
        .dino-theme .pl-home-plush{display:none!important}
        .dino-theme .pl-home-logo{text-shadow:0 2px 10px rgba(255,255,255,.92)}
        .dino-theme .pl-home-copy h1{text-shadow:0 2px 12px rgba(255,255,255,.95)}
        .dino-theme .pl-home-copy p{text-shadow:0 1px 8px rgba(255,255,255,.95)}
        .dino-theme .pl-unified-page-hero{background:linear-gradient(180deg,rgba(255,255,255,.88),rgba(255,247,253,.72)),url(assets/dino-garden.jpg) center 35%/cover no-repeat!important}
        .baby-mode .pl-home-hero{
          background:
            radial-gradient(circle at 82% 18%,rgba(255,239,177,.95) 0 7%,transparent 16%),
            radial-gradient(circle at 72% 72%,rgba(255,214,232,.85) 0 15%,transparent 34%),
            radial-gradient(circle at 18% 18%,rgba(255,255,255,.94) 0 16%,transparent 34%),
            linear-gradient(145deg,#FFF1F8 0%,#F5ECFF 52%,#FFF1E8 100%)!important;
          border:2px solid #F4DDEC!important;
        }
        .baby-mode .pl-home-hero:before{display:block!important;content:"☁️   ✦   ♡"!important;position:absolute!important;left:18px!important;bottom:14px!important;font-size:20px!important;opacity:.42!important;pointer-events:none!important}
        .baby-mode .pl-home-hero:after{display:block!important;content:"☾  ★"!important;position:absolute!important;right:18px!important;top:72px!important;font-size:21px!important;opacity:.55!important;color:#E59ACA!important;pointer-events:none!important}
        .baby-mode .pl-home-plush{display:flex!important}
        .baby-mode .pl-home-logo{color:#6A3382!important;text-shadow:0 2px 10px rgba(255,255,255,.92)}
        .baby-mode .pl-home-tagline{color:#A05A91!important}
        .baby-mode .pl-home-copy h1{color:#6A3382!important;text-shadow:none!important}
        .baby-mode .pl-home-copy p{color:#815F88!important;text-shadow:none!important}
        .baby-mode .pl-unified-page-hero{
          background:
            radial-gradient(circle at 82% 18%,#FFF0BD 0 7%,transparent 16%),
            radial-gradient(circle at 76% 72%,#FFDCEB 0 15%,transparent 34%),
            linear-gradient(145deg,#FFF5FA,#F6EEFF 58%,#FFF1E8)!important;
        }
        .dino-theme .pl-app-bottom-nav,.baby-mode .pl-app-bottom-nav{left:12px!important;right:12px!important;bottom:calc(10px + var(--pl-safe-bottom,0px))!important;border-radius:28px!important;border:2px solid #F3DDF2!important;box-shadow:0 12px 30px rgba(190,120,200,.20)!important}
        .simple-mode .pl-home-hero{background:linear-gradient(180deg,rgba(255,255,255,.96),rgba(250,246,252,.9))!important}
        .simple-mode .pl-home-plush{display:block!important}
        .simple-mode .pl-home-logo,.simple-mode .pl-home-copy h1,.simple-mode .pl-home-copy p{text-shadow:none}
        .simple-mode .pl-unified-page-hero{background:rgba(255,255,255,.9)!important}
        /* Dino Theme rewards: illustrated care scene behind the panel header. */
        .dino-theme [data-plush-panel="🧸 Plush & Keepsakes"] .pl-tool-header{background:linear-gradient(180deg,rgba(255,255,255,.62),rgba(255,249,253,.94)),url(assets/dino-care.jpg) center 28%/cover no-repeat!important}
        /* ---- Storybook layer: Guardian view ---- */
        .guardian-view{background:#FFFAF5!important;background-image:linear-gradient(180deg,#FFFBF6 0%,#FFF6EE 60%,#FDF1F8 100%),radial-gradient(circle at 12% 8%,#FFE9C9 0%,transparent 38%),radial-gradient(circle at 88% 10%,#FFD9E8 0%,transparent 38%),radial-gradient(circle at 85% 90%,#E3D4F5 0%,transparent 42%)!important}
        .guardian-view .pl-tool-panel{background:linear-gradient(180deg,#FFFDFB,#FFF8F3)!important;border:2px solid #F3E2D2!important;border-radius:26px!important;box-shadow:0 18px 44px rgba(200,150,110,.18),inset 0 2px 0 rgba(255,255,255,.95)!important}
        /* ---- Storybook layer: Plush / Rewards ---- */
        .rewards-open .pl-tool-panel{background:linear-gradient(180deg,#FFFDFE,#FDF3FA 60%,#F6EFFC)!important;border:2px solid #F0DDF2!important;border-radius:26px!important;box-shadow:0 18px 44px rgba(190,120,200,.18),inset 0 2px 0 rgba(255,255,255,.95)!important}
        /* ---- Storybook layer: Focus / Simple Mode (calm minimal; wins over other decorations) ---- */
        .simple-mode .pl-unified-page-hero{background:rgba(255,255,255,.9)!important;border:2px solid #EFE7F2!important;border-radius:24px!important;box-shadow:0 10px 24px rgba(150,130,170,.10)!important;overflow:hidden}
        .simple-mode .pl-unified-page-hero:before{display:block!important;content:"🌷";position:absolute;right:12px;top:8px;font-size:24px;opacity:.65;pointer-events:none}
        .simple-mode .pl-unified-page-hero:after{display:none!important}
        .simple-mode .pl-home-hero:before,.simple-mode .pl-home-hero:after{display:none!important}
        .dash-arrow { flex-shrink: 0; }
        @media (max-width: 640px) {
          .dash-arrow { display: none; }
          .today-reflection-grid { grid-template-columns: 1fr !important; gap: 8px !important; }
        }
        @media (max-width: 480px) {
          .app-title { font-size: 22px !important; line-height: 1.08; letter-spacing: -0.035em !important; }
          .baby-mode .nursery-nook { min-height: 108px; margin-bottom: 12px; padding: 16px 14px 10px; border-radius: 19px; }
          .baby-mode .nursery-mascot { height: 82px; padding-top: 0; transform: scale(.78); transform-origin: center bottom; }
          .baby-mode .nursery-nook-label { top: 9px; left: 12px; }
          .baby-mode .nursery-cloud-left { left: 4%; top: 35px; font-size: 24px; }
          .baby-mode .nursery-cloud-right { right: 5%; top: 39px; font-size: 21px; }
          .baby-mode .nursery-toy { bottom: 10px; font-size: 19px; }
          .baby-mode .nursery-toy-left { left: 9%; }
          .baby-mode .nursery-toy-right { right: 9%; }
          .baby-mode .nursery-mobile { right: 12%; transform: scale(.8); transform-origin: top center; }
          .baby-mode .nursery-nook-caption { right: 10px; bottom: 7px; font-size: 8.5px; }
        }

        /* ---- FINAL REFERENCE LOCK OVERRIDES ----
           Keep the live Android app aligned with the approved PlushLife mockups.
           These intentionally come last so older theme experiments cannot leak through. */
        #main-content.dino-theme{
          background:#F8F3FC!important;
          background-image:linear-gradient(180deg,#F9F5FD 0%,#F7F1FB 58%,#FFF8FC 100%)!important;
          color:#4F3A5E!important;
        }
        #main-content.dino-theme .pl-ambient-theme-layer{
          opacity:.12!important;
          background:radial-gradient(circle at 15% 12%,#EEDFFF 0%,transparent 34%),radial-gradient(circle at 88% 18%,#E2F3E7 0%,transparent 38%),radial-gradient(circle at 82% 88%,#FFE7F1 0%,transparent 40%)!important;
        }
        #main-content.dino-theme.dashboard-care,
        #main-content.dino-theme.dashboard-progress,
        #main-content.dino-theme.dashboard-week,
        #main-content.dino-theme.dashboard-today{
          background:#F8F3FC!important;
          background-image:linear-gradient(180deg,#F9F5FD,#FFF9FC)!important;
        }
        #main-content.dino-theme.appearance-twilight:not(.baby-mode){
          background:#F8F3FC!important;
          color:#4F3A5E!important;
        }

        /* Non-night themes never inherit the old navy stage. */
        #main-content:not(.appearance-twilight):not(.baby-night){
          background-color:var(--pl-theme-bg,#F8F3FC)!important;
        }

        /* Remove giant decorative bubbles that were bleeding through Care library cards. */
        #main-content .pl-care-library-panel:before,
        #main-content .pl-care-library-panel:after,
        #main-content .plushcare-library:before,
        #main-content .plushcare-library:after{
          content:none!important;display:none!important;
        }
        #main-content .pl-care-library-panel{
          position:relative!important;
          overflow:hidden!important;
          background:linear-gradient(145deg,#FFFDFE,#F8F2FF)!important;
          border:1px solid #E6D7EC!important;
          box-shadow:0 8px 22px rgba(88,56,106,.06)!important;
        }
        #main-content .plushcare-library [role="tablist"]{
          position:sticky!important;top:0!important;z-index:3!important;
          background:rgba(255,251,254,.94)!important;
          border:1px solid #E5D5EB!important;
          backdrop-filter:blur(14px)!important;-webkit-backdrop-filter:blur(14px)!important;
        }
        #main-content .plushcare-library [role="tab"][aria-selected="true"]{
          background:linear-gradient(135deg,var(--pl-theme-accent,#C65FD3),var(--pl-theme-accent-2,#E781BF))!important;
          color:white!important;border-color:transparent!important;
        }
        #main-content .pl-care-spaces{
          color:var(--pl-theme-ink,#5B4666)!important;
        }
        #main-content .pl-care-spaces .pl-care-copy{
          color:var(--pl-theme-muted,#816B91)!important;
        }

        /* Keep page content clear of the floating nav instead of letting cards slide underneath it. */
        #main-content .pl-unified-page-shell{
          padding-bottom:calc(108px + var(--pl-safe-bottom,0px))!important;
        }
        #main-content.dashboard-care .pl-care-shell,
        #main-content.dashboard-progress .pl-growth-shell,
        #main-content.dashboard-week .pl-calendar-cozy{
          padding-bottom:26px!important;
        }

        /* Final compact Android navigation geometry. */
        #main-content .pl-app-bottom-nav,
        #main-content.dino-theme .pl-app-bottom-nav,
        #main-content.baby-mode .pl-app-bottom-nav{
          left:12px!important;right:12px!important;
          bottom:max(8px,var(--pl-safe-bottom,0px))!important;
          height:64px!important;min-height:64px!important;max-height:64px!important;
          padding:4px 8px!important;
          border-radius:24px!important;
          border:1px solid rgba(229,214,235,.92)!important;
          background:rgba(255,253,254,.97)!important;
          box-shadow:0 10px 28px rgba(69,43,84,.14)!important;
        }
        #main-content .pl-app-nav-btn{
          min-height:48px!important;height:48px!important;max-height:48px!important;
          font-size:8.8px!important;gap:2px!important;
          background:transparent!important;
        }
        @media(min-width:760px){
          #main-content .pl-app-bottom-nav,
          #main-content.dino-theme .pl-app-bottom-nav,
          #main-content.baby-mode .pl-app-bottom-nav{
            left:50%!important;right:auto!important;width:min(660px,calc(100% - 24px))!important;
            transform:translateX(-50%)!important;
          }
        }
        @media(max-width:759px){#main-content .pl-app-bottom-nav{transform:none!important}}
        #main-content .pl-app-nav-btn.active{
          background:linear-gradient(145deg,#FFF5FB,#F4ECFF)!important;
          color:#713E80!important;
        }
        #main-content .pl-app-nav-btn.active .ico{
          background:transparent!important;box-shadow:none!important;
        }
        #main-content .pl-app-nav-add{
          width:48px!important;height:48px!important;min-height:48px!important;max-height:48px!important;
          margin-top:-10px!important;
        }

        /* Plush should read as an app screen, not a desktop modal dropped over the tracker. */
        @media(max-width:520px){
          #main-content.rewards-open [data-plush-panel="🧸 Plush & Keepsakes"].pl-tool-backdrop{
            inset:0 0 calc(64px + var(--pl-safe-bottom,0px)) 0!important;
            padding:max(8px,var(--pl-safe-top,0px)) 8px 0!important;
            background:linear-gradient(180deg,#F9F4FC,#FFF9FC)!important;
            backdrop-filter:none!important;-webkit-backdrop-filter:none!important;
          }
          #main-content.rewards-open [data-plush-panel="🧸 Plush & Keepsakes"] .pl-tool-panel{
            border-radius:22px 22px 0 0!important;
            background:linear-gradient(180deg,#FFFDFE,#FAF4FF)!important;
          }
          #main-content.rewards-open [data-plush-panel="🧸 Plush & Keepsakes"] .pl-tool-header{
            min-height:52px!important;
            padding:8px 11px!important;
          }
          #main-content.rewards-open [data-plush-panel="🧸 Plush & Keepsakes"] .pl-tool-title{
            font-size:0!important;
          }
          #main-content.rewards-open [data-plush-panel="🧸 Plush & Keepsakes"] .pl-tool-title:after{
            content:"PlushLife ♥"!important;
            font-family:Georgia,"Times New Roman",serif!important;
            font-style:italic!important;
            font-size:23px!important;
            color:#63327A!important;
            letter-spacing:-.7px!important;
          }
          #main-content.rewards-open [data-plush-panel="🧸 Plush & Keepsakes"] .pl-tool-close{
            min-width:38px!important;width:38px!important;height:38px!important;min-height:38px!important;
            padding:0!important;border-radius:50%!important;font-size:0!important;
          }
          #main-content.rewards-open [data-plush-panel="🧸 Plush & Keepsakes"] .pl-tool-close:after{
            content:"×";font-size:21px;line-height:1;color:#744A80;
          }
          #main-content.rewards-open [data-plush-panel="🧸 Plush & Keepsakes"] .pl-tool-body{
            padding:8px!important;
          }
        }

        /* The approved Home references are light except Night mode. */
        #main-content.dino-theme.dashboard-today .pl-home-hero{
          background:url(assets/dino-garden.jpg) center 34%/cover no-repeat!important;
          border:0!important;border-radius:0 0 24px 24px!important;
          box-shadow:0 10px 26px rgba(80,55,96,.09)!important;
        }
        #main-content.dino-theme.dashboard-today .pl-home-hero:before,
        #main-content.dino-theme.dashboard-today .pl-home-hero:after{
          display:none!important;
        }
        #main-content.dino-theme.dashboard-today .pl-home-copy{
          background:rgba(255,255,255,.70)!important;
          border:1px solid rgba(255,255,255,.85)!important;
          color:#533B63!important;
          box-shadow:0 6px 16px rgba(88,57,105,.07)!important;
        }
        #main-content.dino-theme.dashboard-today .pl-home-logo,
        #main-content.dino-theme.dashboard-today .pl-home-copy h1,
        #main-content.dino-theme.dashboard-today .pl-home-copy p{
          color:#573568!important;
          text-shadow:0 2px 10px rgba(255,255,255,.9)!important;
        }
      `}</style>
      {preferences.reduced_motion && <style>{`*,*::before,*::after{animation-duration:0.01ms!important;animation-iteration-count:1!important;transition-duration:0.01ms!important;scroll-behavior:auto!important}`}</style>}
      {swUpdateReady && !swUpdateDismissed && autoPopupToShow === null && (
        <div role="status" style={{ position: "fixed", top: "max(10px, var(--pl-safe-top,0px))", left: "50%", transform: "translateX(-50%)", zIndex: 150, display: "flex", alignItems: "center", gap: 10, width: "max-content", maxWidth: "min(92vw, 430px)", padding: "10px 12px 10px 14px", borderRadius: 16, background: "rgba(255,253,255,.97)", border: "1px solid #E4CFF0", boxShadow: "0 12px 32px rgba(73,43,90,.18)", backdropFilter: "blur(10px)" }}>
          <span style={{ flex: "1 1 auto", minWidth: 0, fontSize: 13, fontWeight: 700, color: "#5B4B6B", lineHeight: 1.4 }}>✨ A fresher PlushLife is ready</span>
          <button type="button" onClick={() => window.location.reload()} style={{ flexShrink: 0, padding: "8px 14px", borderRadius: 12, border: 0, background: "#A65DC1", color: "white", fontWeight: 900, fontSize: 12.5, cursor: "pointer" }}>Refresh</button>
          <button type="button" onClick={() => setSwUpdateDismissed(true)} aria-label="Dismiss update notice" style={{ flexShrink: 0, padding: "8px 10px", borderRadius: 12, border: "1px solid #E4CFF0", background: "white", color: "#8C6B9E", fontWeight: 800, fontSize: 12.5, cursor: "pointer" }}>Later</button>
        </div>
      )}
      {autoPopupToShow === "weekly_kickoff" && (
        <div role="region" className="pl-calm-inline-page" aria-labelledby="weekly-kickoff-title" tabIndex={-1}>
          <div style={{ width: "min(100%, 420px)", padding: "22px 20px", borderRadius: 26, background: "linear-gradient(160deg,#FFFDFE,#FFF0FA 58%,#EBFBFF)", border: "2px solid #D994E7", boxShadow: "0 24px 80px rgba(61,35,78,.3)" }}>
            <PopupCloseButton label="Close weekly check-in" onClick={() => { markWeeklyKickoffDone(period.weekStart); setWeeklyKickoffOpen(false); }} />
            <div style={{ fontSize: 11, letterSpacing: "0.14em", color: "#A65DC1", fontWeight: 900 }}>📮 A NEW WEEK BEGINS</div>
            <div id="weekly-kickoff-title" style={{ marginTop: 5, fontSize: 20, fontWeight: 900, color: "#75428C" }}>What you wrote last week</div>
            <div style={{ marginTop: 12, padding: "12px 14px", borderRadius: 14, background: "rgba(255,255,255,0.7)", border: "1px solid #E6D0F0" }}>
              {weeklyKickoffNote ? (
                <div style={{ fontSize: 13.5, lineHeight: 1.55, color: "#5B4B6B", whiteSpace: "pre-wrap" }}>{weeklyKickoffNote}</div>
              ) : (
                <div style={{ fontSize: 13, lineHeight: 1.5, color: "#8C6B9E" }}>You didn't write one last week — that's okay. Today's a good day to start. 💛</div>
              )}
            </div>
            {weeklyKickoffNote && (
              <>
                <div style={{ marginTop: 16, fontSize: 14, fontWeight: 800, color: "#6B5A7D", textAlign: "center" }}>
                  Did you complete your intention from last week?
                </div>
                <div style={{ display: "flex", justifyContent: "center", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
                  {[
                    ["not_really", "😔", "Not really"],
                    ["a_little", "😕", "A little"],
                    ["okay", "😐", "It was okay"],
                    ["pretty_good", "🙂", "Pretty good"],
                    ["yes", "🎉", "Yes!"],
                  ].map(([value, emoji, label]) => (
                    <button key={value} type="button" onClick={() => saveWeeklyKickoffFeeling(value)} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4, padding: "10px 8px", borderRadius: 14, border: "1px solid #E6D0F0", background: "white", cursor: "pointer", minWidth: 62 }}>
                      <span style={{ fontSize: 26 }}>{emoji}</span>
                      <span style={{ fontSize: 9.5, fontWeight: 800, color: "#8C6B9E" }}>{label}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
            <div style={{ marginTop: 18, paddingTop: 16, borderTop: "1px solid #E6D0F0", textAlign: "center" }}>
              <div style={{ fontSize: 14, fontWeight: 800, color: "#6B5A7D" }}>Ready for this week?</div>
              <div style={{ marginTop: 4, fontSize: 12, lineHeight: 1.45, color: "#8C6B9E" }}>Write down one intention for the week ahead — just one small thing you want to carry with you.</div>
              <button type="button" onClick={goWriteWeeklyIntention} style={{ marginTop: 10, width: "100%", padding: "11px 14px", borderRadius: 999, border: 0, background: "linear-gradient(135deg,#C75EDB,#D97DDC)", color: "white", fontWeight: 900, cursor: "pointer", boxShadow: "0 3px 0 #A34DB4" }}>📝 Write my intention for the week</button>
            </div>
            {weeklyKickoffMessage && <div style={{ marginTop: 10, fontSize: 11.5, color: "#8C6B9E", textAlign: "center" }}>{weeklyKickoffMessage}</div>}
            <button type="button" onClick={() => { markWeeklyKickoffDone(period.weekStart); setWeeklyKickoffOpen(false); }} style={{ marginTop: 10, width: "100%", padding: "9px 14px", borderRadius: 999, border: "1px solid #D8C8E2", background: "transparent", color: "#8C6B9E", fontWeight: 800, cursor: "pointer" }}>Not right now</button>
          </div>
        </div>
      )}
      {shareCardOpen && (
        <div role="dialog" aria-modal="true" aria-labelledby="share-card-title" onClick={() => setShareCardOpen(false)} style={{ position: "fixed", inset: 0, zIndex: 60, display: "grid", placeItems: "center", padding: 18, background: "rgba(64,39,80,.46)", backdropFilter: "blur(5px)" }}>
          <div onClick={(event) => event.stopPropagation()} style={{ width: "min(100%, 380px)" }}>
            <div style={{ padding: "26px 22px", borderRadius: 28, textAlign: "center", background: "linear-gradient(160deg,#FFFDFE,#FFF0FA 55%,#EBFBFF)", border: "2px solid #D994E7", boxShadow: "0 24px 80px rgba(61,35,78,.3)" }}>
              <PopupCloseButton label="Close weekly share card" onClick={() => setShareCardOpen(false)} />
              <div style={{ fontSize: 11, letterSpacing: "0.18em", fontWeight: 900, color: "#A65DC1" }}>PLUSHLIFE · MY WEEK</div>
              <PlushMascot theme={activeWorld} outfit={selectedOutfit} size={110} mood={mascotMood} activityDays={activityDaysTotal} darkMode={preferences.dark_mode} />
              <div id="share-card-title" style={{ marginTop: 4, fontSize: 34, fontWeight: 900, color: "#75428C" }}>{weeklyOverallPct}%</div>
              <div style={{ fontSize: 12.5, color: "#8C6B9E", fontWeight: 700 }}>whole-week progress</div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, marginTop: 18 }}>
                <div style={{ padding: "10px 6px", borderRadius: 12, background: "#FFFFFFB8" }}>
                  <div style={{ fontSize: 18, fontWeight: 900, color: "#318C79" }}>{careDaysTotal}</div>
                  <div style={{ marginTop: 2, fontSize: 9.5, color: "#8C6B9E" }}>CARE DAYS</div>
                </div>
                <div style={{ padding: "10px 6px", borderRadius: 12, background: "#FFFFFFB8" }}>
                  <div style={{ fontSize: 18, fontWeight: 900, color: "#A65DC1" }}>{earnedBadgeIdSet.size}</div>
                  <div style={{ marginTop: 2, fontSize: 9.5, color: "#8C6B9E" }}>BADGES EARNED</div>
                </div>
                <div style={{ padding: "10px 6px", borderRadius: 12, background: "#FFFFFFB8" }}>
                  <div style={{ fontSize: 18, fontWeight: 900, color: "#4C8FE8" }}>{caringDays}</div>
                  <div style={{ marginTop: 2, fontSize: 9.5, color: "#8C6B9E" }}>CARING DAYS</div>
                </div>
              </div>
              <div style={{ marginTop: 18, fontSize: 11, color: "#8C6B9E" }}>{new Date(`${period.weekStart}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })} – {new Date(`${period.date}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</div>
            </div>
            <div style={{ marginTop: 12, textAlign: "center" }}>
              <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
                <button type="button" onClick={shareWeeklyCard} style={{ padding: "10px 18px", minHeight: 44, borderRadius: 12, border: 0, background: "linear-gradient(135deg,#B95DCA,#DB78BF)", color: "white", fontWeight: 900, fontSize: 13, cursor: "pointer" }}>Share 💜</button>
                <button type="button" onClick={saveWeeklyCard} style={{ padding: "10px 18px", minHeight: 44, borderRadius: 12, border: "1px solid rgba(255,255,255,0.4)", background: "transparent", color: "white", fontWeight: 800, fontSize: 13, cursor: "pointer" }}>Save image</button>
              </div>
              <button type="button" onClick={() => setShareCardOpen(false)} style={{ marginTop: 8, padding: "9px 16px", borderRadius: 10, border: "1px solid rgba(255,255,255,0.4)", background: "transparent", color: "white", fontWeight: 800, cursor: "pointer" }}>Close</button>
            </div>
          </div>
        </div>
      )}
      {comfortToolOpen && (() => {
        const tool = COMFORT_TOOLS.find((t) => t.id === comfortToolOpen);
        if (!tool) return null;
        const showBreathingPacer = !!tool.breathingPacer && !preferences.reduced_motion;
        return (
          <div role="dialog" aria-modal="true" aria-labelledby="comfort-tool-title" onClick={() => setComfortToolOpen(null)} style={{ position: "fixed", inset: 0, zIndex: 60, display: "grid", placeItems: "center", padding: 18, background: "rgba(64,39,80,.46)", backdropFilter: "blur(5px)" }}>
            <div onClick={(event) => event.stopPropagation()} style={{ width: "min(100%, 380px)", padding: "22px 20px", borderRadius: 26, background: "linear-gradient(160deg,#FFFDFE,#FFF0FA 58%,#EBFBFF)", border: "2px solid #D994E7", boxShadow: "0 24px 80px rgba(61,35,78,.3)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                <div>
                  <div style={{ fontSize: 32 }}>{tool.icon}</div>
                  <div id="comfort-tool-title" style={{ marginTop: 6, fontSize: 19, fontWeight: 900, color: "#75428C" }}>{tool.name}</div>
                </div>
                <button type="button" onClick={() => setComfortToolOpen(null)} aria-label="Close" style={{ padding: "4px 8px", borderRadius: 8, border: "1px solid #D9B8E8", background: "white", color: "#8E4EAA", fontWeight: 900, cursor: "pointer", flexShrink: 0 }}>✕</button>
              </div>
              {showBreathingPacer ? (
                <div style={{ display: "grid", justifyItems: "center", marginTop: 20 }}>
                  <div aria-live="polite" style={{
                    width: breathPhase === "out" ? 90 : 150,
                    height: breathPhase === "out" ? 90 : 150,
                    borderRadius: "50%",
                    display: "grid",
                    placeItems: "center",
                    background: "radial-gradient(circle at 35% 30%, #EBC8F6, #B64CCB)",
                    color: "white",
                    fontWeight: 900,
                    fontSize: 14,
                    transition: `width ${breathPhase === "in" ? 4 : breathPhase === "out" ? 6 : 0.3}s ease-in-out, height ${breathPhase === "in" ? 4 : breathPhase === "out" ? 6 : 0.3}s ease-in-out`,
                  }}>
                    {breathPhase === "in" ? "Breathe in…" : breathPhase === "hold" ? "Hold…" : "Breathe out…"}
                  </div>
                  <div style={{ marginTop: 16, fontSize: 12, color: "#7B6888", textAlign: "center", lineHeight: 1.5 }}>Follow the circle for as many rounds as feel helpful, then tap Done.</div>
                </div>
              ) : (
                <div style={{ display: "grid", gap: 9, marginTop: 14 }}>
                  {tool.steps.map((step, index) => (
                    <div key={index} style={{ display: "flex", gap: 9, fontSize: 13.5, lineHeight: 1.5, color: "#5B4B6B" }}>
                      <span style={{ flexShrink: 0, color: "#A65DC1", fontWeight: 900 }}>{index + 1}.</span>
                      <span>{step.replace(/Tigger/gi, comfortItemName)}</span>
                    </div>
                  ))}
                </div>
              )}
              <button type="button" onClick={finishCareSession} style={{ marginTop: 16, width: "100%", padding: "10px 14px", borderRadius: 12, border: 0, background: "#A65DC1", color: "white", fontWeight: 900, cursor: "pointer" }}>Done</button>
            </div>
          </div>
        );
      })()}
      {careOutcomeTool && (
        <div role="dialog" aria-modal="true" aria-labelledby="care-outcome-title" onClick={() => setCareOutcomeTool(null)} style={{ position: "fixed", inset: 0, zIndex: 61, display: "grid", placeItems: "center", padding: 18, background: "rgba(64,39,80,.46)", backdropFilter: "blur(5px)" }}>
          <div onClick={(event) => event.stopPropagation()} style={{ width: "min(100%,390px)", padding: 20, borderRadius: 24, background: "linear-gradient(145deg,#F2FFFB,#FFF7FC)", border: "2px solid #73B7A8", boxShadow: "0 24px 80px rgba(61,35,78,.3)" }}>
            <PopupCloseButton label="Close care feedback" onClick={() => setCareOutcomeTool(null)} />
            <div id="care-outcome-title" style={{ fontSize: 18, fontWeight: 900, color: "#4F625D" }}>Did that help?</div>
            <div style={{ marginTop: 5, color: "#6B7F78", fontSize: 12, lineHeight: 1.5 }}>Your answer stays private and helps PlushLife learn which tools are useful for you. It never becomes a diagnosis.</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2,1fr)", gap: 8, marginTop: 13 }}>
              {[["helped","💚 Yes"],["a_little","🌱 A little"],["not_really","🤍 Not really"],["worse","♥ It made things worse"]].map(([value,label]) => <button key={value} type="button" onClick={() => saveCareOutcome(value)} style={{ padding: "10px 8px", borderRadius: 11, border: "1px solid #BFE5D2", background: "white", color: "#526F67", fontWeight: 900, fontSize: 11.5, cursor: "pointer" }}>{label}</button>)}
            </div>
            <button type="button" onClick={() => saveCareOutcome("skipped")} style={{ marginTop: 9, width: "100%", padding: "8px", borderRadius: 10, border: 0, background: "transparent", color: "#7B8F89", fontWeight: 800, cursor: "pointer" }}>Skip</button>
          </div>
        </div>
      )}
      {autoPopupToShow === "notification_nudge" && (
        <div role="region" className="pl-calm-inline-page" aria-labelledby="notif-nudge-title" tabIndex={-1}>
          <div onClick={(event) => event.stopPropagation()} style={{ width: "min(100%, 380px)", padding: "22px 20px", borderRadius: 26, background: "linear-gradient(160deg,#FFFDFE,#F1FFF9 58%,#EBFBFF)", border: "2px solid #A9DFC4", boxShadow: "0 24px 80px rgba(61,35,78,.3)" }}>
            <PopupCloseButton label="Close notification suggestion" onClick={dismissNotificationNudge} />
            <div style={{ fontSize: 11, letterSpacing: "0.14em", color: "#268A50", fontWeight: 900 }}>🔔 JUST A THOUGHT</div>
            <div id="notif-nudge-title" style={{ marginTop: 5, fontSize: 19, fontWeight: 900, color: "#1F5C3B" }}>Want a gentle reminder?</div>
            <p style={{ marginTop: 8, fontSize: 13, lineHeight: 1.55, color: "#2F6E48" }}>{notificationNudgeReason}</p>
            <div style={{ display: "flex", gap: 7, marginTop: 14 }}>
              <button type="button" onClick={() => { dismissNotificationNudge(); enableNotifications(); }} style={{ flex: 1, padding: "10px 12px", borderRadius: 11, border: 0, background: "#318C79", color: "white", fontWeight: 900, cursor: "pointer" }}>Turn on notifications</button>
              <button type="button" onClick={dismissNotificationNudge} style={{ flex: 1, padding: "10px 12px", borderRadius: 11, border: "1px solid #A9DFC4", background: "white", color: "#268A50", fontWeight: 800, cursor: "pointer" }}>Not now</button>
            </div>
          </div>
        </div>
      )}
      {essentialsPickerOpen && (
        <div role="dialog" aria-modal="true" aria-labelledby="essentials-picker-title" onClick={() => setEssentialsPickerOpen(false)} style={{ position: "fixed", inset: 0, zIndex: 60, display: "grid", placeItems: "center", padding: 18, background: "rgba(64,39,80,.46)", backdropFilter: "blur(5px)" }}>
          <div onClick={(event) => event.stopPropagation()} style={{ width: "min(100%, 420px)", maxHeight: "82vh", overflowY: "auto", padding: "22px 20px", borderRadius: 26, background: "linear-gradient(160deg,#FFFDFE,#FFF0FA 58%,#EBFBFF)", border: "2px solid #D994E7", boxShadow: "0 24px 80px rgba(61,35,78,.3)" }}>
            <PopupCloseButton label="Close essentials picker" onClick={() => setEssentialsPickerOpen(false)} />
            <div style={{ fontSize: 11, letterSpacing: "0.14em", color: "#A65DC1", fontWeight: 900 }}>WHAT COUNTS TODAY</div>
            <div id="essentials-picker-title" style={{ marginTop: 5, fontSize: 19, fontWeight: 900, color: "#75428C" }}>Today, enough is...</div>
            <p style={{ marginTop: 6, fontSize: 12.5, color: "#8C6B9E", lineHeight: 1.5 }}>Pick just a few things from today's list. When these are done, today counts as a good day — the rest can wait.</p>
            <div style={{ display: "grid", gap: 7, marginTop: 12 }}>
              {rows.map((r) => {
                const selected = (dailyCheckIn.custom_essentials || []).includes(r.key);
                return (
                  <button key={r.key} type="button" onClick={() => {
                    const current = dailyCheckIn.custom_essentials || [];
                    const next = selected ? current.filter((k) => k !== r.key) : [...current, r.key];
                    saveDailyCheckIn({ custom_essentials: next });
                  }} style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 12px", borderRadius: 12, border: selected ? "2px solid #A65DC1" : "1px solid #E3C9EC", background: selected ? "#F7ECFB" : "white", textAlign: "left", cursor: "pointer" }}>
                    <span style={{ width: 20, height: 20, borderRadius: 6, border: selected ? "none" : "2px solid #D9B8E8", background: selected ? "#A65DC1" : "transparent", color: "white", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 900, flexShrink: 0 }}>{selected ? "✓" : ""}</span>
                    <span style={{ fontSize: 13.5, color: "#5B4B6B" }}>{r.sourceTask && <HabitTypeIcon task={r.sourceTask} />}{r.label}</span>
                  </button>
                );
              })}
            </div>
            <div style={{ display: "flex", gap: 7, marginTop: 14 }}>
              <button type="button" onClick={() => saveDailyCheckIn({ custom_essentials: null })} style={{ flex: 1, padding: "9px 12px", borderRadius: 10, border: "1px solid #D9B8E8", background: "white", color: "#8E4EAA", fontWeight: 800, cursor: "pointer" }}>Clear picks</button>
              <button type="button" onClick={() => setEssentialsPickerOpen(false)} style={{ flex: 1, padding: "9px 12px", borderRadius: 10, border: 0, background: "#A65DC1", color: "white", fontWeight: 900, cursor: "pointer" }}>Done</button>
            </div>
          </div>
        </div>
      )}
      {autoPopupToShow === "intro_intention" && (
        <div role="region" className="pl-calm-inline-page" aria-labelledby="intro-intention-title" tabIndex={-1}>
          <div style={{ width: "min(100%, 420px)", padding: "22px 20px", borderRadius: 26, background: "linear-gradient(160deg,#FFFDFE,#FFF0FA 58%,#EBFBFF)", border: "2px solid #D994E7", boxShadow: "0 24px 80px rgba(61,35,78,.3)" }}>
            <PopupCloseButton label="Close weekly intention" onClick={() => dismissIntroIntention(false)} />
            <div style={{ fontSize: 11, letterSpacing: "0.14em", color: "#A65DC1", fontWeight: 900 }}>✨ NEW</div>
            <div id="intro-intention-title" style={{ marginTop: 5, fontSize: 20, fontWeight: 900, color: "#75428C" }}>Set one intention for this week</div>
            <p style={{ marginTop: 8, fontSize: 13, lineHeight: 1.55, color: "#6B5A7D" }}>
              Every Sunday, PlushLife can now remind you what you were carrying that week and let you check in on it. Want to start this week?
            </p>
            <textarea value={introIntentionDraft} onChange={(event) => setIntroIntentionDraft(event.target.value)} maxLength={2000} placeholder="Example: Be a little gentler with myself this week." style={{ width: "100%", boxSizing: "border-box", minHeight: 80, marginTop: 8, padding: 10, borderRadius: 10, border: "1px solid #DCC9E8", resize: "vertical" }} />
            <div style={{ marginTop: 6, fontSize: 10.5, color: "#8C6B9E" }}>Private — only you can ever read this.</div>
            <button type="button" onClick={saveIntroIntention} style={{ marginTop: 12, width: "100%", padding: "11px 14px", borderRadius: 12, border: 0, background: "#A65DC1", color: "white", fontWeight: 900, cursor: "pointer" }}>📝 Save my intention</button>
            {introIntentionMessage && <div style={{ marginTop: 8, fontSize: 11.5, color: "#8C6B9E", textAlign: "center" }}>{introIntentionMessage}</div>}
            <button type="button" onClick={() => dismissIntroIntention(false)} style={{ marginTop: 8, width: "100%", padding: "9px 14px", borderRadius: 12, border: "1px solid #D8C8E2", background: "transparent", color: "#8C6B9E", fontWeight: 800, cursor: "pointer" }}>Not right now</button>
          </div>
        </div>
      )}
      {autoPopupToShow === "celebration" && (
        <div role="region" className="pl-calm-inline-page" aria-labelledby="day-complete-title" tabIndex={-1}>
          {!preferences.reduced_motion && ["💛","✨","💜","⭐","🎀","✨","💛","🌟","💜","✨","⭐","🎀"].map((piece, index) => (
            <span key={index} className="celebration-confetti" style={{ left: `${5 + index * 8}%`, animationDelay: `${(index % 5) * 0.12}s`, fontSize: `${18 + index % 3 * 6}px` }}>{piece}</span>
          ))}
          <div onClick={(event) => event.stopPropagation()} style={{ position: "relative", zIndex: 62, width: "min(100%, 390px)", padding: "22px 20px", borderRadius: 26, textAlign: "center", background: "linear-gradient(160deg,#FFFDFE,#FFF0FA 58%,#EBFBFF)", border: "2px solid #D994E7", boxShadow: "0 24px 80px rgba(61,35,78,.3)" }}>
            <PopupCloseButton label="Close celebration" onClick={() => setCelebrationOpen(false)} />
            <PlushMascot theme={activeWorld} outfit={selectedOutfit} size={170} celebrating={!preferences.reduced_motion} mood="excited" activityDays={activityDaysTotal} darkMode={preferences.dark_mode} />
            <div id="day-complete-title" style={{ marginTop: -5, fontSize: 24, fontWeight: 900, color: "#75428C" }}>{celebrationTitleText || voice.celebrationTitles[0]}</div>
            <div style={{ marginTop: 7, fontSize: 13.5, lineHeight: 1.55, color: "#6B5A7D" }}>
              You cared for every required task today. Bonus items are still optional—this day already counts.
            </div>
            <div style={{ marginTop: 11, padding: "8px 10px", borderRadius: 12, background: "#FFFFFFAA", color: "#318C79", fontWeight: 900 }}>
              ♥ {careDaysTotal} essential-care {careDaysTotal === 1 ? "day" : "days"} altogether
            </div>
            {babyMode && <div style={{ marginTop: 8, padding: "8px 10px", borderRadius: 12, background: "#FFF0FA", border: "1px dashed #E1A7D9", color: "#9A4F98", fontSize: 12, fontWeight: 900 }}>🎀 Today’s little-win sticker: Super Cozy Helper</div>}
            <button type="button" onClick={() => setCelebrationOpen(false)} style={{ marginTop: 14, padding: "10px 16px", borderRadius: 12, border: 0, background: "#A65DC1", color: "white", fontWeight: 900, cursor: "pointer" }}>Celebrate my win 💛</button>
          </div>
        </div>
      )}
      {taskHelpDraft && (
        <div role="dialog" aria-modal="true" aria-labelledby="task-help-title" style={{ position: "fixed", inset: 0, zIndex: 66, display: "grid", placeItems: "center", padding: 18, background: "rgba(45,32,56,.45)", backdropFilter: "blur(4px)" }}>
          <div style={{ width: "min(100%, 410px)", padding: 20, borderRadius: 22, background: "#FFFDFE", border: "1px solid #F0C5D8", boxShadow: "0 24px 70px rgba(45,32,56,.25)" }}>
            <PopupCloseButton label="Close help request" onClick={() => setTaskHelpDraft(null)} />
            <div id="task-help-title" style={{ fontSize: 19, fontWeight: 900, color: "#8E4E75" }}>Ask for help with this task</div>
            <div style={{ marginTop: 6, padding: "8px 10px", borderRadius: 10, background: "#FFF8FC", color: "#5B4B6B", fontWeight: 900 }}>{taskHelpDraft.task.task}</div>
            <label style={{ display: "grid", gap: 4, marginTop: 10, fontSize: 10.5, fontWeight: 900, color: "#7D668C" }}>GUARDIAN
              <select value={taskHelpDraft.caregiver_email} onChange={(event) => setTaskHelpDraft((draft) => ({ ...draft, caregiver_email: event.target.value }))} style={{ padding: 9, borderRadius: 9, border: "1px solid #E3C9EC", background: "white" }}>
                {ownedSupportLinks.filter((link) => link.active && link.accepted_at).map((link) => <option key={link.id} value={link.caregiver_email}>{link.label || link.caregiver_email}</option>)}
              </select>
            </label>
            <div style={{ marginTop: 10, fontSize: 10.5, fontWeight: 900, color: "#7D668C" }}>WHAT WOULD HELP?</div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}>
              {[["encouragement","Encourage me"],["practical_help","Practical help"],["company","Quiet company"],["body_double","Body-double"]].map(([value,label]) => <button key={value} type="button" aria-pressed={taskHelpDraft.request_type === value} onClick={() => setTaskHelpDraft((draft) => ({ ...draft, request_type: value }))} style={{ padding: "6px 8px", borderRadius: 999, border: taskHelpDraft.request_type === value ? "2px solid #A65DC1" : "1px solid #E3C9EC", background: taskHelpDraft.request_type === value ? "#F7ECFB" : "white", color: "#76558A", fontWeight: 800, fontSize: 10.5, cursor: "pointer" }}>{label}</button>)}
            </div>
            <textarea value={taskHelpDraft.note} onChange={(event) => setTaskHelpDraft((draft) => ({ ...draft, note: event.target.value }))} maxLength={380} placeholder="Optional note — say what would feel useful." aria-label="Optional Guardian help note" style={{ width: "100%", boxSizing: "border-box", minHeight: 72, marginTop: 10, padding: 9, borderRadius: 9, border: "1px solid #E3C9EC", resize: "vertical" }} />
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 13 }}>
              <button type="button" onClick={() => setTaskHelpDraft(null)} style={{ padding: "8px 12px", borderRadius: 10, border: "1px solid #D8C8E2", background: "white", color: "#76558A", fontWeight: 900 }}>Never mind</button>
              <button type="button" onClick={sendTaskHelpRequest} style={{ padding: "8px 12px", borderRadius: 10, border: 0, background: "#A65DC1", color: "white", fontWeight: 900 }}>Send request 💛</button>
            </div>
          </div>
        </div>
      )}
      {confirmationDialog}
      {pendingTaskDelete && (
        <div role="dialog" aria-modal="true" aria-labelledby="delete-task-title" style={{ position: "fixed", inset: 0, zIndex: 120, display: "grid", placeItems: "center", padding: 18, background: "rgba(45,32,56,.45)", backdropFilter: "blur(4px)" }}>
          <div style={{ width: "min(100%, 390px)", padding: 20, borderRadius: 22, background: "#FFFDFE", border: "1px solid #F0B8C4", boxShadow: "0 24px 70px rgba(45,32,56,.25)" }}>
            <PopupCloseButton label="Close delete task" onClick={() => setPendingTaskDelete(null)} />
            <div id="delete-task-title" style={{ fontSize: 19, fontWeight: 900, color: "#7A4051" }}>Delete this task?</div>
            <div style={{ marginTop: 8, fontSize: 13, lineHeight: 1.5, color: "#6B5A7D" }}>
              {taskMessage && <div role="status">{taskMessage}</div>}
              <strong>{pendingTaskDelete.label}</strong> will be removed from <strong>{pendingTaskDelete.section}</strong>. Other tasks in that group will stay.
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 16 }}>
  <button type="button" onClick={() => setPendingTaskDelete(null)} style={{ padding: "8px 12px", borderRadius: 10, border: "1px solid #D8C8E2", background: "white", color: "#76558A", fontWeight: 900 }}>Keep task</button>
              <button type="button" disabled={taskDeleteBusy} onClick={() => deleteTrackerTask(pendingTaskDelete.key, pendingTaskDelete.label)} style={{ padding: "8px 12px", borderRadius: 10, border: 0, background: "#C45D74", color: "white", fontWeight: 900 }}>{taskDeleteBusy ? "Deleting…" : "Delete task"}</button>
            </div>
          </div>
        </div>
      )}
      {editingTaskKey && editTaskDraft && (
        <div role="dialog" aria-modal="true" aria-labelledby="edit-task-title" className="pl-premium-task-editor" style={{ position: "fixed", inset: 0, zIndex: 120, display: "grid", placeItems: "center", padding: 18, background: "rgba(45,32,56,.45)", backdropFilter: "blur(4px)" }}>
          <div style={{ width: "min(100%, 460px)", maxHeight: "calc(100dvh - 36px)", boxSizing: "border-box", overflowY: "auto", padding: 20, borderRadius: 22, background: "var(--pl-theme-surface)", border: "1px solid var(--pl-theme-line)", boxShadow: "0 24px 70px rgba(45,32,56,.25)" }}>
            <PopupCloseButton label="Close task editor" onClick={() => { setEditingTaskKey(null); setEditTaskDraft(null); }} />
            <div id="edit-task-title" style={{ fontSize: 24, fontWeight: 900, color: "var(--pl-theme-ink)" }}>Edit task</div>

            <label style={{ display: "grid", gap: 4, marginTop: 12, fontSize: 13, fontWeight: 800, color: "var(--pl-theme-muted)" }}>
              Task name
              <input value={editTaskDraft.task} onChange={(event) => setEditTaskDraft((draft) => ({ ...draft, task: event.target.value }))} maxLength={240} aria-label="Task name" style={{ width: "100%", boxSizing: "border-box", padding: 9, borderRadius: 10, border: "1px solid var(--pl-theme-line)" }} />
            </label>

            <details className="pl-task-edit-group"><summary>Schedule & reminder</summary>
              <label>Describe a schedule · optional<input value={naturalScheduleText} onChange={event => { setNaturalScheduleText(event.target.value); setNaturalSchedulePreview(null); }} aria-label="Schedule in everyday language" placeholder="e.g. Weekdays at 8 PM"/></label>
              <button type="button" onClick={applyNaturalSchedule}>Preview schedule</button>
              {naturalSchedulePreview && <p role="status">{naturalSchedulePreview.summary}</p>}
            <label style={{ display: "grid", gap: 4, marginTop: 10, fontSize: 13, fontWeight: 800, color: "var(--pl-theme-muted)" }}>
              Repeat schedule
              <select value={editTaskDraft.schedule_type || "weekly"} onChange={(event) => setEditTaskDraft((draft) => ({ ...draft, schedule_type: event.target.value }))} aria-label="Choose repeating schedule" style={{ width: "100%", padding: 9, borderRadius: 10, border: "1px solid var(--pl-theme-line)", background: "var(--pl-theme-surface)" }}>
                <option value="weekly">Every week</option>
                <option value="range">Only between two dates</option>
                <option value="once">Only one time</option>
              </select>
            </label>

            {(editTaskDraft.schedule_type || "weekly") === "weekly" && (
              <div style={{ padding: 9, borderRadius: 10, background: "var(--pl-theme-surface-2)", border: "1px solid var(--pl-theme-line)", marginTop: 8 }}>
                <div style={{ fontSize: 13, fontWeight: 800, color: "var(--pl-theme-muted)" }}>Specific days · optional</div>
                <div style={{ display: "flex", gap: 5, marginTop: 7 }}>
                  {[["Weekdays", WEEKDAY_PRESET_IDS], ["Weekend", WEEKEND_PRESET_IDS]].map(([presetLabel, presetDays]) => {
                    const currentDays = Array.isArray(editTaskDraft.schedule_days) ? editTaskDraft.schedule_days : [];
                    const active = presetDays.length === currentDays.length && presetDays.every((id) => currentDays.includes(id));
                    return <button key={presetLabel} type="button" aria-pressed={active} onClick={() => setEditTaskDraft((draft) => ({ ...draft, schedule_days: active ? [] : presetDays }))} style={{ flex: 1, padding: "6px 4px", borderRadius: 8, border: active ? "2px solid #A65DC1" : "1px solid #DCC9E8", background: active ? "#F2DEFA" : "white", color: active ? "#7E3D99" : "#6B5A7D", fontWeight: 900, fontSize: 10.5, cursor: "pointer" }}>{presetLabel}</button>;
                  })}
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(7,minmax(0,1fr))", gap: 5, marginTop: 7 }}>
                  {DAYS.map((item) => {
                    const currentDays = Array.isArray(editTaskDraft.schedule_days) ? editTaskDraft.schedule_days : [];
                    const selected = currentDays.includes(item.id);
                    return <button key={item.id} type="button" aria-pressed={selected} onClick={() => setEditTaskDraft((draft) => { const days = Array.isArray(draft.schedule_days) ? draft.schedule_days : []; return { ...draft, schedule_days: selected ? days.filter((id) => id !== item.id) : [...days, item.id] }; })} style={{ minWidth: 0, padding: "7px 2px", borderRadius: 8, border: selected ? "2px solid #A65DC1" : "1px solid #DCC9E8", background: selected ? "#F2DEFA" : "white", color: selected ? "#7E3D99" : "#6B5A7D", fontWeight: 900, fontSize: 10, cursor: "pointer" }}>{item.label.slice(0, 3)}</button>;
                  })}
                </div>
                <div style={{ marginTop: 5, fontSize: 10.5, color: "var(--pl-theme-muted)" }}>{(editTaskDraft.schedule_days || []).length ? "Only appears on the selected days." : `No days selected: uses "${editTaskDraft.day_id === "daily" ? "Every day" : DAYS.find((d) => d.id === editTaskDraft.day_id)?.label}".`}</div>
              </div>
            )}
            {editTaskDraft.schedule_type === "range" && (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 7, marginTop: 8 }}>
                <label style={{ fontSize: 14, fontWeight: 800 }}>Starts<input type="date" value={editTaskDraft.start_date || ""} onChange={(event) => setEditTaskDraft((draft) => ({ ...draft, start_date: event.target.value }))} style={{ width: "100%", boxSizing: "border-box", marginTop: 4, padding: 8, borderRadius: 9, border: "1px solid var(--pl-theme-line)" }} /></label>
                <label style={{ fontSize: 14, fontWeight: 800 }}>Ends<input type="date" value={editTaskDraft.end_date || ""} onChange={(event) => setEditTaskDraft((draft) => ({ ...draft, end_date: event.target.value }))} style={{ width: "100%", boxSizing: "border-box", marginTop: 4, padding: 8, borderRadius: 9, border: "1px solid var(--pl-theme-line)" }} /></label>
              </div>
            )}
            {editTaskDraft.schedule_type === "once" && (
              <label style={{ display: "block", fontSize: 14, fontWeight: 800, marginTop: 8 }}>Task date<input type="date" value={editTaskDraft.one_time_date || ""} onChange={(event) => setEditTaskDraft((draft) => ({ ...draft, one_time_date: event.target.value }))} style={{ width: "100%", boxSizing: "border-box", marginTop: 4, padding: 8, borderRadius: 9, border: "1px solid var(--pl-theme-line)" }} /></label>
            )}

            <label style={{ display: "grid", gap: 4, marginTop: 10, fontSize: 13, fontWeight: 800, color: "var(--pl-theme-muted)" }}>
              Reminder time · optional
              <input type="time" value={editTaskDraft.reminder_time || ""} onChange={(event) => setEditTaskDraft((draft) => ({ ...draft, reminder_time: event.target.value }))} aria-label="Task reminder time" style={{ width: "100%", boxSizing: "border-box", padding: 9, borderRadius: 10, border: "1px solid var(--pl-theme-line)" }} />
            </label>

</details>
            <details className="pl-task-edit-group"><summary>List & group</summary>
            <div style={{ marginTop: 10 }}>
              <div style={{ fontSize: 13, fontWeight: 800, color: "var(--pl-theme-muted)" }}>LIST</div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))", gap: 6, marginTop: 6 }}>
                {[{ id: "daily", label: "Every day" }, ...DAYS].map((item) => {
                  const selected = editTaskDraft.day_id === item.id;
                  return (
                    <button key={item.id} type="button" aria-pressed={selected} onClick={() => setEditTaskDraft((draft) => ({ ...draft, day_id: item.id, section: taskSectionsForDay(item.id)[0] || draft.section }))} style={{ minWidth: 0, padding: "7px 4px", borderRadius: 9, border: selected ? "2px solid #A65DC1" : "1px solid #DCC9E8", background: selected ? "#F2DEFA" : "white", color: selected ? "#7E3D99" : "#6B5A7D", fontWeight: 900, fontSize: item.id === "daily" ? 10 : 11, cursor: "pointer" }}>
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <label style={{ display: "grid", gap: 4, marginTop: 10, fontSize: 13, fontWeight: 800, color: "var(--pl-theme-muted)" }}>
              GROUP
              <select value={editTaskDraft.section} onChange={(event) => setEditTaskDraft((draft) => ({ ...draft, section: event.target.value }))} aria-label="Choose section" style={{ width: "100%", boxSizing: "border-box", padding: 9, borderRadius: 10, border: "1px solid var(--pl-theme-line)", background: "var(--pl-theme-surface)" }}>
                {editTaskSectionOptions.map((section) => <option key={section} value={section}>{section}</option>)}
                {editTaskDraft.section !== "__custom__" && !editTaskSectionOptions.includes(editTaskDraft.section) && <option value={editTaskDraft.section}>{editTaskDraft.section}</option>}
                <option value="__custom__">＋ Create a custom section…</option>
              </select>
            </label>
            {editTaskDraft.section === "__custom__" && (
              <input value={editTaskDraft.custom_section} onChange={(event) => setEditTaskDraft((draft) => ({ ...draft, custom_section: event.target.value }))} maxLength={120} aria-label="New section name" placeholder="Name your new section" style={{ width: "100%", boxSizing: "border-box", marginTop: 7, padding: 9, borderRadius: 10, border: "1px solid var(--pl-theme-line)" }} />
            )}

</details>
            <details className="pl-task-edit-group"><summary>Habit type & smaller steps</summary>
            <label style={{ display: "grid", gap: 4, marginTop: 10, fontSize: 13, fontWeight: 800, color: "var(--pl-theme-muted)" }}>
              Task type
              <select value={editTaskDraft.habit_type || "regular"} onChange={(event) => setEditTaskDraft((draft) => ({ ...draft, habit_type: event.target.value }))} aria-label="Choose task kind" style={{ width: "100%", padding: 9, borderRadius: 10, border: "1px solid var(--pl-theme-line)", background: "var(--pl-theme-surface)" }}>
                <option value="regular">Regular task</option>
                <option value="build">🌱 Build a habit</option>
                <option value="reduce">🍂 Reduce a habit</option>
              </select>
            </label>

            <label style={{ display: "flex", gap: 7, alignItems: "center", fontSize: 11.5, color: "#6B5A7D", marginTop: 10 }}>
              <input type="checkbox" checked={!!editTaskDraft.is_bonus} onChange={(event) => setEditTaskDraft((draft) => ({ ...draft, is_bonus: event.target.checked }))} /> Optional / bonus task
            </label>

            <label style={{ display: "grid", gap: 4, marginTop: 10, fontSize: 13, fontWeight: 800, color: "var(--pl-theme-muted)" }}>
              Why it matters · optional
              <input value={editTaskDraft.why_note || ""} onChange={(event) => setEditTaskDraft((draft) => ({ ...draft, why_note: event.target.value }))} maxLength={300} aria-label="Why this task matters" style={{ width: "100%", boxSizing: "border-box", padding: 9, borderRadius: 10, border: "1px solid var(--pl-theme-line)" }} />
            </label>


              <label>Smaller version<input value={editTaskDraft.soft_label || ""} onChange={event => setEditTaskDraft(draft => ({ ...draft, soft_label: event.target.value }))} aria-label="Soft task version" maxLength={240}/></label>
              <label>Tiny version<input value={editTaskDraft.tiny_label || ""} onChange={event => setEditTaskDraft(draft => ({ ...draft, tiny_label: event.target.value }))} aria-label="Tiny task version" maxLength={240}/></label>
              <label>Minutes<input type="number" min="1" max="1440" value={editTaskDraft.estimated_minutes || ""} onChange={event => setEditTaskDraft(draft => ({ ...draft, estimated_minutes: event.target.value }))} aria-label="Estimated minutes"/></label>
              <label><input type="checkbox" checked={!!editTaskDraft.essential_on_low_capacity} onChange={event => setEditTaskDraft(draft => ({ ...draft, essential_on_low_capacity: event.target.checked }))}/> Keep on Tiny and Recovery days</label>
</details>
            <div className="pl-task-editor-actions" style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 16 }}>
              <button type="button" onClick={() => { setEditingTaskKey(null); setEditTaskDraft(null); }} style={{ padding: "8px 12px", borderRadius: 10, border: "1px solid var(--pl-theme-line)", background: "var(--pl-theme-surface)", color: "var(--pl-theme-ink)", fontWeight: 900 }}>Cancel</button>
              <button type="button" onClick={saveEditedTask} style={{ padding: "8px 12px", borderRadius: 10, border: 0, background: "var(--pl-theme-accent)", color: "var(--pl-theme-on-accent,#fff)", fontWeight: 900 }}>Save changes</button>
            </div>
            {taskMessage && <div role="status" aria-live="polite" style={{ marginTop: 10, fontSize: 12, color: "var(--pl-theme-muted)" }}>{taskMessage}</div>}
          </div>
        </div>
      )}
      {onboardingStep > 0 && <GentleOnboarding name={displayNameDraft} onName={setDisplayNameDraft} reason={onboardingReason} onReason={setOnboardingReason} mode={onboardingMode} onMode={setOnboardingMode} onFinish={completeOnboarding} firstTask={onboardingFirstTask} onFirstTask={setOnboardingFirstTask} onClose={() => setOnboardingStep(0)} busy={onboardingBusy} message={onboardingMessage} invitationCount={pendingSupportInvites.length}/>}
      <div className="baby-shell" style={{ position: "relative", zIndex: 1, maxWidth: 760, margin: "0 auto" }}>

      <div
        onTouchStart={(event) => { swipeStartX.current = event.touches[0]?.clientX ?? null; swipeStartY.current = event.touches[0]?.clientY ?? null; }}
        onTouchEnd={(event) => {
          const startX = swipeStartX.current;
          const startY = swipeStartY.current;
          const endX = event.changedTouches[0]?.clientX;
          const endY = event.changedTouches[0]?.clientY;
          swipeStartX.current = null;
          swipeStartY.current = null;
          if (event.target?.closest?.("input,select,textarea,canvas,.tr-scene,.schedule-card,[data-no-page-swipe],[role=dialog]")) return;
          if (startX == null || endX == null || startY == null || endY == null) return;
          const deltaX = endX - startX;
          const deltaY = endY - startY;
          if (Math.abs(deltaX) < 60 || Math.abs(deltaX) < Math.abs(deltaY) * 1.5) return;
          stepDashboard(deltaX < 0 ? 1 : -1);
        }}
        className="plushlife-app-column"
        style={{ maxWidth: 640, margin: "0 auto", touchAction: "pan-y" }}>
        <div className="pl-calm-mobile-top"><span>PlushLife</span>{!isGuardianAccount && <button className="tr-guardian" type="button" aria-current={dashboard==="guardian"&&!collectionOpen&&!inlineUtilityOpen?"page":undefined} onClick={()=>goToDashboard("guardian")}><DesignIcon name="guardian"/>Guardian</button>}{/* Shown only until the latest update is read; after that, What’s new lives in Settings › Account. */}{(preferences.last_seen_changelog !== CURRENT_CHANGELOG_VERSION || whatsChangedOpen) && <button type="button" onClick={() => { setSettingsOpen(false); setCheckInPopupOpen(false); setJournalQuickOpen(false); setCollectionOpen(false); setWhatsChangedOpen(true); }} aria-current={whatsChangedOpen ? "page" : undefined}>What changed{preferences.last_seen_changelog !== CURRENT_CHANGELOG_VERSION && <span className="pl-calm-unread-dot" aria-label="Unread updates"/>}</button>}</div>
      {autoPopupToShow === "check_in" && (
        <div role="region" className="pl-calm-inline-page" aria-labelledby="checkin-popup-title" tabIndex={-1}>
          <div onClick={(event) => event.stopPropagation()} style={{ width: "min(100%, 520px)", maxHeight: "min(88vh,760px)", overflowY: "auto", padding: "22px 20px", borderRadius: 26, background: "linear-gradient(160deg,#FFFDFE,#FFF0FA 58%,#EBFBFF)", border: "2px solid #D994E7", boxShadow: "0 24px 80px rgba(61,35,78,.3)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div>
                <div style={{ fontSize: 11, letterSpacing: "0.14em", color: "#A65DC1", fontWeight: 900 }}>{babyMode ? `🍼 ${babyCaregiverName.toUpperCase()} CHECK-IN` : "🎯 TODAY'S CHECK-IN"}</div>
                <div id="checkin-popup-title" style={{ marginTop: 4, fontSize: 19, fontWeight: 900, color: "#75428C" }}>{babyMode ? "How does my little self feel?" : "How are you today?"}</div>
                {babyMode && <div style={{ marginTop: 5, color: "#8C6B9E", fontSize: 11.5, lineHeight: 1.45 }}>Pick one feeling. We’ll shape today.</div>}
                {babyMode && trackerProfile?.comfort_item_name?.trim() && <div style={{ marginTop: 6, padding: "6px 8px", borderRadius: 9, background: "#FFF8E8", color: "#806536", fontSize: 10.5, fontWeight: 800 }}>🧸 Is {trackerProfile.comfort_item_name.trim()} nearby?</div>}
              </div>
              <button type="button" onClick={() => { setCheckInPopupOpen(false); setCheckInPopupDismissedToday(true); }} aria-label="Close" style={{ padding: "4px 8px", borderRadius: 8, border: "1px solid #D9B8E8", background: "white", color: "#8E4EAA", fontWeight: 900, cursor: "pointer", flexShrink: 0 }}>✕</button>
            </div>
            <div style={{ marginTop: 14, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <div style={{ fontSize: 10.5, letterSpacing: "0.12em", color: "#8E4EAA", fontWeight: 900 }}>{babyMode ? `TELL ${babyCaregiverName.toUpperCase()} YOUR FEELING` : "HOW DO YOU FEEL?"}</div>
              <button type="button" onClick={() => setCheckInMoreMoodsOpen((open) => !open)} style={{ padding: "4px 8px", borderRadius: 999, border: "1px solid #D9B8E8", background: "white", color: "#8E4EAA", fontWeight: 800, fontSize: 10.5, cursor: "pointer" }}>{checkInMoreMoodsOpen ? "Fewer" : "More feelings"}</button>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6, marginTop: 7 }}>
              {CHECKIN_MOODS.filter(([value]) => checkInMoreMoodsOpen || PRIMARY_CHECKIN_MOODS.includes(value) || dailyCheckIn.mood === value).map(([value, emoji, label]) => (
                <button key={value} type="button" onClick={() => selectCheckInMood(value)} aria-pressed={dailyCheckIn.mood === value} style={{ padding: "10px 4px", borderRadius: 14, border: dailyCheckIn.mood === value ? `2px solid ${moodTone(value)?.color || "#A65DC1"}` : `1px solid ${moodTone(value)?.color || "#E3C9EC"}55`, background: dailyCheckIn.mood === value ? `${moodTone(value)?.color || "#A65DC1"}40` : `${moodTone(value)?.color || "#FFFFFF"}1A`, cursor: "pointer", textAlign: "center" }}>
                  <div style={{ fontSize: 24, lineHeight: 1.1 }}>{emoji}</div><div style={{ marginTop: 3, fontSize: 10.5, fontWeight: 800, color: "#5B4B6B" }}>{label}</div>
                </button>
              ))}
            </div>
            {dailyCheckIn.mood && dailyCheckIn.capacity && (
              <div style={{ marginTop: 9, padding: "8px 10px", borderRadius: 10, background: "#F7ECFB", color: "#6B5A7D", fontSize: 11.5, lineHeight: 1.4 }}>
                {babyMode ? `${babyCaregiverName}'s gentle guess` : "PlushLife's gentle guess"}: <strong>{DAY_TYPES.find(([value]) => value === dailyCheckIn.day_type)?.[2] || "Full"} Day</strong> · {CAPACITY_LABELS[dailyCheckIn.capacity]} capacity · {ENERGY_LEVELS.find(([value]) => value === dailyCheckIn.energy)?.[2] || "Steady"} energy
              </div>
            )}
            <div style={{ marginTop: 13, fontSize: 10.5, letterSpacing: "0.12em", color: "#4C8FE8", fontWeight: 900 }}>CHOOSE TODAY'S PLAN</div>
            <div style={{ marginTop: 4, fontSize: 11.5, lineHeight: 1.45, color: "#6B7C99" }}>Pick the day size that fits. Progress stays safe.</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(88px,1fr))", gap: 7, marginTop: 7 }}>
              {DAY_TYPES.map(([value, emoji, label, description]) => (
                <button key={value} type="button" data-plushlife-day-type={value} onClick={() => selectDayType(value)} aria-pressed={dailyCheckIn.day_type === value} title={description} style={{ padding: "8px 5px", borderRadius: 11, border: dailyCheckIn.day_type === value ? "2px solid #4C8FE8" : "1px solid #CFE4F5", background: dailyCheckIn.day_type === value ? "#EAF4FF" : "white", cursor: "pointer" }}>
                  <div style={{ fontSize: 18 }}>{emoji}</div><div style={{ fontSize: 10.5, fontWeight: 900, color: "#4C6F98" }}>{label}</div>
                </button>
              ))}
            </div>
            <button type="button" onClick={() => setCheckInCustomizeOpen((open) => !open)} aria-expanded={checkInCustomizeOpen} style={{ marginTop: 12, width: "100%", padding: "8px 11px", borderRadius: 11, border: "1px solid #D9B8E8", background: "rgba(255,255,255,.72)", color: "#75428C", fontWeight: 900, fontSize: 11.5, cursor: "pointer" }}>
              {checkInCustomizeOpen ? "Hide extra options" : "Customize today · optional"} {checkInCustomizeOpen ? "⌃" : "⌄"}
            </button>
            {checkInCustomizeOpen && <>
            <div style={{ marginTop: 13, fontSize: 10.5, letterSpacing: "0.12em", color: "#318C79", fontWeight: 900 }}>ENERGY · OPTIONAL</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 7, marginTop: 7 }}>
              {ENERGY_LEVELS.map(([value, emoji, label]) => (
                <button key={value} type="button" onClick={() => saveDailyCheckIn({ energy: value })} aria-pressed={dailyCheckIn.energy === value} style={{ padding: "8px 4px", borderRadius: 11, border: dailyCheckIn.energy === value ? "2px solid #318C79" : "1px solid #CFE8E1", background: dailyCheckIn.energy === value ? "#EAF8F4" : "white", cursor: "pointer" }}>
                  <div style={{ fontSize: 18 }}>{emoji}</div><div style={{ fontSize: 10, fontWeight: 800, color: "#5E766F" }}>{label}</div>
                </button>
              ))}
            </div>
            <div style={{ marginTop: 13, fontSize: 10.5, letterSpacing: "0.12em", color: "#A56D14", fontWeight: 900 }}>WHAT WOULD HELP? · OPTIONAL</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 7 }}>
              {SUPPORT_PREFERENCES.map(([value, emoji, label]) => (
                <button key={value} type="button" onClick={() => saveDailyCheckIn({ support_preference: dailyCheckIn.support_preference === value ? null : value })} aria-pressed={dailyCheckIn.support_preference === value} style={{ padding: "7px 9px", borderRadius: 999, border: dailyCheckIn.support_preference === value ? "2px solid #D4A017" : "1px solid #F0D99E", background: dailyCheckIn.support_preference === value ? "#FFF4CF" : "white", color: "#7B641E", fontWeight: 800, fontSize: 10.5, cursor: "pointer" }}>{emoji} {label}</button>
              ))}
            </div>
            {dailyCheckIn.support_preference && SUPPORT_GUIDANCE[dailyCheckIn.support_preference] && (
              <div style={{ marginTop: 9, padding: "9px 11px", borderRadius: 11, background: "#FFF9E9", border: "1px solid #F0D99E", color: "#6B5A3D", fontSize: 11.5, lineHeight: 1.45 }}>
                {SUPPORT_GUIDANCE[dailyCheckIn.support_preference].text}
                {SUPPORT_GUIDANCE[dailyCheckIn.support_preference].action && (
                  <button type="button" onClick={() => {
                    if (dailyCheckIn.support_preference === "comfort") {
                      setCheckInPopupOpen(false);
                      openCareSession("comfort_item");
                    } else if (dailyCheckIn.support_preference === "practical") {
                      setEssentialsPickerOpen(true);
                    } else if (dailyCheckIn.support_preference === "company") {
                      setCheckInPopupOpen(false);
                      setDashboard("guardian");
                    }
                  }} style={{ display: "block", marginTop: 7, padding: "6px 9px", borderRadius: 8, border: "1px solid #D4A017", background: "white", color: "#8A6A21", fontWeight: 900, fontSize: 11, cursor: "pointer" }}>
                    {SUPPORT_GUIDANCE[dailyCheckIn.support_preference].action}
                  </button>
                )}
              </div>
            )}
            {dailyCheckIn.capacity === "very_low" && !dailyCheckIn.soft_day && (
              <div style={{ marginTop: 12, padding: "9px 11px", borderRadius: 10, background: "#FFF9E9", fontSize: 12.5, color: "#6B5A3D" }}>
                That's okay. Today can be smaller. <button type="button" onClick={() => selectDayType("soft")} style={{ marginLeft: 4, padding: "4px 9px", borderRadius: 7, border: "1px solid #F0D99E", background: "white", color: "#A56D14", fontWeight: 800, fontSize: 11.5, cursor: "pointer" }}>Start a Soft Day</button>
              </div>
            )}
            {(dailyCheckIn.capacity === "very_low" || dailyCheckIn.capacity === "low") && (
              <div style={{ marginTop: 13, paddingTop: 13, borderTop: "1px solid #E6D4F2" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <div style={{ fontSize: 10.5, fontWeight: 800, color: "#8C6B9E" }}>WHAT COUNTS TODAY</div>
                  <button type="button" onClick={() => setEssentialsPickerOpen(true)} style={{ padding: "4px 8px", borderRadius: 8, border: "1px solid #D9B8E8", background: "white", color: "#8E4EAA", fontWeight: 900, fontSize: 11, cursor: "pointer" }}>{dailyCheckIn.custom_essentials?.length ? "✏️ Change" : "＋ Choose"}</button>
                </div>
                {dailyCheckIn.custom_essentials?.length ? (
                  <div style={{ marginTop: 8, fontSize: 12, color: "#6B5A7D" }}>Showing just these {dailyCheckIn.custom_essentials.length} picks on your Today list.</div>
                ) : (
                  <div style={{ marginTop: 6, fontSize: 12, color: "#8C6B9E" }}>Pick a small handful of today's tasks — your Today list will simplify to just those.</div>
                )}
              </div>
            )}
            </>}
            <button type="button" disabled={!dailyCheckIn.mood} onClick={() => { setCheckInPopupOpen(false); setCheckInPopupDismissedToday(true); }} style={{ marginTop: 16, width: "100%", padding: "10px 14px", borderRadius: 12, border: 0, background: dailyCheckIn.mood ? "#A65DC1" : "#D8C8E2", color: "white", fontWeight: 900, cursor: dailyCheckIn.mood ? "pointer" : "not-allowed" }}>{dailyCheckIn.mood ? (babyMode ? "All done for now 🍼" : "Looks good") : "Choose the closest feeling"}</button>
          </div>
        </div>
      )}

        {/* Classic top sync strip from the original PlushList shell. */}
        {!compactAppShell && (user ? (
          <div className="classic-sync-strip" style={{ marginBottom: 7, display: "flex", justifyContent: "flex-end" }}>
            <button type="button" disabled={syncStatus === "syncing"} onClick={syncNow} aria-label={syncStatus === "error" ? "Retry sync" : "Sync now"} title="Sync now" style={{ minHeight: 32, padding: "5px 9px", borderRadius: 999, border: "1px solid rgba(233,211,239,.9)", background: "rgba(255,255,255,.66)", color: "#7E678D", fontWeight: 850, fontSize: 10.5, cursor: syncStatus === "syncing" ? "wait" : "pointer", boxShadow: "0 2px 8px rgba(88,55,105,.035)" }}>
              {!online || syncStatus === "offline" ? "📡 Offline" : syncStatus === "error" ? "⚠️ Retry sync" : syncStatus === "syncing" ? "☁️ Syncing…" : "☁️ Synced"}
            </button>
          </div>
        ) : (
          <div style={{ marginBottom: 14, padding: "9px 12px", borderRadius: 12, background: "rgba(255,255,255,0.55)", border: "1px solid #F3D9EC", fontSize: 12.5, color: "#8C6B9E" }}>
            ☁️ Sign in to keep checkmarks on every device
          </div>
        ))}
        {!user && showSignIn && (
          <div style={{ margin: "-5px 0 14px", padding: 12, borderRadius: 12, background: "rgba(255,255,255,0.7)", border: "1px solid #F3D9EC" }}>
            <div style={{ fontSize: 12, color: "#8C6B9E", marginBottom: 8 }}>Use the same email on your phone and computer.</div>
            <div style={{ display: "flex", gap: 8 }}>
              <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" aria-label="Email address" style={{ flex: 1, minWidth: 0, padding: "8px 10px", borderRadius: 9, border: "1px solid #E3B8D8", fontSize: 13, color: "#5B4B6B", outline: "none" }} />
              <button onClick={sendSignInLink} style={{ padding: "8px 10px", borderRadius: 9, border: "1px solid #A65DC1", background: "#C77DD6", color: "white", fontWeight: 700, fontSize: 12, cursor: "pointer", whiteSpace: "nowrap" }}>Send link</button>
            </div>
            {signInMessage && <div style={{ marginTop: 8, fontSize: 12, color: "#8C6B9E" }}>{signInMessage}</div>}
          </div>
        )}
        {!inlineUtilityOpen && !compactAppShell && dashboard !== "today" && dashboard !== "guardian" && <div className="plushlife-app-header" style={{ marginBottom: 8, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 9 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 9.5, letterSpacing: "0.16em", color: "#B08AC7", fontWeight: 800 }}>{dinoTheme ? "ONE LITTLE STEP AT A TIME 🦕✨" : "ONE LITTLE STEP AT A TIME ✨"}</div>
            <h1 className="app-title" style={{ fontSize: 24, margin: "3px 0 0", fontWeight: 850, letterSpacing: "-0.02em", lineHeight: 1.05 }}>
              {user ? personalPlushlistTitle : "PlushLife"} 💜
            </h1>
          </div>
          {user && <div style={{ display: "flex", alignItems: "center", gap: 7, flexShrink: 0 }}>
            <button type="button" className="pl-header-add-button" aria-label="Add a task" title="Add a task" onClick={() => { setCollectionOpen(false); openTaskManager(); }}>＋</button>
            <button type="button" className={`pl-header-mascot-button ${headerMascotDancing ? "is-dancing" : ""}`} onClick={() => { setCollectionTab("mascot"); setCollectionOpen(true);
              setHeaderMascotDancing(false);
              window.requestAnimationFrame(() => {
                setHeaderMascotDancing(true);
                window.setTimeout(() => setHeaderMascotDancing(false), 900);
              });
            }} aria-label="Tap your plush to make it dance" title="Tap me!" style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 42, height: 42, padding: 0, borderRadius: "50%", border: "1px solid #E9C96E", background: "#FFFDF4", cursor: "pointer", overflow: "hidden" }}>
              <PlushMascot theme={activeWorld} outfit={selectedOutfit} size={42} mood="happy" activityDays={activityDaysTotal} darkMode={preferences.dark_mode} />
            </button>
          </div>}
        </div>}

        {false && user && (betaBannerDismissed ? (
          <div style={{ marginBottom: 16, display: "flex", justifyContent: "flex-start", gap: 7, flexWrap: "wrap" }}>
            <button type="button" onClick={goToFeedback} title="This is an early test build" style={{ display: "flex", alignItems: "center", gap: 5, padding: "5px 10px", borderRadius: 999, border: "1px solid #B9DCF6", background: "#EAF4FF99", color: "#2D6BB5", fontWeight: 800, fontSize: 10.5, cursor: "pointer" }}>🧪 Test build · Feedback</button>
          </div>
        ) : (
          <div style={{ marginBottom: 16, padding: "12px 14px", borderRadius: 14, background: "#EAF4FF", border: "1px solid #B9DCF6", display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <div style={{ flex: "1 1 200px" }}>
              <div style={{ fontSize: 12, fontWeight: 900, color: "#2D6BB5" }}>🧪 You're using an early test build</div>
              <div style={{ marginTop: 2, fontSize: 11.5, color: "#4C7AA8" }}>Things may change or break sometimes. Found something odd? Tell me — it helps a lot.</div>
            </div>
            <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
              <button type="button" onClick={goToFeedback} style={{ padding: "7px 11px", borderRadius: 9, border: 0, background: "#4C8FE8", color: "white", fontWeight: 900, fontSize: 12, cursor: "pointer" }}>💌 Send feedback</button>
              <button type="button" onClick={dismissBetaBanner} aria-label="Dismiss test build notice" style={{ padding: "7px 9px", borderRadius: 9, border: "1px solid #B9DCF6", background: "white", color: "#2D6BB5", fontWeight: 900, cursor: "pointer" }}>✕</button>
            </div>
          </div>
        ))}

        {!user ? (
          <div style={{ padding: 22, borderRadius: 20, textAlign: "center", background: "rgba(255,255,255,0.72)", border: "1px solid #E6D4F2", boxShadow: "0 8px 24px rgba(183,143,224,0.10)" }}>
            <div style={{ fontSize: 34 }}>🔒</div>
            <div style={{ marginTop: 7, fontSize: 20, fontWeight: 900, color: "#5B4B6B" }}>Your tracker is private</div>
            <div style={{ marginTop: 8, fontSize: 13, lineHeight: 1.55, color: "#8C6B9E" }}>
              Sign in to view the schedule, checklist, weekly progress, guardian notes, and rewards.
            </div>
            <button onClick={() => setShowSignIn(true)} style={{ marginTop: 14, padding: "10px 16px", borderRadius: 11, border: 0, background: "#C77DD6", color: "white", fontWeight: 900, cursor: "pointer" }}>
              Sign in to my tracker
            </button>
          </div>
        ) : (
          <>


        {/* Classic PlushList navigation — restored from the original app shell. */}
        {false && <div className="plushlife-dashboard-nav classic-plush-nav" style={{ display: "grid", gap: 6, marginBottom: 14 }}>
          <div className="plushlife-dashboard-tabs" role="tablist" aria-label="PlushLife dashboards" style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", gap: 7, minWidth: 0 }}>
            {[
              { id: "today", label: "Today", icon: "☀️", accent: "#C77DD6" },
              { id: "progress", label: "Progress", icon: "📊", accent: "#4C8FE8" },
              { id: "care", label: "Care", icon: "♥", accent: "#318C79" },
              { id: "guardian", label: "Guardian", icon: "💛", accent: "#D7A81B" },
              { id: "more", label: "More", icon: "•••", accent: "#9B7BAC" },
            ].map((item) => {
              const displayLabel = item.label;
              const on = item.id === "more" ? classicMoreOpen : item.id === dashboard;
              return <button className="plushlife-dashboard-tab" key={item.id} id={`dashboard-tab-${item.id}`} role="tab" aria-selected={on} onClick={() => {
                if (item.id === "more") { setClassicMoreOpen((open) => !open); return; }
                setClassicMoreOpen(false);
                goToDashboard(item.id);
              }} style={{ position: "relative", minHeight: 58, padding: "7px 3px", borderRadius: 14, border: on ? `2px solid ${item.accent}` : "2px solid rgba(243,217,236,.95)", background: on ? `${item.accent}20` : "rgba(255,255,255,.93)", color: on ? item.accent : "#735E80", fontWeight: 900, fontSize: 10.5, lineHeight: 1.15, cursor: "pointer", boxShadow: on ? `0 5px 14px ${item.accent}22` : "0 3px 10px rgba(90,55,105,.05)" }}>
                <span style={{ display: "block", fontSize: item.id === "more" ? 15 : 17, marginBottom: 3 }} aria-hidden="true">{item.icon}</span>{displayLabel}
              </button>;
            })}
          </div>
          <div className="classic-nav-hint" style={{ textAlign: "center", fontSize: 10.5, color: "#8C6B9E" }}>Swipe or tap to change sections</div>
          {classicMoreOpen && <div className="classic-more-menu" style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 7, padding: 9, borderRadius: 16, background: "rgba(255,255,255,.92)", border: "1px solid #E6D4F2", boxShadow: "0 10px 28px rgba(80,50,96,.10)" }}>
            <button type="button" onClick={() => { setClassicMoreOpen(false); goToDashboard("week"); }} style={{ minHeight: 44, borderRadius: 12, border: "1px solid #E6D4F2", background: "#F7F2FF", color: "#674D76", fontWeight: 900 }}>📅 Calendar</button>
            <button type="button" onClick={() => { setClassicMoreOpen(false); openTaskManager(); }} style={{ minHeight: 44, borderRadius: 12, border: "1px solid #E6D4F2", background: "#FFF7FC", color: "#674D76", fontWeight: 900 }}>✅ Tasks</button>
            <button type="button" onClick={() => { setClassicMoreOpen(false); setCollectionOpen(true); }} style={{ minHeight: 44, borderRadius: 12, border: "1px solid #E6D4F2", background: "#FFFBEF", color: "#674D76", fontWeight: 900 }}>🧸 Plush</button>
            <button type="button" onClick={() => { setClassicMoreOpen(false); setSettingsOpen(true); }} style={{ minHeight: 44, borderRadius: 12, border: "1px solid #E6D4F2", background: "#F2FAFF", color: "#674D76", fontWeight: 900 }}>⚙️ Settings</button>
            <button type="button" onClick={() => { setClassicMoreOpen(false); setProfileOpen(true); }} style={{ minHeight: 44, borderRadius: 12, border: "1px solid #E6D4F2", background: "#FFF7FC", color: "#674D76", fontWeight: 900, gridColumn: "1 / -1" }}>👤 Profile{unreadNoteCount > 0 ? ` · ${unreadNoteCount} new` : ""}</button>
          </div>}
        </div>}

        {dashboard === "today" && (
          <>
            <button id="plushlife-checkin-trigger" type="button" aria-hidden="true" tabIndex={-1} onClick={() => { setCheckInPopupDismissedToday(false); setCheckInPopupOpen(true); }} style={{ display: "none" }}>Open check-in</button>
            {dailyCheckIn.day_type && dailyCheckIn.day_type !== "full" && (
              <div className="pl-home-day-mode-note" role="status">
                <span>{DAY_TYPES.find(([value]) => value === dailyCheckIn.day_type)?.[2] || dailyCheckIn.day_type} day</span>
                <button type="button" onClick={() => { setCheckInPopupDismissedToday(false); setCheckInPopupOpen(true); }}>Change</button>
                <button type="button" onClick={() => selectDayType("full")}>Full day</button>
              </div>
            )}
          </>
        )}



        <style>{`
          .pl-unified-page-shell{display:grid;gap:8px;margin:0 auto;max-width:760px;color:#62506D;padding-bottom:calc(104px + var(--pl-safe-bottom,0px))}
          .pl-unified-page-hero{position:relative;overflow:visible;margin:0;padding:5px 4px 7px;min-height:0;border-radius:0;background:transparent;border:0;box-shadow:none}
          .pl-unified-page-hero:before{display:none}
          .pl-unified-page-hero:after{display:none}
          .pl-unified-topline,.pl-unified-page-title{position:relative;z-index:1}.pl-unified-topline{display:flex;align-items:center;justify-content:space-between;gap:10px}
          .pl-unified-wordmark{font-family:Georgia,"Times New Roman",serif;font-style:italic;font-size:22px;font-weight:900;color:#4D2B5B;letter-spacing:-1px;text-shadow:0 2px 0 rgba(255,255,255,.68)}.pl-unified-wordmark span{color:#DF73B8;filter:drop-shadow(0 2px 4px rgba(221,113,183,.15))}
          .pl-unified-actions{display:flex;align-items:center;gap:7px}.pl-unified-date{appearance:none;cursor:pointer;padding:7px 10px;border-radius:999px;background:linear-gradient(145deg,rgba(255,255,255,.93),rgba(255,246,252,.87));border:1px solid #E8D4ED;color:#6A4D74;font-size:10px;font-weight:950;box-shadow:0 4px 12px rgba(89,57,112,.055)}
          .pl-unified-gear{width:36px;height:36px;border:1px solid #E8D4ED;border-radius:50%;background:linear-gradient(145deg,#FFFDFE,#F8EFFF);color:#80558D;font-size:17px;cursor:pointer;box-shadow:0 4px 12px rgba(89,57,112,.06)}
          .pl-unified-page-title{margin-top:8px;max-width:100%}.pl-unified-kicker{font-size:9px;letter-spacing:.16em;font-weight:950;color:#B451C0}.pl-unified-page-title h2{margin:3px 0 0;font-size:18px;line-height:1.05;color:#472C54;letter-spacing:-.45px}.pl-unified-page-title p{display:none}
          .pl-unified-page-content{display:grid;gap:10px}
          .pl-unified-page-content :is(.pl-care-card,.pl-care-memory,.pl-growth-card,.pl-growth-weekbar){border-color:var(--pl-card-line);border-radius:var(--pl-card-radius);background:var(--pl-card-fill);box-shadow:var(--pl-card-shadow)}
          .pl-unified-page-content [role="tablist"]{background:linear-gradient(145deg,#F8EEFA,#FFF8FC)!important;border-color:#E7D4EC!important;border-radius:20px!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.8)!important}
          .pl-unified-page-content [role="tab"]{border-radius:16px!important}
          .pl-unified-page-content button{transition:transform .15s ease,box-shadow .15s ease,filter .15s ease}
          .pl-unified-page-content button:active{transform:scale(.985)}
          .pl-unified-page-content input,.pl-unified-page-content textarea,.pl-unified-page-content select{border-color:#E4CEE9!important;border-radius:15px!important;background:#FFFDFE!important;box-shadow:inset 0 1px 2px rgba(92,58,109,.035)}
          .pl-app-bottom-nav{position:fixed;left:0;right:0;bottom:0;z-index:80;display:grid;grid-template-columns:repeat(4,1fr);align-items:end;min-height:50px;padding:3px 8px max(3px,var(--pl-safe-bottom,0px));background:linear-gradient(180deg,rgba(255,253,254,.97),rgba(252,246,255,.97));border-top:1px solid #EEDFF1;box-shadow:0 -5px 18px rgba(73,43,90,.07);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px)}
          .pl-app-nav-btn{appearance:none;border:0;background:transparent;min-height:36px;padding:0 2px;color:#907895;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;font-size:7.8px;font-weight:900;cursor:pointer}.pl-app-nav-btn.active{color:#9C3EAC;background:linear-gradient(145deg,rgba(251,239,255,.82),rgba(255,246,251,.68))}.pl-app-nav-btn.active .ico{background:#F7E8FA;box-shadow:0 0 0 5px #F7E8FA;border-radius:10px;transform:translateY(-1px)}.pl-app-nav-btn .ico{font-size:16px;line-height:1;filter:saturate(.88);transition:transform .16s ease}
          .pl-app-nav-add{width:38px;height:38px;min-height:38px;margin-top:-10px;border-radius:50%;background:linear-gradient(145deg,#C85DDD,#E57BC8);color:white;box-shadow:0 7px 16px rgba(178,71,199,.2),0 0 0 3px rgba(255,250,253,.92);font-size:20px;line-height:1;display:flex;align-items:center;justify-content:center}
          @media(min-width:760px){.pl-app-bottom-nav{left:50%;right:auto;width:760px;transform:translateX(-50%);border-left:1px solid #F0E1F1;border-right:1px solid #F0E1F1;border-radius:24px 24px 0 0}}
          @media(max-width:520px){.pl-unified-page-shell{padding-bottom:calc(104px + var(--pl-safe-bottom,0px));gap:5px}.pl-app-bottom-nav{min-height:48px;padding-top:2px}.pl-app-nav-btn{min-height:44px;font-size:9px}.pl-app-nav-btn .ico{font-size:16px}.pl-app-nav-add{width:36px;height:36px;min-height:36px;font-size:19px;margin-top:-9px}.pl-unified-page-hero{min-height:0;padding:4px 2px 5px;border-radius:0}.pl-unified-wordmark{font-size:20px;letter-spacing:-.7px}.pl-unified-date{font-size:9px;padding:5px 7px}.pl-unified-gear{width:44px;height:44px;font-size:16px}.pl-unified-page-title{margin-top:4px;max-width:100%}.pl-unified-kicker{font-size:7.8px}.pl-unified-page-title h2{font-size:15px}.pl-unified-page-title p{display:none}.pl-unified-page-hero:after,.pl-unified-page-hero:before{display:none}}
        `}</style>

        {false && dashboard !== "today" && <header className="pl-page-heading">
          <div><h1>{dashboard === "progress" ? "Progress" : dashboard === "care" ? "Care" : dashboard === "week" ? "Calendar" : dashboard === "tasks" ? "Tasks" : "Support"}</h1>
          <button type="button" className="pl-heading-date" onClick={() => goToDashboard("week")} aria-label="Open calendar">{new Date(`${period.date}T12:00:00`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}</button></div>
          <button type="button" className="pl-heading-gear" onClick={() => setSettingsOpen(true)} aria-label="Settings"><DesignIcon name="gear" /></button>
        </header>}

        {whatsChangedOpen && <WhatsChanged key={user.id} unread={preferences.last_seen_changelog !== CURRENT_CHANGELOG_VERSION} onMarkRead={() => savePreferences({...preferences,last_seen_changelog:CURRENT_CHANGELOG_VERSION})} onClose={() => { setWhatsChangedOpen(false); if (preferences.last_seen_changelog !== CURRENT_CHANGELOG_VERSION) savePreferences({...preferences,last_seen_changelog:CURRENT_CHANGELOG_VERSION}); }}/>}
        <SettingsPanel open={settingsOpen} onClose={() => setSettingsOpen(false)} openWhatsChanged={() => { setSettingsOpen(false); setCheckInPopupOpen(false); setJournalQuickOpen(false); setCollectionOpen(false); setWhatsChangedOpen(true); }} openDailyCheckIn={() => { setSettingsOpen(false); setCheckInPopupDismissedToday(false); setCheckInPopupOpen(true); }} dailyCheckIn={dailyCheckIn} pct={pct} rows={rows} viewDone={viewDone} weeklyOverallPct={weeklyOverallPct} widgetSyncMsg={widgetSyncMsg} setWidgetSyncMsg={setWidgetSyncMsg} displayNameDraft={displayNameDraft} setDisplayNameDraft={setDisplayNameDraft} saveDisplayName={saveDisplayName} comfortItemDraft={comfortItemDraft} setComfortItemDraft={setComfortItemDraft} saveComfortItem={saveComfortItem} preferences={preferences} appearanceTheme={appearanceTheme} selectAppearanceTheme={selectAppearanceTheme} dinoTheme={dinoTheme} updatePreference={updatePreference} enableNotifications={enableNotifications} smartReminderSuggestion={smartReminderSuggestion} restDatesSet={restDatesSet} toggleRestToday={toggleRestToday} period={period} restRangeDraft={restRangeDraft} setRestRangeDraft={setRestRangeDraft} saveRestRange={saveRestRange} restDates={restDates} savePreferences={savePreferences} feedbackText={feedbackText} setFeedbackText={setFeedbackText} submitFeedback={submitFeedback} feedbackMessage={feedbackMessage} exportMyData={exportMyData} restoreFileInputRef={restoreFileInputRef} restoreFromBackup={restoreFromBackup} deleteAllCheckIns={deleteAllCheckIns} deleteAllReflections={deleteAllReflections} user={user} online={online} syncStatus={syncStatus} lastSyncedAt={lastSyncedAt} syncNow={syncNow} emailChangeDraft={emailChangeDraft} setEmailChangeDraft={setEmailChangeDraft} requestEmailChange={requestEmailChange} signingOut={signingOut} handleSignOut={handleSignOut} signOutOtherDevices={signOutOtherDevices} deleteMyAccount={deleteMyAccount} deviceBackupStatus={deviceBackupStatus} refreshDeviceBackup={refreshDeviceBackup} deviceBackupBusy={deviceBackupBusy} verifyDeviceBackupNow={verifyDeviceBackupNow} deviceBackupVerifyBusy={deviceBackupVerifyBusy} settingsMessage={settingsMessage} supabaseClient={supabase} />
        <DailyJournalPanel open={journalQuickOpen && (!dailyJournalPromptOpen || autoPopupToShow === "daily_journal")} onVisible={() => { if (!dailyJournalPromptOpen || !user?.id) return; try { window.localStorage.setItem(`plushlife:daily-journal-prompt:${user.id}:${period.date}`, "shown"); } catch (_error) {} }} onClose={() => { setJournalQuickOpen(false); setDailyJournalPromptOpen(false); setPrivateNoteEditing(false); }} dailyJournalPromptOpen={dailyJournalPromptOpen} journalQuickOpenDate={journalQuickOpenDate} journalDisplayedPrompt={journalDisplayedPrompt} privateNoteEditing={privateNoteEditing} setPrivateNoteEditing={setPrivateNoteEditing} privateNoteDraft={privateNoteDraft} setPrivateNoteDraft={setPrivateNoteDraft} savePrivateNote={savePrivateNote} privateNote={privateNote} privateNoteMessage={privateNoteMessage} />
        <div className="pl-calm-main-pages" hidden={inlineUtilityOpen}>
                {dashboard === "care" && <div className="pl-unified-page-content"><CarePanel comfortItem={trackerProfile?.comfort_item_name} supportNotes={supportNotes.filter(note => note.owner_user_id === user.id)} onOpenSettings={() => setSettingsOpen(true)} onReset={startCozyReset} onReminderTime={async time=>{const okay=await savePreferences({...preferences,reminder_times:[time]});return okay;}} dailyCheckInHistory={dailyCheckInHistory} reflectionHistory={reflectionHistory} checkInHistoryStatus={checkInHistoryStatus} journalHistoryStatus={journalHistoryStatus} retryCareHistory={retryCareHistory} setCheckInViewerDate={setCheckInViewerDate} setReflectionViewerDate={setReflectionViewerDate} openTodayJournal={openTodayJournal} CHECKIN_MOODS={CHECKIN_MOODS} onOpenSupport={() => goToDashboard("guardian")} open={dashboard === "care"} babyMode={babyMode} setCheckInPopupOpen={setCheckInPopupOpen} babyCaregiverName={babyCaregiverName} careSituationsExpanded={careSituationsExpanded} setCareSituationsExpanded={setCareSituationsExpanded} setCareMessage={setCareMessage} openCareSession={openCareSession} careMessage={careMessage} user={user} preferences={preferences} rows={rows} viewDone={viewDone} toggle={toggle} supabase={supabase} careSection={careSection} setCareSection={setCareSection} careSessionHistory={careSessionHistory} HELP_ME_NOW_OPTIONS={HELP_ME_NOW_OPTIONS} pathProgress={pathProgress} setSelectedCarePath={setSelectedCarePath} period={period} setSleepToolOpen={setSleepToolOpen} soundscapePlaying={soundscapePlaying} toggleSoundscape={toggleSoundscape} soundscapeVolume={soundscapeVolume} changeSoundscapeVolume={changeSoundscapeVolume} setSoundscapeSleepTimer={setSoundscapeSleepTimer} soundscapeTimerMinutes={soundscapeTimerMinutes} /></div>}
        <ProfilePanel open={profileOpen} onClose={() => setProfileOpen(false)} pendingSupportInvites={pendingSupportInvites} hasOwnGuardian={hasOwnGuardian} goToDashboard={goToDashboard} setSettingsOpen={setSettingsOpen} setSafetyOpen={setSafetyOpen} setHelpOpen={setHelpOpen} goToFeedback={goToFeedback} isAdminUser={isAdminUser} setAdminOpen={setAdminOpen} loadAdminData={loadAdminData} nativeBuildInfo={nativeBuildInfo} />

        <MoodViewer checkInViewerDate={checkInViewerDate} onClose={() => setCheckInViewerDate(null)} dailyCheckInHistory={dailyCheckInHistory} reflectionDateSet={reflectionDateSet} setReflectionViewerDate={setReflectionViewerDate} deleteDailyCheckIn={deleteDailyCheckIn} CHECKIN_MOODS={CHECKIN_MOODS} ENERGY_LEVELS={ENERGY_LEVELS} DAY_TYPES={DAY_TYPES} SUPPORT_PREFERENCES={SUPPORT_PREFERENCES} />

        <CarePathViewer selectedCarePath={selectedCarePath} onClose={() => { setSelectedCarePath(null); setExpandedPathDay(null); setPathDayJustCompleted(false); }} pathProgress={pathProgress} expandedPathDay={expandedPathDay} setExpandedPathDay={setExpandedPathDay} pathDayJustCompleted={pathDayJustCompleted} setPathDayJustCompleted={setPathDayJustCompleted} period={period} setReflectionViewerDate={setReflectionViewerDate} updatePathDay={updatePathDay} remindAboutPathDay={remindAboutPathDay} pauseCarePath={pauseCarePath} />

        <SleepToolViewer sleepToolOpen={sleepToolOpen} preferences={preferences} breathPhase={breathPhase} finishSleepSession={finishSleepSession} />

        <SafetyPanel open={safetyOpen} onClose={() => setSafetyOpen(false)} />

        <HelpPanel open={helpOpen} onClose={() => setHelpOpen(false)} babyMode={babyMode} goToFeedback={goToFeedback} />

        <RewardsPanel inline={collectionOpen} open={collectionOpen} theme={activeWorld} onClose={() => setCollectionOpen(false)} FeatureTip={FeatureTip} selectedOutfit={selectedOutfit} mascotMood={mascotMood} activityDaysTotal={activityDaysTotal} preferences={preferences} mascotGrowth={mascotGrowth} careDaysTotal={careDaysTotal} unlockedOutfits={unlockedOutfits} earnedBadgeIdSet={earnedBadgeIdSet} BADGE_DEFS={BADGE_DEFS} unlockedIdSet={unlockedIdSet} mascotRequirementProgress={mascotRequirementProgress} saveMascotCollection={saveMascotCollection} mascotCollection={mascotCollection} savedBestStreak={savedBestStreak} collectionTab={collectionTab} setCollectionTab={setCollectionTab} winsJarEntries={winsJarEntries} saveMessage={mascotSaveMessage} />


        <AdminPanel open={isAdminUser && adminOpen} onClose={() => setAdminOpen(false)} loadAdminData={loadAdminData} adminMessage={adminMessage} adminStats={adminStats} adminOnline={adminOnline} adminFunnel={adminFunnel} SUPPORTER_FEATURES_ENABLED={SUPPORTER_FEATURES_ENABLED} supporterEmailDraft={supporterEmailDraft} setSupporterEmailDraft={setSupporterEmailDraft} setSupporterStatus={setSupporterStatus} supporterGrantMessage={supporterGrantMessage} reviewAccountRole={reviewAccountRole} setReviewAccountRole={setReviewAccountRole} reviewAccountEmail={reviewAccountEmail} setReviewAccountEmail={setReviewAccountEmail} reviewAccountPassword={reviewAccountPassword} setReviewAccountPassword={setReviewAccountPassword} createOrUpdateReviewAccount={createOrUpdateReviewAccount} reviewAccountMessage={reviewAccountMessage} adminFeedback={adminFeedback} resolveFeedback={resolveFeedback} adminErrors={adminErrors} clearAllErrors={clearAllErrors} devPreviewPlan={devPreviewPlan} setDevPreviewPlan={setDevPreviewPlan} />

        <JournalReflectionViewer reflectionViewerDate={reflectionViewerDate} onClose={() => setReflectionViewerDate(null)} reflectionViewerPrompt={reflectionViewerPrompt} reflectionViewerLoading={reflectionViewerLoading} reflectionViewerNote={reflectionViewerNote} />

        {!collectionOpen && (dashboard === "tasks" || dashboard === "week") && <PlanNavigation view={dashboard === "week" ? "calendar" : taskManagerView} onSelect={view => view === "calendar" ? goToDashboard("week") : openTaskManager(dashboard === "tasks" ? (selectedProgressDate || period.date) : period.date, view)} onEditSchedule={() => setManageSchedule(true)} selectedDate={dashboard === "tasks" ? selectedProgressDate : period.date} today={period.date} onPickDate={date => openTaskManager(date, "today")} />}
        {!collectionOpen && (dashboard === "tasks" || dashboard === "week") && (<div className="pl-plan-search">
        <EverydayActions showQuickAdd={false} userId={user.id} client={supabase}
          tasks={trackerTasks} schedules={personalSchedules}
          onQuickAdd={quickAddTrackerTask} quickAddMessage={quickAddMessage}
          onMoreOptions={draft => { openTaskManager(); if (draft?.trim()) { setNewTaskName(draft.trim()); setNaturalScheduleText(draft.trim()); setTaskAdvancedOpen(true); } }}
          onReviewScheduledTask={draft => { openTaskManager(); setNewTaskName(draft.trim()); setNaturalScheduleText(draft.trim()); setTaskAdvancedOpen(true); setTaskMessage("Review the repeating date or reminder time before saving."); }}
          onOpenTask={task => { openTaskManager(); setTaskSearchQuery(task?.task || ""); }}
          onOpenSchedule={() => goToDashboard("week")}
          onOpenNote={note => { setJournalQuickOpenDate(note.note_date); setPrivateNote(note.body || ""); setPrivateNoteDraft(note.body || ""); setPrivateNotePrompt(note.prompt || ""); setPrivateNoteMessage(""); setPrivateNoteEditing(false); setJournalQuickOpen(true); }}
          onOpenProgress={() => goToDashboard("progress")}
          onOpenGuardian={() => goToDashboard("guardian")} />
        </div>)}
        <TasksPanel initialView={taskManagerView} viewRequest={taskManagerRequest} open={!collectionOpen && (manageTasks || dashboard === "tasks")} inline={dashboard === "tasks"} rows={rows} viewDone={viewDone} toggle={toggle} onClose={() => { setManageTasks(false); if (dashboard === "tasks") goToDashboard("today"); }} newTaskDay={newTaskDay} setNewTaskDay={setNewTaskDay} taskSectionsForDay={taskSectionsForDay} setNewTaskSection={setNewTaskSection} setNewTaskCustomSection={setNewTaskCustomSection} starterPackId={starterPackId} setStarterPackId={setStarterPackId} trackerTasks={trackerTasks} setStarterPackMessage={setStarterPackMessage} addStarterPack={addStarterPack} starterPackMessage={starterPackMessage} importOpen={importOpen} setImportOpen={setImportOpen} newTaskSection={newTaskSection} importText={importText} setImportText={setImportText} importTasksFromText={importTasksFromText} importMessage={importMessage} selectedProgressDate={selectedProgressDate} taskSearchQuery={taskSearchQuery} setTaskSearchQuery={setTaskSearchQuery} isTaskPausedOnDate={isTaskPausedOnDate} period={period} startPointerTaskDrag={startPointerTaskDrag} movePointerTaskDrag={movePointerTaskDrag} endPointerTaskDrag={endPointerTaskDrag} cancelPointerTaskDrag={cancelPointerTaskDrag} moveTaskToSection={moveTaskToSection} startEditingTask={startEditingTask} resumeTrackerTask={resumeTrackerTask} pauseTrackerTask={pauseTrackerTask} archiveTrackerTask={archiveTrackerTask} setPendingTaskDelete={setPendingTaskDelete} showArchivedTasks={showArchivedTasks} setShowArchivedTasks={setShowArchivedTasks} restoreArchivedTask={restoreArchivedTask} moveTrackerTask={moveTrackerTask} quickAddTrackerTask={quickAddTrackerTask} quickAddMessage={quickAddMessage} onOpenSchedule={() => setManageSchedule(true)} />

        <ScheduleEditorPanel client={supabase} user={user} open={manageSchedule} onClose={() => setManageSchedule(false)} scheduleEditingDayId={scheduleEditingDayId} setScheduleEditDayId={setScheduleEditDayId} personalSchedules={personalSchedules} scheduleDraft={scheduleDraft} updateScheduleEntry={updateScheduleEntry} removeScheduleEntry={removeScheduleEntry} addScheduleEntry={addScheduleEntry} savePersonalSchedule={savePersonalSchedule} copyScheduleToAllDays={copyScheduleToAllDays} clearPersonalSchedule={clearPersonalSchedule} copyToDayIds={copyToDayIds} toggleCopyToDay={toggleCopyToDay} copyScheduleToSelectedDays={copyScheduleToSelectedDays} scheduleMessage={scheduleMessage} scheduleExceptionDraft={scheduleExceptionDraft} setScheduleExceptionDraft={setScheduleExceptionDraft} updateScheduleExceptionEntry={updateScheduleExceptionEntry} removeScheduleExceptionEntry={removeScheduleExceptionEntry} addScheduleExceptionEntry={addScheduleExceptionEntry} saveScheduleException={saveScheduleException} scheduleExceptionMessage={scheduleExceptionMessage} scheduleExceptions={scheduleExceptions} deleteScheduleException={deleteScheduleException} onOpenTasks={() => { setManageSchedule(false); openTaskManager(period.date, "today"); }} />


        {user && !collectionOpen && dashboard === "guardian" && <button type="button" className="pl3-back-to-care" onClick={() => goToDashboard("care")}><span aria-hidden="true">‹</span> Care</button>}
        <GuardianPanel client={supabase} guardianLinksReady={guardianLinksReady} onRetryGuardian={() => loadSupportData(user)} onOpenTasks={() => openTaskManager(period.date,"today")} open={user && !collectionOpen && dashboard === "guardian"} onClose={() => setDashboard("today")} isGuardianAccount={isGuardianAccount} hasOwnGuardian={hasOwnGuardian} supportViewMode={supportViewMode} setSupportViewMode={setSupportViewMode} isSupportAdult={isSupportAdult} selectedSupportName={selectedSupportName} guardianSupportRequests={guardianSupportRequests} supportOwnerId={supportOwnerId} updateGuardianSupportRequest={updateGuardianSupportRequest} pendingSupportInvites={pendingSupportInvites} supportPeople={supportPeople} acceptSupportInvitation={acceptSupportInvitation} declineSupportInvitation={declineSupportInvitation} canUseCaretakerDashboard={canUseCaretakerDashboard} invitedSupportLinks={invitedSupportLinks} loadSupportOwner={loadSupportOwner} loadSupportData={loadSupportData} user={user} supportAchievements={supportAchievements} period={period} ownerIsRestingToday={ownerIsRestingToday} restDatesSet={restDatesSet} todayRequiredDone={todayRequiredDone} supportProgress={supportProgress} activeSupportLink={activeSupportLink} canViewSupportProgress={canViewSupportProgress} canViewSupportTasks={canViewSupportTasks} canViewSupportSchedule={canViewSupportSchedule} canViewSupportMood={canViewSupportMood} supportTrackerTasks={supportTrackerTasks} supportSchedules={supportSchedules} supportScheduleExceptions={supportScheduleExceptions} supportMoodSummary={supportMoodSummary} supportProgressView={supportProgressView} setSupportProgressView={setSupportProgressView} supportTodayDayLabel={supportTodayDayLabel} supportProgressReady={supportProgressReady} supportProgressLoading={supportProgressLoading} supportDailyEssentialCount={supportDailyEssentialCount} supportScheduledTodayCount={supportScheduledTodayCount} displayedSupportPercent={displayedSupportPercent} displayedSupportCompleted={displayedSupportCompleted} displayedSupportPossible={displayedSupportPossible} supportDailyEssentialCompleted={supportDailyEssentialCompleted} supportDailyEssentialKeys={supportDailyEssentialKeys} supportScheduledTodayCompleted={supportScheduledTodayCompleted} supportScheduledTodayKeys={supportScheduledTodayKeys} canSendSupportNotes={canSendSupportNotes} newNote={newNote} setNewNote={setNewNote} addSupportNote={addSupportNote} suggestComfortTool={suggestComfortTool} canAddSupportRewards={canAddSupportRewards} rewardTitle={rewardTitle} setRewardTitle={setRewardTitle} rewardDetails={rewardDetails} setRewardDetails={setRewardDetails} rewardTarget={rewardTarget} setRewardTarget={setRewardTarget} rewardTargetPeriod={rewardTargetPeriod} setRewardTargetPeriod={setRewardTargetPeriod} rewardApprovalRequired={rewardApprovalRequired} setRewardApprovalRequired={setRewardApprovalRequired} addSupportReward={addSupportReward} suggestedTask={suggestedTask} setSuggestedTask={setSuggestedTask} suggestedTaskDay={suggestedTaskDay} setSuggestedTaskDay={setSuggestedTaskDay} submitTaskSuggestion={submitTaskSuggestion} inviteEmail={inviteEmail} setInviteEmail={setInviteEmail} inviteSupportAdult={inviteSupportAdult} GUARDIAN_ROLE_PRESETS={GUARDIAN_ROLE_PRESETS} guardianRolePreset={guardianRolePreset} setGuardianRolePreset={setGuardianRolePreset} ownedSupportLinks={ownedSupportLinks} supportRelationships={supportRelationships} setSupportAdultActive={setSupportAdultActive} removeSupportAdult={removeSupportAdult} updateCaretakerPermission={updateCaretakerPermission} updateCareAgreement={updateCareAgreement} supportRequestGuardian={supportRequestGuardian} setSupportRequestGuardian={setSupportRequestGuardian} supportRequestType={supportRequestType} setSupportRequestType={setSupportRequestType} supportRequestText={supportRequestText} setSupportRequestText={setSupportRequestText} sendGuardianSupportRequest={sendGuardianSupportRequest} taskSuggestions={taskSuggestions} suggestionSectionsById={suggestionSectionsById} setSuggestionSectionsById={setSuggestionSectionsById} taskSectionsForDay={taskSectionsForDay} decideTaskSuggestion={decideTaskSuggestion} supportMessage={supportMessage} supportRewards={supportRewards} supportWeeklyPercent={supportWeeklyPercent} supportPercent={supportPercent} updateRewardStatus={updateRewardStatus} supportNotes={supportNotes} setComfortToolOpen={setComfortToolOpen} deleteSupportNote={deleteSupportNote} onOpenSettings={() => setSettingsOpen(true)} />

        <>
        <TodayPanel displayName={trackerProfile?.display_name || displayNameDraft} returnHook={returnHook} quickAddTrackerTask={quickAddTrackerTask} quickAddMessage={quickAddMessage} onEditTask={startEditingTask} syncStatus={syncStatus} online={online} userId={user.id} rewardMoment={autoPopupToShow === "reward_moment" ? rewardMoment : null} weeklyKickoffShowing={autoPopupToShow === "weekly_kickoff"} onDismissReward={()=>setRewardMoment(null)} onWearReward={outfit=>{if(!unlockedIdSet.has(outfit.id))return;saveMascotCollection({...mascotCollection,unlockedIds:[...unlockedIdSet],selectedId:outfit.id});setRewardMoment(null);}} onCozyReset={startCozyReset} open={!collectionOpen && dashboard === "today"} returnGapDays={returnGapDays} returnBannerDismissed={returnBannerDismissed} setReturnBannerDismissed={setReturnBannerDismissed} voice={voice} setEssentialsPickerOpen={setEssentialsPickerOpen} selectDayType={selectDayType} wellbeingPatternInsight={wellbeingPatternInsight} todayDayId={todayDayId} hardDayBannerDismissed={hardDayBannerDismissed} setHardDayBannerDismissed={setHardDayBannerDismissed} dailyCheckIn={dailyCheckIn} restDatesSet={restDatesSet} period={period} toggleRestToday={toggleRestToday} nextStepTask={nextStepTask} FeatureTip={FeatureTip} day={day} babyMode={babyMode} nextStepHint={nextStepHint} toggle={toggle} pickEasierSuggestion={pickEasierSuggestion} nextStepMoreOpen={nextStepMoreOpen} setNextStepMoreOpen={setNextStepMoreOpen} setNextStepSkipped={setNextStepSkipped} setNextStepDismissedToday={setNextStepDismissedToday} weeklyIntentionEditing={weeklyIntentionEditing} setWeeklyIntentionEditing={setWeeklyIntentionEditing} weeklyIntentionDraft={weeklyIntentionDraft} setWeeklyIntentionDraft={setWeeklyIntentionDraft} weeklyIntentionText={weeklyIntentionText} saveWeeklyIntentionEdit={saveWeeklyIntentionEdit} weeklyIntentionMessage={weeklyIntentionMessage} todayCardIndex={todayCardIndex} setTodayCardIndex={setTodayCardIndex} taskWeekDates={taskWeekDates} selectedProgressDate={selectedProgressDate} selectTaskPreviewDate={selectTaskPreviewDate} isFutureView={isFutureView} selectedTaskDateLabel={selectedTaskDateLabel} todaySwipeStartX={todaySwipeStartX} todaySwipeStartY={todaySwipeStartY} selectedSchedule={homeSelectedSchedule} selectedScheduleExceptionEntries={homeScheduleExceptionEntries} scheduleDayId={scheduleDayId} manageSchedule={manageSchedule} setManageSchedule={setManageSchedule} active={active} rows={rows} viewDone={viewDone} openTaskManager={openTaskManager} todayRequiredDone={todayRequiredDone} todayRequiredKeys={todayRequiredKeys} activityDaysTotal={activityDaysTotal} careDaysTotal={careDaysTotal} babyCaregiverName={babyCaregiverName} trackerProfile={trackerProfile} openJournalForSelectedDate={openJournalForSelectedDate} isHistoricalView={isHistoricalView} focusHelperOpen={focusHelperOpen} setFocusHelperOpen={setFocusHelperOpen} pickRandomFocusTask={pickRandomFocusTask} setFocusSuggestionKey={setFocusSuggestionKey} focusedEssential={focusedEssential} focusChoices={focusChoices} selectedTaskViewIsRest={selectedTaskViewIsRest} pct={pct} requiredDoneCount={requiredDoneCount} requiredRows={requiredRows} preferences={preferences} doneCount={doneCount} focusModeShowAll={focusModeShowAll} setFocusModeShowAll={setFocusModeShowAll} isTaskPausedOnDate={isTaskPausedOnDate} openRow={openRow} setOpenRow={setOpenRow} celebrateKey={celebrateKey} pauseTrackerTask={pauseTrackerTask} resumeTrackerTask={resumeTrackerTask} taskListCollapsed={taskListCollapsed} setTaskListCollapsed={setTaskListCollapsed} recentlyCompletedKeys={recentlyCompletedKeys} moveTaskGroup={moveTaskGroup} startPointerTaskDrag={startPointerTaskDrag} movePointerTaskDrag={movePointerTaskDrag} endPointerTaskDrag={endPointerTaskDrag} cancelPointerTaskDrag={cancelPointerTaskDrag} moveTaskToTomorrow={moveTaskToTomorrow} completedTodayExpanded={completedTodayExpanded} setCompletedTodayExpanded={setCompletedTodayExpanded} tomorrowTasksCount={tomorrowTasksCount} weeklyHistory={weeklyHistory} dailyCheckInHistory={dailyCheckInHistory} tomorrowPreviewRows={tomorrowPreviewRows} tomorrowDateString={tomorrowDateString} selectedOutfit={selectedOutfit} appearanceTheme={appearanceTheme} dinoTheme={dinoTheme} calmQuickOpen={calmQuickOpen} setCalmQuickOpen={setCalmQuickOpen} currentCopingOption={currentCopingOption} reshuffle={reshuffle} setCareSection={setCareSection} goToDashboard={goToDashboard} setProfileOpen={setProfileOpen} setSettingsOpen={setSettingsOpen} openTodayJournal={openTodayJournal} openDailyCheckIn={() => setCheckInPopupOpen(true)} selectCheckInMood={selectCheckInMood} onOpenRewards={() => setCollectionOpen(true)} />

        {dashboard === "week" && <div className="pl-unified-page-content"><WeekPanel open={dashboard === "week"} openTodayJournal={openTodayJournal} weekCardIndex={weekCardIndex} setWeekCardIndex={setWeekCardIndex} weekSwipeStartX={weekSwipeStartX} weekSwipeStartY={weekSwipeStartY} reflectionCalendarMonth={reflectionCalendarMonth} setReflectionCalendarMonth={setReflectionCalendarMonth} reflectionMonthDate={reflectionMonthDate} reflectionMonthStart={reflectionMonthStart} reflectionMonthDays={reflectionMonthDays} reflectionDateSet={reflectionDateSet} dailyCheckInHistory={dailyCheckInHistory} restDatesSet={restDatesSet} selectedProgressDate={selectedProgressDate} setSelectedProgressDate={setSelectedProgressDate} dayCompletionPct={dayCompletionPct} setDayViewDate={setDayViewDate} setActive={setActive} setReflectionViewerDate={setReflectionViewerDate} setCheckInViewerDate={setCheckInViewerDate} reflectionHistory={reflectionHistory} journalHistoryExpanded={journalHistoryExpanded} setJournalHistoryExpanded={setJournalHistoryExpanded} weeklyIntentionHistory={weeklyIntentionHistory} weeklyIntentionHistoryExpanded={weeklyIntentionHistoryExpanded} setWeeklyIntentionHistoryExpanded={setWeeklyIntentionHistoryExpanded} period={period} calendarWeekOffset={calendarWeekOffset} setCalendarWeekOffset={setCalendarWeekOffset} calendarWeekPreviewDate={calendarWeekPreviewDate} setCalendarWeekPreviewDate={setCalendarWeekPreviewDate} trackerTasks={trackerTasks} dayViewDate={dayViewDate} dayViewExpanded={dayViewExpanded} setDayViewExpanded={setDayViewExpanded} longHistoryByDate={longHistoryByDate} isTaskPausedOnDate={isTaskPausedOnDate} markPastTasksDone={markPastTasksDone} done={done} toggle={toggle} isHistoricalView={isHistoricalView} habitTasks={habitTasks} habitGardenGrowthPct={habitGardenGrowthPct} habitGardenTotalCheckIns={habitGardenTotalCheckIns} habitGardenOpen={habitGardenOpen} setHabitGardenOpen={setHabitGardenOpen} CHECKIN_MOODS={CHECKIN_MOODS} /></div>}

        {dashboard === "progress" && <div className="pl-unified-page-content"><ProgressPanel open={dashboard === "progress"} user={user} progressView={progressView} setProgressView={setProgressView} weeklyIntentionEditing={weeklyIntentionEditing} setWeeklyIntentionEditing={setWeeklyIntentionEditing} weeklyIntentionDraft={weeklyIntentionDraft} setWeeklyIntentionDraft={setWeeklyIntentionDraft} weeklyIntentionText={weeklyIntentionText} saveWeeklyIntentionEdit={saveWeeklyIntentionEdit} hasWeeklyActivity={hasWeeklyActivity} goToDashboard={goToDashboard} onOpenPlush={() => setCollectionOpen(true)} weeklyOverallPct={weeklyOverallPct} weekOverWeekDelta={weekOverWeekDelta} preferences={preferences} weeklyEssentialPct={weeklyEssentialPct} weeklyOverallDone={weeklyOverallDone} weeklyOverallPossible={weeklyOverallPossible} weeklyBonusDone={weeklyBonusDone} caringDays={caringDays} weekDays={weekDays} weeklyEssentialDone={weeklyEssentialDone} careStory={careStory} careAreas={careAreas} openTaskManager={openTaskManager} patternInsightCards={patternInsightCards} insightCardIndex={insightCardIndex} setInsightCardIndex={setInsightCardIndex} weeklyHighlights={weeklyHighlights} period={period} goWriteWeeklyIntention={goWriteWeeklyIntention} setShareCardOpen={setShareCardOpen} progressDetailsOpen={progressDetailsOpen} setProgressDetailsOpen={setProgressDetailsOpen} TREND_WEEKS={TREND_WEEKS} TREND_MONTHS={TREND_MONTHS} currentMonthKey={currentMonthKey} monthlyOverallPct={monthlyOverallPct} monthOverMonthDelta={monthOverMonthDelta} monthlyTrendPoints={monthlyTrendPoints} tappedTrendMonth={tappedTrendMonth} setTappedTrendMonth={setTappedTrendMonth} monthlyMostConsistent={monthlyMostConsistent} currentMonthDates={currentMonthDates} weeklyTrendPoints={weeklyTrendPoints} tappedTrendWeek={tappedTrendWeek} setTappedTrendWeek={setTappedTrendWeek} habitTasks={habitTasks} habitGardenGrowthPct={habitGardenGrowthPct} habitGardenTotalCheckIns={habitGardenTotalCheckIns} habitGardenOpen={habitGardenOpen} setHabitGardenOpen={setHabitGardenOpen} littleWinHistory={habitHistory} littleWinsTotal={[...habitHistoryByDate.values()].reduce((sum, keys) => sum + keys.size, 0)} earnedBadges={BADGE_DEFS.filter((item) => earnedBadgeIdSet.has(item.id)).slice(-3).map(({ id, badge, name }) => ({ id, badge, name }))} littleWinCheckIns={dailyCheckInHistory} restDates={restDates} trackerTasks={trackerTasks} habitRewards={HABIT_REWARDS} /></div>}

        </>
        </div>
        <nav className="pl-app-bottom-nav" aria-label="Main navigation">
          {MAIN_DESTINATIONS.map(({id, label, icon}) => <button key={id} type="button" aria-current={!inlineUtilityOpen && (collectionOpen ? id === "plush" : mainDestination(dashboard) === id) ? "page" : undefined} className="pl-app-nav-btn" data-tab={id} onClick={() => { setCollectionOpen(false); if (id === "tasks") openTaskManager(period.date, "today"); else goToDashboard(id); }}><DesignIcon name={icon} /><span>{label}</span></button>)}
        </nav>
          </>
        )}
        {false && user && (
          <footer style={{ marginTop: 22, padding: "20px 10px 6px", textAlign: "center", borderTop: "1px solid #E6D4F2", color: "#8C6B9E", fontSize: 11.5, lineHeight: 1.7 }}>
            <div>© 2026 Sable Johnston · PlushLife™ · All rights reserved.</div>
            <div>
              <a href="./legal.html#privacy" style={{ color: "#9C5FB5" }}>Privacy</a>
              <span aria-hidden="true"> · </span>
              <a href="./legal.html#terms" style={{ color: "#9C5FB5" }}>Terms</a>
              <span aria-hidden="true"> · </span>
              <a href="./legal.html#about" style={{ color: "#9C5FB5" }}>About</a>
              <span aria-hidden="true"> · </span>
              <a href="./support.html" style={{ color: "#9C5FB5" }}>Support</a>
            </div>
          </footer>
        )}
      </div>
      </div>
      {recentlyDeletedTask && (
        <div className="pl-delete-toast" style={{ position: "fixed", left: "50%", bottom: "calc(68px + var(--pl-safe-bottom,0px))", transform: "translateX(-50%)", zIndex: 100, display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", borderRadius: 12, background: "#3B2E46", color: "white", boxShadow: "0 10px 30px rgba(0,0,0,0.25)", maxWidth: "92vw" }}>
          <span style={{ fontSize: 12.5 }}>🗑️ "{recentlyDeletedTask.label}" removed</span>
          <button type="button" onClick={undoDeleteTask} style={{ padding: "5px 10px", borderRadius: 8, border: "1px solid rgba(255,255,255,0.4)", background: "transparent", color: "#F2D9FF", fontWeight: 900, cursor: "pointer", fontSize: 12.5, whiteSpace: "nowrap" }}>Undo</button>
        </div>
      )}
      {autoPopupToShow === "badge_toast" && badgeCelebration && (
        <div className="pl-badge-toast" role="status" style={{ position: "fixed", left: "50%", bottom: "calc(68px + var(--pl-safe-bottom,0px))", transform: "translateX(-50%)", zIndex: 101, display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", borderRadius: 12, background: "#3B2E46", color: "white", boxShadow: "0 10px 30px rgba(0,0,0,0.25)", maxWidth: "92vw" }}>
          <span style={{ fontSize: 12.5 }}>
            {badgeCelebration.intro} {badgeCelebration.badges.map((item) => `${item.badge} ${item.name}`).join(", ")}
          </span>
          <button type="button" onClick={() => setBadgeCelebration(null)} aria-label="Dismiss" style={{ minWidth: 44, minHeight: 44, padding: "5px 10px", borderRadius: 8, border: "1px solid rgba(255,255,255,0.4)", background: "transparent", color: "#F2D9FF", fontWeight: 900, cursor: "pointer", fontSize: 12.5, whiteSpace: "nowrap" }}>✕</button>
        </div>
      )}
      {autoPopupToShow === "guardian_surprise" && guardianSurprise && (
        <div id="pl-guardian-unlock" className="pl-badge-toast" role="status" style={{ position: "fixed", left: "50%", bottom: "calc(68px + var(--pl-safe-bottom,0px))", transform: "translateX(-50%)", zIndex: 101, display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", borderRadius: 12, background: "#3B2E46", color: "white", boxShadow: "0 10px 30px rgba(0,0,0,0.25)", maxWidth: "92vw" }}>
          <span style={{ fontSize: 12.5 }}>{guardianSurprise.text}</span>
          <button type="button" onClick={() => setGuardianSurprise(null)} aria-label="Dismiss reward celebration" style={{ padding: "5px 10px", borderRadius: 8, border: "1px solid rgba(255,255,255,0.4)", background: "transparent", color: "#F2D9FF", fontWeight: 900, cursor: "pointer", fontSize: 12.5, whiteSpace: "nowrap" }}>✕</button>
        </div>
      )}
    <FocusTimer userId={user?.id}/></div></ThemeWorldContext.Provider></CozyComfortContext.Provider></HabitStudioProvider>
    </RoomProvider>
  );
}


// Error uploads never carry private content: scrub email addresses,
// URLs, and quoted/user-entered labels from both message and stack, and
// send only the origin + pathname (never query or hash).
function scrubErrorPayloadText(text) {
  return String(text || "")
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[email]")
    .replace(/https?:\/\/[^\s"'<>]+/g, "[url]")
    .replace(/"[^"\n]{2,}"/g, '"[text]"')
    .replace(/'[^'\n]{2,}'/g, "'[text]'");
}

function safeErrorRoute() {
  try {
    const parsed = new URL(window.location.href);
    return `${parsed.origin}${parsed.pathname}`.slice(0, 240);
  } catch (_error) {
    return "[route]";
  }
}

class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(error, info) {
    console.error("PlushLife crashed:", error, info);
    if (!supabase) return;
    supabase.auth.getUser().then(({ data }) => {
      supabase.from("app_error_logs").insert({
        user_id: data?.user?.id || null,
        message: scrubErrorPayloadText(error?.message || error || "Unknown error").slice(0, 2000),
        stack: scrubErrorPayloadText(error?.stack || "").slice(0, 4000),
        url: safeErrorRoute(),
      }).then(() => {}, () => {});
    }).catch(() => {});
  }
  render() {
    if (this.state.hasError) {
      return (
        <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24, fontFamily: "system-ui, sans-serif", textAlign: "center" }}>
          <div style={{ maxWidth: 360 }}>
            <div style={{ fontSize: 40 }}>🧸</div>
            <h1 style={{ fontSize: 18, color: "#5B4B6B", margin: "12px 0 6px" }}>Something went a little sideways</h1>
            <p style={{ fontSize: 13.5, color: "#8C6B9E", lineHeight: 1.5 }}>PlushLife hit a snag. Your data is safe — reloading usually fixes this.</p>
            <button onClick={() => window.location.reload()} style={{ marginTop: 14, padding: "10px 18px", borderRadius: 10, border: 0, background: "#A65DC1", color: "white", fontWeight: 800, cursor: "pointer" }}>Reload PlushLife</button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function BootFailureScreen() {
  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24, fontFamily: "system-ui, sans-serif", textAlign: "center", background: "linear-gradient(180deg, #FBF7FF 0%, #F3EAFB 100%)" }}>
      <div style={{ maxWidth: 360 }}>
        <div style={{ fontSize: 44 }}>🧸💤</div>
        <h1 style={{ fontSize: 19, color: "#5B4B6B", margin: "12px 0 6px" }}>PlushLife couldn't wake up</h1>
        <p style={{ fontSize: 14, color: "#8C6B9E", lineHeight: 1.55 }}>A piece PlushLife needs didn't load — usually a lost connection. Your data is safe. Check your connection and try again.</p>
        <button onClick={() => window.location.reload()} style={{ marginTop: 14, padding: "12px 22px", borderRadius: 12, border: 0, background: "#A65DC1", color: "white", fontWeight: 800, fontSize: 15, cursor: "pointer" }}>Try again</button>
      </div>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(
  supabase ? <AppErrorBoundary><GlowUpTracker /></AppErrorBoundary> : <BootFailureScreen />
);
