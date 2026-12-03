#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
src=app/src/main/java/kr/carrot/tmwidget
if command -v javac >/dev/null; then set -- javac
else set -- java -m jdk.compiler/com.sun.tools.javac.Main; fi
"$@" -encoding UTF-8 -source 8 -target 8 -Xlint:-options -d "$out" "$src/NavInfo.java" "$src/Scenery.java" \
    "$src/SceneryProjector.java" "$src/RadarTargets.java" "$src/LaneEstimator.java" "$src/RoadFrame.java" "$src/LaneStability.java" lane-tests/LaneStabilityTest.java
java -cp "$out" kr.carrot.tmwidget.LaneStabilityTest
