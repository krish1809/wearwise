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

The phone apps (M14, D71) use the same two visits in the system browser, starting with
`client=app`, a return address on the allowed list (Settings.allows_app_return), and the app's
own PKCE challenge. The callback then sets no cookies: it sends the browser to the return
address with a one-time code (services/app_sign_in_codes.py), or with `error=…` (the same
codes as the login page's), and the app swaps the code at /auth/app/google/exchange.
"""

import logging
import re
import secrets
from datetime import UTC, datetime
from typing import Literal
from urllib.parse import urlencode

from fastapi import APIRouter, Query, Request
from fastapi.responses import RedirectResponse

from app.adapters.google_oidc import GoogleTokenInvalid, GoogleUnavailable, pkce_challenge
from app.api import auth_cookies
from app.api.auth import LOGIN_PER_IP, sign_in
from app.api.deps import GoogleDep, SessionDep, SettingsDep, client_ip
from app.api.errors import ApiError, error_responses
from app.core.config import Settings
from app.core.tokens import TokenInvalid, issue_flow_token, verify_flow_token
from app.services import app_sign_in_codes, google_accounts, rate_limit

log = logging.getLogger(__name__)

router = APIRouter(prefix="/auth/google", tags=["auth"])

CALLBACK_PATH = "/api/v1/auth/google/callback"
FLOW_SECONDS = 10 * 60
FLOW_FIELDS = ["state", "nonce", "verifier", "next", "client", "return", "challenge"]
# PKCE's S256 challenge: base64url of a SHA-256, unpadded.
CHALLENGE = re.compile(r"[A-Za-z0-9_-]{43}")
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


def _to_app(settings: Settings, app_return: str, **params: str) -> RedirectResponse:
    """Back to the app that started the flow, with its code or the error."""
    response = RedirectResponse(f"{app_return}?{urlencode(params)}", status_code=303)
    auth_cookies.clear_google_flow(response, settings)
    return response


def _failed(settings: Settings, error: str, app_return: str | None) -> RedirectResponse:
    if app_return:
        return _to_app(settings, app_return, error=error)
    return _to_login(settings, error)


@router.get(
    "/start", response_class=RedirectResponse, status_code=303, responses=error_responses(400)
)
def start(
    settings: SettingsDep,
    google: GoogleDep,
    next_path: str | None = Query(default=None, alias="next", max_length=2000),
    client: Literal["web", "app"] = "web",
    app_return: str | None = Query(default=None, alias="return", max_length=200),
    challenge: str | None = Query(default=None, max_length=43),
) -> RedirectResponse:
    """Go to Google to sign in: a page visit, not a fetch. `next` is where to go afterwards, a
    path on this site. A phone app sends `client=app`, its return address, and its PKCE
    challenge instead, and gets a one-time code at that address."""
    if client == "app":
        # Refused here, before Google: the browser can't be sent to an address off the list.
        if not app_return or not settings.allows_app_return(app_return):
            raise ApiError(400, "app_return_invalid", "This app can't sign in with Google.")
        if not challenge or not CHALLENGE.fullmatch(challenge):
            raise ApiError(400, "challenge_invalid", "This app can't sign in with Google.")
    else:
        app_return = challenge = None
    if google is None:
        return _failed(settings, "google_unavailable", app_return)
    state, nonce = secrets.token_urlsafe(32), secrets.token_urlsafe(32)
    # 64 characters, all of them allowed in a PKCE verifier (43 to 128).
    verifier = secrets.token_urlsafe(48)
    callback = _site(settings, CALLBACK_PATH)
    flow = issue_flow_token(
        {
            "state": state,
            "nonce": nonce,
            "verifier": verifier,
            "next": _next_path(next_path) or "",
            "client": client,
            "return": app_return or "",
            "challenge": challenge or "",
        },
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
    headed, onboarding for a new account, or Settings if the link removed an old password. For
    a phone app, goes back to the app with a one-time code instead, and sets no cookies."""
    callback_url = _site(settings, CALLBACK_PATH)
    try:
        flow: dict[str, str] | None = verify_flow_token(
            auth_cookies.google_flow(request, settings) or "", callback_url, FLOW_FIELDS
        )
    except TokenInvalid:
        # No cookie (another browser, or already used), a changed one, or more than 10 minutes.
        flow = None
    # Only a flow this API signed can send the browser to an app.
    app_return = flow["return"] if flow is not None and flow["client"] == "app" else None

    try:
        rate_limit.hit(db, f"login:ip:{client_ip(request)}", LOGIN_PER_IP)
    except rate_limit.RateLimited:
        db.commit()
        return _failed(settings, "google_rate_limited", app_return)
    db.commit()
    if google is None:
        return _failed(settings, "google_unavailable", app_return)
    if error:
        # access_denied: the person pressed Cancel on Google's page.
        return _failed(
            settings,
            "google_cancelled" if error == "access_denied" else "google_unavailable",
            app_return,
        )

    if flow is None:
        return _to_login(settings, "google_state")
    if not state or not code or not secrets.compare_digest(state.encode(), flow["state"].encode()):
        return _failed(settings, "google_state", app_return)

    try:
        id_token = google.exchange_code(code, flow["verifier"], callback_url)
        account = google.verify_id_token(id_token, flow["nonce"])
    except GoogleUnavailable as problem:
        log.warning("Google sign-in failed: %s", problem)
        return _failed(settings, "google_unavailable", app_return)
    except GoogleTokenInvalid as problem:
        log.warning("Refused an ID token from Google: %s", problem)
        return _failed(settings, "google_unavailable", app_return)

    try:
        signed_in = google_accounts.sign_in_with_google(db, account, datetime.now(UTC))
    except google_accounts.EmailUnverified:
        return _failed(settings, "google_email_unverified", app_return)
    except google_accounts.AccountUnavailable:
        db.rollback()
        return _failed(settings, "google_account", app_return)

    if app_return:
        app_code = app_sign_in_codes.issue(
            db,
            signed_in.user,
            flow["challenge"],
            new_account=signed_in.created,
            password_removed=signed_in.password_removed,
            now=datetime.now(UTC),
        )
        db.commit()
        return _to_app(settings, app_return, code=app_code)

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
