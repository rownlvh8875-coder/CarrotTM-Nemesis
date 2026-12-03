#!/usr/bin/env bash
set -euo pipefail
root=$(cd -- "$(dirname -- "$0")/.." && pwd)
if [[ $# != 1 ]]; then
  echo 'Usage: tools/replay-csv.sh <segment.tmr | saved-session-directory>' >&2
  exit 2
fi
build=$(mktemp -d)
trap 'rm -rf -- "$build"' EXIT
source "$root/tools/replay-jdk.sh"
compile_replay "$build" "$root/tools/ReplayCsv.java"
java -cp "$build:$json" kr.carrot.tmwidget.ReplayCsv "$1"
