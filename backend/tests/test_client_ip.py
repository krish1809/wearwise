"""Which address per-IP limits count by (api/deps.py client_ip): one the caller can't choose.
On Render it's Cloudflare's CF-Connecting-IP; for the website's own requests, which carry its
secret, the visitor's address Vercel sends; locally, the connection's."""

import logging
from datetime import timedelta
from typing import Any

import pytest
from conftest import CSRF_HEADER
from fastapi import FastAPI
from fastapi.testclient import TestClient
from starlette.requests import Request

from app.api import auth as auth_routes
from app.api.deps import client_ip
from app.core.config import get_settings
from app.services import rate_limit

SECRET = "a-test-secret-for-the-website-proxy"


def request_with(headers: dict[str, str]) -> Request:
    return Request(
        {
            "type": "http",
            "method": "GET",
            "path": "/",
            "headers": [(k.lower().encode(), v.encode()) for k, v in headers.items()],
            "client": ("10.1.2.3", 5000),
        }
    )


@pytest.fixture
def with_secret(monkeypatch: pytest.MonkeyPatch) -> None:
    settings = get_settings().model_copy(update={"web_proxy_secret": SECRET})
    monkeypatch.setattr("app.api.deps.get_settings", lambda: settings)


def source(request: Request) -> str:
    return str(request.state.ip_source)


def test_locally_the_connection_counts() -> None:
    request = request_with({})

    assert client_ip(request) == "10.1.2.3"
    assert source(request) == "connection"


def test_on_render_cloudflares_address_counts_not_x_forwarded_for() -> None:
    request = request_with(
        {"cf-connecting-ip": "198.51.100.4", "x-forwarded-for": "203.0.113.9, 198.51.100.4"}
    )

    assert client_ip(request) == "198.51.100.4"
    assert source(request) == "cloudflare"


@pytest.mark.usefixtures("with_secret")
def test_the_websites_requests_count_the_visitor_vercel_names() -> None:
    request = request_with(
        {
            "x-wearwise-proxy": SECRET,
            "x-forwarded-for": "203.0.113.9, 76.76.21.1",
            "cf-connecting-ip": "76.76.21.1",
        }
    )

    assert client_ip(request) == "203.0.113.9"
    assert source(request) == "website"


@pytest.mark.usefixtures("with_secret")
@pytest.mark.parametrize("sent", ["", "wrong", SECRET + "x", SECRET[:-1]])
def test_a_wrong_secret_counts_cloudflares_address(sent: str) -> None:
    request = request_with(
        {"x-wearwise-proxy": sent, "x-forwarded-for": "203.0.113.9", "cf-connecting-ip": "1.2.3.4"}
    )

    assert client_ip(request) == "1.2.3.4"


def test_without_a_secret_set_the_header_proves_nothing() -> None:
    assert get_settings().web_proxy_secret is None
    request = request_with(
        {"x-wearwise-proxy": "", "x-forwarded-for": "203.0.113.9", "cf-connecting-ip": "1.2.3.4"}
    )

    assert client_ip(request) == "1.2.3.4"


@pytest.mark.usefixtures("with_secret")
def test_the_secret_without_a_forwarded_address_counts_cloudflares() -> None:
    request = request_with({"x-wearwise-proxy": SECRET, "cf-connecting-ip": "1.2.3.4"})

    assert client_ip(request) == "1.2.3.4"


def log_in(client: TestClient, n: int, headers: dict[str, str]) -> int:
    return client.post(
        "/api/v1/auth/login",
        json={"email": f"nobody{n}@example.com", "password": "not-the-password-1"},
        headers=headers,
    ).status_code


def test_a_made_up_x_forwarded_for_doesnt_escape_the_log_in_limit(
    app: FastAPI, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(
        auth_routes, "LOGIN_PER_IP", rate_limit.Limit(attempts=3, window=timedelta(minutes=15))
    )
    with TestClient(app, headers=CSRF_HEADER) as caller:
        answers = [
            log_in(
                caller, n, {"cf-connecting-ip": "198.51.100.4", "x-forwarded-for": f"203.0.113.{n}"}
            )
            for n in range(4)
        ]
        # Someone else, behind another address, isn't affected.
        other = log_in(caller, 9, {"cf-connecting-ip": "198.51.100.5"})

    assert answers == [401, 401, 401, 429]
    assert other == 401


def test_the_log_line_says_which_address_counted_but_never_the_address(
    client: TestClient, caplog: pytest.LogCaptureFixture
) -> None:
    with caplog.at_level(logging.INFO, logger="app.requests"):
        log_in(client, 1, {"cf-connecting-ip": "198.51.100.4"})
        client.get("/api/v1/health")

    lines: list[dict[str, Any]] = [
        r.fields  # type: ignore[attr-defined]
        for r in caplog.records
        if r.name == "app.requests"
    ]
    login = next(f for f in lines if f["path"] == "/api/v1/auth/login")
    health = next(f for f in lines if f["path"] == "/api/v1/health")
    assert login["ip_source"] == "cloudflare"
    assert "ip_source" not in health
    assert "198.51.100.4" not in caplog.text
