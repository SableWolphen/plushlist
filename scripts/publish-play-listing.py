"""Update the default Google Play store listing for com.PlushLife.

Reads store-listing/2026-12/listing.md and the PNG files beside it, then in one
Play edit: sets the app name, short and full description (en-US), replaces the
phone screenshots and the feature graphic, removes the old tablet screenshots
(they show the retired purple sign-in page), and validates the edit.

LISTING_MODE=check  validates and then deletes the edit, so nothing changes.
LISTING_MODE=publish commits the edit, which sends the listing to Google review.

Credentials are never printed.
"""
import json
import os
import re
import sys
from pathlib import Path

PACKAGE = "com.PlushLife"
LANG = "en-US"
FOLDER = Path(os.environ.get("LISTING_FOLDER", "store-listing/2026-12"))
API = f"https://androidpublisher.googleapis.com/androidpublisher/v3/applications/{PACKAGE}/edits"
UPLOAD = f"https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications/{PACKAGE}/edits"
SCREENSHOTS = ["01-today", "02-plush", "03-progress", "04-plan", "05-care", "06-guardian", "07-themes"]


def section(text, heading):
    match = re.search(r"^## " + re.escape(heading) + r"[^\n]*\n\n(.*?)(?=\n## |\Z)", text, re.S | re.M)
    if not match:
        raise SystemExit(f"Missing section: {heading}")
    return match.group(1).strip()


def read_listing():
    text = (FOLDER / "listing.md").read_text(encoding="utf-8")
    listing = {
        "language": LANG,
        "title": section(text, "App name"),
        "shortDescription": section(text, "Short description"),
        "fullDescription": section(text, "Full description"),
    }
    limits = {"title": 30, "shortDescription": 80, "fullDescription": 4000}
    for key, limit in limits.items():
        if len(listing[key]) > limit:
            raise SystemExit(f"{key} is {len(listing[key])} characters; the limit is {limit}")
    for name in SCREENSHOTS + ["feature-graphic"]:
        if not (FOLDER / f"{name}.png").is_file():
            raise SystemExit(f"Missing image {name}.png")
    return listing


def call(session, method, url, **kw):
    response = session.request(method, url, timeout=120, **kw)
    if response.status_code >= 300:
        raise SystemExit(f"{method} {url.split('/edits')[-1] or '/edits'} failed: {response.status_code} {response.text[:500]}")
    return response.json() if response.content else {}


def main():
    mode = os.environ.get("LISTING_MODE", "check")
    if mode not in ("check", "publish"):
        raise SystemExit("LISTING_MODE must be check or publish")
    listing = read_listing()
    from google.oauth2 import service_account
    from google.auth.transport.requests import AuthorizedSession

    credentials = service_account.Credentials.from_service_account_info(
        json.loads(os.environ["PLAY_SERVICE_ACCOUNT_JSON"]),
        scopes=["https://www.googleapis.com/auth/androidpublisher"])
    session = AuthorizedSession(credentials)
    edit = call(session, "POST", API, json={})["id"]
    base, upload = f"{API}/{edit}", f"{UPLOAD}/{edit}"
    try:
        probe = session.post(f"{base}:validate", timeout=60)
        print("Validate before any change:", probe.status_code)
        before = call(session, "GET", f"{base}/listings/{LANG}")
        print("Current name:", before.get("title"))
        print("Current short description:", before.get("shortDescription"))
        for kind in ("phoneScreenshots", "sevenInchScreenshots", "tenInchScreenshots", "featureGraphic"):
            images = call(session, "GET", f"{base}/listings/{LANG}/{kind}").get("images", [])
            print(f"Current {kind}:", len(images))
        if before.get("video"):
            listing["video"] = before["video"]
        call(session, "PUT", f"{base}/listings/{LANG}", json=listing)
        for kind in ("sevenInchScreenshots", "tenInchScreenshots"):
            call(session, "DELETE", f"{base}/listings/{LANG}/{kind}")
            print("Removed old", kind)
        for kind, names in (("phoneScreenshots", SCREENSHOTS), ("featureGraphic", ["feature-graphic"])):
            call(session, "DELETE", f"{base}/listings/{LANG}/{kind}")
            for name in names:
                data = (FOLDER / f"{name}.png").read_bytes()
                call(session, "POST", f"{upload}/listings/{LANG}/{kind}?uploadType=media",
                     data=data, headers={"Content-Type": "image/png"})
                print("Uploaded", kind, name)
        after = call(session, "GET", f"{base}/listings/{LANG}/phoneScreenshots").get("images", [])
        if len(after) != len(SCREENSHOTS):
            raise SystemExit(f"Expected {len(SCREENSHOTS)} screenshots in the edit, found {len(after)}")
        call(session, "POST", f"{base}:validate")
        print("Edit validated.")
        if mode == "publish":
            call(session, "POST", f"{base}:commit")
            print("Committed: the new listing is sent to Google Play.")
            edit = None
    finally:
        if edit:
            session.delete(base, timeout=60)
            print("Edit deleted without committing: nothing changed on Google Play.")

    if mode == "publish":
        check = call(session, "POST", API, json={})["id"]
        try:
            live = call(session, "GET", f"{API}/{check}/listings/{LANG}")
            shots = call(session, "GET", f"{API}/{check}/listings/{LANG}/phoneScreenshots").get("images", [])
            ok = all(live.get(k) == listing[k] for k in ("title", "shortDescription", "fullDescription")) and len(shots) == len(SCREENSHOTS)
            print("Read back:", "matches the draft" if ok else "DOES NOT match the draft", f"({len(shots)} screenshots)")
            if not ok:
                sys.exit(1)
        finally:
            session.delete(f"{API}/{check}", timeout=60)


if __name__ == "__main__":
    main()
