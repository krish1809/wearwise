"""Which address per-IP limits count by (api/deps.py client_ip): one the caller can't choose.
On Render it's Cloudflare's CF-Connecting-IP; for the website's own requests, which carry its
secret, the visitor's address Vercel sends; locally, the connection's. Public addresses here are
well-known resolvers; documentation ranges (203.0.113.0/24 and the like) stand for made-up ones."""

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
VISITOR, OTHER_VISITOR, VERCEL, CALLER = "8.8.8.8", "9.9.9.9", "76.76.21.21", "1.1.1.1"


def request_with(headers: list[tuple[str, str]] | dict[str, str]) -> Request:
    pairs = headers.items() if isinstance(headers, dict) else headers
    return Request(
        {
            "type": "http",
            "method": "GET",
            "path": "/",
            "headers": [(k.lower().encode(), v.encode()) for k, v in pairs],
            "client": ("10.1.2.3", 5000),
        }
    )


def use_secret(monkeypatch: pytest.MonkeyPatch, value: str | None) -> None:
    settings = get_settings().model_copy(update={"web_proxy_secret": value})
    monkeypatch.setattr("app.api.deps.get_settings", lambda: settings)


@pytest.fixture
def with_secret(monkeypatch: pytest.MonkeyPatch) -> None:
    use_secret(monkeypatch, SECRET)


def counted(headers: list[tuple[str, str]] | dict[str, str]) -> tuple[str, str]:
    request = request_with(headers)
    return client_ip(request), str(request.state.ip_source)


def test_locally_the_connection_counts() -> None:
    assert counted({}) == ("10.1.2.3", "connection")


def test_on_render_cloudflares_address_counts_not_x_forwarded_for() -> None:
    assert counted({"cf-connecting-ip": CALLER, "x-forwarded-for": f"203.0.113.9, {CALLER}"}) == (
        CALLER,
        "cloudflare",
    )


@pytest.mark.usefixtures("with_secret")
def test_the_websites_requests_count_the_visitor_vercel_names() -> None:
    headers = {
        "x-wearwise-proxy": SECRET,
        "x-forwarded-for": f"{VISITOR}, {VERCEL}",
        "cf-connecting-ip": VERCEL,
    }

    assert counted(headers) == (VISITOR, "website")


@pytest.mark.usefixtures("with_secret")
@pytest.mark.parametrize("sent", ["", "wrong", SECRET + "x", SECRET[:-1], f"{SECRET},other"])
def test_a_wrong_secret_counts_cloudflares_address(sent: str) -> None:
    headers = {"x-wearwise-proxy": sent, "x-forwarded-for": VISITOR, "cf-connecting-ip": CALLER}

    assert counted(headers) == (CALLER, "cloudflare")


def test_without_a_secret_set_the_header_proves_nothing() -> None:
    assert get_settings().web_proxy_secret is None

    headers = {"x-wearwise-proxy": "", "x-forwarded-for": VISITOR, "cf-connecting-ip": CALLER}
    assert counted(headers) == (CALLER, "cloudflare")


def test_while_the_secret_changes_both_values_work(monkeypatch: pytest.MonkeyPatch) -> None:
    use_secret(monkeypatch, "the-new-one, the-old-one")

    for sent in ("the-new-one", "the-old-one"):
        headers = {"x-wearwise-proxy": sent, "x-forwarded-for": VISITOR, "cf-connecting-ip": VERCEL}
        assert counted(headers) == (VISITOR, "website")
    assert counted({"x-wearwise-proxy": "", "cf-connecting-ip": CALLER})[1] == "cloudflare"


@pytest.mark.usefixtures("with_secret")
@pytest.mark.parametrize("forwarded", ["", "not-an-address", "10.0.0.5", "203.0.113.9"])
def test_the_secret_without_a_public_visitor_counts_cloudflares(forwarded: str) -> None:
    headers = {"x-wearwise-proxy": SECRET, "x-forwarded-for": forwarded, "cf-connecting-ip": VERCEL}

    assert counted(headers) == (VERCEL, "cloudflare")


@pytest.mark.parametrize(
    "value",
    ["", "garbage", "10.0.0.5", "127.0.0.1", "203.0.113.9", "2001:db8::1", f"{CALLER}, 8.8.4.4"],
)
def test_a_cloudflare_header_that_isnt_a_public_address_shares_one_bucket(value: str) -> None:
    """Cloudflare only ever sends the public address it saw, so anything else was made up."""
    assert counted({"cf-connecting-ip": value, "x-forwarded-for": VISITOR}) == (
        "unusable",
        "unusable",
    )


def test_a_second_cloudflare_header_is_ignored() -> None:
    assert counted([("cf-connecting-ip", CALLER), ("cf-connecting-ip", "8.8.4.4")])[0] == CALLER


def test_ipv6_counts_by_its_64() -> None:
    first = counted({"cf-connecting-ip": "2001:4860:4860::8888"})
    same_64 = counted({"cf-connecting-ip": "2001:4860:4860:0:abcd::1"})
    other_64 = counted({"cf-connecting-ip": "2001:4860:4860:1::8888"})

    assert first == same_64 == ("2001:4860:4860::/64", "cloudflare")
    assert other_64[0] == "2001:4860:4860:1::/64"


def log_in(client: TestClient, n: int, headers: dict[str, str]) -> int:
    return client.post(
        "/api/v1/auth/login",
        json={"email": f"nobody{n}@example.com", "password": "not-the-password-1"},
        headers=headers,
    ).status_code


@pytest.fixture
def three_log_ins(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(
        auth_routes, "LOGIN_PER_IP", rate_limit.Limit(attempts=3, window=timedelta(minutes=15))
    )


@pytest.mark.usefixtures("three_log_ins")
def test_a_made_up_x_forwarded_for_doesnt_escape_the_log_in_limit(app: FastAPI) -> None:
    with TestClient(app, headers=CSRF_HEADER) as caller:
        answers = [
            log_in(caller, n, {"cf-connecting-ip": CALLER, "x-forwarded-for": f"203.0.113.{n}"})
            for n in range(4)
        ]
        # Someone else, behind another address, isn't affected.
        other = log_in(caller, 9, {"cf-connecting-ip": "8.8.4.4"})

    assert answers == [401, 401, 401, 429]
    assert other == 401


@pytest.mark.usefixtures("three_log_ins", "with_secret")
def test_the_websites_visitors_each_get_their_own_limit(app: FastAPI) -> None:
    def through_website(n: int, visitor: str) -> int:
        return log_in(
            website,
            n,
            {
                "x-wearwise-proxy": SECRET,
                "x-forwarded-for": f"{visitor}, {VERCEL}",
                "cf-connecting-ip": VERCEL,
            },
        )

    with TestClient(app, headers=CSRF_HEADER) as website:
        first = [through_website(n, VISITOR) for n in range(4)]
        second = through_website(9, OTHER_VISITOR)

    assert first == [401, 401, 401, 429]
    assert second == 401


@pytest.mark.usefixtures("with_secret")
def test_the_log_line_says_which_address_counted_but_never_the_address_or_secret(
    client: TestClient, caplog: pytest.LogCaptureFixture
) -> None:
    with caplog.at_level(logging.INFO):
        log_in(client, 1, {"cf-connecting-ip": CALLER})
        log_in(client, 2, {"x-wearwise-proxy": SECRET, "x-forwarded-for": VISITOR})
        client.get("/api/v1/health")

    lines: list[dict[str, Any]] = [
        r.fields  # type: ignore[attr-defined]
        for r in caplog.records
        if r.name == "app.requests"
    ]
    sources = [f.get("ip_source") for f in lines if f["path"] == "/api/v1/auth/login"]
    health = next(f for f in lines if f["path"] == "/api/v1/health")
    assert sources == ["cloudflare", "website"]
    assert "ip_source" not in health
    for private in (CALLER, VISITOR, SECRET):
        assert private not in caplog.text
