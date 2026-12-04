#!/usr/bin/env python3
"""Run full-screen motion trials on a dedicated, root-ADB KitKat emulator.

Clears the test app before each trial and fixes the disposable emulator clock for night lighting.
Uses real compact subscriptions, preferences, recording and production Canvas draws.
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
import statistics
import struct
import subprocess
import sys
from urllib.parse import parse_qs, urlsplit

from websockets.asyncio.server import serve

ROOT = Path(__file__).resolve().parents[1]
survey_spec = importlib.util.spec_from_file_location("survey", ROOT / "performance-tests/survey-stream.py")
survey = importlib.util.module_from_spec(survey_spec)
survey_spec.loader.exec_module(survey)
drive = survey.drive

PACKAGE = "kr.carrot.tmwidget"
EFFECTS = ("dashes", "posts", "body", "flow")
CONFIGS = ("off", *EFFECTS, "all")
SPEEDS = (30, 60, 100, 0)
PLATEAU = 11
PRIMARY = (*drive.MAIN, *survey.EXTRA)
NAV = drive.NAV


def sample(service, milliseconds, seq, preview):
    t = milliseconds / 1000
    # Constant scene through the four plateaus. Only the motion clock and vehicle
    # velocity change, so the stop pair can be compared pixel for pixel.
    if preview:
        kph = SPEEDS[min(int(t / PLATEAU), len(SPEEDS) - 1)]
        accel = 0
        bend = .00145
        base_ms = 4000
    else:
        # Analytic derivative supplies signed m/s² for the body pitch; the
        # centerline alternates between left and right curves.
        kph = 68 + 26 * math.sin(t * .26)
        accel = 26 * .26 * math.cos(t * .26) / 3.6
        bend = .0022 * math.sin(t * .39)
        base_ms = milliseconds
    if service in survey.EXTRA:
        data = survey.survey_values(service, base_ms)
    else:
        data = drive.values(service, base_ms, seq)
    speed = kph / 3.6
    if service == "carState":
        data.update(vEgo=speed, vEgoCluster=speed, aEgo=accel, standstill=kph == 0,
                    brakeLights=accel < -.8, leftBlinker=False, steeringAngleDeg=bend * 3200)
    elif service == "modelV2":
        x = [110 * (i / 32) ** 1.6 for i in range(33)]

        def line(offset):
            return dict(x=x, y=[offset + bend * d * d for d in x], z=[0] * 33)

        data.update(position=line(0), velocity=dict(x=[speed] * 33),
                    laneLines=[line(o) for o in (-5.4, -1.8, 1.8, 5.4)],
                    laneLineProbs=[.97, .98, .98, .97], roadEdges=[line(-6.4), line(6.4)],
                    roadEdgeStds=[.12, .14])
        for lead in data["leadsV3"]:
            lead["v"] = [speed]
    elif service == "radarState":
        for targets in data.values():
            for target in targets if isinstance(targets, list) else [targets]:
                if target:
                    target.update(vLead=speed, vLeadK=speed, vRel=0)
    elif service == "carrotMan":
        data["xPosSpeed"] = kph
    elif service == "carrotNavi":
        data["vehicle"]["speedKph"] = kph
        data["publishMonoTimeNanos"] = 1_000_000_000 + milliseconds * 1_000_000
    elif service == "longitudinalPlan":
        data.update(speeds=[speed], accels=[accel])
    elif service == "gpsLocationExternal":
        data["speed"] = speed
    elif service == "livePose":
        data["velocityDevice"]["x"] = speed
        data["accelerationDevice"]["x"] = accel
    return data


def timelines(encoder, seconds, preview, sample_fn=None):
    sample_fn = sample if sample_fn is None else sample_fn
    result = {}
    slack = round(1000 * encoder.COMPACT_BATCH_WINDOW_SECONDS)
    for services in (PRIMARY, NAV):
        events = []
        for service in services:
            period = round(1000 * encoder.compact_service_interval(service))
            for ms in range(0, seconds * 1000, period):
                seq = ms // period
                value = sample_fn(service, ms, seq, preview)
                data = encoder.encode_carrot_state_frame(service, drive.attributes(value), seq)
                events.append((ms, service, data))
        events.sort()
        timeline = []
        i = 0
        while i < len(events):
            deadline = events[i][0] + slack
            batch = []
            while i < len(events) and events[i][0] <= deadline:
                batch.append(events[i][2])
                i += 1
            timeline.append((deadline / 1000, encoder.encode_carrot_state_batch(batch)))
        result[frozenset(services)] = timeline
    return result


def summarize(ring, streams, capture_only):
    messages = {1: [], 2: []}
    times = []
    windows = []
    for at, source, payload in survey.read_segments(ring):
        if source in survey.FULLSCREEN_TRIAL_SOURCES:
            fields = struct.unpack("<22I", payload)
            if fields[0] != 1:
                raise ValueError("Unknown performance payload")
            windows.append((at, fields))
        elif source in messages:
            messages[source].append(payload)
            times.append(at)
    for key, packets in streams.items():
        if messages[2 if key == frozenset(NAV) else 1] != [p for _, p in packets]:
            raise ValueError("TMR stream differs from the sender")
    verified = dict(primary_messages=len(messages[1]), navigation_messages=len(messages[2]),
                    receiver_span_ms=max(times) - min(times))
    if capture_only:
        return verified
    first, last = min(times), max(times)
    # Windows are stamped at publication. Leave the initial ~6 seconds and
    # final second outside measurement. Every selected window has active draws.
    selected = [fields for at, fields in windows if first + 7000 <= at <= last - 1000 and fields[2]]
    if len(selected) < 12:
        raise ValueError(f"Insufficient complete active windows: {len(selected)}")
    draws = sum(s[1] for s in selected)
    intervals = sum(s[2] for s in selected)
    fps = intervals * 1e6 / sum(s[2] * s[4] for s in selected)
    return dict(windows=len(selected), draws=draws, intervals=intervals, fps=round(fps, 3),
                mean_draw_ms=round(sum(s[1] * s[7] for s in selected) / draws / 1000, 3),
                median_window_p95_draw_ms=round(statistics.median(s[8] for s in selected) / 1000, 3),
                mean_road_ms=round(sum(s[1] * s[10] for s in selected) / draws / 1000, 3),
                mean_vehicle_ms=round(sum(s[1] * s[16] for s in selected) / draws / 1000, 3),
                **verified)


class Device:
    def __init__(self, args):
        self.adb = [str(Path(os.environ["ANDROID_SDK_ROOT"]) / "platform-tools/adb"), "-s", args.serial]
        self.port = args.port
        if not re.fullmatch(r"emulator-\d+", args.serial):
            raise ValueError("Select a dedicated emulator")
        if (self.run("shell", "getprop", "ro.kernel.qemu") != "1"
                or self.run("shell", "getprop", "ro.build.version.sdk") != "19"
                or "uid=0" not in self.run("shell", "id")):
            raise ValueError("Select a root-ADB API 19 emulator")
        if "Success" not in self.run("install", "-r", "-d", str(args.apk)):
            raise RuntimeError("Could not install APK")
        self.run("shell", "settings", "put", "global", "auto_time", "0")
        self.run("shell", "TZ=UTC date -s 20261203.020000")
        self.run("shell", "settings", "put", "system", "screen_off_timeout", "2147483647")
        self.run("shell", "input", "keyevent", "82")

    def run(self, *args):
        return subprocess.check_output([*self.adb, *args], text=True, stderr=subprocess.STDOUT).strip()

    def prepare(self, config, folder):
        if self.run("shell", "pm", "clear", PACKAGE) != "Success":
            raise RuntimeError("Could not initialize test package")
        uid = re.search(r"userId=(\d+)", self.run("shell", "dumpsys", "package", PACKAGE))[1]
        prefs = f"/data/data/{PACKAGE}/shared_prefs"
        settings = ['<string name="mode">manual</string><string name="host">10.0.2.2</string>',
                    f'<int name="port" value="{self.port}"/>']
        enabled = dict(drive_recording=True, automatic_camera=False, driving_scenery=False)
        enabled.update({f"motion_{name}": config in (name, "all") for name in EFFECTS})
        for name, value in enabled.items():
            settings.append(f'<boolean name="{name}" value="{str(value).lower()}"/>')
        xml = folder / "widget.xml"
        xml.write_text("<map>" + "".join(settings) + "</map>")
        self.run("push", str(xml), "/data/local/tmp/motion-trial.xml")
        self.run("shell", f"mkdir -p {prefs} && cat /data/local/tmp/motion-trial.xml > {prefs}/widget.xml"
                 f" && chown {uid}:{uid} {prefs} {prefs}/widget.xml && restorecon -R {prefs}")
        if self.run("shell", "cat", prefs + "/widget.xml") != xml.read_text():
            raise RuntimeError("Device preferences differ from the selected trial")


async def capture(output, display):
    # Capture the entire 1024×600 emulator window at its actual screen origin.
    # Warm up the live activity before starting each four-second clip.
    from PIL import ImageGrab

    match = re.fullmatch(r"([^+]+)\+(\d+),(\d+)", display)
    if not match:
        raise ValueError("Give the emulator window display and origin as :N+x,y")
    x, y = int(match[2]), int(match[3])
    rect = (x, y, x + 1024, y + 600)
    loop = asyncio.get_running_loop()
    start = loop.time()
    timestamps = []
    for i, kph in enumerate(SPEEDS):
        await asyncio.sleep(max(0, start + i * PLATEAU + 6 - loop.time()))
        process = await asyncio.create_subprocess_exec(
            "ffmpeg", "-nostdin", "-v", "error", "-f", "x11grab", "-draw_mouse", "0",
            "-video_size", "1024x600", "-framerate", "30", "-probesize", "32", "-i", display,
            "-t", "4", "-c:v", "libx264", "-threads", "2", "-preset", "veryfast", "-crf", "16",
            "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(output / f"{kph}.mp4"))
        for frame, offset in enumerate((7.0, 7.4, 7.8), start=1):
            await asyncio.sleep(max(0, start + i * PLATEAU + offset - loop.time()))
            shot = ImageGrab.grab(rect, xdisplay=match[1])
            name = f"{kph}-{frame}.png"
            timestamps.append(dict(file=name, seconds=round(loop.time() - start, 3)))
            shot.save(output / name)
        if await process.wait():
            raise RuntimeError("Screen capture failed")
    (output / "capture-times.json").write_text(json.dumps(timestamps, indent=2) + "\n")


def count_dashes(folder):
    # The fixed camera sees the near left divider at this scanline throughout
    # the capture fixture. Count transitions from asphalt to a bright marking.
    counts = {}
    for kph in SPEEDS:
        pixels = subprocess.check_output([
            "ffmpeg", "-v", "error", "-threads", "1", "-i", str(folder / f"{kph}.mp4"),
            "-vf", "format=gray,crop=58:1:440:328", "-threads", "1", "-f", "rawvideo", "pipe:1"])
        if len(pixels) != 120 * 58:
            raise ValueError("Expected 120 capture frames at 30 fps")
        bright = [max(pixels[i:i+58]) > 125 for i in range(0, len(pixels), 58)]
        counts[kph] = sum(not a and b for a, b in zip(bright, bright[1:]))
    return counts


async def run_trial(device, streams, config, folder, display, observe=None):
    folder.mkdir()
    device.prepare(config, folder)
    clients = {}
    ready = asyncio.Event()

    async def client(ws):
        url = urlsplit(ws.request.path)
        names = frozenset(parse_qs(url.query).get("services", [""])[0].split(","))
        if url.path != "/ws/compact_state" or names not in streams or names in clients:
            await ws.close(1008, "Unexpected subscription")
            return
        clients[names] = ws
        if len(clients) == len(streams):
            ready.set()
        await ws.wait_closed()

    async with serve(client, "127.0.0.1", device.port, compression=None):
        device.run("shell", "am", "start", "-n", PACKAGE + "/.OrbitActivity")
        await asyncio.wait_for(ready.wait(), 60)
        # KitKat caches immersive confirmations in the window manager. A secure
        # settings write alone cannot dismiss the blue onboarding window.
        await asyncio.sleep(1)
        prompt = "u0 ImmersiveModeConfirmation}"
        if prompt in device.run("shell", "dumpsys", "window", "windows"):
            size = device.run("shell", "wm", "size")
            density = device.run("shell", "wm", "density")
            if size != "Physical size: 1024x600" or density != "Physical density: 160":
                raise RuntimeError("Dismiss the first-use Android full-screen tutorial for this display size.")
            device.run("shell", "input", "tap", "607", "140")  # System OK button on the fixture display
            await asyncio.sleep(.5)
            if prompt in device.run("shell", "dumpsys", "window", "windows"):
                raise RuntimeError("Android full-screen tutorial is still visible")
        start = asyncio.get_running_loop().time()
        tasks = [drive.playback(clients[key], seq, start) for key, seq in streams.items()]
        if display:
            tasks.append(capture(folder, display))
        if observe is not None:
            tasks.append(observe(start))
        await asyncio.gather(*tasks)
        await asyncio.sleep(2)
    device.run("shell", "am", "force-stop", PACKAGE)
    device.run("pull", f"/data/data/{PACKAGE}/files/drive-logs/ring", str(folder / "ring"))
    result = summarize(folder / "ring", streams, bool(display))
    if display:
        result["visible_divider_entries"] = count_dashes(folder)
    return result


async def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--serial", default=os.environ.get("ANDROID_SERIAL"), required="ANDROID_SERIAL" not in os.environ)
    parser.add_argument("--apk", type=Path, required=True)
    parser.add_argument("--encoder", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True, help="New directory for recordings and results")
    parser.add_argument("--port", type=int, default=18476)
    parser.add_argument("--rounds", type=int, default=2)
    parser.add_argument("--seconds", type=int, default=29)
    parser.add_argument("--configs", type=lambda s: s.split(","), help="Comma-separated effect configurations")
    parser.add_argument("--capture", metavar="X11_INPUT", help="Separate all-on native clips, e.g. :96+100,100")
    args = parser.parse_args()
    configs = args.configs or (("all",) if args.capture else CONFIGS)
    if any(c not in CONFIGS for c in configs) or args.seconds < 24 or args.rounds < 1:
        parser.error("Use supported configurations, at least 24 s per trial and at least one round")
    args.out.mkdir(parents=True, exist_ok=False)
    device = Device(args)
    encoder = drive.load_encoder(args.encoder)
    streams = timelines(encoder, PLATEAU * len(SPEEDS) if args.capture else args.seconds, bool(args.capture))
    result = dict(apk_sha256=hashlib.sha256(args.apk.read_bytes()).hexdigest(), trials=[])
    for i in range(1 if args.capture else args.rounds):
        order = configs if i % 2 == 0 else tuple(reversed(configs))
        for cfg in order:
            folder = args.out / f"{i + 1}-{cfg}"
            print(f"Running {folder.name}", flush=True)
            row = await run_trial(device, streams, cfg, folder, args.capture)
            row.update(config=cfg, round=i + 1)
            result["trials"].append(row)
            (args.out / "summary.json").write_text(json.dumps(result, indent=2) + "\n")
            print(json.dumps(row), flush=True)


if __name__ == "__main__":
    asyncio.run(main())
