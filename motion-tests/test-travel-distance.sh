#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
out=$(mktemp -d)
trap 'rm -rf -- "$out"' EXIT
if command -v javac >/dev/null; then cc=(javac); else cc=(java -m jdk.compiler/com.sun.tools.javac.Main); fi
"${cc[@]}" -encoding UTF-8 -sourcepath app/src/main/java -d "$out" motion-tests/TravelDistanceTest.java
java -cp "$out" kr.carrot.tmwidget.TravelDistanceTest
