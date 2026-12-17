"""The one-time codes that end Google sign-in in a phone app (M14, D71), following RFC 8252: the
system browser does the Google part, and the callback hands the app a code instead of cookies.
The code is 256 random bits; only its hash is stored. It works once and for 60 seconds, and only
with the PKCE verifier whose challenge the app sent at the start, so a code caught on its way to
the app is no use to anyone else."""

import secrets
from dataclasses import dataclass
from datetime import datetime, timedelta

from sqlalchemy import update
from sqlalchemy.orm import Session

from app.adapters.google_oidc import pkce_challenge
from app.core.security import hash_session_token
from app.models import AppSignInCode, User

LIFETIME = timedelta(seconds=60)


@dataclass(frozen=True)
class Redeemed:
    user: User
    new_account: bool
    password_removed: bool


def issue(
    db: Session,
    user: User,
    challenge: str,
    *,
    new_account: bool,
    password_removed: bool,
    now: datetime,
) -> str:
    """A new code for this person's sign-in. The caller commits."""
    code = secrets.token_urlsafe(32)
    db.add(
        AppSignInCode(
            user_id=user.id,
            code_hash=hash_session_token(code),
            challenge=challenge,
            new_account=new_account,
            password_removed=password_removed,
            expires_at=now + LIFETIME,
        )
    )
    db.flush()
    return code


def redeem(db: Session, code: str, verifier: str, now: datetime) -> Redeemed | None:
    """The sign-in a valid, unused, unexpired code is for, if `verifier` matches its challenge;
    None otherwise. The code is used up either way, so a wrong verifier gets one guess. The
    caller commits."""
    row = db.execute(
        update(AppSignInCode)
        .where(
            AppSignInCode.code_hash == hash_session_token(code),
            AppSignInCode.used_at.is_(None),
            AppSignInCode.expires_at > now,
        )
        .values(used_at=now)
        .returning(
            AppSignInCode.user_id,
            AppSignInCode.challenge,
            AppSignInCode.new_account,
            AppSignInCode.password_removed,
        )
    ).one_or_none()
    if row is None or not secrets.compare_digest(
        pkce_challenge(verifier).encode(), row.challenge.encode()
    ):
        return None
    user = db.get(User, row.user_id)
    if user is None:
        return None
    return Redeemed(user, row.new_account, row.password_removed)
