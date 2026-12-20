package com.PlushLife;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.play.core.review.ReviewInfo;
import com.google.android.play.core.review.ReviewManager;
import com.google.android.play.core.review.ReviewManagerFactory;

// Two small Play-side helpers for the web app:
// - requestReview opens Google's in-app rating sheet on top of PlushLife.
//   Google decides whether the sheet actually shows (it has its own quota),
//   so the call resolves either way and never tells the app what was rated.
// - shareText opens Android's share sheet with plain text, because the
//   Android WebView has no Web Share API.
// The web app checks for this plugin first and falls back when an older
// native build without it is installed.
@CapacitorPlugin(name = "PlayExtras")
public class PlayExtrasPlugin extends Plugin {
    @PluginMethod
    public void requestReview(PluginCall call) {
        final Activity activity = getActivity();
        if (activity == null) {
            call.reject("Rating sheet unavailable");
            return;
        }
        try {
            final ReviewManager manager = ReviewManagerFactory.create(activity);
            manager.requestReviewFlow().addOnCompleteListener(request -> {
                if (!request.isSuccessful()) {
                    call.reject("Rating sheet unavailable");
                    return;
                }
                ReviewInfo info = request.getResult();
                try {
                    manager.launchReviewFlow(activity, info).addOnCompleteListener(done -> {
                        JSObject result = new JSObject();
                        result.put("finished", true);
                        call.resolve(result);
                    });
                } catch (Throwable error) {
                    call.reject("Rating sheet unavailable");
                }
            });
        } catch (Throwable error) {
            call.reject("Rating sheet unavailable");
        }
    }

    // Open Android's dialer with a fixed support number. This never calls
    // the number and does not require a calling permission.
    @PluginMethod
    public void openSafetyDialer(PluginCall call) {
        final Activity activity = getActivity();
        final String number = call.getString("number", "");
        if (activity == null || !("911".equals(number) || "988".equals(number))) {
            call.reject("Phone app unavailable");
            return;
        }
        activity.runOnUiThread(() -> {
            try {
                activity.startActivity(new Intent(Intent.ACTION_DIAL, Uri.fromParts("tel", number, null)));
                call.resolve();
            } catch (Exception error) {
                call.reject("Phone app unavailable");
            }
        });
    }

    @PluginMethod
    public void shareText(PluginCall call) {
        final Activity activity = getActivity();
        String text = call.getString("text", "");
        String title = call.getString("title", "PlushLife");
        if (activity == null || text == null || text.isEmpty()) {
            call.reject("Sharing unavailable");
            return;
        }
        try {
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType("text/plain");
            send.putExtra(Intent.EXTRA_TEXT, text);
            Intent chooser = Intent.createChooser(send, title);
            activity.startActivity(chooser);
            call.resolve();
        } catch (Throwable error) {
            call.reject("Sharing unavailable");
        }
    }
}
