#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
if command -v javac >/dev/null; then set -- javac
else set -- java -m jdk.compiler/com.sun.tools.javac.Main; fi
src=app/src/main/java/kr/carrot/tmwidget
"$@" -source 8 -target 8 -Xlint:-options -d "$out" "$src/NavInfo.java" "$src/RoadFrame.java" "$src/RadarTargets.java" "$src/SimFrames.java" "$src/Scenery.java" "$src/SceneryProjector.java" "$src/SimScenery.java" "$src/VisualFade.java" "$src/SceneryFades.java" scenery-tests/SceneryGeometryTest.java
java -cp "$out" kr.carrot.tmwidget.SceneryGeometryTest
"$@" -source 8 -target 8 -Xlint:-options -d "$out" "$src/SceneTheme.java" scenery-tests/SceneThemeTest.java
java -cp "$out" kr.carrot.tmwidget.SceneThemeTest
"$@" -source 8 -target 8 -Xlint:-options -cp "$out" -d "$out" "$src/PassageDisplay.java" "$src/LaneEstimator.java" "$src/RoadsideTarget.java" scenery-tests/PassageDisplayTest.java
java -cp "$out" kr.carrot.tmwidget.PassageDisplayTest
