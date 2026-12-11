// Sends a short note when a sign-in fails: which step failed and the error code.
// It never sends an email address, password, code or token.
(function () {
  var endpoint = "https://pvitdhixycegmcovapyh.supabase.co/rest/v1/rpc/report_sign_in_failure";
  var key = "sb_publishable_SScDCEHovc68ITiEUu6lCg_mHPe2oaI";
  var sent = {};
  function platform() {
    try { return window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform() ? "android" : "web"; }
    catch (_error) { return "web"; }
  }
  function codeOf(error) {
    if (!error) return "unknown";
    if (typeof error === "string") return error;
    return String(error.code || error.error_code || error.status || error.name || "unknown");
  }
  function report(stage, error) {
    var code = codeOf(error).replace(/[^A-Za-z0-9_.:-]/g, "").slice(0, 80) || "unknown";
    var once = stage + ":" + code;
    if (sent[once]) return;
    sent[once] = true;
    try {
      fetch(endpoint, {
        method: "POST",
        headers: { apikey: key, "Content-Type": "application/json" },
        body: JSON.stringify({ p_stage: stage, p_code: code, p_platform: platform() }),
        keepalive: true
      }).catch(function () {});
    } catch (_error) {}
  }
  window.plushlifeReportSignInTrouble = report;
  try {
    var hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    var query = new URLSearchParams(window.location.search);
    var returned = hash.get("error_code") || query.get("error_code") || (hash.get("error_description") || query.get("error_description") ? (hash.get("error") || query.get("error")) : null);
    if (returned) report("provider_return", returned);
  } catch (_error) {}
})();
