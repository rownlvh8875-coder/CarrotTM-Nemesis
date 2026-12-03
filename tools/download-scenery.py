#!/usr/bin/env python3
"""Download a small Overpass JSON map for the TM Road View offline scenery importer."""

import argparse
import json
import math
import os
import sys
import tempfile
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from xml.etree import ElementTree

PROVIDERS = {
    "private-coffee": "https://overpass.private.coffee/api/interpreter",
    "dresel-asia": "https://ovp.dresel.systems/api-as/interpreter",
}
MAX_BYTES = 2 * 1024 * 1024


def area_bounds(lat, lon):
    if not (-85 <= lat <= 85 and -180 <= lon <= 180):
        raise ValueError("위도는 -85~85, 경도는 -180~180 범위로 입력하세요.")
    dy = 300 / 111320
    dx = dy / math.cos(math.radians(lat))
    if lat - dy < -85 or lat + dy > 85:
        raise ValueError("구역 경계가 지도 지원 위도를 벗어납니다.")
    if lon - dx < -180 or lon + dx > 180:
        raise ValueError("날짜 변경선을 가로지르는 구역은 지원하지 않습니다.")
    return dict(south=round(lat - dy, 7), west=round(lon - dx, 7),
                north=round(lat + dy, 7), east=round(lon + dx, 7))


def query(bounds):
    script_dir = Path(__file__).resolve().parent
    template = script_dir / "scenery.overpass"
    if not template.is_file():
        template = script_dir.parent / "app/src/main/assets/scenery.overpass"
    bbox = ",".join(f"{v:.7f}" for v in bounds.values())
    return template.read_text(encoding="utf-8").replace("{bbox}", bbox)


def user_agent():
    manifest = Path(__file__).resolve().parent.parent / "app/src/main/AndroidManifest.xml"
    try:
        root = ElementTree.parse(manifest).getroot()
    except FileNotFoundError:
        return "TM-Road-View"
    version = root.get("{http://schemas.android.com/apk/res/android}versionName")
    return f"TM-Road-View/{version}" if version else "TM-Road-View"


def download(lat, lon, destination, provider="private-coffee"):
    bounds = area_bounds(lat, lon)
    agent = user_agent() + " (+https://github.com/rownlvh8875-coder/CarrotTM-Nemesis)"
    request = Request(PROVIDERS[provider], data=urlencode({"data": query(bounds)}).encode("ascii"),
                      headers={"Accept": "application/json", "User-Agent": agent})
    with urlopen(request, timeout=35) as response:
        raw = response.read(MAX_BYTES + 1)
    if len(raw) > MAX_BYTES:
        raise ValueError("지도 응답이 2 MiB를 초과했습니다.")
    data = json.loads(raw)
    if not isinstance(data, dict) or data.get("remark"):
        raise ValueError("서버가 완전한 지도 응답을 반환하지 않았습니다.")
    if not isinstance(data.get("elements"), list) or not data["elements"]:
        raise ValueError("이 구역에 해당하는 지도 요소가 없습니다.")
    data["bounds"] = bounds
    payload = json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode("utf-8")
    if len(payload) > MAX_BYTES:
        raise ValueError("지도 파일이 2 MiB를 초과했습니다.")
    temp = None
    try:
        with tempfile.NamedTemporaryFile(dir=destination.parent, delete=False) as handle:
            temp = Path(handle.name)
            handle.write(payload)
        os.replace(temp, destination)
    finally:
        if temp is not None and temp.exists():
            temp.unlink()
    return len(data["elements"]), data.get("osm3s", {}).get("timestamp_osm_base", "시각 미제공")


def main():
    parser = argparse.ArgumentParser(description="입력한 좌표 주변 약 600 × 600 m의 지도를 공개 OSM Overpass 서버에서 받습니다.")
    parser.add_argument("latitude", type=float, metavar="위도")
    parser.add_argument("longitude", type=float, metavar="경도")
    parser.add_argument("-o", "--output", type=Path, default=Path("tm-scenery.json"))
    parser.add_argument("--provider", choices=PROVIDERS, default="private-coffee", help="구역 범위를 전송할 지도 서버")
    args = parser.parse_args()
    try:
        count, timestamp = download(args.latitude, args.longitude, args.output, args.provider)
    except (OSError, ValueError) as error:
        sys.exit(f"지도 저장 실패 — {error}")
    print(f"{args.output} · 지도 요소 {count}개 · OSM 기준 {timestamp}")
    print("© OpenStreetMap contributors · https://www.openstreetmap.org/copyright")


if __name__ == "__main__":
    main()
