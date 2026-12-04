#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
if command -v javac >/dev/null; then set -- javac
else set -- java -m jdk.compiler/com.sun.tools.javac.Main; fi
src=app/src/main/java/kr/carrot/tmwidget
"$@" -source 8 -target 8 -Xlint:-options -d "$out" \
    "$src/HdLaneTile.java" "$src/HdLaneStyle.java" "$src/HdLaneMatch.java" hdmap-tests/HdLaneMatchTest.java
java -cp "$out" kr.carrot.tmwidget.HdLaneMatchTest
