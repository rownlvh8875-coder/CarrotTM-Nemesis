import importlib.util
import io
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from xml.etree import ElementTree
from urllib.parse import parse_qs


ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "tools/download-scenery.py"
SPEC = importlib.util.spec_from_file_location("download_scenery", SCRIPT)
downloader = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(downloader)


class DownloaderTest(unittest.TestCase):
    def check_request(self, expected, folder):
        reply = io.BytesIO(b'{"elements":[{"type":"node","id":7}]}')
        with patch.object(downloader, "urlopen", return_value=reply) as request:
            downloader.download(37.57, 126.98, folder / "map.json")
        sent = request.call_args.args[0]
        self.assertEqual(sent.full_url, "https://overpass.private.coffee/api/interpreter")
        self.assertEqual(sent.get_method(), "POST")
        self.assertEqual(parse_qs(sent.data.decode())["data"], [downloader.query(downloader.area_bounds(37.57, 126.98))])
        self.assertEqual(sent.headers["User-agent"], expected + " (+https://github.com/rownlvh8875-coder/CarrotTM-Nemesis)")

    def test_identifies_source_version(self):
        manifest = ElementTree.parse(ROOT / "app/src/main/AndroidManifest.xml")
        version = manifest.getroot().attrib["{http://schemas.android.com/apk/res/android}versionName"]
        with tempfile.TemporaryDirectory() as work:
            self.check_request(f"TM-Road-View/{version}", Path(work))

    def test_standalone_tool_without_manifest(self):
        with tempfile.TemporaryDirectory() as work:
            tool = Path(work) / "standalone"
            tool.mkdir()
            (tool / "scenery.overpass").write_bytes((ROOT / "app/src/main/assets/scenery.overpass").read_bytes())
            with patch.object(downloader, "__file__", str(tool / SCRIPT.name)):
                self.check_request("TM-Road-View", tool)


if __name__ == "__main__":
    unittest.main()
