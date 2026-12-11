from datetime import UTC, datetime, timedelta

from conftest import replace_cookie
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.security import hash_session_token
from app.core.tokens import issue_access_token
from app.models import RefreshFamily, RefreshToken
from app.services import auth

# The cookies' names outside production (app/api/auth_cookies.py).
ACCESS_COOKIE = "wearwise_access"
REFRESH_COOKIE = "wearwise_refresh"

PASSWORD = "correct horse battery staple"
CSRF_HEADER = {"X-Requested-With": "test"}


def make_user(db: Session, email: str = "sam@example.com", password: str = PASSWORD) -> None:
    """Create an account directly, without going through the sign-up form's password rules."""
    auth.register(db, email=email, password=password, name="Sam Lee")
    db.commit()


def log_in(client: TestClient, email: str = "sam@example.com", password: str = PASSWORD) -> None:
    response = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200, response.text


# Registering


def test_register_creates_an_account_and_logs_in(client: TestClient) -> None:
    response = client.post(
        "/api/v1/auth/register",
        json={"email": "  Sam@Example.COM ", "password": PASSWORD, "name": " Sam Lee "},
    )

    assert response.status_code == 201
    assert response.json()["email"] == "sam@example.com"
    assert response.json()["name"] == "Sam Lee"
    assert client.get("/api/v1/auth/me").json()["email"] == "sam@example.com"


def test_register_with_a_taken_email_says_so(client: TestClient, db: Session) -> None:
    make_user(db)

    response = client.post(
        "/api/v1/auth/register", json={"email": "SAM@example.com", "password": PASSWORD}
    )

    assert response.status_code == 409
    assert response.json()["error"]["code"] == "email_taken"
    assert "email" in response.json()["error"]["fields"]


def test_register_rejects_a_password_the_policy_rejects(client: TestClient) -> None:
    response = client.post(
        "/api/v1/auth/register", json={"email": "sam@example.com", "password": "short"}
    )

    assert response.status_code == 422
    assert response.json()["error"]["fields"]["password"]


def test_register_rejects_a_malformed_email(client: TestClient) -> None:
    response = client.post(
        "/api/v1/auth/register", json={"email": "not-an-email", "password": PASSWORD}
    )

    assert response.status_code == 422
    assert response.json()["error"]["fields"]["email"] == (
        "Enter an email address like sam@example.com."
    )


# Logging in and out


def test_login_with_the_right_password_starts_a_session(client: TestClient, db: Session) -> None:
    make_user(db)

    log_in(client, email="  SAM@example.com")

    assert client.cookies.get(ACCESS_COOKIE) and client.cookies.get(REFRESH_COOKIE)
    assert client.get("/api/v1/auth/me").json()["name"] == "Sam Lee"


def test_wrong_password_and_unknown_email_get_the_same_answer(
    client: TestClient, db: Session
) -> None:
    make_user(db)

    wrong_password = client.post(
        "/api/v1/auth/login", json={"email": "sam@example.com", "password": "not it at all"}
    )
    unknown_email = client.post(
        "/api/v1/auth/login", json={"email": "nobody@example.com", "password": PASSWORD}
    )

    assert wrong_password.status_code == unknown_email.status_code == 401
    assert wrong_password.json() == unknown_email.json()
    assert wrong_password.json()["error"]["code"] == "invalid_credentials"


def test_logout_ends_the_session(client: TestClient, db: Session) -> None:
    make_user(db)
    log_in(client)
    token = client.cookies.get(REFRESH_COOKIE)

    assert client.post("/api/v1/auth/logout").status_code == 204

    # The cookies are gone, and the refresh token no longer works if it's kept.
    assert client.cookies.get(ACCESS_COOKIE) is None
    client.cookies.set(REFRESH_COOKIE, token or "")
    response = client.post("/api/v1/auth/refresh")
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "refresh_failed"


# Sessions


def test_a_protected_route_rejects_an_anonymous_request(client: TestClient) -> None:
    response = client.get("/api/v1/auth/me")

    assert response.status_code == 401
    assert response.json()["error"]["code"] == "not_authenticated"


def test_an_expired_access_token_is_renewed_with_the_refresh_token(
    client: TestClient, db: Session
) -> None:
    make_user(db)
    log_in(client)
    family = db.scalars(select(RefreshFamily)).one()
    past = datetime.now(UTC) - timedelta(minutes=20)
    replace_cookie(
        client,
        ACCESS_COOKIE,
        issue_access_token(family.user_id, family.id, family.created_at, past),
    )

    expired = client.get("/api/v1/auth/me")
    renewed = client.post("/api/v1/auth/refresh")

    assert expired.status_code == 401
    assert expired.json()["error"]["code"] == "token_expired"
    assert renewed.status_code == 204
    assert client.get("/api/v1/auth/me").json()["email"] == "sam@example.com"


def test_an_expired_refresh_token_is_refused(client: TestClient, db: Session) -> None:
    make_user(db)
    log_in(client)
    db.execute(update(RefreshToken).values(expires_at=datetime.now(UTC) - timedelta(minutes=1)))
    db.commit()

    response = client.post("/api/v1/auth/refresh")

    assert response.status_code == 401
    assert response.json()["error"]["message"] == "Log in again to continue."
    # Both cookies are removed too, so the website stops treating the person as signed in.
    cleared = response.headers.get_list("set-cookie")
    assert {value.split("=")[0] for value in cleared} >= {ACCESS_COOKIE, REFRESH_COOKIE}
    assert all("Max-Age=0" in value for value in cleared)


def test_only_a_hash_of_the_refresh_token_is_stored(client: TestClient, db: Session) -> None:
    make_user(db)
    log_in(client)
    token = client.cookies.get(REFRESH_COOKIE) or ""

    stored = db.scalars(select(RefreshToken.token_hash)).all()

    assert stored == [hash_session_token(token)]
    assert token not in stored


def test_each_session_belongs_to_its_own_user(app: FastAPI, db: Session) -> None:
    make_user(db, email="sam@example.com")
    make_user(db, email="ana@example.com")

    with (
        TestClient(app, headers=CSRF_HEADER) as sam,
        TestClient(app, headers=CSRF_HEADER) as ana,
    ):
        log_in(sam, email="sam@example.com")
        log_in(ana, email="ana@example.com")

        assert sam.get("/api/v1/auth/me").json()["email"] == "sam@example.com"
        assert ana.get("/api/v1/auth/me").json()["email"] == "ana@example.com"


# Protection


def test_too_many_login_attempts_are_refused(client: TestClient, db: Session) -> None:
    make_user(db)
    for _ in range(10):
        client.post("/api/v1/auth/login", json={"email": "sam@example.com", "password": "wrong"})

    response = client.post(
        "/api/v1/auth/login", json={"email": "sam@example.com", "password": PASSWORD}
    )

    assert response.status_code == 429
    assert response.json()["error"]["code"] == "rate_limited"
    assert int(response.headers["Retry-After"]) > 0


def test_a_state_changing_request_without_the_custom_header_is_refused(app: FastAPI) -> None:
    with TestClient(app) as bare:
        response = bare.post(
            "/api/v1/auth/login", json={"email": "sam@example.com", "password": PASSWORD}
        )

    assert response.status_code == 403
    assert response.json()["error"]["code"] == "missing_header"
