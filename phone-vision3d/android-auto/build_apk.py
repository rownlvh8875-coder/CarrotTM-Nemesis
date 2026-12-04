#!/usr/bin/env python3
"""Build and verify the Android Auto prototype, optionally using the published phone signer."""

import argparse
import hashlib
import json
import os
import re
from pathlib import Path
import runpy
import shutil
import subprocess
import sys
import tempfile
from zipfile import ZipFile

PROJECT = Path(__file__).resolve().parent
WEB = PROJECT.parent / "www"
PACKAGE = "com.carrotvision3d.stm"
VERSION = "2.19-aa.1"
CODE = 22


def verify_payload(apk, tools):
    badging = subprocess.check_output([tools / "aapt2", "dump", "badging", apk], text=True)
    if f"package: name='{PACKAGE}' versionCode='{CODE}' versionName='{VERSION}'" not in badging:
        raise ValueError("Unexpected package name or version in the merged APK.")
    with ZipFile(apk) as archive:
        assets = {n for n in archive.namelist() if n.startswith("assets/www/")}
        for path in sorted(WEB.rglob("*")):
            if path.is_file():
                name = "assets/www/" + path.relative_to(WEB).as_posix()
                if name not in assets or archive.read(name) != path.read_bytes():
                    raise ValueError(f"Missing or changed phone web asset: {name}")
                assets.remove(name)
        if assets:
            raise ValueError(f"Unexpected packaged web assets: {sorted(assets)}")
        dex = [archive.read(n) for n in archive.namelist() if n.startswith("classes") and n.endswith(".dex")]
        for cls in ("com/carrotvision3d/app/MainActivity", "com/carrotvision3d/app/ProjectionService",
                    "androidx/car/app/CarAppService"):
            if not any(("L" + cls + ";").encode() in data for data in dex):
                raise ValueError(f"Missing APK class: {cls}")
    # AAPT2 optimizes the physical res/*.xml filename in release builds.
    table = subprocess.check_output([tools / "aapt2", "dump", "resources", apk], text=True)
    descriptor = re.search(r"resource (0x[0-9a-f]+) xml/automotive_app_desc\s+\(\) \(file\) (\S+)", table)
    if not descriptor:
        raise ValueError("Missing Android Auto descriptor in the compiled resource table.")
    for name, labels in [
        ("AndroidManifest.xml", ("androidx.car.app.category.NAVIGATION", "androidx.car.app.ACCESS_SURFACE",
                                 "androidx.car.app.NAVIGATION_TEMPLATES", "androidx.car.app.CarAppService",
                                 "com.carrotvision3d.app.ProjectionService", "com.google.android.gms.car.application",
                                 "androidx.car.app.minCarApiLevel", "android.intent.category.LAUNCHER",
                                 "@" + descriptor.group(1))),
        (descriptor.group(2), ('"template"',))
    ]:
        tree = subprocess.check_output([tools / "aapt2", "dump", "xmltree", "--file", name, apk], text=True)
        for label in labels:
            if label not in tree:
                raise ValueError(f"Missing {label} in {name}")


def build(args):
    if not args.sdk:
        raise ValueError("Set ANDROID_HOME or provide --sdk.")
    sdk = Path(args.sdk).resolve()
    commands = [PROJECT / "gradlew", "--console=plain"]
    if args.offline:
        commands.append("--offline")
    # A fresh merge preserves canonical library manifest order even after dependency changes.
    if args.clean or args.sign:
        commands.append("clean")
    commands.append("assembleRelease")
    subprocess.run(commands, cwd=PROJECT, env={**os.environ, "ANDROID_HOME": str(sdk)}, check=True)
    release = PROJECT / "build/outputs/apk/release"
    metadata = json.loads((release / "output-metadata.json").read_text())
    (output,) = metadata["elements"]
    if metadata["applicationId"] != PACKAGE or output["versionCode"] != CODE or output["versionName"] != VERSION:
        raise ValueError("Unexpected release metadata.")
    apk = release / output["outputFile"]
    tools = sdk / "build-tools/35.0.0"
    verify_payload(apk, tools)
    folder = args.output_dir.resolve()
    if folder == WEB or WEB in folder.parents:
        raise ValueError("Choose an output directory outside the phone web assets.")
    folder.mkdir(parents=True, exist_ok=True)
    suffix = "" if args.sign else "-unsigned"
    target = folder / f"carrot-vision3d-v{VERSION}-santafe-tm{suffix}.apk"
    with tempfile.TemporaryDirectory(prefix=".aa-build-", dir=folder) as scratch:
        work = Path(scratch)
        if args.sign:
            sign = runpy.run_path(str(PROJECT.parent / "tools/build_apk.py"))["sign"]
            ready = sign(apk, tools, work)
        else:
            ready = work / "unsigned.apk"
            shutil.copyfile(apk, ready)
        ready.replace(target)
    print(f"{hashlib.sha256(target.read_bytes()).hexdigest()}  {target}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sdk", default=os.environ.get("ANDROID_HOME") or os.environ.get("ANDROID_SDK_ROOT"))
    parser.add_argument("--offline", action="store_true")
    parser.add_argument("--clean", action="store_true")
    parser.add_argument("--output-dir", type=Path, default=PROJECT / "build/dist")
    parser.add_argument("--sign", action="store_true")
    try:
        build(parser.parse_args())
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        sys.exit(str(error))
