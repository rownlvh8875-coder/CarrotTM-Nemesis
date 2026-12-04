#!/usr/bin/env bash
# Args: a captured trial ring or synthetic fixture .tmr, and the converted hdlanes directory.
set -euo pipefail
root=$(cd -- "$(dirname -- "$0")/.." && pwd)
classes=$(mktemp -d)
trap 'rm -rf -- "$classes"' EXIT
case $# in
  0)
    recording="$classes/synthetic.tmr"
    gzip -dc -- "$root/replay-tests/fixtures/hd-lane-synthetic.tmr.gz" > "$recording"
    tiles="$root/app/src/main/assets/hdlanes"
    ;;
  2) recording=$1; tiles=$2 ;;
  *) echo 'Usage: test-hd-drive.sh [RECORDING TILE_DIRECTORY]' >&2; exit 2 ;;
esac
source "$root/tools/replay-jdk.sh"
compile_replay "$classes" "$root/replay-tests/HdLaneReplayTest.java"
java -cp "$classes:$json" kr.carrot.tmwidget.HdLaneReplayTest "$recording" "$tiles"
