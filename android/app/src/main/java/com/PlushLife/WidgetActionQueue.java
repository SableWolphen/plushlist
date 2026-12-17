package com.PlushLife;

import android.content.SharedPreferences;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Shared between the widget receiver and the Capacitor bridge, in one app process. */
final class WidgetActionQueue {
    static final Object LOCK = new Object();
    static final String OWNER = "occurrenceOwner";
    static final String DAY = "occurrenceDay";
    static final String VIEW = "occurrenceView";
    static final String SIGNATURE = "occurrenceSignature";
    static final String SEEN = "occurrenceQueuedRows";
    static final String NOTICE = "occurrenceNotice";
    static final String QUEUE = "pendingTaskActions";
    static final String UNKNOWN = "legacy";
    private static final int MAX_PENDING = 24;

    private WidgetActionQueue() {}

    static String today() {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
    }

    static boolean isCurrent(SharedPreferences prefs) {
        return !prefs.getString(OWNER, "").isEmpty() && today().equals(prefs.getString(DAY, ""));
    }

    static JSONArray pending(SharedPreferences prefs) throws JSONException {
        return new JSONArray(prefs.getString(QUEUE, "[]"));
    }

    static boolean hasPending(SharedPreferences prefs) {
        try { return pending(prefs).length() > 0; }
        catch (JSONException error) { return true; } // malformed queues get an explicit rejection
    }

    static JSONObject peek(SharedPreferences prefs) throws JSONException {
        JSONObject item = pending(prefs).optJSONObject(0);
        return !UNKNOWN.equals(headId(item)) ? item
            : hasPending(prefs) ? new JSONObject().put("id", UNKNOWN) : null;
    }

    private static String headId(JSONObject item) {
        String id = item == null ? "" : item.optString("id", "");
        return id.matches("[0-9a-f-]{36}-[0-2]") ? id : UNKNOWN;
    }

    static void enqueue(SharedPreferences prefs, String view, int row) {
        synchronized (LOCK) {
            if (!isCurrent(prefs) || view == null || view.isEmpty() || !view.equals(prefs.getString(VIEW, ""))
                || row < 0 || row >= 3) {
                prefs.edit().putString(NOTICE, "Open PlushLife to refresh").apply();
                return;
            }
            String key = prefs.getString("task" + row + "Key", "");
            if (key == null || key.isEmpty()) return;
            int bit = 1 << row;
            int seen = prefs.getInt(SEEN, 0);
            if ((seen & bit) != 0) return; // same tap, or second widget showing the same snapshot
            try {
                JSONArray queue = pending(prefs);
                if (queue.length() >= MAX_PENDING) {
                    prefs.edit().putString(NOTICE, "Open PlushLife to finish checks").apply();
                    return;
                }
                String originalQueue = queue.toString();
                boolean previous = prefs.getBoolean("task" + row + "Done", false);
                queue.put(new JSONObject()
                    .put("id", view + "-" + row)
                    .put("owner", prefs.getString(OWNER, ""))
                    .put("day", prefs.getString(DAY, ""))
                    .put("taskKey", key)
                    .put("previous", previous)
                    .put("completed", !previous));
                // No optimistic native check. Only the app publishes its real updated state.
                if (!prefs.edit().putString(QUEUE, queue.toString()).putInt(SEEN, seen | bit).remove(NOTICE).commit()) {
                    // SharedPreferences may update memory even when disk reports
                    // a write failure. Roll back that in-memory tap before peek.
                    prefs.edit().putString(QUEUE, originalQueue).putInt(SEEN, seen)
                        .putString(NOTICE, "Open PlushLife to check this tap").apply();
                }
            } catch (JSONException error) {
                prefs.edit().putString(NOTICE, "Open PlushLife to check this tap").apply();
            }
        }
    }

    static boolean acknowledge(SharedPreferences prefs, String id, boolean saved) {
        synchronized (LOCK) {
            try {
                JSONArray queue;
                try { queue = pending(prefs); }
                catch (JSONException error) {
                    if (!UNKNOWN.equals(id) || saved) return false;
                    return commitAck(prefs, prefs.edit().remove(QUEUE).putString(NOTICE, "Old widget check not applied"));
                }
                if (queue.length() == 0) return false;
                JSONObject first = queue.optJSONObject(0);
                if (id == null || !id.equals(headId(first))) return false;
                JSONArray rest = new JSONArray();
                for (int i = 1; i < queue.length(); i++) rest.put(queue.get(i));
                SharedPreferences.Editor editor = prefs.edit().putString(QUEUE, rest.toString());
                if (!saved) {
                    editor.putString(NOTICE, "Open app to check status");
                    // New render gets fresh tap IDs; stale RemoteViews never get rewritten.
                    editor.putString(VIEW, UUID.randomUUID().toString()).putInt(SEEN, 0);
                }
                return commitAck(prefs, editor);
            } catch (JSONException error) {
                return false;
            }
        }
    }

    private static boolean commitAck(SharedPreferences prefs, SharedPreferences.Editor editor) {
        String before = prefs.getString(QUEUE, "[]");
        if (editor.commit()) return true;
        // Keep offering the same head if the native acknowledgement did not
        // reach disk. The JS receipt protects against a duplicate write.
        prefs.edit().putString(QUEUE, before).apply();
        return false;
    }
}
