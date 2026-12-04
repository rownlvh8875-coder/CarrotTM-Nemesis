#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
if command -v javac >/dev/null; then compiler=(javac); else compiler=(java -m jdk.compiler/com.sun.tools.javac.Main); fi
"${compiler[@]}" -encoding UTF-8 -source 8 -target 8 -Xlint:-options -d "$tmp" \
    app/src/main/java/kr/carrot/tmwidget/HdLaneTile.java hdmap-tests/HdLaneProjectionTest.java
java -cp "$tmp" kr.carrot.tmwidget.HdLaneProjectionTest "${1:-app/src/main/assets/hdlanes}" hdmap-tests/B2218B105001-wgs84.csv
