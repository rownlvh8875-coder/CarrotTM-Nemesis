"""정식 APK에 모델 하나와 출처만 추가하는지 검사한다."""
from pathlib import Path
import hashlib
import io
import sys
import tempfile
import unittest
from unittest.mock import patch
from zipfile import ZipFile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
import build_apk


class ReleaseEgoTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.www = self.root / "www"
        models = self.www / "models"
        models.mkdir(parents=True)
        self.ego = models / "santafe-tm-2021.glb"
        self.ego.write_bytes(b"original")
        (models / "car.glb").write_bytes(b"near")
        (models / "car_far.glb").write_bytes(b"far")
        self.mobile = self.root / "mobile.glb"
        self.mobile.write_bytes(b"mobile")
        (self.root / "other.glb").write_bytes(b"not for distribution")

    def packed(self, model=None, lanes=None):
        data = io.BytesIO()
        with ZipFile(data, "w") as out:
            build_apk.pack_assets(out, self.www, model, lanes)
        with ZipFile(data) as archive:
            return {n: archive.read(n) for n in archive.namelist()}

    def test_ego_only(self):
        original = self.packed()
        with patch.object(build_apk, "RELEASE_EGO_SHA256", hashlib.sha256(b"mobile").hexdigest()):
            result = self.packed(self.mobile)
        base = "assets/www/models/santafe-tm-2021"
        self.assertEqual(result.pop(base + ".glb"), b"mobile")
        self.assertEqual(original.pop(base + ".glb"), b"original")
        notice = result.pop(base + ".txt").decode()
        self.assertIn("ranmyanmargroup", notice)
        self.assertIn("creativecommons.org/licenses/by/", notice)
        self.assertEqual(result, original)
        self.assertEqual(self.ego.read_bytes(), b"original")
        self.assertEqual(len(result), 2)

    def test_lane_file_only_when_asked(self):
        lanes = self.root / "own.cthd"
        lanes.write_bytes(b"HLP1 surveyed lanes")
        (self.www / "hdpack").mkdir()
        (self.www / "hdpack" / "index.json").write_bytes(b"{}")
        self.assertEqual({n: d for n, d in self.packed().items() if "hdpack" in n}, {"assets/www/hdpack/index.json": b"{}"})
        result = self.packed(None, lanes)
        self.assertEqual(result["assets/www/hdpack/lanes.cthd"], lanes.read_bytes())
        self.assertIn(hashlib.sha256(lanes.read_bytes()).hexdigest().encode(), result["assets/www/hdpack/index.json"])
        lanes.write_bytes(b"PK other")
        with self.assertRaises(ValueError):
            self.packed(None, lanes)
        # Left inside the web root it would end up in the public APK.
        (self.www / "own.cthd").write_bytes(b"HLP1")
        with self.assertRaises(ValueError):
            self.packed()

    def test_wrong_input_must_not_fall_back(self):
        with self.assertRaises(ValueError):
            self.packed(self.mobile)

    def test_missing_target_or_duplicate_notice(self):
        with patch.object(build_apk, "RELEASE_EGO_SHA256", hashlib.sha256(b"mobile").hexdigest()):
            self.ego.with_suffix(".txt").write_text("conflicting notice")
            with self.assertRaises(ValueError):
                self.packed(self.mobile)
            self.ego.unlink()
            self.ego.with_suffix(".txt").unlink()
            with self.assertRaises(ValueError):
                self.packed(self.mobile)


if __name__ == "__main__":
    unittest.main()
