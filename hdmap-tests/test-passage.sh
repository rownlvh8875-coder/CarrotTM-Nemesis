#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")/.."
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
if command -v javac >/dev/null; then compiler=(javac); else compiler=(java -m jdk.compiler/com.sun.tools.javac.Main); fi
src=app/src/main/java/kr/carrot/tmwidget
"${compiler[@]}" -source 8 -target 8 -Xlint:-options -d "$out" \
    "$src"/{HdLaneOverlay,HdLaneTile,HdLaneStyle,HdLaneMatch,HdLaneDiagnostics,DriveLog,DriveCapture,RoadFrame,RadarTargets,LaneStability,NavInfo,Scenery,SceneryProjector}.java \
    hdmap-tests/HdLanePassageTest.java
java -cp "$out" kr.carrot.tmwidget.HdLanePassageTest
