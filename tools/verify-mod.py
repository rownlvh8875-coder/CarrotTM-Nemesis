"""Check the exported HMG-API package against its APK and OpenSSL's verifier."""
import base64
import hashlib
import json
import subprocess
import sys
import tempfile
import uuid
import zipfile
from pathlib import Path


def check(condition, message):
    if not condition:
        raise ValueError(message)


def verify(package, original_apk):
    apk_name = "app/TmRoadView.apk"
    meta = "META-HMGAPI/"
    with zipfile.ZipFile(package) as archive:
        payload = {apk_name, "mod.json"}
        mod = json.loads(archive.read("mod.json"))
        source = Path(__file__).resolve().parent.parent / "packaging"
        current = json.loads((source / "mod.json").read_text(encoding="utf-8"))
        if any("when" in binding for binding in mod.get("input", [])):
            payload.add("settings.json")
        if mod["version"] == current["version"]:
            check(mod == current, "Mod does not match this release's declarations")
            settings = json.loads(archive.read("settings.json"))
            check(settings == json.loads((source / "settings.json").read_text(encoding="utf-8")),
                  "Settings do not match this release's controls")
        names = archive.namelist()
        expected = payload | {meta + "manifest.json", meta + "signature"}
        check(len(names) == len(expected) and set(names) == expected, "Unexpected package contents")
        manifest_bytes = archive.read(meta + "manifest.json")
        manifest = json.loads(manifest_bytes)
        check(mod["id"] == manifest["id"] == "tm-road-view", "Incorrect mod identifier")
        check(mod["version"] == manifest["version"] and manifest["format"] == 1, "Incorrect version")
        check(mod["apps"] == [{"apk": apk_name, "package": "kr.carrot.tmwidget"}], "Incorrect app")
        launcher = {"package": "kr.carrot.tmwidget", "class": ".OrbitActivity"}
        check(mod["provides"] == {"launcher": [launcher]}, "Incorrect launcher registration")
        hashes = {name: hashlib.sha256(archive.read(name)).hexdigest() for name in payload}
        check(manifest["files"] == hashes, "File digest mismatch")
        check(archive.read(apk_name) == original_apk.read_bytes(), "Packaged APK differs from input")
        public_key = base64.b64decode(manifest["key"], validate=True)
        identity = bytearray(hashlib.sha256(public_key).digest()[:16])
        identity[6] = (identity[6] & 0x0F) | 0x80
        identity[8] = (identity[8] & 0x3F) | 0x80
        author = str(uuid.UUID(bytes=bytes(identity)))
        check(author == manifest["uuid"], "UUID differs from signing key")
        signature = base64.b64decode(archive.read(meta + "signature").strip(), validate=True)

    with tempfile.TemporaryDirectory() as temp:
        work = Path(temp)
        (work / "key.der").write_bytes(public_key)
        (work / "signature.der").write_bytes(signature)
        (work / "manifest.json").write_bytes(manifest_bytes)
        subprocess.run(
            ["openssl", "dgst", "-sha256", "-keyform", "DER", "-verify", "key.der",
             "-signature", "signature.der", "manifest.json"],
            cwd=work, check=True,
        )
    print(f"Verified {mod['id']} {mod['version']} signed by {author}")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit("Usage: verify-mod.py <mod.zip> <original.apk>")
    verify(Path(sys.argv[1]), Path(sys.argv[2]))
