#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
runtime=${MAP_ANDROID_TEST_JAR:-$out/android-all.jar}
if [[ ! -f "$runtime" ]]; then
  curl -fsSL https://repo.maven.apache.org/maven2/org/robolectric/android-all/4.4_r1-robolectric-r2/android-all-4.4_r1-robolectric-r2.jar -o "$runtime"
fi
printf '%s  %s\n' 5c68ab0a11d6f46e303505e75da62215f45b6a46ff7877441a31d527899359f9 "$runtime" | sha256sum -c -
if command -v javac >/dev/null; then compiler=(javac); else compiler=(java -m jdk.compiler/com.sun.tools.javac.Main); fi
src=app/src/main/java/kr/carrot/tmwidget
"${compiler[@]}" -source 8 -target 8 -Xlint:-options -classpath "$runtime" -sourcepath app/src/main/java -d "$out" \
    "$src"/{DriveCapture,DriveLog,DriveLogPrivacy,RecordingRedactor,BridgeStatusRedactor,BridgeStatus,BridgeAddress,CompactSurvey,CompactParser,CompactNavigation,CarrotManNav,RadarTargets,NavInfo,RoadFrame,Scenery,SceneryProjector}.java \
    tools/ReplayCsv.java privacy-tests/RecordingRedactorTest.java
java -cp "$out:$runtime" kr.carrot.tmwidget.RecordingRedactorTest privacy-tests/encoder-fixtures.txt "$out" privacy-tests/grt-1.3.7.json
