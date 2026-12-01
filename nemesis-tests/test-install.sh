#!/bin/sh
# Exercise the SDK's install scripts with its Java engine in a scratch root.
set -eu
if [ "$#" -ne 3 ]; then
    echo 'Usage: HMGAPI_SDK=<sdk> sh nemesis-tests/test-install.sh <usb.zip> <original-mod.zip> <older-mod.zip>' >&2
    exit 2
fi
sdk=$(CDPATH= cd -- "${HMGAPI_SDK:?Set HMGAPI_SDK to the unpacked official SDK}" && pwd)
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
export HMGAPI_ENGINE="$sdk/lib/hmgapi-engine.jar" HMGAPI_HOST=1
export HMGAPI_USB_DIRS="$work/usb"
unzip -oq "$1" -d "$work/usb"
cmp "$work/usb/NEMESIS.data" /dev/stdin <<'DATA'
[nemesis]
version=1.0
type=install
path=packages/hmgapi.tm-road-view.zip
DATA
unzip -oq "$work/usb/packages/hmgapi.tm-road-view.zip" -d "$work/package"
cmp "$2" "$work/package/mod/package.zip"
grep -Fx 'id=hmgapi.tm-road-view' "$work/package/NEMESIS.data"
grep -Fx 'depends="hmgapi@>=1.0"' "$work/package/NEMESIS.data"
printf 'Host test uses the HMG-API SDK engine (%s)\n' "$(cat "$sdk/VERSION")"
unzip -p "$2" mod.json | python3 -c 'import json,sys; m=json.load(sys.stdin); assert m["provides"] == {"launcher": [{"package": "kr.carrot.tmwidget", "class": ".OrbitActivity"}]}'

mkdir -p "$work/bin"
cat > "$work/bin/getprop" <<'MOCK'
#!/bin/sh
exit 0
MOCK
cat > "$work/bin/am" <<'MOCK'
#!/bin/sh
printf '%s\n' "$@"
MOCK
chmod 755 "$work/bin/getprop" "$work/bin/am"
export PATH="$work/bin:$PATH"
sh "$work/package/bin/open.sh" > "$work/launch-args"
cmp "$work/launch-args" /dev/stdin <<'LAUNCH'
start
-a
android.intent.action.MAIN
-c
android.intent.category.LAUNCHER
-n
kr.carrot.tmwidget/.OrbitActivity
LAUNCH

engine() {
    java -cp "$HMGAPI_ENGINE" hmgapi.engine.Engine "$@"
}
prepare() {
    ROOT="$work/$1"
    export ROOT HMGAPI_ROOT="$ROOT"
    mkdir -p "$ROOT/system/bin" "$ROOT/data/hmgapi"
}
hook() {
    (cd "$work/package" && sh "scripts/$1.sh")
}
assert_mod() {
    python3 - "$ROOT/data/hmgapi/public/state.json" "$1" <<'PY'
import json
import sys
from pathlib import Path

state = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
mods = state["mods"]
mod_id = "tm-road-view"
if sys.argv[2] == "removed":
    assert mod_id not in mods, mods
else:
    mod = mods[mod_id]
    assert mod["version"] == sys.argv[2] and mod["enabled"], mod
    panel = mod.get("panel", [])
    if sys.argv[2].startswith("1."):
        assert panel == [{"title": "당근 TM", "widget": "kr.carrot.tmwidget/.RoadWidget"}], mod
    else:
        assert not panel, mod
PY
}
prepare clean
if hook preinstall; then
    echo 'Preinstall unexpectedly accepted a missing HMG-API installation' >&2
    exit 1
fi
previous=$(unzip -p "$3" mod.json | python3 -c 'import json,sys; print(json.load(sys.stdin)["version"])')
for scenario in clean upgrade; do
    prepare "$scenario"
    touch "$ROOT/data/hmgapi/uninstall.sh"
    cat > "$ROOT/system/bin/hmgapid" <<'MOCK'
#!/bin/sh
case "$1" in
    ping) exit 0 ;;
    engine) shift; exec java -cp "$HMGAPI_ENGINE" hmgapi.engine.Engine "$@" ;;
    *) exit 2 ;;
esac
MOCK
    chmod 755 "$ROOT/system/bin/hmgapid"
    if [ "$scenario" = upgrade ]; then
        engine install "$3" --from-nemesis
        engine apply
        assert_mod "$previous"
        stage="$ROOT/data/local/tmp/nemesis/stage/hmgapi.tm-road-view"
        mkdir -p "$stage"
        cp "$work/package/NEMESIS.data" "$stage/NEMESIS.data"
        hook preuninstall
        assert_mod "$previous"
        rm "$stage/NEMESIS.data"
    fi
    hook preinstall
    hook postinstall
    assert_mod 2.2.1
    unzip -p "$2" app/TmRoadView.apk > "$work/expected.apk"
    cmp "$work/expected.apk" "$ROOT/data/hmgapi/mods/tm-road-view/app/TmRoadView.apk"
    hook preuninstall
    assert_mod removed
    printf 'PASS %s and uninstall\n' "$scenario"
done
