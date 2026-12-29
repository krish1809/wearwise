"""Settings, read from environment variables.

Locally they come from the `.env` file at the repository root. On Render they are set in the
dashboard, and real environment variables always win over the file.
"""

import ipaddress
import re
from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field, ValidationError, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT_ENV_FILE = Path(__file__).resolve().parents[3] / ".env"
_VERSION = r"^[0-9]{1,4}\.[0-9]{1,4}\.[0-9]{1,4}$"
# Expo Go's address for the app's Google return, during development: the computer running the
# app's bundle, on this machine or the local network, and an optional port.
_EXPO_GO_RETURN = re.compile(r"exp://(?P<host>[A-Za-z0-9.-]+)(:[0-9]{1,5})?/--/auth/google")


def _expo_go_return(url: str) -> bool:
    """An Expo Go address whose bundle comes from this machine or the local network. Any other
    host would let whoever runs it load their own bundle and be handed the code."""
    found = _EXPO_GO_RETURN.fullmatch(url)
    if found is None:
        return False
    if found["host"] == "localhost":
        return True
    try:
        host = ipaddress.ip_address(found["host"])
    except ValueError:
        return False
    return host.is_private and not host.is_unspecified


class ConfigError(RuntimeError):
    """A required setting is missing or invalid."""


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=ROOT_ENV_FILE,
        # The shared .env also holds frontend and later-milestone variables.
        extra="ignore",
        env_ignore_empty=True,
    )

    app_env: Literal["development", "production"] = "development"
    database_url: str
    # Neon recommends running migrations over a direct connection, not the pooled one.
    # When unset, migrations use database_url.
    migration_database_url: str | None = None

    # Photos: a folder in development, an S3-compatible bucket (Backblaze B2) in production,
    # and "none" for the scheduled jobs, which never touch photos (D56).
    storage_backend: Literal["local", "s3", "none"] = "local"
    # Relative paths are relative to the folder the API runs in (backend/).
    storage_local_dir: Path = Path(".storage")
    # Backblaze shows both on the bucket's page: endpoint s3.<region>.backblazeb2.com, and the
    # region is the part between "s3." and ".backblazeb2.com", such as eu-central-003.
    s3_endpoint_url: str | None = None
    s3_region: str | None = None
    s3_bucket: str | None = None
    s3_access_key_id: str | None = None
    s3_secret_access_key: str | None = None
    max_upload_mb: int = Field(default=8, ge=1, le=25)
    # Forecasts and place search: Open-Meteo, or canned answers for working offline.
    weather_provider: Literal["open-meteo", "fake"] = "open-meteo"
    # Reading a product page someone pastes: "fake" for working offline.
    page_reader: Literal["web", "fake"] = "web"
    # The stylist chat, photo tagging, and the agents (docs/AI.md): "off" until a key is set;
    # "fake" only in tests. "openai-compatible" is any provider that takes that request at
    # AI_BASE_URL, such as Gemini's free tier (D60). Prices (US dollars per million tokens) turn
    # token counts into spend for the daily cap; on a free tier they stay 0.
    ai_provider: Literal["off", "fake", "openai-compatible"] = "off"
    ai_base_url: str | None = None
    ai_api_key: str | None = None
    ai_model_chat: str | None = None
    ai_model_vision: str | None = None
    ai_daily_spend_cap_usd: float = Field(default=1.0, ge=0)
    ai_price_input_per_mtok: float = Field(default=0.0, ge=0)
    ai_price_output_per_mtok: float = Field(default=0.0, ge=0)
    # Accounts that may open the owner's page of counts (/admin), comma-separated. Empty: nobody.
    admin_emails: str = ""
    # Tracing of agent runs (docs/AGENTS.md, section 2): "langsmith" sends traces there, and
    # needs its key. Production allows it for the Trend Scout only: the stylist's and the
    # digest's prompts carry wardrobe data.
    agent_tracing: Literal["off", "langsmith"] = "off"
    langsmith_api_key: str | None = None
    # Web search for the Trend Scout (docs/AGENTS.md, section 7): "tavily" needs a key; "fake"
    # serves recorded results, for working offline, and production refuses it.
    search_provider: Literal["off", "fake", "tavily"] = "off"
    search_api_key: str | None = None
    # Search credits a calendar month may use, counted from what each search reports.
    search_monthly_credit_cap: int = Field(default=600, ge=0)
    # Limits on one Trend Scout run; reaching one stops it, keeping what is valid.
    trend_scout_max_queries: int = Field(default=8, ge=1, le=20)
    trend_scout_max_pages: int = Field(default=40, ge=1, le=200)
    trend_scout_max_tokens: int = Field(default=200_000, ge=1_000)
    trend_scout_max_seconds: int = Field(default=600, ge=30)
    # New trends wait for the owner's approval before any digest uses them.
    trends_require_approval: bool = True
    # The most weekly emails one run sends; anyone left over is caught up by the next run.
    digest_batch_cap: int = Field(default=80, ge=1)
    # Email (docs/AGENTS.md, section 7): "console" prints emails, "resend" sends them through
    # Resend (a key and a sender address), "fake" keeps them for tests; production refuses it.
    email_provider: Literal["console", "fake", "resend"] = "console"
    email_api_key: str | None = None
    email_from: str | None = None
    # Until a domain is verified, every email goes only to these addresses (comma-separated).
    # Empty sends to anyone who confirmed, which needs a verified domain (D57).
    email_allowlist: str = ""
    # Below the provider's daily limit (100 on Resend's free plan).
    email_daily_cap: int = Field(default=90, ge=0)
    # Signs unsubscribe and "not for me" links: the same on Render and in GitHub's environment.
    email_link_secret: str | None = None
    # The site's address, for links in emails.
    app_url: str = "http://localhost:3000"
    # Signs access tokens: an Ed25519 private key's PEM text, base64-encoded onto one line.
    # Production won't start without it; elsewhere one is made at start, so tokens end with the
    # process (app/core/tokens.py).
    jwt_signing_key: str | None = None
    # During a key rotation only: the old keys' public halves, in the same encoding,
    # comma-separated. They verify tokens and never sign.
    jwt_previous_keys: str = ""
    # How long an access token lasts; after that the browser swaps its refresh token for a new
    # one.
    access_token_seconds: int = Field(default=900, ge=60, le=3600)
    # How long a refresh token lasts. Each use issues a successor with the full time again, so a
    # device stays signed in while it's used at least this often.
    refresh_token_days: int = Field(default=30, ge=1, le=365)
    # Sign in with Google (M13): the web client from Google Cloud's console. Google sign-in is
    # offered only when both are set.
    google_client_id: str | None = None
    google_client_secret: str | None = None
    # Where Google sign-in may hand a phone app its one-time code (M14), comma-separated. Empty
    # turns Google off for the apps, at once. Outside production, Expo Go's addresses
    # (exp://<host>:<port>/--/auth/google) are allowed too. In production, Expo Go is allowed for
    # one address only: WearWise's own project on Expo's update server (D79). Anyone can publish
    # a project there, so never allow that server in general.
    app_return_urls: str = (
        "wearwise://auth/google,"
        "exp://u.expo.dev/204c998c-6875-4eb8-9229-c69135eafe11/--/auth/google"
    )
    # What the phone apps read before anything else (GET /app/config, M14). Changing one on
    # Render restarts the API, with no deploy. A version below the minimum must update first.
    # Versions are like 1.4.0; store links stay empty until the apps are in the stores (M19).
    app_min_version_android: str | None = Field(default=None, pattern=_VERSION)
    app_min_version_ios: str | None = Field(default=None, pattern=_VERSION)
    app_latest_version_android: str | None = Field(default=None, pattern=_VERSION)
    app_latest_version_ios: str | None = Field(default=None, pattern=_VERSION)
    app_store_url_android: str | None = Field(default=None, pattern=r"^https://")
    app_store_url_ios: str | None = Field(default=None, pattern=r"^https://")
    # A short note the apps show, such as planned downtime.
    app_message: str | None = Field(default=None, max_length=300)
    # The website's server sends this with every request it forwards (apps/web/proxy.ts), the
    # same value on Vercel and Render. Only then does the API trust the visitor's address in
    # X-Forwarded-For for per-IP limits; without it the website's visitors would share Vercel's.
    # While changing it: the new value and the old one, comma-separated (docs/DEPLOYMENT.md).
    web_proxy_secret: str | None = None
    # Development only: log in as any address with no password, for local work and the
    # end-to-end tests. Production refuses to start with it on.
    dev_login_enabled: bool = False

    @property
    def is_production(self) -> bool:
        return self.app_env == "production"

    @property
    def app_returns(self) -> frozenset[str]:
        return frozenset(e.strip() for e in self.app_return_urls.split(",") if e.strip())

    def allows_app_return(self, url: str) -> bool:
        """Whether Google sign-in may send a phone app's code to `url`."""
        if url in self.app_returns:
            return True
        return not self.is_production and _expo_go_return(url)

    @property
    def google_for_apps(self) -> bool:
        """Whether some address can take an app's code (Google itself must be set up too)."""
        return bool(self.app_returns) or not self.is_production

    @property
    def email_set_up(self) -> bool:
        """Whether email can go out. Outside production the console stands in for it."""
        return not (self.is_production and self.email_provider == "console")

    @property
    def admins(self) -> frozenset[str]:
        return _addresses(self.admin_emails)

    @property
    def email_allowed(self) -> frozenset[str]:
        """The only addresses email may go to; empty means anyone who confirmed."""
        return _addresses(self.email_allowlist)

    @model_validator(mode="after")
    def check_app_returns(self) -> Settings:
        # The code is added as the address's query, so an entry can't have one of its own.
        for entry in self.app_returns:
            if "://" not in entry or "?" in entry or "#" in entry:
                raise ValueError(f"APP_RETURN_URLS: {entry!r} isn't an app address.")
        return self

    @model_validator(mode="after")
    def check_storage(self) -> Settings:
        if self.storage_backend == "s3":
            needed = {
                "S3_ENDPOINT_URL": self.s3_endpoint_url,
                "S3_REGION": self.s3_region,
                "S3_BUCKET": self.s3_bucket,
                "S3_ACCESS_KEY_ID": self.s3_access_key_id,
                "S3_SECRET_ACCESS_KEY": self.s3_secret_access_key,
            }
            missing = [name for name, value in needed.items() if not value]
            if missing:
                raise ValueError(f"STORAGE_BACKEND=s3 also needs {', '.join(missing)}")
        elif self.is_production and self.storage_backend == "local":
            # Render's disk is wiped on every deploy, so local photos would vanish. The API
            # also refuses "none" in production (app/main.py); only the jobs use it.
            raise ValueError("STORAGE_BACKEND must be s3 in production")
        return self

    @model_validator(mode="after")
    def check_ai(self) -> Settings:
        if self.ai_provider == "fake" and self.is_production:
            # Scripted replies are for tests and local work, never for real people.
            raise ValueError("AI_PROVIDER=fake isn't allowed in production")
        if self.ai_provider == "openai-compatible":
            needed = {
                "AI_BASE_URL": self.ai_base_url,
                "AI_API_KEY": self.ai_api_key,
                "AI_MODEL_CHAT": self.ai_model_chat,
                "AI_MODEL_VISION": self.ai_model_vision,
            }
            missing = [name for name, value in needed.items() if not value]
            if missing:
                raise ValueError(f"AI_PROVIDER=openai-compatible also needs {', '.join(missing)}")
            if self.is_production and not (self.ai_base_url or "").startswith("https://"):
                # The key goes with every request.
                raise ValueError("AI_BASE_URL must start with https:// in production")
        if self.agent_tracing == "langsmith" and not self.langsmith_api_key:
            raise ValueError("AGENT_TRACING=langsmith also needs LANGSMITH_API_KEY")
        if self.search_provider == "tavily" and not self.search_api_key:
            raise ValueError("SEARCH_PROVIDER=tavily also needs SEARCH_API_KEY")
        if self.search_provider == "fake" and self.is_production:
            raise ValueError("SEARCH_PROVIDER=fake isn't allowed in production")
        if self.email_provider == "resend":
            needed = {"EMAIL_API_KEY": self.email_api_key, "EMAIL_FROM": self.email_from}
            missing = [name for name, value in needed.items() if not value]
            if missing:
                raise ValueError(f"EMAIL_PROVIDER=resend also needs {', '.join(missing)}")
        if self.email_provider == "fake" and self.is_production:
            raise ValueError("EMAIL_PROVIDER=fake isn't allowed in production")
        return self

    @model_validator(mode="after")
    def check_sign_in(self) -> Settings:
        if self.dev_login_enabled and self.is_production:
            raise ValueError("DEV_LOGIN_ENABLED isn't allowed in production")
        return self

    @field_validator(
        "app_min_version_android",
        "app_min_version_ios",
        "app_latest_version_android",
        "app_latest_version_ios",
        "app_store_url_android",
        "app_store_url_ios",
        "app_message",
        mode="before",
    )
    @classmethod
    def empty_is_unset(cls, value: object) -> object:
        # An empty variable on Render or in .env means "not set".
        if isinstance(value, str) and not value.strip():
            return None
        return value.strip() if isinstance(value, str) else value

    @field_validator("s3_endpoint_url")
    @classmethod
    def use_https(cls, url: str | None) -> str | None:
        # Backblaze shows the endpoint without https://, and boto3 needs it.
        if url is None or "://" in url:
            return url
        return "https://" + url

    @field_validator("database_url", "migration_database_url")
    @classmethod
    def use_psycopg_driver(cls, url: str | None) -> str | None:
        # Hosts hand out postgresql:// URLs; SQLAlchemy needs the driver named to use psycopg 3.
        if url is None:
            return None
        for prefix in ("postgresql://", "postgres://"):
            if url.startswith(prefix):
                return "postgresql+psycopg://" + url.removeprefix(prefix)
        return url


def _addresses(listed: str) -> frozenset[str]:
    return frozenset(e.strip().lower() for e in listed.split(",") if e.strip())


def load_settings(env_file: Path | None = ROOT_ENV_FILE) -> Settings:
    try:
        return Settings(_env_file=env_file)
    except ValidationError as error:
        problems = []
        for item in error.errors():
            if not item["loc"]:
                # A check across several settings; its message names them.
                problems.append(str(item["msg"]).removeprefix("Value error, "))
                continue
            reason = "missing" if item["type"] == "missing" else "invalid"
            problems.append(f"{str(item['loc'][0]).upper()} ({reason})")
        raise ConfigError(
            f"Can't start: {', '.join(problems)}. For local development, copy .env.example "
            "to .env. In production, set the variable in the host's dashboard."
        ) from None


@lru_cache
def get_settings() -> Settings:
    return load_settings()
