"""Verify the uploaded Android build and its Play track without logging credentials."""
import json
import os
import sys
from pathlib import Path
from zipfile import ZipFile


def verify_bundle(bundle, sha):
    with ZipFile(bundle) as archive:
        build = json.loads(archive.read("base/assets/public/build-info.json"))
        mapping = "BUNDLE-METADATA/com.android.tools.build.obfuscation/proguard.map"
        if mapping not in archive.namelist() or not archive.read(mapping).strip():
            raise ValueError("Android bundle is missing its R8 mapping")
        for name in archive.namelist():
            if name.startswith("base/dex/") and name.endswith(".dex"):
                if b"com/capacitorjs/plugins/statusbar/" in archive.read(name):
                    raise ValueError("Android bundle still contains the legacy StatusBar plugin")
    if not sha or build.get("gitSha") != sha:
        raise ValueError("Android bundle does not contain the expected source revision")


def verify_track(track, version):
    for release in track.get("releases", []):
        if str(version) in [str(code) for code in release.get("versionCodes", [])]:
            if release.get("status") not in ("completed", "inProgress"):
                raise ValueError("Play release is uploaded but is not active on the requested track")
            return release
    raise ValueError("Expected Android version is missing from the requested Play track")


def with_retries(call, attempts=4, wait=5.0, sleep=None):
    """Retry a Play API call when Google answers 5xx/429 for a moment.

    A read-back that fails only because Google was briefly unavailable must
    not mark a good upload as failed. Other errors are raised at once.
    """
    import time
    sleep = sleep or time.sleep
    for attempt in range(1, attempts + 1):
        response = call()
        if response.status_code < 500 and response.status_code != 429:
            response.raise_for_status()
            return response
        if attempt == attempts:
            response.raise_for_status()
        sleep(wait * attempt)


def main():
    sha = os.environ["RELEASE_SHA"]
    verify_bundle("android/app/build/outputs/bundle/release/app-release.aab", sha)
    if sys.argv[1:] == ["--bundle-only"]:
        print(f"Android bundle source revision verified: {sha}")
        return
    from google.oauth2 import service_account
    from google.auth.transport.requests import AuthorizedSession
    version = os.environ["RELEASE_VERSION_CODE"]
    track = os.environ["PLAY_TRACK"]
    credentials = service_account.Credentials.from_service_account_info(
        json.loads(os.environ["PLAY_SERVICE_ACCOUNT_JSON"]),
        scopes=["https://www.googleapis.com/auth/androidpublisher"])
    session = AuthorizedSession(credentials)
    base = "https://androidpublisher.googleapis.com/androidpublisher/v3/applications/com.PlushLife/edits"
    response = with_retries(lambda: session.post(base, json={}, timeout=45))
    edit = response.json()["id"]
    try:
        response = with_retries(lambda: session.get(f"{base}/{edit}/tracks/{track}", timeout=45))
        release = verify_track(response.json(), version)
    finally:
        # Closing a read-only edit is tidy-up; Google discards unused edits anyway.
        try:
            with_retries(lambda: session.delete(f"{base}/{edit}", timeout=45))
        except Exception as error:  # noqa: BLE001
            print(f"::warning::Could not close the read-only Play edit: {type(error).__name__}")
    message = f"Verified Android {version} on Play track '{track}' ({release['status']}), source {sha}."
    print(message)
    with Path(os.environ["GITHUB_STEP_SUMMARY"]).open("a") as summary:
        summary.write(message + "\n\nGoogle Play review and device rollout may still be pending.\n")


if __name__ == "__main__":
    main()
