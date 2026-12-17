"""Tidying that would otherwise wait for someone to come back: visitors' demo accounts over a
day old, photos never saved with anything, profile photos never finished or replaced, old
error reports, old rate-limit counts, ended sessions, expired refresh tokens and the devices
left without one, agent checkpoints left behind by a run that died (D59), records of emails
sent more than 90 days ago, links sent by email that have expired, and the phone apps' one-time
sign-in codes over a day old.

Run when the server starts (the free server sleeps when idle, so it starts often) and safe to
run any time: it only removes what has expired.
"""

from datetime import datetime, timedelta
from typing import Any, cast

from sqlalchemy import CursorResult, Delete, delete, exists
from sqlalchemy.orm import Session

from app.models import (
    AppSignInCode,
    EmailEvent,
    EmailToken,
    ErrorEvent,
    RateLimitHit,
    RefreshFamily,
    RefreshToken,
)
from app.services import checkpoints, demo, mail, ops, photos, profile_photos, rate_limit

BATCH = 500
# The phone apps' sign-in codes last a minute; a day's rows help explain a problem.
CODES_KEPT_FOR = timedelta(days=1)


def tidy(db: Session, now: datetime) -> tuple[dict[str, int], list[str]]:
    """Remove what has expired. Returns counts, and photo files to delete once committed."""
    demos, keys = demo.remove_expired(db, now, limit=BATCH)
    unsaved = photos.remove_unattached(db, limit=BATCH)
    leftovers = profile_photos.remove_leftovers(db, now, limit=BATCH)
    counts = {
        "demo accounts": demos,
        "unsaved photos": len(unsaved) // 2,
        "profile photo leftovers": len(leftovers) // len(profile_photos.SIZES),
        "error reports": _deleted(
            db, delete(ErrorEvent).where(ErrorEvent.created_at < now - ops.KEPT_FOR)
        ),
        "rate-limit counts": _deleted(
            db, delete(RateLimitHit).where(RateLimitHit.window_start < now - rate_limit.KEPT_FOR)
        ),
        # A replaced token is kept until it expires, so using it again is still noticed.
        "expired refresh tokens": _deleted(
            db, delete(RefreshToken).where(RefreshToken.expires_at < now)
        ),
        "ended devices": _deleted(
            db,
            delete(RefreshFamily).where(
                ~exists().where(RefreshToken.family_id == RefreshFamily.id)
            ),
        ),
        "agent checkpoints": checkpoints.remove_stale(db, now),
        "email records": _deleted(
            db, delete(EmailEvent).where(EmailEvent.created_at < now - mail.KEPT_FOR)
        ),
        "expired email links": _deleted(db, delete(EmailToken).where(EmailToken.expires_at < now)),
        "app sign-in codes": _deleted(
            db, delete(AppSignInCode).where(AppSignInCode.created_at < now - CODES_KEPT_FOR)
        ),
    }
    db.flush()
    return counts, keys + unsaved + leftovers


def _deleted(db: Session, statement: Delete) -> int:
    return cast(CursorResult[Any], db.execute(statement)).rowcount
