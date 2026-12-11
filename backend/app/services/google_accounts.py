"""Signing in with Google (M13): which WearWise account a Google account opens.

In order:
1. A Google account already linked opens its WearWise account.
2. Google must have verified the address, or nothing is linked.
3. An account with the same address (never a demo's) gets the Google account linked. If that
   address was never confirmed on our side, someone else may have registered it first to wait
   for its owner (account pre-hijacking): so the password is removed and every device logged
   out, and the owner, now proven by Google, can set a new password.
4. Otherwise a new account, with no password, the address confirmed, and the name Google gives.

Nothing else is read from Google: no picture, no gender, no locale. No FastAPI and no cookies:
the routes call this, then sign the person in.
"""

import uuid
from dataclasses import dataclass
from datetime import datetime

from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.adapters.google_oidc import GoogleAccount
from app.models import AuthIdentity, User
from app.services import auth, tokens

PROVIDER = "google"


@dataclass(frozen=True)
class SignedIn:
    user: User
    # A new account: the person goes to onboarding.
    created: bool
    # The account's unconfirmed password was removed while linking: the person is told, and can
    # set a new one.
    password_removed: bool


class EmailUnverified(Exception):
    """Google hasn't verified this address."""


class AccountUnavailable(Exception):
    """The address belongs to an account that can't be linked: a demo's."""


def sign_in_with_google(db: Session, google: GoogleAccount, now: datetime) -> SignedIn:
    """The account this Google account opens, linking or creating it. The caller commits."""
    linked = db.scalar(
        select(User)
        .join(AuthIdentity, AuthIdentity.user_id == User.id)
        .where(AuthIdentity.provider == PROVIDER, AuthIdentity.subject == google.subject)
    )
    if linked is not None:
        return SignedIn(linked, created=False, password_removed=False)
    if not google.email_verified:
        raise EmailUnverified

    email = auth.normalize_email(google.email)
    existing = db.scalar(select(User).where(User.email == email))
    if existing is not None:
        if existing.is_demo:
            raise AccountUnavailable
        removed = existing.email_verified_at is None and existing.password_hash is not None
        if existing.email_verified_at is None:
            # Nobody has proven this address until now: whoever set the password may not own it.
            existing.password_hash = None
            existing.email_verified_at = now
            tokens.sign_out_everywhere(db, existing.id, now)
        _link(db, existing, google, email)
        return SignedIn(existing, created=False, password_removed=removed)

    user = User(email=email, password_hash=None, name=_name(google.name), email_verified_at=now)
    _link(db, user, google, email)
    return SignedIn(user, created=True, password_removed=False)


def _link(db: Session, user: User, google: GoogleAccount, email: str) -> None:
    """Link the Google account, adding the user too if it's new."""
    try:
        with db.begin_nested():
            db.add(user)
            db.flush()
            db.add(
                AuthIdentity(
                    user_id=user.id,
                    provider=PROVIDER,
                    subject=google.subject,
                    email=email,
                    email_verified=google.email_verified,
                )
            )
    except IntegrityError as error:  # the same address or Google account, a moment ago
        raise AccountUnavailable from error


def _name(name: str | None) -> str | None:
    # The same limit as the name typed in Settings.
    return (name or "").strip()[:100] or None


class LastSignInMethod(Exception):
    """Disconnecting Google would leave the account no way in: it has no password."""


def linked(db: Session, user_id: uuid.UUID) -> AuthIdentity | None:
    """The account's Google sign-in, if it has one (the first linked, if several)."""
    return db.scalars(
        select(AuthIdentity)
        .where(AuthIdentity.user_id == user_id, AuthIdentity.provider == PROVIDER)
        .order_by(AuthIdentity.created_at)
        .limit(1)
    ).first()


def disconnect(db: Session, user: User) -> bool:
    """Stop the account signing in with Google. False if it wasn't linked. Refused while the
    account has no password, so it always keeps a way in. The caller commits."""
    if linked(db, user.id) is None:
        return False
    if user.password_hash is None:
        raise LastSignInMethod
    db.execute(
        delete(AuthIdentity).where(
            AuthIdentity.user_id == user.id, AuthIdentity.provider == PROVIDER
        )
    )
    return True
