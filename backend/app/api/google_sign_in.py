"""Signing in with Google (M13): the two full-page visits of OpenID Connect's authorization code
flow.

1. /auth/google/start makes a state, a nonce, and a PKCE verifier, keeps them in a signed
   10-minute cookie, and sends the browser to Google.
2. Google sends the browser back to /auth/google/callback with a code. The state must match the
   cookie's; the code is exchanged, with the verifier, for an ID token; the token is checked,
   its nonce against the cookie's. Then the account is found, linked, or made
   (services/google_accounts.py), and signed in exactly as a password log-in is.

Both are GETs, because they're page visits: the state, the nonce, and PKCE guard the callback,
not the custom header. Every redirect is built from APP_URL, never from the request's host,
which would be Render's. A problem sends the browser to /login?error=…, for the page to explain.
"""

import logging
import secrets
from datetime import UTC, datetime

from fastapi import APIRouter, Query, Request
from fastapi.responses import RedirectResponse

from app.adapters.google_oidc import GoogleTokenInvalid, GoogleUnavailable, pkce_challenge
from app.api import auth_cookies
from app.api.auth import LOGIN_PER_IP, sign_in
from app.api.deps import GoogleDep, SessionDep, SettingsDep, client_ip
from app.core.config import Settings
from app.core.tokens import TokenInvalid, issue_flow_token, verify_flow_token
from app.services import google_accounts, rate_limit

log = logging.getLogger(__name__)

router = APIRouter(prefix="/auth/google", tags=["auth"])

CALLBACK_PATH = "/api/v1/auth/google/callback"
FLOW_SECONDS = 10 * 60
FLOW_FIELDS = ["state", "nonce", "verifier", "next"]
# Where the person lands when the link took their old password (see google_accounts.py).
PASSWORD_REMOVED = "/settings?notice=password-removed"


def _site(settings: Settings, path: str) -> str:
    return settings.app_url.rstrip("/") + path


def _next_path(value: str | None) -> str | None:
    """`value` if it's a path on this site, else None. The redirect puts APP_URL in front of it
    anyway; this also refuses what a browser could read as another host (`//x`, `/\\x`) and
    anything with spaces or control characters, which browsers drop or rewrite."""
    if not value or not value.startswith("/") or value.startswith("//") or "\\" in value:
        return None
    if any(ord(char) <= 0x20 or ord(char) == 0x7F for char in value):
        return None
    return value


def _to_login(settings: Settings, error: str) -> RedirectResponse:
    response = RedirectResponse(_site(settings, f"/login?error={error}"), status_code=303)
    auth_cookies.clear_google_flow(response, settings)
    return response


@router.get("/start", response_class=RedirectResponse, status_code=303)
def start(
    settings: SettingsDep,
    google: GoogleDep,
    next_path: str | None = Query(default=None, alias="next", max_length=2000),
) -> RedirectResponse:
    """Go to Google to sign in: a page visit, not a fetch. `next` is where to go afterwards, a
    path on this site."""
    if google is None:
        return _to_login(settings, "google_unavailable")
    state, nonce = secrets.token_urlsafe(32), secrets.token_urlsafe(32)
    # 64 characters, all of them allowed in a PKCE verifier (43 to 128).
    verifier = secrets.token_urlsafe(48)
    callback = _site(settings, CALLBACK_PATH)
    flow = issue_flow_token(
        {"state": state, "nonce": nonce, "verifier": verifier, "next": _next_path(next_path) or ""},
        audience=callback,
        now=datetime.now(UTC),
        seconds=FLOW_SECONDS,
    )
    response = RedirectResponse(
        google.authorization_url(state, nonce, pkce_challenge(verifier), callback),
        status_code=303,
    )
    auth_cookies.set_google_flow(response, flow, settings, FLOW_SECONDS)
    return response


@router.get("/callback", response_class=RedirectResponse, status_code=303)
def callback(
    request: Request,
    db: SessionDep,
    settings: SettingsDep,
    google: GoogleDep,
    state: str | None = Query(default=None, max_length=500),
    code: str | None = Query(default=None, max_length=2000),
    error: str | None = Query(default=None, max_length=200),
) -> RedirectResponse:
    """Where Google sends the browser back. Signs the person in and goes on to where they were
    headed, onboarding for a new account, or Settings if the link removed an old password."""
    try:
        rate_limit.hit(db, f"login:ip:{client_ip(request)}", LOGIN_PER_IP)
    except rate_limit.RateLimited:
        db.commit()
        return _to_login(settings, "google_rate_limited")
    db.commit()
    if google is None:
        return _to_login(settings, "google_unavailable")
    if error:
        # access_denied: the person pressed Cancel on Google's page.
        return _to_login(
            settings, "google_cancelled" if error == "access_denied" else "google_unavailable"
        )

    callback_url = _site(settings, CALLBACK_PATH)
    try:
        flow = verify_flow_token(
            auth_cookies.google_flow(request, settings) or "", callback_url, FLOW_FIELDS
        )
    except TokenInvalid:
        # No cookie (another browser, or already used), a changed one, or more than 10 minutes.
        return _to_login(settings, "google_state")
    if not state or not code or not secrets.compare_digest(state.encode(), flow["state"].encode()):
        return _to_login(settings, "google_state")

    try:
        id_token = google.exchange_code(code, flow["verifier"], callback_url)
        account = google.verify_id_token(id_token, flow["nonce"])
    except GoogleUnavailable as problem:
        log.warning("Google sign-in failed: %s", problem)
        return _to_login(settings, "google_unavailable")
    except GoogleTokenInvalid as problem:
        log.warning("Refused an ID token from Google: %s", problem)
        return _to_login(settings, "google_unavailable")

    try:
        signed_in = google_accounts.sign_in_with_google(db, account, datetime.now(UTC))
    except google_accounts.EmailUnverified:
        return _to_login(settings, "google_email_unverified")
    except google_accounts.AccountUnavailable:
        db.rollback()
        return _to_login(settings, "google_account")

    if signed_in.password_removed:
        destination = PASSWORD_REMOVED
    elif signed_in.created:
        destination = "/onboarding"
    else:
        default = "/home" if signed_in.user.onboarding_completed else "/onboarding"
        destination = flow["next"] or default
    response = RedirectResponse(_site(settings, destination), status_code=303)
    auth_cookies.clear_google_flow(response, settings)
    sign_in(db, request, response, settings, signed_in.user)
    return response
