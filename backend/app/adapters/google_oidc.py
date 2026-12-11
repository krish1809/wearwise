"""Signing in with Google: OpenID Connect's authorization code flow, with PKCE (M13).

One interface, two implementations:
- Google: Google's real endpoints, over HTTPS with a 10-second timeout. Google's signing keys
  come through PyJWT's PyJWKClient, which keeps them for 5 minutes and fetches them again for a
  key id it hasn't seen.
- FakeGoogle: plays Google's part in tests, signing ID tokens with a key of its own.

Both check an ID token with the same code (`check_id_token`): RS256 only; `aud` one of our
client ids; `iss` Google; `exp`, with 30 seconds' grace for clocks; then the nonce this browser
was given. Whether Google verified the address is for services/google_accounts.py to decide,
so the page can say why. Nothing else is read from the token: no picture, no gender, no locale.
"""

import base64
import hashlib
import json
import logging
import secrets
import time
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Sequence
from dataclasses import dataclass, field
from functools import lru_cache
from typing import Any, Protocol

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa

from app.core.config import get_settings

log = logging.getLogger(__name__)

AUTHORIZE_URL = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN_URL = "https://oauth2.googleapis.com/token"
KEYS_URL = "https://www.googleapis.com/oauth2/v3/certs"
ISSUERS = ("https://accounts.google.com", "accounts.google.com")
SCOPES = "openid email profile"
TIMEOUT_SECONDS = 10
LEEWAY_SECONDS = 30
# A token missing any of these is refused.
REQUIRED = ["iss", "aud", "exp", "iat", "sub", "email", "nonce"]


@dataclass(frozen=True)
class GoogleAccount:
    """What a checked Google ID token says about the person."""

    subject: str
    email: str
    email_verified: bool
    name: str | None


class GoogleUnavailable(Exception):
    """Google didn't answer in time, or answered with an error."""


class GoogleTokenInvalid(Exception):
    """An ID token that fails a check: not Google's, not for us, ended, or not this sign-in's."""


class GoogleSignIn(Protocol):
    def authorization_url(self, state: str, nonce: str, challenge: str, redirect_uri: str) -> str:
        """Where to send the browser to sign in with Google."""
        ...

    def exchange_code(self, code: str, verifier: str, redirect_uri: str) -> str:
        """The ID token for the code Google sent back."""
        ...

    def verify_id_token(self, id_token: str, nonce: str) -> GoogleAccount:
        """The person the token names, if it passes every check."""
        ...


def pkce_challenge(verifier: str) -> str:
    """PKCE's S256: base64url of the verifier's SHA-256, unpadded (RFC 7636)."""
    digest = hashlib.sha256(verifier.encode("ascii")).digest()
    return base64.urlsafe_b64encode(digest).rstrip(b"=").decode()


def build_authorization_url(
    client_id: str, state: str, nonce: str, challenge: str, redirect_uri: str
) -> str:
    query = {
        "client_id": client_id,
        "response_type": "code",
        "scope": SCOPES,
        "redirect_uri": redirect_uri,
        "state": state,
        "nonce": nonce,
        "code_challenge": challenge,
        "code_challenge_method": "S256",
        # Lets someone with several Google accounts pick one, rather than being signed in with
        # whichever the browser last used.
        "prompt": "select_account",
    }
    return f"{AUTHORIZE_URL}?{urllib.parse.urlencode(query)}"


def check_id_token(id_token: str, key: Any, nonce: str, audiences: Sequence[str]) -> GoogleAccount:
    try:
        # The algorithm is fixed here, never taken from the token.
        claims = jwt.decode(
            id_token,
            key,
            algorithms=["RS256"],
            audience=list(audiences),
            issuer=ISSUERS,
            leeway=LEEWAY_SECONDS,
            options={"require": REQUIRED},
        )
    except jwt.InvalidTokenError as error:
        raise GoogleTokenInvalid(str(error)) from error
    given = claims["nonce"]
    if not isinstance(given, str) or not secrets.compare_digest(given.encode(), nonce.encode()):
        raise GoogleTokenInvalid("The nonce isn't this sign-in's.")
    subject, email, name = claims["sub"], claims["email"], claims.get("name")
    if not isinstance(subject, str) or not subject or not isinstance(email, str):
        raise GoogleTokenInvalid("The token has no usable subject or email.")
    return GoogleAccount(
        subject=subject,
        email=email,
        email_verified=claims.get("email_verified") in (True, "true"),
        name=name if isinstance(name, str) else None,
    )


class Google:
    def __init__(self, client_id: str, client_secret: str) -> None:
        self._client_id = client_id
        self._client_secret = client_secret
        self._keys = jwt.PyJWKClient(KEYS_URL, timeout=TIMEOUT_SECONDS)

    def authorization_url(self, state: str, nonce: str, challenge: str, redirect_uri: str) -> str:
        return build_authorization_url(self._client_id, state, nonce, challenge, redirect_uri)

    def exchange_code(self, code: str, verifier: str, redirect_uri: str) -> str:
        body = urllib.parse.urlencode(
            {
                "grant_type": "authorization_code",
                "code": code,
                "code_verifier": verifier,
                "redirect_uri": redirect_uri,
                "client_id": self._client_id,
                "client_secret": self._client_secret,
            }
        ).encode()
        request = urllib.request.Request(
            TOKEN_URL,
            data=body,
            method="POST",
            headers={
                "Content-Type": "application/x-www-form-urlencoded",
                "Accept": "application/json",
            },
        )
        # Asked once: a code works only once, so asking again after a timeout would fail anyway.
        try:
            with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS) as response:
                answer = json.loads(response.read())
        except urllib.error.HTTPError as error:
            raise GoogleUnavailable(f"Google refused the code: {_reason(error)}") from error
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as error:
            raise GoogleUnavailable(f"Google didn't answer: {error}") from error
        # The answer also holds an access token for Google's APIs, which WearWise never uses.
        id_token = answer.get("id_token") if isinstance(answer, dict) else None
        if not isinstance(id_token, str):
            raise GoogleUnavailable("Google's answer had no ID token.")
        return id_token

    def verify_id_token(self, id_token: str, nonce: str) -> GoogleAccount:
        try:
            key = self._keys.get_signing_key_from_jwt(id_token).key
        except jwt.PyJWKClientConnectionError as error:
            raise GoogleUnavailable(f"Couldn't fetch Google's keys: {error}") from error
        except jwt.PyJWTError as error:  # no key id, or one Google doesn't publish
            raise GoogleTokenInvalid(str(error)) from error
        return check_id_token(id_token, key, nonce, [self._client_id])


def _reason(error: urllib.error.HTTPError) -> str:
    """Google's error code from the body, such as invalid_grant: never a secret."""
    try:
        found = json.loads(error.read()).get("error")
    except ValueError, AttributeError:
        found = None
    return f"{error.code} {found if isinstance(found, str) else ''}".strip()


@lru_cache
def _fake_key() -> rsa.RSAPrivateKey:
    # Made once per test run: RSA keys are slow to make.
    return rsa.generate_private_key(public_exponent=65537, key_size=2048)


@dataclass
class FakeGoogle:
    """Google's part in tests. It remembers what the start route sent, as Google would, and
    answers the code with an ID token for `claims`, signed with its own key, or `signing_key`
    to pretend another signer. `fail` makes the exchange fail like Google being down."""

    client_id: str = "wearwise-test.apps.googleusercontent.com"
    code: str = "code-from-google"
    claims: dict[str, Any] = field(default_factory=dict)
    signing_key: rsa.RSAPrivateKey | None = None
    fail: bool = False
    # What the last authorization URL carried.
    nonce: str | None = None
    challenge: str | None = None
    redirect_uri: str | None = None

    def authorization_url(self, state: str, nonce: str, challenge: str, redirect_uri: str) -> str:
        self.nonce, self.challenge, self.redirect_uri = nonce, challenge, redirect_uri
        return build_authorization_url(self.client_id, state, nonce, challenge, redirect_uri)

    def exchange_code(self, code: str, verifier: str, redirect_uri: str) -> str:
        if self.fail:
            raise GoogleUnavailable("fake outage")
        # Google refuses a code it didn't give, or a verifier that doesn't match the challenge.
        if (
            code != self.code
            or redirect_uri != self.redirect_uri
            or pkce_challenge(verifier) != self.challenge
        ):
            raise GoogleUnavailable("Google refused the code: 400 invalid_grant")
        return self.id_token()

    def id_token(self) -> str:
        now = int(time.time())
        claims = {
            "iss": "https://accounts.google.com",
            "aud": self.client_id,
            "sub": "google-sub-1",
            "email": "sam@example.com",
            "email_verified": True,
            "name": "Sam Lee",
            "iat": now,
            "exp": now + 3600,
            "nonce": self.nonce,
        } | self.claims
        return jwt.encode(
            {name: value for name, value in claims.items() if value is not None},
            self.signing_key or _fake_key(),
            algorithm="RS256",
            headers={"kid": "fake-google-key"},
        )

    def verify_id_token(self, id_token: str, nonce: str) -> GoogleAccount:
        return check_id_token(id_token, _fake_key().public_key(), nonce, [self.client_id])


@lru_cache
def get_google() -> GoogleSignIn | None:
    """Google sign-in, or None when it isn't set up. Made once, so Google's keys stay cached."""
    settings = get_settings()
    if settings.google_client_id and settings.google_client_secret:
        return Google(settings.google_client_id, settings.google_client_secret)
    if settings.google_client_id or settings.google_client_secret:
        log.warning(
            "Google sign-in is off: it needs both GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET."
        )
    return None
