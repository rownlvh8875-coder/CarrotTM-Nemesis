#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
src=app/src/main/java/kr/carrot/tmwidget
if command -v javac >/dev/null; then set -- javac
else set -- java -m jdk.compiler/com.sun.tools.javac.Main; fi
"$@" -encoding UTF-8 -source 8 -target 8 -Xlint:-options -d "$out" "$src/AutoCamera.java" \
    "$src/GuidanceDisplay.java" "$src/NavInfo.java" "$src/RoadFrame.java" "$src/RadarTargets.java" \
    "$src/Scenery.java" "$src/SceneryProjector.java" "$src/SimFrames.java" camera-tests/AutoCameraTest.java
java -cp "$out" kr.carrot.tmwidget.AutoCameraTest
