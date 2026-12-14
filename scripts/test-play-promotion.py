"""Offline checks for the production promotion gates. No network, no credentials."""
import importlib.util
from pathlib import Path
import unittest

spec = importlib.util.spec_from_file_location("promote", Path(__file__).with_name("promote-play-release.py"))
promote = importlib.util.module_from_spec(spec)
spec.loader.exec_module(promote)

SHA = "a" * 40
GOOD_JOBS = [{"name": name, "status": "completed", "conclusion": "success"}
             for name in promote.REQUIRED_CODEQL_JOBS + (promote.INTERNAL_PUBLISH_JOB,)]
GOOD_RUN = {"id": 1, "head_sha": SHA, "head_branch": "main"}
GOOD_TOUR = [{"head_sha": SHA, "conclusion": "success"}]


def env(**patch):
    base = {"PROMOTE_ACTION": "promote", "VERSION_CODE": "2140", "CONFIRM_VERSION_CODE": "2140", "ROLLOUT_PERCENT": "20"}
    base.update(patch)
    return base


class Inputs(unittest.TestCase):
    def test_valid(self):
        self.assertEqual(promote.parse_inputs(env()), ("promote", 2140, 0.2))
        self.assertEqual(promote.parse_inputs(env(ROLLOUT_PERCENT="100"))[2], 1.0)

    def test_rejects(self):
        for patch in ({"CONFIRM_VERSION_CODE": "2141"}, {"VERSION_CODE": "abc", "CONFIRM_VERSION_CODE": "abc"},
                      {"PROMOTE_ACTION": "delete"}, {"ROLLOUT_PERCENT": "35"}, {"VERSION_CODE": "0", "CONFIRM_VERSION_CODE": "0"}):
            with self.assertRaises(promote.GateError):
                promote.parse_inputs(env(**patch))


class Tracks(unittest.TestCase):
    def test_internal_release_must_be_available(self):
        track = {"releases": [{"versionCodes": ["2140"], "status": "completed", "releaseNotes": [{"language": "en-US", "text": "Fixes"}]}]}
        self.assertEqual(promote.internal_release(track, 2140)["status"], "completed")
        with self.assertRaises(promote.GateError):
            promote.internal_release(track, 2141)
        with self.assertRaises(promote.GateError):
            promote.internal_release({"releases": [{"versionCodes": ["2140"], "status": "draft"}]}, 2140)

    def test_must_be_newer_than_production(self):
        production = {"releases": [{"versionCodes": ["2132"], "status": "completed"}]}
        promote.check_newer_than_production(production, 2140)
        promote.check_newer_than_production({}, 2140)
        for code in (2132, 2100):
            with self.assertRaises(promote.GateError):
                promote.check_newer_than_production(production, code)

    def test_rollout_entry(self):
        source = {"versionCodes": ["2140"], "status": "completed", "releaseNotes": [{"language": "en-US", "text": "Fixes"}]}
        staged = promote.rollout_release(source, 0.2)
        self.assertEqual(staged, {"versionCodes": ["2140"], "releaseNotes": source["releaseNotes"], "status": "inProgress", "userFraction": 0.2})
        full = promote.rollout_release(source, 1.0)
        self.assertEqual(full["status"], "completed")
        self.assertNotIn("userFraction", full)

    def test_halt_resume_complete(self):
        old = {"versionCodes": ["2132"], "status": "completed"}
        rolling = {"versionCodes": ["2140"], "status": "inProgress", "userFraction": 0.2}
        halted = promote.changed_track({"releases": [rolling, old]}, 2140, "halt", 1.0)
        self.assertEqual(halted["releases"][0]["status"], "halted")
        self.assertIn(old, halted["releases"])
        resumed = promote.changed_track({"releases": [dict(rolling, status="halted"), old]}, 2140, "resume", 0.5)
        self.assertEqual((resumed["releases"][0]["status"], resumed["releases"][0]["userFraction"]), ("inProgress", 0.5))
        done = promote.changed_track({"releases": [rolling, old]}, 2140, "complete", 0.2)
        self.assertEqual(done["releases"], [{"versionCodes": ["2140"], "status": "completed"}])
        halted_done = promote.changed_track({"releases": [old, dict(rolling, status="halted")]}, 2140, "complete", 1.0)
        self.assertEqual(halted_done["releases"], [{"versionCodes": ["2140"], "status": "completed"}])
        with self.assertRaises(promote.GateError):
            promote.changed_track({"releases": [old]}, 2132, "halt", 1.0)
        with self.assertRaises(promote.GateError):
            promote.changed_track({"releases": [rolling]}, 2140, "resume", 0.5)
        with self.assertRaises(promote.GateError):
            promote.changed_track({"releases": [old]}, 2140, "complete", 1.0)


class RevisionGates(unittest.TestCase):
    def test_all_gates_pass(self):
        promote.check_revision(SHA, {"status": "behind"}, GOOD_RUN, GOOD_JOBS, GOOD_TOUR)
        promote.check_revision(SHA, {"status": "identical"}, GOOD_RUN, GOOD_JOBS, GOOD_TOUR)

    def test_each_gate_blocks(self):
        failing = [
            ("x" * 40, {"status": "identical"}, GOOD_RUN, GOOD_JOBS, GOOD_TOUR),
            (SHA, {"status": "ahead"}, GOOD_RUN, GOOD_JOBS, GOOD_TOUR),
            (SHA, {"status": "diverged"}, GOOD_RUN, GOOD_JOBS, GOOD_TOUR),
            (SHA, {"status": "behind"}, None, GOOD_JOBS, GOOD_TOUR),
            (SHA, {"status": "behind"}, dict(GOOD_RUN, head_sha="b" * 40), GOOD_JOBS, GOOD_TOUR),
            (SHA, {"status": "behind"}, GOOD_RUN, GOOD_JOBS, []),
            (SHA, {"status": "behind"}, GOOD_RUN, GOOD_JOBS, [{"head_sha": "b" * 40, "conclusion": "success"}]),
        ]
        for job in GOOD_JOBS:
            failing.append((SHA, {"status": "behind"}, GOOD_RUN, [item for item in GOOD_JOBS if item is not job], GOOD_TOUR))
            failing.append((SHA, {"status": "behind"}, GOOD_RUN, [dict(item, conclusion="failure") if item is job else item for item in GOOD_JOBS], GOOD_TOUR))
        for case in failing:
            with self.assertRaises(promote.GateError):
                promote.check_revision(*case)


if __name__ == "__main__":
    unittest.main(verbosity=0)
