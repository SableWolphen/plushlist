# Only -PplushlifeSmokeTest uses these test linkage rules. The separate test APK
# calls AndroidX APIs by their original names; retain those entry points in the
# optimized app under test without weakening shrinking in the Play build.
-keep class androidx.webkit.WebViewFeature {
    public static boolean isFeatureSupported(java.lang.String);
}
-keep,includedescriptorclasses class androidx.webkit.WebViewCompat {
    public static androidx.webkit.ScriptHandler addDocumentStartJavaScript(android.webkit.WebView,java.lang.String,java.util.Set);
}
-keep interface androidx.webkit.ScriptHandler {
    public void remove();
}

-keep,includedescriptorclasses class androidx.activity.ComponentActivity {
    public androidx.activity.result.ActivityResultRegistry getActivityResultRegistry();
}
-keep,includedescriptorclasses class androidx.activity.result.ActivityResultRegistry {
    public androidx.activity.result.ActivityResultLauncher register(java.lang.String,androidx.activity.result.contract.ActivityResultContract,androidx.activity.result.ActivityResultCallback);
}
-keep class androidx.activity.result.ActivityResultLauncher {
    public void launch(java.lang.Object);
    public void unregister();
}
-keep interface androidx.activity.result.ActivityResultCallback {
    public void onActivityResult(java.lang.Object);
}
-keep class androidx.activity.result.ActivityResult {
    public int getResultCode();
    public android.content.Intent getData();
}
-keep class androidx.activity.result.contract.ActivityResultContracts$StartActivityForResult {
    public <init>();
}
