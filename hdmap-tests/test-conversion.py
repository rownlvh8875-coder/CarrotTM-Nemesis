#!/usr/bin/env python3
"""Run synthetic tests, or verify an actual pack with --source map.zip --pack dir."""
import argparse
import collections
import importlib.util
import json
import math
from pathlib import Path
import struct
import tempfile
import unittest

from osgeo import gdal, ogr, osr
from pyproj import Transformer

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("converter", ROOT / "tools/hdmap-lanes.py")
converter = importlib.util.module_from_spec(spec)
spec.loader.exec_module(converter)
ogr.UseExceptions()
gdal.UseExceptions()


def decode(path):
    raw = path.read_bytes()
    magic, count = struct.unpack_from(">4si", raw)
    assert magic == b"HLT1" and count > 0
    offset = 8
    for _ in range(count):
        fid, right, left, kind_type, kind, points = struct.unpack_from(">iiiHHH", raw, offset)
        assert fid > 0 and right >= 0 and left >= 0 and points >= 2
        offset += 18
        coordinates = list(struct.iter_unpack(">ii", raw[offset:offset + 8 * points]))
        assert len(coordinates) == points
        offset += 8 * points
        yield (fid, right, left, kind_type, kind), coordinates
    assert offset == len(raw)


def write_fixture(path, epsg):
    driver = ogr.GetDriverByName("ESRI Shapefile")
    crs = osr.SpatialReference()
    crs.ImportFromEPSG(epsg)
    # Independent published projection origins: UTM52 uses longitude 129,
    # and Korea Unified CS uses 127.5E, 38N and false origin 1e6, 2e6.
    if epsg == 5179:
        start = 1_000_000, 2_000_000
    else:
        start = 500_000, 4_205_815.019946751  # UTM 52N, 129 E, 38 N
    for name in ("A2_LINK", "B2_SURFACELINEMARK"):
        ds = driver.CreateDataSource(str(path / (name + ".shp")))
        layer = ds.CreateLayer(name, crs, ogr.wkbMultiLineString, options=["ENCODING=CP949"])
        for key in ("ID", "R_LinkID", "L_LinkID", "Type", "Kind", "Maker"):
            layer.CreateField(ogr.FieldDefn(key, ogr.OFTString))
        records = (("a2", "", "a1"), ("a1", "a2", "")) if name == "A2_LINK" else (("m1", "a1", "a2"),)
        for key, right, left in records:
            f = ogr.Feature(layer.GetLayerDefn())
            for field, val in (("ID", key), ("R_LinkID", right), ("L_LinkID", left),
                               ("Type", "777"), ("Kind", "888"), ("Maker", "국토지리정보원")):
                f.SetField(field, val)
            g = ogr.Geometry(ogr.wkbMultiLineString)
            for dy in (0, 10):
                line = ogr.Geometry(ogr.wkbLineString)
                for dx, bend in [(-1200, 0), (-400, 0.02), (0, 0), (450, 0.20), (1250, 0)]:
                    line.AddPoint_2D(start[0] + dx, start[1] + dy + bend)
                g.AddGeometry(line)
            f.SetGeometry(g)
            layer.CreateFeature(f)
        ds = None


class ConversionTest(unittest.TestCase):
    def test_projected_axes_cpg_ids_and_repeatability(self):
        for epsg, lon in [(32652, 129), (5179, 127.5)]:
            with self.subTest(epsg=epsg), tempfile.TemporaryDirectory() as td:
                root = Path(td)
                src = root / "source"
                src.mkdir()
                write_fixture(src, epsg)
                copies = []
                for n in range(2):
                    work, out = root / f"work{n}", root / f"tiles{n}"
                    work.mkdir()
                    out.mkdir()
                    with (work / "table").open("w", encoding="utf-8", newline="") as table:
                        manifest = converter.build(src, work, out, table)
                    self.assertIn("국토지리정보원", (work / "table").read_text())
                    copies.append({p.name: p.read_bytes() for p in out.iterdir()})
                self.assertEqual(*copies)
                self.assertAlmostEqual((manifest["bounds"]["west"] + manifest["bounds"]["east"]) / 2,
                                       lon, delta=0.001)
                self.assertAlmostEqual(manifest["bounds"]["south"], 38, delta=0.00001)
                tile = out / f"{38 * 200}_{int(lon * 200)}.hlt"
                entries = list(decode(tile))
                self.assertEqual({a for a, _ in entries}, {(1, 2, 0, 0, 0), (2, 0, 1, 0, 0),
                                                            (3, 1, 2, 777, 888)})
                # Each source has two disjoint lines. A join would introduce a false marking.
                self.assertEqual(len(entries), 6)
                for _, pts in entries:
                    self.assertTrue(all(a[1] < b[1] for a, b in zip(pts, pts[1:])))

    def test_clipping_keeps_disjoint_visits(self):
        points = [(5, -5), (5, 5), (5, 15), (8, 15), (8, 5), (8, -5)]
        self.assertEqual(list(converter.fragments(points, (0, 0, 10, 10))),
                         [[(5, 0), (5, 5), (5, 10)], [(8, 10), (8, 5), (8, 0)]])

    def test_quantization_restores_vertex(self):
        # The 49 mm bend fits the nominal DP tolerance. E7 rounding of the
        # two endpoints pushes it past 50 mm, requiring the middle vertex.
        crs = Transformer.from_crs(5179, 5179, always_xy=True)
        wgs = Transformer.from_crs(5179, 4326, always_xy=True)
        inv = Transformer.from_crs(4326, 5179, always_xy=True)
        raw = [(999990, 2000000.004), (1000000, 2000000.053), (1000010, 2000000.004)]
        points, nominal, corrected = converter.simplify(raw, crs, wgs, inv)
        self.assertEqual((nominal, corrected), (2, 3))
        for (lat, lon), xy in zip(points, raw):
            self.assertLess(math.dist(inv.transform(round(lon) / 1e7, round(lat) / 1e7), xy), 0.05)

    def test_app_import_limits(self):
        data = dict(tileCount=2048, maxTileFeatures=2048, maxTileBytes=512 * 1024,
                    totalTileBytes=24 * 1024 * 1024 - 128 * 1024)
        converter.check_runtime_capacity(data, 128 * 1024)
        for field, value in data.items():
            with self.subTest(field=field), self.assertRaises(ValueError):
                converter.check_runtime_capacity(dict(data, **{field: value + 1}), 128 * 1024)
        with self.assertRaises(ValueError):
            converter.check_runtime_capacity(data, 128 * 1024 + 1)

    def test_missing_prj(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            src = root / "source"
            src.mkdir()
            write_fixture(src, 5179)
            (src / "A2_LINK.prj").unlink()
            with self.assertRaisesRegex(ValueError, "A2_LINK.prj"):
                converter.prepare(src, root)


def audit(source, pack):
    """Independently decode each tile, checking IDs, metric error and neighbouring cells."""
    manifest = json.loads((pack / "manifest.json").read_text())
    files = {p.name: p.stat().st_size for p in pack.glob("*.hlt")}
    assert files == manifest["tiles"] and len(files) == manifest["tileCount"]
    from_wgs = Transformer.from_crs(4326, 5179, always_xy=True)
    to_wgs = Transformer.from_crs(5179, 4326, always_xy=True)
    shapes, attrs = {}, {}
    for name in files:
        cell = tuple(map(int, Path(name).stem.split("_")))
        for attr, pts in decode(pack / name):
            fid = attr[0]
            assert attrs.setdefault(fid, attr) == attr
            line = ogr.Geometry(ogr.wkbLineString)
            for lat, lon in pts:
                line.AddPoint_2D(*from_wgs.transform(lon / 1e7, lat / 1e7))
            if (cell, fid) not in shapes:
                shapes[cell, fid] = ogr.Geometry(ogr.wkbMultiLineString)
            shapes[cell, fid].AddGeometry(line)

    point = ogr.Geometry(ogr.wkbPoint)
    maxima = collections.Counter()
    counts = collections.Counter()
    base = 1
    ids = {}
    for name in ("A2_LINK", "B2_SURFACELINEMARK"):
        if source.is_dir():
            shp, = source.rglob(name + ".shp")
            path = str(shp)
        else:
            import zipfile
            with zipfile.ZipFile(source) as archive:
                shp, = [p for p in archive.namelist() if Path(p).name.upper() == name + ".SHP"]
            path = "/vsizip/" + str(source.resolve()) + "/" + shp
        ds = ogr.Open(path)
        layer = ds.GetLayer()
        proj = Transformer.from_crs(layer.GetSpatialRef().ExportToWkt(), 5179, always_xy=True)
        mapping = {key: i for i, key in enumerate(sorted(f["ID"] for f in layer), base)}
        base += len(mapping)
        ids[name] = mapping
        layer.ResetReading()
        for f in layer:
            fid = mapping[f["ID"]]
            expected = (fid, ids["A2_LINK"].get(f["R_LinkID"], 0), ids["A2_LINK"].get(f["L_LinkID"], 0),
                        int(f["Type"]) if name != "A2_LINK" else 0, int(f["Kind"]) if name != "A2_LINK" else 0)
            assert attrs[fid] == expected
            geom = f.GetGeometryRef()
            parts = [geom.GetGeometryRef(i) for i in range(geom.GetGeometryCount())] or [geom]
            for part in parts:
                xs, ys = proj.transform(*zip(*part.GetPoints(2)))
                metric = list(zip(xs, ys))
                nominal = ogr.Geometry(ogr.wkbLineString)
                for x, y in metric:
                    nominal.AddPoint_2D(x, y)
                nominal = nominal.Simplify(.05)
                midpoints = [((x + x2) / 2, (y + y2) / 2)
                             for (x, y), (x2, y2) in zip(metric, metric[1:])]
                for sample, values in [("vertex", metric), ("midpoint", midpoints)]:
                    lons, lats = to_wgs.transform(*zip(*values))
                    for (x, y), lat, lon in zip(values, lats, lons):
                        counts[sample] += 1
                        point.SetPoint_2D(0, x, y)
                        row, col = math.floor(round(lat * 1e7) / 50000), math.floor(round(lon * 1e7) / 50000)
                        if sample == "vertex":
                            maxima["nominalDp"] = max(maxima["nominalDp"], nominal.Distance(point))
                            quantized = from_wgs.transform(round(lon * 1e7) / 1e7, round(lat * 1e7) / 1e7)
                            maxima["pureE7Round"] = max(maxima["pureE7Round"], math.dist((x, y), quantized))
                        # Check all cells reaching this source position within 140 m,
                        # including diagonal neighbours across a tile corner.
                        for r in range(row - 1, row + 2):
                            for c in range(col - 1, col + 2):
                                n = max(0, r / 200 - lat, lat - (r + 1) / 200) * 110975
                                e = max(0, c / 200 - lon, lon - (c + 1) / 200) * 111332 * math.cos(math.radians(lat))
                                if math.hypot(n, e) > 140:
                                    continue
                                lookup = "ownTile" if (r, c) == (row, col) else "neighbourTile"
                                counts[lookup] += 1
                                dist = shapes[(r, c), fid].Distance(point)
                                maxima[lookup] = max(maxima[lookup], dist)
                                maxima[sample] = max(maxima[sample], dist)
        ds = None
    assert len(attrs) == base - 1
    print(json.dumps({"records": len(attrs), "counts": counts, "maxMetres": maxima}, indent=2))
    assert maxima["vertex"] <= 0.05 and maxima["midpoint"] <= 0.05, maxima


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path)
    parser.add_argument("--pack", type=Path)
    args, remaining = parser.parse_known_args()
    if bool(args.source) != bool(args.pack):
        parser.error("--source and --pack must be supplied together")
    if args.source:
        audit(args.source, args.pack)
    unittest.main(argv=[__file__] + remaining)
