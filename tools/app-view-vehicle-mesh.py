#!/usr/bin/env python3
"""Render .tm3 meshes with the app's own camera and z-buffered flat triangles.

Uses OrbitRenderer's formulas (pitch, zoom -> distance 8.4/zoom, focal, TARGET_Z)
and a 1280x720 viewport, so the car appears at the size it has on the head unit.

    python3 tools/app-view-vehicle-mesh.py out.png old.tm3 new.tm3
Requires numpy and matplotlib.
"""
import struct
import sys

import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

W, H, TARGET_Z = 1280, 720, .72
VIEWS = [("기본 시점 (pitch 38, zoom .41)", 0, 38, .41, 1),
         ("확대 (zoom 1.2)", 0, 38, 1.2, 1),
         ("옆 뒤 (yaw 35, zoom 1.0)", 35, 30, 1.0, 1),
         ("앞 비스듬히 (yaw 150, zoom 1.0)", 150, 24, 1.0, 1)]


def load(path):
    d = open(path, "rb").read()
    _, v, f = struct.unpack(">IHH", d[:8])
    xyz = np.array(struct.unpack(">%dh" % (v * 3), d[8:8 + v * 6]), float).reshape(-1, 3) * .001
    o = 8 + v * 6
    idx, col = [], []
    for i in range(f):
        a, b, c, k = struct.unpack(">HHHI", d[o + i * 10:o + i * 10 + 10])
        idx.append((a, b, c)); col.append(k)
    rgb = np.array([[(k >> 16) & 255, (k >> 8) & 255, k & 255] for k in col], np.uint8)
    return xyz, np.array(idx), rgb


def render(xyz, faces, rgb, yaw, pitch, zoom, scale):
    y, p = np.radians(yaw), np.radians(pitch)
    cy_, sy_, cp, sp = np.cos(y), np.sin(y), np.cos(p), np.sin(p)
    dist = 8.4 / zoom
    focal = min(H * 1.16, W * 1.08)
    close = np.clip((zoom - .41) / .30, 0, 1)
    cx, cyy = W * .5, H * (.74 - .13 * close)
    x, yy, z = xyz.T
    camx = -sy_ * x - cy_ * yy
    camy = sp * (cy_ * x - sy_ * yy) + cp * (z - TARGET_Z)
    depth = dist + cp * (cy_ * x - sy_ * yy) - sp * (z - TARGET_Z)
    sx = (cx + focal * camx / depth) * scale
    sy = (cyy - focal * camy / depth) * scale
    l, r = int(sx.min()) - 2, int(sx.max()) + 3
    t, b = int(sy.min()) - 2, int(sy.max()) + 3
    img = np.zeros((b - t, r - l, 3), np.uint8) + np.array([32, 47, 58], np.uint8)
    zb = np.zeros((b - t, r - l))
    inv = 1 / depth
    px, py = sx - l, sy - t
    for (a, bb, c), colour in zip(faces, rgb):
        xs, ys = px[[a, bb, c]], py[[a, bb, c]]
        x0, x1 = max(int(np.floor(xs.min())), 0), min(int(np.ceil(xs.max())), img.shape[1] - 1)
        y0, y1 = max(int(np.floor(ys.min())), 0), min(int(np.ceil(ys.max())), img.shape[0] - 1)
        if x1 < x0 or y1 < y0:
            continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5)
        d = (ys[1] - ys[2]) * (xs[0] - xs[2]) + (xs[2] - xs[1]) * (ys[0] - ys[2])
        if abs(d) < 1e-9:
            continue
        w0 = ((ys[1] - ys[2]) * (gx - xs[2]) + (xs[2] - xs[1]) * (gy - ys[2])) / d
        w1 = ((ys[2] - ys[0]) * (gx - xs[2]) + (xs[0] - xs[2]) * (gy - ys[2])) / d
        w2 = 1 - w0 - w1
        inside = (w0 >= 0) & (w1 >= 0) & (w2 >= 0)
        iz = w0 * inv[a] + w1 * inv[bb] + w2 * inv[c]
        region = zb[y0:y1 + 1, x0:x1 + 1]
        win = inside & (iz > region)
        region[win] = iz[win]
        img[y0:y1 + 1, x0:x1 + 1][win] = colour
    return img


def main():
    out, paths = sys.argv[1], sys.argv[2:]
    plt.rcParams["font.family"] = "Noto Sans CJK JP"
    fig, axs = plt.subplots(len(paths), len(VIEWS), figsize=(4.2 * len(VIEWS), 3.3 * len(paths)), squeeze=False)
    for row, path in enumerate(paths):
        mesh = load(path)
        for col, (title, yaw, pitch, zoom, s) in enumerate(VIEWS):
            ax = axs[row][col]
            ax.imshow(render(*mesh, yaw, pitch, zoom, s), interpolation="nearest")
            ax.set_title(f"{path.split('/')[-1]} · {title}", fontsize=8)
            ax.axis("off")
    fig.savefig(out, dpi=110, bbox_inches="tight")


if __name__ == "__main__":
    main()
