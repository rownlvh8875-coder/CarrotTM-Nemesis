"""Build the private trial package without signing it. See docs/traffic-230.md."""
import argparse
import hashlib
import os
from pathlib import Path
import re
import shutil
import tempfile
from xml.etree import ElementTree

import build_apk


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sdk", type=Path, default=os.getenv("ANDROID_HOME") or os.getenv("ANDROID_SDK_ROOT"))
    parser.add_argument("--output-dir", type=Path, default=build_apk.ROOT / "build")
    args = parser.parse_args()
    if not args.sdk:
        parser.error("Set ANDROID_HOME or provide --sdk")
    build_apk.MANIFEST = build_apk.ANDROID / "AndroidManifest.trial.xml"
    assets = build_apk.ROOT / "www"
    destination = args.output_dir.resolve()
    if assets == destination or assets in destination.parents:
        parser.error("Use a destination outside www")
    destination.mkdir(exist_ok=True, parents=True)
    manifest = ElementTree.parse(build_apk.MANIFEST).getroot()
    version = manifest.get(build_apk.ANDROID_ATTR + "versionName", "")
    if manifest.get("package") != "com.carrotvision3d.stm.traffictrial" or not re.fullmatch(
            r"[0-9]+(?:\.[0-9]+)+(?:-[A-Za-z0-9.-]+)?", version):
        parser.error("Check the private trial package and version in AndroidManifest.trial.xml")
    output = destination / f"CarrotTM-Trial-{version}-unsigned.apk"
    with tempfile.TemporaryDirectory(dir=destination) as tmp:
        apk = build_apk.build(args.sdk.resolve(), assets, Path(tmp))
        shutil.copyfile(apk, output)
    print(hashlib.sha256(output.read_bytes()).hexdigest(), output)


if __name__ == "__main__":
    main()
