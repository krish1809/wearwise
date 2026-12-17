"""Signing in from the phone apps (M14): the website's ways in, with the tokens in the response
body and no cookies. Refreshing rotates the token as it does for the website, reuse signs the
phone out, and the rate limits are the website's, in the same buckets."""

from collections.abc import Callable, Iterator
from datetime import UTC, datetime, timedelta
from typing import Any

import pytest
from conftest import CSRF_HEADER, TEST_PASSWORD
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.api import auth as auth_routes
from app.core.security import hash_session_token
from app.models import ErrorEvent, RefreshFamily, RefreshToken
from app.services import auth, rate_limit, tokens

PHONE = {"platform": "android", "model": "Pixel 8", "app_version": "1.4.0"}
APP = "/api/v1/auth/app"


@pytest.fixture
def phone(app: FastAPI) -> Iterator[TestClient]:
    """An app's client: the custom header, and never a cookie."""
    with TestClient(app, headers=CSRF_HEADER) as client:
        yield client


@pytest.fixture
def account(db: Session) -> str:
    auth.register(db, email="sam@example.com", password=TEST_PASSWORD, name=None)
    db.commit()
    return "sam@example.com"


def log_in(phone: TestClient, email: str = "sam@example.com", **device: str) -> dict[str, Any]:
    response = phone.post(
        f"{APP}/login",
        json={"email": email, "password": TEST_PASSWORD, "device": {**PHONE, **device}},
    )
    assert response.status_code == 200, response.text
    body: dict[str, Any] = response.json()
    return body


def as_bearer(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def reuse_events(db: Session) -> int:
    return db.scalar(select(func.count()).where(ErrorEvent.kind == tokens.REUSE_KIND)) or 0


def test_logging_in_returns_tokens_in_the_body_and_no_cookies(
    phone: TestClient, account: str
) -> None:
    response = phone.post(
        f"{APP}/login",
        json={"email": account, "password": TEST_PASSWORD, "device": PHONE},
    )

    assert response.status_code == 200
    assert "set-cookie" not in response.headers
    body = response.json()
    assert body["user"]["email"] == account
    assert body["token_type"] == "bearer"
    assert body["access_expires_in"] == 900
    me = phone.get("/api/v1/auth/me", headers=as_bearer(body["access_token"]))
    assert me.json()["email"] == account


@pytest.mark.parametrize(
    ("email", "password"),
    [("sam@example.com", "not the password"), ("nobody@example.com", TEST_PASSWORD)],
)
def test_a_wrong_password_and_an_unknown_email_get_the_same_answer(
    phone: TestClient, account: str, email: str, password: str
) -> None:
    response = phone.post(
        f"{APP}/login", json={"email": email, "password": password, "device": PHONE}
    )

    assert response.status_code == 401
    assert response.json()["error"] == {
        "code": "invalid_credentials",
        "message": "That email and password don't match an account. Check them and try again.",
    }
    assert "set-cookie" not in response.headers


def test_registering_signs_in_and_a_taken_email_is_409(phone: TestClient) -> None:
    body = {
        "email": "new@example.com",
        "password": TEST_PASSWORD,
        "name": "New",
        "device": {**PHONE, "platform": "ios", "model": "iPhone 15"},
    }

    made = phone.post(f"{APP}/register", json=body)
    again = phone.post(f"{APP}/register", json=body)

    assert made.status_code == 201
    assert made.json()["user"]["email"] == "new@example.com"
    assert "set-cookie" not in made.headers
    assert again.status_code == 409
    assert again.json()["error"]["code"] == "email_taken"


def test_a_weak_password_is_refused_as_on_the_website(phone: TestClient) -> None:
    response = phone.post(
        f"{APP}/register",
        json={"email": "new@example.com", "password": "short", "device": PHONE},
    )

    assert response.status_code == 422


def test_the_demo_signs_a_phone_in_to_a_fresh_demo(phone: TestClient) -> None:
    response = phone.post(f"{APP}/demo", json={"section": "womenswear", "device": PHONE})

    assert response.status_code == 201
    body = response.json()
    assert body["user"]["is_demo"] is True
    assert body["user"]["demo_ends_at"] is not None
    items = phone.get("/api/v1/items", headers=as_bearer(body["access_token"]))
    assert items.status_code == 200


def test_refreshing_replaces_the_refresh_token(phone: TestClient, account: str) -> None:
    signed_in = log_in(phone)

    response = phone.post(f"{APP}/refresh", json={"refresh_token": signed_in["refresh_token"]})

    assert response.status_code == 200
    assert "set-cookie" not in response.headers
    renewed = response.json()
    assert set(renewed) == {"access_token", "refresh_token", "access_expires_in", "token_type"}
    assert renewed["refresh_token"] != signed_in["refresh_token"]
    me = phone.get("/api/v1/auth/me", headers=as_bearer(renewed["access_token"]))
    assert me.status_code == 200


def test_two_refreshes_at_once_get_the_same_successor(phone: TestClient, account: str) -> None:
    """A phone that sends two requests as its token expires gets the same answer to both."""
    token = log_in(phone)["refresh_token"]

    first = phone.post(f"{APP}/refresh", json={"refresh_token": token}).json()
    second = phone.post(f"{APP}/refresh", json={"refresh_token": token}).json()

    assert first["refresh_token"] == second["refresh_token"]


def test_reusing_a_replaced_token_signs_the_phone_out_and_is_recorded(
    phone: TestClient, account: str, db: Session
) -> None:
    stolen = log_in(phone)["refresh_token"]
    newer = phone.post(f"{APP}/refresh", json={"refresh_token": stolen}).json()["refresh_token"]
    db.execute(
        update(RefreshToken)
        .where(RefreshToken.token_hash == hash_session_token(stolen))
        .values(last_used_at=datetime.now(UTC) - timedelta(minutes=1))
    )
    db.commit()

    refused = phone.post(f"{APP}/refresh", json={"refresh_token": stolen})

    assert refused.status_code == 401
    assert refused.json()["error"]["code"] == "refresh_failed"
    assert "set-cookie" not in refused.headers
    assert reuse_events(db) == 1
    # The phone's own, newer token is signed out too.
    assert phone.post(f"{APP}/refresh", json={"refresh_token": newer}).status_code == 401


def test_an_unknown_refresh_token_is_refused_without_an_alarm(
    phone: TestClient, db: Session
) -> None:
    response = phone.post(f"{APP}/refresh", json={"refresh_token": "not-a-token"})

    assert response.status_code == 401
    assert response.json()["error"]["code"] == "refresh_failed"
    assert reuse_events(db) == 0


def test_logging_out_stops_refreshes_and_is_safe_twice(
    phone: TestClient, account: str, db: Session
) -> None:
    signed_in = log_in(phone)
    token = signed_in["refresh_token"]

    first = phone.post(f"{APP}/logout", json={"refresh_token": token})
    second = phone.post(f"{APP}/logout", json={"refresh_token": token})

    assert first.status_code == second.status_code == 204
    assert "set-cookie" not in first.headers
    assert phone.post(f"{APP}/refresh", json={"refresh_token": token}).status_code == 401
    family = db.scalars(select(RefreshFamily)).one()
    assert family.revoked_at is not None


def test_logging_out_an_unknown_token_does_nothing(phone: TestClient, account: str) -> None:
    other = log_in(phone)["refresh_token"]

    response = phone.post(f"{APP}/logout", json={"refresh_token": "not-a-token"})

    assert response.status_code == 204
    assert phone.post(f"{APP}/refresh", json={"refresh_token": other}).status_code == 200


def test_logging_out_signs_out_only_that_phone(phone: TestClient, sam: TestClient) -> None:
    signed_in = log_in(phone)

    phone.post(f"{APP}/logout", json={"refresh_token": signed_in["refresh_token"]})

    # The website, signed in as the same person, stays signed in.
    assert sam.post("/api/v1/auth/refresh").status_code == 204


def test_logging_out_everywhere_needs_the_token_and_signs_out_every_device(
    phone: TestClient, sam: TestClient
) -> None:
    signed_in = log_in(phone)

    refused = phone.post(f"{APP}/logout-all")
    done = phone.post(f"{APP}/logout-all", headers=as_bearer(signed_in["access_token"]))

    assert refused.status_code == 401
    assert done.status_code == 204
    assert "set-cookie" not in done.headers
    refresh = {"refresh_token": signed_in["refresh_token"]}
    assert phone.post(f"{APP}/refresh", json=refresh).status_code == 401
    assert sam.post("/api/v1/auth/refresh").status_code == 401


def test_log_in_attempts_share_the_websites_limit(phone: TestClient, account: str) -> None:
    """Ten tries per address in 15 minutes, counted together on the website and the apps."""
    wrong = {"email": account, "password": "not the password"}
    for _ in range(5):
        assert phone.post("/api/v1/auth/login", json=wrong).status_code == 401
    for _ in range(5):
        response = phone.post(f"{APP}/login", json={**wrong, "device": PHONE})
        assert response.status_code == 401

    blocked = phone.post(f"{APP}/login", json={**wrong, "device": PHONE})

    assert blocked.status_code == 429
    assert blocked.json()["error"]["code"] == "rate_limited"
    assert "retry-after" in blocked.headers


@pytest.mark.parametrize(
    ("limit", "path", "body"),
    [
        (
            "REGISTER_PER_IP",
            "register",
            lambda n: {"email": f"new{n}@example.com", "password": TEST_PASSWORD},
        ),
        ("DEMO_PER_IP", "demo", lambda n: {}),
    ],
)
def test_registering_and_demos_share_the_websites_limit(
    phone: TestClient,
    monkeypatch: pytest.MonkeyPatch,
    limit: str,
    path: str,
    body: Callable[[int], dict[str, str]],
) -> None:
    """Counted per IP across the website and the apps; two a window here, to keep it quick."""
    monkeypatch.setattr(auth_routes, limit, rate_limit.Limit(attempts=2, window=timedelta(hours=1)))
    assert phone.post(f"/api/v1/auth/{path}", json=body(1)).status_code == 201
    assert phone.post(f"{APP}/{path}", json={**body(2), "device": PHONE}).status_code == 201

    blocked = phone.post(f"{APP}/{path}", json={**body(3), "device": PHONE})

    assert blocked.status_code == 429
    assert blocked.json()["error"]["code"] == "rate_limited"


def test_logging_out_with_a_replaced_token_signs_the_phone_out(
    phone: TestClient, account: str
) -> None:
    """Any token the phone was given will do, so a phone that missed a refresh's answer can
    still log out."""
    old = log_in(phone)["refresh_token"]
    newer = phone.post(f"{APP}/refresh", json={"refresh_token": old}).json()["refresh_token"]

    assert phone.post(f"{APP}/logout", json={"refresh_token": old}).status_code == 204
    assert phone.post(f"{APP}/refresh", json={"refresh_token": newer}).status_code == 401


def test_the_phone_is_named_in_the_device_list_and_marked_current(
    phone: TestClient, sam: TestClient
) -> None:
    signed_in = log_in(phone)

    devices = phone.get("/api/v1/auth/devices", headers=as_bearer(signed_in["access_token"]))

    by_label = {device["label"]: device for device in devices.json()}
    assert by_label["WearWise 1.4.0 on Pixel 8 (Android)"]["current"] is True
    assert [d["current"] for d in devices.json()].count(True) == 1


def test_odd_characters_in_the_device_are_cleaned(
    phone: TestClient, account: str, db: Session
) -> None:
    log_in(phone, model="  Galaxy‮\x00  S24\n", app_version="1.4.0\t", platform="ios")

    family = db.scalars(select(RefreshFamily)).one()
    assert family.device_label == "WearWise 1.4.0 on Galaxy S24 (iOS)"


@pytest.mark.parametrize(
    "device",
    [
        {**PHONE, "platform": "windows"},
        {**PHONE, "model": "x" * 61},
        {**PHONE, "app_version": "1" * 21},
        {**PHONE, "model": "\x00‮"},
        {**PHONE, "extra": "field"},
        {"platform": "android", "model": "Pixel 8"},
    ],
)
def test_a_device_that_doesnt_fit_is_refused(
    phone: TestClient, account: str, device: dict[str, str]
) -> None:
    response = phone.post(
        f"{APP}/login", json={"email": account, "password": TEST_PASSWORD, "device": device}
    )

    assert response.status_code == 422


def test_the_app_routes_need_the_custom_header(app: FastAPI, account: str) -> None:
    """Another site's page can't post a log-in form here: it can't add the header."""
    with TestClient(app) as bare:
        response = bare.post(
            f"{APP}/login", json={"email": account, "password": TEST_PASSWORD, "device": PHONE}
        )

    assert response.status_code == 403
    assert response.json()["error"]["code"] == "missing_header"
