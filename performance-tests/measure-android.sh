#!/usr/bin/env bash
# Run the same paired collector benchmark in an API 19 VM without installing an app.
set -euo pipefail
cd "$(dirname "$0")/.."
sdk=${ANDROID_SDK_ROOT:-${ANDROID_HOME:?Set ANDROID_SDK_ROOT to an Android SDK}}
api=$sdk/platforms/android-19/android.jar
adb=$sdk/platform-tools/adb
src=app/src/main/java/kr/carrot/tmwidget
out=$(mktemp -d)
remote=/data/local/tmp/tm-render-measure-${out##*.}
trap '"$adb" shell rm -r "$remote" >/dev/null || true; rm -rf "$out"' EXIT
mkdir "$out/classes"
if command -v javac >/dev/null; then compiler=(javac)
else compiler=(java -m jdk.compiler/com.sun.tools.javac.Main); fi
"${compiler[@]}" -encoding UTF-8 -source 8 -target 8 -Xlint:-options -bootclasspath "$api" -d "$out/classes" \
    "$src/RenderPerformance.java" "$src/RenderDiagnostics.java" "$src/DriveCapture.java" "$src/DriveLog.java" performance-tests/RenderPerformanceBenchmark.java
(cd "$out/classes" && zip -qr "$out/classes.jar" .)
"$sdk/build-tools/35.0.0/d8" --release --min-api 19 --lib "$api" --output "$out/perf.jar" "$out/classes.jar"
"$adb" shell mkdir -p "$remote/dalvik-cache"
"$adb" push "$out/perf.jar" "$remote/perf.jar" >/dev/null
"$adb" shell getprop ro.build.version.sdk
"$adb" shell getprop ro.product.cpu.abi
# ADB shell protocol on KitKat does not relay command exit status. Check the explicit success marker.
"$adb" shell "ANDROID_DATA=$remote dalvikvm -cp $remote/perf.jar kr.carrot.tmwidget.RenderPerformanceBenchmark 6000 && echo PERFORMANCE_BENCHMARK_PASS" | tee "$out/results"
grep -q '^PERFORMANCE_BENCHMARK_PASS' "$out/results"
