"""The access token in an `Authorization: Bearer` header, as the phone apps send it (M14). The
header, when there is one, is the only thing read: a broken header is refused, never passed over
for a cookie, and errors on header requests never touch cookies. Every route accepting it is
checked by the route audit (test_route_audit.py)."""

from collections.abc import Iterator
from datetime import UTC, datetime, timedelta

import jwt
import pytest
from conftest import CSRF_HEADER
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session
from wardrobe_support import add_item

from app.core import tokens
from app.models.user import User

ACCESS_COOKIE = "wearwise_access"


def bearer(app: FastAPI, token: str) -> TestClient:
    """A client like the apps: the token in a header, and no cookies."""
    return TestClient(app, headers={**CSRF_HEADER, "Authorization": f"Bearer {token}"})


@pytest.fixture
def sam_token(sam: TestClient) -> str:
    return sam.cookies[ACCESS_COOKIE]


@pytest.fixture
def app_client(app: FastAPI, sam_token: str) -> Iterator[TestClient]:
    with bearer(app, sam_token) as client:
        yield client


def test_the_token_in_a_header_signs_the_request_in(app_client: TestClient) -> None:
    response = app_client.get("/api/v1/auth/me")

    assert response.status_code == 200
    assert response.json()["email"] == "sam@example.com"
    assert "set-cookie" not in response.headers


def test_an_expired_token_in_a_header_is_told_to_renew_without_cookies(
    app: FastAPI, sam_token: str
) -> None:
    claims = tokens.verify_access_token(sam_token)
    past = datetime.now(UTC) - timedelta(hours=1)
    expired = tokens.issue_access_token(claims.user_id, claims.family_id, past, past)

    with bearer(app, expired) as client:
        response = client.get("/api/v1/auth/me")

    assert response.status_code == 401
    assert response.json()["error"]["code"] == "token_expired"
    assert "set-cookie" not in response.headers


def test_a_token_signed_by_another_key_is_refused_without_cookies(
    app: FastAPI, sam_token: str
) -> None:
    header = jwt.get_unverified_header(sam_token)
    payload = jwt.decode(sam_token, options={"verify_signature": False})
    forged = jwt.encode(
        payload, Ed25519PrivateKey.generate(), algorithm="EdDSA", headers={"kid": header["kid"]}
    )

    with bearer(app, forged) as client:
        response = client.get("/api/v1/auth/me")

    assert response.status_code == 401
    assert response.json()["error"]["code"] == "token_invalid"
    assert "set-cookie" not in response.headers


@pytest.mark.parametrize(
    "value", ["Bearer", "Bearer ", "Basic c2FtOnNlY3JldA==", "", "Token abc", "bearer-abc"]
)
def test_a_broken_header_is_refused_even_with_a_good_cookie(sam: TestClient, value: str) -> None:
    """The header wins: a client that sends one means it, so the cookie isn't a fallback."""
    response = sam.get("/api/v1/auth/me", headers={"Authorization": value})

    assert response.status_code == 401
    assert response.json()["error"]["code"] == "token_invalid"
    assert "set-cookie" not in response.headers


def test_the_scheme_name_is_not_case_sensitive(sam: TestClient, sam_token: str) -> None:
    """RFC 9110: auth schemes are case-insensitive."""
    response = sam.get("/api/v1/auth/me", headers={"Authorization": f"bearer {sam_token}"})

    assert response.status_code == 200


def test_a_good_header_is_used_and_a_bad_cookie_ignored(app: FastAPI, sam_token: str) -> None:
    with bearer(app, sam_token) as client:
        client.cookies.set(ACCESS_COOKIE, "not-a-token", domain="testserver.local", path="/")
        response = client.get("/api/v1/auth/me")

    assert response.status_code == 200
    assert "set-cookie" not in response.headers


def test_a_bad_cookie_without_a_header_still_signs_the_browser_out(sam: TestClient) -> None:
    sam.cookies.delete(ACCESS_COOKIE)
    sam.cookies.set(ACCESS_COOKIE, "not-a-token", domain="testserver.local", path="/")

    response = sam.get("/api/v1/auth/me")

    assert response.json()["error"]["code"] == "token_invalid"
    assert any(ACCESS_COOKIE in value for value in response.headers.get_list("set-cookie"))


def test_a_deleted_account_with_a_header_is_refused_without_cookies(
    app_client: TestClient, sam_token: str, db: Session
) -> None:
    db.delete(db.get(User, tokens.verify_access_token(sam_token).user_id))
    db.commit()

    response = app_client.get("/api/v1/auth/me")

    assert response.status_code == 401
    assert response.json()["error"]["code"] == "not_authenticated"
    assert "set-cookie" not in response.headers


def test_another_persons_token_gets_404_for_your_item(
    app: FastAPI, sam: TestClient, ana: TestClient
) -> None:
    item = add_item(sam, "chinos", "navy")

    with bearer(app, ana.cookies[ACCESS_COOKIE]) as client:
        seen = client.get(f"/api/v1/items/{item['id']}")
        deleted = client.delete(f"/api/v1/items/{item['id']}")

    assert seen.status_code == 404
    assert deleted.status_code == 404
    assert sam.get(f"/api/v1/items/{item['id']}").status_code == 200
