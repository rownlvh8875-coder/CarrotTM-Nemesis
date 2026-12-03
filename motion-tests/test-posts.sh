#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
if command -v javac >/dev/null; then set -- javac
else set -- java -m jdk.compiler/com.sun.tools.javac.Main; fi
"$@" -source 8 -target 8 -Xlint:-options -sourcepath app/src/main/java -d "$out" motion-tests/ReflectorPostsTest.java
java -cp "$out" kr.carrot.tmwidget.ReflectorPostsTest
