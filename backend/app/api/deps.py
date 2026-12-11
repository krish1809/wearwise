"""Dependencies that routes declare in their signatures."""

from datetime import timedelta
from typing import Annotated, Any

from fastapi import Depends, Request
from langgraph.checkpoint.base import BaseCheckpointSaver
from sqlalchemy.orm import Session

from app.adapters.ai import AIProvider, get_ai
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
WeatherDep = Annotated[WeatherProvider, Depends(get_weather)]
PagesDep = Annotated[PageReader, Depends(get_page_reader)]
# None when AI features are off.
AIDep = Annotated[AIProvider | None, Depends(get_ai)]
EmailDep = Annotated[EmailSender, Depends(get_email_sender)]
# None when Google sign-in isn't set up.
GoogleDep = Annotated[GoogleSignIn | None, Depends(get_google)]
# Where a stylist turn waiting for a confirmation is kept (app/agents/stylist.py).
CheckpointerDep = Annotated[BaseCheckpointSaver[Any], Depends(get_checkpointer)]


def get_access_claims(request: Request, settings: SettingsDep) -> AccessClaims:
    """Who is signed in, and on which device, from the access token. No database: the
    signature is the proof."""
    token = auth_cookies.access_token(request, settings)
    # A cookie from before M13 is removed, so the website stops treating the person as signed in.
    old = (
        auth_cookies.cleared_old_session(settings) if auth_cookies.has_old_session(request) else []
    )
    if not token:
        raise ApiError(401, "not_authenticated", "Log in to continue.", set_cookies=old)
    try:
        return verify_access_token(token)
    except TokenExpired as error:
        # The browser swaps its refresh token for a new one and tries again.
        raise ApiError(
            401, "token_expired", "Your sign-in needs renewing.", set_cookies=old
        ) from error
    except TokenInvalid as error:
        raise ApiError(
            401,
            "token_invalid",
            "Log in again to continue.",
            set_cookies=auth_cookies.cleared(settings),
        ) from error


CurrentClaims = Annotated[AccessClaims, Depends(get_access_claims)]


def get_current_user(claims: CurrentClaims, db: SessionDep, settings: SettingsDep) -> User:
    """The signed-in user. Every route with user data depends on this. One read by primary key,
    so a deleted account is refused at once."""
    user = db.get(User, claims.user_id)
    if user is None:
        raise ApiError(
            401,
            "not_authenticated",
            "Log in to continue.",
            set_cookies=auth_cookies.cleared(settings),
        )
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


def client_ip(request: Request) -> str:
    # On Render, uvicorn's --proxy-headers sets this from X-Forwarded-For.
    return request.client.host if request.client else "unknown"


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
