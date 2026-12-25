"""Convert a trained .pth network to the half-precision ONNX file the website uses.

    python export_onnx.py net_g_latest.pth ../public/models/xray.onnx
"""
import sys

import numpy as np
import onnx
import onnxruntime
import torch
from onnxconverter_common import float16

from net import load

source, target = sys.argv[1:]
model = load(source)
sample = torch.rand(1, 3, 64, 64)
axes = {"image": {0: "n", 2: "h", 3: "w"}, "upscaled": {0: "n", 2: "H", 3: "W"}}
torch.onnx.export(model, sample, target, input_names=["image"], output_names=["upscaled"],
                  opset_version=17, dynamo=False, dynamic_axes=axes)
onnx.save(float16.convert_float_to_float16(onnx.load(target), keep_io_types=True), target)

converted = onnxruntime.InferenceSession(target).run(None, {"image": sample.numpy()})[0]
with torch.no_grad():
    print("largest difference from PyTorch:", np.abs(converted - model(sample).numpy()).max())
