"""Staying signed in on a device (M13): refresh families and their rotating refresh tokens.

Signing in makes a family, one per device, with a first refresh token. The browser swaps that
token for a new access token every 15 minutes, and each swap replaces the refresh token with a
successor. Only hashes are stored, plus, for a replaced token, the salt its successor was made
with: the successor is HMAC-SHA256(key = the replaced token, message = salt), so only someone
holding the replaced token can work it out, and nothing stored can be handed out as a token.

Two requests that refresh at the same moment both get the same successor (within 30 seconds).
Any other use of a replaced token means two parties hold the family's tokens, so the family is
signed out and a security event is recorded.

No cookies and no FastAPI here: the routes in app/api/auth.py handle those, so a native app can
use the same functions.
"""

import base64
import hashlib
import hmac
import logging
import secrets
import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta

from sqlalchemy import exists, select, update
from sqlalchemy.orm import Session

from app.core import logs
from app.core.config import get_settings
from app.core.security import hash_session_token, new_session_token
from app.core.tokens import issue_access_token
from app.models import RefreshFamily, RefreshToken, User
from app.services import demo, ops

log = logging.getLogger(__name__)

# A replaced token used again within this long, while its successor is unused, is two requests
# that refreshed together: both get the same successor.
GRACE = timedelta(seconds=30)
REUSE_KIND = "security.refresh_reuse"


@dataclass(frozen=True)
class Issued:
    access_token: str
    refresh_token: str
    family_id: uuid.UUID


class RefreshFailed(Exception):
    """The refresh token is unknown, expired, signed out, or was used again: sign in again."""


def _successor(token: str, salt: str) -> str:
    digest = hmac.new(token.encode(), salt.encode(), hashlib.sha256).digest()
    return base64.urlsafe_b64encode(digest).rstrip(b"=").decode()


def _expires_at(user: User, now: datetime) -> datetime:
    expires = now + timedelta(days=get_settings().refresh_token_days)
    ends = demo.ends_at(user)
    # A visitor's demo can't outlive its day.
    return min(expires, ends) if ends else expires


def _access(user_id: uuid.UUID, family: RefreshFamily, now: datetime) -> str:
    return issue_access_token(user_id, family.id, family.created_at, now)


def issue_tokens(db: Session, user: User, device_label: str, now: datetime) -> Issued:
    """Sign the user in on a new device: every way in (log-in, register, the demo) uses this.
    The caller commits."""
    family = RefreshFamily(
        user_id=user.id, device_label=device_label, created_at=now, last_used_at=now
    )
    db.add(family)
    db.flush()
    token = new_session_token()
    db.add(
        RefreshToken(
            family_id=family.id,
            token_hash=hash_session_token(token),
            expires_at=_expires_at(user, now),
        )
    )
    db.flush()
    return Issued(_access(user.id, family, now), token, family.id)


def refresh(db: Session, token: str, now: datetime) -> Issued:
    """New tokens for a refresh token, which is replaced. Raises RefreshFailed. The caller
    commits either way, so a family signed out for reuse stays signed out."""
    by_hash = RefreshToken.token_hash == hash_session_token(token)
    family_id = db.scalar(select(RefreshToken.family_id).where(by_hash))
    # Locked, family first and then the token, as signing out does: two refreshes, or a refresh
    # and a sign-out, of one device take turns (the second sees the first's work) and can't
    # deadlock.
    family = db.scalar(select(RefreshFamily).where(RefreshFamily.id == family_id).with_for_update())
    row = db.scalar(select(RefreshToken).where(by_hash).with_for_update())
    if family is None or row is None:
        raise RefreshFailed
    user = db.get_one(User, family.user_id)
    if family.revoked_at is not None or row.revoked_at is not None or row.expires_at <= now:
        raise RefreshFailed

    # Replaced, by its salt: the successor's row may be gone (expired, then tidied away).
    if row.successor_salt is None:
        salt = secrets.token_urlsafe(16)
        successor = _successor(token, salt)
        new = RefreshToken(
            family_id=family.id,
            token_hash=hash_session_token(successor),
            expires_at=_expires_at(user, now),
        )
        db.add(new)
        db.flush()
        row.replaced_by_id, row.successor_salt, row.last_used_at = new.id, salt, now
        family.last_used_at = now
        return Issued(_access(user.id, family, now), successor, family.id)

    salt = row.successor_salt
    replacement = db.get(RefreshToken, row.replaced_by_id) if row.replaced_by_id else None
    if (
        replacement is not None
        and replacement.successor_salt is None
        and replacement.expires_at > now
        and row.last_used_at is not None
        and now - row.last_used_at < GRACE
    ):
        successor = _successor(token, salt)
        if hmac.compare_digest(hash_session_token(successor), replacement.token_hash):
            family.last_used_at = now
            return Issued(_access(user.id, family, now), successor, family.id)

    _revoke(db, [family.id], now)
    _record_reuse(db)
    raise RefreshFailed


def _record_reuse(db: Session) -> None:
    message = "A replaced refresh token was used again, so its device was signed out."
    log.warning(message)
    # For the owner's page; nothing in it ties it to an account.
    ops.add_error(
        db,
        source="server",
        request_id=logs.request_id.get(),
        method="POST",
        path="/api/v1/auth/refresh",
        status=401,
        kind=REUSE_KIND,
        message=message,
        detail=None,
    )


def _revoke(db: Session, family_ids: list[uuid.UUID], now: datetime) -> None:
    db.execute(
        update(RefreshFamily)
        .where(RefreshFamily.id.in_(family_ids), RefreshFamily.revoked_at.is_(None))
        .values(revoked_at=now)
    )
    db.execute(
        update(RefreshToken)
        .where(RefreshToken.family_id.in_(family_ids), RefreshToken.revoked_at.is_(None))
        .values(revoked_at=now)
    )


def sign_out_device(db: Session, user_id: uuid.UUID, family_id: uuid.UUID, now: datetime) -> bool:
    """Sign out one of the user's devices. False when it isn't one of theirs, or is already
    signed out."""
    found = db.scalar(
        select(RefreshFamily.id).where(
            RefreshFamily.id == family_id,
            RefreshFamily.user_id == user_id,
            RefreshFamily.revoked_at.is_(None),
        )
    )
    if found is None:
        return False
    _revoke(db, [found], now)
    return True


def sign_out_by_refresh_token(db: Session, token: str, now: datetime) -> None:
    """Sign out the device a refresh token belongs to, for an app logging out: it may hold
    only an expired access token. Any token the family was given will do, since holding one
    is the proof. Nothing happens for a token that isn't known, or is already signed out."""
    family_id = db.scalar(
        select(RefreshToken.family_id).where(RefreshToken.token_hash == hash_session_token(token))
    )
    if family_id is not None:
        _revoke(db, [family_id], now)


def sign_out_everywhere(db: Session, user_id: uuid.UUID, now: datetime) -> None:
    ids = list(db.scalars(select(RefreshFamily.id).where(RefreshFamily.user_id == user_id)))
    if ids:
        _revoke(db, ids, now)


def device_is_signed_in(db: Session, user_id: uuid.UUID, family_id: uuid.UUID) -> bool:
    """Whether this device is still signed in: not logged out, and not signed out by a reuse or
    a Google link. An access token outlives its device by up to 15 minutes, so a step that
    changes how the account signs in checks this too."""
    family = db.get(RefreshFamily, family_id)
    return family is not None and family.user_id == user_id and family.revoked_at is None


def devices(db: Session, user_id: uuid.UUID, now: datetime) -> list[RefreshFamily]:
    """The devices signed in now, most recently used first."""
    live_token = exists().where(
        RefreshToken.family_id == RefreshFamily.id,
        RefreshToken.replaced_by_id.is_(None),
        RefreshToken.revoked_at.is_(None),
        RefreshToken.expires_at > now,
    )
    return list(
        db.scalars(
            select(RefreshFamily)
            .where(RefreshFamily.user_id == user_id, RefreshFamily.revoked_at.is_(None), live_token)
            .order_by(RefreshFamily.last_used_at.desc())
        )
    )


# Checked in order: Edge, Opera, and Samsung's browser also say Chrome, and nearly every browser
# also says Safari.
_BROWSERS = [
    ("Edg", "Edge"),
    ("OPR/", "Opera"),
    ("SamsungBrowser/", "Samsung Internet"),
    ("Firefox/", "Firefox"),
    ("FxiOS/", "Firefox"),
    ("CriOS/", "Chrome"),
    ("Chrome/", "Chrome"),
    ("Safari/", "Safari"),
]
# Android says Linux, and iPhones and iPads say Mac OS X.
_SYSTEMS = [
    ("Android", "Android"),
    ("iPhone", "iPhone"),
    ("iPad", "iPad"),
    ("CrOS", "ChromeOS"),
    ("Windows", "Windows"),
    ("Macintosh", "macOS"),
    ("Linux", "Linux"),
]


def device_label(user_agent: str | None) -> str:
    """A coarse name for the device, such as "Chrome on Android". The browser's own string
    isn't kept (D51)."""
    text = user_agent or ""
    browser = next((name for marker, name in _BROWSERS if marker in text), None)
    system = next((name for marker, name in _SYSTEMS if marker in text), None)
    if browser and system:
        return f"{browser} on {system}"
    if system:
        return f"A browser on {system}"
    return browser or "Unknown device"
