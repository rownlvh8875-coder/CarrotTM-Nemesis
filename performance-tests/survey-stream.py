#!/usr/bin/env python3
"""Play one minute of pinned synthetic compact traffic and check an emulator's TMR files."""
import argparse
import asyncio
from collections import Counter, defaultdict
import hashlib
import json
import math
from pathlib import Path
import struct
import sys
from urllib.parse import parse_qs, urlsplit

from websockets.asyncio.server import serve

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "recording-tests"))
import compact_drive as drive

EXTRA = ("selfdriveState", "gpsLocationExternal", "longitudinalPlan", "livePose")


# Historical controlled trials used source 3 and ran only the fullscreen view.
FULLSCREEN_TRIAL_SOURCES = (3, 11)


def survey_values(service, ms):
    t = ms / 1000
    speed = (52 + 9 * math.sin(t * .21)) / 3.6
    accel = .52 * math.cos(t * .21)
    if service == "selfdriveState":
        alert = 12 <= t % 20 < 14
        return dict(enabled=True, personality="standard", alertStatus="userPrompt" if alert else "normal",
                    alertSize="small" if alert else "none", alertType="synthetic" if alert else "",
                    alertText1="시험 알림" if alert else "", alertText2="")
    if service == "gpsLocationExternal":
        return dict(latitude=.5 + t * .0001, longitude=.5, altitude=75, speed=speed,
                    bearingDeg=2, bearingAccuracyDeg=1.1, speedAccuracy=.2, hasFix=True,
                    horizontalAccuracy=1.5, verticalAccuracy=3,
                    unixTimestampMillis=1700000000000 + ms)
    if service == "longitudinalPlan":
        return dict(accels=[accel], speeds=[speed], jerks=[.05], tFollow=1.7,
                    desiredDistance=39 + 9 * math.sin(.47 * t), myDrivingMode=1, xState=2,
                    trafficState=1, longitudinalPlanSource="lead0", cruiseTarget=60)
    if service == "livePose":
        def measurement(x, y, z):
            return dict(x=x, y=y, z=z, xStd=.02, yStd=.02, zStd=.03, valid=True)
        return dict(orientationNED=measurement(0, .01, .02 * math.sin(t)),
                    velocityDevice=measurement(speed, .1, 0),
                    accelerationDevice=measurement(accel, 0, 0),
                    angularVelocityDevice=measurement(0, 0, .02 * math.cos(t)),
                    inputsOK=True, posenetOK=True, sensorsOK=True, timestamp=1000000000 + ms * 1000000)
    raise ValueError(service)


def timelines(encoder, candidate):
    primary = drive.MAIN + (EXTRA if candidate else ())
    # The original fixture and sender batch all samples arriving within 6 ms.
    events = []
    for service in primary:
        period = round(1000 * encoder.compact_service_interval(service))
        for ms in range(0, drive.WINDOW_MS, period):
            seq = ms // period
            sample = survey_values(service, ms) if service in EXTRA else drive.values(service, ms, seq)
            frame = encoder.encode_carrot_state_frame(service, drive.attributes(sample), seq)
            events.append((ms, service, frame))
    events.sort()
    packets = []
    cursor = 0
    while cursor < len(events):
        deadline = events[cursor][0] + round(1000 * encoder.COMPACT_BATCH_WINDOW_SECONDS)
        records = []
        while cursor < len(events) and events[cursor][0] <= deadline:
            records.append(events[cursor][2])
            cursor += 1
        packets.append((deadline / 1000, encoder.encode_carrot_state_batch(records)))
    return {frozenset(primary): packets, frozenset(drive.NAV): drive.frames(encoder, drive.NAV)}


async def transmit(streams, port):
    clients = {}
    connected = asyncio.Event()

    async def subscribe(ws):
        request = urlsplit(ws.request.path)
        names = frozenset(parse_qs(request.query).get("services", [""])[0].split(","))
        if request.path != "/ws/compact_state" or names not in streams or names in clients:
            await ws.close(1008, "unexpected benchmark subscription")
            return
        clients[names] = ws
        if len(clients) == len(streams):
            connected.set()
        await ws.wait_closed()

    async with serve(subscribe, "127.0.0.1", port, compression=None):
        print("Ready", flush=True)
        await asyncio.wait_for(connected.wait(), 60)
        start = asyncio.get_running_loop().time() + .25
        await asyncio.gather(*(drive.playback(clients[names], timeline, start)
                               for names, timeline in streams.items()))
        await asyncio.sleep(2)
    print("Sent all scheduled packets", flush=True)


def read_segments(folder):
    files = sorted(folder.glob("segment-*.tmr"))
    if not files:
        raise ValueError(f"No TMR segments in {folder}")
    for path in files:
        data = path.read_bytes()
        magic, version, offset, _, mono = struct.unpack_from("<4sHHqq", data)
        if (magic, version) != (b"TMR1", 1):
            raise ValueError(path)
        while offset < len(data):
            elapsed, source, length = struct.unpack_from("<IBI", data, offset)
            offset += 9
            payload = data[offset:offset + length]
            if len(payload) != length:
                raise ValueError(f"Truncated record in {path}")
            yield mono + elapsed, source, payload
            offset += length


def analyze(encoder, streams, folder):
    expected = {2 if names == frozenset(drive.NAV) else 1: [p for _, p in seq]
                for names, seq in streams.items()}
    seen = Counter()
    byte_count = 0
    services = Counter()
    sizes = Counter()
    digests = defaultdict(hashlib.sha256)
    source_times = []
    windows = []
    id_names = {name_id: name for name, (name_id, _) in encoder.SERVICE_SCHEMAS.items()}
    for at, source, payload in read_segments(folder):
        if source in FULLSCREEN_TRIAL_SOURCES:
            fields = struct.unpack("<22I", payload)
            if fields[0] != 1:
                raise ValueError("Unknown performance format")
            windows.append((at, fields))
        if source not in expected:
            continue
        if seen[source] >= len(expected[source]) or expected[source][seen[source]] != payload:
            raise ValueError(f"Source {source}, message {seen[source]} differs from sender")
        seen[source] += 1
        byte_count += len(payload)
        source_times.append(at)
        offset = 6
        for _ in range(struct.unpack_from("<H", payload, 4)[0]):
            size, = struct.unpack_from("<I", payload, offset)
            offset += 4
            frame = payload[offset:offset + size]
            name = id_names[frame[4]]
            digests[name].update(frame)
            services[name] += 1
            sizes[name] += size
            offset += size
        if offset != len(payload):
            raise ValueError("Malformed recorded batch")
    if seen != {src: len(seq) for src, seq in expected.items()}:
        raise ValueError(f"Incomplete capture {seen}")
    # Omit startup and both edge windows; only OrbitActivity is launched on the test AVD.
    first = min(source_times)
    last = max(source_times)
    steady = [s for at, s in windows if first + 11000 <= at <= last - 1000 and s[2]]
    if len(steady) < 25:
        raise ValueError(f"Insufficient steady-state render windows: {len(steady)}")
    intervals = sum(s[2] for s in steady)
    total_us = sum(s[2] * s[4] for s in steady)
    return dict(verified_ws_messages=dict(seen), verified_ws_bytes=byte_count,
                payload_bytes_per_scheduled_s=byte_count / 60,
                receiver_span_ms=last - first, payload_bytes_per_receiver_s=byte_count * 1000 / (last - first),
                service_frames=dict(services), cvs1_bytes=dict(sizes),
                cvs1_stream_sha256={name: digest.hexdigest() for name, digest in digests.items()},
                steady_windows=len(steady), steady_draws=sum(s[1] for s in steady), intervals=intervals,
                active_fps=intervals * 1000000 / total_us,
                window_active_fps=[s[3] / 1000 for s in steady])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--encoder", type=Path, required=True)
    parser.add_argument("--candidate", action="store_true")
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--serve", type=int)
    mode.add_argument("--analyze", type=Path, help="directory containing the pulled TMR files")
    args = parser.parse_args()
    encoder = drive.load_encoder(args.encoder)
    streams = timelines(encoder, args.candidate)
    if args.serve is not None:
        asyncio.run(transmit(streams, args.serve))
    else:
        print(json.dumps(analyze(encoder, streams, args.analyze), indent=2, sort_keys=True))


if __name__ == "__main__":
    main()
