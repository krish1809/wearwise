"""Sign-in methods in Settings (M13): adding a password to a Google-only account within 10
minutes of signing in, disconnecting Google only when a password is there, and a reset email
setting a password on a Google-only account."""

import re
from datetime import UTC, datetime, timedelta

import pytest
from conftest import CSRF_HEADER, replace_cookie
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.adapters.email import FakeEmail
from app.adapters.google_oidc import GoogleAccount
from app.models import User
from app.services import auth, demo, google_accounts, tokens

NEW_PASSWORD = "a much longer passphrase"


def signed_in(app: FastAPI, db: Session, user: User, at: datetime) -> TestClient:
    """A browser that signed in as `user` at `at`."""
    issued = tokens.issue_tokens(db, user, "Chrome on Android", at)
    db.commit()
    client = TestClient(app, headers=CSRF_HEADER)
    replace_cookie(client, "wearwise_access", issued.access_token)
    return client


def google_only(db: Session, email: str = "sam@example.com") -> User:
    account = GoogleAccount(subject=f"sub-{email}", email=email, email_verified=True, name=None)
    user = google_accounts.sign_in_with_google(db, account, datetime.now(UTC)).user
    db.commit()
    return user


@pytest.fixture
def just_now() -> datetime:
    return datetime.now(UTC) - timedelta(minutes=1)


def test_a_google_only_account_shows_its_methods(
    app: FastAPI, db: Session, just_now: datetime
) -> None:
    sam = signed_in(app, db, google_only(db), just_now)

    found = sam.get("/api/v1/auth/methods").json()

    assert found["password"] is False
    assert found["google"] == {"email": "sam@example.com"}
    assert found["add_password_until"] is not None


def test_a_password_can_be_added_soon_after_signing_in(
    app: FastAPI, db: Session, outbox: FakeEmail, just_now: datetime, client: TestClient
) -> None:
    sam = signed_in(app, db, google_only(db), just_now)

    response = sam.post("/api/v1/auth/password", json={"password": NEW_PASSWORD})

    assert response.status_code == 204
    assert sam.get("/api/v1/auth/methods").json()["password"] is True
    logged_in = client.post(
        "/api/v1/auth/login", json={"email": "sam@example.com", "password": NEW_PASSWORD}
    )
    assert logged_in.status_code == 200
    assert [email.subject for email in outbox.sent] == ["Your WearWise password was changed"]


def test_adding_a_password_later_needs_a_fresh_sign_in(app: FastAPI, db: Session) -> None:
    sam = signed_in(app, db, google_only(db), datetime.now(UTC) - timedelta(minutes=11))

    response = sam.post("/api/v1/auth/password", json={"password": NEW_PASSWORD})

    assert response.status_code == 403
    assert response.json()["error"]["code"] == "reauth_required"
    assert sam.get("/api/v1/auth/methods").json()["add_password_until"] is None


def test_a_password_isnt_added_over_an_existing_one(sam: TestClient) -> None:
    response = sam.post("/api/v1/auth/password", json={"password": NEW_PASSWORD})

    assert response.status_code == 409
    assert response.json()["error"]["code"] == "password_exists"


def test_the_password_policy_applies(app: FastAPI, db: Session, just_now: datetime) -> None:
    sam = signed_in(app, db, google_only(db), just_now)

    assert sam.post("/api/v1/auth/password", json={"password": "short"}).status_code == 422


def test_google_cant_be_disconnected_without_a_password(
    app: FastAPI, db: Session, just_now: datetime
) -> None:
    sam = signed_in(app, db, google_only(db), just_now)

    response = sam.delete("/api/v1/auth/google")

    assert response.status_code == 409
    assert response.json()["error"]["code"] == "last_sign_in_method"
    assert sam.get("/api/v1/auth/methods").json()["google"] is not None


def test_google_can_be_disconnected_once_there_is_a_password(
    app: FastAPI, db: Session, just_now: datetime
) -> None:
    sam = signed_in(app, db, google_only(db), just_now)
    sam.post("/api/v1/auth/password", json={"password": NEW_PASSWORD})

    assert sam.delete("/api/v1/auth/google").status_code == 204
    assert sam.get("/api/v1/auth/methods").json()["google"] is None
    assert sam.delete("/api/v1/auth/google").status_code == 404


def test_a_reset_email_sets_a_password_on_a_google_only_account(
    client: TestClient, db: Session, outbox: FakeEmail
) -> None:
    google_only(db)

    client.post("/api/v1/auth/password-reset", json={"email": "sam@example.com"})
    [letter] = outbox.sent
    token = re.search(r"#token=([\w-]+)", letter.text)
    assert token
    confirmed = client.post(
        "/api/v1/auth/password-reset/confirm",
        json={"token": token.group(1), "password": NEW_PASSWORD},
    )

    assert confirmed.status_code == 204
    assert auth.authenticate(db, email="sam@example.com", password=NEW_PASSWORD) is not None


def test_demo_accounts_cant_add_a_password_or_disconnect(
    app: FastAPI, db: Session, just_now: datetime
) -> None:
    visitor, _ = demo.start_demo(db, "menswear")
    db.commit()
    browser = signed_in(app, db, visitor, just_now)

    assert browser.post("/api/v1/auth/password", json={"password": NEW_PASSWORD}).status_code == 409
    assert browser.delete("/api/v1/auth/google").status_code == 404


def test_each_account_sees_only_its_own_methods(
    app: FastAPI, db: Session, just_now: datetime, ana: TestClient
) -> None:
    signed_in(app, db, google_only(db), just_now)

    found = ana.get("/api/v1/auth/methods").json()

    assert found == {
        "password": True,
        "google": None,
        "add_password_until": None,
        "email_confirmed": False,
    }
    assert ana.delete("/api/v1/auth/google").status_code == 404


def test_a_squatter_cant_add_a_password_back_after_the_owner_links_google(
    app: FastAPI, db: Session, just_now: datetime
) -> None:
    """Someone registered the owner's address and stays signed in. When the owner signs in with
    Google, the squatter's password and devices go; their access token still works for a few
    minutes, but it can't add a password."""
    squatter = auth.register(db, email="sam@example.com", password="squatter's password", name=None)
    db.commit()
    browser = signed_in(app, db, squatter, just_now)
    account = GoogleAccount(
        subject="owner", email="sam@example.com", email_verified=True, name=None
    )
    google_accounts.sign_in_with_google(db, account, datetime.now(UTC))
    db.commit()

    assert browser.get("/api/v1/auth/methods").json()["add_password_until"] is None
    response = browser.post("/api/v1/auth/password", json={"password": NEW_PASSWORD})

    assert response.status_code == 403
    assert response.json()["error"]["code"] == "reauth_required"
    assert auth.authenticate(db, email="sam@example.com", password=NEW_PASSWORD) is None
