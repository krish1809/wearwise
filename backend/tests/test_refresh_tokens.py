"""Staying signed in (M13): refresh tokens rotate, a replaced one used again signs its device
out, and devices are signed out one at a time or all at once."""

import logging
import threading
import uuid
from collections.abc import Callable, Iterator
from datetime import UTC, datetime, timedelta

import pytest
from conftest import CSRF_HEADER, TEST_PASSWORD, replace_cookie
from fastapi import FastAPI, Response
from fastapi.testclient import TestClient
from sqlalchemy import Engine, delete, func, select, update
from sqlalchemy.orm import Session

from app.api import auth_cookies
from app.api.auth_cookies import REFRESH_PATH
from app.core.config import get_settings
from app.core.security import hash_session_token
from app.core.tokens import issue_access_token, verify_access_token
from app.models import ErrorEvent, RefreshFamily, RefreshToken, User
from app.services import auth, demo, tokens

# The cookies' names outside production.
ACCESS_COOKIE = "wearwise_access"
REFRESH_COOKIE = "wearwise_refresh"
CHROME_ON_ANDROID = (
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/131.0.0.0 Mobile Safari/537.36"
)


def account(db: Session, email: str = "sam@example.com") -> User:
    user = auth.register(db, email=email, password=TEST_PASSWORD, name=None)
    db.flush()
    return user


def stored(db: Session, token: str) -> RefreshToken:
    return db.scalars(
        select(RefreshToken).where(RefreshToken.token_hash == hash_session_token(token))
    ).one()


def reuse_events(db: Session) -> int:
    return db.scalar(select(func.count()).where(ErrorEvent.kind == tokens.REUSE_KIND)) or 0


def log_in(client: TestClient, email: str = "sam@example.com") -> None:
    response = client.post("/api/v1/auth/login", json={"email": email, "password": TEST_PASSWORD})
    assert response.status_code == 200, response.text


@pytest.fixture
def start() -> datetime:
    # In the past, so access tokens issued at later steps are still valid now.
    return datetime.now(UTC) - timedelta(minutes=5)


# Rotation, where the clock can be set


def test_a_refresh_replaces_the_token_with_a_successor(db: Session, start: datetime) -> None:
    user = account(db)
    first = tokens.issue_tokens(db, user, "Chrome on Android", start)

    second = tokens.refresh(db, first.refresh_token, start + timedelta(minutes=1))
    third = tokens.refresh(db, second.refresh_token, start + timedelta(minutes=2))

    assert len({first.refresh_token, second.refresh_token, third.refresh_token}) == 3
    claims = verify_access_token(third.access_token)
    assert (claims.user_id, claims.family_id) == (user.id, first.family_id)
    # When the person actually signed in, not when the token was renewed.
    assert claims.auth_time == start.replace(microsecond=0)
    old = stored(db, first.refresh_token)
    assert old.replaced_by_id == stored(db, second.refresh_token).id
    assert old.successor_salt and old.last_used_at == start + timedelta(minutes=1)
    family = db.get_one(RefreshFamily, first.family_id)
    assert family.last_used_at == start + timedelta(minutes=2)


def test_two_refreshes_at_once_get_the_same_successor(db: Session, start: datetime) -> None:
    user = account(db)
    first = tokens.issue_tokens(db, user, "Chrome on Android", start)
    used = start + timedelta(minutes=1)

    one = tokens.refresh(db, first.refresh_token, used)
    other = tokens.refresh(db, first.refresh_token, used + timedelta(seconds=29))

    assert one.refresh_token == other.refresh_token
    assert db.get_one(RefreshFamily, first.family_id).revoked_at is None
    assert reuse_events(db) == 0
    # Only one successor was made, and it works.
    assert db.scalar(select(func.count()).select_from(RefreshToken)) == 2
    tokens.refresh(db, one.refresh_token, used + timedelta(minutes=1))


def test_using_a_replaced_token_after_the_grace_signs_the_device_out(
    db: Session, start: datetime, caplog: pytest.LogCaptureFixture
) -> None:
    user = account(db)
    first = tokens.issue_tokens(db, user, "Chrome on Android", start)
    used = start + timedelta(minutes=1)
    successor = tokens.refresh(db, first.refresh_token, used)

    with caplog.at_level(logging.WARNING), pytest.raises(tokens.RefreshFailed):
        tokens.refresh(db, first.refresh_token, used + timedelta(seconds=31))

    assert db.get_one(RefreshFamily, first.family_id).revoked_at is not None
    # The successor, which the other party may hold, stops working too.
    with pytest.raises(tokens.RefreshFailed):
        tokens.refresh(db, successor.refresh_token, used + timedelta(seconds=32))
    [event] = db.scalars(select(ErrorEvent).where(ErrorEvent.kind == tokens.REUSE_KIND))
    assert (event.source, event.path, event.status) == ("server", "/api/v1/auth/refresh", 401)
    # Nothing in it ties it to an account.
    assert str(user.id) not in event.message and user.email not in event.message
    assert "used again" in caplog.text


def test_using_a_replaced_token_whose_successor_was_used_signs_the_device_out(
    db: Session, start: datetime
) -> None:
    user = account(db)
    first = tokens.issue_tokens(db, user, "Chrome on Android", start)
    used = start + timedelta(minutes=1)
    second = tokens.refresh(db, first.refresh_token, used)
    third = tokens.refresh(db, second.refresh_token, used + timedelta(seconds=5))

    # Inside the grace, but the successor has itself been replaced: two parties hold tokens.
    with pytest.raises(tokens.RefreshFailed):
        tokens.refresh(db, first.refresh_token, used + timedelta(seconds=10))

    assert reuse_events(db) == 1
    with pytest.raises(tokens.RefreshFailed):
        tokens.refresh(db, third.refresh_token, used + timedelta(seconds=11))


def test_a_replaced_token_stays_replaced_after_its_successor_is_tidied_away(
    db: Session, start: datetime
) -> None:
    user = account(db)
    first = tokens.issue_tokens(db, user, "Chrome on Android", start)
    second = tokens.refresh(db, first.refresh_token, start + timedelta(minutes=1))
    # Housekeeping deletes an expired successor, and the database unlinks its predecessor.
    db.execute(
        delete(RefreshToken).where(
            RefreshToken.token_hash == hash_session_token(second.refresh_token)
        )
    )
    db.expire_all()

    with pytest.raises(tokens.RefreshFailed):
        tokens.refresh(db, first.refresh_token, start + timedelta(minutes=2))

    assert reuse_events(db) == 1


def test_an_unknown_or_expired_token_fails_without_an_alarm(db: Session, start: datetime) -> None:
    user = account(db)
    first = tokens.issue_tokens(db, user, "Chrome on Android", start)
    days = get_settings().refresh_token_days

    with pytest.raises(tokens.RefreshFailed):
        tokens.refresh(db, "not a token", start)
    with pytest.raises(tokens.RefreshFailed):
        tokens.refresh(db, first.refresh_token, start + timedelta(days=days, seconds=1))

    assert reuse_events(db) == 0
    assert db.get_one(RefreshFamily, first.family_id).revoked_at is None


def test_a_demo_cant_stay_signed_in_past_its_day(db: Session) -> None:
    now = datetime.now(UTC)
    user, _ = demo.start_demo(db, "menswear", now)

    issued = tokens.issue_tokens(db, user, "Chrome on Android", now)

    assert stored(db, issued.refresh_token).expires_at == user.created_at + demo.LIFETIME


def test_a_deleted_account_cant_refresh(db: Session, start: datetime) -> None:
    user = account(db)
    first = tokens.issue_tokens(db, user, "Chrome on Android", start)
    db.execute(delete(User).where(User.id == user.id))

    with pytest.raises(tokens.RefreshFailed):
        tokens.refresh(db, first.refresh_token, start + timedelta(minutes=1))


# At the same moment, on separate connections that commit, as in production


@pytest.fixture
def committed(engine: Engine) -> Iterator[tuple[uuid.UUID, tokens.Issued]]:
    """An account and its first tokens, committed so other connections see them, and deleted
    afterwards with everything that hangs off it."""
    with Session(engine) as db:
        user = account(db, f"race-{uuid.uuid4().hex[:12]}@example.com")
        issued = tokens.issue_tokens(db, user, "Chrome on Android", datetime.now(UTC))
        db.commit()
        user_id = user.id
    yield user_id, issued
    with Session(engine) as db:
        db.execute(delete(User).where(User.id == user_id))
        db.commit()


def at_once(engine: Engine, jobs: list[Callable[[Session], str]]) -> list[str]:
    """Run each job in its own thread and session, all released together."""
    start = threading.Barrier(len(jobs))
    results: list[str] = []

    def run(job: Callable[[Session], str]) -> None:
        with Session(engine) as db:
            start.wait()
            try:
                outcome = job(db)
            except tokens.RefreshFailed:
                outcome = "refused"
            except Exception as error:  # a deadlock, say: the test reports it
                results.append(f"error: {error!r}")
                return
            db.commit()
            results.append(outcome)

    threads = [threading.Thread(target=run, args=(job,)) for job in jobs]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join(timeout=60)
    return results


def test_refreshes_at_the_same_moment_take_turns_and_share_one_successor(
    engine: Engine, committed: tuple[uuid.UUID, tokens.Issued]
) -> None:
    _, first = committed

    def refresh(db: Session) -> str:
        return tokens.refresh(db, first.refresh_token, datetime.now(UTC)).refresh_token

    results = at_once(engine, [refresh] * 8)

    assert len(results) == 8 and len(set(results)) == 1, results
    with Session(engine) as db:
        family = db.get_one(RefreshFamily, first.family_id)
        made = db.scalar(select(func.count()).where(RefreshToken.family_id == family.id))
        assert family.revoked_at is None and made == 2


def test_a_refresh_and_a_log_out_at_the_same_moment_dont_deadlock(
    engine: Engine, committed: tuple[uuid.UUID, tokens.Issued]
) -> None:
    user_id, first = committed

    def refresh(db: Session) -> str:
        tokens.refresh(db, first.refresh_token, datetime.now(UTC))
        return "refreshed"

    def log_out(db: Session) -> str:
        tokens.sign_out_device(db, user_id, first.family_id, datetime.now(UTC))
        return "logged out"

    results = at_once(engine, [refresh, refresh, log_out, refresh])

    assert sorted(set(results)) <= ["logged out", "refreshed", "refused"], results
    assert len(results) == 4 and "logged out" in results
    with Session(engine) as db:
        assert db.get_one(RefreshFamily, first.family_id).revoked_at is not None


# Through the API


def test_reuse_through_the_api_signs_the_device_out(
    app: FastAPI, db: Session, sam: TestClient
) -> None:
    stolen = sam.cookies.get(REFRESH_COOKIE) or ""
    assert sam.post("/api/v1/auth/refresh").status_code == 204
    db.execute(
        update(RefreshToken)
        .where(RefreshToken.token_hash == hash_session_token(stolen))
        .values(last_used_at=datetime.now(UTC) - timedelta(minutes=1))
    )
    db.commit()

    with TestClient(app, headers=CSRF_HEADER) as thief:
        replace_cookie(thief, REFRESH_COOKIE, stolen, path=REFRESH_PATH)
        refused = thief.post("/api/v1/auth/refresh")

    assert refused.status_code == 401
    assert refused.json()["error"]["code"] == "refresh_failed"
    assert reuse_events(db) == 1
    # The person's own, newer token is signed out too: they sign in again, the thief can't.
    assert sam.post("/api/v1/auth/refresh").status_code == 401


def test_an_api_client_without_the_header_cant_refresh_or_log_out(
    app: FastAPI, sam: TestClient
) -> None:
    with TestClient(app) as bare:
        replace_cookie(bare, REFRESH_COOKIE, sam.cookies.get(REFRESH_COOKIE) or "", REFRESH_PATH)
        refresh = bare.post("/api/v1/auth/refresh")
        logout = bare.post("/api/v1/auth/logout")

    assert (refresh.status_code, logout.status_code) == (403, 403)
    assert refresh.json()["error"]["code"] == "missing_header"


def test_a_changed_access_token_is_refused_and_signs_the_browser_out(sam: TestClient) -> None:
    token = sam.cookies.get(ACCESS_COOKIE) or ""
    header, payload, signature = token.split(".")
    replace_cookie(sam, ACCESS_COOKIE, f"{header}.{payload}.{signature[::-1]}")

    response = sam.get("/api/v1/auth/me")

    assert response.status_code == 401
    assert response.json()["error"]["code"] == "token_invalid"
    cleared = response.headers.get_list("set-cookie")
    assert any(value.startswith(f"{ACCESS_COOKIE}=") for value in cleared)
    assert any(value.startswith(f"{REFRESH_COOKIE}=") for value in cleared)


def test_a_deleted_account_is_refused_at_once(db: Session, sam: TestClient) -> None:
    db.execute(delete(User).where(User.email == "sam@example.com"))
    db.commit()

    response = sam.get("/api/v1/auth/me")

    assert response.status_code == 401
    assert response.json()["error"]["code"] == "not_authenticated"


def test_the_cookie_from_before_is_removed(client: TestClient, db: Session) -> None:
    client.cookies.set("wearwise_session", "from before M13")

    anonymous = client.get("/api/v1/auth/me")
    account(db)
    db.commit()
    signed_in = client.post(
        "/api/v1/auth/login", json={"email": "sam@example.com", "password": TEST_PASSWORD}
    )

    for response in (anonymous, signed_in):
        cleared = [
            value
            for value in response.headers.get_list("set-cookie")
            if value.startswith("wearwise_session=")
        ]
        assert cleared and "Max-Age=0" in cleared[0]
    assert anonymous.json()["error"]["code"] == "not_authenticated"


# Signing out


def test_logging_out_signs_out_only_this_device(app: FastAPI, db: Session, sam: TestClient) -> None:
    mine = verify_access_token(sam.cookies.get(ACCESS_COOKIE) or "").family_id
    with TestClient(app, headers=CSRF_HEADER) as phone:
        log_in(phone)

        assert sam.post("/api/v1/auth/logout").status_code == 204

        assert sam.cookies.get(ACCESS_COOKIE) is None and sam.cookies.get(REFRESH_COOKIE) is None
        assert db.get_one(RefreshFamily, mine).revoked_at is not None
        assert phone.post("/api/v1/auth/refresh").status_code == 204


def test_logging_out_with_an_expired_access_token_still_signs_the_device_out(
    db: Session, sam: TestClient
) -> None:
    family = db.get_one(
        RefreshFamily, verify_access_token(sam.cookies.get(ACCESS_COOKIE) or "").family_id
    )
    past = datetime.now(UTC) - timedelta(hours=1)
    replace_cookie(
        sam, ACCESS_COOKIE, issue_access_token(family.user_id, family.id, family.created_at, past)
    )

    assert sam.post("/api/v1/auth/logout").status_code == 204

    assert db.get_one(RefreshFamily, family.id).revoked_at is not None


def test_logging_out_everywhere_signs_out_every_device(app: FastAPI, sam: TestClient) -> None:
    with TestClient(app, headers=CSRF_HEADER) as phone:
        log_in(phone)

        assert sam.post("/api/v1/auth/logout-all").status_code == 204

        assert sam.cookies.get(ACCESS_COOKIE) is None
        assert phone.post("/api/v1/auth/refresh").status_code == 401


def test_the_device_list_shows_each_device_and_which_is_asking(
    app: FastAPI, sam: TestClient
) -> None:
    mine = verify_access_token(sam.cookies.get(ACCESS_COOKIE) or "").family_id
    with TestClient(app, headers={**CSRF_HEADER, "user-agent": CHROME_ON_ANDROID}) as phone:
        log_in(phone)

    devices = sam.get("/api/v1/auth/devices").json()

    assert [device["label"] for device in devices] == ["Chrome on Android", "Unknown device"]
    assert [device["current"] for device in devices] == [False, True]
    assert devices[1]["id"] == str(mine)
    assert set(devices[0]) == {"id", "label", "signed_in_at", "last_used_at", "current"}


def test_signing_out_another_device(app: FastAPI, sam: TestClient, ana: TestClient) -> None:
    with TestClient(app, headers=CSRF_HEADER) as phone:
        log_in(phone)
        [other] = [d for d in sam.get("/api/v1/auth/devices").json() if not d["current"]]

        not_hers = ana.delete(f"/api/v1/auth/devices/{other['id']}")
        removed = sam.delete(f"/api/v1/auth/devices/{other['id']}")
        again = sam.delete(f"/api/v1/auth/devices/{other['id']}")

        assert not_hers.status_code == 404
        assert removed.status_code == 204 and again.status_code == 404
        assert phone.post("/api/v1/auth/refresh").status_code == 401
    assert len(sam.get("/api/v1/auth/devices").json()) == 1
    # Signing out a device doesn't sign out the one asking.
    assert sam.get("/api/v1/auth/me").status_code == 200


def test_an_unknown_device_is_not_found(sam: TestClient) -> None:
    response = sam.delete(f"/api/v1/auth/devices/{uuid.uuid7()}")

    assert response.status_code == 404


# Cookies and device names


@pytest.mark.parametrize(
    ("app_env", "access", "refresh", "secure"),
    [
        ("production", "__Host-wearwise_access", "__Secure-wearwise_refresh", True),
        ("development", "wearwise_access", "wearwise_refresh", False),
    ],
)
def test_the_cookies_are_httponly_lax_and_secure_in_production(
    app_env: str, access: str, refresh: str, secure: bool
) -> None:
    settings = get_settings().model_copy(update={"app_env": app_env})
    response = Response()

    auth_cookies.set_tokens(response, tokens.Issued("a", "r", uuid.uuid7()), settings)

    headers = [value.decode() for key, value in response.raw_headers if key == b"set-cookie"]
    cookies = {value.split("=")[0]: value for value in headers}
    days = 30 * 24 * 60 * 60
    for name, path in ((access, "Path=/;"), (refresh, f"Path={REFRESH_PATH};")):
        attributes = cookies[name] + ";"
        assert f"Max-Age={days};" in attributes and path in attributes
        assert "HttpOnly;" in attributes and "SameSite=lax;" in attributes
        assert ("Secure;" in attributes) == secure
    assert "Max-Age=0" in cookies["wearwise_session"]


@pytest.mark.parametrize(
    ("user_agent", "label"),
    [
        (CHROME_ON_ANDROID, "Chrome on Android"),
        (
            "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 "
            "(KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
            "Safari on iPhone",
        ),
        (
            "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 "
            "(KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1",
            "Chrome on iPhone",
        ),
        (
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) "
            "Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
            "Edge on Windows",
        ),
        (
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 14.5; rv:133.0) Gecko/20100101 Firefox/133.0",
            "Firefox on macOS",
        ),
        ("curl/8.5.0", "Unknown device"),
        (None, "Unknown device"),
    ],
)
def test_a_device_gets_a_coarse_name(user_agent: str | None, label: str) -> None:
    assert tokens.device_label(user_agent) == label
