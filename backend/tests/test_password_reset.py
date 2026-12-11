"""Forgot password, checked against OWASP's Forgot Password Cheat Sheet: the request does the
same work for every address, it's limited per IP, its link can't be pointed at another site,
the token never reaches the logs, and the address hears when its password changes."""

import logging
import urllib.error
import urllib.request
import uuid
from contextlib import nullcontext
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, event, func, select
from sqlalchemy.orm import Session
from test_email_flows import link_token, user

from app.adapters import email as email_adapter
from app.adapters.email import EmailUnavailable, FakeEmail, ResendEmail
from app.core.config import get_settings
from app.models import EmailEvent, EmailToken
from app.services import password_reset

ASK = "/api/v1/auth/password-reset"
CONFIRM = "/api/v1/auth/password-reset/confirm"
NEW_PASSWORD = "a brand new long password"


def test_the_request_does_the_same_work_whether_or_not_there_is_an_account(
    client: TestClient,
    sam: TestClient,
    engine: Engine,
    db: Session,
    outbox: FakeEmail,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    # The background task is held back, so only the request's own work is seen.
    held: list[str] = []
    monkeypatch.setattr(password_reset, "request", lambda _s, _e, address: held.append(address))

    def statements(address: str) -> list[str]:
        seen: list[str] = []

        def record(*args: Any) -> None:
            # Savepoints are how the tests stand in for commits; they aren't the app's work.
            if "SAVEPOINT" not in args[2]:
                seen.append(args[2])

        event.listen(engine, "before_cursor_execute", record)
        try:
            assert client.post(ASK, json={"email": address}).status_code == 204
        finally:
            event.remove(engine, "before_cursor_execute", record)
        return seen

    assert statements("sam@example.com") == statements("nobody@example.com")
    assert held == ["sam@example.com", "nobody@example.com"]
    assert outbox.sent == []
    assert db.scalar(select(func.count()).select_from(EmailToken)) == 0


def test_a_known_address_gets_its_link_and_the_email_is_recorded(
    client: TestClient, sam: TestClient, db: Session, outbox: FakeEmail
) -> None:
    client.post(ASK, json={"email": "nobody@example.com"})
    client.post(ASK, json={"email": "sam@example.com"})

    [letter] = outbox.sent
    assert letter.to == "sam@example.com"
    [recorded] = db.scalars(select(EmailEvent).where(EmailEvent.kind == "password_reset")).all()
    assert (recorded.status, recorded.user_id) == ("sent", user(db).id)


def test_the_link_still_works_when_the_email_service_was_down(
    client: TestClient, sam: TestClient, db: Session, outbox: FakeEmail
) -> None:
    outbox.down = True

    assert client.post(ASK, json={"email": "sam@example.com"}).status_code == 204
    # The token was saved before the send, and the failure is recorded for the owner to see.
    assert db.scalar(select(func.count()).select_from(EmailToken)) == 1
    [recorded] = db.scalars(select(EmailEvent).where(EmailEvent.kind == "password_reset")).all()
    assert recorded.status == "failed"


def test_no_notice_goes_to_an_account_deleted_meanwhile(db: Session, outbox: FakeEmail) -> None:
    password_reset.tell_changed(lambda: nullcontext(db), outbox, uuid.uuid4())

    assert outbox.sent == []


def test_asking_is_limited_per_ip(client: TestClient) -> None:
    codes = [
        client.post(ASK, json={"email": f"person{n}@example.com"}).status_code for n in range(11)
    ]

    assert codes == [204] * 10 + [429]


def test_a_forged_host_cant_change_the_link(
    client: TestClient, sam: TestClient, outbox: FakeEmail
) -> None:
    forged = {"Host": "evil.example", "X-Forwarded-Host": "evil.example"}

    assert client.post(ASK, json={"email": "sam@example.com"}, headers=forged).status_code == 204
    [letter] = outbox.sent
    assert f"{get_settings().app_url}/reset-password#token=" in letter.text
    assert "evil.example" not in letter.text + letter.html


def test_the_token_never_reaches_the_logs(
    client: TestClient,
    sam: TestClient,
    outbox: FakeEmail,
    caplog: pytest.LogCaptureFixture,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    caplog.set_level(logging.DEBUG)
    client.post(ASK, json={"email": "sam@example.com"})
    [letter] = outbox.sent
    token = link_token(letter, "/reset-password")
    assert client.post(CONFIRM, json={"token": token, "password": NEW_PASSWORD}).status_code == 204

    # The email service's adapter logs only what went wrong, never the email.
    def refused(*_: Any, **__: Any) -> None:
        raise urllib.error.HTTPError(email_adapter.API_URL, 503, "busy", None, None)  # type: ignore[arg-type]

    monkeypatch.setattr(urllib.request, "urlopen", refused)
    with pytest.raises(EmailUnavailable):
        ResendEmail("key", "WearWise <noreply@example.com>").send(letter)

    assert "Email service answered 503" in caplog.text
    assert token not in caplog.text


def test_the_address_is_told_once_and_only_after_the_password_changes(
    client: TestClient, sam: TestClient, db: Session, outbox: FakeEmail
) -> None:
    client.post(ASK, json={"email": "sam@example.com"})
    token = link_token(outbox.sent[0], "/reset-password")

    weak = client.post(CONFIRM, json={"token": token, "password": "x"})
    made_up = client.post(CONFIRM, json={"token": "made-up", "password": NEW_PASSWORD})
    assert (weak.status_code, made_up.status_code, len(outbox.sent)) == (422, 400, 1)

    done = client.post(CONFIRM, json={"token": token, "password": NEW_PASSWORD})
    again = client.post(CONFIRM, json={"token": token, "password": "another long password"})

    assert (done.status_code, again.status_code) == (204, 400)
    [_, notice] = outbox.sent
    assert notice.to == "sam@example.com"
    assert notice.subject == "Your WearWise password was changed"
    # Its only link starts again from the forgot-password page; nothing in it signs anyone in.
    assert f"{get_settings().app_url}/forgot-password" in notice.text
    assert "token" not in notice.text + notice.html
    kinds = db.scalars(select(EmailEvent.kind).where(EmailEvent.user_id == user(db).id)).all()
    assert sorted(kinds) == ["password_changed", "password_reset"]
