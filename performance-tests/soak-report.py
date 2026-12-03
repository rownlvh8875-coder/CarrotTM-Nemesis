#!/usr/bin/env python3
"""Verify the archived TMR messages against the sender and summarize the measured intervals."""
import argparse
from bisect import bisect_left, bisect_right
from collections import Counter
from datetime import datetime
import hashlib
import importlib.util
import json
from pathlib import Path
import re
from statistics import median
import struct

spec = importlib.util.spec_from_file_location("survey", Path(__file__).with_name("survey-stream.py"))
survey = importlib.util.module_from_spec(spec)
spec.loader.exec_module(survey)

RESOURCE_FIELDS = ("widthPixels", "heightPixels", "densityDpi", "fullscreenWidthPixels",
                   "fullscreenHeightPixels", "previewWidthPixels", "previewHeightPixels", "maxMemory",
                   "totalMemory", "freeMemory", "nativeHeapSize", "nativeHeapAllocatedSize",
                   "nativeHeapFreeSize", "mapDiskBytes", "mapGeometryBytes", "sceneryBufferBytes",
                   "vehicleBitmapBytes", "vehicleBufferBytes")


def frame_rate(windows):
    intervals = sum(fields[2] for fields in windows)
    elapsed = sum(fields[2] * fields[4] for fields in windows)
    return round(intervals * 1e6 / elapsed, 3) if elapsed else None


def analyze(folder):
    run = json.loads((folder/"run.json").read_text())
    if not run.get("complete"):
        raise ValueError("The measurement or final archive is incomplete")
    samples = json.loads((folder/"samples.json").read_text())
    if len({s["pid"] for s in samples}) != 1:
        raise ValueError("App process changed during the test")
    measured_start = samples[0]["realtime_ms"]
    cuts = [s["realtime_ms"] for s in samples]
    windows = [[] for _ in samples]
    resources = []
    recorded = Counter()
    hashes = {i: hashlib.sha256() for i in (1,2)}
    data_bytes = 0
    last_activity = {}
    largest_gap = Counter()
    files = sorted(p.name for p in (folder/"archive").glob("segment-*.tmr"))
    segment_ids = [int(name[8:24]) for name in files]
    if segment_ids != list(range(1, segment_ids[-1]+1)):
        raise ValueError("Gap in the archived segments")
    for at, src, payload in survey.read_segments(folder/"archive"):
        recorded[src] += 1
        if (src in (1, 2) or src in survey.FULLSCREEN_TRIAL_SOURCES) and measured_start <= at <= cuts[-1]:
            largest_gap[src] = max(largest_gap[src], at-last_activity.get(src, at))
            last_activity[src] = at
        if src in hashes:
            data_bytes += len(payload)
            hashes[src].update(hashlib.sha256(payload).digest())
        elif src in survey.FULLSCREEN_TRIAL_SOURCES:
            values = struct.unpack("<22I", payload)
            if values[0] != 1:
                raise ValueError("Unknown frame window")
            if values[2] > 0 and at <= cuts[-1]:
                windows[bisect_left(cuts, at)].append(values)
        elif src == 10:
            version, *fields = struct.unpack("<B18q", payload)
            if version != 1:
                raise ValueError("Unknown resource format")
            resources.append(dict(realtime_ms=at, elapsed_s=(at-measured_start)/1000,
                                  **dict(zip(RESOURCE_FIELDS, fields))))
    for src in (1,2):
        sent = folder / f"sent-{src}.sha256bin"
        if sent.stat().st_size != 32*recorded[src] or hashes[src].digest() != hashlib.sha256(sent.read_bytes()).digest():
            raise ValueError(f"Source {src}: sent/recorded count or ordered message digests differ "
                             f"({sent.stat().st_size//32} sent, {recorded[src]} recorded)")
    if len(windows[0]) < 1 or any(not group for group in windows[1:]):
        raise ValueError("Absent active frame windows")
    # Record mtime changes for monitor snapshots with no intervening fetch of that tile.
    reqs = [json.loads(line) for line in (folder/"tile-requests.jsonl").read_text().splitlines()]
    requests_by_tile = {str(r["key"])+".tile": [] for r in reqs}
    for r in reqs:
        requests_by_tile[str(r["key"])+".tile"].append(r["utc"])
    gc_sample = re.compile(r"D/dalvikvm\(\s*" + str(samples[0]["pid"]) +
                           r"\): (GC_[A-Z_]+).*?% free ([\d.]+)([KMG]?)/")
    gc_heap = []
    for line in (folder / "events.log").read_text().splitlines():
        m = gc_sample.search(line)
        if m:
            time = datetime.fromisoformat(line.split()[0]).timestamp()
            multiplier = {"": 1/1024, "K": 1, "M": 1024, "G": 1024*1024}[m[3]]
            gc_heap.append((time, float(m[2])*multiplier))
    gc_times = [t for t, _ in gc_heap]
    prior_tiles = {}
    readbacks = set()
    evictions = 0
    for i, (s, group) in enumerate(zip(samples,windows)):
        prev = samples[max(0,i-1)]
        s["gc_interval"] = s["gc_total"]-prev["gc_total"]
        s["active_windows"] = len(group) if i else 1
        s["active_fps"] = frame_rate(group if i else group[-1:])
        s["active_draws"] = sum(f[1] for f in (group if i else group[-1:]))
        left = bisect_right(gc_times, datetime.fromisoformat(prev["utc"]).timestamp())
        right = bisect_right(gc_times, datetime.fromisoformat(s["utc"]).timestamp())
        h = [value for _, value in gc_heap[left:right]]
        s["post_gc_used_kib_median"] = median(h) if h else None
        tile_file = folder / f"tiles-{s['target_s']:05}.json"
        if tile_file.exists():
            tiles = json.loads(tile_file.read_text())
            evictions += len(prior_tiles.keys() - tiles.keys())
            for name in tiles.keys() & prior_tiles.keys():
                fetched = requests_by_tile.get(name, [])
                if prior_tiles[name] != tiles[name] and not any(prev["utc"] <= v <= s.get("collected_utc", s["utc"]) for v in fetched):
                    readbacks.add(name)
            prior_tiles = tiles
    times = [r["realtime_ms"] for r in resources]
    for s in samples:
        index = bisect_right(times, s["realtime_ms"])-1
        if index >= 0:
            s["last_resource"] = resources[index]
            s["resource_age_s"] = (s["realtime_ms"]-times[index])/1000
    segments = sum(int((folder/"archive"/n).stat().st_size) for n in files)
    all_windows = [w for group in windows[1:] for w in group]
    total_draws = sum(w[1] for w in all_windows)
    return dict(run=run, samples=samples, all_active_fps=frame_rate(all_windows),
                total_draws=total_draws, active_windows=len(all_windows),
                wall_fps=round(total_draws/run["measured_seconds"],3), largest_gap_ms=dict(largest_gap),
                tmr_sources=dict(recorded), compact_bytes=data_bytes,
                ordered_digest_sha256={s:d.hexdigest() for s,d in hashes.items()}, archive_segments=len(files),
                archive_bytes=segments, unique_disk_readbacks_lower_bound=len(readbacks),
                sampled_tile_evictions_lower_bound=evictions,
                distinct_tiles=len(requests_by_tile), tile_requests=len(reqs),
                repeat_tile_requests=len(reqs)-len(requests_by_tile), resources=resources)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    args = parser.parse_args()
    print(json.dumps(analyze(args.folder), indent=2, ensure_ascii=False))
