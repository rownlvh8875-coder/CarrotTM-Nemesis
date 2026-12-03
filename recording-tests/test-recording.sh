#!/usr/bin/env bash
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
src="$root/app/src/main/java/kr/carrot/tmwidget"
temp=$(mktemp -d)
trap 'rm -rf -- "$temp"' EXIT
if command -v javac >/dev/null; then compiler=(javac)
else compiler=(java -m jdk.compiler/com.sun.tools.javac.Main); fi
"${compiler[@]}" -encoding UTF-8 -source 8 -target 8 -Xlint:-options -d "$temp" \
    "$src"/{DriveLog,DriveCapture,DriveInbox,DriveRing,DriveSaved,StockPositionClock,TunnelSignalDiagnostics}.java "$root"/recording-tests/{DriveRecordingTest,TunnelSignalTest}.java
java -cp "$temp" kr.carrot.tmwidget.DriveRecordingTest "$temp"
java -cp "$temp" kr.carrot.tmwidget.TunnelSignalTest
