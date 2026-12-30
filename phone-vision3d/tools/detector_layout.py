"""Adapt the 2.34 detector layout for short and square phone inputs.

Run with onnx installed and the original 2.34 model as the first argument.
The two supported tensor heights are selected by detector-layout.mjs.
"""
from hashlib import sha256
from pathlib import Path
import sys

import onnx


def convert(source, output):
    binary = Path(source).read_bytes()
    if sha256(binary).hexdigest() != "3a7cdbd39ba3d5f7b072375aaf2a812ee0fea89185728521000c6c721c6cec1a":
        raise ValueError("Expected the 2.34 YOLOX-Tiny model")
    model = onnx.load_from_string(binary)
    # Intermediate annotations were inferred for the fixed square input.
    # The existing convolution strides and reshape operations work at
    # both heights. Retain every convolution weight and geometry constant.
    del model.graph.value_info[:]
    model.graph.input[0].type.tensor_type.shape.dim[2].dim_param = "height"
    for tensor in model.graph.output:
        if tensor.name in ("tmReference", "tmPresence", "output"):
            tensor.type.tensor_type.shape.dim[1].dim_param = "anchors"
    onnx.checker.check_model(model)
    onnx.save(model, output)


if __name__ == "__main__":
    convert(*sys.argv[1:])
