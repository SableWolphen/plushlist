#!/usr/bin/env bash
# Run after the existing optimized Android smoke/layout suite installs its two APKs.
# Test-only: normal picker interactions and a second transient SAF file grant.
set -euo pipefail
api="${1:?pass the API number of the disposable Android emulator}"
case "$api" in 29|35|36) ;; *) echo "Unsupported test API: $api" >&2; exit 2 ;; esac
actual="$(adb -e shell getprop ro.build.version.sdk | tr -d '\r\n')"
test "$actual" = "$api" || { echo "Incorrect emulator API: $actual" >&2; exit 1; }
hardware="$(adb -e shell getprop ro.hardware | tr -d '\r\n')"
case "$hardware" in ranchu|goldfish) ;; *) echo "Refusing to run on a non-stock emulator" >&2; exit 1 ;; esac
adb -e shell pm path com.PlushLife | grep -q '^package:'
adb -e shell pm path com.PlushLife.test | grep -q '^package:'
evidence="android/app/build/outputs/smoke/api-$api-export"
mkdir -p "$evidence"
adb -e shell am instrument -w -e plushlifeCase android-export \
  com.PlushLife.test/com.PlushLife.EdgeToEdgeInstrumentation | tee "$evidence/instrumentation.txt"
grep -F 'OK (1 test): real DocumentsUI save, selected-grant byte read-back, cleanup and cancel' "$evidence/instrumentation.txt"
grep -F 'INSTRUMENTATION_CODE: -1' "$evidence/instrumentation.txt"
