#!/usr/bin/env python3
"""Convert a third-party car model (GLB/glTF/OBJ) into the app's TMV1 vehicle meshes.

The panel renderer draws flat-coloured triangles in software on the head unit, so
the source is reduced to what a camera above the road can see:

1. orient (+X forward, +Y left, +Z up) and scale to the TM facelift length;
2. drop interior, underbody and hidden faces by casting rays outward from each face;
3. sort faces into the renderer's material groups (body, glass, lamps, tyres ...);
4. simplify each group to a triangle budget and bake the same lighting as
   build-vehicle-mesh.py into one colour per face.

Requires Python 3, numpy, trimesh, embreex and vtk. Nothing here is
needed to build the Android app.

    python3 tools/import-vehicle-model.py model.glb app/src/main/assets/santafe.tm3
    python3 tools/import-vehicle-model.py model.glb app/src/main/assets/santafe-motion.tm3 --motion
    python3 tools/import-vehicle-model.py model.glb /tmp/x.tm3 --list-materials

Use --forward/--up when the source axes differ from glTF (+Y up, front along -Z is
common for car exports; check the preview and flip if needed), and --map to assign
material names the keyword rules miss.
"""
import argparse
import json
import re
import struct
import warnings
from pathlib import Path

import numpy as np
import trimesh
from vtkmodules.vtkCommonCore import vtkPoints
from vtkmodules.vtkCommonDataModel import vtkCellArray, vtkPolyData
from vtkmodules.vtkFiltersCore import vtkQuadricDecimation
from vtkmodules.util.numpy_support import numpy_to_vtk, numpy_to_vtkIdTypeArray, vtk_to_numpy

# TM facelift: 4785 x 1900 x 1685 mm, wheelbase 2765 mm.
LENGTH = 4.785
FACE_LIMIT, VERTEX_LIMIT = 1800, 3000

PALETTE = {  # linear base colours, as in make-vehicle-glb.py
    "Body": (0.60, 0.63, 0.67),  # metallic silver; reads as a shape, not white plastic
    "Glass": (0.028, 0.048, 0.068),
    "Taillight": (0.50, 0.012, 0.021),
    "Tire": (0.018, 0.020, 0.024),
    "Trim": (0.032, 0.038, 0.045),
    "Rim": (0.54, 0.57, 0.61),
    "Headlight": (0.88, 0.92, 0.99),
    "Blinker": (0.72, 0.22, 0.042),
    "Well": (0.012, 0.013, 0.015),
}
# Share of the triangle budget; small parts keep a floor so lamps survive.
SHARE = {"Body": .48, "Glass": .15, "Trim": .10, "Tire": .10, "Rim": .05,
         "Taillight": .05, "Headlight": .04, "Blinker": .02, "Well": .03}
FLOOR = {"Taillight": 24, "Headlight": 20, "Blinker": 6, "Well": 40}

KEYWORDS = [  # first match wins
    ("Glass", r"glass|window|windshield|windscreen|wind_?shield"),
    ("Taillight", r"tail|rear_?light|rear_?lamp|brake|stop_?lamp|reverse"),
    ("Blinker", r"blink|indicator|turn_?signal|amber|orange"),
    ("Headlight", r"head|front_?light|front_?lamp|drl|lamp|light"),
    ("Tire", r"tyre|tire|rubber"),
    ("Trim", r"black|plastic|trim|grill|grille|chrome|mirror|wiper|plate|badge|logo|seal|cladding|bumper_?low"),
    ("Rim", r"(?<![a-z])rim|wheel|alloy|disc|brake_?disk|caliper"),
    ("Body", r"body|paint|carpaint|car_?paint|metal|exterior"),
]

warnings.filterwarnings("ignore", category=DeprecationWarning)

AXES = {"+x": (0, 1), "-x": (0, -1), "+y": (1, 1), "-y": (1, -1), "+z": (2, 1), "-z": (2, -1)}


def load(path):
    scene = trimesh.load(path, force="scene", process=False)
    parts = []
    for name, geom in scene.geometry.items():
        if not isinstance(geom, trimesh.Trimesh) or len(geom.faces) == 0:
            continue
        for node in scene.graph.geometry_nodes.get(name, [name]):
            transform, _ = scene.graph[node]
            mesh = geom.copy()
            mesh.apply_transform(transform)
            parts.append((material_name(geom, name), material_color(geom), mesh))
    return parts


def material_name(mesh, fallback):
    material = getattr(mesh.visual, "material", None)
    name = getattr(material, "name", None)
    return f"{name or ''}|{fallback}"


def material_color(mesh):
    material = getattr(mesh.visual, "material", None)
    for attr in ("baseColorFactor", "diffuse", "main_color"):
        value = getattr(material, attr, None)
        if value is not None:
            c = np.array(value, float).ravel()[:4]
            if c.max() > 1.0:
                c = c / 255.0
            return c if len(c) == 4 else np.append(c[:3], 1.0)
    try:
        c = np.asarray(mesh.visual.face_colors, float).mean(0) / 255.0
        return c
    except Exception:
        return np.array([.7, .7, .7, 1.0])


def classify(name, rgba, overrides):
    for pattern, group in overrides.items():
        if re.search(pattern, name, re.I):
            return group
    for group, pattern in KEYWORDS:
        if re.search(pattern, name, re.I):
            return group
    r, g, b, a = rgba
    hi, lo = max(r, g, b), min(r, g, b)
    if a < .7:
        return "Glass"
    if r > .35 and r > 2.2 * g and r > 2.2 * b:
        return "Taillight"
    if r > .5 and .2 < g < .6 * r and b < .25 * r:
        return "Blinker"
    if hi < .12:
        return "Trim"
    return "Body"


def orient(vertices, forward, up):
    fa, fs = AXES[forward]
    ua, us = AXES[up]
    if fa == ua:
        raise SystemExit("--forward and --up must use different axes")
    x = np.zeros(3); x[fa] = fs
    z = np.zeros(3); z[ua] = us
    y = np.cross(z, x)  # left-handed check: +Y is left when +X forward, +Z up
    basis = np.stack([x, y, z])
    return vertices @ basis.T, np.linalg.det(basis)


def visible_faces(mesh, rays_per_face=40, min_up=-0.15):
    """A face is kept when a ray leaving it toward the upper hemisphere escapes."""
    tri = mesh.triangles
    centres = tri.mean(1)
    normals = mesh.face_normals
    k = np.arange(rays_per_face) + .5
    phi = np.arccos(1 - 2 * k / rays_per_face)
    theta = np.pi * (1 + 5 ** .5) * k
    dirs = np.stack([np.cos(theta) * np.sin(phi), np.sin(theta) * np.sin(phi), np.cos(phi)], 1)
    dirs = dirs[dirs[:, 2] > min_up]
    eps = 2e-4 * LENGTH  # ~1 mm: glass sits a few mm off the body shell
    keep = np.zeros(len(tri), bool)
    intersector = trimesh.ray.ray_pyembree.RayMeshIntersector(mesh)
    for d in dirs:
        todo = np.where(~keep)[0]
        if len(todo) == 0:
            break
        # Winding in downloaded models is unreliable: test whichever side faces d.
        side = np.sign(normals[todo] @ d)
        side[side == 0] = 1
        origins = centres[todo] + (eps * side)[:, None] * normals[todo] + eps * d
        hit = intersector.intersects_any(origins, np.repeat(d[None], len(todo), 0))
        keep[todo[~hit]] = True
    return keep


def decimate(vertices, faces, target):
    points = vtkPoints()
    points.SetData(numpy_to_vtk(np.ascontiguousarray(vertices), deep=True))
    cells = vtkCellArray()
    ids = np.column_stack((np.full(len(faces), 3), faces)).astype(np.int64).ravel()
    cells.SetCells(len(faces), numpy_to_vtkIdTypeArray(ids, deep=True))
    mesh = vtkPolyData()
    mesh.SetPoints(points)
    mesh.SetPolys(cells)
    q = vtkQuadricDecimation()
    q.SetInputData(mesh)
    q.SetTargetReduction(1.0 - target / len(faces))
    q.Update()
    out = q.GetOutput()
    if out.GetNumberOfPolys() == 0:
        return vertices[:0], faces[:0]
    tri = vtk_to_numpy(out.GetPolys().GetData()).reshape((-1, 4))[:, 1:]
    return vtk_to_numpy(out.GetPoints().GetData()).astype(float), tri


def components(vertices, faces):
    mesh = trimesh.Trimesh(vertices, faces, process=False)
    mesh.merge_vertices()
    labels = trimesh.graph.connected_component_labels(mesh.face_adjacency, node_count=len(mesh.faces))
    for label in np.unique(labels):
        sub = mesh.faces[labels == label]
        used, local = np.unique(sub, return_inverse=True)
        yield np.asarray(mesh.vertices)[used], local.reshape(-1, 3)


def simplify(vertices, faces, target):
    """Decimate each loose part on its own so thin panels (glass, lamps, arches)
    are not merged or torn by neighbours; parts get budget by visible area."""
    if len(faces) <= target:
        return vertices, faces
    parts = list(components(vertices, faces))
    areas = np.array([trimesh.Trimesh(v, f, process=False).area for v, f in parts])
    order = np.argsort(-areas)
    total = areas.sum() or 1.0
    out_v, out_f, used = [], [], 0
    base = 0
    for rank, i in enumerate(order):
        v, f = parts[i]
        left = target - used
        if left < 2:
            break
        share = int(round(target * areas[i] / total))
        # A visible part (mirror, lamp, handle) keeps enough faces to read as a
        # shape instead of collapsing into a lone shard; tiny bits get none.
        size = np.ptp(v, axis=0).max()
        floor = min(len(f), 12) if size > .10 else 0
        limit = min(len(f), left, max(floor, share))
        if limit < 2:
            continue
        if limit < len(f):
            v, f = decimate(v, f, limit)
            if len(f) > limit or len(f) == 0:
                continue
        out_v.append(v); out_f.append(f + base); base += len(v); used += len(f)
    if not out_f:
        return vertices[:0], faces[:0]
    return np.vstack(out_v), np.vstack(out_f)


def outward(vertices, faces, centre=None):
    """Keep the source winding, but flip a closed or bulky loose part whose faces
    mostly point inward (negative signed volume about its own centre)."""
    faces = faces.copy()
    for idx in part_faces(faces):
        sub = faces[idx]
        edges = np.sort(np.concatenate([sub[:, [0, 1]], sub[:, [1, 2]], sub[:, [2, 0]]]), axis=1)
        _, counts = np.unique(edges, axis=0, return_counts=True)
        tri = vertices[sub]
        extent = np.ptp(tri.reshape(-1, 3), axis=0)
        if (counts != 2).any() and extent.min() < .2 * extent.max():
            continue  # open, flat part (strip, panel): trust the source winding
        n = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
        c = tri.reshape(-1, 3).mean(0)
        if np.einsum("ij,ij->", n, tri.mean(1) - c) < 0:
            faces[idx] = faces[idx][:, ::-1]
    return faces


def part_faces(faces):
    parent = np.arange(faces.max() + 1)

    def root(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i
    for a, b, c in faces:
        ra, rb, rc = root(a), root(b), root(c)
        parent[rb] = ra; parent[rc] = ra
    labels = np.array([root(a) for a in faces[:, 0]])
    for label in np.unique(labels):
        yield np.where(labels == label)[0]


def lift(vertices, faces, distance):
    """Push glass a few mm out along its vertex normals. Decimation pulls thin
    panes back into the body shell, which then shows through in patches."""
    tri = vertices[faces]
    n = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    normals = np.zeros_like(vertices)
    for k in range(3):
        np.add.at(normals, faces[:, k], n)
    length = np.linalg.norm(normals, axis=1)[:, None]
    return vertices + distance * normals / np.maximum(length, 1e-12)


def face_color(group, normal, centre_z):
    base = np.array(PALETTE[group])
    key = max(0.0, np.dot(normal, [.30, .44, .846]))
    rim = max(0.0, np.dot(normal, [-.73, -.46, .504]))
    sky = max(0.0, normal[2])
    height = min(1.0, max(0.0, centre_z / 1.33))
    if group == "Body":  # stronger key/fill split so panels and edges read at 80 px
        rgb = base * ((.24 + .58 * key + .26 * rim + .14 * sky) * (.80 + .20 * height))
    else:
        rgb = base * ((.32 + .42 * key + .23 * rim + .10 * sky) * (.83 + .17 * height))
    if group == "Body":
        rgb += (.060 * sky * sky + .022 * rim) * np.array([.82, .92, 1.0])
    elif group == "Glass":
        rgb += (.045 * sky + .032 * rim) * (0.30 + .70 * height) * np.array([.37, .68, 1.0])
    elif group in ("Headlight", "Taillight", "Blinker"):
        rgb = base * .97
    rgb = np.clip(rgb, 0, 1)
    srgb = np.where(rgb <= .0031308, 12.92 * rgb, 1.055 * rgb ** (1 / 2.4) - .055)
    r, g, b = np.round(srgb * 255).astype(int)
    return 0xff000000 | int(r << 16 | g << 8 | b)


def wheel_wells(v, f, groups, segments=10):
    """Dark inner discs behind each tyre so the arch opening does not show the road
    through the car. Wheel centres come from the tyre faces in each quadrant."""
    tyre = np.unique(f[groups == "Tire"])
    if len(tyre) == 0:
        return np.zeros((0, 3)), np.zeros((0, 3), int)
    p = v[tyre]
    out_v, out_f = [], []
    for sx in (1, -1):
        for sy in (1, -1):
            q = p[(np.sign(p[:, 0]) == sx) & (np.sign(p[:, 1]) == sy)]
            if len(q) < 8:
                continue
            centre = (q.max(0) + q.min(0)) / 2
            radius = (q[:, 2].max() - q[:, 2].min()) / 2 * 1.22
            inner = np.abs(q[:, 1]).min() - 0.02
            base = len(out_v)
            out_v.append([centre[0], sy * inner, centre[2]])
            for k in range(segments + 1):
                a = np.pi * k / segments  # upper half: the arch
                out_v.append([centre[0] + radius * np.cos(a), sy * inner,
                              max(0.05, centre[2] + radius * np.sin(a))])
            for k in range(segments):
                tri = [base, base + 1 + k, base + 2 + k]
                out_f.append(tri if sy > 0 else tri[::-1])  # face outward (+y on the left)
    return np.array(out_v, float), np.array(out_f, int)


def write_tm3(path, vertices, faces, colors):
    mm = np.round(vertices * 1000).astype(int)
    if np.abs(mm).max() > 32767:
        raise SystemExit("mesh exceeds the TMV1 coordinate range")
    out = bytearray(struct.pack(">IHH", 0x544d5631, len(vertices), len(faces)))
    out += struct.pack(">%dh" % mm.size, *mm.ravel())
    for (a, b, c), colour in zip(faces, colors):
        out += struct.pack(">HHHI", a, b, c, colour)
    Path(path).write_bytes(bytes(out))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("source")
    ap.add_argument("output")
    ap.add_argument("--motion", action="store_true", help="smaller mesh used while the camera moves")
    ap.add_argument("--budget", type=int, help="triangle budget (default 1700, motion 700)")
    ap.add_argument("--forward", default="-z", choices=AXES, help="source axis pointing to the car front")
    ap.add_argument("--up", default="+y", choices=AXES, help="source up axis")
    ap.add_argument("--map", help="JSON object {material regex: group}")
    ap.add_argument("--list-materials", action="store_true")
    ap.add_argument("--wheel-wells", action="store_true", help="add dark discs inside open wheel arches")
    ap.add_argument("--report", help="write a JSON summary here")
    args = ap.parse_args()

    overrides = json.loads(Path(args.map).read_text()) if args.map else {}
    parts = load(args.source)
    if not parts:
        raise SystemExit("no triangle meshes found")
    if args.list_materials:
        for name, rgba, mesh in parts:
            print(f"{classify(name, rgba, overrides):10s} {len(mesh.faces):7d}  rgba={np.round(rgba, 2)}  {name}")
        return

    # One mesh for ray casting, remembering each face's group.
    verts, faces, groups = [], [], []
    offset = 0
    for name, rgba, mesh in parts:
        group = classify(name, rgba, overrides)
        if group is None or group == "Skip":
            continue
        v, det = orient(np.asarray(mesh.vertices, float), args.forward, args.up)
        f = np.asarray(mesh.faces)
        if det < 0:
            f = f[:, ::-1]
        verts.append(v); faces.append(f + offset); groups += [group] * len(f)
        offset += len(v)
    v = np.vstack(verts); f = np.vstack(faces); groups = np.array(groups)

    # Scale by body length (mirrors do not change length) and put the wheels on z=0.
    span = v.max(0) - v.min(0)
    v = v * (LENGTH / span[0])
    v -= [(v[:, 0].max() + v[:, 0].min()) / 2, (v[:, 1].max() + v[:, 1].min()) / 2, v[:, 2].min()]

    if args.wheel_wells:
        wv, wf = wheel_wells(v, f, groups)
        f = np.vstack([f, wf + len(v)]); v = np.vstack([v, wv]); groups = np.append(groups, ["Well"] * len(wf))
    whole = trimesh.Trimesh(v, f, process=False)
    keep = visible_faces(whole)
    keep[groups == "Well"] = True  # seen only through the arch gap around the tyre
    budget = args.budget or (700 if args.motion else 1700)
    budget = min(budget, FACE_LIMIT)

    present = {g: int(((groups == g) & keep).sum()) for g in PALETTE}
    active = {g: n for g, n in present.items() if n}
    share = sum(SHARE[g] for g in active)
    centre = np.array([0, 0, v[:, 2].max() * .45])
    scale = 1.0
    for _ in range(12):
        v2, f2, out_c, report = assemble(v, f, groups, keep, active, present, share,
                                         budget * scale, args.motion, centre)
        if len(f2) <= budget:
            break
        scale *= .92 * budget / len(f2)
    if len(f2) > FACE_LIMIT or len(v2) > VERTEX_LIMIT:
        raise SystemExit(f"{len(f2)} faces / {len(v2)} vertices exceed {FACE_LIMIT}/{VERTEX_LIMIT}; lower --budget")
    write_tm3(args.output, v2, f2, out_c)
    size = (v2.max(0) - v2.min(0)) * 1000
    summary = {"faces": int(len(f2)), "vertices": int(len(v2)),
               "size_mm": [int(round(s)) for s in size], "groups": report}
    print(json.dumps(summary, ensure_ascii=False))
    if args.report:
        Path(args.report).write_text(json.dumps(summary, ensure_ascii=False, indent=2))


def assemble(v, f, groups, keep, active, present, share, budget, motion, centre):
    out_v, out_f, out_c, report = [], [], [], {}
    for g in active:
        target = max(FLOOR.get(g, 0) // (2 if motion else 1), int(budget * SHARE[g] / share))
        sel = np.where((groups == g) & keep)[0]
        used, local = np.unique(f[sel], return_inverse=True)
        gv, gf = simplify(v[used], local.reshape(-1, 3), target)
        if len(gf) == 0:
            continue
        gf = outward(gv, gf, centre)
        if g == "Glass":
            gv = lift(gv, gf, .008)
        tri = gv[gf]
        n = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
        n /= np.linalg.norm(n, axis=1)[:, None] + 1e-12
        base = sum(len(x) for x in out_v)
        out_v.append(gv); out_f.append(gf + base)
        out_c += [face_color(g, n[i], tri[i, :, 2].mean()) for i in range(len(gf))]
        report[g] = {"source": int((groups == g).sum()), "visible": present[g], "kept": int(len(gf))}
    v2 = np.vstack(out_v); f2 = np.vstack(out_f)
    # Drop degenerate triangles produced by simplification.
    tri = v2[f2]
    area = np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1)
    good = area > 1e-7
    f2 = f2[good]; out_c = [c for c, ok in zip(out_c, good) if ok]
    used, local = np.unique(f2, return_inverse=True)
    return v2[used], local.reshape(-1, 3), out_c, report


if __name__ == "__main__":
    main()
