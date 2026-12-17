"""Register, log in, the ways to sign in, staying signed in, log out, signed-in devices, who is
logged in, confirming an address, and a new password by email. Google's routes are in
google_sign_in.py."""

import hashlib
import uuid
from datetime import UTC, datetime, timedelta
from typing import Literal

from email_validator import EmailNotValidError, validate_email
from fastapi import APIRouter, BackgroundTasks, Request, Response, status
from pydantic import BaseModel, ConfigDict, Field, computed_field, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api import auth_cookies
from app.api.deps import (
    CurrentClaims,
    CurrentUser,
    EmailDep,
    GoogleDep,
    SessionDep,
    SessionsDep,
    SettingsDep,
    StorageDep,
    client_ip,
)
from app.api.errors import ApiError, error_responses
from app.api.profile import ProfilePhotoOut
from app.core.config import Settings
from app.core.tokens import TokenInvalid, verify_access_token
from app.models.user import User
from app.services import (
    auth,
    demo,
    password_reset,
    profile_photos,
    rate_limit,
    subscriptions,
    tokens,
)
from app.services.password_policy import password_problem

router = APIRouter(prefix="/auth", tags=["auth"])

LOGIN_PER_EMAIL = rate_limit.Limit(attempts=10, window=timedelta(minutes=15))
LOGIN_PER_IP = rate_limit.Limit(attempts=30, window=timedelta(minutes=15))
REGISTER_PER_IP = rate_limit.Limit(attempts=10, window=timedelta(hours=1))
# Each demo is a fresh account with a wardrobe, so it's limited more tightly.
DEMO_PER_IP = rate_limit.Limit(attempts=10, window=timedelta(hours=1))
# Each asks for an email to go out, so per address as well as per IP.
RESET_PER_IP = rate_limit.Limit(attempts=10, window=timedelta(hours=1))
RESET_PER_EMAIL = rate_limit.Limit(attempts=3, window=timedelta(hours=1))
# Using a link: the tokens can't be guessed, but nothing is free to try at speed.
LINKS_PER_IP = rate_limit.Limit(attempts=30, window=timedelta(hours=1))


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    email: str
    name: str | None
    # False until onboarding is finished or skipped; logging in resumes it until then.
    onboarding_completed: bool
    # Demo accounts are made only by "Try the demo" and the demo script; the app labels them.
    is_demo: bool
    created_at: datetime
    # Null until the person adds one in Settings.
    photo: ProfilePhotoOut | None = None

    @classmethod
    def build(cls, db: Session, user: User) -> UserOut:
        photo = profile_photos.current(db, user.id)
        found = cls.model_validate(user)
        found.photo = ProfilePhotoOut.build(photo) if photo else None
        return found

    @computed_field  # type: ignore[prop-decorator]
    @property
    def demo_ends_at(self) -> datetime | None:
        """When a visitor's demo is deleted; null for every other account."""
        if self.is_demo and self.email.endswith(f"@{demo.DOMAIN}"):
            return self.created_at + demo.LIFETIME
        return None


def _checked_email(value: str) -> str:
    try:
        checked = validate_email(value.strip(), check_deliverability=False)
    except EmailNotValidError as error:
        raise ValueError("Enter an email address like sam@example.com.") from error
    return auth.normalize_email(checked.normalized)


class RegisterRequest(BaseModel):
    email: str = Field(max_length=320)
    # Argon2 takes any length; the cap only keeps requests small.
    password: str = Field(max_length=1024)
    name: str | None = Field(default=None, max_length=100)

    @field_validator("email")
    @classmethod
    def check_email(cls, value: str) -> str:
        return _checked_email(value)

    @field_validator("password")
    @classmethod
    def check_password(cls, value: str) -> str:
        problem = password_problem(value)
        if problem:
            raise ValueError(problem)
        return value

    @field_validator("name")
    @classmethod
    def tidy_name(cls, value: str | None) -> str | None:
        return value.strip() or None if value else None


class LoginRequest(BaseModel):
    email: str = Field(max_length=320)
    password: str = Field(max_length=1024)


def _limit(db: Session, bucket: str, limit: rate_limit.Limit) -> None:
    """Count the attempt and commit it, so it counts even if the request then fails."""
    try:
        rate_limit.hit(db, bucket, limit)
    except rate_limit.RateLimited as error:
        db.commit()
        minutes = max(1, round(error.retry_after_seconds / 60))
        raise ApiError(
            429,
            "rate_limited",
            f"Too many attempts. Try again in {minutes} minute{'s' if minutes != 1 else ''}.",
            headers={"Retry-After": str(error.retry_after_seconds)},
        ) from error
    db.commit()


def _email_bucket(action: str, email: str) -> str:
    # Hashed, so the rate-limit table doesn't hold email addresses.
    return f"{action}:email:{hashlib.sha256(email.encode()).hexdigest()[:24]}"


def sign_in(
    db: Session, request: Request, response: Response, settings: Settings, user: User
) -> None:
    """Sign the user in on this device: commits, then sets the cookies."""
    device = tokens.device_label(request.headers.get("user-agent"))
    issued = tokens.issue_tokens(db, user, device, datetime.now(UTC))
    db.commit()
    auth_cookies.set_tokens(response, issued, settings)


def create_account(db: Session, request: Request, body: RegisterRequest) -> User:
    """Register's checks and the new account, for the website's route and the apps'."""
    _limit(db, f"register:ip:{client_ip(request)}", REGISTER_PER_IP)
    try:
        return auth.register(db, email=body.email, password=body.password, name=body.name)
    except auth.EmailTaken as error:
        message = "An account with this email already exists. Log in instead."
        raise ApiError(409, "email_taken", message, fields={"email": message}) from error


@router.post(
    "/register",
    status_code=status.HTTP_201_CREATED,
    response_model=UserOut,
    responses=error_responses(403, 409, 422, 429),
)
def register(
    body: RegisterRequest,
    request: Request,
    response: Response,
    db: SessionDep,
    settings: SettingsDep,
) -> UserOut:
    """Create an account and log in."""
    user = create_account(db, request, body)
    sign_in(db, request, response, settings, user)
    return UserOut.build(db, user)


def check_login(db: Session, request: Request, body: LoginRequest) -> User:
    """Log-in's limits and the password check, for the website's route and the apps', so both
    count against the same limits."""
    email = auth.normalize_email(body.email)
    _limit(db, _email_bucket("login", email), LOGIN_PER_EMAIL)
    _limit(db, f"login:ip:{client_ip(request)}", LOGIN_PER_IP)
    user = auth.authenticate(db, email=email, password=body.password)
    if user is None:
        raise ApiError(
            401,
            "invalid_credentials",
            "That email and password don't match an account. Check them and try again.",
        )
    return user


@router.post("/login", response_model=UserOut, responses=error_responses(401, 403, 422, 429))
def login(
    body: LoginRequest,
    request: Request,
    response: Response,
    db: SessionDep,
    settings: SettingsDep,
) -> UserOut:
    """Log in. A wrong password and an unknown email get the same answer."""
    user = check_login(db, request, body)
    sign_in(db, request, response, settings, user)
    return UserOut.build(db, user)


class DemoRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    # Which staples fill the wardrobe: the app's sections, not a gender.
    section: Literal["menswear", "womenswear"] = "menswear"


def create_demo(db: Session, request: Request, body: DemoRequest) -> tuple[User, list[str]]:
    """The demo's limit and a fresh demo account, for the website's route and the apps'. Also
    returns the photo keys of expired demos, to delete from storage once committed."""
    _limit(db, f"demo:ip:{client_ip(request)}", DEMO_PER_IP)
    return demo.start_demo(db, body.section)


@router.post(
    "/demo",
    status_code=status.HTTP_201_CREATED,
    response_model=UserOut,
    responses=error_responses(403, 422, 429),
)
def start_demo(
    body: DemoRequest,
    request: Request,
    response: Response,
    db: SessionDep,
    settings: SettingsDep,
    storage: StorageDep,
) -> UserOut:
    """A fresh demo account, filled with a staple wardrobe, logged in at once. Only this
    device can open it, and it's deleted a day later with everything in it."""
    user, stale = create_demo(db, request, body)
    sign_in(db, request, response, settings, user)
    storage.delete(stale)
    return UserOut.build(db, user)


class ProvidersOut(BaseModel):
    password: bool
    # Only when Google sign-in is set up (GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET).
    google: bool
    # Development only.
    dev_login: bool


@router.get("/providers", response_model=ProvidersOut)
def providers(settings: SettingsDep, google: GoogleDep) -> ProvidersOut:
    """The ways to sign in that work here, so the pages offer only those."""
    return ProvidersOut(
        password=True, google=google is not None, dev_login=settings.dev_login_enabled
    )


class DevLoginRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: str = Field(max_length=320)

    @field_validator("email")
    @classmethod
    def check_email(cls, value: str) -> str:
        return _checked_email(value)


@router.post("/dev-login", response_model=UserOut, responses=error_responses(403, 404, 422))
def dev_login(
    body: DevLoginRequest,
    request: Request,
    response: Response,
    db: SessionDep,
    settings: SettingsDep,
) -> UserOut:
    """Development only (DEV_LOGIN_ENABLED): log in as any address with no password, making the
    account if there isn't one. For local work and the end-to-end tests; production won't
    start with it on, and anywhere else it's 404 while off."""
    if not settings.dev_login_enabled:
        raise ApiError(404, "not_found", "Not found.")
    user = db.scalar(select(User).where(User.email == body.email))
    if user is None:
        user = User(email=body.email, password_hash=None, name=None)
        db.add(user)
        db.flush()
    sign_in(db, request, response, settings, user)
    return UserOut.build(db, user)


@router.post(
    "/refresh", status_code=status.HTTP_204_NO_CONTENT, responses=error_responses(401, 403)
)
def refresh(request: Request, response: Response, db: SessionDep, settings: SettingsDep) -> None:
    """Swap the refresh cookie for a new access token and a new refresh token, when the access
    token has expired (401 `token_expired`). Using a refresh token that was already replaced
    signs its device out."""
    token = auth_cookies.refresh_token(request, settings)
    try:
        if token is None:
            raise tokens.RefreshFailed
        issued = tokens.refresh(db, token, datetime.now(UTC))
    except tokens.RefreshFailed as error:
        db.commit()  # keeps a device signed out for reuse, and the record of it
        raise ApiError(
            401,
            "refresh_failed",
            "Log in again to continue.",
            set_cookies=auth_cookies.cleared(settings),
        ) from error
    db.commit()
    auth_cookies.set_tokens(response, issued, settings)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT, responses=error_responses(403))
def logout(request: Request, response: Response, db: SessionDep, settings: SettingsDep) -> None:
    """Sign this device out. Safe to call when already signed out, or when the access token
    has expired."""
    token = auth_cookies.access_token(request, settings)
    if token:
        try:
            claims = verify_access_token(token, allow_expired=True)
        except TokenInvalid:
            pass  # not a device this API signed in: there's nothing to sign out
        else:
            tokens.sign_out_device(db, claims.user_id, claims.family_id, datetime.now(UTC))
            db.commit()
    auth_cookies.clear_tokens(response, settings)


@router.post(
    "/logout-all", status_code=status.HTTP_204_NO_CONTENT, responses=error_responses(401, 403)
)
def logout_everywhere(
    response: Response, user: CurrentUser, db: SessionDep, settings: SettingsDep
) -> None:
    """Sign out every device, this one included. An access token already given out works until
    it expires, at most 15 minutes."""
    tokens.sign_out_everywhere(db, user.id, datetime.now(UTC))
    db.commit()
    auth_cookies.clear_tokens(response, settings)


class DeviceOut(BaseModel):
    id: uuid.UUID
    # Coarse, such as "Chrome on Android".
    label: str
    signed_in_at: datetime
    last_used_at: datetime
    # The device asking.
    current: bool


@router.get("/devices", response_model=list[DeviceOut], responses=error_responses(401))
def list_devices(claims: CurrentClaims, user: CurrentUser, db: SessionDep) -> list[DeviceOut]:
    """The devices signed in to this account, most recently used first."""
    return [
        DeviceOut(
            id=family.id,
            label=family.device_label,
            signed_in_at=family.created_at,
            last_used_at=family.last_used_at,
            current=family.id == claims.family_id,
        )
        for family in tokens.devices(db, user.id, datetime.now(UTC))
    ]


@router.delete(
    "/devices/{family_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    responses=error_responses(401, 403, 404),
)
def sign_out_device(
    family_id: uuid.UUID,
    response: Response,
    claims: CurrentClaims,
    user: CurrentUser,
    db: SessionDep,
    settings: SettingsDep,
) -> None:
    """Sign one device out. Its access token works until it expires, at most 15 minutes."""
    if not tokens.sign_out_device(db, user.id, family_id, datetime.now(UTC)):
        raise ApiError(404, "not_found", "That device isn't signed in to this account.")
    db.commit()
    if family_id == claims.family_id:
        auth_cookies.clear_tokens(response, settings)


@router.get("/me", response_model=UserOut, responses=error_responses(401))
def me(user: CurrentUser, db: SessionDep) -> UserOut:
    """Who is logged in."""
    return UserOut.build(db, user)


class ConfirmEmail(BaseModel):
    model_config = ConfigDict(extra="forbid")

    token: str = Field(max_length=200)


class ResetRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: str = Field(max_length=320)


class NewPassword(BaseModel):
    model_config = ConfigDict(extra="forbid")

    token: str = Field(max_length=200)
    password: str = Field(max_length=1024)

    @field_validator("password")
    @classmethod
    def check_password(cls, value: str) -> str:
        problem = password_problem(value)
        if problem:
            raise ValueError(problem)
        return value


def _link_expired() -> ApiError:
    return ApiError(400, "link_expired", "That link has expired or was already used. Ask again.")


@router.post(
    "/confirm-email",
    status_code=status.HTTP_204_NO_CONTENT,
    responses=error_responses(400, 403, 422, 429),
)
def confirm_email(body: ConfirmEmail, request: Request, db: SessionDep) -> None:
    """Follow the link sent when turning the weekly email on: the address is confirmed and the
    email turned on. Works without logging in: the link is the proof."""
    _limit(db, f"email-links:ip:{client_ip(request)}", LINKS_PER_IP)
    if subscriptions.confirm(db, body.token, datetime.now(UTC)) is None:
        db.commit()
        raise _link_expired()
    db.commit()


@router.post(
    "/password-reset",
    status_code=status.HTTP_204_NO_CONTENT,
    responses=error_responses(403, 422, 429),
)
def ask_for_password_reset(
    body: ResetRequest,
    request: Request,
    db: SessionDep,
    sender: EmailDep,
    sessions: SessionsDep,
    tasks: BackgroundTasks,
) -> None:
    """Send a link to set a new password. The answer is the same whether or not the address
    has an account: the account is looked up after the response."""
    _limit(db, f"reset:ip:{client_ip(request)}", RESET_PER_IP)
    _limit(db, _email_bucket("reset", auth.normalize_email(body.email)), RESET_PER_EMAIL)
    tasks.add_task(password_reset.request, sessions, sender, body.email)


@router.post(
    "/password-reset/confirm",
    status_code=status.HTTP_204_NO_CONTENT,
    responses=error_responses(400, 403, 422, 429),
)
def reset_password(
    body: NewPassword,
    request: Request,
    db: SessionDep,
    sender: EmailDep,
    sessions: SessionsDep,
    tasks: BackgroundTasks,
) -> None:
    """Set the new password from the link. Every session is logged out, in case someone else
    had the old password, and the address is told the password changed."""
    _limit(db, f"email-links:ip:{client_ip(request)}", LINKS_PER_IP)
    user = password_reset.reset(db, body.token, body.password, datetime.now(UTC))
    if user is None:
        db.commit()
        raise _link_expired()
    db.commit()
    tasks.add_task(password_reset.tell_changed, sessions, sender, user.id)
