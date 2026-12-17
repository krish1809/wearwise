"""What the phone apps read first (M14): GET /api/v1/app/config."""

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.adapters.ai import get_ai
from app.adapters.google_oidc import get_google
from app.core.config import ConfigError, Settings, get_settings, load_settings

CONFIG = "/api/v1/app/config"


def with_settings(app: FastAPI, **values: object) -> Settings:
    settings = get_settings().model_copy(update=values)
    app.dependency_overrides[get_settings] = lambda: settings
    return settings


def test_by_default_any_version_works_and_nothing_is_in_a_store(app: FastAPI) -> None:
    # No cookies, no header, no token: the app reads this before anything else.
    with TestClient(app) as anyone:
        response = anyone.get(CONFIG)

    assert response.status_code == 200
    assert response.headers["cache-control"] == "public, max-age=300"
    assert "set-cookie" not in response.headers
    none = {"min_version": None, "latest_version": None, "store_url": None}
    assert response.json() == {
        "platforms": {"android": none, "ios": none},
        "features": {"google": True, "stylist": True, "email": True},
        "message": None,
    }


def test_versions_links_and_the_message_come_from_the_settings(
    app: FastAPI, client: TestClient
) -> None:
    with_settings(
        app,
        app_min_version_android="1.2.0",
        app_latest_version_android="1.4.3",
        app_store_url_android="https://play.google.com/store/apps/details?id=x",
        app_min_version_ios="1.1.0",
        app_latest_version_ios="1.4.2",
        app_message="Down for upkeep on Sunday, 10:00 to 10:30.",
    )

    body = client.get(CONFIG).json()

    assert body["platforms"]["android"] == {
        "min_version": "1.2.0",
        "latest_version": "1.4.3",
        "store_url": "https://play.google.com/store/apps/details?id=x",
    }
    assert body["platforms"]["ios"] == {
        "min_version": "1.1.0",
        "latest_version": "1.4.2",
        "store_url": None,
    }
    assert body["message"] == "Down for upkeep on Sunday, 10:00 to 10:30."


@pytest.mark.parametrize(
    ("name", "value"),
    [
        ("APP_MIN_VERSION_ANDROID", "1.2"),
        ("APP_MIN_VERSION_IOS", "v1.2.3"),
        ("APP_LATEST_VERSION_ANDROID", "1.2.3-beta"),
        ("APP_LATEST_VERSION_IOS", "1.2.3.4"),
        ("APP_STORE_URL_ANDROID", "http://play.google.com/x"),
        ("APP_STORE_URL_IOS", "javascript:alert(1)"),
        ("APP_MESSAGE", "x" * 301),
    ],
)
def test_a_bad_value_stops_the_start(
    monkeypatch: pytest.MonkeyPatch, name: str, value: str
) -> None:
    monkeypatch.setenv("DATABASE_URL", "postgresql://u:p@localhost/db")
    monkeypatch.setenv(name, value)

    with pytest.raises(ConfigError, match=name):
        load_settings(env_file=None)


def test_empty_values_mean_not_set(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("DATABASE_URL", "postgresql://u:p@localhost/db")
    monkeypatch.setenv("APP_MIN_VERSION_ANDROID", "")
    monkeypatch.setenv("APP_STORE_URL_IOS", " ")
    monkeypatch.setenv("APP_MESSAGE", "")
    monkeypatch.setenv("APP_LATEST_VERSION_IOS", " 2.0.1 ")

    settings = load_settings(env_file=None)

    assert settings.app_min_version_android is None
    assert settings.app_store_url_ios is None
    assert settings.app_message is None
    assert settings.app_latest_version_ios == "2.0.1"


def test_google_is_off_when_it_isnt_set_up(app: FastAPI, client: TestClient) -> None:
    app.dependency_overrides[get_google] = lambda: None

    assert client.get(CONFIG).json()["features"]["google"] is False


def test_google_is_off_for_the_apps_with_no_return_address_in_production(
    app: FastAPI, client: TestClient
) -> None:
    with_settings(app, app_env="production", app_return_urls="")
    assert client.get(CONFIG).json()["features"]["google"] is False

    with_settings(app, app_env="production", app_return_urls="wearwise://auth/google")
    assert client.get(CONFIG).json()["features"]["google"] is True


def test_the_stylist_is_off_without_ai(app: FastAPI, client: TestClient) -> None:
    app.dependency_overrides[get_ai] = lambda: None

    assert client.get(CONFIG).json()["features"]["stylist"] is False


def test_email_is_off_in_production_until_a_provider_is_set(
    app: FastAPI, client: TestClient
) -> None:
    with_settings(app, app_env="production", email_provider="console")
    assert client.get(CONFIG).json()["features"]["email"] is False

    with_settings(app, app_env="production", email_provider="resend")
    assert client.get(CONFIG).json()["features"]["email"] is True
