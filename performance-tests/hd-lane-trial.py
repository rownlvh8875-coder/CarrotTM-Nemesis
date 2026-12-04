#!/usr/bin/env python3
"""Compare fullscreen draws and capture HD-lane decisions on a disposable root-ADB KitKat AVD.

The synthetic car follows a lane from the NGII (국토교통부 국토지리정보원) precision road
map in the supplied A5_PARKINGLOT archive. Camera curves come from two original B2
markings transformed to vehicle coordinates. Their shape diverges after 16 seconds.
The captured stream contains no physical vehicle observations.

Pass the original ZIP or an extracted SHP directory, the pinned compact encoder, and one
APK per run. Requires ogr2ogr, Python 3.10+ and websockets 13+. --capture collects live
and replay screenshots on a separate run. --write-fixture produces the 2 Hz JDK fixture
in replay-tests/fixtures (compressed with gzip -n -9).
"""
import argparse
import asyncio
from bisect import bisect_left, bisect_right
from collections import Counter
import hashlib
import importlib.util
import json
import math
import os
from pathlib import Path
import re
import struct
import subprocess
import time
from xml.etree import ElementTree

spec = importlib.util.spec_from_file_location("motion", Path(__file__).with_name("motion-trial.py"))
motion = importlib.util.module_from_spec(spec)
spec.loader.exec_module(motion)

LINK = "A219AH000075"
LEFT, RIGHT = "B222CR634500", "B2243I020009"
DURATION, SWITCH = 32, 16
KPH = 8
SPEED = KPH / 3.6
DISTANCES = [44 * (i / 32) ** 1.6 for i in range(33)]


def fetch(source, layer, ids):
    dataset = f"/vsizip/{source.resolve()}/{layer}.shp" if source.is_file() else source / (layer + ".shp")
    where = "ID in (" + ",".join(f"'{key}'" for key in ids) + ")"
    raw = subprocess.check_output(["ogr2ogr", "-f", "GeoJSON", "-t_srs", "EPSG:4326", "-dim", "XY",
                                   "-where", where, "/vsistdout/", str(dataset)])
    return {f["properties"]["ID"]: f for f in json.loads(raw)["features"]}


class Route:
    def __init__(self, source):
        link = fetch(source, "A2_LINK", [LINK])[LINK]
        marks = fetch(source, "B2_SURFACELINEMARK", [LEFT, RIGHT])
        for key, field, kind in ((LEFT, "R_LinkID", "501"), (RIGHT, "L_LinkID", "505")):
            attrs = marks[key]["properties"]
            if attrs[field] != LINK or (attrs["Type"], attrs["Kind"]) != ("211", kind):
                raise ValueError("Source map differs from the trial's published lane pair")
        self.lon0, self.lat0 = link["geometry"]["coordinates"][0]
        self.north_scale = 111132
        self.east_scale = 111320 * math.cos(math.radians(self.lat0))

        def points(feature):
            return [((lon-self.lon0)*self.east_scale, (lat-self.lat0)*self.north_scale)
                    for lon, lat in feature["geometry"]["coordinates"]]

        self.center = points(link)
        self.markings = [points(marks[k]) for k in (LEFT, RIGHT)]
        self.stations = [0]
        for a, b in zip(self.center, self.center[1:]):
            self.stations.append(self.stations[-1] + math.dist(a, b))

    def pose(self, ms):
        station = 8 + SPEED * ms / 1000
        i = bisect_left(self.stations, station) - 1
        a, b = self.center[i:i+2]
        segment = self.stations[i+1] - self.stations[i]
        east, north = (b[0]-a[0])/segment, (b[1]-a[1])/segment
        along = station-self.stations[i]
        return a[0]+along*east, a[1]+along*north, east, north

    def model(self, pose, mismatch):
        east, north, de, dn = pose

        def sample_line(points):
            # Compact model Y points right. Intersect the source polyline with cross-sections
            # at the model's forward sample distances, preserving the map's curvature.
            projected = [((e-east)*de + (n-north)*dn, (e-east)*dn - (n-north)*de)
                         for e, n in points]
            if projected[0][0] > projected[-1][0]:
                projected.reverse()
            x, y = zip(*projected)
            if any(b <= a for a, b in zip(x, x[1:])):
                raise ValueError("Trial source doubles back across a model cross-section")
            result = []
            for d in DISTANCES:
                i = bisect_left(x, d)
                if i == 0 or i == len(x):
                    raise ValueError("Source geometry does not cover the trial lookahead")
                result.append(y[i-1]+(y[i]-y[i-1])*(d-x[i-1])/(x[i]-x[i-1]))
            return result

        left, right = [sample_line(mark) for mark in self.markings]
        if not -3 < left[0] < -.5 or not .5 < right[0] < 3:
            raise ValueError("Source boundaries do not bracket the directed A2 centerline")
        if mismatch:
            # A smooth 1.8 m bow through the middle of both boundaries keeps valid
            # camera width and confidence but disagrees with the surveyed road shape.
            bend = [1.8 * math.sin(math.pi * (min(30, max(2, d)) - 2) / 28) for d in DISTANCES]
            left = [y + dy for y, dy in zip(left, bend)]
            right = [y + dy for y, dy in zip(right, bend)]

        def xyz(y):
            # The compact parser transforms the camera origin to the vehicle origin.
            return dict(x=[d + 1.52 for d in DISTANCES], y=y, z=[0]*len(y))

        absent = dict(x=[], y=[], z=[])
        return dict(position=xyz(sample_line(self.center)), laneLines=[absent, xyz(left), xyz(right), absent],
                    velocity=dict(x=[SPEED]*33), laneLineProbs=[0,.98,.98,0],
                    roadEdges=[xyz([y-.5 for y in left]), xyz([y+.5 for y in right])])

    def sample(self, service, ms, seq, preview):
        pose = self.pose(ms)
        e, n, de, dn = pose
        lon, lat = self.lon0 + e/self.east_scale, self.lat0 + n/self.north_scale
        heading = math.degrees(math.atan2(de, dn)) % 360
        if service == "carrotNavi":
            return dict(schemaVersion=1, generation=seq+1, sessionId="synthetic-HD-trial", connected=True,
                        publishMonoTimeNanos=10**9+ms*10**6, vehicle=dict(meta=dict(present=True),
                        latitude=lat, longitude=lon, headingDeg=heading, speedKph=KPH, roadName="모의 주행 시험로"),
                        speed=dict(roadLimitValid=True, roadLimitKph=60))
        if service == "carrotMan":
            return dict(nRoadLimitSpeed=60, xPosLat=lat, xPosLon=lon, xPosAngle=heading, xPosSpeed=KPH)
        data = motion.sample(service, ms, seq, False)
        if service == "modelV2":
            data.update(self.model(pose, ms >= 1000*SWITCH))
        elif service == "gpsLocationExternal":
            data.update(latitude=lat, longitude=lon, speed=SPEED, bearingDeg=heading)
        elif service == "carState":
            data.update(vEgo=SPEED, vEgoCluster=SPEED, aEgo=0)
        elif service == "livePose":
            data["velocityDevice"]["x"] = SPEED
        elif service == "longitudinalPlan":
            data.update(speeds=[SPEED], accels=[0])
        return data


class Device(motion.Device):
    def __init__(self, args):
        super().__init__(args)
        if self.run("shell", "wm", "size") != "Physical size: 1024x600":
            raise ValueError("Select the native 1024×600 AVD")


async def screenshots(device, folder, start):
    loop = asyncio.get_running_loop()
    for offset, name in ((10, "matched"), (25, "fallback")):
        await asyncio.sleep(max(0, start + offset - loop.time()))
        await asyncio.to_thread(device.run, "shell", "screencap", "-p", "/data/local/tmp/hd-trial.png")
        await asyncio.to_thread(device.run, "pull", "/data/local/tmp/hd-trial.png", str(folder/(name + ".png")))


def ui_nodes(device):
    xml = "/data/local/tmp/hd-trial-window.xml"
    device.run("shell", "uiautomator", "dump", xml)
    return list(ElementTree.fromstring(device.run("shell", "cat", xml)).iter("node"))


def choose(device, predicate, scroll=False):
    for _ in range(12):
        for node in ui_nodes(device):
            if predicate(node) and node.get("enabled") == "true":
                x, y, r, b = map(int, re.findall(r"\d+", node.get("bounds")))
                if r > x and b > y:
                    device.run("shell", "input", "tap", str((x+r)//2), str((y+b)//2))
                    return
        if scroll:
            device.run("shell", "input", "swipe", "900", "470", "900", "210", "350")
        else:
            time.sleep(.3)
    raise RuntimeError("Requested app control was not found in the Android UI")


def replay_capture(device, folder):
    # Reopen the recorded ring, preserve it in settings, then choose the first
    # and only saved session at 1×. No recorded status bytes are injected.
    package = motion.PACKAGE
    device.run("shell", "am", "start", "-W", "-n", package+"/.OrbitActivity")
    device.run("shell", "am", "start", "-W", "-n", package+"/.MainActivity")
    choose(device, lambda n: n.get("text") == "지금까지 주행 보존", scroll=True)
    choose(device, lambda n: n.get("text") == "저장된 주행 기록 재생", scroll=True)
    choose(device, lambda n: n.get("resource-id") == "android:id/text1" and bool(n.get("text")))
    choose(device, lambda n: n.get("text") == "1배속")
    start = time.monotonic()
    for offset, name, label in ((9, "matched", "정밀차선"), (24, "fallback", "콤마 차선")):
        time.sleep(max(0, start + offset - time.monotonic()))
        nodes = ui_nodes(device)
        texts = [n.get("text", "") for n in nodes]
        if "주행 기록 재생" not in texts or not any(label in t for t in texts):
            raise ValueError(f"Expected replay {name}, saw {texts}")
        device.run("shell", "screencap", "-p", "/data/local/tmp/hd-replay.png")
        device.run("pull", "/data/local/tmp/hd-replay.png", str(folder / ("replay-" + name + ".png")))
        (folder / ("replay-" + name + ".json")).write_text(json.dumps(texts, ensure_ascii=False, indent=2))
    device.run("shell", "am", "force-stop", package)


def report_decisions(folder, primary):
    codes = ("unknown", "matched", "no_pose", "no_tile", "no_vision", "no_link",
             "no_boundary", "mismatch", "ambiguous")
    events, received = [], []
    for at, source, payload in motion.survey.read_segments(folder/"ring"):
        if source == 1:
            received.append(at)
        elif source == 15:
            version, code, cm = struct.unpack(">BBH", payload)
            if version != 1 or code >= len(codes):
                raise ValueError("Unknown HD diagnostic format")
            events.append((at, codes[code], cm))
    if not events:
        return None
    scheduled = [t for t, _ in primary]
    event_times = [t for t, _, _ in events]
    result = {}
    for phase, seconds in (("surveyed", range(3, 15)), ("bowed", range(19, 31))):
        counts, residuals = Counter(), []
        # Read state at the arrival of the first verified compact batch at or after
        # each scheduled second. App reports changes and one-second checkpoints.
        for t in seconds:
            at = received[bisect_left(scheduled, t)]
            i = bisect_right(event_times, at) - 1
            if i < 0 or at - event_times[i] > 2500:
                counts["unobserved"] += 1
                continue
            _, status, cm = events[i]
            counts[status] += 1
            if cm != 65535:
                residuals.append(cm)
        result[phase] = dict(samples=len(seconds), statuses=dict(counts),
                             min_cm=min(residuals, default=None), max_cm=max(residuals, default=None))
    return result


def write_fixture(encoder, route, path):
    """Small 2 Hz TMR for standalone production decoder tests. Uses no recorded user data."""
    version = b"synthetic-hd-fixture"
    origin = 1_000_000
    with path.open("xb") as out:
        out.write(struct.pack("<4sHHQQHHH", b"TMR1", 1, 30 + len(version), 1700000000000,
                              origin, 67, 63, len(version)) + version)
        for t in range(0, 1000 * DURATION, 500):
            for source, names in ((1, ("carState", "modelV2")), (2, ("carrotNavi",))):
                records = [encoder.encode_carrot_state_frame(name,
                           motion.drive.attributes(route.sample(name, t, t // 500, False)), t // 500)
                           for name in names]
                payload = encoder.encode_carrot_state_batch(records)
                out.write(struct.pack("<IBI", t, source, len(payload)) + payload)


async def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, required=True)
    parser.add_argument("--encoder", type=Path, required=True)
    parser.add_argument("--apk", type=Path, help="Required for emulator trials")
    parser.add_argument("--write-fixture", type=Path, help="Write a new portable synthetic TMR and exit")
    parser.add_argument("--out", type=Path, help="New emulator trial directory")
    parser.add_argument("--serial", default=os.getenv("ANDROID_SERIAL"))
    parser.add_argument("--port", type=int, default=18632)
    parser.add_argument("--capture", action="store_true", help="Collect screenshots on a separate run")
    parser.add_argument("--expect-hd", action="store_true", help="Require positive and mismatch phases")
    args = parser.parse_args()
    encoder = motion.drive.load_encoder(args.encoder)
    route = Route(args.source)
    if args.write_fixture:
        write_fixture(encoder, route, args.write_fixture)
        return
    if not args.apk or not args.out or not args.serial:
        parser.error("Emulator trials need --apk, --out and --serial (or ANDROID_SERIAL)")
    streams = motion.timelines(encoder, DURATION, False, route.sample)
    device = Device(args)
    hook = (lambda at: screenshots(device, args.out, at)) if args.capture else None
    row = await motion.run_trial(device, streams, "all", args.out, None, observe=hook)
    if args.capture:
        row = {k:v for k,v in row.items() if k in ("primary_messages","navigation_messages","receiver_span_ms")}
    row.update(apk_sha256=hashlib.sha256(args.apk.read_bytes()).hexdigest(), a2=LINK, b2=[LEFT, RIGHT],
               compact_sha256={",".join(sorted(names)): hashlib.sha256(b"".join(p for _,p in frames)).hexdigest()
                               for names,frames in streams.items()})
    decisions = report_decisions(args.out, streams[frozenset(motion.PRIMARY)])
    if decisions:
        row["hd_state_samples"] = decisions
    (args.out/"result.json").write_text(json.dumps(row, indent=2)+"\n")
    print(json.dumps(row), flush=True)
    if args.expect_hd or args.capture:
        if (not decisions or decisions["surveyed"]["statuses"] != {"matched": 12}
                or decisions["bowed"]["statuses"] != {"mismatch": 12}):
            raise ValueError("Synthetic station checkpoints differ from the expected HD states")
    if args.capture:
        replay_capture(device, args.out)


if __name__ == "__main__":
    asyncio.run(main())
