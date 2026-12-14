"""Promote a tested Google Play internal build to production, or manage its rollout.

Actions:
  promote   Check the build passed every gate, then start a production rollout.
  halt      Stop a production rollout that is in progress (people who already
            updated keep the new version; nobody else receives it).
  resume    Restart a halted rollout at the given percentage.
  complete  Send an in-progress or halted rollout to everyone.

Credentials are never printed. Nothing here touches the database.
"""
import json
import os
import re
import sys
from pathlib import Path

PACKAGE = "com.PlushLife"
REQUIRED_CODEQL_JOBS = ("Analyze actions", "Analyze javascript-typescript", "Analyze Java and Kotlin")
INTERNAL_PUBLISH_JOB = "Publish Android after green CodeQL / publish"
SCREEN_TOUR_JOB = "Signed-in screens on a phone"
ROLLOUT_PERCENTAGES = {"10": 0.1, "20": 0.2, "50": 0.5, "100": 1.0}


class GateError(ValueError):
    """A release gate did not pass; nothing was changed on Google Play."""


def parse_inputs(env):
    action = env.get("PROMOTE_ACTION", "")
    if action not in ("promote", "halt", "resume", "complete"):
        raise GateError("Unknown action")
    code = env.get("VERSION_CODE", "").strip()
    if not re.fullmatch(r"[1-9][0-9]{0,9}", code):
        raise GateError("Version code must be a positive whole number")
    if env.get("CONFIRM_VERSION_CODE", "").strip() != code:
        raise GateError("Type the same version code in the confirmation box")
    percent = env.get("ROLLOUT_PERCENT", "20").strip()
    if percent not in ROLLOUT_PERCENTAGES:
        raise GateError("Rollout percentage must be 10, 20, 50 or 100")
    return action, int(code), ROLLOUT_PERCENTAGES[percent]


def codes_of(release):
    return [int(code) for code in release.get("versionCodes", [])]


def internal_release(track, code):
    for release in track.get("releases", []):
        if code in codes_of(release):
            if release.get("status") != "completed":
                raise GateError(f"Version {code} is on internal testing but not available to testers yet")
            return release
    raise GateError(f"Version {code} is not on the internal testing track")


def production_codes(track):
    return [code for release in track.get("releases", []) for code in codes_of(release)]


def check_newer_than_production(track, code):
    existing = production_codes(track)
    if existing and code <= max(existing):
        raise GateError(f"Version {code} is not newer than what production already has ({max(existing)})")


def production_release_for(track, code):
    for release in track.get("releases", []):
        if code in codes_of(release):
            return release
    raise GateError(f"Version {code} is not on the production track")


def rollout_release(release, fraction):
    """A production release entry, staged unless the fraction is everyone."""
    entry = {"versionCodes": [str(code) for code in codes_of(release)]}
    if release.get("releaseNotes"):
        entry["releaseNotes"] = release["releaseNotes"]
    if release.get("name"):
        entry["name"] = release["name"]
    if fraction >= 1.0:
        entry["status"] = "completed"
    else:
        entry["status"] = "inProgress"
        entry["userFraction"] = fraction
    return entry


def changed_track(track, code, action, fraction):
    """Return the production track body for halt, resume or complete."""
    release = production_release_for(track, code)
    status = release.get("status")
    if action == "halt":
        if status != "inProgress":
            raise GateError("Only a rollout in progress can be halted. A finished rollout is undone by shipping a fixed, newer version.")
        updated = dict(release, status="halted")
    elif action == "resume":
        if status != "halted":
            raise GateError("Only a halted rollout can be resumed")
        updated = rollout_release(release, fraction)
    elif action == "complete":
        if status not in ("inProgress", "halted"):
            raise GateError("This version is not in a staged rollout")
        updated = rollout_release(release, 1.0)
    else:
        raise GateError("Unknown action")
    if action == "complete":
        # Google Play keeps one finished release per track. A finished release
        # replaces the one everyone had before, so the older entries are left
        # out; sending them back alongside it gets a 400 from Play.
        return {"track": "production", "releases": [updated]}
    others = [item for item in track.get("releases", []) if code not in codes_of(item)]
    return {"track": "production", "releases": [updated] + others}


def check_revision(sha, compare, codeql_run, codeql_jobs, tour_runs):
    """Every gate the source revision must have passed before production."""
    if not re.fullmatch(r"[0-9a-f]{40}", sha or ""):
        raise GateError("Could not find the source revision for this version")
    if compare.get("status") not in ("identical", "behind"):
        raise GateError("This build's source is not part of main")
    if not codeql_run or codeql_run.get("head_sha") != sha:
        raise GateError("No main checks run for this build's source")
    done = {job.get("name"): job for job in codeql_jobs if job.get("status") == "completed"}
    for name in REQUIRED_CODEQL_JOBS + (INTERNAL_PUBLISH_JOB,):
        if done.get(name, {}).get("conclusion") != "success":
            raise GateError(f"Required check has not passed for this build: {name}")
    if not any(run.get("head_sha") == sha and run.get("conclusion") == "success" for run in tour_runs):
        raise GateError("The phone screen tour has not passed for this build's source")


class GitHub:
    def __init__(self, token, repository, session):
        if not re.fullmatch(r"[\w.-]+/[\w.-]+", repository or ""):
            raise GateError("Invalid repository")
        self.base = f"https://api.github.com/repos/{repository}"
        self.headers = {"Authorization": f"Bearer {token}", "Accept": "application/vnd.github+json"}
        self.session = session

    def get(self, path):
        response = self.session.get(f"{self.base}/{path}", headers=self.headers, timeout=30)
        if response.status_code != 200:
            raise GateError(f"Could not read GitHub ({response.status_code}) for {path.split('?')[0]}")
        return response.json()

    def source_of(self, code):
        artifacts = self.get(f"actions/artifacts?name=auto-play-release-{code}&per_page=10").get("artifacts", [])
        shas = {item.get("workflow_run", {}).get("head_sha") for item in artifacts}
        shas.discard(None)
        if len(shas) != 1:
            raise GateError(f"Could not match version {code} to exactly one automatic internal build")
        return shas.pop()

    def gates(self, sha):
        compare = self.get(f"compare/main...{sha}")
        runs = self.get(f"actions/workflows/codeql.yml/runs?head_sha={sha}&event=push&per_page=10").get("workflow_runs", [])
        run = next((item for item in runs if item.get("head_sha") == sha and item.get("head_branch") == "main"), None)
        jobs = self.get(f"actions/runs/{run['id']}/jobs?filter=latest&per_page=100").get("jobs", []) if run else []
        tours = self.get(f"actions/workflows/screen-tour.yml/runs?head_sha={sha}&per_page=20").get("workflow_runs", [])
        tour_runs = []
        for tour in tours:
            if tour.get("conclusion") != "success":
                continue
            tour_jobs = self.get(f"actions/runs/{tour['id']}/jobs?filter=latest&per_page=20").get("jobs", [])
            if any(job.get("name") == SCREEN_TOUR_JOB and job.get("conclusion") == "success" for job in tour_jobs):
                tour_runs.append(tour)
        return compare, run, jobs, tour_runs


class PlayEdit:
    def __init__(self, session):
        self.session = session
        self.base = f"https://androidpublisher.googleapis.com/androidpublisher/v3/applications/{PACKAGE}/edits"
        response = session.post(self.base, json={}, timeout=45)
        response.raise_for_status()
        self.id = response.json()["id"]
        self.committed = False

    def track(self, name):
        response = self.session.get(f"{self.base}/{self.id}/tracks/{name}", timeout=45)
        response.raise_for_status()
        return response.json()

    def update(self, body):
        response = self.session.put(f"{self.base}/{self.id}/tracks/production", json=body, timeout=45)
        if response.status_code >= 400:
            raise RuntimeError(f"Google Play refused the track change ({response.status_code}): {response.text[:400]}")

    def commit(self):
        response = self.session.post(f"{self.base}/{self.id}:commit", timeout=90)
        if response.status_code >= 400:
            raise RuntimeError(f"Google Play refused the change ({response.status_code}): {response.text[:400]}")
        self.committed = True

    def close(self):
        if not self.committed:
            self.session.delete(f"{self.base}/{self.id}", timeout=45)


def summary(message):
    print(message)
    path = os.environ.get("GITHUB_STEP_SUMMARY")
    if path:
        with Path(path).open("a") as handle:
            handle.write(message + "\n")


def main():
    env = os.environ
    action, code, fraction = parse_inputs(env)
    import requests
    from google.oauth2 import service_account
    from google.auth.transport.requests import AuthorizedSession

    credentials = service_account.Credentials.from_service_account_info(
        json.loads(env["PLAY_SERVICE_ACCOUNT_JSON"]),
        scopes=["https://www.googleapis.com/auth/androidpublisher"])
    edit = PlayEdit(AuthorizedSession(credentials))
    sha = ""
    try:
        production = edit.track("production")
        if action == "promote":
            internal = internal_release(edit.track("internal"), code)
            check_newer_than_production(production, code)
            github = GitHub(env["GH_TOKEN"], env["GITHUB_REPOSITORY"], requests.Session())
            sha = github.source_of(code)
            check_revision(sha, *github.gates(sha))
            body = {"track": "production", "releases": [rollout_release(internal, fraction)]}
        else:
            body = changed_track(production, code, action, fraction)
        edit.update(body)
        edit.commit()
    finally:
        edit.close()

    # Read back what Google Play now holds, in a fresh edit that changes nothing.
    check = PlayEdit(AuthorizedSession(credentials))
    try:
        release = production_release_for(check.track("production"), code)
    finally:
        check.close()
    share = release.get("userFraction")
    shown = f"{round(float(share) * 100)}% of people" if share else "everyone"
    if action == "promote":
        summary(f"Version {code} (source {sha}) passed every gate and is rolling out on production to {shown} ({release.get('status')}).")
    else:
        summary(f"Version {code} on production is now '{release.get('status')}' for {shown}.")
    output = env.get("GITHUB_OUTPUT")
    if output and sha:
        with Path(output).open("a") as handle:
            handle.write(f"source_sha={sha}\n")


if __name__ == "__main__":
    try:
        main()
    except GateError as error:
        print(f"::error::{error}")
        path = os.environ.get("GITHUB_STEP_SUMMARY")
        if path:
            with Path(path).open("a") as handle:
                handle.write(f"Stopped before changing Google Play: {error}\n")
        sys.exit(1)
