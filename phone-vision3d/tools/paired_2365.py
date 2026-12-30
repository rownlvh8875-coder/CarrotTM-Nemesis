"""로컬에서 확인한 전방 카메라 상자와 동기화된 로그를 학습용 특징으로 변환한다."""
import argparse
import bisect
import hashlib
import io
import json
from pathlib import Path

import av
import capnp
import numpy as np
import onnx
import onnxruntime as ort
import zstandard

from train_2365 import BASE, LABELS

NETWORK = Path(__file__).resolve().parents[1] / "www/assets/vision/adapted.onnx"
LIFT = np.floor(255 * (np.arange(256) / 255) ** .64 + .5).astype("uint8")


def extractor():
    blob = NETWORK.read_bytes()
    if hashlib.sha256(blob).hexdigest() != BASE:
        raise ValueError("기준 모델을 확인하세요.")
    model = onnx.load_from_string(blob)
    model.graph.output.append(onnx.helper.make_tensor_value_info(
        "tm_unit", onnx.TensorProto.FLOAT, [None, 1280]))
    return ort.InferenceSession(model.SerializeToString(), providers=["CPUExecutionProvider"])


def feature(frame, item, session):
    # vehicle-worker.mjs와 같은 조도 보정과 픽셀 중심 보간을 쓴다.
    rgb = frame.to_ndarray(format="rgb24")
    height, width = rgb.shape[:2]
    x, y, r, b = (item[k] for k in ("x", "y", "r", "b"))
    score = item["score"]
    if not (item["label"] in LABELS and item["id"] == 2 and .56 <= score <= 1
            and 0 <= item["cost"] <= .68 and 8 <= x < r <= width - 8
            and 0 <= y < b <= height and r-x >= width*.08):
        raise ValueError("확인한 승용 계열의 온전한 상자만 사용하세요.")
    light = rgb[int(height*.18):int(np.ceil(height*.70)):3, ::10].mean()
    if light < 12:
        raise ValueError("정밀 분석 대상보다 어둡습니다.")
    crop = rgb[y:b, x:r]
    if light < 68:
        crop = LIFT[crop]
    for axis in (1, 0):
        span = crop.shape[axis]
        pos = np.maximum(0, (np.arange(224) + .5) * (span / 224) - .5)
        left = pos.astype(int)
        frac = (pos-left).reshape((1, 224, 1) if axis else (224, 1, 1))
        crop = (np.take(crop, left, axis=axis) * (1-frac)
                + np.take(crop, np.minimum(left+1, span-1), axis=axis) * frac)
    pixels = (np.floor(crop + .5)/255 - [.485, .456, .406]) / [.229, .224, .225]
    w, h = (r-x)/width, (b-y)/width
    off, ratio = abs((r+x)/width-1), np.log(h/w)
    clip = int(y <= 2)
    ctx = np.array([[ratio, np.clip(ratio, -.6, .35), ratio*off, clip, clip*ratio,
                     off, off**2, w, h, score, 0, 0]], dtype="f")
    unit, = session.run(["tm_unit"], {"input": pixels.transpose(2, 0, 1)[None].astype("f"),
                                      "context": ctx})
    return np.concatenate((unit[0], ctx[0]))


def paired(video, log, schema, items, session):
    index, times = {}, []
    with zstandard.ZstdDecompressor().stream_reader(io.BytesIO(log)) as stream:
        events = stream.read()
    for event in schema.Event.read_multiple_bytes(events):
        if not event.valid:
            continue
        if event.which() == "qRoadEncodeIdx":
            e = event.qRoadEncodeIdx
            if e.segmentId in index:
                raise ValueError("중복 프레임 번호")
            index[e.segmentId] = (e.timestampSof, e.timestampEof, e.frameId)
        elif event.which() == "radarState":
            times.append(event.logMonoTime)
    if set(index) != set(range(1200)) or len(times) < 1140 or times != sorted(times):
        raise ValueError("불완전한 1분 구간")
    selected = {i["frame"]: i for i in items}
    if not selected or len(selected) != len(items) or not selected.keys() <= index.keys():
        raise ValueError("선택한 프레임 번호를 확인하세요.")
    count = 0
    with av.open(io.BytesIO(video)) as source:
        for j, frame in enumerate(source.decode(video=0)):
            start, end, number = index[j]
            if (frame.is_corrupt or frame.pts is None or abs(frame.time - end/1e9) >= .022
                    or number != index[0][2]+j or not 0 < start <= end):
                raise ValueError("영상과 센서 시각 또는 프레임 순서 불일치")
            count += 1
            if j in selected:
                k = bisect.bisect_right(times, start) - 1
                if k < 0 or start - times[k] > 100_000_000:
                    raise ValueError("촬영 당시의 센서 표본이 없습니다.")
                item = selected[j]
                yield feature(frame, item, session), item["label"], item["group"]
    if count != 1200:
        raise ValueError("영상 길이 불일치")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ("cereal", "car", "review", "output"):
        parser.add_argument(key, type=Path)
    args = parser.parse_args()
    cereal = args.cereal.resolve()
    schema = capnp.load(str(cereal / "log.capnp"), imports=[str(cereal), str(args.car.resolve())])
    session = extractor()
    rows, seen, segments = [], set(), set()
    for record in json.loads(args.review.read_text(encoding="utf-8-sig")):
        segment = record["segment"]
        if segment in segments:
            raise ValueError("중복 구간 번호")
        segments.add(segment)
        files = []
        for key in ("video", "log"):
            data = (args.review.parent / record[key]).read_bytes()
            digest = hashlib.sha256(data).hexdigest()
            if digest != record[key+"_sha256"] or digest in seen:
                raise ValueError("원본 해시 불일치 또는 중복 기록")
            seen.add(digest)
            files.append(data)
        for z, label, group in paired(*files, schema, record["items"], session):
            if type(group) is not int or type(segment) is not int:
                raise ValueError("차량과 구간 번호는 정수만 사용하세요.")
            rows.append((z, label, group, segment))
    z, labels, groups, segments = zip(*rows)
    with args.output.open("xb") as stream:
        np.savez(stream, z=np.stack(z), labels=labels, group=groups, segment=segments)
    print("선택 표본", len(z), "구간", len(set(segments)))


if __name__ == "__main__":
    main()
