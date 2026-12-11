"""Accounts: create one, and check a password. Signing in on a device is app/services/tokens.py."""

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.security import (
    burn_password_check,
    hash_password,
    password_needs_rehash,
    verify_password,
)
from app.models.user import User


class EmailTaken(Exception):
    """An account with this email already exists."""


def normalize_email(email: str) -> str:
    return email.strip().lower()


def register(db: Session, *, email: str, password: str, name: str | None) -> User:
    """Create an account. The caller has already checked the password against the policy."""
    email = normalize_email(email)
    if db.scalar(select(User.id).where(User.email == email)) is not None:
        raise EmailTaken
    user = User(email=email, password_hash=hash_password(password), name=name)
    try:
        with db.begin_nested():
            db.add(user)
    except IntegrityError as error:  # the same email registered a moment ago
        raise EmailTaken from error
    return user


def authenticate(db: Session, *, email: str, password: str) -> User | None:
    """The account for this email and password, or None. Takes as long either way."""
    user = db.scalar(select(User).where(User.email == normalize_email(email)))
    if user is None or user.password_hash is None:
        # No account, or one that signs in only with Google: the same answer, after as long.
        burn_password_check(password)
        return None
    if not verify_password(user.password_hash, password):
        return None
    if password_needs_rehash(user.password_hash):
        user.password_hash = hash_password(password)
    return user


class PasswordExists(Exception):
    """The account already has a password: it's changed by a reset email instead."""


def add_password(user: User, password: str) -> None:
    """Give an account that has none (Google only) a password. The caller has checked the
    policy and how recently the person signed in, and commits."""
    if user.password_hash is not None:
        raise PasswordExists
    user.password_hash = hash_password(password)
