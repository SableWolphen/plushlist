#!/usr/bin/env bash
# Run after the existing optimized Android smoke/layout suite installs its two APKs.
# Verify the unmodified old WebView fallback separately from real Save As and
# scoped DocumentsUI file read-back on the newer stock emulators.
set -euo pipefail
api="${1:?pass the API number of the disposable Android emulator}"
case "$api" in
  30)
    scenario=android-export-at-minimum
    expected='OK (1 test): private export behavior verified on stock API 30 WebView'
    ;;
  35|36)
    scenario=android-export
    expected='OK (1 test): real DocumentsUI save, selected-grant byte read-back, cleanup and cancel'
    ;;
  *) echo "Unsupported test API: $api" >&2; exit 2 ;;
esac
actual="$(adb -e shell getprop ro.build.version.sdk | tr -d '\r\n')"
test "$actual" = "$api" || { echo "Incorrect emulator API: $actual" >&2; exit 1; }
hardware="$(adb -e shell getprop ro.hardware | tr -d '\r\n')"
case "$hardware" in ranchu|goldfish) ;; *) echo "Refusing to run on a non-stock emulator" >&2; exit 1 ;; esac
adb -e shell pm path com.PlushLife | grep -q '^package:'
adb -e shell pm path com.PlushLife.test | grep -q '^package:'
evidence="android/app/build/outputs/smoke/api-$api-$scenario"
mkdir -p "$evidence"
echo "Required export gate on Android API $api: $scenario"
adb -e shell am instrument -r -w -e plushlifeCase "$scenario" \
  com.PlushLife.test/com.PlushLife.EdgeToEdgeInstrumentation | tr -d '\r' | tee "$evidence/instrumentation.txt"
# Only the test runner's synthetic runtime marker, not the app or SAF logs.
adb -e logcat -d -s PlushLifeTestExport:I '*:S' | tee "$evidence/webview.txt"
runtime="$(grep -F "API $api WebView " "$evidence/webview.txt")"
if test "$api" = 30; then
  grep -E 'test=(stock-fallback|actual-save)$' <<< "$runtime"
else
  grep -F 'test=actual-save' <<< "$runtime"
fi
grep -F "$expected" "$evidence/instrumentation.txt"
grep -Fx 'INSTRUMENTATION_CODE: -1' "$evidence/instrumentation.txt"
