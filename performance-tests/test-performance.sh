#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
src=app/src/main/java/kr/carrot/tmwidget
if command -v javac >/dev/null; then compiler=javac
else compiler='java -m jdk.compiler/com.sun.tools.javac.Main'; fi
$compiler -encoding UTF-8 -source 8 -target 8 -Xlint:-options -d "$out" \
    "$src/RenderPerformance.java" "$src/RenderDiagnostics.java" "$src/DriveCapture.java" "$src/DriveLog.java" \
    performance-tests/RenderPerformanceTest.java performance-tests/RenderPerformanceBenchmark.java
java -cp "$out" kr.carrot.tmwidget.RenderPerformanceTest
if [ "${1:-}" = --measure ]; then java -cp "$out" kr.carrot.tmwidget.RenderPerformanceBenchmark; fi
