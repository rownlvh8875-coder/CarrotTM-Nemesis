"""기존 MobileNetV2의 차종 출력층만 보정하고 별도 ONNX 후보를 만든다.

입력 NPZ는 개인 저장소에서 관리한다. z는 tm_unit 1280개와 cropContext
12개, labels는 사람이 확인한 C/S/V, group과 segment는 서로 다른 파일에서도
같은 차량과 구간을 구분할 수 있는 익명 정수다. 행 단위로 무작위 분할하지 않는다.
"""
import argparse
import hashlib
from pathlib import Path

import numpy as np
import onnx
from onnx import numpy_helper

BASE = "a2bbf00b949d5bae611373b93007952c59ee0983255e03ec46b0f55e1c19a146"
LABELS = np.array(list("CSV"))


def load(path):
    with np.load(path, allow_pickle=False) as data:
        x, y, group, segment = (data[k] for k in ("z", "labels", "group", "segment"))
    if (not len(y) or y.ndim != 1 or x.shape != (len(y), 1292)
            or not np.isfinite(x).all() or not np.isin(y, LABELS).all()
            or any(g.shape != y.shape or g.dtype.kind not in "iu" for g in (group, segment))):
        raise ValueError("입력 특징, 차종과 그룹을 확인하세요.")
    return x.astype("d"), y, group, segment


def check_split(train, evaluation):
    for col in (2, 3):
        if np.intersect1d(train[col], evaluation[col]).size:
            raise ValueError("학습과 평가에 같은 차량 또는 구간이 있습니다.")
    if {row.tobytes() for row in train[0]} & {row.tobytes() for row in evaluation[0]}:
        raise ValueError("같은 특징이 학습과 평가에 중복됐습니다.")


def parameters(model):
    arrays = {a.name: numpy_helper.to_array(a) for a in model.graph.initializer
              if a.name in ("tm228_W", "tm228_B", "tm228_G")}
    return arrays["tm228_W"], arrays["tm228_B"], arrays["tm228_G"]


def predict(model, x):
    w, bias, geometry = parameters(model)
    return x[:, :1280] @ w[:, :4] + bias[:4] + x[:, 1280:] @ geometry[:, :4]


def fit(model, train):
    x, y, group, _ = train
    if any(np.sum(y == label) < 10 for label in LABELS):
        raise ValueError("세 차종 모두 확인된 예시가 10개 이상 필요합니다.")
    # 차량마다 총 가중치를 제한한다. 긴 정차 영상의 영향이 커지지 않게 한다.
    _, index, count = np.unique(group, return_inverse=True, return_counts=True)
    weight = np.minimum(1., 8 / count[index])
    # 차량 수가 적은 차종은 제곱근만큼만 보완한다.
    mass = {label: weight[y == label].sum() for label in LABELS}
    balance = np.sqrt(weight.sum() / (3 * np.array([mass[label] for label in y])))
    weight = np.sqrt(weight * balance)
    target = (y[:, None] == LABELS).astype("d")
    error = target - predict(model, x)[:, :3]
    error -= error.mean(axis=1, keepdims=True)
    # 동결한 특징 위에서 기존 계수와의 차이에 L2 규제를 적용한다.
    u = x[:, :1280] * weight[:, None]
    delta = np.linalg.solve(u.T @ u + np.eye(1280), u.T @ (error * weight[:, None]))
    original = parameters(model)[0]
    updated = original.copy()
    updated[:, :3] += delta
    tensor = next(a for a in model.graph.initializer if a.name == "tm228_W")
    tensor.CopyFrom(numpy_helper.from_array(updated, tensor.name))
    onnx.checker.check_model(model)


def compare(before, after, evaluation):
    x, labels, _, _ = evaluation
    old, new = [predict(model, x).argmax(axis=1) for model in (before, after)]
    for idx, label in enumerate(LABELS):
        selected = labels == label
        print(label, "표본", selected.sum(), "기존", (old[selected] == idx).sum(),
              "후보", (new[selected] == idx).sum())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for arg in ("base", "train", "evaluation", "candidate"):
        parser.add_argument(arg, type=Path)
    args = parser.parse_args()
    raw = args.base.read_bytes()
    if hashlib.sha256(raw).hexdigest() != BASE:
        raise ValueError("2.36.4 adapted.onnx를 사용하세요.")
    train, evaluation = load(args.train), load(args.evaluation)
    check_split(train, evaluation)
    model = onnx.load_from_string(raw)
    fit(model, train)
    compare(onnx.load_from_string(raw), model, evaluation)
    blob = model.SerializeToString()
    with args.candidate.open("xb") as output:
        output.write(blob)
    print("후보 SHA-256", hashlib.sha256(blob).hexdigest())


if __name__ == "__main__":
    main()
