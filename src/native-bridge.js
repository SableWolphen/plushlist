/**
 * src/native-bridge.js
 *
 * Capacitor native bridge for PlushLife (Android): status bar styling,
 * hardware back-button handling, splash-screen dismissal, push-notification
 * channels, and the on-device local-notification scheduler exposed as
 * `window.PlushLifeNativeNotifications`.
 *
 * This module has no imports and no exports; it runs for its side effects.
 * It is bundled into the app via scripts/sync-www.js (esbuild) and must load
 * before the main app bundle so the back-button handler, notification
 * channels, and `window.PlushLifeNativeNotifications` exist before the UI
 * mounts. (See the "<!-- native bridge -->" note in index.html.)
 *
 * Everything below is a no-op on the web: the whole bridge returns
 * immediately when the Capacitor runtime is not present.
 */
import { cozyReminderCopy } from './cozy-profile.js';
import { NOTIFICATION_EVENTS_KEY, readAccountDeviceRaw, writeAccountDeviceRaw } from './account-device-storage.mjs';
import { currentCompanionAccountId } from './companion-account-storage.mjs';
(function () {
  if (!window.Capacitor || !window.Capacitor.Plugins) return;
  var Plugins = window.Capacitor.Plugins;
  // Native calls can throw synchronously as well as reject. Each optional
  // service must fail independently, before this module hands off to React.
  var initializeNativeFeature = function (setup) {
    try { setup(); } catch (_error) {
      console.error("PlushLife: an optional native service could not initialize.");
    }
  };

  initializeNativeFeature(function () {
  // Dark icons on the light status bar. Capacitor 8 calls this plugin SystemBars.
  if (Plugins.SystemBars) Plugins.SystemBars.setStyle({ style: "LIGHT" }).catch(function () {});
  });

  initializeNativeFeature(function () {
  if (Plugins.App) {
    // Only recognize these explicit app-launch routes; leave auth callbacks untouched.
    var applyShortcut = function (url) {
      try {
        var parsed = new URL(String(url || ""));
        if (parsed.protocol !== "plushlife:" || parsed.hostname !== "shortcut") return;
        var action = parsed.pathname.replace(/^\//, "");
        if (action !== "add" && action !== "focus" && action !== "today") return;
        try { sessionStorage.setItem("plushlife:pending-shortcut:v1", action); } catch (_error) {}
        window.dispatchEvent(new CustomEvent("plushlife:android-shortcut", { detail: { action: action } }));
      } catch (_error) { /* Ignore all unrelated deep links. */ }
    };
    Plugins.App.addListener("appUrlOpen", function (event) { applyShortcut(event && event.url); }).catch(function () {});
    if (Plugins.App.getLaunchUrl) Plugins.App.getLaunchUrl().then(function (result) { applyShortcut(result && result.url); }).catch(function () {});
    var exitArmed = false;
    var exitArmTimer = null;
    var OVERLAY_SELECTOR = '[role="dialog"], [role="alertdialog"], dialog[open]';
    var countOverlays = function () {
      try { return document.querySelectorAll(OVERLAY_SELECTOR).length; }
      catch (_error) { return 0; }
    };
    var showExitToast = function () {
      var toast = document.getElementById("plushlife-exit-toast");
      if (!toast) {
        toast = document.createElement("div");
        toast.id = "plushlife-exit-toast";
        toast.setAttribute("role", "status");
        toast.setAttribute("aria-live", "polite");
        toast.textContent = "Press back again to exit";
        var style = toast.style;
        style.position = "fixed";
        style.left = "50%";
        style.bottom = "32px";
        style.transform = "translateX(-50%)";
        style.background = "rgba(60, 36, 74, 0.94)";
        style.color = "#FFF7FD";
        style.padding = "10px 18px";
        style.borderRadius = "999px";
        style.fontSize = "14px";
        style.fontWeight = "700";
        style.zIndex = "2147483647";
        style.pointerEvents = "none";
        style.boxShadow = "0 6px 24px rgba(60, 36, 74, 0.35)";
        style.transition = "opacity 0.25s ease";
        style.opacity = "0";
        document.body.appendChild(toast);
      }
      toast.style.opacity = "1";
      if (toast.__hideTimer) window.clearTimeout(toast.__hideTimer);
      toast.__hideTimer = window.setTimeout(function () { toast.style.opacity = "0"; }, 1800);
    };
    var armExit = function () {
      exitArmed = true;
      showExitToast();
      if (exitArmTimer) window.clearTimeout(exitArmTimer);
      exitArmTimer = window.setTimeout(function () { exitArmed = false; }, 2000);
    };
    Plugins.App.addListener("backButton", function (state) {
      // Let the app close its own overlays first. If an overlay was open and
      // the Escape key dismissed it, the press is consumed — one press must
      // never dismiss both a modal and the screen underneath it.
      var overlaysBefore = countOverlays();
      if (overlaysBefore > 0) {
        // React closes popups a moment later, so a handler that closed one
        // marks the event as handled instead of relying on the count alone.
        var escape = new KeyboardEvent("keydown", { key: "Escape" });
        document.dispatchEvent(escape);
        if (escape.plushlifeHandled || countOverlays() < overlaysBefore) return;
      }
      // In-page utilities consume Back before browser navigation or app exit.
      // Existing destructive dialogs retain precedence over the page beneath.
      if (overlaysBefore === 0) {
        var pageBack = new Event("plushlife:back-request", { cancelable: true });
        document.dispatchEvent(pageBack);
        if (pageBack.defaultPrevented) return;
      }
      if (state && state.canGoBack) {
        window.history.back();
        return;
      }
      if (exitArmed) {
        if (exitArmTimer) window.clearTimeout(exitArmTimer);
        exitArmed = false;
        Plugins.App.exitApp();
        return;
      }
      armExit();
    });
  }
  });

  window.addEventListener("load", function () {
    initializeNativeFeature(function () {
    if (Plugins.SplashScreen) Plugins.SplashScreen.hide().catch(function () {});
    });
  });

  initializeNativeFeature(function () {
  if (Plugins.PushNotifications) {
    Plugins.PushNotifications.createChannel({
      id: "plushlife-care",
      name: "PlushLife care reminders",
      description: "Gentle check-ins and Guardian support chosen in PlushLife",
      importance: 3,
      visibility: 0,
      vibration: true,
    }).catch(function () {});
    Plugins.PushNotifications.addListener("registration", function (token) {
      window.__plushlifeNativePushToken = token && token.value;
      document.dispatchEvent(new CustomEvent("plushlife-native-push-token"));
    });
    Plugins.PushNotifications.addListener("registrationError", function () {});
    Plugins.PushNotifications.addListener("pushNotificationActionPerformed", function (event) {
      var target = event && event.notification && event.notification.data && event.notification.data.url;
      if (typeof target === "string" && /^https:\/\/sablewolphen\.github\.io\/plushlist\/?/.test(target)) window.location.href = target;
    });
  }
  });

  initializeNativeFeature(function () {
  if (Plugins.LocalNotifications) {
    var LocalNotifications = Plugins.LocalNotifications;
    var reminderChannelId = "plushlife-reminders";
    LocalNotifications.createChannel({
      id: reminderChannelId,
      name: "PlushLife reminders",
      description: "Private routine reminders scheduled on this device",
      importance: 3,
      visibility: 1,
      vibration: true,
    }).catch(function () {});
    // Old actionable notifications may still be in Android's tray. Never
    // execute their global, unbound Done/Tiny/Skip/Snooze payloads.
    try { localStorage.removeItem("plushlife:pending-notification-action:v1"); } catch (_error) {}

    var scheduleLocalReminder = function (details) {
      var at = details.at instanceof Date ? details.at : new Date(details.at);
      if (!Number.isFinite(at.getTime()) || at.getTime() <= Date.now()) return Promise.resolve();
      return LocalNotifications.schedule({ notifications: [{
        id: details.id,
        title: details.title || "A gentle PlushLife reminder",
        body: details.body || "Open PlushLife when you're ready.",
        schedule: { at: at, allowWhileIdle: true },
        channelId: reminderChannelId,
        autoCancel: true,
        extra: details.extra || {},
      }] });
    };

    var taskMinutes = function (task) {
      if (!task || !task.time) return null;
      var parts = String(task.time).slice(0, 5).split(":").map(Number);
      if (parts.length !== 2 || parts.some(function (part) { return !Number.isFinite(part); })) return null;
      if (parts[0] < 0 || parts[0] > 23 || parts[1] < 0 || parts[1] > 59) return null;
      return parts[0] * 60 + parts[1];
    };

    var timeBucket = function (minutes) {
      var hour = Math.floor(minutes / 60);
      if (hour >= 5 && hour < 12) return "morning";
      if (hour >= 12 && hour < 15) return "midday";
      if (hour >= 15 && hour < 18) return "afternoon";
      if (hour >= 18 && hour < 22) return "evening";
      return "night";
    };

    var titleForTime = function (at) {
      var bucket = timeBucket(at.getHours() * 60 + at.getMinutes());
      if (bucket === "morning") return "Good morning 🌤️";
      if (bucket === "midday") return "A little midday check-in 💜";
      if (bucket === "afternoon") return "One small win? 🧸";
      if (bucket === "evening") return "Time to wind down 🌙";
      return "One gentle step before rest ✨";
    };

    var taskAppliesToDate = function (task, date) {
      if (!task) return false;
      // Completing a repeating task today must not suppress future days.
      var dateKey = window.PlushLifeCare.localDateString(date);
      var isToday = dateKey === window.PlushLifeCare.localDateString(new Date());
      if (isToday && (task.done || task.completed || task.isDone)) return false;
      if (task.pausedSince && dateKey >= task.pausedSince && (!task.pausedUntil || dateKey <= task.pausedUntil)) return false;
      if (task.scheduleType === "once" && task.onceDate !== dateKey) return false;
      if (task.scheduleType === "range" && ((task.startDate && dateKey < task.startDate) || (task.endDate && dateKey > task.endDate))) return false;
      var dayId = window.PlushLifeCare.DAY_IDS[date.getDay()];
      return !(Array.isArray(task.scheduleDays) && task.scheduleDays.length && !task.scheduleDays.includes(dayId));
    };

    var pickTaskForReminder = function (taskReminders, at) {
      var reminderMinutes = at.getHours() * 60 + at.getMinutes();
      var reminderBucket = timeBucket(reminderMinutes);
      var candidates = (Array.isArray(taskReminders) ? taskReminders : []).map(function (task, index) {
        var minutes = taskMinutes(task);
        if (minutes === null || !taskAppliesToDate(task, at) || !task.label) return null;
        var diff = minutes - reminderMinutes;
        var sameBucket = timeBucket(minutes) === reminderBucket;
        var distance = Math.abs(diff);
        var score = distance;
        if (!sameBucket) score += 180;
        if (diff < -180) score += 240;
        if (diff > 360) score += 180;
        return { task: task, score: score, index: index };
      }).filter(Boolean);
      candidates.sort(function (a, b) { return a.score - b.score || a.index - b.index; });
      if (!candidates.length) return null;
      var winner = candidates[0];
      var winnerMinutes = taskMinutes(winner.task);
      var winnerDistance = Math.abs(winnerMinutes - reminderMinutes);
      if (timeBucket(winnerMinutes) !== reminderBucket && winnerDistance > 180) return null;
      return winner.task;
    };

    var formatMinutes = function (minutes) {
      var safe = ((minutes % 1440) + 1440) % 1440;
      var hour = Math.floor(safe / 60);
      var minute = safe % 60;
      return String(hour).padStart(2, "0") + ":" + String(minute).padStart(2, "0");
    };

    var automaticReminderTimes = function (taskReminders) {
      var groups = { morning: [], daytime: [], evening: [] };
      (Array.isArray(taskReminders) ? taskReminders : []).forEach(function (task) {
        if (!task || task.done || task.completed || task.isDone) return;
        var minutes = taskMinutes(task);
        if (minutes === null) return;
        if (minutes >= 300 && minutes < 720) groups.morning.push(minutes);
        else if (minutes >= 720 && minutes < 1080) groups.daytime.push(minutes);
        else groups.evening.push(minutes);
      });
      var chosen = [];
      [groups.morning, groups.daytime, groups.evening].forEach(function (group) {
        if (!group.length) return;
        group.sort(function (a, b) { return a - b; });
        var middle = group[Math.floor((group.length - 1) / 2)];
        var reminder = Math.floor(Math.max(0, middle - 15) / 15) * 15;
        chosen.push(formatMinutes(reminder));
      });
      return chosen.length ? chosen.slice(0, 3) : ["08:30", "13:00", "19:30"];
    };

    // Quiet hours: never schedule an automatic ping inside the user's
    // quiet-hours window. The app passes its preferences' quiet_start /
    // quiet_end ("HH:MM") as options.quietStart / options.quietEnd; the
    // defaults below match the app's default preferences.
    var DEFAULT_QUIET_START_MINUTES = 21 * 60 + 30;
    var DEFAULT_QUIET_END_MINUTES = 4 * 60 + 30;
    var parseClockMinutes = function (value, fallback) {
      var parts = String(value == null ? "" : value).split(":");
      if (parts.length !== 2) return fallback;
      var hour = Number(parts[0]);
      var minute = Number(parts[1]);
      if (!Number.isFinite(hour) || !Number.isFinite(minute)) return fallback;
      if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return fallback;
      return hour * 60 + minute;
    };

    // A snoozed task reminder goes when its task is done today or gone, and
    // every snooze goes when reminders are switched off or the account signs
    // out. options.openTaskKeys lists the tasks that are still open today;
    // without it, snoozes are left alone. Care-path nudges ("path-step-")
    // are not tasks and keep their time unless reminders are switched off.
    var signedInOwner = function () { return currentCompanionAccountId(localStorage); };
    var ownerMatches = function (options) {
      return !!options.owner && options.owner === signedInOwner();
    };
    var isQuietAt = function (date, options) {
      var start = parseClockMinutes(options.quietStart, DEFAULT_QUIET_START_MINUTES);
      var end = parseClockMinutes(options.quietEnd, DEFAULT_QUIET_END_MINUTES);
      var now = date.getHours() * 60 + date.getMinutes();
      return start <= end ? now >= start && now < end : now >= start || now < end;
    };
    var taskSnoozeIsStale = function (item, options) {
      if (!options || !options.enabled || !ownerMatches(options)) return true;
      if (options.owner && (item.extra.owner !== options.owner ||
          (options.discreet && item.extra.discreet !== true))) return true;
      if (!Array.isArray(options.openTaskKeys)) return false;
      var key = item.extra && item.extra.taskKey != null ? String(item.extra.taskKey) : "";
      if (key.indexOf("path-step-") === 0) return false;
      return options.openTaskKeys.indexOf(key) < 0;
    };

    // Cancel-and-reschedule is ordered with later preference/account changes;
    // a late promise from earlier settings cannot reintroduce private text.
    var reminderWork = Promise.resolve(), latestRecipe, shownPrivacy = "";
    var clearDelivered = async function () {
      // Android limits this API to notifications posted by PlushLife itself.
      try { await LocalNotifications.removeAllDeliveredNotifications?.(); } catch (_error) {}
    };
    var runReminderWork = function (fn) {
      var result = reminderWork.then(fn);
      reminderWork = result.catch(function () {});
      return result;
    };

    var REMINDER_HORIZON_DAYS = 21;
    var REMINDER_LIMIT = 400;

    var refreshReminders = async function (options) {
        if (latestRecipe !== options && options?.enabled) return;
        var nextPrivacy = options?.enabled && ownerMatches(options) ? options.owner + ":" + !!options.discreet : "off";
        if (nextPrivacy !== shownPrivacy) {
          shownPrivacy = nextPrivacy;
          await clearDelivered();
        }
        var pending = await LocalNotifications.getPending();
        // Also clears scheduled notifications formerly sent by the retired bot.
        var old = (pending.notifications || []).filter(function (item) {
          if (item.extra && item.extra.plushlifeKind === "task-snooze") return taskSnoozeIsStale(item, options);
          return item.extra && (item.extra.plushlifeKind === "daily-reminder" || item.extra.plushlifeKind === "task-reminder" || item.extra.plushlifeKind === "guardian-routine" || item.extra.plushlifeKind === "guardian-tomorrow" || item.extra.plushlifeKind === "guardian-care" || item.extra.plushlifeKind === "calendar-reminder" || item.extra.plushlifeKind === "personal-schedule-reminder");
        });
        if (old.length) await LocalNotifications.cancel({ notifications: old.map(function (item) { return { id: item.id }; }) });
        if (!options || !options.enabled || latestRecipe !== options || !ownerMatches(options)) return;
        var inQuietTime = function (date) { return isQuietAt(date, options); };
        var taskReminders = Array.isArray(options.taskReminders) ? options.taskReminders : [];
        var suppliedTimes = Array.isArray(options.times) ? options.times.slice(0, 8) : [];
        var legacyDefaults = ["08:00", "12:30", "17:30", "20:30"];
        var isLegacyDefaultSchedule = suppliedTimes.length === legacyDefaults.length && suppliedTimes.every(function (time, index) {
          return String(time).slice(0, 5) === legacyDefaults[index];
        });
        var times = (!suppliedTimes.length || isLegacyDefaultSchedule) ? automaticReminderTimes(taskReminders) : suppliedTimes;
        var restDates = new Set(Array.isArray(options.restDates) ? options.restDates : []);
        var notifications = [];
        var coveredTasks = new Set();
        var namesAtTime = new Set();
        var slotKey = function (at, title) {
          return window.PlushLifeCare.localDateString(at) + "|" + (at.getHours()*60+at.getMinutes()) + "|" + String(title || "").trim().replace(/\s+/g," ").slice(0,120).toLowerCase();
        };
        var duplicateWindowMinutes = 45;

        // Once today's essentials are done, today's general check-in
        // reminders have nothing left to ask for, so they stay quiet.
        // Tomorrow's reminders and task-specific ones are unaffected. The
        // date is checked here so a reused recipe never silences a new day.
        var todayIsComplete = !!options.todayCompleteDate && options.todayCompleteDate === window.PlushLifeCare.localDateString(new Date());
        // After a finished day, the last evening slot (6 PM or later) becomes
        // one gentle note naming tomorrow's first step, unless the Guardian
        // already sends its own tomorrow nudge.
        var tomorrowFirstStep = typeof options.tomorrowFirstStep === "string" ? options.tomorrowFirstStep.trim().slice(0, 80) : "";
        var eveningPreviewIndex = -1;
        if (todayIsComplete && tomorrowFirstStep && !restDates.has(window.PlushLifeCare.localDateString(new Date()))) {
          var latestEveningMinutes = -1;
          for (var previewIndex = 0; previewIndex < times.length; previewIndex += 1) {
            var previewParts = String(times[previewIndex]).split(":").map(Number);
            if (previewParts.length !== 2 || previewParts.some(function (part) { return !Number.isFinite(part); })) continue;
            var previewAt = new Date();
            previewAt.setHours(previewParts[0], previewParts[1], 0, 0);
            var previewMinutes = previewParts[0] * 60 + previewParts[1];
            if (previewMinutes < 18 * 60 || previewAt.getTime() <= Date.now() || inQuietTime(previewAt)) continue;
            if (previewMinutes > latestEveningMinutes) {
              latestEveningMinutes = previewMinutes;
              eveningPreviewIndex = previewIndex;
            }
          }
        }

        // Three weeks ahead, so reminders keep coming when the app isn't
        // opened for a while. Android allows an app about 500 alarms, so the
        // soonest REMINDER_LIMIT are kept if there are more.
        for (var dayOffset = 0; dayOffset < REMINDER_HORIZON_DAYS; dayOffset += 1) {
          var skipGeneralToday = dayOffset === 0 && todayIsComplete;
          for (var timeIndex = 0; timeIndex < times.length; timeIndex += 1) {
            var isEveningPreview = dayOffset === 0 && timeIndex === eveningPreviewIndex;
            if (skipGeneralToday && !isEveningPreview) continue;
            var parts = String(times[timeIndex]).split(":").map(Number);
            if (parts.length !== 2 || parts.some(function (part) { return !Number.isFinite(part); })) continue;
            var at = new Date();
            at.setDate(at.getDate() + dayOffset);
            at.setHours(parts[0], parts[1], 0, 0);
            if (at.getTime() <= Date.now()) continue;
            if (inQuietTime(at)) continue;
            var dateKey = window.PlushLifeCare.localDateString(at);
            if (restDates.has(dateKey)) continue;
            if (isEveningPreview) {
              notifications.push({
                id: window.PlushLifeCare.notificationId("daily-" + dateKey + "-" + timeIndex),
                title: options.discreet ? "A gentle PlushLife reminder" : "Tomorrow starts with one small thing",
                body: options.discreet
                  ? "A little plan for tomorrow is waiting in PlushLife."
                  : "First up tomorrow: " + tomorrowFirstStep + ". Today's done, so rest well 💜",
                schedule: { at: at, allowWhileIdle: true },
                channelId: reminderChannelId,
                autoCancel: true,
                extra: { plushlifeKind: "daily-reminder", owner: options.owner, reminderTime: times[timeIndex], eveningPreview: true },
              });
              continue;
            }
            var companionBody = "";
            if (!options.discreet && (options.cozyReminderStyle === "Gentle" || options.cozyReminderStyle === "Playful")) {
              var hour = at.getHours();
              companionBody = hour < 12 ? "Your plush is ready for a morning stretch. How are you feeling?"
                : hour >= 18 ? "Want to wind down together and save one good thing from today?"
                : "Take a little break with your plush, or choose one small step.";
            }
            var suggestedTask = pickTaskForReminder(taskReminders, at);
            if (suggestedTask && suggestedTask.taskKey) {
              var suggestedMinutes = taskMinutes(suggestedTask);
              var reminderMinutes = at.getHours() * 60 + at.getMinutes();
              if (!coveredTasks.has(dateKey + "::" + suggestedTask.taskKey) && suggestedMinutes !== null && Math.abs(suggestedMinutes - reminderMinutes) <= duplicateWindowMinutes) {
                coveredTasks.add(dateKey + "::" + suggestedTask.taskKey);
                var coveredAt = new Date(at.getTime());
                coveredAt.setHours(Math.floor(suggestedMinutes/60), suggestedMinutes%60,0,0);
                namesAtTime.add(slotKey(coveredAt,suggestedTask.label));
              } else { suggestedTask = null; }
            }
            var cozyCopy = cozyReminderCopy(options.cozyReminderStyle, suggestedTask ? suggestedTask.label : "");
            notifications.push({
              id: window.PlushLifeCare.notificationId("daily-" + dateKey + "-" + timeIndex),
              title: options.discreet ? "A gentle PlushLife reminder" : cozyCopy.title,
              body: options.discreet
                ? "You have something waiting in PlushLife."
                : (!suggestedTask && companionBody) || cozyCopy.body,
              schedule: { at: at, allowWhileIdle: true },
              channelId: reminderChannelId,
                    autoCancel: true,
              extra: suggestedTask
                ? { plushlifeKind: "daily-reminder", owner: options.owner, reminderTime: times[timeIndex], taskKey: suggestedTask.taskKey, automaticSchedule: isLegacyDefaultSchedule || !suppliedTimes.length }
                : { plushlifeKind: "daily-reminder", owner: options.owner, reminderTime: times[timeIndex], automaticSchedule: isLegacyDefaultSchedule || !suppliedTimes.length },
            });
          }

          taskReminders.forEach(function (task) {
            if (!task || !task.time) return;
            var date = new Date();
            date.setDate(date.getDate() + dayOffset);
            var dateKey = window.PlushLifeCare.localDateString(date);
            if (restDates.has(dateKey) || !taskAppliesToDate(task, date)) return;
            if (task.taskKey && coveredTasks.has(dateKey + "::" + task.taskKey)) return;
            var taskAtMinutes = taskMinutes(task);
            if (taskAtMinutes === null) return;
            date.setHours(Math.floor(taskAtMinutes / 60), taskAtMinutes % 60, 0, 0);
            if (date.getTime() <= Date.now()) return;
            if (inQuietTime(date)) return;
            namesAtTime.add(slotKey(date, task.label));
            notifications.push({
              id: window.PlushLifeCare.notificationId("task-" + task.taskKey + "-" + dateKey),
              title: options.discreet ? "A gentle PlushLife reminder" : cozyReminderCopy(options.cozyReminderStyle, task.label).title,
              body: options.discreet ? "You have something waiting in PlushLife." : cozyReminderCopy(options.cozyReminderStyle, task.label).body,
              schedule: { at: date, allowWhileIdle: true },
              channelId: reminderChannelId,
                    autoCancel: true,
              extra: { plushlifeKind: "task-reminder", taskKey: task.taskKey, owner: options.owner },
            });
          });
        }
        // Reminders from the calendar: bills, appointments and other dated
        // things. Quiet hours apply; rest days don't, because a bill is still
        // due on a rest day.
        (Array.isArray(options.calendarReminders) ? options.calendarReminders : []).slice(0, 30).forEach(function (reminder) {
          if (!reminder || !reminder.key) return;
          var at = new Date(reminder.at);
          if (Number.isNaN(at.getTime()) || at.getTime() <= Date.now() || inQuietTime(at)) return;
          namesAtTime.add(slotKey(at, reminder.title));
          notifications.push({
            id: window.PlushLifeCare.notificationId("calendar-" + reminder.key),
            title: options.discreet ? "A gentle PlushLife reminder" : "Reminder: " + String(reminder.title || "").slice(0, 80),
            body: options.discreet
              ? "You have something on your PlushLife calendar."
              : (reminder.timed ? "It's on your calendar for now." : "It's on your calendar for today."),
            schedule: { at: at, allowWhileIdle: true },
            channelId: reminderChannelId,
            autoCancel: true,
            extra: { plushlifeKind: "calendar-reminder", owner: options.owner, calendarKey: reminder.key },
          });
        });
        // Weekly entries and date-specific extras are optional on this phone.
        // Ignore untimed, stale and nonexistent local DST clock times.
        (Array.isArray(options.personalScheduleReminders) ? options.personalScheduleReminders : []).forEach(function (entry) {
          if (!entry || !entry.key || !entry.title || !/^\d{4}-\d{2}-\d{2}$/.test(entry.date) || !Number.isInteger(entry.minute) || entry.minute < 0 || entry.minute >= 1440) return;
          var at = new Date(entry.date + "T00:00:00");
          at.setHours(Math.floor(entry.minute/60), entry.minute%60, 0, 0);
          if (!Number.isFinite(at.getTime()) || at.getTime() <= Date.now() || window.PlushLifeCare.localDateString(at) !== entry.date || at.getHours()*60+at.getMinutes() !== entry.minute || inQuietTime(at)) return;
          var slot = slotKey(at, entry.title);
          if (namesAtTime.has(slot)) return;
          namesAtTime.add(slot);
          notifications.push({
            id: window.PlushLifeCare.notificationId("personal-schedule-" + entry.key),
            title: options.discreet ? "A gentle PlushLife reminder" : "On your schedule: " + String(entry.title).slice(0,80),
            body: options.discreet ? "You have something on your PlushLife schedule." : "It’s time for this item on your schedule.",
            channelId: reminderChannelId,
            schedule: { at: at, allowWhileIdle: true },
            autoCancel: true,
            extra: { plushlifeKind: "personal-schedule-reminder", owner: options.owner },
          });
        });
        notifications.sort(function (a, b) { return new Date(a.schedule.at).getTime() - new Date(b.schedule.at).getTime(); });
        if (notifications.length > REMINDER_LIMIT) notifications = notifications.slice(0, REMINDER_LIMIT);
        if (notifications.length && latestRecipe === options && ownerMatches(options)) {
          await LocalNotifications.schedule({ notifications: notifications });
        }
    };

    window.PlushLifeNativeNotifications = {
      // Removes every reminder this app has scheduled on the device.
      cancelAll: function () {
        latestRecipe = null;
        return runReminderWork(async function () {
          var pending = await LocalNotifications.getPending();
          var all = (pending.notifications || []).map(function (item) { return { id: item.id }; });
          if (all.length) await LocalNotifications.cancel({ notifications: all });
          await clearDelivered();
        });
      },
      syncDailyReminders: function (options) {
        latestRecipe = options;
        return runReminderWork(function () { return refreshReminders(options); });
      },
      snoozeTask: function (options) {
        return runReminderWork(async function () {
          var recipe = latestRecipe;
          if (!options?.owner || options.owner !== recipe?.owner || !recipe.enabled || !ownerMatches(recipe)) return false;
          var minutes = Math.max(1, Math.min(1440, Number(options.minutes) || 10));
          var at = new Date(Date.now() + minutes * 60000);
          if (isQuietAt(at, recipe)) return false;
          var discreet = recipe.discreet !== false || options.discreet !== false;
          await scheduleLocalReminder({
            id: window.PlushLifeCare.notificationId(options.taskKey || "task", at.getTime() % 2147483647),
            title: discreet ? "A gentle PlushLife reminder" : "Ready for one caring step?",
            body: discreet ? "Open PlushLife when you’re ready." : options.label || "Your PlushLife task is waiting when you’re ready.",
            at: at,
            extra: { plushlifeKind: "task-snooze", owner: options.owner, taskKey: options.taskKey, discreet: discreet },
          });
          return true;
        });
      },
    };

    LocalNotifications.addListener("localNotificationActionPerformed", function (event) {
      var notification = event && event.notification;
      var extra = notification && notification.extra;
      var owner = signedInOwner();
      // New notifications open the app; old action buttons are ignored. Never
      // attribute an old account's tap to the next user on this phone.
      if (!owner || !extra || extra.owner !== owner || event.actionId !== "tap") return;
      try {
        var storedEvents = JSON.parse(readAccountDeviceRaw(NOTIFICATION_EVENTS_KEY) || "[]");
        if (!Array.isArray(storedEvents)) storedEvents = [];
        storedEvents.push({
          id: String(notification.id || "") + ":" + Date.now(),
          action: "opened", actionId: "tap", taskKey: extra.taskKey || "",
          kind: extra.plushlifeKind || "", at: new Date().toISOString(),
        });
        writeAccountDeviceRaw(NOTIFICATION_EVENTS_KEY, JSON.stringify(storedEvents.slice(-120)));
        window.dispatchEvent(new CustomEvent("plushlife:notification-interaction"));
      } catch (_error) {}
    });
  }
  });
})();
