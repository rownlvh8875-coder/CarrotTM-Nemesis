#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
if command -v javac >/dev/null; then set -- javac
else set -- java -m jdk.compiler/com.sun.tools.javac.Main; fi
src=app/src/main/java/kr/carrot/tmwidget
"$@" -source 8 -target 8 -Xlint:-options -d "$out" "$src/NavInfo.java" "$src/Scenery.java" "$src/SceneryProjector.java" "$src/RoadFrame.java" "$src/RadarTargets.java" "$src/LaneEstimator.java" "$src/GuidanceDisplay.java" "$src/AdjacentLaneCue.java" "$src/SimFrames.java" lane-tests/LaneEstimatorTest.java lane-tests/AdjacentLaneCueTest.java
java -cp "$out" kr.carrot.tmwidget.LaneEstimatorTest
java -cp "$out" kr.carrot.tmwidget.AdjacentLaneCueTest
