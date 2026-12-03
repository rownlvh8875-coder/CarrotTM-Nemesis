#!/usr/bin/env bash
set -euo pipefail

root=$(cd -- "$(dirname -- "$0")/.." && pwd)
sdk=${ANDROID_SDK_ROOT:-${ANDROID_HOME:-}}
api="${sdk:?Set ANDROID_SDK_ROOT to the Android SDK}/platforms/android-19/android.jar"
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT

# Android's org.json implementation for JVM-only tests. The APK uses the system library.
json=${TEST_ANDROID_JSON_JAR:-$scratch/android-json.jar}
if [[ ! -f "$json" ]]; then
  curl -fsSL -o "$json" https://repo.maven.apache.org/maven2/com/vaadin/external/google/android-json/0.0.20131108.vaadin1/android-json-0.0.20131108.vaadin1.jar
fi
printf '%s  %s\n' dfb7bae2f404cfe0b72b4d23944698cb716b7665171812a0a4d0f5926c0fac79 "$json" | sha256sum -c -

if command -v javac >/dev/null; then compiler=(javac)
else compiler=(java -m jdk.compiler/com.sun.tools.javac.Main); fi
source_dir="$root/app/src/main/java/kr/carrot/tmwidget"
"${compiler[@]}" -source 8 -target 8 -Xlint:-options -bootclasspath "$api" -d "$scratch" \
    "$source_dir/NavInfo.java" "$source_dir/DriveLog.java" "$source_dir/DriveCapture.java" "$source_dir/BridgeStatus.java" "$source_dir/BridgeAddress.java" "$source_dir/StockPositionClock.java"
"${compiler[@]}" -cp "$scratch:$json:$api" -d "$scratch" "$root/bridge-tests/BridgeAddressTest.java"
java -cp "$scratch:$json:$api" kr.carrot.tmwidget.BridgeAddressTest
