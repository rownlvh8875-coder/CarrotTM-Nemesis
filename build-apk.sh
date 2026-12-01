#!/usr/bin/env bash
set -euo pipefail

project=$(cd -- "$(dirname -- "$0")" && pwd)
sdk=${ANDROID_SDK_ROOT:-${ANDROID_HOME:-}}
if [[ -z "$sdk" ]]; then
  echo 'Set ANDROID_SDK_ROOT to an Android SDK with platforms;android-19 and build-tools;35.0.0.' >&2
  exit 1
fi
bt="$sdk/build-tools/35.0.0"
api="$sdk/platforms/android-19/android.jar"
src="$project/app/src/main"
out="$project/build"
mkdir -p "$out"
stage=$(mktemp -d "$out/.pack.XXXXXXXX")
trap 'rm -rf -- "$stage"' EXIT
mkdir -p "$stage/gen" "$stage/classes" "$stage/dex"
shopt -s nullglob
dependencies=("$project"/app/libs/*.jar)

"$bt/aapt2" compile --dir "$src/res" -o "$stage/resources.zip"
asset_args=()
if [[ -d "$src/assets" ]]; then asset_args=(-A "$src/assets"); fi
"$bt/aapt2" link -I "$api" --manifest "$src/AndroidManifest.xml" \
  --java "$stage/gen" "${asset_args[@]}" -o "$stage/resources.apk" "$stage/resources.zip"

classpath="$api"
for dep in "${dependencies[@]}"; do classpath+=":$dep"; done
mapfile -d '' sources < <(find "$src/java" "$stage/gen" -name '*.java' -print0 | sort -z)
if command -v javac >/dev/null; then compiler=(javac)
else compiler=(java -m jdk.compiler/com.sun.tools.javac.Main); fi
"${compiler[@]}" -encoding UTF-8 -source 8 -target 8 -Xlint:-options -bootclasspath "$api" \
  -classpath "$classpath" -d "$stage/classes" "${sources[@]}"
# D8 takes archives rather than directories of class files.
python3 - "$stage" <<'PY'
from pathlib import Path
from sys import argv
from zipfile import ZipFile, ZipInfo
root = Path(argv[1])
with ZipFile(root/'app-classes.jar', 'w') as archive:
    for file in sorted((root/'classes').rglob('*.class')):
        archive.writestr(ZipInfo(file.relative_to(root/'classes').as_posix()), file.read_bytes())
PY
"$bt/d8" --release --min-api 19 --lib "$api" --output "$stage/dex" "$stage/app-classes.jar" "${dependencies[@]}"
# Preserve DEX, Android resource compression flags and dependency runtime assets.
python3 - "$stage" "${dependencies[@]}" <<'PY'
from pathlib import Path
from sys import argv
from zipfile import ZIP_DEFLATED, ZIP_STORED, ZipFile, ZipInfo
stage = Path(argv[1])
items = {}
with ZipFile(stage/'resources.apk') as resources:
    for entry in resources.infolist():
        items[entry.filename] = (entry.compress_type, resources.read(entry))
for archive in argv[2:]:
    with ZipFile(archive) as jar:
        for entry in jar.infolist():
            name = entry.filename
            if entry.is_dir() or name.endswith('.class') or name.upper().startswith('META-INF/'):
                continue
            item = (ZIP_DEFLATED, jar.read(entry))
            if name in items and items[name][1] != item[1]:
                raise ValueError('Conflicting APK entry '+name)
            items[name] = item
for dex in sorted((stage/'dex').glob('*.dex')):
    items[dex.name] = (ZIP_STORED, dex.read_bytes())
if sorted((stage/'dex').glob('*.dex')) != [stage/'dex/classes.dex']:
    raise ValueError('API 19 build requires one DEX')
with ZipFile(stage/'unsigned.apk', 'w') as apk:
    for name, (compression, data) in sorted(items.items()):
        info = ZipInfo(name)
        apk.writestr(info, data, compress_type=compression)
PY

signing=${TM_WIDGET_SIGNING_DIR:-${XDG_STATE_HOME:-$HOME/.local/state}/tm-split-widget/signing}
umask 077
mkdir -p "$signing"
if [[ ! -e "$signing/widget.p12" ]]; then
  # Keep the same private identity for future updates. Installation credentials
  # stay in the owner's state directory, outside release APKs and source archives.
  (
    flock -x 9
    if [[ ! -e "$signing/widget.p12" ]]; then
      if [[ ! -s "$signing/password" ]]; then openssl rand -hex 32 > "$signing/password"; fi
      keytool -genkeypair -alias widget -keyalg RSA -keysize 3072 -sigalg SHA256withRSA \
        -validity 10000 -dname 'CN=TM Split Widget' -storetype PKCS12 \
        -keystore "$signing/pending.p12" -storepass:file "$signing/password" -noprompt
      mv -- "$signing/pending.p12" "$signing/widget.p12"
    fi
  ) 9>"$signing/build.lock"
fi
"$bt/zipalign" -f 4 "$stage/unsigned.apk" "$stage/aligned.apk"
"$bt/apksigner" sign --ks "$signing/widget.p12" --ks-pass "file:$signing/password" \
  --min-sdk-version 19 --v1-signing-enabled true --v2-signing-enabled true \
  --v3-signing-enabled true --v4-signing-enabled false --out "$stage/widget.apk" "$stage/aligned.apk"
"$bt/zipalign" -c 4 "$stage/widget.apk"
"$bt/apksigner" verify --min-sdk-version 19 --verbose "$stage/widget.apk"
mv -f -- "$stage/widget.apk" "$out/widget.apk"
chmod 644 "$out/widget.apk"
printf 'APK %s\n' "$out/widget.apk"
