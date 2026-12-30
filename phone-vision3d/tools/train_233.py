"""Train the four-way rear-view display classifier with NumPy.

Usage: python tools/train_233.py reviewed.json rear-weights.mjs
Each private row has anonymous segment n, track group, label C/S/V/T
(T includes other large vehicles) and the 30 values of reviewFeatures.
Use separate segments for evaluation. No images or row IDs are exported.
"""
from collections import Counter
import json
from pathlib import Path
import sys

import numpy as np


def fit(rows):
    classes = "CSVT"
    counts = Counter(r["label"] for r in rows)
    if set(counts) != set(classes) or min(counts.values()) < 10:
        raise ValueError("Need at least ten reviewed crops per class")
    x = np.asarray([r["features"] for r in rows], dtype=np.float64)
    if x.shape != (len(rows), 30) or not np.isfinite(x).all():
        raise ValueError("Expected 30 finite rear-view features")
    y = np.eye(len(classes))[[classes.index(r["label"]) for r in rows]]
    # Reduce the influence of long clips and repeated views of a stopped car.
    tracks = Counter((r["n"], r["group"]) for r in rows)
    segments = Counter((r["n"], r["label"]) for r in rows)
    weights = np.array([
        counts[r["label"]] ** -.60 /
        max(1., tracks[r["n"], r["group"]] / 4) ** .5 /
        max(1., segments[r["n"], r["label"]] / 20) ** .35 for r in rows
    ])
    weights /= weights.mean()
    center = x.mean(axis=0)
    scale = np.maximum(.14, x.std(axis=0))
    x = np.column_stack(((x - center) / scale, np.ones(len(rows))))
    w = np.zeros((x.shape[1], len(classes)))
    penalty = 32.
    step = 1 / (.5 * np.linalg.norm(x * np.sqrt(weights[:, None]), 2) ** 2 + penalty)
    for _ in range(1200):
        logits = x @ w
        exp = np.exp(logits - logits.max(axis=1, keepdims=True))
        error = exp / exp.sum(axis=1, keepdims=True) - y
        grad = x.T @ (error * weights[:, None])
        grad[:-1] += penalty * w[:-1]
        w -= step * grad
    w[:-1] /= scale[:, None]
    w[-1] -= center @ w[:-1]
    return w.round(7)


def main(source, destination):
    weights = fit(json.loads(Path(source).read_text("utf-8-sig")))
    lines = ["  " + json.dumps(row) for row in weights.tolist()]
    header = "// tools/train_233.py. Columns: car, SUV, van, other large vehicle. Last row: bias.\n"
    code = header + "export const rearWeights = [\n" + ",\n".join(lines) + "\n];\n"
    Path(destination).write_bytes(code.encode("utf-8"))


if __name__ == "__main__":
    main(*sys.argv[1:])
