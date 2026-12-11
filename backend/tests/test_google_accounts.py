"""Signing in with Google (M13): which account a Google account opens, and the rule that stops
someone who registered another person's address first from keeping a way in."""

import threading
import time
import uuid
from collections.abc import Iterator
from datetime import UTC, datetime

import pytest
from conftest import TEST_PASSWORD
from fastapi.testclient import TestClient
from sqlalchemy import Engine, delete, func, select, text
from sqlalchemy.orm import Session

from app.core.security import burn_password_check
from app.models import AuthIdentity, RefreshFamily, User
from app.services import auth, demo, google_accounts, tokens
from app.services.google_accounts import GoogleAccount

NOW = datetime(2026, 12, 11, 9, 0, tzinfo=UTC)


def google(
    email: str = "sam@example.com",
    *,
    subject: str = "google-sub-1",
    verified: bool = True,
    name: str | None = "Sam Lee",
) -> GoogleAccount:
    return GoogleAccount(subject=subject, email=email, email_verified=verified, name=name)


def account(db: Session, email: str = "sam@example.com", *, confirmed: bool) -> User:
    user = auth.register(db, email=email, password=TEST_PASSWORD, name=None)
    if confirmed:
        user.email_verified_at = NOW
    db.flush()
    return user


def identities(db: Session, user: User) -> list[AuthIdentity]:
    return list(db.scalars(select(AuthIdentity).where(AuthIdentity.user_id == user.id)))


def live_families(db: Session, user: User) -> int:
    return (
        db.scalar(
            select(func.count()).where(
                RefreshFamily.user_id == user.id, RefreshFamily.revoked_at.is_(None)
            )
        )
        or 0
    )


# A new account


def test_a_new_google_account_makes_an_account_with_no_password(db: Session) -> None:
    signed_in = google_accounts.sign_in_with_google(db, google(name="  Sam Lee  "), NOW)

    user = signed_in.user
    assert signed_in.created and not signed_in.password_removed
    assert (user.email, user.name, user.password_hash) == ("sam@example.com", "Sam Lee", None)
    assert user.email_verified_at == NOW and not user.is_demo
    [identity] = identities(db, user)
    assert (identity.provider, identity.subject, identity.email) == (
        "google",
        "google-sub-1",
        "sam@example.com",
    )
    assert identity.email_verified


def test_a_long_or_missing_name_is_trimmed_or_left_empty(db: Session) -> None:
    long = google_accounts.sign_in_with_google(db, google(name="A" * 150), NOW).user
    blank = google_accounts.sign_in_with_google(
        db, google("ana@example.com", subject="google-sub-2", name="   "), NOW
    ).user

    assert long.name == "A" * 100
    assert blank.name is None


# A Google account already linked


def test_a_linked_google_account_opens_the_same_account_again(db: Session) -> None:
    first = google_accounts.sign_in_with_google(db, google(), NOW).user

    # Google's address changed since, and is unverified: the subject is what counts.
    again = google_accounts.sign_in_with_google(
        db, google("someone.else@example.com", verified=False), NOW
    )

    assert again.user.id == first.id and not again.created and not again.password_removed
    assert len(identities(db, first)) == 1


# Google hasn't verified the address


def test_an_address_google_hasnt_verified_is_refused_and_nothing_is_made(db: Session) -> None:
    existing = account(db, confirmed=True)

    with pytest.raises(google_accounts.EmailUnverified):
        google_accounts.sign_in_with_google(db, google(verified=False), NOW)

    assert db.scalar(select(func.count()).select_from(AuthIdentity)) == 0
    assert db.scalar(select(func.count()).select_from(User)) == 1
    assert existing.password_hash is not None


# An account with the same address


def test_a_confirmed_account_is_linked_and_keeps_its_password_and_devices(db: Session) -> None:
    existing = account(db, confirmed=True)
    password_hash = existing.password_hash
    tokens.issue_tokens(db, existing, "Chrome on Android", NOW)

    signed_in = google_accounts.sign_in_with_google(db, google(), NOW)

    assert signed_in.user.id == existing.id
    assert not signed_in.created and not signed_in.password_removed
    assert existing.password_hash == password_hash
    assert live_families(db, existing) == 1
    assert [identity.subject for identity in identities(db, existing)] == ["google-sub-1"]
    assert auth.authenticate(db, email="sam@example.com", password=TEST_PASSWORD) == existing


def test_an_account_never_confirmed_loses_its_password_and_every_device(db: Session) -> None:
    """Someone may have registered the address before its owner arrived. Google now proves who
    owns it, so whoever set the password loses the way in."""
    existing = account(db, confirmed=False)
    tokens.issue_tokens(db, existing, "Chrome on Android", NOW)
    tokens.issue_tokens(db, existing, "Firefox on Windows", NOW)

    signed_in = google_accounts.sign_in_with_google(db, google(), NOW)

    assert signed_in.user.id == existing.id
    assert signed_in.password_removed and not signed_in.created
    assert existing.password_hash is None
    assert existing.email_verified_at == NOW
    assert live_families(db, existing) == 0
    assert len(identities(db, existing)) == 1
    assert auth.authenticate(db, email="sam@example.com", password=TEST_PASSWORD) is None


def test_the_address_is_matched_whatever_its_case_and_spaces(db: Session) -> None:
    existing = account(db, confirmed=True)

    signed_in = google_accounts.sign_in_with_google(db, google("  Sam@Example.COM "), NOW)

    assert signed_in.user.id == existing.id
    assert identities(db, existing)[0].email == "sam@example.com"


def test_a_demo_account_is_never_matched(db: Session) -> None:
    visitor = auth.register(db, email=f"visitor-1@{demo.DOMAIN}", password="x" * 20, name=None)
    visitor.is_demo = True
    visitor.email_verified_at = None
    db.flush()

    with pytest.raises(google_accounts.AccountUnavailable):
        google_accounts.sign_in_with_google(db, google(visitor.email), NOW)

    assert identities(db, visitor) == []
    assert visitor.password_hash is not None and visitor.email_verified_at is None


# A password log-in on an account with no password


def test_a_password_log_in_on_a_google_only_account_gets_the_wrong_password_answer(
    client: TestClient, db: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    google_accounts.sign_in_with_google(db, google(), NOW)
    db.commit()
    checks: list[str] = []

    def counted(password: str) -> None:
        checks.append(password)
        burn_password_check(password)

    monkeypatch.setattr("app.services.auth.burn_password_check", counted)

    no_password = client.post(
        "/api/v1/auth/login", json={"email": "sam@example.com", "password": TEST_PASSWORD}
    )
    unknown = client.post(
        "/api/v1/auth/login", json={"email": "nobody@example.com", "password": TEST_PASSWORD}
    )

    assert no_password.status_code == unknown.status_code == 401
    assert no_password.json() == unknown.json()
    assert no_password.json()["error"]["code"] == "invalid_credentials"
    # One Argon2id check each, against the dummy hash, so timing doesn't tell them apart.
    assert checks == [TEST_PASSWORD, TEST_PASSWORD]


# Two sign-ins at the same moment


@pytest.fixture
def address(engine: Engine) -> Iterator[str]:
    """An address nobody has, with whatever account the test makes for it deleted afterwards."""
    email = f"race-{uuid.uuid4().hex[:12]}@example.com"
    yield email
    with Session(engine) as db:
        db.execute(delete(User).where(User.email == email))
        db.commit()


def waiting_on_a_lock(engine: Engine) -> bool:
    with engine.connect() as connection:
        found = connection.scalar(
            text(
                "select count(*) from pg_stat_activity"
                " where datname = current_database() and wait_event_type = 'Lock'"
            )
        )
    return bool(found)


def test_two_new_sign_ins_at_once_make_one_account(engine: Engine, address: str) -> None:
    """Two Google accounts with the same address, the second looking before the first commits:
    it gets a refusal, not a server error and not a second account."""
    first_added = threading.Event()
    results: dict[str, str] = {}

    def sign_in(subject: str) -> None:
        with Session(engine) as db:
            try:
                google_accounts.sign_in_with_google(db, google(address, subject=subject), NOW)
                if subject == "race-a":
                    first_added.set()
                    # Commit only once the second is blocked behind this account's address.
                    deadline = time.monotonic() + 10
                    while not waiting_on_a_lock(engine) and time.monotonic() < deadline:
                        time.sleep(0.02)
                db.commit()
                results[subject] = "signed in"
            except google_accounts.AccountUnavailable:
                results[subject] = "refused"
            except Exception as error:  # the test reports it
                results[subject] = f"error: {error!r}"

    first = threading.Thread(target=sign_in, args=("race-a",))
    second = threading.Thread(target=sign_in, args=("race-b",))
    first.start()
    assert first_added.wait(timeout=10)
    second.start()
    for thread in (first, second):
        thread.join(timeout=30)

    assert results == {"race-a": "signed in", "race-b": "refused"}, results
    with Session(engine) as db:
        assert db.scalar(select(func.count()).where(User.email == address)) == 1
