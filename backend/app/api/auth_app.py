"""Signing in from the phone apps (M14): the website's ways in, with the tokens in the response
body instead of cookies. The app keeps them in the phone's secure storage and sends the access
token as `Authorization: Bearer` (app/api/deps.py). Every check and rate limit is the website's
own (app/api/auth.py), in the same buckets, so the apps are no way around them. Errors here set
no cookies."""

from datetime import UTC, datetime
from typing import Literal

from fastapi import APIRouter, Request, status
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy.orm import Session

from app.api.auth import (
    DemoRequest,
    LoginRequest,
    RegisterRequest,
    UserOut,
    check_login,
    create_account,
    create_demo,
)
from app.api.deps import CurrentUser, SessionDep, SettingsDep, StorageDep
from app.api.errors import ApiError, error_responses
from app.core.config import Settings
from app.models.user import User
from app.services import app_sign_in_codes, tokens

router = APIRouter(prefix="/auth/app", tags=["auth"])

_PLATFORMS = {"android": "Android", "ios": "iOS"}


class AppDevice(BaseModel):
    """The phone, as the app describes it, for the list of signed-in devices."""

    model_config = ConfigDict(extra="forbid")

    platform: Literal["android", "ios"]
    # Such as "Pixel 8".
    model: str = Field(min_length=1, max_length=60)
    # Such as "1.4.0".
    app_version: str = Field(min_length=1, max_length=20)

    @field_validator("model", "app_version")
    @classmethod
    def printable(cls, value: str) -> str:
        """Only printable characters, with runs of spaces made one: control characters and
        direction overrides would garble the list of devices."""
        cleaned = " ".join("".join(c for c in value if c.isprintable()).split())
        if not cleaned:
            raise ValueError("Use letters, numbers, and punctuation.")
        return cleaned

    def label(self) -> str:
        return f"WearWise {self.app_version} on {self.model} ({_PLATFORMS[self.platform]})"


class AppLoginRequest(LoginRequest):
    device: AppDevice


class AppRegisterRequest(RegisterRequest):
    device: AppDevice


class AppDemoRequest(DemoRequest):
    device: AppDevice


class AppRefreshToken(BaseModel):
    model_config = ConfigDict(extra="forbid")

    refresh_token: str = Field(min_length=1, max_length=200)


class AppGoogleExchange(BaseModel):
    """The one-time code the browser handed the app at the end of Google sign-in, and the PKCE
    verifier the app made at the start."""

    model_config = ConfigDict(extra="forbid")

    code: str = Field(min_length=1, max_length=200)
    # RFC 7636: 43 to 128 of these characters.
    verifier: str = Field(pattern=r"^[A-Za-z0-9._~-]{43,128}$")
    device: AppDevice


class AppTokens(BaseModel):
    access_token: str
    # Send it to /auth/app/refresh when the access token has expired (401 `token_expired`).
    # Each use replaces it: keep the new one.
    refresh_token: str
    # Seconds until the access token expires.
    access_expires_in: int
    token_type: Literal["bearer"] = "bearer"


class AppSignIn(AppTokens):
    user: UserOut


class AppGoogleSignIn(AppSignIn):
    # A new account: the app goes on to onboarding.
    new_account: bool
    # Linking removed the account's unconfirmed password: the app says so, and the person can
    # set a new one.
    password_removed: bool


def _tokens(issued: tokens.Issued, settings: Settings) -> AppTokens:
    return AppTokens(
        access_token=issued.access_token,
        refresh_token=issued.refresh_token,
        access_expires_in=settings.access_token_seconds,
    )


def _sign_in(db: Session, user: User, device: AppDevice, settings: Settings) -> AppSignIn:
    """Sign the user in on this phone: commits, then returns the tokens."""
    issued = tokens.issue_tokens(db, user, device.label(), datetime.now(UTC))
    db.commit()
    return AppSignIn(user=UserOut.build(db, user), **_tokens(issued, settings).model_dump())


@router.post("/login", response_model=AppSignIn, responses=error_responses(401, 403, 422, 429))
def app_login(
    body: AppLoginRequest, request: Request, db: SessionDep, settings: SettingsDep
) -> AppSignIn:
    """Log in from an app. A wrong password and an unknown email get the same answer."""
    return _sign_in(db, check_login(db, request, body), body.device, settings)


@router.post(
    "/register",
    status_code=status.HTTP_201_CREATED,
    response_model=AppSignIn,
    responses=error_responses(403, 409, 422, 429),
)
def app_register(
    body: AppRegisterRequest, request: Request, db: SessionDep, settings: SettingsDep
) -> AppSignIn:
    """Create an account from an app, and log in."""
    return _sign_in(db, create_account(db, request, body), body.device, settings)


@router.post(
    "/demo",
    status_code=status.HTTP_201_CREATED,
    response_model=AppSignIn,
    responses=error_responses(403, 422, 429),
)
def app_start_demo(
    body: AppDemoRequest,
    request: Request,
    db: SessionDep,
    settings: SettingsDep,
    storage: StorageDep,
) -> AppSignIn:
    """A fresh demo account for this phone, deleted a day later with everything in it."""
    user, stale = create_demo(db, request, body)
    signed_in = _sign_in(db, user, body.device, settings)
    storage.delete(stale)
    return signed_in


@router.post(
    "/google/exchange", response_model=AppGoogleSignIn, responses=error_responses(401, 403, 422)
)
def app_google_exchange(
    body: AppGoogleExchange, db: SessionDep, settings: SettingsDep
) -> AppGoogleSignIn:
    """Swap the code from the end of Google sign-in, with the verifier, for tokens. A code works
    once and for 60 seconds; an unknown, used, expired or mismatched one gets the same answer."""
    redeemed = app_sign_in_codes.redeem(db, body.code, body.verifier, datetime.now(UTC))
    if redeemed is None:
        db.commit()  # a code tried with the wrong verifier stays used up
        raise ApiError(401, "google_code_invalid", "Sign in with Google again.")
    signed_in = _sign_in(db, redeemed.user, body.device, settings)
    return AppGoogleSignIn(
        **signed_in.model_dump(),
        new_account=redeemed.new_account,
        password_removed=redeemed.password_removed,
    )


@router.post("/refresh", response_model=AppTokens, responses=error_responses(401, 403, 422))
def app_refresh(body: AppRefreshToken, db: SessionDep, settings: SettingsDep) -> AppTokens:
    """Swap the refresh token for a new access token and a new refresh token. Using a refresh
    token that was already replaced signs its phone out."""
    try:
        issued = tokens.refresh(db, body.refresh_token, datetime.now(UTC))
    except tokens.RefreshFailed as error:
        db.commit()  # keeps a device signed out for reuse, and the record of it
        raise ApiError(401, "refresh_failed", "Log in again to continue.") from error
    db.commit()
    return _tokens(issued, settings)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT, responses=error_responses(403))
def app_logout(body: AppRefreshToken, db: SessionDep) -> None:
    """Sign this phone out, by its refresh token, so it works when the access token has
    expired. Safe to call twice."""
    tokens.sign_out_by_refresh_token(db, body.refresh_token, datetime.now(UTC))
    db.commit()


@router.post(
    "/logout-all", status_code=status.HTTP_204_NO_CONTENT, responses=error_responses(401, 403)
)
def app_logout_everywhere(user: CurrentUser, db: SessionDep) -> None:
    """Sign out every device, this phone included. An access token already given out works
    until it expires, at most 15 minutes."""
    tokens.sign_out_everywhere(db, user.id, datetime.now(UTC))
    db.commit()
