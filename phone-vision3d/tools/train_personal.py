"""Fit a new private five-way classification head on labelled crops.

Input NPZ contains (N,224,224,3) uint8 RGB crops, (N,12) raw cropContext
features, and (N,) Unicode labels. Reserve separate drives before running.
Only a new output file is written. No download or automatic deployment.
"""
import argparse
from pathlib import Path

import numpy as np
import onnx
import onnxruntime as ort
from onnx import numpy_helper

LABELS = np.array(["bus", "car", "suv", "truck", "van"])
SCALE = .12 * np.array([2, 2, 1, .3, 1, .5, .4, 1, 1.5, .6, 1, 1])
DEFAULT = Path(__file__).resolve().parents[1] / "www/assets/vision/adapted.onnx"


def fit(features, context, labels):
    """Solve multiclass ridge regression with a regularized intercept."""
    if set(labels.tolist()) != set(LABELS):
        raise ValueError("Use all five types and exclude unknown labels")
    if features.shape != (len(labels), 1280) or context.shape != (len(labels), 12):
        raise ValueError("Invalid training array shapes")
    features = features.astype(np.float64)
    unit = features / np.maximum(np.linalg.norm(features, axis=1, keepdims=True), 1e-7)
    matrix = np.column_stack((unit, context * SCALE, np.ones(len(labels))))
    if not np.isfinite(matrix).all():
        raise ValueError("Non-finite training data")
    targets = (labels[:, None] == LABELS).astype(np.float64)
    if len(matrix) <= matrix.shape[1]:
        gram = matrix @ matrix.T
        gram.flat[::len(gram) + 1] += .15
        head = matrix.T @ np.linalg.solve(gram, targets)
    else:
        gram = matrix.T @ matrix
        gram.flat[::len(gram) + 1] += .15
        head = np.linalg.solve(gram, matrix.T @ targets)
    return {"tm_weights": head[:1280], "tm_context": head[1280:-1] * SCALE[:, None],
            "tm_bias": head[-1]}


def embed(model, crops):
    if crops.shape[1:] != (224, 224, 3) or crops.dtype != np.uint8:
        raise ValueError("Expected 224 x 224 RGB uint8 crops")
    features = onnx.utils.Extractor(onnx.shape_inference.infer_shapes(model)).extract_model(
        ["input"], ["464"])
    options = ort.SessionOptions()
    options.intra_op_num_threads = 3
    session = ort.InferenceSession(features.SerializeToString(), options,
                                   providers=["CPUExecutionProvider"])
    out = np.empty((len(crops), 1280), dtype=np.float32)
    for i, rgb in enumerate(crops):
        image = (rgb / 255. - [.485, .456, .406]) / [.229, .224, .225]
        tensor = image.transpose(2, 0, 1)[None].astype(np.float32)
        out[i] = session.run(["464"], {"input": tensor})[0].reshape(1280)
    return out


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("data", type=Path)
    p.add_argument("output", type=Path)
    p.add_argument("--template", type=Path, default=DEFAULT)
    args = p.parse_args()
    if args.output.suffix != ".onnx" or args.output.exists():
        p.error("Choose a new .onnx file")
    model = onnx.load(args.template)
    with np.load(args.data, allow_pickle=False) as data:
        labels, ctx, rgb = data["labels"], data["context"], data["rgb"]
    if labels.ndim != 1 or labels.dtype.kind != "U" or len(rgb) != len(labels):
        p.error("Expected one Unicode label per image")
    params = fit(embed(model, rgb), ctx, labels)
    for tensor in model.graph.initializer:
        if tensor.name in params:
            tensor.CopyFrom(numpy_helper.from_array(params.pop(tensor.name).astype("f"), tensor.name))
    if params:
        raise ValueError("Incompatible model template")
    onnx.checker.check_model(model)
    with args.output.open("xb") as out:
        out.write(model.SerializeToString())
    print(f"Fitted {len(labels)} observations. Validate on separate drives before use.")


if __name__ == "__main__":
    main()
