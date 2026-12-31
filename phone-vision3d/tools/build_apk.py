#!/usr/bin/env python3
"""Build the standalone phone APK from the Java sources, Android resources and web root."""

import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
from xml.etree import ElementTree
from zipfile import ZIP_DEFLATED, ZIP_STORED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
ANDROID = ROOT / "android"
MANIFEST = ANDROID / "AndroidManifest.xml"
ANDROID_ATTR = "{http://schemas.android.com/apk/res/android}"
CERTIFICATE = "2847b7d414f03845144d7d38851fed70384345bc6a3c4c5447be9b150499a0d9"
RELEASE_EGO_SHA256 = "614ee6e882f030b72b76161dc14884f3fde022750594cf578e5b0d6e9b23c122"


def run(*args, capture=False, signing=False):
    env = os.environ.copy()
    if not signing:
        env.pop("PHONE_SIGNING_SECRET", None)
    # The Windows native tools can fail to open absolute paths containing
    # Korean characters. Keep Java and signing inputs relative to the caller.
    cwd = None
    if os.name == "nt" and Path(args[0]).name in ("aapt2.exe", "zipalign.exe"):
        cwd = ROOT
        args = tuple(p.relative_to(ROOT) if isinstance(p, Path) and p.is_relative_to(ROOT)
                     else p for p in args)
    return subprocess.run(args, cwd=cwd, check=True, env=env, stdout=subprocess.PIPE if capture else None).stdout


def put(archive, name, data, compression):
    # No checkout mtimes, host permissions, owner IDs or temporary paths in the APK.
    item = ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
    item.create_system = 3
    item.external_attr = 0o100644 << 16
    archive.writestr(item, data, compress_type=compression, compresslevel=9)


def native_tool(directory, name):
    return directory / (name + (".exe" if os.name == "nt" else ""))


def pack_lane_file(archive, lane_file):
    # For the owner's own phone only: the map terms do not allow passing this APK on.
    data = lane_file.read_bytes()
    if data[:4] != bytes.fromhex("484c5031") or len(data) > 24 * 1024 * 1024:
        raise ValueError("정밀 차선 구간 파일(.cthd)을 지정하세요.")
    index = json.dumps({"id": hashlib.sha256(data).hexdigest(), "file": "lanes.cthd"}).encode()
    put(archive, "assets/www/hdpack/index.json", index, ZIP_DEFLATED)
    put(archive, "assets/www/hdpack/lanes.cthd", data, ZIP_DEFLATED)


def pack_assets(archive, assets, release_ego=None, lane_file=None):
    if any(assets.rglob("*.cthd")):
        raise ValueError("구간 파일을 www에 두지 마세요. 공개 APK에 들어갈 수 있습니다.")
    # Only replace the ego path inside this APK. Never copy the input directory.
    ego = assets / "models" / "santafe-tm-2021.glb"
    notice = ego.with_suffix(".txt")
    mobile = None
    if release_ego is not None:
        if not ego.is_file() or notice.exists():
            raise ValueError("내 차 모델 경로와 출처 파일의 중복 여부를 확인하세요.")
        if release_ego.is_symlink() or not release_ego.is_file():
            raise ValueError("정식판용 싼타페 TM 모델 파일을 지정하세요.")
        mobile = release_ego.read_bytes()
        if hashlib.sha256(mobile).hexdigest() != RELEASE_EGO_SHA256:
            raise ValueError("정식판용 싼타페 TM 모델의 SHA-256이 일치하지 않습니다.")
    for path in sorted(assets.rglob("*")):
        if path.is_symlink():
            raise ValueError(f"Use a regular file in the web root: {path}")
        if lane_file is not None and path == assets / "hdpack" / "index.json":
            continue
        if path.is_file():
            data = mobile if path == ego and mobile is not None else path.read_bytes()
            put(archive, "assets/www/" + path.relative_to(assets).as_posix(), data, ZIP_DEFLATED)
    if lane_file is not None:
        pack_lane_file(archive, lane_file)
    if mobile is not None:
        credit = Path(__file__).with_name("santafe-tm-NOTICE.txt").read_bytes()
        put(archive, "assets/www/" + notice.relative_to(assets).as_posix(), credit, ZIP_DEFLATED)


def build(sdk, assets, work, release_ego=None, lane_file=None):
    tools = sdk / "build-tools" / "35.0.0"
    platform = sdk / "platforms" / "android-35" / "android.jar"
    aapt2 = native_tool(tools, "aapt2")
    zipalign = native_tool(tools, "zipalign")
    for path in (aapt2, zipalign, tools / "lib/d8.jar",
                 tools / "core-lambda-stubs.jar", platform):
        if not path.is_file():
            raise ValueError(f"Install Android SDK Platform 35 and Build Tools 35.0.0. Missing {path}")
    if not (assets / "index.html").is_file():
        raise ValueError(f"Web root must contain index.html: {assets}")

    resources = work / "res.zip"
    linked = work / "resources.apk"
    run(aapt2, "compile", "--dir", ANDROID / "res", "-o", resources)
    run(aapt2, "link", "-o", linked, "-I", platform, "--manifest", MANIFEST, resources)

    classes = work / "classes"
    dex = work / "dex"
    classes.mkdir()
    dex.mkdir()
    classpath = os.pathsep.join(map(str, [platform, tools / "core-lambda-stubs.jar"]))
    run("java", "-m", "jdk.compiler/com.sun.tools.javac.Main", "-encoding", "UTF-8",
        "-source", "8", "-target", "8", "-Xlint:-options", "-bootclasspath", classpath,
        "-g:source,lines", "-proc:none", "-d", classes, *sorted((ANDROID / "com").rglob("*.java")))
    class_jar = work / "classes.jar"
    with ZipFile(class_jar, "w") as output:
        for cls in sorted(classes.rglob("*.class")):
            put(output, cls.relative_to(classes).as_posix(), cls.read_bytes(), ZIP_STORED)
    run("java", "-cp", tools / "lib/d8.jar", "com.android.tools.r8.D8", "--release",
        "--min-api", "26", "--lib", platform, "--output", dex, class_jar)

    raw = work / "raw.apk"
    with ZipFile(raw, "w") as output, ZipFile(linked) as res:
        for name in sorted(res.namelist()):
            put(output, name, res.read(name), ZIP_STORED if name == "resources.arsc" else ZIP_DEFLATED)
        for d in sorted(dex.glob("*.dex")):
            put(output, d.name, d.read_bytes(), ZIP_DEFLATED)
        pack_assets(output, assets, release_ego, lane_file)
    aligned = work / "aligned.apk"
    run(zipalign, "-f", "4", raw, aligned)
    run(zipalign, "-c", "4", aligned)
    return aligned


def sign(apk, tools, work):
    store = os.environ.get("PHONE_SIGNING_STORE")
    password_file = os.environ.get("PHONE_SIGNING_PASS_FILE")
    alias = os.environ.get("PHONE_SIGNING_ALIAS", "carrottm-release")
    if not store or not Path(store).is_file():
        raise ValueError("Set PHONE_SIGNING_STORE to an existing local file.")
    if os.environ.get("PHONE_SIGNING_SECRET"):
        source, reference = "env", "PHONE_SIGNING_SECRET"
    elif password_file and Path(password_file).is_file():
        source, reference = "file", password_file
    else:
        raise ValueError("Supply the signing password through a private process or password file.")
    # Only the reference, never the password, is passed on the command line.
    cert = run("keytool", "-exportcert", "-alias", alias, "-keystore", store,
               "-storepass:" + source, reference, capture=True, signing=True)
    if hashlib.sha256(cert).hexdigest() != CERTIFICATE:
        raise ValueError("The certificate is not the published phone release certificate.")

    signer = tools / "lib" / "apksigner.jar"
    signed = work / "signed.apk"
    run("java", "-jar", signer, "sign", "--ks", store, "--ks-key-alias", alias,
        "--ks-pass", source + ":" + reference,
        "--v1-signing-enabled", "false", "--v2-signing-enabled", "true", "--v3-signing-enabled",
        "true", "--v4-signing-enabled", "false", "--out", signed, apk, signing=True)
    report = run("java", "-jar", signer, "verify", "--verbose", "--print-certs", signed, capture=True).decode()
    fingerprints = re.findall(r"^Signer #\d+ certificate SHA-256 digest: ([0-9a-f]{64})\r?$", report, re.MULTILINE)
    for scheme in ("v2", "v3"):
        if not re.search(rf"^Verified using {scheme} scheme [^\n]*: true\r?$", report, re.MULTILINE):
            raise ValueError(f"Missing valid {scheme} signature.")
    if fingerprints != [CERTIFICATE]:
        raise ValueError("Signed artifact did not verify with the single published phone certificate.")
    run(native_tool(tools, "zipalign"), "-c", "4", signed)
    print(f"Verified phone release certificate SHA-256 {CERTIFICATE}")
    return signed


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sdk", type=Path, default=os.getenv("ANDROID_HOME") or os.getenv("ANDROID_SDK_ROOT"))
    parser.add_argument("--assets", type=Path, default=ROOT / "www", help="Root of ready-to-serve web files")
    parser.add_argument("--release-ego", type=Path, help="정식판용 싼타페 TM 경량 GLB 파일")
    parser.add_argument("--lane-file", type=Path, help="본인 휴대폰 전용 APK에 넣을 .cthd 파일. 결과물을 공개하지 마세요.")
    parser.add_argument("--output-dir", type=Path, default=ROOT / "build")
    parser.add_argument("--sign", action="store_true", help="Sign using the published phone certificate")
    args = parser.parse_args()
    if not args.sdk:
        parser.error("Set ANDROID_HOME or provide --sdk.")
    assets, destination = args.assets.resolve(), args.output_dir.resolve()
    if assets == destination or assets in destination.parents:
        parser.error("The output directory must be outside the web root.")
    manifest = ElementTree.parse(MANIFEST).getroot()
    if manifest.get("package") != "com.carrottm.nemesis":
        parser.error("The manifest must use the published phone package com.carrottm.nemesis.")
    version = manifest.attrib[ANDROID_ATTR + "versionName"]
    if not re.fullmatch(r"[0-9]+(?:\.[0-9]+)+(?:-[A-Za-z0-9.-]+)?", version):
        parser.error("Invalid versionName in AndroidManifest.xml")
    suffix = "" if args.sign else "-unsigned"
    destination.mkdir(parents=True, exist_ok=True)
    name = destination / f"CarrotTM-{version}{suffix}.apk"
    with tempfile.TemporaryDirectory(prefix=".phone-build-", dir=destination) as temporary:
        work = Path(temporary)
        apk = build(args.sdk.resolve(), assets, work, args.release_ego, args.lane_file)
        if args.sign:
            apk = sign(apk, args.sdk.resolve() / "build-tools" / "35.0.0", work)
        digest = hashlib.sha256(apk.read_bytes()).hexdigest()
        apk.replace(name)
    print(f"{digest}  {name}")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (ValueError, OSError, subprocess.CalledProcessError) as error:
        sys.exit(str(error))
