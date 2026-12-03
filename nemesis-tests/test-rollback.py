#!/usr/bin/env python3
"""Exercise a published pair on the official SDK, with a disposable host root per route."""
import argparse
import hashlib
import io
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import zipfile

MOD = "tm-road-view"
APP = "kr.carrot.tmwidget"
AUTHOR = "7cbae9f1-4623-8812-9750-2b84c14292ac"


class Release:
    def __init__(self, downloads, version, work):
        self.version = version
        base = f"{MOD}-{version}"
        folder = downloads / f"v{version}"
        sums = {name: digest for digest, name in (
            line.split() for line in (folder / (base + "-SHA256SUMS.txt")).read_text().splitlines()
        )}
        self.mod = folder / (base + ".zip")
        usb = folder / (base + "-nemesis.zip")
        for path in (self.mod, usb):
            assert hashlib.sha256(path.read_bytes()).hexdigest() == sums[path.name], path
        self.package = work / version
        with zipfile.ZipFile(usb) as archive:
            config = archive.read("NEMESIS.data").decode().splitlines()
            assert "type=install" in config and f"path=packages/hmgapi.{MOD}.zip" in config
            with zipfile.ZipFile(io.BytesIO(archive.read(f"packages/hmgapi.{MOD}.zip"))) as package:
                package.extractall(self.package)
        assert (self.package / "mod/package.zip").read_bytes() == self.mod.read_bytes()
        with zipfile.ZipFile(self.mod) as mod:
            assert json.loads(mod.read("mod.json"))["version"] == version
            self.apk = mod.read("app/TmRoadView.apk")


def scenario(sdk, root, route, current, target):
    data = root / "data/hmgapi"
    updates = root / "usb/HMGAPI/updates"
    bin_dir = root / "system/bin"
    for folder in (updates, bin_dir, data / "settings"):
        folder.mkdir(parents=True)
    (data / "uninstall.sh").touch()
    # Only replace the transport to the HMG daemon. The SDK handles all decisions.
    scripts = {
        "getprop": "exit 0",
        "hmgapid": 'case "$1" in ping) exit 0;; engine) shift; '
                   'exec java -cp "$HMGAPI_ENGINE" hmgapi.engine.Engine "$@";; *) exit 2;; esac',
    }
    for name, body in scripts.items():
        tool = bin_dir / name
        tool.write_text("#!/bin/sh\n" + body + "\n")
        tool.chmod(0o755)
    engine = sdk / "lib/hmgapi-engine.jar"
    env = dict(os.environ, ROOT=str(root), HMGAPI_ROOT=str(root), HMGAPI_HOST="1",
               HMGAPI_ENGINE=str(engine), HMGAPI_USB_DIRS=str(root / "usb"),
               PATH=str(bin_dir) + os.pathsep + os.environ["PATH"])

    def run(args, cwd=None, expected=0):
        proc = subprocess.run(args, env=env, cwd=cwd, text=True, stdout=subprocess.PIPE,
                              stderr=subprocess.STDOUT)
        assert proc.returncode == expected, (args, proc.returncode, proc.stdout)
        return proc.stdout

    def eng(*args, expected=0):
        return run(["java", "-cp", str(engine), "hmgapi.engine.Engine", *args], expected=expected)

    def hook(release, name, expected=0):
        return run(["sh", f"scripts/{name}.sh"], cwd=release.package, expected=expected)

    def change(release, installed=None, refusal=False):
        reason = f"{MOD} {release.version} is older than the installed {installed.version}" if refusal else ""
        if route == "NEMESIS":
            stage = root / "data/local/tmp/nemesis/stage" / ("hmgapi." + MOD)
            stage.mkdir(parents=True, exist_ok=True)
            marker = stage / "NEMESIS.data"
            shutil.copyfile(release.package / "NEMESIS.data", marker)
            if installed:
                assert "stays installed" in hook(installed, "preuninstall")
            hook(release, "preinstall")
            result = hook(release, "postinstall", expected=1 if refusal else 0)
            marker.unlink()
            if refusal:
                assert reason in result, result
        else:
            for previous in updates.glob("*.zip"):
                previous.unlink()
            package = updates / release.mod.name
            shutil.copyfile(release.mod, package)
            row, = json.loads(eng("usb-scan"))["packages"]
            assert row["uuid"] == AUTHOR, row
            if refusal:
                assert row["status"] == "refused" and reason in row["reason"], row
                # The GUI omits the Install button. Verify the underlying ordinary command too.
                result = eng("install", str(package), expected=3)
                assert reason in result, result
            else:
                assert row["status"] == ("update" if installed else "new"), row
                eng("install", str(package))
                eng("apply")
        eng("apps")  # daemon's Android-up reconciliation; SDK host records the pm verbs.
        if refusal:
            print(f"  {route}: {reason}")

    def check(release, controls):
        state = json.loads((data / "public/state.json").read_text())
        mod = state["mods"][MOD]
        assert mod["version"] == release.version and mod["settings"]["controls_enabled"] is controls, mod
        assert bool([binding for binding in state["input"] if binding["mod"] == MOD]) is controls
        assert (data / f"mods/{MOD}/app/TmRoadView.apk").read_bytes() == release.apk

    change(current)
    check(current, True)
    owner = data / f"settings/{MOD}.json"
    owner.write_text('{"controls_enabled":false}\n')
    eng("apply")
    check(current, False)
    change(target, current, refusal=True)
    check(current, False)
    if route == "NEMESIS":
        # NEMESIS registers the staged wrapper before its postinstall hook returns.
        hook(target, "preuninstall")
    else:
        eng("remove", MOD)
        eng("apply")
    eng("apps")
    assert MOD not in json.loads((data / "public/state.json").read_text())["mods"]
    assert json.loads(owner.read_text()) == {"controls_enabled": False}
    pm_lines = (root / "actions.log").read_text().splitlines()
    assert f"pm uninstall {APP}" in pm_lines, pm_lines

    change(target)
    check(target, False)
    change(current, target)
    check(current, False)
    print(f"PASS {route} {current.version} → {target.version} → {current.version}: "
          "refused in place, removed managed app, owner toggle retained, target reinstalled, upgraded")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("downloads", type=Path, help="directory containing v<VERSION>/ release files and sums")
    parser.add_argument("installed")
    parser.add_argument("target")
    args = parser.parse_args()
    sdk = Path(os.environ["HMGAPI_SDK"]).resolve()
    print("Official HMG-API SDK", (sdk / "VERSION").read_text().strip())
    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp)
        releases = [Release(args.downloads.resolve(), v, work) for v in (args.installed, args.target)]
        for route in ("NEMESIS", "HMG-API"):
            scenario(sdk, work / route, route, *releases)


if __name__ == "__main__":
    main()
