#!/bin/sh
# Package an already signed Android app with the official HMG-API mod SDK.
set -eu
if [ "$#" -ne 3 ]; then
    echo "Usage: HMGAPI_SDK=<unpacked-sdk> $0 <signed.apk> <author.key> <output-dir>" >&2
    exit 2
fi
sdk=${HMGAPI_SDK:?Set HMGAPI_SDK to the unpacked official HMG-API mod SDK}
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
tools_dir=${ANDROID_BUILD_TOOLS:-}
apk_signer=${tools_dir:+$tools_dir/}apksigner
asset_tool=${tools_dir:+$tools_dir/}aapt
"$apk_signer" verify --min-sdk-version 19 --max-sdk-version 19 "$1"
"$asset_tool" dump badging "$1" > "$work/badging"
version=$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["version"])' "$here/../packaging/mod.json")
if ! grep -q "^package: name='kr.carrot.tmwidget'" "$work/badging" ||
        ! grep "^package: " "$work/badging" | grep -Fq "versionName='$version'" ||
         ! grep -qx "sdkVersion:'19'" "$work/badging" ||
        ! grep -q "^launchable-activity: name='kr.carrot.tmwidget.OrbitActivity'" "$work/badging"; then
    echo "Expected Android API 19, version $version and the kr.carrot.tmwidget launcher." >&2
    exit 1
fi
mkdir -p -- "$work/mod/app" "$3"
output=$(CDPATH= cd -- "$3" && pwd)
install -m 644 -- "$here/../packaging/mod.json" "$work/mod/mod.json"
install -m 644 -- "$here/../packaging/settings.json" "$work/mod/settings.json"
install -m 644 -- "$1" "$work/mod/app/TmRoadView.apk"
OUT="$work/out" sh "$sdk/bin/mkmodpkg.sh" "$work/mod" "$2"
for archive in "$work"/out/packages/*.zip; do
    name=$(basename -- "$archive")
    python3 "$here/verify-mod.py" "$archive" "$1"
    install -m 644 -- "$archive" "$output/$name"
    echo "$output/$name"
done
