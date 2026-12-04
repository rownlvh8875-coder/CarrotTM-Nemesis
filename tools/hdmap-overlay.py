#!/usr/bin/env python3
"""Compare Sanbon interchange HLT1 geometry with a local OSM API 0.6 extract.

Download the bounding box in OSM_URL or use the archived .osm.gz from the
verification bundle. The map and residuals use untouched EPSG:5179 coordinates.
"""
import argparse
import gzip
import struct
import xml.etree.ElementTree as ET
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from matplotlib import font_manager
from matplotlib.lines import Line2D
from matplotlib.patches import Rectangle
from osgeo import ogr
from pyproj import Transformer


OSM_BOUNDS = (126.9240, 37.3716, 126.9350, 37.3815)
OSM_URL = ("https://api.openstreetmap.org/api/0.6/map?"
           "bbox=126.9240,37.3716,126.9350,37.3815")
CELL = 0.005
POINT = struct.Struct(">ii")
HEADER = struct.Struct(">4si")
RECORD = struct.Struct(">iiiHHH")
TO_MAP = Transformer.from_crs(4326, 5179, always_xy=True)
ORIGIN = TO_MAP.transform(126.93005, 37.37585)
# Local easting and northing in metres. The detail box is marked on the overview.
OVERVIEW = (-430, 435, -250, 258)
DETAIL = (131, 331, -75, 43)
ROAD_CLASSES = ("motorway", "motorway_link")
OSM_COLOR, A2_COLOR, B2_COLOR = "#223d55", "#008e92", "#cb5c23"
INK, GRAY = "#18313d", "#606d72"


def project(points):
    east, north = TO_MAP.transform(*np.asarray(points).T)
    return np.column_stack((east, north)) - ORIGIN


def read_osm(path):
    opener = gzip.open if path.suffix == ".gz" else open
    with opener(path, "rb") as source:
        root = ET.parse(source).getroot()
    nodes = {n.get("id"): (float(n.get("lon")), float(n.get("lat"))) for n in root.findall("node")}
    ways = []
    for way in root.findall("way"):
        refs = [n.get("ref") for n in way.findall("nd")]
        if len(refs) >= 2:
            tags = {t.get("k"): t.get("v") for t in way.findall("tag")}
            ways.append((tags, project([nodes[k] for k in refs])))
    return ways


def cell_polygon(row, col):
    ring = ogr.Geometry(ogr.wkbLinearRing)
    for x, y in ((0, 0), (1, 0), (1, 1), (0, 1), (0, 0)):
        ring.AddPoint_2D((col + x) * CELL, (row + y) * CELL)
    polygon = ogr.Geometry(ogr.wkbPolygon)
    polygon.AddGeometry(ring)
    return polygon


def read_tile(path, cell):
    # Buffered copies in adjacent tiles would draw the same line multiple times.
    with path.open("rb") as data:
        magic, count = HEADER.unpack(data.read(HEADER.size))
        if magic != b"HLT1" or count < 0:
            raise ValueError(f"Invalid HLT1 header in {path}")
        for _ in range(count):
            _, _, _, paint, kind, length = RECORD.unpack(data.read(RECORD.size))
            raw = data.read(length * POINT.size)
            if length < 2 or len(raw) != length * POINT.size:
                raise ValueError(f"Incomplete polyline in {path}")
            line = ogr.Geometry(ogr.wkbLineString)
            for lat, lon in POINT.iter_unpack(raw):
                line.AddPoint_2D(lon / 1e7, lat / 1e7)
            cut = line.Intersection(cell)
            parts = ([cut] if cut.GetGeometryName() == "LINESTRING" else
                     [cut.GetGeometryRef(i) for i in range(cut.GetGeometryCount())])
            for part in parts:
                if part.GetGeometryName() == "LINESTRING" and part.GetPointCount() >= 2:
                    yield paint == kind == 0, project(part.GetPoints(2))
        if data.read(1):
            raise ValueError(f"Trailing HLT1 data in {path}")


def read_tiles(root):
    west, south, east, north = OSM_BOUNDS
    lines = []
    for row in range(int(south // CELL), int(north // CELL) + 1):
        for col in range(int(west // CELL), int(east // CELL) + 1):
            path = root / f"{row}_{col}.hlt"
            if path.is_file():
                lines.extend(read_tile(path, cell_polygon(row, col)))
    if not any(is_link for is_link, _ in lines):
        raise ValueError(f"No A2 geometry at Sanbon IC in {root}")
    return lines


def distances(ways, lines):
    segments = np.concatenate([np.stack((xy[:-1], xy[1:]), axis=1)
                               for is_link, xy in lines if is_link])
    start = segments[:, 0, :]
    delta = segments[:, 1, :] - start
    lengths_sq = (delta * delta).sum(axis=1)
    result = {c: [] for c in ROAD_CLASSES}
    x0, x1, y0, y1 = OVERVIEW
    for tags, xy in ways:
        road = tags.get("highway")
        if road not in result:
            continue
        along = np.r_[0., np.cumsum(np.hypot(*np.diff(xy, axis=0).T))]
        stations = np.arange(0., along[-1], 5.)
        samples = np.column_stack([np.interp(stations, along, xy[:, axis]) for axis in (0, 1)])
        inside = (samples[:, 0] > x0) & (samples[:, 0] < x1) & (samples[:, 1] > y0) & (samples[:, 1] < y1)
        for point in samples[inside]:
            projection = ((point - start) * delta).sum(axis=1)
            fraction = np.divide(projection, lengths_sq, out=np.zeros_like(projection), where=lengths_sq > 0)
            nearest = start + np.clip(fraction, 0, 1)[:, None] * delta
            result[road].append(np.hypot(*(point - nearest).T).min())
    if not all(result.values()):
        raise ValueError(f"Expected OSM motorway and motorway_link samples at Sanbon IC. Use {OSM_URL}")
    return result


def draw_panel(ax, view, ways, lines, widths, scale):
    x0, x1, y0, y1 = view
    ax.set(xlim=(x0, x1), ylim=(y0, y1), aspect="equal", xticks=[], yticks=[], facecolor="#f6f6ef")
    for edge in ax.spines.values():
        edge.set_edgecolor("#b3bdba")
        edge.set_linewidth(.65)
    for tags, xy in ways:
        closed = np.array_equal(xy[0], xy[-1])
        green = (tags.get("natural") in ("wood", "scrub", "grassland") or
                 tags.get("landuse") in ("forest", "grass", "recreation_ground") or tags.get("leisure") == "park")
        if closed and green:
            ax.fill(*xy.T, color="#dbe7d3", zorder=.1, lw=0)
        elif closed and "building" in tags:
            ax.fill(*xy.T, color="#e2e0dc", edgecolor="#d6d3cc", lw=.3, zorder=.25)
        elif "waterway" in tags:
            ax.plot(*xy.T, color="#b3d5dc", lw=1.2, zorder=.5)
        highway = tags.get("highway")
        if highway and highway not in ROAD_CLASSES:
            width = .65 if highway in ("footway", "path", "steps") else 1.6
            ax.plot(*xy.T, color="#c0c5bd", lw=width, zorder=.6)
    ref_width, a2_width, b2_width = widths
    for is_link, xy in lines:
        ax.plot(*xy.T, color=A2_COLOR if is_link else B2_COLOR, lw=a2_width if is_link else b2_width,
                zorder=2 if is_link else 2.2, solid_capstyle="round")
    for tags, xy in ways:
        if tags.get("highway") in ROAD_CLASSES:
            ax.plot(*xy.T, color=OSM_COLOR, lw=ref_width, ls=(0, (3.2, 2.1)), dash_capstyle="round", zorder=3)
    bar_x, bar_y = x0 + (x1 - x0) * .035, y0 + (y1 - y0) * .07
    for color, width in (("white", 4), (INK, 2)):
        ax.plot([bar_x, bar_x + scale], [bar_y, bar_y], lw=width, color=color, zorder=7, solid_capstyle="butt")
    ax.text(bar_x + scale / 2, bar_y + (y1 - y0) * .011, f"{scale} m", ha="center", va="bottom",
            color=INK, size=8, bbox=dict(facecolor="white", edgecolor="none", pad=.45), zorder=8)


def write_figure(output, ways, lines, residuals):
    fig = plt.figure(figsize=(12, 7.65), facecolor="white")
    overview = fig.add_axes((.036, .278, .555, .52))
    detail = fig.add_axes((.61, .278, .355, .52))
    draw_panel(overview, OVERVIEW, ways, lines, (1.35, .65, .58), 100)
    draw_panel(detail, DETAIL, ways, lines, (1.55, 1.05, .90), 25)
    x0, x1, y0, y1 = DETAIL
    overview.add_patch(Rectangle((x0, y0), x1-x0, y1-y0, fill=False, edgecolor="#654795", lw=1.2, zorder=5))
    overview.text(x0 + 2, y1 + 6, "확대 구간", size=8, color="#654795", zorder=6)
    overview.annotate("N", xy=(.947,.95), xytext=(.947,.79), xycoords="axes fraction",
                      ha="center", va="center", color=INK, fontsize=9,
                      arrowprops=dict(arrowstyle="-|>", color=INK, lw=1.25))
    overview.set_title("산본IC 본선과 연결로", loc="left", color=INK, fontsize=13, pad=8)
    detail.set_title("동쪽 분기부 확대", loc="left", color=INK, fontsize=13, pad=8)
    fig.text(.035, .93, "수도권제1순환고속도로  ·  산본IC 차선 좌표 대조", color=INK, size=22, weight="bold")
    fig.text(.036, .876, "저장된 HLT1 타일과 OpenStreetMap 도로 중심선을 EPSG:5179 평면에 겹쳤습니다. "
             "두 자료의 좌표를 그대로 사용했습니다.", color=GRAY, size=10)
    legend = [Line2D([], [], color=OSM_COLOR, lw=2, ls=(0, (3.2, 2.1)), label="OSM 본선·연결로 중심선"),
              Line2D([], [], color=A2_COLOR, lw=2, label="A2 차로별 주행경로"),
              Line2D([], [], color=B2_COLOR, lw=2, label="B2 노면선표시")]
    fig.legend(handles=legend, loc="center left", bbox_to_anchor=(.032, .24), ncol=3,
               frameon=False, handlelength=2.5, columnspacing=2.5, fontsize=10)
    notes = []
    for road, label in zip(ROAD_CLASSES, ("본선", "연결로")):
        values = residuals[road]
        median, p95 = np.percentile(values, [50, 95])
        notes.append(f"{label} {len(values)}점 중앙값 {median:.1f} m / P95 {p95:.1f} m")
        print(f"{road} n={len(values)} median={median:.3f} m p95={p95:.3f} m max={max(values):.3f} m")
    fig.text(.036, .165, "OSM에서 가장 가까운 A2까지의 거리  ·  " + "     ".join(notes), color=INK, size=10)
    fig.text(.036, .126, "측정 간격 5 m. OSM은 방향별 도로 중심선을 표현합니다. 차선 도색의 절대 위치를 검증하려면 "
             "별도의 측량 기준점이 필요합니다.", color=GRAY, size=9)
    fig.text(.036, .075, "정밀도로지도  국토교통부 국토지리정보원, 공공누리 제1유형 · 좌표 변환 및 타일 가공  |  "
             "https://www.data.go.kr/data/15059912/fileData.do", color=GRAY, size=8)
    fig.text(.036, .042, "기준 도로·건물  © OpenStreetMap contributors, ODbL 1.0  |  "
             "https://www.openstreetmap.org/copyright", color=GRAY, size=8)
    output.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(output, format="png", dpi=168, metadata={"Title": "산본IC 차선 좌표 대조"})
    plt.close(fig)


def main():
    parser = argparse.ArgumentParser(description=__doc__, epilog="Sanbon OSM API URL: " + OSM_URL)
    parser.add_argument("--osm", type=Path, required=True, help="Sanbon OSM XML extract (.osm or .osm.gz)")
    parser.add_argument("--tiles", type=Path, default=Path("build/hdmap/HMGAPI/hdlanes"))
    parser.add_argument("--output", type=Path, default=Path("build/hdmap-evidence/overlay.png"))
    parser.add_argument("--font", type=Path, help="optional font file with Korean glyphs")
    args = parser.parse_args()
    if args.font:
        font_manager.fontManager.addfont(args.font)
        font_name = font_manager.FontProperties(fname=args.font).get_name()
    else:
        families = ["Noto Sans CJK KR", "Noto Sans CJK JP", "Malgun Gothic", "AppleGothic"]
        try:
            font_path = font_manager.findfont(font_manager.FontProperties(family=families), fallback_to_default=False)
        except ValueError:
            parser.error("Install fonts-noto-cjk or provide a Korean font with --font.")
        font_name = font_manager.FontProperties(fname=font_path).get_name()
    plt.rcParams.update({"font.family": font_name, "axes.unicode_minus": False})
    ogr.UseExceptions()
    ways = read_osm(args.osm)
    lanes = read_tiles(args.tiles)
    write_figure(args.output, ways, lanes, distances(ways, lanes))


if __name__ == "__main__":
    main()
