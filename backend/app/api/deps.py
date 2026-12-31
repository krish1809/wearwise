"""Dependencies that routes declare in their signatures."""

import ipaddress
import secrets
from datetime import timedelta
from typing import Annotated, Any

from fastapi import Depends, Request
from langgraph.checkpoint.base import BaseCheckpointSaver
from sqlalchemy.orm import Session

from app.adapters.ai import AIProvider, get_ai
from app.adapters.cutout import Cutout, get_cutout
from app.adapters.email import EmailSender, get_email_sender
from app.adapters.google_oidc import GoogleSignIn, get_google
from app.adapters.products import PageReader, get_page_reader
from app.adapters.storage import Storage, get_storage
from app.adapters.weather import WeatherProvider, get_weather
from app.agents.checkpoint import get_checkpointer
from app.api import auth_cookies
from app.api.errors import ApiError
from app.core.config import Settings, get_settings
from app.core.db import Sessions, get_session, get_sessions
from app.core.tokens import AccessClaims, TokenExpired, TokenInvalid, verify_access_token
from app.models.user import User
from app.services import rate_limit

SessionDep = Annotated[Session, Depends(get_session)]
# Sessions of its own, for a background task, which runs after the response.
SessionsDep = Annotated[Sessions, Depends(get_sessions)]
SettingsDep = Annotated[Settings, Depends(get_settings)]
StorageDep = Annotated[Storage, Depends(get_storage)]
CutoutDep = Annotated[Cutout, Depends(get_cutout)]
WeatherDep = Annotated[WeatherProvider, Depends(get_weather)]
PagesDep = Annotated[PageReader, Depends(get_page_reader)]
# None when AI features are off.
AIDep = Annotated[AIProvider | None, Depends(get_ai)]
EmailDep = Annotated[EmailSender, Depends(get_email_sender)]
# None when Google sign-in isn't set up.
GoogleDep = Annotated[GoogleSignIn | None, Depends(get_google)]
# Where a stylist turn waiting for a confirmation is kept (app/agents/stylist.py).
CheckpointerDep = Annotated[BaseCheckpointSaver[Any], Depends(get_checkpointer)]


def _from_cookie(request: Request) -> bool:
    """Whether the request is signed in by cookie (the website) rather than by header (the
    apps). A request with the header is never read by its cookies."""
    return "authorization" not in request.headers


def _cleared(request: Request, settings: Settings) -> list[str]:
    """Clear the cookies on a sign-in error, but only for a browser: an app holds no cookies."""
    return auth_cookies.cleared(settings) if _from_cookie(request) else []


def _access_token(request: Request, settings: Settings) -> str | None:
    if _from_cookie(request):
        return auth_cookies.access_token(request, settings)
    scheme, _, token = request.headers["authorization"].partition(" ")
    token = token.strip()
    # Not FastAPI's HTTPBearer: it passes over a header it can't parse, and a broken header
    # must be refused, not passed over for the cookie. The scheme isn't declared in the API
    # schema either: the breaking-change check reads a new security requirement as breaking.
    if scheme.lower() != "bearer" or not token:
        raise ApiError(401, "token_invalid", "Log in again to continue.")
    return token


def get_access_claims(request: Request, settings: SettingsDep) -> AccessClaims:
    """Who is signed in, and on which device, from the access token: the `Authorization: Bearer`
    header if the request has one (the apps), otherwise the cookie (the website). No database:
    the signature is the proof."""
    token = _access_token(request, settings)
    if not token:
        raise ApiError(401, "not_authenticated", "Log in to continue.")
    try:
        return verify_access_token(token)
    except TokenExpired as error:
        # The client swaps its refresh token for a new one and tries again.
        raise ApiError(401, "token_expired", "Your sign-in needs renewing.") from error
    except TokenInvalid as error:
        raise ApiError(
            401,
            "token_invalid",
            "Log in again to continue.",
            set_cookies=_cleared(request, settings),
        ) from error


CurrentClaims = Annotated[AccessClaims, Depends(get_access_claims)]


def get_current_user(
    request: Request, claims: CurrentClaims, db: SessionDep, settings: SettingsDep
) -> User:
    """The signed-in user. Every route with user data depends on this. One read by primary key,
    so a deleted account is refused at once."""
    user = db.get(User, claims.user_id)
    if user is None:
        raise ApiError(
            401,
            "not_authenticated",
            "Log in to continue.",
            set_cookies=_cleared(request, settings),
        )
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


def client_ip(request: Request) -> str:
    """The address per-IP limits count by, which the caller mustn't be able to choose.

    On Render every request comes through Cloudflare, which sets CF-Connecting-IP to the
    address it saw and replaces any value the caller sent; the phone apps are counted by that.
    The website's requests come from Vercel's servers, which Cloudflare sees as a few shared
    addresses, so for those, and only when they carry the website's secret (apps/web/proxy.ts),
    the visitor's address Vercel puts first in X-Forwarded-For counts instead. X-Forwarded-For
    alone proves nothing: a caller can write it. Locally neither header comes, and the
    connection's address counts. Which one counted goes in the request's log line, never the
    address itself.

    Only a public address counts, and an IPv6 address counts by its /64, since one customer
    usually holds a whole /64. A Cloudflare header that isn't a public address can't have come
    from Cloudflare, so all such requests share one bucket."""
    sent = request.headers.get("x-wearwise-proxy")
    if sent and _from_website(sent):
        visitor = _public(request.headers.get("x-forwarded-for", "").split(",")[0])
        if visitor:
            request.state.ip_source = "website"
            return visitor
    if "cf-connecting-ip" in request.headers:
        edge = _public(request.headers["cf-connecting-ip"])
        request.state.ip_source = "cloudflare" if edge else "unusable"
        return edge or "unusable"
    request.state.ip_source = "connection"
    return request.client.host if request.client else "unknown"


def _from_website(sent: str) -> bool:
    """Whether `sent` is the website's secret. During a change, WEB_PROXY_SECRET holds the new
    value and the old one, comma-separated, until the website has the new one."""
    current = (get_settings().web_proxy_secret or "").split(",")
    return any(
        secret and secrets.compare_digest(sent.encode(), secret.encode())
        for secret in (value.strip() for value in current)
    )


def _public(value: str) -> str | None:
    """The bucket for a public address, IPv6 by its /64; None for anything else."""
    try:
        address = ipaddress.ip_address(value.strip())
    except ValueError:
        return None
    if not address.is_global:
        return None
    if address.version == 6:
        return str(ipaddress.ip_network(f"{address}/64", strict=False))
    return str(address)


_STATE_CHANGING = {"POST", "PUT", "PATCH", "DELETE"}


def require_requested_with(request: Request) -> None:
    """Block forged requests (CSRF): other sites' forms can't add a custom header."""
    if request.method in _STATE_CHANGING and not request.headers.get("x-requested-with"):
        raise ApiError(
            403, "missing_header", "Requests that change data need an X-Requested-With header."
        )


# Every change a person makes counts against one budget, far above what anyone does by hand,
# so a script can't fill the database. The costly routes have tighter limits of their own.
WRITES_PER_USER = rate_limit.Limit(attempts=1000, window=timedelta(hours=1))


def write_budget(request: Request, user: CurrentUser, db: SessionDep) -> None:
    if request.method not in _STATE_CHANGING:
        return
    try:
        rate_limit.hit(db, f"writes:user:{user.id}", WRITES_PER_USER)
    except rate_limit.RateLimited as error:
        db.commit()
        minutes = max(1, round(error.retry_after_seconds / 60))
        raise ApiError(
            429,
            "rate_limited",
            f"That's a lot of changes in an hour. Try again in {minutes} minutes.",
            headers={"Retry-After": str(error.retry_after_seconds)},
        ) from error
    db.commit()
