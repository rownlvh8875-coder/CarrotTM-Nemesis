#!/usr/bin/env bash
# Run real KitKat graphics in a temporary process without installing or replacing an app.
set -euo pipefail
cd "$(dirname "$0")/.."
sdk=${ANDROID_SDK_ROOT:-${ANDROID_HOME:?Set ANDROID_SDK_ROOT to an Android SDK}}
api="$sdk/platforms/android-19/android.jar"
adb="$sdk/platform-tools/adb"
out=$(mktemp -d)
remote="/data/local/tmp/tm-cache-${out##*.}"
trap 'rm -rf "$out"' EXIT
mkdir "$out/classes"
if command -v javac >/dev/null; then compiler=(javac); else compiler=(java -m jdk.compiler/com.sun.tools.javac.Main); fi
mapfile -t sources < <(find app/src/main/java -name '*.java')
libs=(app/libs/*.jar)
cp=$(IFS=:; echo "${libs[*]}")
"${compiler[@]}" -encoding UTF-8 -source 8 -target 8 -Xlint:-options -bootclasspath "$api" -classpath "$cp" \
    -d "$out/classes" "${sources[@]}" performance-tests/RenderCacheAndroidTest.java
(cd "$out/classes" && zip -qr "$out/code.jar" .)
"$sdk/build-tools/35.0.0/d8" --release --min-api 19 --lib "$api" --output "$out/test.jar" "$out/code.jar" "${libs[@]}"
"$adb" shell mkdir -p "$remote/dalvik-cache"
trap '"$adb" shell rm -r "$remote" >/dev/null || true; rm -rf "$out"' EXIT
"$adb" push "$out/test.jar" "$remote/test.jar" >/dev/null
"$adb" shell "ANDROID_DATA=$remote CLASSPATH=$remote/test.jar app_process /system/bin kr.carrot.tmwidget.RenderCacheAndroidTest $remote" | tee "$out/result"
grep -q '^PASS KitKat bitmap' "$out/result"
