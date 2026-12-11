"""Access tokens (M13): Ed25519-signed JWTs that last 15 minutes. Only tokens this API signed,
for this site, with every claim, are accepted; a key rotation keeps old tokens working until
they expire; and production won't start without its signing key."""

import base64
import hashlib
import hmac
import json
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

import jwt
import pytest
from conftest import replace_cookie
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey, Ed25519PublicKey
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import tokens
from app.core.config import ConfigError, get_settings
from app.core.tokens import Keys, TokenExpired, TokenInvalid
from app.models import RefreshFamily

USER = uuid.UUID("0190a000-0000-7000-8000-000000000001")
FAMILY = uuid.UUID("0190a000-0000-7000-8000-000000000002")


def private_setting(key: Ed25519PrivateKey) -> str:
    pem = key.private_bytes(
        serialization.Encoding.PEM,
        serialization.PrivateFormat.PKCS8,
        serialization.NoEncryption(),
    )
    return base64.b64encode(pem).decode()


def public_pem(key: Ed25519PrivateKey) -> bytes:
    return key.public_key().public_bytes(
        serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo
    )


def use(monkeypatch: pytest.MonkeyPatch, keys: Keys) -> Keys:
    monkeypatch.setattr(tokens, "get_keys", lambda: keys)
    return keys


@pytest.fixture
def key() -> Ed25519PrivateKey:
    return Ed25519PrivateKey.generate()


@pytest.fixture
def keys(monkeypatch: pytest.MonkeyPatch, key: Ed25519PrivateKey) -> Keys:
    return use(monkeypatch, tokens.load_keys(private_setting(key), "", production=False))


def b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def part(data: dict[str, Any]) -> str:
    return b64(json.dumps(data).encode())


def claims(**changes: Any) -> dict[str, Any]:
    now = int(datetime.now(UTC).timestamp())
    app = get_settings().app_url
    found: dict[str, Any] = {
        "sub": str(USER),
        "iat": now,
        "exp": now + 900,
        "iss": app,
        "aud": app,
        "jti": "a-random-id",
        "fid": str(FAMILY),
        "auth_time": now,
    }
    found.update(changes)
    return found


def test_a_token_says_who_which_device_and_when_they_signed_in(keys: Keys) -> None:
    signed_in = datetime(2026, 12, 11, 9, 30, tzinfo=UTC)
    token = tokens.issue_access_token(USER, FAMILY, signed_in, datetime.now(UTC))

    found = tokens.verify_access_token(token)

    assert (found.user_id, found.family_id, found.auth_time) == (USER, FAMILY, signed_in)
    assert jwt.get_unverified_header(token) == {"alg": "EdDSA", "kid": keys.kid, "typ": "JWT"}
    assert found.expires_at - datetime.now(UTC) <= timedelta(seconds=900)


def test_a_token_works_until_30_seconds_past_its_end(keys: Keys) -> None:
    def ended_ago(seconds: int) -> str:
        issued = datetime.now(UTC) - timedelta(seconds=900 + seconds)
        return tokens.issue_access_token(USER, FAMILY, issued, issued)

    assert tokens.verify_access_token(ended_ago(29)).user_id == USER
    with pytest.raises(TokenExpired):
        tokens.verify_access_token(ended_ago(31))


def forged(kind: str, key: Ed25519PrivateKey, kid: str) -> str:
    if kind == "signed by another key":
        return jwt.encode(
            claims(), Ed25519PrivateKey.generate(), algorithm="EdDSA", headers={"kid": kid}
        )
    if kind == "alg none":
        return f"{part({'alg': 'none', 'typ': 'JWT', 'kid': kid})}.{part(claims())}."
    if kind == "HS256 signed with the public key":
        signing_input = f"{part({'alg': 'HS256', 'typ': 'JWT', 'kid': kid})}.{part(claims())}"
        mac = hmac.new(public_pem(key), signing_input.encode(), hashlib.sha256).digest()
        return f"{signing_input}.{b64(mac)}"
    if kind == "a changed payload":
        header, _, signature = jwt.encode(
            claims(), key, algorithm="EdDSA", headers={"kid": kid}
        ).split(".")
        return f"{header}.{part(claims(sub=str(uuid.uuid4())))}.{signature}"
    if kind == "another site's issuer":
        return jwt.encode(
            claims(iss="https://evil.example"), key, algorithm="EdDSA", headers={"kid": kid}
        )
    if kind == "another site's audience":
        return jwt.encode(
            claims(aud="https://evil.example"), key, algorithm="EdDSA", headers={"kid": kid}
        )
    if kind == "an unknown kid":
        return jwt.encode(claims(), key, algorithm="EdDSA", headers={"kid": "not-ours"})
    if kind == "no kid":
        return jwt.encode(claims(), key, algorithm="EdDSA")
    if kind == "a user id that isn't one":
        return jwt.encode(claims(sub="sam"), key, algorithm="EdDSA", headers={"kid": kid})
    return "not.a.token"


@pytest.mark.parametrize(
    "kind",
    [
        "signed by another key",
        "alg none",
        "HS256 signed with the public key",
        "a changed payload",
        "another site's issuer",
        "another site's audience",
        "an unknown kid",
        "no kid",
        "a user id that isn't one",
        "not a token",
    ],
)
def test_a_token_this_api_didnt_sign_for_this_site_is_refused(
    kind: str, key: Ed25519PrivateKey, keys: Keys
) -> None:
    with pytest.raises(TokenInvalid):
        tokens.verify_access_token(forged(kind, key, keys.kid))


@pytest.mark.parametrize("missing", tokens.CLAIMS)
def test_a_token_missing_any_claim_is_refused(
    missing: str, key: Ed25519PrivateKey, keys: Keys
) -> None:
    payload = claims()
    del payload[missing]
    token = jwt.encode(payload, key, algorithm="EdDSA", headers={"kid": keys.kid})

    with pytest.raises(TokenInvalid):
        tokens.verify_access_token(token)


def test_during_a_rotation_old_tokens_still_verify_and_new_ones_use_the_new_key(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    old, new = Ed25519PrivateKey.generate(), Ed25519PrivateKey.generate()
    use(monkeypatch, tokens.load_keys(private_setting(old), "", production=False))
    before = tokens.issue_access_token(USER, FAMILY, datetime.now(UTC), datetime.now(UTC))

    old_public = base64.b64encode(public_pem(old)).decode()
    rotating = use(monkeypatch, tokens.load_keys(private_setting(new), old_public, False))
    after = tokens.issue_access_token(USER, FAMILY, datetime.now(UTC), datetime.now(UTC))

    assert tokens.verify_access_token(before).user_id == USER
    assert (
        jwt.get_unverified_header(after)["kid"] == rotating.kid == tokens.key_id(new.public_key())
    )
    assert rotating.kid != tokens.key_id(old.public_key())
    # Once JWT_PREVIOUS_KEYS is removed, 30 days later, the old key's tokens stop working.
    use(monkeypatch, tokens.load_keys(private_setting(new), "", production=False))
    with pytest.raises(TokenInvalid):
        tokens.verify_access_token(before)
    assert tokens.verify_access_token(after).user_id == USER


def test_after_a_rotation_an_old_keys_expired_token_is_renewed_not_signed_out(
    monkeypatch: pytest.MonkeyPatch, db: Session, sam: TestClient
) -> None:
    # A browser left idle keeps its access cookie, signed by the old key, for up to 30 days.
    family = db.scalars(select(RefreshFamily)).one()
    old, new = Ed25519PrivateKey.generate(), Ed25519PrivateKey.generate()
    use(monkeypatch, tokens.load_keys(private_setting(old), "", production=False))
    past = datetime.now(UTC) - timedelta(hours=2)
    stale = tokens.issue_access_token(family.user_id, family.id, family.created_at, past)
    old_public = base64.b64encode(public_pem(old)).decode()
    rotated = use(monkeypatch, tokens.load_keys(private_setting(new), old_public, False))
    replace_cookie(sam, "wearwise_access", stale)

    expired = sam.get("/api/v1/auth/me")
    renewed = sam.post("/api/v1/auth/refresh")

    # The old key's public half, still in JWT_PREVIOUS_KEYS, tells it's expired, not forged.
    assert expired.json()["error"]["code"] == "token_expired"
    assert renewed.status_code == 204
    assert sam.get("/api/v1/auth/me").status_code == 200
    fresh = sam.cookies.get("wearwise_access") or ""
    assert jwt.get_unverified_header(fresh)["kid"] == rotated.kid


def test_production_wont_start_without_a_signing_key(monkeypatch: pytest.MonkeyPatch) -> None:
    from app import main

    production = get_settings().model_copy(
        update={"app_env": "production", "storage_backend": "s3", "jwt_signing_key": None}
    )
    monkeypatch.setattr(main, "get_settings", lambda: production)
    monkeypatch.setattr(tokens, "get_settings", lambda: production)
    tokens.get_keys.cache_clear()
    try:
        with pytest.raises(ConfigError, match="JWT_SIGNING_KEY"):
            main.create_app()
    finally:
        tokens.get_keys.cache_clear()


@pytest.mark.parametrize("value", ["not base64 at all!", base64.b64encode(b"not a key").decode()])
def test_a_broken_signing_key_stops_startup_without_showing_it(value: str) -> None:
    with pytest.raises(ConfigError, match="JWT_SIGNING_KEY") as raised:
        tokens.load_keys(value, "", production=True)

    assert value not in str(raised.value)


def test_a_previous_key_must_be_a_public_ed25519_key(key: Ed25519PrivateKey) -> None:
    with pytest.raises(ConfigError, match="JWT_PREVIOUS_KEYS"):
        tokens.load_keys(private_setting(key), private_setting(key), production=False)


def test_the_key_id_is_the_rfc_7638_thumbprint() -> None:
    # RFC 8037, appendix A.3: the example Ed25519 key and its thumbprint.
    raw = base64.urlsafe_b64decode("11qYAYKxCrfVS_7TyWQHOg7hcvPapiMlrwIaaPcHURo=")

    assert (
        tokens.key_id(Ed25519PublicKey.from_public_bytes(raw))
        == "kPrK_qmxVWaYVA9wwBF6Iuo3vVzz7TxHCTwXBygrS4k"
    )
