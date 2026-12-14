import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from zipfile import ZipFile

spec = importlib.util.spec_from_file_location("verify", Path(__file__).with_name("verify-play-release.py"))
verify = importlib.util.module_from_spec(spec)
spec.loader.exec_module(verify)


class PlayVerification(unittest.TestCase):
    def test_source_revision(self):
        with tempfile.TemporaryDirectory() as directory:
            bundle = Path(directory) / "app.aab"
            with ZipFile(bundle, "w") as archive:
                archive.writestr("base/assets/public/build-info.json", json.dumps({"gitSha": "expected"}))
                archive.writestr("BUNDLE-METADATA/com.android.tools.build.obfuscation/proguard.map", "# R8 mapping")
            verify.verify_bundle(bundle, "expected")
            with self.assertRaises(ValueError):
                verify.verify_bundle(bundle, "stale")

    def test_native_optimization_and_legacy_plugin(self):
        with tempfile.TemporaryDirectory() as directory:
            bundle = Path(directory) / "app.aab"
            for mapping, dex in ((None, b"modern"), ("# R8", b"Lcom/capacitorjs/plugins/statusbar/StatusBar;")):
                with ZipFile(bundle, "w") as archive:
                    archive.writestr("base/assets/public/build-info.json", json.dumps({"gitSha": "expected"}))
                    archive.writestr("base/dex/classes.dex", dex)
                    if mapping:
                        archive.writestr("BUNDLE-METADATA/com.android.tools.build.obfuscation/proguard.map", mapping)
                with self.assertRaises(ValueError):
                    verify.verify_bundle(bundle, "expected")

    def test_track_version_and_status(self):
        for status in ("completed", "inProgress"):
            self.assertEqual(verify.verify_track({"releases": [{"versionCodes": [1872], "status": status}]}, "1872")["status"], status)
        for status in ("draft", "halted"):
            with self.assertRaises(ValueError):
                verify.verify_track({"releases": [{"versionCodes": ["1872"], "status": status}]}, 1872)
        with self.assertRaises(ValueError):
            verify.verify_track({"releases": [{"versionCodes": ["1692"], "status": "completed"}]}, "1872")


class _Response:
    def __init__(self, code):
        self.status_code = code
    def raise_for_status(self):
        if self.status_code >= 400:
            raise RuntimeError(f"HTTP {self.status_code}")


class Retries(unittest.TestCase):
    def test_brief_google_outages_are_retried(self):
        answers = iter([_Response(503), _Response(429), _Response(200)])
        waits = []
        self.assertEqual(verify.with_retries(lambda: next(answers), sleep=waits.append).status_code, 200)
        self.assertEqual(len(waits), 2)

    def test_other_errors_fail_at_once(self):
        waits = []
        with self.assertRaises(RuntimeError):
            verify.with_retries(lambda: _Response(404), sleep=waits.append)
        self.assertEqual(waits, [])

    def test_lasting_outage_still_fails(self):
        with self.assertRaises(RuntimeError):
            verify.with_retries(lambda: _Response(503), attempts=2, sleep=lambda _s: None)


if __name__ == "__main__":
    unittest.main()
