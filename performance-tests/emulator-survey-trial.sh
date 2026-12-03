#!/usr/bin/env bash
# Run on a disposable KitKat AVD. Each trial clears this app's data on the selected emulator.
set -euo pipefail
if [[ $# -lt 3 || $# -gt 4 ]]; then
  echo "Usage: ANDROID_SERIAL=emulator-N $0 APK PINNED_ENCODER.py OUTPUT_DIRECTORY [--candidate]" >&2
  exit 2
fi
apk=$(realpath "$1")
encoder=$(realpath "$2")
out=$(realpath -m "$3")
shift 3
if [[ $# -gt 0 && $1 != --candidate ]]; then exit 2; fi
if [[ -e "$out" ]]; then echo "Output directory already exists: $out" >&2; exit 1; fi
: "${ANDROID_SERIAL:?Select the disposable emulator running the trial}"
adb_bin="${ANDROID_SDK_ROOT:?Set ANDROID_SDK_ROOT}/platform-tools/adb"
device() { "$adb_bin" -s "$ANDROID_SERIAL" "$@"; }
prop() { device shell getprop "$1" | tr -d '\r'; }
if [[ $ANDROID_SERIAL != emulator-* || $(prop ro.kernel.qemu) != 1 || $(prop ro.build.version.sdk) != 19 ]]; then
  echo 'Select a disposable API 19 Android emulator.' >&2
  exit 1
fi
if ! device shell id | grep -q 'uid=0'; then
  echo 'Use a root ADB shell to collect app-private TMR files on the test emulator.' >&2
  exit 1
fi
cd "$(dirname "$0")/.."
mkdir -p "$out"
package=kr.carrot.tmwidget
port=${SURVEY_PORT:-18376}
sha256sum "$apk" > "$out/apk.sha256"
device install -r -d "$apk" | tee "$out/install.txt"
grep -q 'Success' "$out/install.txt"
device shell pm clear "$package" | grep -q 'Success'
device shell dumpsys package "$package" | tr -d '\r' > "$out/package.txt"
app_uid=$(sed -n 's/.*userId=\([0-9]*\).*/\1/p' "$out/package.txt" | head -1)
[[ $app_uid =~ ^[0-9]+$ ]]
cat > "$out/widget.xml" <<EOF
<map><string name="mode">manual</string><string name="host">10.0.2.2</string><int name="port" value="$port"/><boolean name="drive_recording" value="true"/><boolean name="driving_scenery" value="false"/></map>
EOF
device push "$out/widget.xml" /data/local/tmp/survey-widget.xml
prefs=/data/data/$package/shared_prefs
device shell "mkdir -p $prefs && cat /data/local/tmp/survey-widget.xml > $prefs/widget.xml && chown $app_uid:$app_uid $prefs && chown $app_uid:$app_uid $prefs/widget.xml && restorecon -R $prefs"
python3 performance-tests/survey-stream.py --encoder "$encoder" "$@" --serve "$port" > "$out/server.log" 2>&1 &
server_pid=$!
trap 'kill "$server_pid" 2>/dev/null || true' EXIT
for ((attempt=0; attempt<60; attempt++)); do
  if grep -q 'Ready' "$out/server.log"; then break; fi
  kill -0 "$server_pid"
  sleep .5
done
device shell settings put system screen_off_timeout 2147483647
device shell input keyevent 82
device shell am start -W -n "$package/.OrbitActivity" > "$out/activity.txt"
wait "$server_pid"
trap - EXIT
sleep 2
device shell dumpsys meminfo "$package" > "$out/memory.txt"
device shell am force-stop "$package"
device pull "/data/data/$package/files/drive-logs/ring" "$out/ring"
python3 performance-tests/survey-stream.py --encoder "$encoder" "$@" --analyze "$out/ring" > "$out/result.json"
cat "$out/result.json"
