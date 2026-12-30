"""Fit three vehicle-presence heads on top of the frozen 416px YOLOX-Tiny graph.

Run with the original ONNX file and a local, drive-split training NPZ. Features
are gathered at the same anchor index as each candidate, before postprocessing.
See docs/traffic-224.md. Training does not overwrite a deployed model.
"""
import argparse
import hashlib
from pathlib import Path

import numpy as np
import onnx
from onnx import TensorProto, helper, numpy_helper
from sklearn.linear_model import LogisticRegression

BASE_SHA = "427cc366d34e27ff7a03e2899b5e3671425c262ea2291f88bb942bc1cc70b0f7"
TAPS = (("784", "793"), ("810", "819"), ("836", "845"))
SCALE = 28.0


def train(x, geo, levels, labels):
    n = len(labels)
    if (x.shape != (n, 192) or geo.shape != (n, 11) or levels.shape != (n,)
            or labels.shape != (n,) or not np.isin(levels, [0, 1, 2]).all()
            or not np.isin(labels, [0, 1]).all()):
        raise ValueError("Expected 192 features, 11 geometry values, level 0..2 and label 0/1 per row")
    rows = np.column_stack([x.astype("d"), geo.astype("d") * SCALE])
    if not np.isfinite(rows).all():
        raise ValueError("Non-finite feature")
    weights, bias = [], []
    for level in range(3):
        take = levels == level
        if len(np.unique(labels[take])) != 2:
            raise ValueError("Require both vehicles and background at each scale")
        head = LogisticRegression(alpha=1/.0015, class_weight="balanced", max_iter=1500, tol=1e-7)
        head.fit(rows[take], labels[take])
        weights.append(head.coef_[0])
        bias.append(head.intercept_[0])
    return np.stack(weights), np.asarray(bias)


def export(base, dest, weights, bias):
    if hashlib.sha256(base.read_bytes()).hexdigest() != BASE_SHA:
        raise ValueError("This extractor requires the original YOLOX-Tiny 416 ONNX")
    model = onnx.load(base)
    graph = model.graph

    def const(name, val):
        graph.initializer.append(numpy_helper.from_array(val.astype("f"), name))
        return name

    def add(op, inputs, output, **kwargs):
        graph.node.append(helper.make_node(op, inputs, [output], **kwargs))
        return output

    maps = []
    for level, taps in enumerate(TAPS):
        parent = f"tm{level}_"
        features = add("Concat", list(taps), parent + "features", axis=1)
        kernel = const(parent + "W", weights[level, :192].reshape(1, 192, 1, 1))
        offset = const(parent + "B", bias[level:level+1])
        logits = add("Conv", [features, kernel, offset], parent + "logits", kernel_shape=[1, 1])
        maps.append(add("Flatten", [logits], parent + "map", axis=1))
    add("Concat", maps, "tmPresence", axis=1)
    add("Identity", [const("tmBoxWeights", weights[:, 192:] * SCALE)], "tmGeometry")
    graph.output.extend([
        helper.make_tensor_value_info("tmPresence", TensorProto.FLOAT, [1, 3549]),
        helper.make_tensor_value_info("tmGeometry", TensorProto.FLOAT, [3, 11])])
    model.doc_string = "Carrot TM 2.24. Frozen YOLOX-Tiny plus locally fitted presence heads. Scores are logits."
    onnx.checker.check_model(model)
    with dest.open("xb") as output:
        output.write(model.SerializeToString())
    print(hashlib.sha256(dest.read_bytes()).hexdigest(), dest.name)


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("base", type=Path)
    p.add_argument("data", type=Path)
    p.add_argument("dest", type=Path)
    args = p.parse_args()
    with np.load(args.data, allow_pickle=False) as ds:
        w, b = train(ds["features"], ds["geometry"], ds["levels"], ds["labels"])
    export(args.base, args.dest, w, b)
