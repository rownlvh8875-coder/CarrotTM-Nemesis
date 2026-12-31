"""Store the float32 weights of the three recognition models as float16.

    python tools/halve_weights.py <folder with the .onnx files> <output folder>

A Cast stands behind every halved weight. ONNX Runtime folds it when the model
is opened, so pictures are still computed in float32 and at the same speed.
The training tools need the float32 files of release 2.46.0 or older.
"""
import os
import sys

import numpy as np
import onnx
from onnx import TensorProto, helper, numpy_helper


def halved(tensor, name):
    values = numpy_helper.to_array(tensor)
    if values.dtype != np.float32 or values.size < 256:
        return None
    small = values.astype(np.float16)
    return numpy_helper.from_array(small, name) if np.isfinite(small).all() else None


def halve(model):
    graph = model.graph
    names = {tensor.name for tensor in graph.initializer}
    weights, casts, nodes = [], [], []

    def store(tensor, name):
        small = halved(tensor, name + "_h")
        if small is None:
            return False
        weights.append(small)
        casts.append(helper.make_node("Cast", [small.name], [name], to=TensorProto.FLOAT))
        return True

    for tensor in graph.initializer:
        if not store(tensor, tensor.name):
            weights.append(tensor)
    for node in graph.node:
        constant = node.op_type == "Constant" and node.attribute[0].name == "value"
        if not constant or not store(node.attribute[0].t, node.output[0]):
            nodes.append(node)
    inputs = [value for value in graph.input if value.name not in names]
    for field, content in ((graph.initializer, weights), (graph.node, casts + nodes), (graph.input, inputs)):
        kept = list(content)
        del field[:]
        field.extend(kept)
    onnx.checker.check_model(model)
    return model


def widened(model):
    """The same graph with plain float32 weights again, for tools that edit them."""
    graph = model.graph
    small = {tensor.name: tensor for tensor in graph.initializer}
    nodes = []
    for node in graph.node:
        tensor = small.get(node.input[0]) if node.op_type == "Cast" else None
        if tensor is None:
            nodes.append(node)
            continue
        wide = numpy_helper.to_array(tensor).astype(np.float32)
        graph.initializer.remove(tensor)
        graph.initializer.append(numpy_helper.from_array(wide, node.output[0]))
    del graph.node[:]
    graph.node.extend(nodes)
    return model


if __name__ == "__main__":
    source, target = sys.argv[1:3]
    for name in ("yolox_tiny.onnx", "type.onnx", "adapted.onnx"):
        onnx.save(halve(onnx.load(os.path.join(source, name))), os.path.join(target, name))
