# On-device inference assets

The runtime and weights below run locally. No driver recordings are embedded.

* YOLOX-Tiny by Megvii-BaseDetection, base 416 × 416 BGR COCO detector from the [0.1.1rc0 release](https://github.com/Megvii-BaseDetection/YOLOX/releases/download/0.1.1rc0/yolox_tiny.onnx). See LICENSE-YOLOX.txt.
* [PaddleClas PULC vehicle attribute](https://github.com/PaddlePaddle/PaddleClas/blob/release/2.6/docs/en/PULC/PULC_vehicle_attribute_en.md), PaddlePaddle authors. The [source model](https://bj.bcebos.com/v1/paddleclas/models/PULC/vehicle_attribute_infer.tar) was converted from inference.pdmodel and inference.pdiparams to type.onnx using paddle2onnx 1.3.1, opset 13, FP32. See LICENSE-PaddleClas.txt. The original output order is retained. The worker normalizes a 256 × 192 RGB crop and uses output positions 10 through 18 together with the additional learned scores below.
* [ONNX Runtime Web 1.22.0](https://github.com/microsoft/onnxruntime/tree/v1.22.0/js/web), Microsoft Corporation. The three files starting with ort are unmodified files from the npm distribution. See LICENSE-ORT.txt and ThirdPartyNotices-ORT.txt.

## SHA-256

    427cc366d34e27ff7a03e2899b5e3671425c262ea2291f88bb942bc1cc70b0f7  yolox_tiny.onnx (original, not bundled)
    90f5ba65d6b0243e75911623991e6d1904c5d79d53c7ef5ccfa9a535a84eff47  yolox_tiny.onnx (modified in 2.24)
    bba326342be959292ec628473d82a0dd9cea43d115e3b4364b4244a0fd104c8b  vehicle_attribute_infer.tar (source only)
    47770502245fe0971e9e0d77fddd5fb952c288ff26133fd5f199f11a001d25b8  type.onnx (2.24 template)
    71aef04959c5c1b6de461b6538e2058e306610034a85aad2742d0c7fd4533fe4  ort-wasm-simd-threaded.wasm
    30dd851d9c00622940500f71ddd2ff8820c5cb65270816080175b958705385a8  ort-wasm-simd-threaded.mjs
    6ef726f355b791129f7ddf3f62e7877a16b9b777abe87004b8ab306e6b9cf265  ort.wasm.min.mjs

## Vehicle detection, 2.24

The YOLOX-Tiny graph was modified in the private development builds. Original object, box and class outputs are retained. Three new 1×1 convolution heads trained on local driving samples predict vehicle presence from the classification and regression maps at each stride. Geometric coefficients are included for candidate scoring. Only fitted weights are shipped. See LICENSE-YOLOX.txt and docs/traffic-224.md in the source package.

## Private optional classifier, from 2.23-ml.1

* [MobileNetV2-12](https://huggingface.co/onnxmodelzoo/mobilenetv2-12), ONNX Model Zoo. Apache 2.0, see LICENSE-MobileNet.txt.
* Modified locally. The ImageNet output layer has been replaced with a five-class ridge classifier. Inputs are 224 × 224 normalized RGB vehicle crops and 12 bounding-box features. Base weights are frozen. Output order is bus, passenger car, SUV, truck, van. Output values are scores, not calibrated probabilities.
* Only fitted weights are bundled. The personal model is optional and runs locally.

    c0c3f76d93fa3fd6580652a45618618a220fced18babf65774ed169de0432ad5  mobilenetv2-12.onnx (source only)
    a80dfbd0d05d74ba8cb77665beb7608371a11564278a98b4f710008bac531200  adapted.onnx (2.24 template)


## Changes and bundled weights in private version 2.25

The YOLOX-Tiny presence heads were updated on additional local samples. Both versions' presence scores are available with one evaluation of the backbone. A five-way classifier and separate background verifier use features from five levels of the PaddleClas network. The optional MobileNetV2 classifier was also updated, keeping the previous readout as a reference. Only fitted parameters are distributed with the app. See phone-vision3d/docs/traffic-225.md in the source archive.

    3a7cdbd39ba3d5f7b072375aaf2a812ee0fea89185728521000c6c721c6cec1a  yolox_tiny.onnx
    18068349360bd44c670bca31cac95821c6871fff3a0f8c14ffdc729f963d5c1a  type.onnx
    7ee3b867638b9051e08a9a6273569545305bd6476fffd499312e89be9a2c0e68  adapted.onnx

## Changes and bundled weights in private version 2.26

The YOLOX-Tiny detector is unchanged from 2.25. PP-LCNet and MobileNetV2 retain their existing outputs and have additional trained linear layers for distinguishing cars, SUVs, vans and other vehicles. PP-LCNet also has a new background check. Scores are uncalibrated. Training examples are not bundled. See phone-vision3d/docs/traffic-226.md in the source package. The type and adapted hashes above identify the 2.25 templates.

    d15cdc2036463376da68f38887b8718cee8733a22c936fcc04c8e840f6d52acc  type.onnx
    bb295384afb382ba61f9d5ad8e6965e0d1156db1b9aa22b51f0ca05716b000b5  adapted.onnx

## Changes and bundled weights in private version 2.27

The detector is unchanged. Two new four-class ridge readouts and a separate
PP-LCNet background check were fitted locally. They use existing network
features and box context. An optional MobileNetV2 readout contributes to
both single-frame and temporal classification. No training examples or
camera frames are included. The type and adapted hashes in the 2.26 section
identify the base templates. See phone-vision3d/docs/traffic-227.md.

    3bc400b9c0c51d835dad25f742013984201dd159ed162cca0db42cbfee504d81  type.onnx
    2af03cf098f35cf6d9a235ac6fc4d18ea58347440edcc47f8d33b9327491edf3  adapted.onnx

## Model files from version 2.28

The two classification graphs retain the earlier outputs. Each adds a
four-way body readout and a separate background logit fitted on additional
local samples. Calibration and display controls are in sparse-body.mjs and
camera-fusion.mjs. The detector is unchanged. The earlier sections identify
the development templates. No training images, identifiers, trip records or
feature datasets are distributed. See phone-vision3d/docs/traffic-228.md.

    66c31dcfe0f91e6ed558f4df0bc52849cc5254ad7db6d556daa19451c7a78e0c  type.onnx
    a2bbf00b949d5bae611373b93007952c59ee0983255e03ec46b0f55e1c19a146  adapted.onnx
    3a7cdbd39ba3d5f7b072375aaf2a812ee0fea89185728521000c6c721c6cec1a  yolox_tiny.onnx

## Source version 2.30

The ONNX files and their hashes above are unchanged. An optional
three-class calibration in body-review.mjs uses the existing model
outputs. The coefficients in body-weights.mjs were fitted with
tools/train_230.py. No training examples are included.

## Source version 2.33

The optional rear-view classifier uses the same ONNX outputs and seven
visual measurements from the exposure-corrected image. The four-column
weights in rear-weights.mjs were fitted with tools/train_233.py. Training
images, annotations and segment identifiers stay outside the application.

## Source version 2.34

The optional low-light coefficients in night-weights.mjs were fitted
with tools/train_233.py on an expanded set of reviewed examples. The
daylight coefficients and the ONNX model files are unchanged. The two
sets of logits are interpolated during the transition to low light.

## Source version 2.35

The low-light coefficients in night-weights.mjs were refitted using
tools/train_233.py. The daylight coefficients remain unchanged.

The 2.34 YOLOX-Tiny graph was converted with tools/detector_layout.py.
It accepts both 416 and 320 rows at the same width of 416 pixels. The
convolution weights and geometry constants are identical to 2.34.
The current file has the following SHA-256 digest.

    46e10c6c6a3f1475b3c2f235fcb923f54ba6066773596a2a4d9b69b575a3a689  yolox_tiny.onnx

## Model files from version 2.47

Weights of all three graphs are stored as float16 with a Cast to float32
behind each of them (tools/halve_weights.py). Structure, outputs and
coefficients are otherwise those of the 2.36.4 and 2.35 files above. Results
are computed in float32 as before.

    b1dedbb6fcbfad18493fb707e9bc97f1291212971ba6ddc7ff58a66c8b80aeaa  yolox_tiny.onnx
    c567b44021785058df8c5bbd283358221b007b00f6485881f256b4c4c86d7972  type.onnx
    2a84034aec2d87e820152d74e5b4ce24a5458979f4f08c005c4f16d344fb543a  adapted.onnx

## Vehicle kinds, 2.60

A five-way readout (bus, car, SUV, truck, van) was added to the unchanged PaddleClas features. It was fitted on hand-checked crops from two local drives. Only fitted parameters are distributed.

    f02a3b3eef8bac98d2e92a8b5f26cbfc2d9cfbe62507e8a3f31b7ca9716eeb3f  type.onnx

## Vehicle kinds, 2.61

The same five-way readout was refitted on hand-checked crops from more local drives in dry weather, in rain and at night. Only fitted parameters are distributed.

    a7290183e2c215bab0e94c67767196cc26d518c6742c632e9bcd214204d0f313  type.onnx
