"""Access tokens (M13): short-lived JWTs signed with Ed25519, so only the API, which holds the
private key, can make them, and anything with the public key can check them. Plain functions,
with no FastAPI and no cookies, so the website and a future native app share them.

A token says who (`sub`), which signed-in device (`fid`, its refresh family), when the person
actually signed in (`auth_time`), and when it ends (`exp`, 15 minutes by default). The header's
`kid` is the public key's RFC 7638 thumbprint, so there's no key id to set or mistype. During a
rotation, the old public keys (JWT_PREVIOUS_KEYS) still verify the tokens they signed.
"""

import base64
import binascii
import hashlib
import json
import secrets
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime
from functools import lru_cache

import jwt
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey, Ed25519PublicKey

from app.core.config import ConfigError, get_settings

ALGORITHM = "EdDSA"
# Clocks differ a little between machines.
LEEWAY_SECONDS = 30
# Every token carries all of these; one without any of them is refused.
CLAIMS = ["sub", "iat", "exp", "iss", "aud", "jti", "fid", "auth_time"]


class TokenExpired(Exception):
    """A token this API made whose time is up: the browser gets a new one."""


class TokenInvalid(Exception):
    """Not a token this API made for this site, or one that was changed."""


@dataclass(frozen=True)
class AccessClaims:
    user_id: uuid.UUID
    family_id: uuid.UUID
    auth_time: datetime
    expires_at: datetime


@dataclass(frozen=True)
class Keys:
    signing: Ed25519PrivateKey
    kid: str
    # Every key that may verify, by kid: the current one and any previous ones.
    verifying: dict[str, Ed25519PublicKey]


def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def key_id(public: Ed25519PublicKey) -> str:
    """The key's RFC 7638 thumbprint: the SHA-256 of its JWK's required members, in order."""
    raw = public.public_bytes(serialization.Encoding.Raw, serialization.PublicFormat.Raw)
    jwk = json.dumps(
        {"crv": "Ed25519", "kty": "OKP", "x": _b64url(raw)}, separators=(",", ":"), sort_keys=True
    )
    return _b64url(hashlib.sha256(jwk.encode()).digest())


def _pem(value: str, name: str) -> bytes:
    try:
        return base64.b64decode(value.strip(), validate=True)
    except binascii.Error as error:
        raise ConfigError(f"{name} isn't base64-encoded PEM text.") from error


def _private_key(value: str) -> Ed25519PrivateKey:
    # The messages never include the value: it's a secret.
    try:
        key = serialization.load_pem_private_key(_pem(value, "JWT_SIGNING_KEY"), password=None)
    except (ValueError, TypeError) as error:
        raise ConfigError("JWT_SIGNING_KEY isn't a PEM private key.") from error
    if not isinstance(key, Ed25519PrivateKey):
        raise ConfigError("JWT_SIGNING_KEY must be an Ed25519 key.")
    return key


def _public_key(value: str) -> Ed25519PublicKey:
    try:
        key = serialization.load_pem_public_key(_pem(value, "JWT_PREVIOUS_KEYS"))
    except (ValueError, TypeError) as error:
        raise ConfigError("JWT_PREVIOUS_KEYS has an entry that isn't a PEM public key.") from error
    if not isinstance(key, Ed25519PublicKey):
        raise ConfigError("JWT_PREVIOUS_KEYS must hold Ed25519 public keys.")
    return key


def load_keys(signing_key: str | None, previous_keys: str, production: bool) -> Keys:
    """The keys from the settings. Without a signing key, production stops; anywhere else a new
    key is made, so tokens last only as long as the process."""
    if signing_key:
        signing = _private_key(signing_key)
    elif production:
        raise ConfigError(
            "Can't start: JWT_SIGNING_KEY (missing). In production, set the variable in the "
            "host's dashboard."
        )
    else:
        signing = Ed25519PrivateKey.generate()
    current = signing.public_key()
    kid = key_id(current)
    verifying = {kid: current}
    for value in previous_keys.split(","):
        if value.strip():
            public = _public_key(value)
            verifying.setdefault(key_id(public), public)
    return Keys(signing=signing, kid=kid, verifying=verifying)


@lru_cache
def get_keys() -> Keys:
    settings = get_settings()
    return load_keys(settings.jwt_signing_key, settings.jwt_previous_keys, settings.is_production)


def issue_access_token(
    user_id: uuid.UUID, family_id: uuid.UUID, auth_time: datetime, now: datetime
) -> str:
    settings = get_settings()
    keys = get_keys()
    issued = int(now.timestamp())
    claims = {
        "sub": str(user_id),
        "iat": issued,
        "exp": issued + settings.access_token_seconds,
        "iss": settings.app_url,
        "aud": settings.app_url,
        "jti": secrets.token_urlsafe(16),
        "fid": str(family_id),
        "auth_time": int(auth_time.timestamp()),
    }
    return jwt.encode(claims, keys.signing, algorithm=ALGORITHM, headers={"kid": keys.kid})


def verify_access_token(token: str, *, allow_expired: bool = False) -> AccessClaims:
    """The token's claims, if this API signed it for this site and its time isn't up (with 30
    seconds' grace for clocks). Raises TokenExpired or TokenInvalid. PyJWT checks the time
    against the clock itself. `allow_expired` skips only the time check, for logging out."""
    settings = get_settings()
    keys = get_keys()
    try:
        kid = jwt.get_unverified_header(token).get("kid")
        key = keys.verifying.get(kid) if isinstance(kid, str) else None
        if key is None:
            raise TokenInvalid
        # The algorithm is fixed here, never taken from the token, so "none" and HS256 signed
        # with the public key are both refused.
        claims = jwt.decode(
            token,
            key,
            algorithms=[ALGORITHM],
            audience=settings.app_url,
            issuer=settings.app_url,
            leeway=LEEWAY_SECONDS,
            options={"require": CLAIMS, "verify_exp": not allow_expired},
        )
        return AccessClaims(
            user_id=uuid.UUID(claims["sub"]),
            family_id=uuid.UUID(claims["fid"]),
            auth_time=datetime.fromtimestamp(claims["auth_time"], UTC),
            expires_at=datetime.fromtimestamp(claims["exp"], UTC),
        )
    except jwt.ExpiredSignatureError as error:
        raise TokenExpired from error
    except (jwt.InvalidTokenError, ValueError, TypeError, AttributeError, OverflowError) as error:
        raise TokenInvalid from error


def issue_flow_token(payload: dict[str, str], audience: str, now: datetime, seconds: int) -> str:
    """A short-lived signed value for a step that spans two requests, such as a Google sign-in
    in progress: nobody can change it, and it ends after `seconds`. Its audience names the one
    route that reads it, so it can't pass as an access token, or one flow's value as another's.
    Signed, not encrypted: it goes only to the browser that started the flow."""
    keys = get_keys()
    issued = int(now.timestamp())
    claims = payload | {
        "iat": issued,
        "exp": issued + seconds,
        "iss": get_settings().app_url,
        "aud": audience,
    }
    return jwt.encode(claims, keys.signing, algorithm=ALGORITHM, headers={"kid": keys.kid})


def verify_flow_token(token: str, audience: str, fields: list[str]) -> dict[str, str]:
    """The named fields of a value from `issue_flow_token`, if it was made for `audience` and
    hasn't ended (with the same grace for clocks). Raises TokenInvalid otherwise, an ended one
    included: the flow just starts again."""
    keys = get_keys()
    try:
        kid = jwt.get_unverified_header(token).get("kid")
        key = keys.verifying.get(kid) if isinstance(kid, str) else None
        if key is None:
            raise TokenInvalid
        claims = jwt.decode(
            token,
            key,
            algorithms=[ALGORITHM],
            audience=audience,
            issuer=get_settings().app_url,
            leeway=LEEWAY_SECONDS,
            options={"require": ["iat", "exp", "iss", "aud", *fields]},
        )
    except (jwt.InvalidTokenError, ValueError, TypeError, AttributeError, OverflowError) as error:
        raise TokenInvalid from error
    found = {name: claims[name] for name in fields}
    if not all(isinstance(value, str) for value in found.values()):
        raise TokenInvalid
    return found
