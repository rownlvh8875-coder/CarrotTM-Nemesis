#!/bin/sh
# Wrap a signed TM Road View mod with the official HMG-API NEMESIS templates.
set -eu
if [ "$#" -lt 2 ] || [ "$#" -gt 3 ]; then
    echo 'Usage: HMGAPI_SDK=<unpacked-sdk> sh tools/package-nemesis.sh <signed-mod.zip> <output-dir> [map.json]' >&2
    exit 2
fi
sdk=${HMGAPI_SDK:?Set HMGAPI_SDK to the unpacked official HMG-API mod SDK}
here=$(CDPATH= cd -- "$(dirname "$0")" && pwd)
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
unzip -p "$1" app/TmRoadView.apk > "$work/app.apk"
python3 "$here/verify-mod.py" "$1" "$work/app.apk"
if [ "$#" -eq 3 ]; then
    python3 - "$3" <<'PY'
import json
import re
import sys
from pathlib import Path

path = Path(sys.argv[1])
if not re.fullmatch(r"[A-Za-z0-9_-]+\.json", path.name) or path.stat().st_size > 2 * 1024 * 1024:
    raise SystemExit("Expected a map <= 2 MiB named with letters, digits, hyphens or underscores and .json")
with path.open(encoding="utf-8") as stream:
    data = json.load(stream)
if not isinstance(data, dict) or data.get("remark") or not isinstance(data.get("elements"), list) or not data["elements"]:
    raise SystemExit("Expected a complete Overpass JSON export with an elements array")
PY
fi
# Keep the official install and removal hooks. Supply the app's own launcher.
mkdir -p "$work/sdk/bin" "$work/sdk/nemesis/bin"
cp "$sdk/bin/nemesis-version.py" "$sdk/bin/nemesis-meta.py" "$work/sdk/bin/"
# rc.10's template otherwise sets a fixed >=1.0 prerequisite for every mod.
requirement=$(unzip -p "$1" mod.json | python3 -c 'import json,sys; print(json.load(sys.stdin)["hmgapi"])')
case "$requirement" in
    '>='*) minimum=${requirement#'>='} ;;
    *) echo "Expected one HMG-API minimum version, got $requirement" >&2; exit 1 ;;
esac
floor=$(python3 "$sdk/bin/nemesis-version.py" "$minimum")
sed "s/'hmgapi@>=1\.0'/'hmgapi@>=$floor'/" "$sdk/bin/mknemesismod.sh" > "$work/sdk/bin/mknemesismod.sh"
cp -R "$sdk/nemesis/mod" "$work/sdk/nemesis/"
cp "$here/../packaging/nemesis-open.sh" "$work/sdk/nemesis/bin/open.sh"
sh "$work/sdk/bin/mknemesismod.sh" "$1" "$2"
version=$(unzip -p "$1" mod.json | python3 -c 'import json,sys; print(json.load(sys.stdin)["version"])')
if ! unzip -p "$2/tm-road-view-$version-nemesis-package.zip" NEMESIS.data | grep -Fxq "depends=\"hmgapi@>=$floor\""; then
    echo "NEMESIS does not declare the HMG-API prerequisite from this mod" >&2
    exit 1
fi
if [ "$#" -eq 3 ]; then
    archive="$2/tm-road-view-$version-nemesis.zip"
    python3 - "$archive" "$3" <<'PY'
import sys
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

archive, map_file = map(Path, sys.argv[1:])
with ZipFile(archive, "a", compression=ZIP_DEFLATED) as usb:
    entry = ZipInfo("HMGAPI/maps/" + map_file.name)
    entry.external_attr = 0o100644 << 16
    usb.writestr(entry, map_file.read_bytes(), compress_type=ZIP_DEFLATED)
with ZipFile(archive) as usb:
    if usb.testzip() is not None:
        raise SystemExit("USB archive failed CRC verification")
PY
fi
