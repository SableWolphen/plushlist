package com.PlushLife;

import android.accessibilityservice.AccessibilityService;
import android.app.Activity;
import android.app.Instrumentation;
import android.content.Intent;
import android.content.ContentResolver;
import android.database.Cursor;
import android.graphics.Rect;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.provider.DocumentsContract;
import android.provider.OpenableColumns;
import android.view.InputDevice;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.accessibility.AccessibilityNodeInfo;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.activity.ComponentActivity;
import androidx.activity.result.ActivityResult;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.webkit.ScriptHandler;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Collections;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.Predicate;
import org.json.JSONObject;

/** Test APK only: actual optimized app, DocumentsUI, and ordinary one-file SAF grants. */
final class PrivateExportDeviceCheck {
    private static final String ORIGIN = "https://localhost";
    private static final String TEST_OWNER = "00000000-0000-4000-8000-000000000041";
    private static final int MAX_EXPECTED_BYTES = 196_608;
    private static final String FIXTURE_PATH = "/__plush-private-export-instrumentation.js";
    private static final String SETTINGS = "!!document.querySelector('[data-plush-panel=Settings] .pl-settings-workspace')";
    private final Instrumentation test;
    private final boolean atMinimumAndroid;
    private WebViewClient originalClient;
    private Activity activity;
    private WebView web;
    private ScriptHandler script;

    PrivateExportDeviceCheck(Instrumentation test, boolean atMinimumAndroid) {
        this.test = test;
        this.atMinimumAndroid = atMinimumAndroid;
    }

    void run() throws Exception {
        require("Run this synthetic-account check only in a disposable emulator",
            Build.MODEL.contains("sdk_gphone") || Build.HARDWARE.equals("ranchu") || Build.HARDWARE.equals("goldfish"));
        var provider = WebView.getCurrentWebViewPackage();
        String runtime = provider == null ? "none" : provider.packageName + " " + provider.versionName;
        boolean hasMessageChannel = WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER);
        boolean hasDocumentStart = WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT);
        require("Minimum Android export verification must run on API 30",
            !atMinimumAndroid || Build.VERSION.SDK_INT == 30);
        if (!atMinimumAndroid) {
            require("Installed WebView does not have the real private export message channel [" + runtime + "]", hasMessageChannel);
            require("Installed WebView cannot install the test-only fixture before the app starts [" + runtime + "]", hasDocumentStart);
        }
        String fixture;
        try (InputStream stream = test.getContext().getAssets().open("private-export-fixture.js")) {
            fixture = new String(readBounded(stream, 48_000), StandardCharsets.UTF_8);
        }
        activity = test.startActivitySync(new Intent().setClassName("com.PlushLife","com.PlushLife.MainActivity")
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        try {
            test.runOnMainSync(() -> {
                web = findWebView(activity.getWindow().getDecorView());
                require("Packaged app WebView exists", web != null);
                // Retain Capacitor's local asset resolution and lifecycle; deny any external
                // request on the fixture page, even if a mocked route was forgotten.
                WebViewClient original = web.getWebViewClient();
                originalClient = original;
                web.setWebViewClient(new WebViewClient() {
                    @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                        if (!local(request.getUrl())) return new WebResourceResponse("text/plain", "UTF-8", 451,
                            "Test fixture is local only", Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
                        // The old stock runtime cannot inject a document-start script. Serve the
                        // same synthetic fixture before the actual packaged app scripts for this
                        // test page only. The release page, bridge and backend never change.
                        if (!hasDocumentStart && FIXTURE_PATH.equals(request.getUrl().getPath())) {
                            return new WebResourceResponse("application/javascript", "UTF-8",
                                new ByteArrayInputStream(fixture.getBytes(StandardCharsets.UTF_8)));
                        }
                        WebResourceResponse response = original.shouldInterceptRequest(view, request);
                        if (hasDocumentStart || !request.isForMainFrame()
                            || !"android-export-stock-fixture".equals(request.getUrl().getQuery())) return response;
                        try {
                            require("Read the actual packaged HTML for the old stock-webview fixture", response != null && response.getData() != null);
                            String page;
                            try (InputStream input = response.getData()) {
                                page = new String(readBounded(input, 96_000), StandardCharsets.UTF_8);
                            }
                            require("Synthetic reference is added once before app scripts", page.indexOf("</head>") > 0
                                && page.indexOf("</head>") == page.lastIndexOf("</head>"));
                            page = page.replace("</head>", "<script src=\"" + FIXTURE_PATH + "\"></script></head>");
                            return new WebResourceResponse("text/html", "UTF-8", 200, "OK",
                                Collections.singletonMap("Cache-Control", "no-store"),
                                new ByteArrayInputStream(page.getBytes(StandardCharsets.UTF_8)));
                        } catch (Exception invalidFixture) {
                            throw new AssertionError("Could not load the real local packaged page for stock fallback", invalidFixture);
                        }
                    }
                    @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                        return !local(request.getUrl()) || original.shouldOverrideUrlLoading(view, request);
                    }
                    @Override public void onPageStarted(WebView view, String url, android.graphics.Bitmap icon) {
                        original.onPageStarted(view,url,icon);
                    }
                    @Override public void onPageFinished(WebView view, String url) { original.onPageFinished(view,url); }
                });
                if (hasDocumentStart) script = WebViewCompat.addDocumentStartJavaScript(web,fixture,Collections.singleton(ORIGIN));
                web.loadUrl(ORIGIN + (!hasDocumentStart ? "/?android-export-stock-fixture" : "/?view=today"));
            });
            waitJs("window.__plushAndroidSafFixture && window.__plushAndroidSafFixture.keeper===" + JSONObject.quote(TEST_OWNER),
                "Fixture account only; never use an existing private account");
            waitJs("document.readyState==='complete'", "Packaged page loaded");
            // Decide the expected path the same way the app does (androidExportBridge): the
            // in-app Save As needs both the native message channel and crypto.randomUUID.
            // The stock API 30 WebView (83) has the channel but not randomUUID, so the app
            // correctly offers browser guidance there instead of an in-app picker.
            boolean pageHasUuid = "true".equals(eval("typeof crypto!=='undefined' && typeof crypto.randomUUID==='function'"));
            boolean stockFallback = atMinimumAndroid && (!hasMessageChannel || !pageHasUuid);
            android.util.Log.i("PlushLifeTestExport", "API " + Build.VERSION.SDK_INT + " WebView " + runtime
                + " test=" + (stockFallback ? "stock-fallback" : "actual-save"));
            if (!atMinimumAndroid) require("Installed WebView lacks crypto.randomUUID needed for in-app Save As [" + runtime + "]", pageHasUuid);
            if (stockFallback && !hasMessageChannel) {
                require("No synthetic writer on stock WebView", "true".equals(eval("!window.PlushPrivateExportWriter")));
            } else if (!stockFallback) {
                waitJs("!!window.PlushPrivateExportWriter", "Native channel in packaged main frame");
            }
            dismissOptionalNotice();
            clickButton("b=>b.getAttribute('aria-label')==='Open settings' || b.textContent.trim()==='Open settings'", "Open Settings");
            waitJs(SETTINGS, "A real touchscreen tap opened the Settings workspace");
            clickButton("b=>b.textContent.includes('Privacy & Data')", "Open Privacy & Data");
            waitJs("!!document.querySelector('[aria-labelledby=pl-private-export-title]')", "Open actual private export controls");
            if (stockFallback) {
                waitJs("document.querySelector('[aria-labelledby=pl-private-export-title]').textContent.includes('open PlushLife in your phone’s browser')"
                    + " && document.querySelector('[aria-labelledby=pl-private-export-title]').textContent.includes('changes that haven’t synced, will not appear in the browser download.')"
                    + " && document.querySelectorAll('[aria-labelledby=pl-private-export-title] button').length===0"
                    + " && window.__plushAndroidSafFixture.exportQueries===0",
                    "Unmodified stock WebView offers browser guidance, no fake native Save As or export query");
                return;
            }
            tapDom("[aria-labelledby=pl-private-export-title] label","b=>b.textContent.includes('from this app')","Opt in to habit data from this Android app");
            waitJs("document.querySelector('[aria-labelledby=pl-private-export-title] label input[type=checkbox]')?.checked===true","Habit option checked by actual tap");

            String token = UUID.randomUUID().toString().substring(0, 8);
            String savedJson = "plushlife-saf-device-"+token+".json";
            String savedCsv = "plushlife-saf-device-"+token+".csv";
            String cancelled = "plushlife-saf-cancel-"+token+".json";

            chooseExport("JSON", savedJson, false);
            inspectAndRemove(savedJson, true, null);

            chooseExport("CSV", savedCsv, false);
            byte[] expected = ("date,completed_steps,rest_day\r\n2025-03-04,1,no\r\n2025-03-05,0,yes\r\n").getBytes(StandardCharsets.UTF_8);
            inspectAndRemove(savedCsv, false, expected);

            chooseExport("JSON", cancelled, true);
            verifyEmptyDownloadsAfterCancel(cancelled);
        } finally {
            try { if (web != null) eval("window.__plushAndroidSafFixture && window.__plushAndroidSafFixture.clear && window.__plushAndroidSafFixture.clear()"); }
            catch (Exception ignored) { }
            test.runOnMainSync(() -> {
                if (script != null) script.remove();
                if (web != null && originalClient != null) web.setWebViewClient(originalClient);
                activity.finish();
            });
        }
    }

    private void chooseExport(String kind, String selectedName, boolean cancel) throws Exception {
        clickButton(kind.equals("JSON") ? "b=>b.textContent.trim()==='Prepare private JSON'" :
            "b=>b.textContent.trim()==='Prepare daily progress CSV'", "Prepare "+kind);
        String save="b=>b.textContent.trim()==='Save as "+kind+" file'";
        waitJs("!![...document.querySelectorAll('button')].find("+save+")","Private copy prepared before opening the picker");
        int before = probes();
        clickButton(save,"Open Android Save As for "+kind);
        downloads();
        AccessibilityNodeInfo filename = node(n->n.isEditable() && "android:id/title".equals(n.getViewIdResourceName()),
            "System filename editor");
        require("One authoritative user check before showing the system picker", probes() == before+1);
        require("Suggested filename is generic and scoped to this export",
            filename.getText() != null && filename.getText().toString().startsWith("plushlife-"));
        Bundle args = new Bundle();
        args.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE,selectedName);
        require("Set unique test filename through the actual picker", filename.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT,args));
        node(n->n.isEditable() && selectedName.contentEquals(String.valueOf(n.getText())), "Edited filename visible");
        if (cancel) {
            backFromPicker();
            waitJs("document.body.innerText.includes('Save canceled. No export was written.')", "DocumentsUI Back returns cancelled");
            require("Cancel did not begin the post-picker write authorization", probes() == before+1);
        } else {
            click(node(n->"android:id/button1".equals(n.getViewIdResourceName()) && hasText(n,"Save"),
                "Real Android Save button"),"Save the selected document");
            waitJs("document.body.innerText.includes('Saved to the location you chose.')", "Native stream completed for chosen document");
            require("Second authoritative user check after picking a document", probes() == before+2);
        }
    }

    private void inspectAndRemove(String name, boolean json, byte[] expected) throws Exception {
        var result = new AtomicReference<ActivityResult>();
        var elapsed = new CountDownLatch(1);
        ActivityResultLauncher<Intent> chooser = launchReadPicker(result, elapsed);
        try {
            downloads();
            tapSelectedDocument(name);
            boolean returned=elapsed.await(25,TimeUnit.SECONDS);
            require("Read picker callback returned; visible picker controls: "+
                (returned ? "" : pickerDiagnostic(test.getUiAutomation().getRootInActiveWindow())), returned);
            ActivityResult chosen=result.get();
            require("Read picker succeeded", chosen!=null && chosen.getResultCode()==Activity.RESULT_OK && chosen.getData()!=null);
            Intent data=chosen.getData();
            Uri uri=data.getData();
            require("Selected content URI only; no constructed URI or shell file access",
                uri!=null && ContentResolver.SCHEME_CONTENT.equals(uri.getScheme()) && DocumentsContract.isDocumentUri(activity,uri));
            require("Transient read grant returned by the actual picker", (data.getFlags() & Intent.FLAG_GRANT_READ_URI_PERMISSION)!=0);
            ContentResolver resolver=activity.getContentResolver();
            try (Cursor display=resolver.query(uri,new String[]{OpenableColumns.DISPLAY_NAME},null,null,null)) {
                require("Cleanup destination is the uniquely named synthetic doc", display!=null && display.moveToFirst() && name.equals(display.getString(0)));
            }
            byte[] actual;
            try (InputStream stream=resolver.openInputStream(uri)) {
                require("Chosen file opened with its scoped URI grant",stream!=null);
                actual=readBounded(stream,MAX_EXPECTED_BYTES);
            }
            String text=new String(actual,StandardCharsets.UTF_8);
            require("Read actual valid UTF-8 bytes",actual.length>0 && Arrays.equals(actual,text.getBytes(StandardCharsets.UTF_8)));
            if (json) {
                JSONObject copy=new JSONObject(text);
                String exportedAt=copy.getString("exported_at");
                require("Only a fresh, real UTC timestamp can fill the synthetic oracle's variable field",
                    exportedAt.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\\.[0-9]{3}Z")
                    && Math.abs(java.time.Instant.parse(exportedAt).toEpochMilli()-System.currentTimeMillis())<=300_000);
                String oracle;
                try (InputStream manifest=test.getContext().getAssets().open("private-export-expected.json")) {
                    oracle=new String(readBounded(manifest,16_000),StandardCharsets.UTF_8);
                }
                String token="TEST_DYNAMIC_ISO8601";
                require("Known synthetic JSON bytes have exactly one dynamic field",
                    oracle.indexOf(token)>0 && oracle.indexOf(token)==oracle.lastIndexOf(token));
                require("Entire independently selected JSON file matches exact expected UTF-8 bytes",
                    Arrays.equals(actual,oracle.replace(token,exportedAt).getBytes(StandardCharsets.UTF_8)));
                require("Exported owner and exact synced test payload", TEST_OWNER.equals(copy.getJSONObject("export_manifest").getString("owner_id"))
                    && "Synthetic UTF-8 🧸 reflection".equals(copy.getJSONArray("private_reflections").getJSONObject(0).getString("body")));
                JSONObject habits=copy.getJSONObject("on_device_habit_amounts");
                JSONObject logs=habits.getJSONObject("amount_logs");
                require("Read actual Android app-only values", "this Android app, this account".equals(habits.getString("source"))
                    && logs.getJSONObject("2025-03-04").getJSONObject("walk").getDouble("amount")==2.5
                    && logs.getJSONObject("2025-03-05").getJSONObject("walk").has("amount")
                    && logs.getJSONObject("2025-03-05").getJSONObject("walk").isNull("amount"));
                require("No credential field leaked from test API", !text.contains("fixture-never-export")&&!text.contains("not-a-production-token"));
            } else {
                require("Canonical exact CSV bytes from the real device file",Arrays.equals(actual,expected));
            }
            require("Cleanup uses the transient user-granted write scope only", (data.getFlags() & Intent.FLAG_GRANT_WRITE_URI_PERMISSION)!=0);
            require("Delete only the exact validated test output", DocumentsContract.deleteDocument(resolver,uri));
        } finally { test.runOnMainSync(chooser::unregister); }
    }

    private void tapSelectedDocument(String expectedName) throws Exception {
        require("Only tap a uniquely named fixture document",
            expectedName.matches("plushlife-saf-device-[0-9a-f]{8}\\.(json|csv)"));
        AccessibilityNodeInfo row=node(n->hasText(n,expectedName)&&n.isEnabled(),
            "Re-select own visible synthetic file through ACTION_OPEN_DOCUMENT");
        require("Exact file is still visible and enabled in the actual picker",
            row.refresh() && row.isVisibleToUser() && row.isEnabled() && hasText(row,expectedName)
                && isStockDocumentsUi(row));
        AccessibilityNodeInfo active=test.getUiAutomation().getRootInActiveWindow();
        require("Only tap while the visible system DocumentsUI is active", active!=null&&isStockDocumentsUi(active));
        Rect target=new Rect(), viewport=new Rect();
        row.getBoundsInScreen(target);
        active.getBoundsInScreen(viewport);
        require("Target point stays inside the exact filename and the visible system window",
            !target.isEmpty()&&!viewport.isEmpty()&&target.intersect(viewport));
        // First activate the file row itself (rather than a thumbnail/icon area
        // that can select without opening). Restrict this to the visible directory list.
        if (!performStockSectionClick(row,"dir_list")) {
            tapScreen(target.exactCenterX(),target.exactCenterY(),"Open exact synthetic file");
        }
    }

    private void verifyEmptyDownloadsAfterCancel(String cancelled) throws Exception {
        var result = new AtomicReference<ActivityResult>();
        var elapsed = new CountDownLatch(1);
        ActivityResultLauncher<Intent> chooser=launchReadPicker(result,elapsed);
        try {
            downloads();
            // Require the real empty Downloads screen on the disposable runner, rather than
            // treating a missing viewport row or a different folder as proof of no file.
            node(n->hasText(n,"No items") || hasText(n,"No items."),"Actual empty Downloads list after cancel and validated cleanup");
            AccessibilityNodeInfo active=test.getUiAutomation().getRootInActiveWindow();
            require("No cancelled document in the opened test folder", find(active,n->hasText(n,cancelled))==null);
            dismissVerificationOpenPicker(elapsed, result);
        } finally { test.runOnMainSync(chooser::unregister); }
    }

    private void dismissVerificationOpenPicker(CountDownLatch elapsed, AtomicReference<ActivityResult> result) throws Exception {
        var ui=test.getUiAutomation();
        // Back may first traverse a folder or close an overlay in ACTION_OPEN_DOCUMENT.
        // Continue only while the real picker remains the active window; never press
        // Back again on PlushLife and never synthesize an activity result.
        for (int i=0; i<3 && elapsed.getCount()!=0; i++) {
            AccessibilityNodeInfo active=ui.getRootInActiveWindow();
            if (active==null || !isStockDocumentsUi(active) || !active.refresh()) break;
            require("Dismiss verification Open picker normally", ui.performGlobalAction(AccessibilityService.GLOBAL_ACTION_BACK));
            if (elapsed.await(2,TimeUnit.SECONDS)) break;
        }
        boolean delivered=elapsed.await(25,TimeUnit.SECONDS);
        ActivityResult cancelled=result.get();
        require("Verification Open picker cancelled (callback="+delivered+", visible picker controls: "+
            pickerDiagnostic(ui.getRootInActiveWindow())+")",
            delivered && cancelled!=null && cancelled.getResultCode()==Activity.RESULT_CANCELED
                && (cancelled.getData()==null || cancelled.getData().getData()==null));
    }

    private ActivityResultLauncher<Intent> launchReadPicker(AtomicReference<ActivityResult> result, CountDownLatch elapsed) {
        var ref=new AtomicReference<ActivityResultLauncher<Intent>>();
        test.runOnMainSync(()->{
            ActivityResultLauncher<Intent> launcher=((ComponentActivity)activity).getActivityResultRegistry().register(
                "plush-saf-read-"+UUID.randomUUID(),new ActivityResultContracts.StartActivityForResult(),r->{result.set(r);elapsed.countDown();});
            ref.set(launcher);
            // Read the file through a second normal user choice. No direct URI, shell, or retained grant.
            launcher.launch(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*").addCategory(Intent.CATEGORY_OPENABLE)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION));
        });
        return ref.get();
    }

    private void downloads() throws Exception {
        // Android CTS scopes root selection to roots_list, not arbitrary matching text
        // (the title, breadcrumb and filename can all be "Downloads" too).
        var ui=test.getUiAutomation();
        var info=ui.getServiceInfo();
        int before=info.flags;
        try {
            if ((before & android.accessibilityservice.AccessibilityServiceInfo.FLAG_REPORT_VIEW_IDS)==0) {
                info.flags |= android.accessibilityservice.AccessibilityServiceInfo.FLAG_REPORT_VIEW_IDS;
                ui.setServiceInfo(info);
            }
            Predicate<AccessibilityNodeInfo> rootRow=n->isStockDocumentsUi(n) && n.isEnabled()
                && hasText(n,"Downloads") && withinPickerSection(n,"roots_list");
            AccessibilityNodeInfo active=ui.getRootInActiveWindow();
            if (active==null || !isStockDocumentsUi(active) || find(active, rootRow)==null) {
                Predicate<AccessibilityNodeInfo> showRoots=n->isStockDocumentsUi(n) && n.isEnabled()
                    && "Show roots".contentEquals(String.valueOf(n.getContentDescription()))
                    && withinPickerSection(n,"toolbar");
                tapPickerControl(showRoots,"Open the stock roots drawer");
            }
            // Prefer the drawer row's actual activation; a raw tap on a text-only
            // child can instead dismiss the overlay on narrow stock layouts.
            AccessibilityNodeInfo downloads = node(rootRow, "Stock Downloads row");
            if (!performStockSectionClick(downloads, "roots_list")) {
                tapPickerControl(rootRow,"Choose the stock Downloads row");
            }

            long until=SystemClock.uptimeMillis()+20_000L;
            do {
                active=ui.getRootInActiveWindow();
                if (active!=null && isStockDocumentsUi(active) && find(active,rootRow)==null
                    && find(active,n->!n.isEditable() && hasText(n,"Downloads")
                        && (withinPickerSection(n,"toolbar") || withinPickerSection(n,"horizontal_breadcrumb")))!=null)
                    return;
                SystemClock.sleep(150);
            } while (SystemClock.uptimeMillis()<until);
            throw new AssertionError("Downloads not verified after selecting the stock drawer row; visible picker controls: "
                + pickerDiagnostic(active));
        } finally {
            if (info.flags!=before) { info.flags=before; ui.setServiceInfo(info); }
        }
    }

    private static boolean performStockSectionClick(AccessibilityNodeInfo target,String section) {
        for (AccessibilityNodeInfo current=target;
            current!=null && withinPickerSection(current,section);current=current.getParent()) {
            if (!current.refresh() || !current.isVisibleToUser() || !current.isEnabled()) return false;
            String id=current.getViewIdResourceName();
            if (id!=null && id.endsWith(":id/"+section)) return false;
            if (current.isClickable() && current.performAction(AccessibilityNodeInfo.ACTION_CLICK)) return true;
        }
        return false;
    }

    private static String pickerDiagnostic(AccessibilityNodeInfo root) {
        StringBuilder out=new StringBuilder();
        appendPickerDiagnostic(root,out);
        return out.toString();
    }

    private static void appendPickerDiagnostic(AccessibilityNodeInfo node,StringBuilder out) {
        if (node==null || out.length()>1000 || !isStockDocumentsUi(node)) return;
        if (node.isVisibleToUser() && (node.getText()!=null || node.getContentDescription()!=null)) {
            // Never log arbitrary titles or filenames, even on a synthetic runner.
            for (String label : new String[]{"Downloads","Recent","Open","Show roots","Save","No items"}) {
                if (hasText(node,label) || label.contentEquals(String.valueOf(node.getContentDescription()))) {
                    out.append(label).append(':').append(node.getViewIdResourceName()).append(' ');
                }
            }
        }
        for (int i=0;i<node.getChildCount();i++) appendPickerDiagnostic(node.getChild(i),out);
    }

    private static boolean withinPickerSection(AccessibilityNodeInfo n,String section) {
        for (; n!=null && isStockDocumentsUi(n); n=n.getParent()) {
            String id=n.getViewIdResourceName();
            if (("com.android.documentsui:id/"+section).equals(id)
                || ("com.google.android.documentsui:id/"+section).equals(id)) return true;
        }
        return false;
    }

    private void tapPickerControl(Predicate<AccessibilityNodeInfo> match,String label) throws Exception {
        AccessibilityNodeInfo target=node(match,label);
        AccessibilityNodeInfo active=test.getUiAutomation().getRootInActiveWindow();
        require(label+" is still visible in the correct stock system window",
            target.refresh() && target.isVisibleToUser() && match.test(target)
                && active!=null && isStockDocumentsUi(active) && active.getWindowId()==target.getWindowId());
        Rect point=new Rect(), frame=new Rect();
        target.getBoundsInScreen(point); active.getBoundsInScreen(frame);
        require(label+" hit is inside the visible control", !point.isEmpty() && point.intersect(frame));
        tapScreen(point.exactCenterX(),point.exactCenterY(),label);
    }

    private AccessibilityNodeInfo node(Predicate<AccessibilityNodeInfo> predicate,String label) throws Exception {
        long deadline=SystemClock.uptimeMillis()+20_000L;
        do {
            AccessibilityNodeInfo root=test.getUiAutomation().getRootInActiveWindow();
            if (root!=null&&isStockDocumentsUi(root)) {
                AccessibilityNodeInfo found=find(root,predicate);
                if(found!=null)return found;
            }
            SystemClock.sleep(150);
        } while(SystemClock.uptimeMillis()<deadline);
        throw new AssertionError(label+" unavailable in the stock DocumentsUI");
    }

    private static boolean isStockDocumentsUi(AccessibilityNodeInfo n) {
        String pkg=String.valueOf(n.getPackageName());
        return pkg.equals("com.android.documentsui")||pkg.equals("com.google.android.documentsui");
    }

    private static AccessibilityNodeInfo find(AccessibilityNodeInfo root,Predicate<AccessibilityNodeInfo> match) {
        if(root==null)return null;
        if(root.isVisibleToUser() && match.test(root))return root;
        for(int i=0;i<root.getChildCount();i++) {
            AccessibilityNodeInfo child=find(root.getChild(i),match);if(child!=null)return child;
        }
        return null;
    }

    private static boolean hasText(AccessibilityNodeInfo node,String text) {
        return text.equalsIgnoreCase(String.valueOf(node.getText()));
    }

    private static void click(AccessibilityNodeInfo node,String label) {
        for(int i=0;node!=null && i<5;i++,node=node.getParent()){
            if(node.isVisibleToUser() && node.isEnabled() && node.isClickable()
                && node.performAction(AccessibilityNodeInfo.ACTION_CLICK))return;
        }
        throw new AssertionError(label+" accessibility click failed");
    }

    private int probes() throws Exception {
        return Integer.parseInt(eval("window.__plushAndroidSafFixture.authChecks"));
    }

    private void dismissOptionalNotice() throws Exception {
        // Only tap a real dismissal button if the packaged app shows a dialog.
        String close="b=>/^(Close|Got it|Continue|Not now)$/i.test(b.textContent.trim()) || b.getAttribute('aria-label')==='Close'";
        if ("true".equals(eval("!![...document.querySelectorAll('[role=dialog] button')].find("+close+")")))
            tapDom("[role=dialog] button",close,"Dismiss first-launch notice");
    }

    private void clickButton(String predicate,String label) throws Exception {
        tapDom("button",predicate,label);
    }

    private void tapDom(String query,String predicate,String label) throws Exception {
        // JS only discovers the actual unobscured hit point. Never invoke an element's
        // click(), call a React handler, or mutate app state to open the picker.
        // Check browser receipt of a trusted event after the physical touchscreen input.
        String hit="window.__plushAndroidSafFixture.tapInfo("+JSONObject.quote(query)+",("+predicate+"))";
        long till=SystemClock.uptimeMillis()+20_000L;
        String diagnostics="no WebView geometry";
        JSONObject priorHit=null;
        long stableSince=0;
        do {
            String point=eval(hit);
            if (point!=null && point.startsWith("{")) {
                JSONObject p=new JSONObject(point);
                if ("ready".equals(p.optString("phase"))) {
                    // Startup banners, fonts and scroll restoration can shift the
                    // button between the first unobscured sample and native injection.
                    // Sample an unchanged hit point first; never substitute a JS click
                    // or accept a trusted event on a different element.
                    long sampled=SystemClock.uptimeMillis();
                    if (!sameHit(priorHit,p)) stableSince=sampled;
                    priorHit=p;
                    long settleMillis=label.equals("Open Settings")?450L:150L;
                    if (sampled-stableSince<settleMillis) {
                        diagnostics=point;
                        SystemClock.sleep(150);
                        continue;
                    }
                    AtomicReference<float[]> coords=new AtomicReference<>();
                    AtomicReference<String> nativeFrame=new AtomicReference<>();
                    test.runOnMainSync(()->{
                        int[] loc=new int[2], window=new int[2];
                        web.getLocationOnScreen(loc);
                        web.getLocationInWindow(window);
                        Rect visible=new Rect();
                        web.getGlobalVisibleRect(visible);
                        double scale=web.getWidth()/p.optDouble("w");
                        double x=p.optDouble("x")*scale,y=p.optDouble("y")*scale;
                        nativeFrame.set("frame="+web.getWidth()+"x"+web.getHeight()+" screenOrigin="+Arrays.toString(loc)
                            +" windowOrigin="+Arrays.toString(window)+" visibleRect="+visible.toShortString()
                            +" focused="+web.hasWindowFocus()+" shown="+web.isShown()+" widthScale="+scale
                            +" deviceScaleHint="+p.optDouble("scale")*p.optDouble("devicePixelRatio"));
                        if (Double.isFinite(scale)&&scale>0&&x>=0&&y>=0&&x<web.getWidth()&&y<web.getHeight()
                            && web.isShown()&&web.hasWindowFocus()) {
                            coords.set(new float[]{loc[0]+(float)x,loc[1]+(float)y});
                        }
                    });
                    float[] pos=coords.get();
                    if (pos==null) {priorHit=null;diagnostics=nativeFrame.get();SystemClock.sleep(150);continue;}
                    try {
                        tapScreen(pos[0],pos[1],label);
                        waitJs("window.__plushAndroidSafFixture.tapReceipt && window.__plushAndroidSafFixture.tapReceipt.clicked===true",
                            label+" received a trusted touchscreen click");
                    } catch (Exception | AssertionError failure) {
                        android.util.Log.i("PlushLifeTestExport", label+" native "+nativeFrame.get()+" injected="+Arrays.toString(pos)
                            +" observedHit="+point+" receipt="+eval("window.__plushAndroidSafFixture.tapDiagnostics()"));
                        throw failure;
                    }
                    // The 35/36 comparison uses exactly the same selectors/coordinates
                    // until there is native evidence justifying a transform change.
                    if (label.equals("Open Settings")) {
                        android.util.Log.i("PlushLifeTestExport", label+" native "+nativeFrame.get()+" injected="+Arrays.toString(pos)
                            +" observedHit="+point+" receipt="+eval("window.__plushAndroidSafFixture.tapDiagnostics()"));
                    }
                    return;
                }
                // Only synthetic boolean/phase metadata, never DOM contents or account data.
                diagnostics=point;
            }
            priorHit=null;
            SystemClock.sleep(150);
        } while (SystemClock.uptimeMillis()<till);
        throw new AssertionError(label+" not available as a stable, unobscured app control: "+diagnostics);
    }

    private static boolean sameHit(JSONObject previous, JSONObject current) {
        if (previous==null) return false;
        for (String key : new String[]{"x","y","w","h","visualLeft","visualTop","scale","devicePixelRatio"}) {
            if (!(Math.abs(previous.optDouble(key)-current.optDouble(key))<0.5)) return false;
        }
        return true;
    }

    private void tapScreen(float x,float y,String label) {
        long time=SystemClock.uptimeMillis();
        MotionEvent down=MotionEvent.obtain(time,time,MotionEvent.ACTION_DOWN,x,y,0);
        down.setSource(InputDevice.SOURCE_TOUCHSCREEN);
        try {require(label+" real touchscreen down",test.getUiAutomation().injectInputEvent(down,true));}
        finally {down.recycle();}
        SystemClock.sleep(60);
        MotionEvent up=MotionEvent.obtain(time,SystemClock.uptimeMillis(),MotionEvent.ACTION_UP,x,y,0);
        up.setSource(InputDevice.SOURCE_TOUCHSCREEN);
        try {require(label+" real touchscreen up",test.getUiAutomation().injectInputEvent(up,true));}
        finally {up.recycle();}
    }

    private void backFromPicker() {
        require("Tap system Back, not a fake Activity result",test.getUiAutomation().performGlobalAction(AccessibilityService.GLOBAL_ACTION_BACK));
        SystemClock.sleep(350);
        AccessibilityNodeInfo root=test.getUiAutomation().getRootInActiveWindow();
        if (root!=null && String.valueOf(root.getPackageName()).endsWith(".documentsui")
            && find(root,n->"android:id/button1".equals(n.getViewIdResourceName()) && hasText(n,"Save"))!=null) {
            // On builds that opened the IME, the first Back dismisses the keyboard.
            require("Dismiss the remaining Save As sheet with normal Back",test.getUiAutomation().performGlobalAction(AccessibilityService.GLOBAL_ACTION_BACK));
        }
    }

    private static boolean local(Uri url) {
        return url!=null && "https".equals(url.getScheme()) && "localhost".equals(url.getHost())
            && (url.getPort()==-1 || url.getPort()==443);
    }

    private static WebView findWebView(View v) {
        if(v instanceof WebView) return (WebView)v;
        if(v instanceof ViewGroup) {
            ViewGroup group=(ViewGroup)v;
            for(int i=0;i<group.getChildCount();i++){
                WebView result=findWebView(group.getChildAt(i));if(result!=null)return result;
            }
        }
        return null;
    }

    private void waitJs(String source,String label) throws Exception {
        long till=SystemClock.uptimeMillis()+20_000L;
        do {if("true".equals(eval(source)))return;SystemClock.sleep(125);} while(SystemClock.uptimeMillis()<till);
        throw new AssertionError(label);
    }

    private String eval(String source) throws Exception {
        var value=new AtomicReference<String>();
        var done=new CountDownLatch(1);
        test.runOnMainSync(()->web.evaluateJavascript(source,r->{value.set(r);done.countDown();}));
        require("Packaged WebView responded",done.await(10,TimeUnit.SECONDS));
        return value.get();
    }

    private static byte[] readBounded(InputStream in,int max) throws Exception {
        var out=new ByteArrayOutputStream();
        byte[] buffer=new byte[4096];
        for(int n;(n=in.read(buffer))!=-1;){
            require("Read only a bounded selected document",out.size()+n<=max);
            out.write(buffer,0,n);
        }
        return out.toByteArray();
    }

    private static void require(String message,boolean value) {
        if(!value)throw new AssertionError(message);
    }
}
