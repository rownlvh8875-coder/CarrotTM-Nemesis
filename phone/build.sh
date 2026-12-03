#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
sdk=${ANDROID_SDK_ROOT:-${ANDROID_HOME:?Set ANDROID_SDK_ROOT}}
bt="$sdk/build-tools/35.0.0"
api="$sdk/platforms/android-35/android.jar"
signing=${TM_WIDGET_SIGNING_DIR:?Set the existing release signing directory}
[[ -s "$signing/widget.p12" && -s "$signing/password" ]]
mkdir -p build
stage=$(mktemp -d build/.phone.XXXXXX)
trap 'rm -rf "$stage"' EXIT
mkdir -p "$stage/assets" "$stage/classes" "$stage/dex"
cp app/src/main/assets/scenery.overpass "$stage/assets/"
"$bt/aapt2" link -I "$api" --manifest phone/src/main/AndroidManifest.xml -A "$stage/assets" -o "$stage/phone.apk"
if command -v javac >/dev/null; then compiler=(javac); else compiler=(java -m jdk.compiler/com.sun.tools.javac.Main); fi
"${compiler[@]}" -source 8 -target 8 -Xlint:-options -encoding UTF-8 -bootclasspath "$api:$bt/core-lambda-stubs.jar" -d "$stage/classes" \
    app/src/main/java/kr/carrot/maplink/MapGrid.java phone/src/main/java/kr/carrot/mapshare/*.java
(cd "$stage/classes" && zip -q -r ../classes.jar .)
"$bt/d8" --release --min-api 26 --lib "$api" --output "$stage/dex" "$stage/classes.jar"
(cd "$stage/dex" && zip -q -0 ../phone.apk classes.dex)
"$bt/zipalign" -f 4 "$stage/phone.apk" "$stage/aligned.apk"
"$bt/apksigner" sign --ks "$signing/widget.p12" --ks-pass "file:$signing/password" --v4-signing-enabled false \
    --out "$stage/signed.apk" "$stage/aligned.apk"
"$bt/apksigner" verify --verbose "$stage/signed.apk"
mv "$stage/signed.apk" build/tm-map-share.apk
