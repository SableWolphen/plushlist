"""Offline checks for the staged rollout finisher. No network, no credentials."""
import importlib.util
from datetime import datetime, timedelta, timezone
from pathlib import Path
import unittest

spec = importlib.util.spec_from_file_location("finish", Path(__file__).with_name("finish-play-rollout.py"))
finish = importlib.util.module_from_spec(spec)
spec.loader.exec_module(finish)

NOW = datetime(2026, 12, 15, 12, tzinfo=timezone.utc)


class Rollout(unittest.TestCase):
    def test_only_in_progress_releases_are_candidates(self):
        track = {"releases": [
            {"versionCodes": ["10"], "status": "completed"},
            {"versionCodes": ["11"], "status": "halted", "userFraction": 0.2},
            {"versionCodes": ["12"], "status": "inProgress", "userFraction": 0.2},
        ]}
        self.assertEqual(finish.in_progress_codes(track), [12])
        self.assertEqual(finish.in_progress_codes({"releases": [{"versionCodes": ["11"], "status": "halted"}]}), [])

    def test_waits_48_hours(self):
        self.assertFalse(finish.settled(NOW - timedelta(hours=47), NOW))
        self.assertTrue(finish.settled(NOW - timedelta(hours=48), NOW))
        self.assertFalse(finish.settled(None, NOW))

    def test_complete_sends_to_everyone(self):
        track = {"releases": [
            {"versionCodes": ["12"], "status": "inProgress", "userFraction": 0.2},
            {"versionCodes": ["10"], "status": "completed"},
        ]}
        body = finish.promote.changed_track(track, 12, "complete", 1.0)
        # Play allows one finished release per track, so the old one is not sent back.
        self.assertEqual(body["releases"], [{"versionCodes": ["12"], "status": "completed"}])

    def test_parse_time(self):
        self.assertEqual(finish.parse_time("2026-12-13T10:00:00Z"), datetime(2026, 12, 13, 10, tzinfo=timezone.utc))


if __name__ == "__main__":
    unittest.main(verbosity=0)
