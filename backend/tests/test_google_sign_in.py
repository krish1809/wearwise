"""Signing in with Google through the API (M13): the start and callback routes, every way the
callback refuses, where it sends the person, the cookies it sets, and the development sign-in.

The browser here sends no custom header, as a real one doesn't on a page visit."""

import io
import json
import time
import urllib.error
from collections.abc import Iterator
from datetime import UTC, datetime, timedelta
from email.message import Message
from typing import Any
from urllib.parse import parse_qs, urlsplit

import httpx2
import jwt
import pytest
from conftest import CSRF_HEADER, TEST_PASSWORD, replace_cookie
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.adapters.google_oidc import (
    FakeGoogle,
    Google,
    GoogleTokenInvalid,
    GoogleUnavailable,
    get_google,
)
from app.core.config import ConfigError, get_settings, load_settings
from app.core.tokens import issue_access_token, issue_flow_token
from app.models import AuthIdentity, User
from app.services import auth, demo, tokens

START = "/api/v1/auth/google/start"
CALLBACK = "/api/v1/auth/google/callback"
# The cookies' names outside production.
FLOW_COOKIE = "wearwise_oauth"
ACCESS_COOKIE = "wearwise_access"
REFRESH_COOKIE = "wearwise_refresh"


def site(path: str) -> str:
    return get_settings().app_url.rstrip("/") + path


@pytest.fixture
def browser(app: FastAPI) -> Iterator[TestClient]:
    with TestClient(app) as client:
        yield client


def start(browser: TestClient, next_path: str | None = None) -> str:
    """Press "Continue with Google": returns the state Google will send back."""
    response = browser.get(
        START, params={"next": next_path} if next_path else None, follow_redirects=False
    )
    assert response.status_code == 303, response.text
    return parse_qs(urlsplit(response.headers["location"]).query)["state"][0]


def come_back(browser: TestClient, **params: str) -> httpx2.Response:
    """Google sending the browser back to the callback."""
    return browser.get(CALLBACK, params=params, follow_redirects=False)


def sign_in(browser: TestClient, next_path: str | None = None) -> httpx2.Response:
    state = start(browser, next_path)
    return come_back(browser, state=state, code="code-from-google")


def refused_with(response: httpx2.Response) -> str:
    """The error the login page is sent, after checking the flow cookie was cleared."""
    assert response.status_code == 303
    location = urlsplit(response.headers["location"])
    assert f"{location.scheme}://{location.netloc}{location.path}" == site("/login")
    assert FLOW_COOKIE not in response.cookies or response.cookies[FLOW_COOKIE] == ""
    assert any(
        header.startswith(f'{FLOW_COOKIE}=""; ') or header.startswith(f"{FLOW_COOKIE}=; ")
        for header in response.headers.get_list("set-cookie")
    )
    return parse_qs(location.query)["error"][0]


def cookie_flags(response: httpx2.Response) -> dict[str, set[str]]:
    """Each Set-Cookie's attributes, without its value or its date."""
    found = {}
    for header in response.headers.get_list("set-cookie"):
        name, _, rest = header.partition("=")
        found[name] = {
            part.strip().lower()
            for part in rest.split(";")[1:]
            if not part.strip().lower().startswith("expires=")
        }
    return found


def accounts(db: Session) -> int:
    return db.scalar(select(func.count()).select_from(User)) or 0


def confirmed_account(db: Session, *, onboarded: bool = True) -> User:
    user = auth.register(db, email="sam@example.com", password=TEST_PASSWORD, name=None)
    user.email_verified_at = datetime.now(UTC)
    if onboarded:
        user.onboarding_completed_at = datetime.now(UTC)
    db.commit()
    return user


# The ways in that work here


def test_providers_say_which_ways_to_sign_in_work(app: FastAPI, client: TestClient) -> None:
    assert client.get("/api/v1/auth/providers").json() == {
        "password": True,
        "google": True,
        "dev_login": False,
    }

    app.dependency_overrides[get_google] = lambda: None

    assert client.get("/api/v1/auth/providers").json()["google"] is False


def test_google_sign_in_is_off_without_both_settings(monkeypatch: pytest.MonkeyPatch) -> None:
    get_google.cache_clear()
    settings = get_settings().model_copy(
        update={"google_client_id": "id.apps.googleusercontent.com", "google_client_secret": None}
    )
    monkeypatch.setattr("app.adapters.google_oidc.get_settings", lambda: settings)
    try:
        assert get_google() is None
    finally:
        get_google.cache_clear()


# Starting


def test_start_sends_the_browser_to_google_with_pkce_and_a_signed_flow_cookie(
    browser: TestClient, google: FakeGoogle
) -> None:
    response = browser.get(START, params={"next": "/wardrobe"}, follow_redirects=False)

    assert response.status_code == 303
    location = urlsplit(response.headers["location"])
    assert f"{location.scheme}://{location.netloc}{location.path}" == (
        "https://accounts.google.com/o/oauth2/v2/auth"
    )
    query = {name: values[0] for name, values in parse_qs(location.query).items()}
    assert query["client_id"] == google.client_id
    assert query["response_type"] == "code"
    assert query["scope"] == "openid email profile"
    # From APP_URL, never from the request's host.
    assert query["redirect_uri"] == site(CALLBACK)
    assert query["code_challenge_method"] == "S256"
    assert query["prompt"] == "select_account"
    assert len(query["state"]) >= 43 and len(query["nonce"]) >= 43
    assert len(query["code_challenge"]) == 43 and query["code_challenge"] != query["state"]
    assert cookie_flags(response)[FLOW_COOKIE] == {
        "httponly",
        "max-age=600",
        "path=/",
        "samesite=lax",
    }


def test_start_when_google_isnt_set_up_says_its_unavailable(
    app: FastAPI, browser: TestClient
) -> None:
    app.dependency_overrides[get_google] = lambda: None

    response = browser.get(START, follow_redirects=False)

    assert refused_with(response) == "google_unavailable"


# Signing in


def test_a_new_google_account_gets_an_account_and_goes_to_onboarding(
    browser: TestClient, db: Session
) -> None:
    response = sign_in(browser, "/wardrobe")

    assert response.status_code == 303
    assert response.headers["location"] == site("/onboarding")
    me = browser.get("/api/v1/auth/me").json()
    assert (me["email"], me["name"], me["onboarding_completed"]) == (
        "sam@example.com",
        "Sam Lee",
        False,
    )
    identity = db.scalars(select(AuthIdentity)).one()
    assert (identity.provider, identity.subject) == ("google", "google-sub-1")
    # The flow is over: its cookie is gone.
    assert FLOW_COOKIE not in browser.cookies


def test_google_sets_the_same_cookies_as_a_password_log_in(
    app: FastAPI, browser: TestClient, db: Session
) -> None:
    confirmed_account(db)
    with TestClient(app, headers=CSRF_HEADER) as other:
        password = other.post(
            "/api/v1/auth/login", json={"email": "sam@example.com", "password": TEST_PASSWORD}
        )

    with_google = sign_in(browser)

    by_password, by_google = cookie_flags(password), cookie_flags(with_google)
    for name in (ACCESS_COOKIE, REFRESH_COOKIE):
        assert by_google[name] == by_password[name]
    assert browser.get("/api/v1/auth/me").status_code == 200


def test_an_existing_confirmed_account_is_linked_and_goes_where_it_was_headed(
    browser: TestClient, db: Session
) -> None:
    user = confirmed_account(db)

    response = sign_in(browser, "/wardrobe?view=grid")

    assert response.headers["location"] == site("/wardrobe?view=grid")
    assert browser.get("/api/v1/auth/me").json()["id"] == str(user.id)
    assert accounts(db) == 1


def test_signing_in_again_goes_home_or_back_to_onboarding(browser: TestClient, db: Session) -> None:
    user = confirmed_account(db, onboarded=False)

    assert sign_in(browser).headers["location"] == site("/onboarding")
    user.onboarding_completed_at = datetime.now(UTC)
    db.commit()
    assert sign_in(browser).headers["location"] == site("/home")


def test_an_account_never_confirmed_loses_its_password_and_its_devices(
    app: FastAPI, browser: TestClient, db: Session
) -> None:
    """Someone registered the address first. Once its owner signs in with Google, the
    squatter's password and devices stop working."""
    with TestClient(app, headers=CSRF_HEADER) as squatter:
        squatter.post(
            "/api/v1/auth/register", json={"email": "sam@example.com", "password": TEST_PASSWORD}
        )

        response = sign_in(browser)

        assert response.headers["location"] == site("/settings?notice=password-removed")
        assert squatter.post("/api/v1/auth/refresh").status_code == 401
        again = squatter.post(
            "/api/v1/auth/login", json={"email": "sam@example.com", "password": TEST_PASSWORD}
        )
        assert again.status_code == 401
    assert browser.get("/api/v1/auth/me").status_code == 200


# Refused


def test_a_missing_or_wrong_state_is_refused(browser: TestClient, db: Session) -> None:
    state = start(browser)

    assert refused_with(come_back(browser, code="code-from-google")) == "google_state"
    state = start(browser)
    assert refused_with(come_back(browser, state="not-" + state, code="code-from-google")) == (
        "google_state"
    )
    state = start(browser)
    assert refused_with(come_back(browser, state=state)) == "google_state"
    assert accounts(db) == 0


def test_a_flow_cookie_thats_missing_changed_or_too_old_is_refused(
    browser: TestClient, google: FakeGoogle, db: Session
) -> None:
    # No cookie: another browser, or the callback opened twice.
    state = start(browser)
    browser.cookies.delete(FLOW_COOKIE)
    assert refused_with(come_back(browser, state=state, code="code-from-google")) == (
        "google_state"
    )

    # Changed.
    state = start(browser)
    value = browser.cookies[FLOW_COOKIE]
    replace_cookie(browser, FLOW_COOKIE, value[:-4] + ("AAAA" if value[-4:] != "AAAA" else "BBBB"))
    assert refused_with(come_back(browser, state=state, code="code-from-google")) == (
        "google_state"
    )

    # More than 10 minutes old, though otherwise right.
    old = datetime.now(UTC) - timedelta(minutes=11)
    stale = issue_flow_token(
        {"state": "s" * 43, "nonce": google.nonce or "", "verifier": "v" * 64, "next": ""},
        audience=site(CALLBACK),
        now=old,
        seconds=600,
    )
    replace_cookie(browser, FLOW_COOKIE, stale)
    assert refused_with(come_back(browser, state="s" * 43, code="code-from-google")) == (
        "google_state"
    )

    # An access token isn't a flow cookie.
    user = confirmed_account(db)
    replace_cookie(
        browser,
        FLOW_COOKIE,
        issue_access_token(user.id, user.id, datetime.now(UTC), datetime.now(UTC)),
    )
    assert refused_with(come_back(browser, state=state, code="code-from-google")) == (
        "google_state"
    )


def test_a_flow_cookie_isnt_an_access_token(app: FastAPI, browser: TestClient, db: Session) -> None:
    confirmed_account(db)
    start(browser)

    replace_cookie(browser, ACCESS_COOKIE, browser.cookies[FLOW_COOKIE])

    response = browser.get("/api/v1/auth/me")
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "token_invalid"


@pytest.mark.parametrize(
    "claims",
    [
        {"nonce": "another sign-in's nonce"},
        {"aud": "someone-else.apps.googleusercontent.com"},
        {"iss": "https://accounts.example.com"},
        # Ended more than 30 seconds ago.
        {"exp": int(time.time()) - 60, "iat": int(time.time()) - 3660},
        {"sub": None},
    ],
    ids=["nonce", "aud", "iss", "exp", "no sub"],
)
def test_an_id_token_that_fails_a_check_is_refused(
    browser: TestClient, google: FakeGoogle, db: Session, claims: dict[str, object]
) -> None:
    google.claims = claims

    assert refused_with(sign_in(browser)) == "google_unavailable"
    assert accounts(db) == 0


def test_an_id_token_signed_by_someone_else_is_refused(
    browser: TestClient, google: FakeGoogle, db: Session
) -> None:
    google.signing_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)

    assert refused_with(sign_in(browser)) == "google_unavailable"
    assert accounts(db) == 0


def test_an_address_google_hasnt_verified_is_refused(
    browser: TestClient, google: FakeGoogle, db: Session
) -> None:
    google.claims = {"email_verified": False}

    assert refused_with(sign_in(browser)) == "google_email_unverified"
    assert accounts(db) == 0


def test_cancelling_on_googles_page_says_so(browser: TestClient) -> None:
    state = start(browser)

    response = come_back(browser, state=state, error="access_denied")

    assert refused_with(response) == "google_cancelled"
    assert FLOW_COOKIE not in browser.cookies


def test_google_being_down_says_its_unavailable(browser: TestClient, google: FakeGoogle) -> None:
    google.fail = True

    assert refused_with(sign_in(browser)) == "google_unavailable"


def test_a_code_from_another_flow_is_refused(browser: TestClient, google: FakeGoogle) -> None:
    """PKCE: a code only works with the verifier of the browser that asked for it."""
    state = start(browser)
    google.challenge = "a-challenge-from-another-browser"

    assert refused_with(come_back(browser, state=state, code="code-from-google")) == (
        "google_unavailable"
    )


def test_a_demo_address_is_never_linked(
    browser: TestClient, google: FakeGoogle, db: Session
) -> None:
    visitor, _ = demo.start_demo(db, "menswear")
    db.commit()
    google.claims = {"email": visitor.email}

    assert refused_with(sign_in(browser)) == "google_account"
    assert db.scalar(select(func.count()).select_from(AuthIdentity)) == 0


@pytest.mark.parametrize(
    "next_path",
    [
        "//evil.example",
        "https://evil.example",
        "/\\evil.example",
        "/\t/evil.example",
        "javascript:alert(1)",
        "evil.example",
    ],
)
def test_next_cant_leave_the_site(browser: TestClient, db: Session, next_path: str) -> None:
    confirmed_account(db)

    response = sign_in(browser, next_path)

    assert response.headers["location"] == site("/home")


def test_callbacks_count_against_the_log_in_limit(browser: TestClient) -> None:
    for _ in range(30):
        assert refused_with(come_back(browser)) == "google_state"

    assert refused_with(come_back(browser)) == "google_rate_limited"


# The development sign-in


def test_dev_login_is_404_while_its_off(client: TestClient) -> None:
    response = client.post("/api/v1/auth/dev-login", json={"email": "sam@example.com"})

    assert response.status_code == 404


def test_dev_login_signs_in_as_any_address_making_the_account(
    app: FastAPI, client: TestClient, db: Session
) -> None:
    settings = get_settings().model_copy(update={"dev_login_enabled": True})
    app.dependency_overrides[get_settings] = lambda: settings

    first = client.post("/api/v1/auth/dev-login", json={"email": " Sam@Example.com "})
    second = client.post("/api/v1/auth/dev-login", json={"email": "sam@example.com"})

    assert first.status_code == second.status_code == 200
    assert first.json()["id"] == second.json()["id"]
    assert first.json()["email"] == "sam@example.com"
    assert client.get("/api/v1/auth/me").status_code == 200
    assert client.get("/api/v1/auth/providers").json()["dev_login"] is True
    user = db.scalars(select(User)).one()
    assert user.password_hash is None
    assert tokens.devices(db, user.id, datetime.now(UTC))


def test_production_wont_start_with_dev_login_on(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("DATABASE_URL", "postgresql://u:p@localhost/db")
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("STORAGE_BACKEND", "s3")
    for name in (
        "S3_ENDPOINT_URL",
        "S3_REGION",
        "S3_BUCKET",
        "S3_ACCESS_KEY_ID",
        "S3_SECRET_ACCESS_KEY",
    ):
        monkeypatch.setenv(name, "x")
    monkeypatch.setenv("DEV_LOGIN_ENABLED", "true")

    with pytest.raises(ConfigError, match="DEV_LOGIN_ENABLED isn't allowed in production"):
        load_settings(env_file=None)


# The real adapter, without the network


class Answer(io.BytesIO):
    def __enter__(self) -> Answer:
        return self

    def __exit__(self, *args: object) -> None:
        return None


def google_answers(monkeypatch: pytest.MonkeyPatch, answer: object) -> list[Any]:
    """Make urlopen give this answer, a dict (as JSON) or an exception, and keep the request."""
    asked: list[Any] = []

    def urlopen(request: Any, timeout: float) -> Answer:
        asked.append((request, timeout))
        if isinstance(answer, Exception):
            raise answer
        return Answer(json.dumps(answer).encode())

    monkeypatch.setattr("urllib.request.urlopen", urlopen)
    return asked


def test_the_code_is_exchanged_with_the_verifier_and_secret_in_the_body(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    asked = google_answers(monkeypatch, {"id_token": "a.b.c", "access_token": "unused"})

    found = Google("id.apps.googleusercontent.com", "the-secret").exchange_code(
        "the-code", "the-verifier", "http://localhost:3000/api/v1/auth/google/callback"
    )

    assert found == "a.b.c"
    [(request, timeout)] = asked
    assert (request.full_url, request.get_method(), timeout) == (
        "https://oauth2.googleapis.com/token",
        "POST",
        10,
    )
    assert {name: values[0] for name, values in parse_qs(request.data.decode()).items()} == {
        "grant_type": "authorization_code",
        "code": "the-code",
        "code_verifier": "the-verifier",
        "redirect_uri": "http://localhost:3000/api/v1/auth/google/callback",
        "client_id": "id.apps.googleusercontent.com",
        "client_secret": "the-secret",
    }


@pytest.mark.parametrize(
    "answer",
    [
        urllib.error.HTTPError(
            "https://oauth2.googleapis.com/token",
            400,
            "Bad Request",
            Message(),
            io.BytesIO(b'{"error": "invalid_grant"}'),
        ),
        urllib.error.URLError("timed out"),
        TimeoutError(),
        {"access_token": "but no ID token"},
    ],
    ids=["refused", "unreachable", "timeout", "no id token"],
)
def test_a_failed_exchange_is_google_unavailable(
    monkeypatch: pytest.MonkeyPatch, answer: object
) -> None:
    google_answers(monkeypatch, answer)

    with pytest.raises(GoogleUnavailable) as raised:
        Google("id", "the-secret").exchange_code("code", "verifier", "http://x/cb")

    assert "the-secret" not in str(raised.value)


def test_googles_keys_unreachable_is_unavailable_and_an_unknown_key_is_invalid(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    google = Google("id", "secret")
    problems: list[Exception] = [
        jwt.PyJWKClientConnectionError("Fail to fetch data from the url"),
        jwt.PyJWKClientError('Unable to find a signing key that matches: "kid"'),
    ]

    def get_signing_key_from_jwt(token: str) -> Any:
        raise problems.pop(0)

    monkeypatch.setattr(google._keys, "get_signing_key_from_jwt", get_signing_key_from_jwt)

    with pytest.raises(GoogleUnavailable):
        google.verify_id_token("a.b.c", "nonce")
    with pytest.raises(GoogleTokenInvalid):
        google.verify_id_token("a.b.c", "nonce")
