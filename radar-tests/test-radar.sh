#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
src=app/src/main/java/kr/carrot/tmwidget
if command -v javac >/dev/null; then set -- javac
else set -- java -m jdk.compiler/com.sun.tools.javac.Main; fi
"$@" -source 8 -target 8 -Xlint:-options -d "$out" "$src/NavInfo.java" "$src/Scenery.java" \
    "$src/SceneryProjector.java" "$src/RoadFrame.java" "$src/RadarTargets.java" "$src/MotionFilter.java" \
    "$src/SimFrames.java" "$src/CompactSurvey.java" "$src/CompactParser.java" "$src/CompactNavigation.java" "$src/CarrotManNav.java" \
    "$src/LaneEstimator.java" "$src/RoadsideTarget.java" radar-tests/RoadsideTargetTest.java radar-tests/RadarTargetsTest.java
java -cp "$out" kr.carrot.tmwidget.RadarTargetsTest
java -cp "$out" kr.carrot.tmwidget.RoadsideTargetTest
