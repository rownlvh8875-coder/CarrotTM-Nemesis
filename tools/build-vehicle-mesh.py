#!/usr/bin/env python3
"""Build the panel LOD from the project's original Santa Fe TM 2021 display model.

Use Python 3, numpy and vtk==9.3.1. Pass ego_santafe_tm_2021.glb (in the phone
APK under assets/www/models) and the output TMV1 mesh. Add --motion for the
smaller touch-interaction mesh.
No build-time or runtime dependency on Python/VTK for the Android project.
"""
import argparse
import hashlib
import json
from pathlib import Path
import struct
from collections import Counter, defaultdict

import numpy as np
from vtkmodules.vtkCommonCore import vtkPoints
from vtkmodules.vtkCommonDataModel import vtkPolyData, vtkCellArray
from vtkmodules.vtkFiltersCore import vtkQuadricDecimation
from vtkmodules.util.numpy_support import numpy_to_vtk, numpy_to_vtkIdTypeArray, vtk_to_numpy

SOURCE_SHA256 = "c521d21563aaec964be6d2392c6bb6693ce8d9aa47e80f4f4c3095eb220cab08"
# Budget by source component. Separate simplification preserves small lamps and window seals.
BUDGET = {
    "Body": [330, 122, 0, 0, 14, 0, 0, 14, 12, 14],
    "Glass": [12, 8, 12] * 2 + [32, 28],
    "Taillight": [8, 26, 14, 8, 14, 8],
    "Tire": [50] * 4,
    "Trim": [10, 10, 14, 14, 6, 8]*2 + [18, 12] + [10, 10, 8]*2 + [18] + [18]*4,
    "Headlight": [14, 12, 6]*2,
    "BlinkerL": [6, 6], "BlinkerR": [6, 6],
}

MOTION_BUDGET = {
    "Body": [128, 58, 0, 0, 8, 0, 0, 8, 0, 12],
    "Glass": [6, 4, 6] * 2 + [12, 12],
    "Taillight": [0, 14, 8, 0, 8, 0],
    "Tire": [36] * 4,
    "Trim": [8, 6, 0, 0, 0, 0]*2 + [12, 8] + [6, 6, 0]*2 + [18] + [0]*4,
    "Headlight": [8, 8, 0]*2, "BlinkerL": [0, 0], "BlinkerR": [0, 0],
}


def accessor(doc, payload, index):
    a = doc["accessors"][index]
    view = doc["bufferViews"][a["bufferView"]]
    width = 3 if a["type"] == "VEC3" else 1
    return np.frombuffer(payload, dtype={5126:"<f4", 5123:"<u2", 5125:"<u4"}[a["componentType"]],
                         offset=view.get("byteOffset", 0) + a.get("byteOffset", 0),
                         count=a["count"] * width).reshape((-1, width))


def components(vertices, faces):
    # glTF seams duplicate vertices at sharp normals. Weld before finding connected parts.
    vertices, inverse = np.unique(vertices.round(5), axis=0, return_inverse=True)
    faces = inverse[faces]
    parents = list(range(len(vertices)))

    def root(i):
        while i != parents[i]:
            parents[i] = parents[parents[i]]
            i = parents[i]
        return i

    for a, b, c in faces:
        parents[root(a)] = parents[root(b)] = root(c)
    groups = defaultdict(list)
    for f in faces:
        groups[root(f[0])].append(f)
    for group in groups.values():
        indices, local = np.unique(group, return_inverse=True)
        yield vertices[indices], local.reshape((-1, 3))


def budget(material, component, center, moving):
    if material != "Rim":
        return (MOTION_BUDGET if moving else BUDGET)[material][component]
    if component < 8:  # Lower window/rocker mouldings.
        return 0
    if component == 8:
        return 8 if moving else 16  # Grille surround.
    if component < 102:  # Only retain three evenly spaced rows of original grille diamonds.
        x, y, z = center
        if moving:
            return 4 if abs(y - .752) < .009 and (component - 55) % 3 == 1 else 0
        return 4 if (abs(y - .627) < .009 or abs(y - .752) < .009 or abs(y - .874) < .009
                     ) and abs(x / .187 - round(x / .187)) < .22 else 0
    if component < 110:
        return 0 if moving else [8, 16, 6, 0, 0, 8, 8, 8][component - 102]
    # The four wheel groups each consist of a ring, a hub and ten spokes.
    wheel_part = (component - 110) % 12
    if wheel_part < 2:
        return ([12, 6] if moving else [30, 10])[wheel_part]
    return 0 if moving and wheel_part % 2 else 2


def moving_tire(vertices):
    """Keep two original circumference rings at twelve angles and the outer tire cheek."""
    side = np.sign(vertices[:, 0].mean())
    center = (vertices.max(0) + vertices.min(0)) / 2
    v = []
    for radius_x in (.751, .911):
        ring = vertices[np.isclose(vertices[:, 0], side * radius_x)]
        phase = np.arctan2(ring[:, 1] - center[1], ring[:, 2] - center[2]) % (2 * np.pi)
        ring = ring[np.argsort(phase)]
        v.extend(ring[np.rint(np.arange(12) * len(ring) / 12).astype(int)])
    v.append([side * .911, center[1], center[2]])
    f = []
    for i in range(12):
        j = (i + 1) % 12
        f += [[i, j, 12+j], [i, 12+j, 12+i], [12+i, 12+j, 24]]
    v = np.array(v)
    f = np.array(f)
    for i, t in enumerate(f):
        a, b, c = v[t]
        norm = np.cross(b-a, c-a)
        outward = np.array([side, 0, 0]) if 24 in t else (a+b+c)/3-center
        if np.dot(norm, outward) < 0:
            f[i] = t[::-1]
    return v, f


def decimate(vertices, faces, limit):
    if len(faces) <= limit:
        return vertices, faces
    points = vtkPoints()
    points.SetData(numpy_to_vtk(vertices, deep=True))
    cells = vtkCellArray()
    vtk_indices = np.column_stack((np.full(len(faces), 3), faces)).astype(np.int64).ravel()
    cells.SetCells(len(faces), numpy_to_vtkIdTypeArray(vtk_indices, deep=True))
    mesh = vtkPolyData()
    mesh.SetPoints(points)
    mesh.SetPolys(cells)
    simplify = vtkQuadricDecimation()
    simplify.SetInputData(mesh)
    simplify.SetTargetReduction(1.0 - limit / len(faces))
    simplify.Update()
    result = simplify.GetOutput()
    triangles = vtk_to_numpy(result.GetPolys().GetData()).reshape((-1, 4))[:, 1:]
    return vtk_to_numpy(result.GetPoints().GetData()).astype(float), triangles


def exterior_winding(vertices, faces):
    """Closed solids have positive signed volume. Open trim faces point out of the car."""
    tri = vertices[faces]
    n = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    ctr = vertices.mean(axis=0)
    edges = Counter(tuple(sorted(e)) for a, b, c in faces for e in ((a,b), (b,c), (c,a)))
    if all(count == 2 for count in edges.values()):
        s = np.einsum("ij,ij", n, tri[:, 0] - ctr).sum()
    else:
        s = np.dot(n.sum(axis=0), ctr - np.array([0, .65, 2.4]))
    return faces[:, ::-1] if s < 0 else faces


def face_color(linear_base, material, normal, centre):
    # Bake a warm key, soft blue sky fill and a rear rim light. On the unit the
    # mesh is still drawn with a single stored colour per face.
    key = max(0.0, np.dot(normal, [.30, .44, .846]))
    rim = max(0.0, np.dot(normal, [-.73, -.46, .504]))
    sky = max(0.0, normal[2])
    height = min(1.0, max(0.0, centre[2] / 1330))
    rgb = linear_base * ((.32 + .42 * key + .23 * rim + .10 * sky) * (.83 + .17 * height))
    if material == "Body":
        sheen = .060 * sky * sky + .022 * rim
        rgb += sheen * np.array([.82, .92, 1.0])
    elif material == "Glass":
        reflection = (.045 * sky + .032 * rim) * (0.30 + .70 * height)
        rgb += reflection * np.array([.37, .68, 1.0])
    elif material in ("Headlight", "Taillight", "BlinkerL", "BlinkerR"):
        rgb = linear_base * .97
    rgb = np.clip(rgb, 0, 1)
    srgb = np.where(rgb <= .0031308, 12.92 * rgb, 1.055 * rgb ** (1/2.4) - .055)
    r, g, b = np.round(srgb * 255).astype(int)
    return 0xff000000 | int(r<<16 | g<<8 | b)


def build(path, output, moving):
    raw = path.read_bytes()
    assert hashlib.sha256(raw).hexdigest() == SOURCE_SHA256, "unexpected source GLB"
    length = struct.unpack_from("<I", raw, 12)[0]
    doc = json.loads(raw[20:20+length])
    payload = raw[28+length:]
    xyz, lookup, triangles, colors = [], {}, [], []
    counts = Counter()
    for prim in doc["meshes"][0]["primitives"]:
        material = doc["materials"][prim["material"]]
        name = material["name"]
        base = np.array(material["pbrMetallicRoughness"]["baseColorFactor"][:3])
        positions = accessor(doc, payload, prim["attributes"]["POSITION"]).astype(float)
        indices = accessor(doc, payload, prim["indices"]).reshape((-1, 3))
        for k, (v, f) in enumerate(components(positions, indices)):
            limit = budget(name, k, (v.max(0)+v.min(0))*.5, moving)
            if not limit:
                continue
            f = exterior_winding(v, f)
            if moving and name == "Tire":
                v, f = moving_tire(v)
            else:
                v, f = decimate(v, f, limit)
            # glTF is +X right, +Y up, +Z toward the tail. Centre the footprint in road space.
            road = np.column_stack((2.3925 - v[:, 2], -v[:, 0], v[:, 1]))
            road = np.round(road * 1000).astype(int)
            for face in f:
                coords = road[face]
                n = np.cross(coords[1] - coords[0], coords[2] - coords[0])
                magnitude = np.linalg.norm(n)
                if magnitude < 2:  # Discard collapsed faces after millimetre quantisation.
                    continue
                tri = []
                for vert in coords:
                    q = tuple(vert)
                    if q not in lookup:
                        lookup[q] = len(xyz)
                        xyz.append(q)
                    tri.append(lookup[q])
                triangles.append(tri)
                colors.append(face_color(base, name, n / magnitude, coords.mean(axis=0)))
                counts[name] += 1
    assert len(triangles) <= 1800 and len(xyz) <= 3000
    with output.open('wb') as sink:
        sink.write(struct.pack('>4sHH', b'TMV1', len(xyz), len(triangles)))
        for point in xyz:
            sink.write(struct.pack('>hhh', *point))
        for face, color in zip(triangles, colors):
            sink.write(struct.pack('>HHHI', *face, color))
    print(len(xyz), "vertices,", len(triangles), "triangles,", output.stat().st_size, "bytes")
    print(counts, np.min(xyz,0), np.max(xyz,0))


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('glb', type=Path)
    p.add_argument('output', type=Path)
    p.add_argument('--motion', action='store_true', help='build the gesture-time level of detail')
    a = p.parse_args()
    build(a.glb, a.output, a.motion)
