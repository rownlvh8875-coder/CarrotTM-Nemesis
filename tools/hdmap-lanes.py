#!/usr/bin/env python3
"""Convert an NGII SHP zip or extracted directory into HLT1 tiles.

Requires GDAL's Python bindings with GEOS, and pyproj (e.g. python3-gdal and
python3-pyproj on Debian). The optional CSV retains DBF attributes for QA.
"""
import argparse
from bisect import bisect_right
import collections
import csv
import json
import math
from pathlib import Path
import shutil
import struct
import tempfile
import zipfile

from osgeo import gdal, ogr
from pyproj import CRS, Transformer

LAYERS = ("A2_LINK", "B2_SURFACELINEMARK")
E7 = 10_000_000
CELL = 50_000
BUFFER_M = 140
SIMPLIFY_M = 0.05
MAX_CHORD_M = 150
MAX_POINTS = 65535
HEADER = struct.Struct(">4si")
FEATURE = struct.Struct(">iiiHHH")
POINT = struct.Struct(">ii")
SUFFIXES = (".shp", ".shx", ".dbf", ".prj", ".cpg")


def prepare(source, work):
    """Copy only the two sets of sidecars. Match companion files in the SHP's directory."""
    if source.is_dir():
        names = [p.relative_to(source) for p in source.rglob("*") if p.is_file()]
        archive = None
    else:
        archive = zipfile.ZipFile(source)
        names = [Path(n) for n in archive.namelist() if not n.endswith("/")]
    try:
        for layer in LAYERS:
            roots = [p for p in names if p.name.upper() == layer + ".SHP"]
            if len(roots) != 1:
                raise ValueError(f"Expected one {layer}.shp, found {len(roots)}")
            for ext in SUFFIXES:
                matches = [p for p in names if p.parent == roots[0].parent
                           and p.name.upper() == layer + ext.upper()]
                if len(matches) != 1:
                    raise ValueError(f"Expected one companion {layer}{ext} beside {roots[0]}")
                dest = work / (layer + ext)
                if archive is None:
                    shutil.copyfile(source / matches[0], dest)
                else:
                    with archive.open(matches[0].as_posix()) as src, dest.open("wb") as out:
                        shutil.copyfileobj(src, out)
    finally:
        if archive is not None:
            archive.close()


def open_layer(work, name):
    crs = CRS.from_wkt((work / (name + ".prj")).read_text(encoding="utf-8-sig").strip())
    encoding = (work / (name + ".cpg")).read_text(encoding="utf-8-sig").strip()
    if not encoding:
        raise ValueError(f"{name}.cpg is empty")
    if encoding.isdecimal():
        encoding = "CP" + encoding if encoding != "65001" else "UTF-8"
    dataset = gdal.OpenEx(str(work / (name + ".shp")), gdal.OF_VECTOR,
                          open_options=["ENCODING=" + encoding])
    layer = dataset.GetLayer(0)
    fields = {field.name for field in layer.schema}
    required = {"ID", "R_LinkID", "L_LinkID"}
    if name == LAYERS[1]:
        required.update(("Type", "Kind"))
    if required - fields:
        raise ValueError(f"{name} is missing fields: {sorted(required - fields)}")
    return dataset, crs, encoding


def line_parts(geom):
    if geom is None or geom.IsEmpty():
        raise ValueError("Missing or empty line geometry")
    if geom.GetGeometryName() == "LINESTRING":
        yield geom.GetPoints(2)
    elif geom.GetGeometryName() == "MULTILINESTRING":
        for i in range(geom.GetGeometryCount()):
            yield from line_parts(geom.GetGeometryRef(i))
    else:
        raise ValueError("Expected a line, got " + geom.GetGeometryName())


def metric_line(points):
    line = ogr.Geometry(ogr.wkbLineString)
    for x, y in points:
        line.AddPoint_2D(x, y)
    return line


def simplify(points, to_metric, to_wgs, from_wgs):
    """Run metric Douglas-Peucker, then retain extra vertices where E7 exceeds 5 cm."""
    if len(points) < 2 or not all(math.isfinite(v) for p in points for v in p):
        raise ValueError("A line must contain at least two finite XY positions")
    xs, ys = to_metric.transform(*zip(*points), errcheck=True)
    metric = list(zip(xs, ys))
    simple = metric_line(metric).Simplify(SIMPLIFY_M)
    if simple is None or simple.IsEmpty():
        raise ValueError("Simplification returned empty geometry")
    indices = []
    start = 0
    for xy in simple.GetPoints(2):
        i = metric.index(xy, start)
        indices.append(i)
        start = i + 1
    indices[-1] = len(metric) - 1
    nominal = len(indices)
    lon, lat = to_wgs.transform(xs, ys, errcheck=True)
    raw_e7 = [(a * E7, b * E7) for a, b in zip(lat, lon)]
    while True:
        line = metric_line(metric[i] for i in indices)
        line.Segmentize(MAX_CHORD_M)
        lon, lat = to_wgs.transform(*zip(*line.GetPoints(2)), errcheck=True)
        encoded = [(a * E7, b * E7) for a, b in zip(lat, lon)]
        splits = correction_indices(metric, raw_e7, encoded, indices, from_wgs)
        if not splits:
            return encoded, nominal, len(indices)
        indices = sorted(indices + splits)


def correction_indices(metric, raw_e7, encoded, indices, from_wgs):
    """Check actual quantized/clipped fragments, restoring the worst vertex per failing span."""
    retained = set(indices)
    worst = {}
    point = ogr.Geometry(ogr.wkbPoint)
    for _, bounds in padded_cells(encoded):
        decoded = ogr.Geometry(ogr.wkbMultiLineString)
        for fragment in fragments(encoded, bounds):
            lat, lon = zip(*fragment)
            x, y = from_wgs.transform([v / E7 for v in lon], [v / E7 for v in lat], errcheck=True)
            decoded.AddGeometry(metric_line(zip(x, y)))
        if decoded.IsEmpty():
            continue
        for i, (lat, lon) in enumerate(raw_e7):
            # The buffer is rounded outward. Ignore the last ten E7 units around
            # its clipping edge, outside the required 140 m coverage in Korea.
            if (i in retained or not bounds[0] + 10 <= lat <= bounds[2] - 10
                    or not bounds[1] + 10 <= lon <= bounds[3] - 10):
                continue
            point.SetPoint_2D(0, *metric[i])
            distance = decoded.Distance(point)
            if distance > SIMPLIFY_M:
                span = bisect_right(indices, i) - 1
                if span not in worst or distance > worst[span][0]:
                    worst[span] = (distance, i)
    return [i for _, i in worst.values()]


def padded_cells(points):
    """Yield intersecting candidate cells and buffered bounds in (latitude, longitude) E7."""
    lat, lon = zip(*points)
    south, north, west, east = min(lat), max(lat), min(lon), max(lon)
    # Lower bounds on metres per degree make the padding conservative across Korea.
    dy = math.ceil(BUFFER_M * E7 / 110_000)
    poleward = (max(abs(south), abs(north)) + CELL + dy) / E7
    if poleward >= 89 or east - west >= 180 * E7:
        raise ValueError("Polar or antimeridian geometry is outside the NGII grid")
    dx = math.ceil(BUFFER_M * E7 / (111_000 * math.cos(math.radians(poleward))))
    for row in range(math.floor((south - dy) / CELL), math.floor((north + dy) / CELL) + 1):
        for col in range(math.floor((west - dx) / CELL), math.floor((east + dx) / CELL) + 1):
            yield (row, col), (row * CELL - dy, col * CELL - dx,
                               (row + 1) * CELL + dy, (col + 1) * CELL + dx)


def clip_segment(a, b, bounds):
    """Liang-Barsky clipping, retaining the source direction and entry/exit positions."""
    lo, hi = 0., 1.
    for i in (0, 1):
        start, delta = a[i], b[i] - a[i]
        if delta == 0:
            if not bounds[i] <= start <= bounds[i + 2]:
                return None
            continue
        entry, leave = (bounds[i] - start) / delta, (bounds[i + 2] - start) / delta
        lo, hi = max(lo, min(entry, leave)), min(hi, max(entry, leave))
        if hi <= lo:
            return None
    return lo, hi


def interpolate(a, b, t):
    return tuple(round(x + t * (y - x)) for x, y in zip(a, b))


def fragments(points, bounds):
    fragment = []
    for a, b in zip(points, points[1:]):
        if a == b:
            continue
        interval = clip_segment(a, b, bounds)
        if interval is None:
            if len(fragment) >= 2:
                yield fragment
            fragment = []
            continue
        lo, hi = interval
        entry, leave = interpolate(a, b, lo), interpolate(a, b, hi)
        if not fragment:
            fragment.append(entry)
        if leave != fragment[-1]:
            fragment.append(leave)
        if hi < 1:
            if len(fragment) >= 2:
                yield fragment
            fragment = []
    if len(fragment) >= 2:
        yield fragment


def write_part(output, cell_counts, attrs, points):
    max_points = 0
    for (row, col), bounds in padded_cells(points):
        name = f"{row}_{col}.hlt"
        for fragment in fragments(points, bounds):
            with (output / name).open("ab") as out:
                if name not in cell_counts:
                    out.write(HEADER.pack(b"HLT1", 0))
                # A shared endpoint keeps even unusually long records continuous.
                for start in range(0, len(fragment) - 1, MAX_POINTS - 1):
                    part = fragment[start:start + MAX_POINTS]
                    out.write(FEATURE.pack(*attrs, len(part)))
                    out.write(b"".join(POINT.pack(*p) for p in part))
                    cell_counts[name] += 1
                    max_points = max(max_points, len(part))
    return max_points


def dbf_code(value, field):
    s = str(value).strip()
    if not s.isascii() or not s.isdecimal() or int(s) > 65535:
        raise ValueError(f"{field} must be an unsigned 16-bit numeric DBF code, got {value!r}")
    return int(s)


def build(source, work, output, attribute_file=None):
    gdal.UseExceptions()
    ogr.UseExceptions()
    prepare(source, work)
    layers = {name: open_layer(work, name) for name in LAYERS}
    ids = {}
    for name, (ds, _, _) in layers.items():
        layer = ds.GetLayer(0)
        keys = []
        for f in layer:
            value = f.GetField("ID")
            if not value:
                raise ValueError(name + " has an empty ID")
            keys.append(value)
        if len(set(keys)) != len(keys) or not keys:
            raise ValueError(name + " has duplicate IDs or no source records")
        start = 1 + sum(len(mapping) for mapping in ids.values())
        ids[name] = {key: i for i, key in enumerate(sorted(keys), start)}
        layer.ResetReading()
    csv_out = None
    if attribute_file:
        extra = sorted({f.name for ds, _, _ in layers.values() for f in ds.GetLayer(0).schema})
        csv_out = csv.DictWriter(attribute_file, ["layer", "tileFeatureId"] + extra)
        csv_out.writeheader()

    counts = collections.Counter()
    statistics = {}
    versions, dates = set(), set()
    extent = [math.inf, math.inf, -math.inf, -math.inf]
    max_points = 0
    to_wgs = Transformer.from_crs(5179, 4326, always_xy=True)
    from_wgs = Transformer.from_crs(4326, 5179, always_xy=True)
    for name, (ds, crs, encoding) in layers.items():
        to_metric = Transformer.from_crs(crs, 5179, always_xy=True)
        src_wgs = Transformer.from_crs(crs, 4326, always_xy=True)
        stats = collections.Counter()
        type_counts, kind_counts = collections.Counter(), collections.Counter()
        for f in ds.GetLayer(0):
            dbf = f.items()
            fid = ids[name][dbf["ID"]]
            if csv_out:
                csv_out.writerow(dict(dbf, layer=name, tileFeatureId=fid))
            versions.update(filter(None, [dbf.get("Version")]))
            dates.update(filter(None, [dbf.get("UpdateDate")]))
            type_code = kind = 0
            if name == LAYERS[1]:
                type_code = dbf_code(dbf["Type"], "Type")
                kind = dbf_code(dbf["Kind"], "Kind")
                if (type_code, kind) == (0, 0):
                    raise ValueError(f'{dbf["ID"]}: B2 0/0 collides with the A2 record tag')
                type_counts[type_code] += 1
                kind_counts[kind] += 1
            links = []
            for field in ("R_LinkID", "L_LinkID"):
                key = dbf[field]
                link = ids[LAYERS[0]].get(key, 0)
                if key and not link:
                    stats["externalLinkReferences"] += 1
                links.append(link)
            attrs = (fid, *links, type_code, kind)
            for part in line_parts(f.GetGeometryRef()):
                xs, ys = src_wgs.transform(*zip(*part), errcheck=True)
                extent = [min(extent[0], min(xs)), min(extent[1], min(ys)),
                          max(extent[2], max(xs)), max(extent[3], max(ys))]
                points, simple_count, corrected_count = simplify(part, to_metric, to_wgs, from_wgs)
                stats["pointsAfterE7Correction"] += corrected_count
                stats["sourcePoints"] += len(part)
                stats["simplifiedPoints"] += simple_count
                stats["pointsBeforeTiling"] += len(points)
                stats["parts"] += 1
                part_max = write_part(output, counts, attrs, points)
                if not part_max:
                    raise ValueError(f'{dbf["ID"]}: part collapsed at E7 resolution')
                max_points = max(max_points, part_max)
        statistics[name] = dict(stats, features=len(ids[name]), crs=crs.to_string(), encoding=encoding)
        if type_counts:
            statistics[name].update(typeCounts=type_counts, kindCounts=kind_counts)
    if not counts:
        raise ValueError("No non-degenerate geometry produced")
    tiles = {}
    for name, n in sorted(counts.items()):
        path = output / name
        with path.open("r+b") as out:
            out.write(HEADER.pack(b"HLT1", n))
        tiles[name] = path.stat().st_size
    version = "-".join(filter(None, ["+".join(sorted(versions)), max(dates, default="")])) or "unversioned"
    manifest = dict(format="HLT1", source="국토교통부 국토지리정보원 정밀도로지도", sourceFile=source.name,
                    sourceUrl="https://www.data.go.kr/data/15059912/fileData.do",
                    license="공공누리 제1유형 (출처표시)",
                    licenseUrl="https://www.kogl.or.kr/info/licenseType1.do",
                    processing="좌표 변환, 선 단순화, 타일 가공",
                    version=version, dbfVersions=sorted(versions), latestUpdateDate=max(dates, default=None),
                    bounds=dict(zip(("west", "south", "east", "north"), extent)),
                    tileSizeE7=CELL, bufferMeters=BUFFER_M, simplifyToleranceMeters=SIMPLIFY_M,
                    maxInterpolationChordMeters=MAX_CHORD_M, layers=statistics, tileCount=len(tiles),
                    maxFeaturePoints=max_points, maxTileFeatures=max(counts.values()),
                    totalTileBytes=sum(tiles.values()), maxTileBytes=max(tiles.values()), tiles=tiles)
    data = (json.dumps(manifest, ensure_ascii=False, indent=2, sort_keys=True) + "\n").encode("utf-8")
    check_runtime_capacity(manifest, len(data))
    (output / "manifest.json").write_bytes(data)
    return manifest


def check_runtime_capacity(manifest, metadata_bytes):
    # Keep these limits in sync with HdLaneTile.read and HdLaneStore.importFrom.
    if manifest["tileCount"] > 2048 or metadata_bytes > 128 * 1024:
        raise ValueError("The index exceeds the app's 2048-tile or 128 KiB manifest limit")
    if manifest["maxTileFeatures"] > 2048 or manifest["maxTileBytes"] > 512 * 1024:
        raise ValueError("A tile exceeds the app's 2048-record or 512 KiB cell limit")
    if manifest["totalTileBytes"] + metadata_bytes > 24 * 1024 * 1024:
        raise ValueError("The map exceeds the app's 24 MiB USB pack limit")


def publish(staged, output, work):
    """Swap in a completed conversion. Leave unrelated destination contents intact."""
    if output.exists():
        manifest = output / "manifest.json"
        if any(output.iterdir()):
            if not manifest.is_file():
                raise ValueError(f"{output} is nonempty and has no HLT1 manifest")
            old = json.loads(manifest.read_text(encoding="utf-8"))
            expected = set(old.get("tiles", {})) | {"manifest.json"}
            if old.get("format") != "HLT1" or {p.name for p in output.iterdir()} != expected:
                raise ValueError(f"{output} contains files outside its HLT1 manifest")
        backup = work / "previous"
        output.rename(backup)
        try:
            staged.rename(output)
        except BaseException:
            backup.rename(output)
            raise
    else:
        staged.rename(output)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="NGII ZIP or extracted directory")
    parser.add_argument("-o", "--output", "--out", type=Path, default=Path("build/hdmap/HMGAPI/hdlanes"))
    parser.add_argument("--attributes", type=Path, help="optional source attribute CSV outside the tile pack")
    args = parser.parse_args()
    output = args.output.resolve()
    if args.attributes and (args.attributes.resolve() == output or output in args.attributes.resolve().parents):
        parser.error("--attributes must be outside the tile pack")
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output.parent) as td:
        work = Path(td)
        staged = work / "tiles"
        staged.mkdir()
        if args.attributes:
            with (work / "features.csv").open("w", encoding="utf-8", newline="") as csv_file:
                result = build(args.source, work, staged, csv_file)
        else:
            result = build(args.source, work, staged)
        publish(staged, output, work)
        if args.attributes:
            args.attributes.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(work / "features.csv", args.attributes)
    print(f"{result['tileCount']} tiles, {result['totalTileBytes']} bytes in {output}")


if __name__ == "__main__":
    main()
