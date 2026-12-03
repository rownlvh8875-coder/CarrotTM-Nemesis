#!/usr/bin/env python3
"""Exercise live Canvas, compact recording and the paired-phone tile path on a disposable API 19 AVD."""
import argparse
import asyncio
from collections import Counter
from datetime import datetime, timezone
import hashlib
import heapq
import importlib.util
import json
import math
from pathlib import Path
import re
import subprocess
import threading
import time
from urllib.parse import parse_qs, urlsplit
from xml.etree import ElementTree

from websockets.asyncio.server import serve

spec = importlib.util.spec_from_file_location("motion", Path(__file__).with_name("motion-trial.py"))
motion = importlib.util.module_from_spec(spec)
spec.loader.exec_module(motion)
drive = motion.drive
PKG = motion.PACKAGE
FILES = f"/data/data/{PKG}/files"
RING = FILES + "/drive-logs/ring"
TILES = FILES + "/driving-scenery-v1"
WARMUP = 30
SYNTHETIC_CODE = "246813"
STRAIGHT = 63000
RADIUS = 770
LAT0 = 45.002
LON0 = .5
LON_SCALE = 111320 * math.cos(math.radians(LAT0))


def utc():
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds")


def route(t):
    # Integral of 96 + 14*sin(t/50) + 9*sin(t/11) km/h, around an oval.
    kmh = 96 + 14 * math.sin(t / 50) + 9 * math.sin(t / 11)
    dist = (96*t + 700*(1-math.cos(t/50)) + 99*(1-math.cos(t/11))) / 3.6
    curve = math.pi * RADIUS
    # First make a short loop. The next pass reuses its eastbound tiles from disk
    # after they have left the three-entry RAM window. The longer loop exceeds 256 tiles.
    short = 4500
    short_lap = 2*short + 2*curve
    length = short if dist < short_lap else STRAIGHT
    offset = dist if dist < short_lap else (dist-short_lap) % (2*length + 2*curve)
    if offset < length:
        east, north, bearing = offset, 0, 90
    elif offset < length + curve:
        angle = (offset - length) / RADIUS
        east, north = length + RADIUS*math.sin(angle), RADIUS*(1-math.cos(angle))
        bearing = 90 - math.degrees(angle)
    elif offset < 2*length + curve:
        east, north, bearing = 2*length + curve - offset, 2*RADIUS, 270
    else:
        angle = (offset - 2*length - curve) / RADIUS
        east, north = -RADIUS*math.sin(angle), RADIUS*(1+math.cos(angle))
        bearing = 270 - math.degrees(angle)
    return LAT0+north/111320, LON0+east/LON_SCALE, bearing % 360, kmh, dist


def sample(name, ms, seq):
    data = motion.sample(name, ms, seq, False)
    t = ms / 1000
    lat, lon, heading, kmh, _ = route(t)
    speed = kmh / 3.6
    accel = (14/50*math.cos(t/50) + 9/11*math.cos(t/11)) / 3.6
    if name == "carState":
        data.update(vEgo=speed, vEgoCluster=speed, aEgo=accel, standstill=False, brakeLights=accel < -.2)
    elif name == "carrotNavi":
        data["vehicle"].update(latitude=lat, longitude=lon, headingDeg=heading, speedKph=kmh)
        path = [route(t + k) for k in range(24)]
        data["route"].update(polyline=[dict(latitude=p[0], longitude=p[1]) for p in path],
                             remainingDistanceM=10000, remainingTimeSec=400)
    elif name == "gpsLocationExternal":
        data.update(latitude=lat, longitude=lon, bearingDeg=heading, speed=speed)
    elif name == "carrotMan":
        data.update(xPosLat=lat, xPosLon=lon, xPosAngle=heading, xPosSpeed=kmh,
                    nGoPosDist=10000, nGoPosTime=400)
    elif name == "modelV2":
        data["velocity"]["x"] = [speed] * 33
        for lead in data["leadsV3"]:
            lead["v"] = [speed]
    elif name == "livePose":
        data["velocityDevice"]["x"] = speed
        data["accelerationDevice"]["x"] = accel
    elif name == "longitudinalPlan":
        data.update(speeds=[speed], accels=[accel])
    elif name == "radarState":
        for targets in data.values():
            for obj in targets if isinstance(targets, list) else [targets]:
                if obj:
                    obj.update(vLead=speed, vLeadK=speed)
    return data


def tile_json(key):
    south = (key >> 32) / 240 - 90
    west = (key & 0xffffffff) / 192 - 180
    if not (-85 <= south < 85 and -180 <= west < 180):
        raise ValueError(key)
    features = []
    def add(kind, tags, **coords):
        features.append(dict(type=kind, id=len(features)+1, tags=tags, **coords))
    def pt(lat, lon):
        return dict(lat=lat, lon=lon)
    # Realistic mixed street furniture and building footprints across the tile and near the route.
    rows = 6 + ((key >> 32) + key) % 5
    cols = 6 + (key % 4)
    for row in range(rows):
        lat = south + (row + .5) / (rows*240)
        for col in range(cols):
            lon = west + (col + .5) / (cols*192)
            add("node", {"natural":"tree", "height":"7"}, **pt(lat, lon))
            dy, dx = .00009, .00013
            add("way", {"building":"yes", "height":str(5 + (row*3+col)%15)}, geometry=[
                pt(lat+dy, lon), pt(lat+2*dy, lon), pt(lat+2*dy, lon+dx), pt(lat+dy, lon+dx), pt(lat+dy, lon)])
    if key % 4 == 0:
        lat, lon = south+.0003, west+.0003
        add("way", {"landuse":"forest"}, geometry=[
            pt(lat,lon), pt(lat+.0003,lon), pt(lat+.0003,lon+.0005), pt(lat,lon+.0005), pt(lat,lon)])
    return json.dumps(dict(elements=features), separators=(",", ":")).encode()


class Supplier:
    def __init__(self, folder):
        self.requests = Counter()
        self.log = (folder / "tile-requests.jsonl").open("w", buffering=1)

    async def handle(self, reader, writer):
        try:
            request = (await asyncio.wait_for(reader.readuntil(b"\r\n\r\n"), 5)).decode("ascii")
            lines = request.split("\r\n")
            match = re.fullmatch(r"GET /tile/(\d+) HTTP/1\.[01]", lines[0])
            if not match or f"x-tm-code: {SYNTHETIC_CODE}" not in [line.lower() for line in lines[1:]]:
                status, payload = "403 Forbidden", b""
            else:
                key = int(match[1])
                payload = tile_json(key)
                status = "200 OK"
                self.requests[key] += 1
                self.log.write(json.dumps(dict(utc=utc(), key=key, bytes=len(payload))) + "\n")
            writer.write(f"HTTP/1.1 {status}\r\nContent-Type: application/json\r\nContent-Length: {len(payload)}\r\nConnection: close\r\n\r\n".encode() + payload)
            await writer.drain()
        finally:
            writer.close()
            await writer.wait_closed()


def prefs(device, folder):
    device.prepare("all", folder)
    xml = folder / "widget.xml"
    tree = ElementTree.parse(xml)
    root = tree.getroot()
    root.find("boolean[@name='driving_scenery']").set("value", "true")
    ElementTree.SubElement(root, "string", name="driving_map_phone").text = "10.0.2.2"
    ElementTree.SubElement(root, "string", name="driving_map_code").text = SYNTHETIC_CODE
    tree.write(xml, encoding="utf-8")
    device.run("push", str(xml), "/data/local/tmp/soak-driving.xml")
    path = f"/data/data/{PKG}/shared_prefs/widget.xml"
    device.run("shell", f"cat /data/local/tmp/soak-driving.xml > {path}")
    if ElementTree.tostring(ElementTree.fromstring(device.run("shell","cat",path))) != ElementTree.tostring(root):
        raise RuntimeError("Preference readback failed")


class GCLog:
    def __init__(self, device, folder):
        self.log = (folder / "events.log").open("w", buffering=1)
        self.counts = Counter()
        self.process = subprocess.Popen([*device.adb, "logcat", "-v", "brief", "dalvikvm:D", "AndroidRuntime:E",
                                         "ActivityManager:I", "*:S"], stdout=subprocess.PIPE, text=True)
        self.thread = threading.Thread(target=self.read, daemon=True)
        self.thread.start()

    def read(self):
        for line in self.process.stdout:
            match = re.search(r"/dalvikvm\(\s*(\d+)\): (GC_[A-Z_]+) ", line)
            if match:
                self.counts[int(match[1])] += 1
            if match or "FATAL EXCEPTION" in line or PKG in line:
                self.log.write(f"{utc()} {line}")

    def close(self):
        self.process.terminate()
        self.thread.join(5)
        self.log.close()


def inventory(device, directory, pattern, *, include_time=False):
    names = {}
    for line in device.run("shell", "ls", "-l", directory).splitlines():
        fields = line.split()
        if fields and re.fullmatch(pattern, fields[-1]):
            size = int(fields[-4])
            names[fields[-1]] = [size, *fields[-3:-1]] if include_time else size
    return names


def snapshot(device, folder, target, start, supplier, gc):
    requested = time.monotonic() - start
    wall = utc()
    if gc.process.poll() is not None or not gc.thread.is_alive():
        raise RuntimeError("GC logcat stream stopped before the sample")
    mem = device.run("shell","dumpsys","meminfo", PKG)
    (folder / f"mem-{target:05}.txt").write_text(mem + "\n")
    pid = int(re.search(r"MEMINFO in pid (\d+)", mem)[1])
    up = int(re.search(r"Uptime: \d+ Realtime: (\d+)", mem)[1])
    heaps = {}
    for name in ("Native", "Dalvik"):
        row = re.search(r"^\s*" + name + r" Heap\s+([\d ]+)", mem, re.M)
        heaps[name.lower()] = int(row[1].split()[-2])
    total = int(re.search(r"^\s*TOTAL\s+(\d+)", mem, re.M)[1])
    gc_total = gc.counts[pid]
    tiles = inventory(device, TILES, r"\d+\.tile", include_time=True)
    (folder / f"tiles-{target:05}.json").write_text(json.dumps(tiles, sort_keys=True) + "\n")
    ring = inventory(device, RING, r"segment-\d+\.tmr")
    req = supplier.requests.copy()
    return dict(target_s=target, observed_s=round(requested,3), utc=wall, collected_utc=utc(), realtime_ms=up, pid=pid,
                **heaps, total_pss_kib=total, gc_total=gc_total, tile_count=len(tiles),
                tile_bytes=sum(item[0] for item in tiles.values()), tile_requests=sum(req.values()), distinct_requested=len(req),
                ring_count=len(ring), ring_bytes=sum(ring.values()), ring_first=min(ring,default=""),
                ring_last=max(ring,default=""))


async def archive(device, folder, prior, final=False):
    # Closed segments are immutable. Copy only those written since the last inspection.
    names = sorted(await asyncio.to_thread(inventory, device, RING, r"segment-\d+\.tmr"))
    for name in names if final else names[:-1]:
        if name in prior:
            continue
        await asyncio.to_thread(device.run, "pull", RING + "/" + name, str(folder / "archive" / name))
        prior.add(name)


async def stream(client, encoder, names, start, until, out, stats):
    periods = {name: round(1000*encoder.compact_service_interval(name)) for name in names}
    schedule = [(0, name) for name in names]
    heapq.heapify(schedule)
    slack = round(1000*encoder.COMPACT_BATCH_WINDOW_SECONDS)
    while schedule[0][0] < until * 1000:
        deadline = schedule[0][0] + slack
        batch = []
        while schedule[0][0] <= deadline:
            ms, name = heapq.heappop(schedule)
            seq = ms // periods[name]
            value = sample(name, ms, seq)
            batch.append(encoder.encode_carrot_state_frame(name, drive.attributes(value), seq))
            heapq.heappush(schedule, (ms + periods[name], name))
        when = start + deadline/1000
        await asyncio.sleep(max(0, when-time.monotonic()))
        packet = encoder.encode_carrot_state_batch(batch)
        await client.send(packet)
        out.write(hashlib.sha256(packet).digest())
        stats["messages"] += 1
        stats["max_sender_lag_s"] = max(stats["max_sender_lag_s"], time.monotonic()-when)


async def run(args):
    folder = args.out
    folder.mkdir(parents=True, exist_ok=False)
    (folder / "archive").mkdir()
    encoder = drive.load_encoder(args.encoder)
    device = motion.Device(args)
    prefs(device, folder)
    supplier = Supplier(folder)
    gc = GCLog(device, folder)
    clients = {}
    ready = asyncio.Event()
    subscriptions = (frozenset(motion.PRIMARY), frozenset(motion.NAV))
    async def subscribe(ws):
        parsed = urlsplit(ws.request.path)
        names = frozenset(parse_qs(parsed.query).get("services",[""])[0].split(","))
        if parsed.path != "/ws/compact_state" or names not in subscriptions or names in clients:
            await ws.close(1008, "unexpected subscription")
            return
        clients[names] = ws
        if len(clients) == 2:
            ready.set()
        await ws.wait_closed()
    rows = []
    prior = set()
    meta = dict(apk_sha256=hashlib.sha256(args.apk.read_bytes()).hexdigest(), serial=args.serial,
                version=device.run("shell",f"dumpsys package {PKG} | grep versionName"), warmup_s=WARMUP,
                interval_s=args.interval, duration_s=args.seconds, source=args.source)
    supplier_server = await asyncio.start_server(supplier.handle, "127.0.0.1", 8765)
    try:
        async with supplier_server, serve(subscribe, "127.0.0.1", args.port, compression=None):
            device.run("shell","am","start","-n",PKG+"/.OrbitActivity")
            await asyncio.wait_for(ready.wait(), 60)
            if "u0 ImmersiveModeConfirmation}" in device.run("shell","dumpsys","window","windows"):
                if device.run("shell","wm","size") != "Physical size: 1024x600":
                    raise RuntimeError("Dismiss immersive tutorial on this test device")
                device.run("shell","input","tap","607","140")
            send_start = time.monotonic() + .25
            start = send_start + WARMUP
            async def collect():
                anchor = start
                for target in range(0, args.seconds+1, args.interval):
                    await asyncio.sleep(max(0, anchor+target-time.monotonic()))
                    row = await asyncio.to_thread(snapshot, device, folder, target, start, supplier, gc)
                    if not supplier.requests or not row["tile_count"] or not row["ring_count"]:
                        raise RuntimeError("Missing map requests, cache or recorded segments")
                    if target == 0:
                        anchor += row["observed_s"] + .02
                    rows.append(row)
                    (folder / "samples.json").write_text(json.dumps(rows, indent=2)+"\n")
                    print(json.dumps(row), flush=True)
                    if target < args.seconds:
                        await archive(device, folder, prior)
            stats = [{"messages":0,"max_sender_lag_s":0} for _ in subscriptions]
            (folder / "run.json").write_text(json.dumps(meta,indent=2)+"\n")
            with (folder/"sent-1.sha256bin").open("wb") as a, (folder/"sent-2.sha256bin").open("wb") as b:
                await asyncio.gather(collect(), *(stream(clients[n], encoder, n, send_start,
                    WARMUP+args.seconds+3, f, s) for n,f,s in zip(subscriptions,(a,b),stats)))
            await asyncio.sleep(2)
            meta.update(sender=stats, measured_seconds=round(rows[-1]["observed_s"] - rows[0]["observed_s"],3))
        device.run("shell","am","force-stop",PKG)
        await archive(device, folder, prior, True)
        meta["complete"] = True
        (folder/"run.json").write_text(json.dumps(meta,indent=2)+"\n")
    finally:
        gc.close()
        supplier.log.close()


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apk",type=Path,required=True)
    parser.add_argument("--encoder",type=Path,required=True)
    parser.add_argument("--out",type=Path,required=True)
    parser.add_argument("--serial",required=True)
    parser.add_argument("--source",required=True,help="Exact commit of the signed APK under test")
    parser.add_argument("--seconds",type=int,default=7200)
    parser.add_argument("--interval",type=int,default=600)
    parser.add_argument("--port",type=int,default=18476)
    args=parser.parse_args()
    if args.seconds <= 0 or not 1 <= args.interval <= 600 or args.seconds % args.interval:
        parser.error("Use positive duration and an interval of at most 600 s that divides it")
    asyncio.run(run(args))


if __name__=="__main__":
    main()
