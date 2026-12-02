#!/usr/bin/env python3
"""Synthetic 60-second compact stream. Python 3.10+, websockets 13+.

Obtain the upstream Python encoder with the --encoder-url option and curl.
The exact commit and SHA-256 are checked before import. No drive data is read.
Use --measure for a paced loopback receiver, or --serve PORT for an emulator.
"""
import argparse
import asyncio
import hashlib
import importlib.util
import json
import math
from pathlib import Path
from types import SimpleNamespace
import struct
from collections import Counter
from urllib.parse import parse_qs, urlsplit

from websockets.asyncio.client import connect
from websockets.asyncio.server import serve
from websockets.exceptions import ConnectionClosed

REV = "dee6cc5dc86fd98b9d8fe76fdba9d154c2ecc056"
ENCODER_URL = f"https://raw.githubusercontent.com/rownlvh8875-coder/carrotpilot-autotune/{REV}/openpilot/selfdrive/carrot/realtime/compact_state.py"
ENCODER_SHA = "5dcbe5c732e5d273042a499e1885c2e4eed28d059dafac671a4ce32d50c1b38e"
MAIN = ("carState", "modelV2", "radarState", "carrotMan")
NAV = ("carrotNavi",)
INTERVAL = {"carState": 16, "modelV2": 50, "radarState": 50, "carrotMan": 100, "carrotNavi": 500}
WINDOW_MS = 60_000


def load_encoder(path):
    src = Path(path)
    if hashlib.sha256(src.read_bytes()).hexdigest() != ENCODER_SHA:
        raise ValueError("Encoder SHA-256 does not match pinned source")
    spec = importlib.util.spec_from_file_location("synthetic_reference_encoder", src)
    encoder = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(encoder)
    for service, ms in INTERVAL.items():
        assert round(1000 * encoder.compact_service_interval(service)) == ms
    return encoder


def values(service, ms, sequence):
    t = ms / 1000
    speed = 52 + 9 * math.sin(t * 0.21)
    lead_d = 39 + 9 * math.sin(0.47 * t)
    turn = 390 - int(t * 12) % 350
    if service == "carState":
        return dict(
            vEgo=speed / 3.6,
            vEgoCluster=speed / 3.6,
            aEgo=0.52 * math.cos(t * 0.21),
            gearShifter="drive",
            brakeLights=int(t) % 14 == 0,
            leftBlinker=6 <= int(t) % 14 < 8,
        )
    if service == "modelV2":
        x = [1.52 + 110 * (i / 32) ** 1.6 for i in range(33)]
        bend = 0.00065 * math.sin(t * 0.12)

        def xyz(offset):
            return dict(x=x, y=[offset + bend * distance**2 for distance in x], z=[0] * 33)

        leads = [
            dict(prob=p, x=[lead_d + j * 1.2 for j in range(6)], y=[0.15], v=[speed / 3.6])
            for p in (0.93, 0.72, 0.48)
        ]
        return dict(
            frameId=sequence,
            frameIdExtra=sequence,
            position=xyz(0),
            velocity={"x": [speed / 3.6] * 33},
            laneLines=[xyz(o) for o in (-5.4, -1.8, 1.8, 5.4)],
            laneLineProbs=[0.76, 0.98, 0.97, 0.7],
            laneLineStds=[0.3, 0.1, 0.1, 0.3],
            roadEdges=[xyz(-7.0), xyz(7.0)],
            roadEdgeStds=[0.2, 0.24],
            leadsV3=leads,
            modelExecutionTime=0.027,
        )
    if service == "radarState":

        def lead(distance, lateral, track):
            return dict(
                dRel=distance,
                yRel=lateral,
                vRel=-0.5,
                vLead=speed / 3.6 - 0.5,
                vLeadK=speed / 3.6 - 0.5,
                radarTrackId=track,
                status=True,
                radar=True,
                modelProb=0.95,
            )

        center = lead(lead_d, 0.12, 11)
        n = int(t / 5) % 4
        left = [lead(19 + 12 * j, 3.6, 20 + j) for j in range(n)]
        right = [lead(27 + 14 * j, -3.6, 28 + j) for j in range((n + 1) % 3)]
        return dict(
            leadOne=center,
            leadTwo=lead(lead_d + 16, 0.1, 12),
            leadLeft=left[0] if left else {},
            leadRight=right[0] if right else {},
            leadsLeft=left,
            leadsCenter=[center],
            leadsRight=right,
        )
    if service == "carrotMan":
        return dict(
            activeCarrot=1,
            nRoadLimitSpeed=60,
            xTurnInfo=1,
            xDistToTurn=turn,
            xSpdType=1,
            xSpdLimit=60,
            xSpdDist=turn,
            szPosRoadName="가상 시험로",
            szTBTMainText="좌회전",
            xPosLat=0.5 + t * 0.0001,
            xPosLon=0.5,
            xPosAngle=0,
            xPosSpeed=speed,
            nGoPosDist=1800 - int(t * 12),
            nGoPosTime=120 - int(t),
            vehicleNaviActive=True,
        )
    pos = 0.5 + t * 0.0001
    meta = {"present": True}
    lane = dict(meta=meta, count=3, distanceM=turn, visible=True, available=[1, 1, 0])
    return dict(
        schemaVersion=1,
        generation=sequence + 1,
        sessionId="synthetic-fixture",
        publishMonoTimeNanos=1_000_000_000 + ms * 1_000_000,
        connected=True,
        vehicle=dict(meta=meta, latitude=pos, longitude=0.5, speedKph=speed, roadName="가상 시험로"),
        guidanceCurrent=dict(
            meta=meta, distanceM=turn, turnType=12, mainText="좌회전", roadName="모의도로"
        ),
        laneCurrent=lane,
        laneAhead=[lane],
        speed=dict(roadLimitValid=True, roadLimitKph=60),
        route=dict(
            meta=meta,
            remainingDistanceM=1800 - int(t * 12),
            remainingTimeSec=120 - int(t),
            polyline=[dict(latitude=pos + 0.0001 * j, longitude=0.5) for j in range(24)],
        ),
        navigationStatus=dict(guidanceActive=True, routePresent=True),
    )


def attributes(value):
    # The reference encoder reads cereal-style attributes, including nested structs.
    if isinstance(value, dict):
        return SimpleNamespace(**{key: attributes(item) for key, item in value.items()})
    if isinstance(value, list):
        return [attributes(item) for item in value]
    return value


def frames(encoder, services, cycle=0):
    events = sorted((ms, s) for s in services for ms in range(0, WINDOW_MS, INTERVAL[s]))
    result = []
    cursor = 0
    batch_window = round(1000 * encoder.COMPACT_BATCH_WINDOW_SECONDS)
    while cursor < len(events):
        deadline = events[cursor][0] + batch_window
        records = []
        while cursor < len(events) and events[cursor][0] <= deadline:
            ms, service = events[cursor]
            seq = ms // INTERVAL[service]
            sample = values(service, ms, seq)
            if service == "carrotNavi":
                sample["generation"] += cycle * (WINDOW_MS // INTERVAL[service])
                sample["publishMonoTimeNanos"] += cycle * WINDOW_MS * 1_000_000
            record = encoder.encode_carrot_state_frame(service, attributes(sample), seq)
            minimum = {
                "carState": 75,
                "modelV2": 1500,
                "radarState": 325,
                "carrotNavi": 450,
                "carrotMan": 120,
            }
            assert len(record) >= minimum[service], (service, len(record))
            records.append(record)
            cursor += 1
        result.append((deadline / 1000, encoder.encode_carrot_state_batch(records)))
    return result


async def playback(ws, timeline, start):
    clock = asyncio.get_running_loop()
    for ts, payload in timeline:
        await asyncio.sleep(max(0, start + ts - clock.time()))
        await ws.send(payload)


def observe(data, totals):
    assert data[:4] == b"CVB1"
    (n,) = struct.unpack_from("<H", data, 4)
    offset = 6
    for _ in range(n):
        (size,) = struct.unpack_from("<I", data, offset)
        offset += 4
        assert data[offset : offset + 4] == b"CVS1"
        service = totals["ids"][data[offset + 4]]
        totals["frames"][service] += 1
        totals["service_bytes"][service] += size
        offset += size
    assert offset == len(data)
    totals["messages"] += 1
    totals["payload_bytes"] += len(data)


async def run(encoder, port, bind):
    packets = {frozenset(s): frames(encoder, s) for s in (MAIN, NAV)}
    totals = dict(
        frames=Counter(),
        service_bytes=Counter(),
        payload_bytes=0,
        messages=0,
        ids={encoder.SERVICE_SCHEMAS[s][0]: s for s in INTERVAL},
    )
    clock = asyncio.get_running_loop()
    attached = set()
    ready = asyncio.Event()
    start = None

    async def handler(ws):
        nonlocal start
        url = urlsplit(ws.request.path)
        services = frozenset(parse_qs(url.query).get("services", [""])[0].split(","))
        if url.path != "/ws/compact_state" or services not in packets:
            await ws.close(1008, "unknown service")
            return
        try:
            if port:
                cycle = 0
                while True:
                    timeline = packets[services]
                    if cycle and services == frozenset(NAV):
                        timeline = frames(encoder, NAV, cycle)
                    cycle_start = clock.time()
                    await playback(ws, timeline, cycle_start)
                    cycle += 1
                    await asyncio.sleep(max(0, cycle_start + 60 - clock.time()))
            else:
                attached.add(services)
                if len(attached) == 2:
                    start = clock.time() + 0.02
                    ready.set()
                await ready.wait()
                await playback(ws, packets[services], start)
                await asyncio.sleep(max(0, start + 60 - clock.time()))
        except ConnectionClosed:
            return

    async with serve(handler, bind, port, compression=None) as server:
        actual_port = server.sockets[0].getsockname()[1]
        if port:
            print(f"Serving synthetic compact drive on {bind}:{actual_port}", flush=True)
            await asyncio.get_running_loop().create_future()

        async def receive(services):
            uri = f'ws://127.0.0.1:{actual_port}/ws/compact_state?services={",".join(services)}'
            async with connect(uri, compression=None) as client:
                async for msg in client:
                    observe(msg, totals)

        await asyncio.gather(receive(MAIN), receive(NAV))
    totals.pop("ids")
    assert totals["frames"] == {s: WINDOW_MS // ms for s, ms in INTERVAL.items()}
    assert totals["messages"] == sum(len(v) for v in packets.values())
    totals.update(
        synthetic=True,
        source_commit=REV,
        window_seconds=60,
        elapsed_seconds=round(clock.time() - start, 4),
        compact_payload_bytes_per_second=round(totals["payload_bytes"] / 60, 3),
    )
    print(json.dumps(totals, indent=2, sort_keys=True))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--encoder-url", action="store_true")
    parser.add_argument("--encoder", type=Path)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--measure", action="store_true")
    mode.add_argument("--serve", type=int, metavar="PORT")
    parser.add_argument("--bind", default="127.0.0.1")
    args = parser.parse_args()
    if args.encoder_url:
        print(ENCODER_URL)
        return
    if args.encoder is None or (not args.measure and args.serve is None):
        parser.error("supply --encoder and either --measure or --serve PORT")
    asyncio.run(run(load_encoder(args.encoder), args.serve or 0, args.bind))


if __name__ == "__main__":
    main()
