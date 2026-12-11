"""Setting a new password from a link sent by email (M12, with the weekly email's pieces; D57).

Asking always gets the same answer, whether or not there's an account, so the form can't be used
to find out who has one. The link works once, for an hour. Using it sets the new password, counts
as confirming the address, and logs out every session, in case someone else had the old one.

Both emails go out after the response, from a background task with a session of its own: the
request does the same work for every address, so it answers equally fast whether or not there's
an account, and the email service is never called inside the request's transaction. Links put
the token after `#`, which browsers don't send to any server, so it stays out of request logs.
"""

import uuid
from datetime import UTC, datetime

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.adapters.email import Email, EmailSender
from app.core.config import get_settings
from app.core.db import Sessions
from app.core.security import hash_password
from app.models import User, UserSession
from app.services import auth, email_tokens, mail, tokens
from app.services.email_layout import Letter


def request(sessions: Sessions, sender: EmailSender, email: str) -> None:
    """Send a reset link if the address has an account (never a demo's). Runs after the
    response."""
    with sessions() as db:
        user = db.scalar(select(User).where(User.email == auth.normalize_email(email)))
        if user is None or user.is_demo:
            return
        now = datetime.now(UTC)
        token = email_tokens.issue(db, user, "password_reset", now)
        # Saved first, so the link works by the time the email arrives.
        db.commit()
        mail.send(db, sender, reset_email(user, token), "password_reset", now, user.id)
        db.commit()


def reset(db: Session, token: str, password: str, now: datetime) -> User | None:
    """Set the new password; None for a link that's expired, used, or made up. The caller
    checks the password against the policy first, and commits."""
    user = email_tokens.redeem(db, token, "password_reset", now)
    if user is None:
        return None
    user.password_hash = hash_password(password)
    user.email_verified_at = user.email_verified_at or now
    tokens.sign_out_everywhere(db, user.id, now)
    # Sessions from before M13, still read by the previous version during a deploy.
    db.execute(delete(UserSession).where(UserSession.user_id == user.id))
    return user


def tell_changed(sessions: Sessions, sender: EmailSender, user_id: uuid.UUID) -> None:
    """Tell the account's address that its password was changed. Runs after the response."""
    with sessions() as db:
        user = db.get(User, user_id)
        if user is None:  # the account was deleted meanwhile
            return
        mail.send(db, sender, changed_email(user), "password_changed", datetime.now(UTC), user.id)
        db.commit()


def reset_email(user: User, token: str) -> Email:
    url = f"{get_settings().app_url}/reset-password#token={token}"
    letter = Letter()
    letter.paragraph(
        "Someone, we hope you, asked to set a new password for the WearWise account with this "
        "address. Follow this link to choose one."
    )
    letter.link("Set a new password", url)
    letter.small(
        "The link works once, for an hour. If you didn't ask, ignore this email: your password "
        "stays as it is."
    )
    text, html = letter.finish()
    return Email(to=user.email, subject="Set a new WearWise password", text=text, html=html)


def changed_email(user: User) -> Email:
    """No link in it signs anyone in: someone who didn't make the change starts again from the
    forgot-password page."""
    letter = Letter()
    letter.paragraph(
        "The password for the WearWise account with this address was just changed, and every "
        "device that was logged in was logged out."
    )
    letter.paragraph("If you changed it, there's nothing more to do.")
    letter.link(
        "If this wasn't you, reset your password", f"{get_settings().app_url}/forgot-password"
    )
    text, html = letter.finish()
    return Email(to=user.email, subject="Your WearWise password was changed", text=text, html=html)
