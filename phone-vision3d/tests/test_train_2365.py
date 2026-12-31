"""로컬에서 합성 표본으로 데이터 분리와 ONNX 변경 범위를 검사한다."""
import sys
import unittest
from pathlib import Path

import numpy as np
import onnx
from onnx import numpy_helper

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
import train_2365 as train
from halve_weights import widened


class TrainingTest(unittest.TestCase):
    def setUp(self):
        x = np.random.default_rng(48).normal(size=(30, 1292))
        self.data = (x, np.repeat(list("CSV"), 10), np.arange(30), np.arange(30))

    def test_no_overlap(self):
        x, y, groups, segments = self.data
        separate = (x + 1, y, groups + 30, segments + 30)
        train.check_split(self.data, separate)
        for i in (0, 2, 3):
            modified = list(separate)
            modified[i] = modified[i].copy()
            modified[i][-1] = self.data[i][0]
            with self.subTest(i=i), self.assertRaises(ValueError):
                train.check_split(self.data, modified)

    def test_insufficient_examples(self):
        with self.assertRaises(ValueError):
            train.fit(None, tuple(column[1:] for column in self.data))

    def test_frozen_parameters(self):
        model = widened(onnx.load(ROOT / "www/assets/vision/adapted.onnx"))
        weights = {v.name: v.SerializeToString() for v in model.graph.initializer}
        old = train.parameters(model)[0].copy()
        train.fit(model, self.data)
        changed = [v for v in model.graph.initializer if weights[v.name] != v.SerializeToString()]
        self.assertEqual([v.name for v in changed], ["tm228_W"])
        updated = numpy_helper.to_array(changed[0])
        np.testing.assert_array_equal(old[:, 3:], updated[:, 3:])
        self.assertTrue(np.isfinite(updated).all())


if __name__ == "__main__":
    unittest.main()
