"""The ways an account signs in (M13): Google, a password, or both. Settings shows them, adds a
password to a Google-only account, and disconnects Google when a password is there."""

from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, BackgroundTasks, status
from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.api.deps import CurrentClaims, CurrentUser, EmailDep, SessionDep, SessionsDep
from app.api.errors import ApiError, error_responses
from app.services import auth, google_accounts, password_reset, tokens
from app.services.password_policy import password_problem

router = APIRouter(prefix="/auth", tags=["auth"])

# A password can be added this soon after signing in, so a browser left signed in can't be
# used to give the account a password someone else knows.
ADD_PASSWORD_WITHIN = timedelta(minutes=10)


class GoogleMethodOut(BaseModel):
    # The address Google gave when it was linked.
    email: str


class MethodsOut(BaseModel):
    password: bool
    google: GoogleMethodOut | None
    # Until when a password can be added, for an account that has none; null otherwise, or
    # once that time has passed (sign in again to get it back).
    add_password_until: datetime | None
    # Linking Google to an address never confirmed removes the password (see google_accounts).
    email_confirmed: bool


@router.get("/methods", response_model=MethodsOut, responses=error_responses(401))
def methods(claims: CurrentClaims, user: CurrentUser, db: SessionDep) -> MethodsOut:
    """How this account signs in."""
    identity = google_accounts.linked(db, user.id)
    until = claims.auth_time + ADD_PASSWORD_WITHIN
    can_add = (
        user.password_hash is None
        and until > datetime.now(UTC)
        and tokens.device_is_signed_in(db, user.id, claims.family_id)
    )
    return MethodsOut(
        password=user.password_hash is not None,
        google=GoogleMethodOut(email=identity.email) if identity else None,
        add_password_until=until if can_add else None,
        email_confirmed=user.email_verified_at is not None,
    )


class AddPassword(BaseModel):
    model_config = ConfigDict(extra="forbid")

    password: str = Field(max_length=1024)

    @field_validator("password")
    @classmethod
    def check_password(cls, value: str) -> str:
        problem = password_problem(value)
        if problem:
            raise ValueError(problem)
        return value


@router.post(
    "/password",
    status_code=status.HTTP_204_NO_CONTENT,
    responses=error_responses(401, 403, 409, 422),
)
def add_password(
    body: AddPassword,
    claims: CurrentClaims,
    user: CurrentUser,
    db: SessionDep,
    sender: EmailDep,
    sessions: SessionsDep,
    tasks: BackgroundTasks,
) -> None:
    """Add a password to an account that signs in only with Google, within 10 minutes of
    signing in. The address is told, as for any password change."""
    # A device signed out since (such as a squatter's, when the owner linked Google) must not
    # add a password with the access token it still holds.
    if datetime.now(UTC) - claims.auth_time > ADD_PASSWORD_WITHIN or not tokens.device_is_signed_in(
        db, user.id, claims.family_id
    ):
        raise ApiError(403, "reauth_required", "Sign in again to add a password.")
    try:
        auth.add_password(user, body.password)
    except auth.PasswordExists as error:
        raise ApiError(
            409,
            "password_exists",
            "This account already has a password. To change it, use “Forgot your password?”.",
        ) from error
    db.commit()
    tasks.add_task(password_reset.tell_changed, sessions, sender, user.id)


@router.delete(
    "/google", status_code=status.HTTP_204_NO_CONTENT, responses=error_responses(401, 403, 404, 409)
)
def disconnect_google(user: CurrentUser, db: SessionDep) -> None:
    """Stop signing in with Google. Refused while the account has no password."""
    try:
        found = google_accounts.disconnect(db, user)
    except google_accounts.LastSignInMethod as error:
        raise ApiError(
            409,
            "last_sign_in_method",
            "Add a password first: without Google or a password, you couldn't sign in.",
        ) from error
    if not found:
        raise ApiError(404, "not_found", "This account doesn't sign in with Google.")
    db.commit()
