"""Send a staged Google Play production rollout to everyone once it has had time to settle.

Runs on a schedule (finish-play-rollout.yml). It only ever completes a release
that is already rolling out ("inProgress") on production. It never touches a
halted rollout, never uploads a build and never changes which version is live.

A rollout is finished once the automatic publish that started it is at least
SETTLE_HOURS old. The start time is the creation time of that run's
`auto-play-release-<code>` artifact.

Credentials are never printed. Nothing here touches the database.
"""
import importlib.util
import json
import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

SETTLE_HOURS = 48

_spec = importlib.util.spec_from_file_location("promote", Path(__file__).with_name("promote-play-release.py"))
promote = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(promote)


def in_progress_codes(track):
    """Version codes on production that are mid-rollout (not halted, not finished)."""
    return [code for release in track.get("releases", []) if release.get("status") == "inProgress"
            for code in promote.codes_of(release)]


def settled(started_at, now, hours=SETTLE_HOURS):
    if started_at is None:
        return False
    return now - started_at >= timedelta(hours=hours)


def parse_time(value):
    if not value:
        return None
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def publish_time(session, repository, token, code):
    response = session.get(
        f"https://api.github.com/repos/{repository}/actions/artifacts?name=auto-play-release-{code}&per_page=10",
        headers={"Authorization": f"Bearer {token}", "Accept": "application/vnd.github+json"}, timeout=45)
    response.raise_for_status()
    times = [parse_time(item.get("created_at")) for item in response.json().get("artifacts", [])]
    times = [time for time in times if time]
    return min(times) if times else None


def main():
    env = os.environ
    import requests
    from google.oauth2 import service_account
    from google.auth.transport.requests import AuthorizedSession

    credentials = service_account.Credentials.from_service_account_info(
        json.loads(env["PLAY_SERVICE_ACCOUNT_JSON"]),
        scopes=["https://www.googleapis.com/auth/androidpublisher"])
    edit = promote.PlayEdit(AuthorizedSession(credentials))
    try:
        production = edit.track("production")
        codes = in_progress_codes(production)
        if not codes:
            promote.summary("No production rollout in progress. Nothing to finish.")
            return
        code = max(codes)
        started = publish_time(requests.Session(), env["GITHUB_REPOSITORY"], env["GH_TOKEN"], code)
        now = datetime.now(timezone.utc)
        if not settled(started, now):
            when = started.isoformat() if started else "an unknown time"
            promote.summary(f"Version {code} started rolling out at {when}; waiting for {SETTLE_HOURS} hours before sending it to everyone.")
            return
        edit.update(promote.changed_track(production, code, "complete", 1.0))
        edit.commit()
    finally:
        edit.close()
    promote.summary(f"Version {code} rolled out for {SETTLE_HOURS} hours without being halted, so it now goes to everyone.")


if __name__ == "__main__":
    try:
        main()
    except promote.GateError as error:
        print(f"::error::{error}")
        sys.exit(1)
