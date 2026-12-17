package com.PlushLife;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.Handler;
import android.os.Looper;
import android.os.ParcelFileDescriptor;
import android.os.Process;
import android.os.SystemClock;
import android.provider.DocumentsContract;
import android.webkit.WebView;
import androidx.activity.result.ActivityResult;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebMessageCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Collections;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

@CapacitorPlugin(name = "PrivateExportSave")
public class PrivateExportSavePlugin extends Plugin {
    private static final String ORIGIN = "https://localhost";
    private static final String CHANNEL = "PlushPrivateExportWriter";
    static final int MAX_BYTES = 192 * 1024;
    private static final int MAX_WIRE_CHARS = 420_000;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final PrivateExportTicket<Uri> ticket = new PrivateExportTicket<>();
    private final ExecutorService writer = Executors.newSingleThreadExecutor();
    private volatile boolean available;

    @Override
    public void load() {
        // Capacitor loads registered plugins before loading the packaged page.
        // Never send private payloads as PluginCall data: the generic bridge can log methodData.
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return;
        try {
            WebViewCompat.addWebMessageListener(getBridge().getWebView(), CHANNEL,
                Collections.singleton(ORIGIN), this::receiveBytes);
            available = true;
        } catch (RuntimeException unavailable) {
            // The UI keeps its browser-only guidance if no data channel was injected.
        }
    }

    @PluginMethod
    public void chooseDocument(PluginCall call) {
        String id = call.getString("requestId");
        String mime = call.getString("mime");
        String filename = call.getString("filename");
        boolean json = "application/json".equals(mime);
        boolean csv = "text/csv".equals(mime);
        String pattern = json ? "plushlife-private-copy-\\d{4}-\\d{2}-\\d{2}\\.json" : "plushlife-daily-progress-\\d{4}-\\d{2}-\\d{2}\\.csv";
        if (!available || !validId(id) || !(json || csv) || filename == null || !filename.matches(pattern)
            || !ticket.begin(id, SystemClock.elapsedRealtime())) {
            reply(call, "unavailable");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(mime);
        intent.putExtra(Intent.EXTRA_TITLE, filename);
        intent.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
        main.post(() -> {
            String topLevel = getBridge().getWebView().getUrl();
            if (!available || !ticket.mayLaunch(id) || topLevel == null || !isLocalOrigin(Uri.parse(topLevel))) {
                ticket.picked(id, null, SystemClock.elapsedRealtime());
                reply(call, "cancelled");
                return;
            }
            try {
                startActivityForResult(call, intent, "saveLocationChosen");
            } catch (RuntimeException noPicker) {
                ticket.picked(id, null, SystemClock.elapsedRealtime());
                reply(call, "unavailable");
            }
        });
    }

    @ActivityCallback
    private void saveLocationChosen(PluginCall call, ActivityResult result) {
        if (call == null || PluginCall.CALLBACK_ID_DANGLING.equals(call.getCallbackId())) return;
        String id = call.getString("requestId");
        if (result.getResultCode() != Activity.RESULT_OK) {
            ticket.picked(id, null, SystemClock.elapsedRealtime());
            reply(call, "cancelled");
            return;
        }
        Intent data = result.getData();
        Uri uri = data == null ? null : data.getData();
        boolean allowed;
        try {
            allowed = uri != null && ContentResolver.SCHEME_CONTENT.equals(uri.getScheme())
                && DocumentsContract.isDocumentUri(getContext(), uri)
                && (data.getFlags() & Intent.FLAG_GRANT_WRITE_URI_PERMISSION) != 0
                && getContext().checkUriPermission(uri, Process.myPid(), Process.myUid(),
                    Intent.FLAG_GRANT_WRITE_URI_PERMISSION) == PackageManager.PERMISSION_GRANTED;
        } catch (RuntimeException invalidProvider) {
            allowed = false;
        }
        boolean accepted = ticket.picked(id, allowed ? uri : null, SystemClock.elapsedRealtime());
        reply(call, accepted ? "selected" : "incomplete");
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        interrupt(ticket.cancel(call.getString("requestId")));
        call.resolve();
    }

    @Override
    protected Bundle saveInstanceState() {
        // No picker capability can survive process recreation, including a restored Activity result.
        return null;
    }

    @Override
    protected void handleOnStop() {
        interrupt(ticket.background());
    }

    @Override
    protected void handleOnDestroy() {
        available = false;
        interrupt(ticket.destroy());
        writer.shutdownNow();
    }

    private void receiveBytes(WebView view, WebMessageCompat message, Uri source, boolean isMainFrame, JavaScriptReplyProxy reply) {
        if (!available || !isMainFrame || !isLocalOrigin(source)) return;
        String id;
        String content;
        try {
            String data = message.getData();
            if (data == null || data.length() > MAX_WIRE_CHARS) return;
            JSONObject parsed = new JSONObject(data);
            id = parsed.optString("requestId", "");
            content = parsed.optString("content", "");
        } catch (Exception invalid) {
            return;
        }
        if (!validId(id) || content.isEmpty() || content.length() > MAX_BYTES) return;
        CancellationSignal cancellation = new CancellationSignal();
        PrivateExportTicket.Lease<Uri> lease = ticket.claim(id, SystemClock.elapsedRealtime(), cancellation::cancel);
        if (lease == null) {
            postOutcome(reply, id, "incomplete");
            return;
        }

        try {
            writer.execute(() -> {
                byte[] bytes = content.getBytes(StandardCharsets.UTF_8);
                boolean completed = false;
                try {
                    if (bytes.length <= MAX_BYTES) {
                        PrivateExportTicket.write(lease, bytes, destination -> {
                            ParcelFileDescriptor descriptor = getContext().getContentResolver()
                                .openFileDescriptor(destination, "wt", cancellation);
                            return descriptor == null ? null : new ParcelFileDescriptor.AutoCloseOutputStream(descriptor);
                        });
                        completed = true;
                    }
                } catch (Exception providerError) {
                    // A provider may leave an empty/partial document. Do not log details or delete it.
                } finally {
                    Arrays.fill(bytes, (byte) 0);
                    boolean eligible = ticket.finish(lease);
                    postOutcome(reply, id, completed && eligible ? "saved" : "incomplete");
                }
            });
        } catch (RuntimeException shuttingDown) {
            ticket.finish(lease);
            postOutcome(reply, id, "incomplete");
        }
    }

    private void postOutcome(JavaScriptReplyProxy reply, String requestId, String status) {
        main.post(() -> {
            if (!available) return;
            JSObject response = new JSObject();
            response.put("requestId", requestId);
            response.put("status", status);
            try { reply.postMessage(response.toString()); } catch (RuntimeException pageGone) { /* Do not log export details. */ }
        });
    }

    private static void reply(PluginCall call, String status) {
        JSObject result = new JSObject();
        result.put("status", status);
        call.resolve(result);
    }

    private static boolean isLocalOrigin(Uri source) {
        return source != null && "https".equals(source.getScheme()) && "localhost".equals(source.getHost())
            && (source.getPort() == -1 || source.getPort() == 443);
    }

    private static boolean validId(String id) {
        return id != null && id.matches("[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}");
    }

    private static void interrupt(Runnable stop) {
        if (stop == null) return;
        // Closing a provider operation can call a remote process; never block UI/callback handling.
        new Thread(stop, "plush-export-cancel").start();
    }
}
