#!/usr/bin/env python3
"""Film one fictional 1.5 km tunnel and an underpass on a dedicated API 19 AVD.

The signed app receives ordinary compact WebSockets and a saved map. The scenario
withholds every source of GPS position for 90 s while wheel speed stays available.
"""
import argparse
import asyncio
import hashlib
import importlib.util
import json
import math
import os
from pathlib import Path
import re
import shlex
import shutil
import struct
import subprocess
import tempfile
from urllib.parse import parse_qs, urlsplit

from PIL import ImageGrab
from websockets.asyncio.server import serve

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("motion_trial", ROOT / "performance-tests/motion-trial.py")
motion = importlib.util.module_from_spec(spec)
spec.loader.exec_module(motion)
drive = motion.drive

SPEED_MPS = 15
TUNNEL_M = 1500
UNDERPASS_START, UNDERPASS_END = 1620, 1780
LOSS_START, LOSS_END = 12.5, 102.5
DURATION = 129
STILLS = [(6.5, "before-tunnel"), (58, "mid-tunnel"), (106.5, "before-exit"), (121, "underpass")]
# Fictional eastbound road near 0.5 N, 0.5 E. Match the saved area's WGS84 scale.
ORIGIN = .5
LAT_ANGLE = math.radians(ORIGIN)
W = math.sqrt(1 - .0066943799901413165 * math.sin(LAT_ANGLE) ** 2)
METRES_LON = math.pi / 180 * 6378137 * math.cos(LAT_ANGLE) / W
METRES_LAT = math.pi / 180 * 6378137 * (1 - .0066943799901413165) / W ** 3


def point(east, north=0):
    return dict(lat=ORIGIN + north / METRES_LAT, lon=ORIGIN + east / METRES_LON)


def map_json():
    features = []

    def way(tags, vertices):
        features.append(dict(type="way", id=len(features) + 1, tags=tags, geometry=vertices))

    for start, end, name in ((0, TUNNEL_M, "모의 해솔터널"), (UNDERPASS_START, UNDERPASS_END, "모의 새빛지하차도")):
        way(dict(highway="primary", tunnel="yes", name=name, width="13", lanes="3"),
            [point(x) for x in range(start, end, 20)] + [point(end)])

    for x in (-80, -45, -16, 1518, 1548, 1578, 1600, 1796, 1828):
        for side in (-1, 1):
            side_x = x + (8 if side < 0 else 0)
            vertices = [point(side_x + along, side * (27 + lateral))
                        for along, lateral in ((0, 0), (14, 0), (14, 9), (0, 9), (0, 0))]
            way(dict(building="yes", height="10"), vertices)
            features.append(dict(type="node", id=len(features) + 1, tags=dict(natural="tree"),
                                 **point(side_x - 3, 13 * side)))

    return dict(bounds=dict(south=point(0, -80)["lat"], west=point(-135)["lon"],
                            north=point(0, 80)["lat"], east=point(1850)["lon"]), elements=features)


def make_map(out, android_jar):
    if hashlib.sha256(android_jar.read_bytes()).hexdigest() != "5c68ab0a11d6f46e303505e75da62215f45b6a46ff7877441a31d527899359f9":
        raise ValueError("Provide the pinned KitKat JsonReader jar used by map-io-tests/test-maps.sh")
    source = out / "fixture-map.json"
    cache = out / "scenery-v1.bin"
    source.write_text(json.dumps(map_json(), ensure_ascii=False))
    classpath = os.pathsep.join(map(str, [android_jar, *sorted((ROOT / "app/libs").glob("*.jar"))]))
    with tempfile.TemporaryDirectory() as classes:
        compiler = ["javac"] if shutil.which("javac") else ["java", "-m", "jdk.compiler/com.sun.tools.javac.Main"]
        subprocess.run([*compiler, "-encoding", "UTF-8", "-source", "8", "-target", "8", "-Xlint:-options",
                        "-classpath", classpath, "-sourcepath", str(ROOT / "app/src/main/java"), "-d", classes,
                        str(ROOT / "performance-tests/PassageFixtureMap.java")], check=True)
        subprocess.run(["java", "-classpath", classes + os.pathsep + classpath, "kr.carrot.tmwidget.PassageFixtureMap",
                        str(source), str(cache)], check=True)
    return cache


def station(t):
    # The recovered GPS position is deliberately 6 m ahead of the wheel-speed integral.
    return -120 + SPEED_MPS * t + (6 if t >= LOSS_END else 0)


def sample(service, t, seq):
    fixed = not LOSS_START <= t < LOSS_END
    pose = point(station(t))
    if service == "carrotNavi":
        return dict(schemaVersion=1, generation=seq + 1, sessionId="synthetic-passage",
                    publishMonoTimeNanos=1_000_000_000 + round(t * 1e9), connected=True,
                    vehicle=dict(meta=dict(present=fixed), latitude=pose["lat"] if fixed else 0,
                                 longitude=pose["lon"] if fixed else 0, headingDeg=90 if fixed else 0,
                                 speedKph=SPEED_MPS * 3.6, roadName="모의 주행 시험로" if fixed else ""),
                    speed=dict(roadLimitValid=True, roadLimitKph=60))
    if service == "carrotMan":
        return dict(nRoadLimitSpeed=60)  # No fallback navigation coordinates.
    if service == "gpsLocationExternal":
        return dict(hasFix=fixed, latitude=pose["lat"] if fixed else 0, longitude=pose["lon"] if fixed else 0,
                    speed=SPEED_MPS, bearingDeg=90 if fixed else 0)
    if service == "carState":
        return dict(vEgo=SPEED_MPS, vEgoCluster=SPEED_MPS, aEgo=0, gearShifter="drive")
    if service == "modelV2":
        model = drive.values(service, 0, seq)
        model["velocity"]["x"] = [SPEED_MPS] * 33
        model["leadsV3"] = []
        return model
    if service == "radarState":
        lead = dict(dRel=45 + 2 * math.sin(t / 11), yRel=0, vRel=0, vLead=SPEED_MPS,
                    vLeadK=SPEED_MPS, radarTrackId=11, status=True, radar=True, modelProb=.98)
        return dict(leadOne=lead, leadsCenter=[lead])
    raise ValueError(service)


def frames(encoder):
    # Each service arrives at 10 Hz except the pinned 2 Hz rich-navigation service.
    streams = {}
    for subscription, emitted, ticks in ((motion.PRIMARY, (*drive.MAIN, "gpsLocationExternal"), 10),
                                          (motion.NAV, motion.NAV, 2)):
        packets = []
        for seq in range(DURATION * ticks):
            t = seq / ticks
            records = [encoder.encode_carrot_state_frame(s, drive.attributes(sample(s, t, seq)), seq)
                       for s in emitted]
            packets.append((t, encoder.encode_carrot_state_batch(records)))
        streams[frozenset(subscription)] = packets
    return streams


def prepare(device, args):
    if device.run("shell", "wm", "size") != "Physical size: 1024x600":
        raise ValueError("Use the native 1024×600 emulator at 1:1 display scale")
    device.prepare("all", args.out)
    cache = make_map(args.out, args.android_jar)
    # Install only the catalogue created by the production JSON reader and storage writer.
    uid = re.search(r"userId=(\d+)", device.run("shell", "dumpsys", "package", motion.PACKAGE))[1]
    app_files = f"/data/data/{motion.PACKAGE}/files"
    remote = app_files + "/" + cache.name
    device.run("shell", "mkdir", "-p", app_files)
    device.run("push", str(cache), remote)
    device.run("shell", f"chown {uid}:{uid} {app_files} {remote} && restorecon -R {app_files}")
    display, x, y = re.fullmatch(r"(:\d+)\+(\d+),(\d+)", args.capture).groups()
    window = subprocess.check_output(["xwininfo", "-display", display, "-root", "-tree"], text=True)
    emulator_id = args.serial.split("-")[1]
    if not re.search(fr'"Android Emulator - [^"]*:{emulator_id}".* 1024x600\+{x}\+{y}\s', window):
        raise ValueError("X11 display and offset must identify the selected emulator window")
    return display, int(x), int(y)


async def stock_bridge(device, start):
    # The production stock-position diagnostic reads a GRT status file, independently
    # of the compact navigation socket. Use the guest wall clock for its freshness checks.
    path = "/data/local/tmp/carrotbridge_status.json"
    temporary = path + ".passage-trial"
    for existing in (path, temporary, "/dev/hkg_tmp/carrotbridge_status.json"):
        if device.run("shell", f"if [ -e {existing} ]; then echo busy; fi") == "busy":
            raise RuntimeError("Use a disposable emulator without an active stock bridge")

    loop = asyncio.get_running_loop()
    try:
        for offset in range(DURATION):
            t = offset + .5
            await asyncio.sleep(max(0, start + t - loop.time()))
            fixed = not LOSS_START <= t < LOSS_END
            pose = point(station(t))
            epoch = int(await asyncio.to_thread(device.run, "shell", "date", "+%s"))
            packet = dict(epochTime=epoch, vpPosPointLat=pose["lat"] if fixed else 0,
                          vpPosPointLon=pose["lon"] if fixed else 0, nPosAngle=90 if fixed else 0,
                          nPosSpeed=SPEED_MPS * 3.6)
            status = dict(timestampMs=epoch * 1000, commaTxEnabled=True, commaAlive=True,
                          discoveredCarrotIp="10.0.2.2", lastPacket=packet)
            payload = shlex.quote(json.dumps(status, separators=(",", ":")))
            command = f"echo {payload} > {temporary} && chmod 644 {temporary} && mv {temporary} {path} && echo ok"
            if await asyncio.to_thread(device.run, "shell", command) != "ok":
                raise RuntimeError("Could not publish the synthetic stock-position status")
    finally:
        await asyncio.to_thread(device.run, "shell", "rm", "-f", temporary, path)


def timing_report(ring):
    primary = []
    windows = []
    completed = []
    for at, source, payload in motion.survey.read_segments(ring):
        if source == 1:
            primary.append(at)
        elif source in motion.survey.FULLSCREEN_TRIAL_SOURCES:
            fields = struct.unpack("<22I", payload)
            if fields[0] == 1 and fields[2] > 0:
                windows.append((at, fields[6]))
        elif source == 9:
            state, loss_ms = struct.unpack("<BI", payload)
            if state == 3:
                raise ValueError(f"App interrupted the tunnel measurement at {loss_ms} ms")
            if state == 2:
                completed.append(loss_ms)
    # Stock reports are polled every two seconds. The underpass has no loss.
    if len(completed) != 2 or not (85000 <= completed[0] <= 95000 and completed[1] <= 2500):
        raise ValueError(f"Unexpected completed stock-position losses (ms): {completed}")
    outage_windows = [max_us for at, max_us in windows
                      if LOSS_START * 1000 <= at - primary[0] < LOSS_END * 1000]
    return dict(measured_stock_loss_ms=dict(tunnel=completed[0], underpass=completed[1]),
                max_primary_interval_ms=max(b - a for a, b in zip(primary, primary[1:])),
                max_outage_frame_interval_ms=round(max(outage_windows) / 1000, 1))


async def record(args, start, region):
    loop = asyncio.get_running_loop()
    display, x, y = region
    process = await asyncio.create_subprocess_exec(
        "ffmpeg", "-nostdin", "-v", "error", "-f", "x11grab", "-draw_mouse", "0", "-video_size", "1024x600",
        "-framerate", "24", "-probesize", "32", "-i", args.capture, "-t", str(DURATION + .6), "-c:v", "libx264",
        "-threads", "2", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
        str(args.out / "long-passage.mp4"))
    snapshots = []
    try:
        for seconds, name in STILLS:
            await asyncio.sleep(max(0, start + seconds - loop.time()))
            at = loop.time() - start
            shot = ImageGrab.grab((x, y, x + 1024, y + 600), xdisplay=display)
            shot.save(args.out / (name + ".png"))
            snapshots.append(dict(file=name + ".png", stream_seconds=round(at, 3),
                                  fixture_station_m=round(station(at), 1)))
        if await process.wait():
            raise RuntimeError("ffmpeg capture failed")
    finally:
        if process.returncode is None:
            process.terminate()
            await process.wait()
    return snapshots


async def trial(args):
    args.out.mkdir(parents=True, exist_ok=False)
    device = motion.Device(args)
    region = prepare(device, args)
    streams = frames(drive.load_encoder(args.encoder))
    clients = {}
    ready = asyncio.Event()

    async def client(ws):
        request = urlsplit(ws.request.path)
        names = frozenset(parse_qs(request.query).get("services", [""])[0].split(","))
        if request.path != "/ws/compact_state" or names not in streams or names in clients:
            await ws.close(1008, "Unexpected subscription")
            return
        clients[names] = ws
        if len(clients) == len(streams):
            ready.set()
        await ws.wait_closed()

    async with serve(client, "127.0.0.1", args.port, compression=None):
        device.run("shell", "am", "start", "-n", motion.PACKAGE + "/.OrbitActivity")
        await asyncio.wait_for(ready.wait(), 60)
        await asyncio.sleep(2)
        prompt = "u0 ImmersiveModeConfirmation}"
        if prompt in device.run("shell", "dumpsys", "window", "windows"):
            if device.run("shell", "wm", "density") != "Physical density: 160":
                raise ValueError("Dismiss the Android first-use full-screen prompt")
            device.run("shell", "input", "tap", "607", "140")
            await asyncio.sleep(.5)
            if prompt in device.run("shell", "dumpsys", "window", "windows"):
                raise RuntimeError("Android first-use prompt is still visible")
        start = asyncio.get_running_loop().time() + .5
        snapshots, *_ = await asyncio.gather(record(args, start, region), stock_bridge(device, start),
            *(drive.playback(clients[names], packets, start) for names, packets in streams.items()))
        await asyncio.sleep(.5)
    device.run("shell", "am", "force-stop", motion.PACKAGE)
    device.run("pull", f"/data/data/{motion.PACKAGE}/files/drive-logs/ring", str(args.out / "ring"))
    verified = motion.summarize(args.out / "ring", streams, True)
    report = dict(apk_sha256=hashlib.sha256(args.apk.read_bytes()).hexdigest(), sdk=19,
                  native_size=[1024, 600], stream_seconds=DURATION, tunnel_metres=TUNNEL_M,
                  speed_kph=54, gps_loss_stream_seconds=[LOSS_START, LOSS_END], recovery_offset_m=6,
                  underpass_metres=UNDERPASS_END-UNDERPASS_START, screenshots=snapshots,
                  **timing_report(args.out / "ring"), **verified)
    (args.out / "capture.json").write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--serial", required=True)
    parser.add_argument("--apk", type=Path, required=True)
    parser.add_argument("--encoder", type=Path, required=True)
    parser.add_argument("--android-jar", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True, help="New folder for captures and intermediate files")
    parser.add_argument("--port", type=int, default=18486)
    parser.add_argument("--capture", required=True, metavar=":DISPLAY+X,Y")
    asyncio.run(trial(parser.parse_args()))
