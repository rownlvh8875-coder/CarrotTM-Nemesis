#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
# Android's actual KitKat JsonReader implementation, used only for desktop regressions.
runtime=${MAP_ANDROID_TEST_JAR:-$out/android-all.jar}
if [[ ! -f "$runtime" ]]; then
  curl -fsSL https://repo.maven.apache.org/maven2/org/robolectric/android-all/4.4_r1-robolectric-r2/android-all-4.4_r1-robolectric-r2.jar -o "$runtime"
fi
printf '%s  %s\n' 5c68ab0a11d6f46e303505e75da62215f45b6a46ff7877441a31d527899359f9 "$runtime" | sha256sum -c -
if command -v javac >/dev/null; then compiler=(javac); else compiler=(java -m jdk.compiler/com.sun.tools.javac.Main); fi
src=app/src/main/java/kr/carrot/tmwidget
cp="$runtime"; for dep in app/libs/*.jar; do cp="$cp:$dep"; done
"${compiler[@]}" -source 8 -target 8 -Xlint:-options -classpath "$cp" -d "$out" "$src"/../maplink/*.java "$src"/{CacheFootprint,Scenery,SceneryProjector,MapTileIO,SceneryStore,SceneryWindow,DrivingTileCache,DrivingScenery,SceneryFiles,NavInfo,MapHttp,ParkedRefreshGate}.java phone/src/main/java/kr/carrot/mapshare/MapRelay.java map-io-tests/{MapIOTest,ParkedRefreshTest,DrivingSceneryTest,DrivingCacheTest,MapRelayTest,CacheFootprintTest}.java
java -cp "$out:$cp" kr.carrot.tmwidget.MapIOTest "$out" "$@"
java -cp "$out:$cp" kr.carrot.tmwidget.ParkedRefreshTest
java -cp "$out:$cp" kr.carrot.tmwidget.DrivingSceneryTest
java -cp "$out:$cp" kr.carrot.tmwidget.DrivingCacheTest "$out"
java -cp "$out:$cp" kr.carrot.mapshare.MapRelayTest
java -cp "$out:$cp" kr.carrot.tmwidget.CacheFootprintTest "$out"
python3 map-io-tests/test-downloader.py
