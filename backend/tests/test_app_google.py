"""Signing in with Google from a phone app (M14, D71): the system browser visits the same start
and callback routes with `client=app`, the callback hands the app a one-time code instead of
cookies, and the app swaps the code, with its PKCE verifier, for tokens."""

import secrets
from collections.abc import Iterator
from datetime import UTC, datetime, timedelta
from urllib.parse import parse_qs, urlsplit

import httpx2
import pytest
from conftest import CSRF_HEADER, TEST_PASSWORD
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.adapters.google_oidc import FakeGoogle, pkce_challenge
from app.core.config import ConfigError, Settings, get_settings, load_settings
from app.core.tokens import verify_flow_token
from app.models import AppSignInCode, User
from app.services import app_sign_in_codes, auth
from app.services.housekeeping import tidy

START = "/api/v1/auth/google/start"
CALLBACK = "/api/v1/auth/google/callback"
EXCHANGE = "/api/v1/auth/app/google/exchange"
RETURN = "wearwise://auth/google"
FLOW_COOKIE = "wearwise_oauth"
DEVICE = {"platform": "android", "model": "Pixel 8", "app_version": "0.1.0"}


def new_verifier() -> str:
    return secrets.token_urlsafe(48)


@pytest.fixture
def browser(app: FastAPI) -> Iterator[TestClient]:
    """The phone's system browser: it keeps cookies between visits, and sends no custom
    header, as on any page visit."""
    with TestClient(app) as client:
        yield client


@pytest.fixture
def phone(app: FastAPI) -> Iterator[TestClient]:
    """The app itself: the custom header, and no cookies ever kept."""
    with TestClient(app, headers=CSRF_HEADER, cookies=None) as client:
        yield client


def start(browser: TestClient, verifier: str, app_return: str = RETURN) -> httpx2.Response:
    return browser.get(
        START,
        params={"client": "app", "return": app_return, "challenge": pkce_challenge(verifier)},
        follow_redirects=False,
    )


def google_sign_in(browser: TestClient, verifier: str, **params: str) -> httpx2.Response:
    """The browser's part: start, then Google sending it back. Returns the callback's answer."""
    response = start(browser, verifier)
    assert response.status_code == 303, response.text
    state = parse_qs(urlsplit(response.headers["location"]).query)["state"][0]
    return browser.get(
        CALLBACK,
        params={"state": state, "code": "code-from-google"} | params,
        follow_redirects=False,
    )


def back_in_app(response: httpx2.Response) -> dict[str, str]:
    """What the browser hands the app: the query on the return address. Checks that no sign-in
    cookie was set and the flow's cookie was cleared."""
    assert response.status_code == 303
    location = urlsplit(response.headers["location"])
    assert f"{location.scheme}://{location.netloc}{location.path}" == RETURN
    set_cookies = response.headers.get_list("set-cookie")
    assert not [c for c in set_cookies if not c.startswith(f"{FLOW_COOKIE}=")]
    assert any(c.startswith((f'{FLOW_COOKIE}=""; ', f"{FLOW_COOKIE}=; ")) for c in set_cookies)
    return {name: values[0] for name, values in parse_qs(location.query).items()}


def exchange(phone: TestClient, code: str, verifier: str) -> httpx2.Response:
    return phone.post(EXCHANGE, json={"code": code, "verifier": verifier, "device": DEVICE})


def signed_in_code(browser: TestClient, verifier: str) -> str:
    return back_in_app(google_sign_in(browser, verifier))["code"]


def refused(response: httpx2.Response) -> None:
    assert response.status_code == 401, response.text
    assert response.json()["error"]["code"] == "google_code_invalid"
    assert "set-cookie" not in response.headers


# Starting


def test_an_app_start_goes_to_google_with_its_own_flow(
    browser: TestClient, google: FakeGoogle
) -> None:
    verifier = new_verifier()

    response = start(browser, verifier)

    assert response.status_code == 303
    assert response.headers["location"].startswith("https://accounts.google.com/")
    # Google gets the API's own PKCE challenge; the app's stays in the flow for the exchange.
    assert google.challenge != pkce_challenge(verifier)
    flow = verify_flow_token(
        browser.cookies[FLOW_COOKIE],
        get_settings().app_url.rstrip("/") + CALLBACK,
        ["client", "return", "challenge", "next"],
    )
    assert flow == {
        "client": "app",
        "return": RETURN,
        "challenge": pkce_challenge(verifier),
        "next": "",
    }


@pytest.mark.parametrize(
    "app_return",
    [
        "",
        "https://evil.example/auth/google",
        "wearwise://elsewhere",
        "wearwise://auth/google?next=x",
        "wearwise://auth/google/",
        "evil://auth/google",
        "exp://evil.example/--/elsewhere",
    ],
)
def test_a_return_address_off_the_list_is_refused_before_google(
    browser: TestClient, google: FakeGoogle, app_return: str
) -> None:
    response = start(browser, new_verifier(), app_return)

    assert response.status_code == 400
    assert response.json()["error"]["code"] == "app_return_invalid"
    assert google.challenge is None
    assert FLOW_COOKIE not in browser.cookies


def test_expo_go_may_return_only_outside_production(app: FastAPI, browser: TestClient) -> None:
    expo_go = "exp://192.168.1.20:8081/--/auth/google"

    assert start(browser, new_verifier(), expo_go).status_code == 303

    settings = get_settings().model_copy(update={"app_env": "production"})
    app.dependency_overrides[get_settings] = lambda: settings
    response = start(browser, new_verifier(), expo_go)
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "app_return_invalid"
    # The app's own address still works in production.
    assert start(browser, new_verifier()).status_code == 303


EXPO_PROJECT = "exp://u.expo.dev/204c998c-6875-4eb8-9229-c69135eafe11"


def in_production(app: FastAPI) -> None:
    """Production, with the list of addresses the code ships with."""
    shipped = Settings.model_fields["app_return_urls"].default
    settings = get_settings().model_copy(
        update={"app_env": "production", "app_return_urls": shipped}
    )
    app.dependency_overrides[get_settings] = lambda: settings


def test_wearwise_published_for_expo_go_gets_its_code_in_production(
    app: FastAPI, browser: TestClient, google: FakeGoogle
) -> None:
    in_production(app)
    address = f"{EXPO_PROJECT}/--/auth/google"

    assert start(browser, new_verifier(), address).status_code == 303


@pytest.mark.parametrize(
    "other",
    [
        # Someone else's project on the same server would run their code, and be handed ours.
        "exp://u.expo.dev/00000000-0000-4000-8000-000000000000/--/auth/google",
        "exp://u.expo.dev/--/auth/google",
        f"{EXPO_PROJECT}x/--/auth/google",
        f"{EXPO_PROJECT}/../other/--/auth/google",
        f"{EXPO_PROJECT}/--/auth/google/",
        f"{EXPO_PROJECT}/--/elsewhere",
        f"{EXPO_PROJECT}/group/1/--/auth/google",
        f"{EXPO_PROJECT}/--/auth/google?channel-name=other",
        f"{EXPO_PROJECT}.evil.example/--/auth/google",
        EXPO_PROJECT.replace("u.expo.dev", "u.expo.dev.evil.example") + "/--/auth/google",
        EXPO_PROJECT.replace("exp://", "exp://u.expo.dev@evil.example/") + "/--/auth/google",
        EXPO_PROJECT.replace("exp://", "https://") + "/--/auth/google",
    ],
)
def test_no_other_expo_address_gets_the_code_in_production(
    app: FastAPI, browser: TestClient, google: FakeGoogle, other: str
) -> None:
    in_production(app)

    response = start(browser, new_verifier(), other)

    assert response.status_code == 400
    assert response.json()["error"]["code"] == "app_return_invalid"


@pytest.mark.parametrize(
    "expo_go",
    [
        "exp://attacker.example/--/auth/google",
        "exp://attacker.example:8081/--/auth/google",
        "exp://8.8.8.8:8081/--/auth/google",
        "exp://0.0.0.0:8081/--/auth/google",
    ],
)
def test_expo_go_must_load_from_this_machine_or_the_local_network(
    browser: TestClient, expo_go: str
) -> None:
    """Another host would serve its own bundle in Expo Go, and that bundle would get the code."""
    response = start(browser, new_verifier(), expo_go)

    assert response.status_code == 400


@pytest.mark.parametrize(
    "expo_go",
    [
        "exp://localhost:8081/--/auth/google",
        "exp://127.0.0.1:8081/--/auth/google",
        "exp://10.0.2.2:8081/--/auth/google",
        "exp://172.20.1.5/--/auth/google",
    ],
)
def test_expo_go_on_the_local_network_works(browser: TestClient, expo_go: str) -> None:
    assert start(browser, new_verifier(), expo_go).status_code == 303


@pytest.mark.parametrize(
    "entry", ["wearwise://auth/google?x=1", "wearwise://auth/google#x", "auth/google"]
)
def test_an_allowed_address_that_cant_take_the_code_stops_the_start(
    monkeypatch: pytest.MonkeyPatch, entry: str
) -> None:
    monkeypatch.setenv("DATABASE_URL", "postgresql://u:p@localhost/db")
    monkeypatch.setenv("APP_RETURN_URLS", f"wearwise://auth/google,{entry}")

    with pytest.raises(ConfigError, match="APP_RETURN_URLS"):
        load_settings(env_file=None)


def test_an_empty_list_turns_google_off_for_the_apps(app: FastAPI, browser: TestClient) -> None:
    settings = get_settings().model_copy(update={"app_return_urls": ""})
    app.dependency_overrides[get_settings] = lambda: settings

    assert start(browser, new_verifier()).status_code == 400
    # The website's flow is untouched.
    assert browser.get(START, follow_redirects=False).status_code == 303


@pytest.mark.parametrize(
    "challenge",
    [None, "", "short", "a" * 42, "a" * 44, "a" * 42 + "=", "a" * 42 + "+"],
)
def test_a_bad_challenge_is_refused_before_google(
    browser: TestClient, google: FakeGoogle, challenge: str | None
) -> None:
    params = {"client": "app", "return": RETURN}
    if challenge is not None:
        params["challenge"] = challenge

    response = browser.get(START, params=params, follow_redirects=False)

    assert response.status_code in {400, 422}
    assert google.challenge is None


def test_google_switched_off_sends_the_app_its_error(app: FastAPI, browser: TestClient) -> None:
    from app.adapters.google_oidc import get_google

    app.dependency_overrides[get_google] = lambda: None

    assert back_in_app(start(browser, new_verifier())) == {"error": "google_unavailable"}


# The callback


def test_the_callback_hands_the_app_a_code_and_sets_no_cookies(
    browser: TestClient, db: Session
) -> None:
    query = back_in_app(google_sign_in(browser, new_verifier()))

    assert set(query) == {"code"} and len(query["code"]) >= 43
    assert "wearwise_access" not in browser.cookies
    assert "wearwise_refresh" not in browser.cookies
    row = db.scalars(select(AppSignInCode)).one()
    assert row.code_hash != query["code"] and row.used_at is None


@pytest.mark.parametrize(
    ("google_error", "expected"),
    [("access_denied", "google_cancelled"), ("server_error", "google_unavailable")],
)
def test_problems_at_google_go_back_to_the_app(
    browser: TestClient, google_error: str, expected: str
) -> None:
    response = google_sign_in(browser, new_verifier(), error=google_error)

    assert back_in_app(response) == {"error": expected}


def test_a_wrong_state_goes_back_to_the_app(browser: TestClient) -> None:
    assert back_in_app(google_sign_in(browser, new_verifier(), state="not-the-state")) == {
        "error": "google_state"
    }


def test_google_being_down_goes_back_to_the_app(browser: TestClient, google: FakeGoogle) -> None:
    google.fail = True

    assert back_in_app(google_sign_in(browser, new_verifier())) == {"error": "google_unavailable"}


def test_without_the_flow_cookie_the_callback_cant_reach_an_app(browser: TestClient) -> None:
    """Only a flow the API signed names an app; without it the browser goes to the website."""
    start(browser, new_verifier())
    browser.cookies.clear()

    response = browser.get(CALLBACK, params={"state": "x", "code": "y"}, follow_redirects=False)

    assert response.headers["location"].endswith("/login?error=google_state")


# The exchange


def test_the_code_and_verifier_give_tokens_once(
    browser: TestClient, phone: TestClient, app: FastAPI
) -> None:
    verifier = new_verifier()
    code = signed_in_code(browser, verifier)

    response = exchange(phone, code, verifier)

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["token_type"] == "bearer"
    assert body["user"]["email"] == "sam@example.com"
    assert (body["new_account"], body["password_removed"]) == (True, False)
    assert "set-cookie" not in response.headers
    with TestClient(app, headers=CSRF_HEADER) as fresh:
        me = fresh.get(
            "/api/v1/auth/me", headers={"Authorization": f"Bearer {body['access_token']}"}
        )
        assert me.status_code == 200 and me.json()["email"] == "sam@example.com"
        devices = fresh.get(
            "/api/v1/auth/devices", headers={"Authorization": f"Bearer {body['access_token']}"}
        ).json()
        assert [d["label"] for d in devices if d["current"]] == [
            "WearWise 0.1.0 on Pixel 8 (Android)"
        ]

    refused(exchange(phone, code, verifier))


def test_a_wrong_verifier_is_refused_and_uses_the_code_up(
    browser: TestClient, phone: TestClient
) -> None:
    verifier = new_verifier()
    code = signed_in_code(browser, verifier)

    refused(exchange(phone, code, new_verifier()))
    refused(exchange(phone, code, verifier))


def test_an_unknown_or_expired_code_gets_the_same_answer(
    browser: TestClient, phone: TestClient, db: Session
) -> None:
    refused(exchange(phone, secrets.token_urlsafe(32), new_verifier()))

    verifier = new_verifier()
    user = auth.register(db, email="kim@example.com", password=TEST_PASSWORD, name=None)
    code = app_sign_in_codes.issue(
        db,
        user,
        pkce_challenge(verifier),
        new_account=False,
        password_removed=False,
        now=datetime.now(UTC) - timedelta(seconds=61),
    )
    db.commit()

    refused(exchange(phone, code, verifier))


def test_a_code_gives_only_its_own_persons_tokens(
    browser: TestClient, phone: TestClient, db: Session
) -> None:
    """Two people's codes: each verifier works only with its own code, so neither can be
    swapped for the other's account."""
    sam_verifier, kim_verifier = new_verifier(), new_verifier()
    sam_code = signed_in_code(browser, sam_verifier)
    kim = auth.register(db, email="kim@example.com", password=TEST_PASSWORD, name=None)
    kim_code = app_sign_in_codes.issue(
        db,
        kim,
        pkce_challenge(kim_verifier),
        new_account=False,
        password_removed=False,
        now=datetime.now(UTC),
    )
    db.commit()

    refused(exchange(phone, sam_code, kim_verifier))
    kims = exchange(phone, kim_code, kim_verifier)
    assert kims.status_code == 200
    assert kims.json()["user"]["email"] == "kim@example.com"


@pytest.mark.parametrize(
    "body",
    [
        {"code": "x", "verifier": "short", "device": DEVICE},
        {"code": "x", "verifier": "a" * 129, "device": DEVICE},
        {"code": "x", "verifier": "a" * 42 + "+", "device": DEVICE},
        {"code": "", "verifier": "a" * 43, "device": DEVICE},
        {"code": "x", "verifier": "a" * 43},
    ],
)
def test_a_malformed_exchange_is_refused(phone: TestClient, body: dict[str, object]) -> None:
    assert phone.post(EXCHANGE, json=body).status_code == 422


def test_the_exchange_needs_the_custom_header(app: FastAPI) -> None:
    with TestClient(app) as no_header:
        response = no_header.post(
            EXCHANGE, json={"code": "x", "verifier": "a" * 43, "device": DEVICE}
        )
    assert response.status_code == 403


# What the app is told


def test_an_existing_confirmed_account_is_not_new(
    browser: TestClient, phone: TestClient, db: Session
) -> None:
    user = auth.register(db, email="sam@example.com", password=TEST_PASSWORD, name=None)
    user.email_verified_at = datetime.now(UTC)
    db.commit()
    verifier = new_verifier()

    body = exchange(phone, signed_in_code(browser, verifier), verifier).json()

    assert (body["new_account"], body["password_removed"]) == (False, False)
    assert db.scalar(select(func.count()).select_from(User)) == 1


def test_linking_that_removed_a_password_says_so(
    browser: TestClient, phone: TestClient, db: Session
) -> None:
    auth.register(db, email="sam@example.com", password=TEST_PASSWORD, name=None)
    db.commit()
    verifier = new_verifier()

    body = exchange(phone, signed_in_code(browser, verifier), verifier).json()

    assert (body["new_account"], body["password_removed"]) == (False, True)


def test_deleting_the_account_removes_its_codes(
    browser: TestClient, phone: TestClient, db: Session
) -> None:
    verifier = new_verifier()
    signed_in = exchange(phone, signed_in_code(browser, verifier), verifier).json()
    assert db.scalar(select(func.count()).select_from(AppSignInCode)) == 1

    deleted = phone.post(
        "/api/v1/account/delete",
        json={"confirm_email": "sam@example.com"},
        headers={"Authorization": f"Bearer {signed_in['access_token']}"},
    )

    assert deleted.status_code == 204
    db.expire_all()
    assert db.scalar(select(func.count()).select_from(AppSignInCode)) == 0


# Tidying


def test_housekeeping_removes_codes_after_a_day(db: Session) -> None:
    user = auth.register(db, email="kim@example.com", password=TEST_PASSWORD, name=None)
    now = datetime.now(UTC)
    for _ in range(2):
        app_sign_in_codes.issue(
            db, user, "a" * 43, new_account=False, password_removed=False, now=now
        )
    db.flush()
    old = db.scalars(select(AppSignInCode)).first()
    assert old is not None
    old.created_at = now - timedelta(days=1, minutes=1)
    db.commit()

    counts, _ = tidy(db, now)

    assert counts["app sign-in codes"] == 1
    assert db.scalar(select(func.count()).select_from(AppSignInCode)) == 1
