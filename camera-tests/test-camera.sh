#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
src=app/src/main/java/kr/carrot/tmwidget
mode=${1:-}
if [ "$#" = 2 ] && [ "$1" = --measure ]; then
    rev=$(git rev-parse --verify --end-of-options "$2^{commit}")
    git archive "$rev" "$src" | tar -x -C "$out"
    src=$out/$src
elif [ "$#" != 0 ]; then
    echo "Usage: $0 [--measure git-revision]" >&2
    exit 2
fi
# Measure the mesh predicate actually passed to the renderer by both activities.
# The original revision and the fixed revision use different predicates.
mesh_selector() {
    sed -n 's/.*renderer\.setCameraInMotion(camera\.\([a-zA-Z0-9_]*\)());/\1/p' "$1"
}
fullscreen=$(mesh_selector "$src/OrbitActivity.java")
preview=$(mesh_selector "$src/MainActivity.java")
if [ -z "$fullscreen" ] || [ "$fullscreen" != "$preview" ]; then
    echo "Cannot identify a shared camera mesh selector in the fullscreen view and preview" >&2
    exit 1
fi
cat >"$out/CameraMeshChoice.java" <<JAVA
package kr.carrot.tmwidget;
final class CameraMeshChoice {
    static boolean reduced(AutoCamera camera) { return camera.$fullscreen(); }
}
JAVA
if command -v javac >/dev/null; then set -- javac
else set -- java -m jdk.compiler/com.sun.tools.javac.Main; fi
"$@" -encoding UTF-8 -source 8 -target 8 -Xlint:-options -d "$out" "$src/AutoCamera.java" \
    "$src/GuidanceDisplay.java" "$src/NavInfo.java" "$src/RoadFrame.java" "$src/RadarTargets.java" \
    "$src/Scenery.java" "$src/SceneryProjector.java" "$src/EgoBodyMotion.java" "$src/LaneEstimator.java" "$src/SimFrames.java" "$out/CameraMeshChoice.java" \
    camera-tests/AutoCameraTest.java camera-tests/CameraCruiseTest.java
if [ "$mode" = --measure ]; then
    java -cp "$out" kr.carrot.tmwidget.CameraCruiseTest --measure
else
    java -cp "$out" kr.carrot.tmwidget.AutoCameraTest
    java -cp "$out" kr.carrot.tmwidget.CameraCruiseTest
fi
