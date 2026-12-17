package com.PlushLife;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONException;
import org.json.JSONObject;
import java.util.UUID;

@CapacitorPlugin(name = "WidgetBridge")
public class WidgetBridgePlugin extends Plugin {
    @PluginMethod
    public void requestHomeWidget(PluginCall call) {
        JSObject result = new JSObject();
        boolean requested = false;
        if (android.os.Build.VERSION.SDK_INT >= 26) {
            Context context = getContext();
            android.appwidget.AppWidgetManager manager = android.appwidget.AppWidgetManager.getInstance(context);
            try {
                if (manager != null && manager.isRequestPinAppWidgetSupported()) {
                    requested = manager.requestPinAppWidget(
                        new android.content.ComponentName(context, PlushLifeWidgetProvider.class), null, null);
                }
            } catch (RuntimeException ignored) {
                // Some launchers require manual placement even when they advertise pinning.
            }
        }
        result.put("requested", requested);
        call.resolve(result);
    }

    @PluginMethod
    public void updateWidget(PluginCall call) {
        String owner = call.getString("owner", "");
        String day = call.getString("day", "");
        if (owner.isEmpty() || !WidgetActionQueue.today().equals(day)) {
            call.reject("Open today’s checklist to refresh the widget.");
            return;
        }
        SharedPreferences prefs = getContext().getSharedPreferences(PlushLifeWidgetProvider.PREFS, Context.MODE_PRIVATE);
        String nextTask = call.getString("nextTask", "Open PlushLife for one caring step");
        String dayType = call.getString("dayType", "Today");
        int progress = Math.max(0, Math.min(100, call.getInt("progress", 0)));
        int weeklyProgress = Math.max(0, Math.min(100, call.getInt("weeklyProgress", progress)));
        JSArray tasks = call.getArray("tasks");
        String signature = new JSArray().put(owner).put(day).put(tasks).toString();

        synchronized (WidgetActionQueue.LOCK) {
            SharedPreferences.Editor editor = prefs.edit()
                .putString("nextTask", nextTask)
                .putString("dayType", dayType)
                .putString("theme", call.getString("theme", "soft"))
                .putInt("progress", progress)
                .putInt("weeklyProgress", weeklyProgress);
            if (!owner.equals(prefs.getString(WidgetActionQueue.OWNER, owner))) {
                if (WidgetActionQueue.hasPending(prefs)) editor.putString(WidgetActionQueue.NOTICE, "Old widget check unconfirmed");
                editor.remove(WidgetActionQueue.QUEUE);
            }
            if (!signature.equals(prefs.getString(WidgetActionQueue.SIGNATURE, ""))) {
                editor.putString(WidgetActionQueue.SIGNATURE, signature)
                    .putString(WidgetActionQueue.VIEW, UUID.randomUUID().toString())
                    .putInt(WidgetActionQueue.SEEN, 0);
            }
            editor.putString(WidgetActionQueue.OWNER, owner).putString(WidgetActionQueue.DAY, day);

            for (int i = 0; i < 3; i++) {
                JSONObject task = tasks == null ? null : tasks.optJSONObject(i);
                editor.putString("task" + i + "Label", task == null ? "" : task.optString("label", ""));
                editor.putBoolean("task" + i + "Done", task != null && task.optBoolean("done", false));
                editor.putString("task" + i + "Key", task == null ? "" : task.optString("key", ""));
            }
            if (!editor.commit()) {
                call.reject("Could not refresh the widget.");
                return;
            }
        }

        refresh();
        JSObject result = new JSObject();
        result.put("updated", true);
        call.resolve(result);
    }

    @PluginMethod
    public void peekWidgetAction(PluginCall call) {
        MainActivity.stripTaskActionExtras(getActivity().getIntent());
        SharedPreferences prefs = getContext().getSharedPreferences(PlushLifeWidgetProvider.PREFS, Context.MODE_PRIVATE);
        JSObject result = new JSObject();
        synchronized (WidgetActionQueue.LOCK) {
            try {
                JSONObject action = WidgetActionQueue.peek(prefs);
                if (action != null) result.put("action", action);
            } catch (JSONException error) {
                result.put("action", new JSObject().put("id", WidgetActionQueue.UNKNOWN));
            }
        }
        call.resolve(result);
    }

    @PluginMethod
    public void acknowledgeWidgetAction(PluginCall call) {
        SharedPreferences prefs = getContext().getSharedPreferences(PlushLifeWidgetProvider.PREFS, Context.MODE_PRIVATE);
        boolean removed = WidgetActionQueue.acknowledge(prefs, call.getString("id"), call.getBoolean("saved", false));
        if (removed) refresh();
        call.resolve(new JSObject().put("removed", removed));
    }

    @PluginMethod
    public void clearWidget(PluginCall call) {
        SharedPreferences prefs = getContext().getSharedPreferences(PlushLifeWidgetProvider.PREFS, Context.MODE_PRIVATE);
        synchronized (WidgetActionQueue.LOCK) {
            String unlessOwner = call.getString("unlessOwner", "");
            if (!unlessOwner.isEmpty() && unlessOwner.equals(prefs.getString(WidgetActionQueue.OWNER, ""))) {
                call.resolve();
                return;
            }
            boolean pending = WidgetActionQueue.hasPending(prefs);
            String notice = prefs.getString(WidgetActionQueue.NOTICE, "");
            SharedPreferences.Editor editor = prefs.edit().clear();
            if (pending || !notice.isEmpty()) editor.putString(WidgetActionQueue.NOTICE, "Old widget check unconfirmed");
            if (!editor.commit()) {
                call.reject("Could not clear the widget.");
                return;
            }
        }
        refresh();
        call.resolve();
    }

    private void refresh() {
        getContext().sendBroadcast(new Intent(getContext(), PlushLifeWidgetProvider.class)
            .setAction(PlushLifeWidgetProvider.ACTION_REFRESH));
    }
}
