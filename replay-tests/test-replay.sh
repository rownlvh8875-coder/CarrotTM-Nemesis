#!/usr/bin/env bash
set -euo pipefail
root=$(cd -- "$(dirname -- "$0")/.." && pwd)
build=$(mktemp -d)
trap 'rm -rf -- "$build"' EXIT
source "$root/tools/replay-jdk.sh"
compile_replay "$build" "$root/tools/ReplayCsv.java" "$root/replay-tests/ReplayTest.java"
PYTHONDONTWRITEBYTECODE=1 PYTHONPATH="$root/live-tests" python3 - "$build/route.bin" <<'PY'
from pathlib import Path
from sys import argv
from nav_fixture import nav_record
Path(argv[1]).write_bytes(nav_record())
PY
java -cp "$build:$json" kr.carrot.tmwidget.ReplayTest "$root" "$build"
