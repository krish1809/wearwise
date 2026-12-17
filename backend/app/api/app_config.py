"""What a phone app reads before anything else (M14): for its platform, the oldest version
that still works and the newest one, and where to get it; which features are on here; and a
short note to show, if there is one. Public, and the same for everyone, so caches may keep it
for 5 minutes. The values are Render settings (Settings.app_*), so changing one needs no
deploy. Nothing is invented: a store link stays null until the apps are in the stores."""

from fastapi import APIRouter, Response
from pydantic import BaseModel

from app.api.deps import AIDep, GoogleDep, SettingsDep

router = APIRouter(prefix="/app", tags=["app"])

CACHE = "public, max-age=300"


class PlatformOut(BaseModel):
    # An app older than this must update before it can be used; null: any version works.
    min_version: str | None
    latest_version: str | None
    store_url: str | None


class PlatformsOut(BaseModel):
    android: PlatformOut
    ios: PlatformOut


class FeaturesOut(BaseModel):
    # Sign in with Google from the app: set up here, and the app may be handed its code.
    google: bool
    # The stylist and photo tagging are set up here. Whether one person can use them now (the
    # day's spend cap) is /ai/status.
    stylist: bool
    # Email can go out (confirming an address, a new password, the weekly picks).
    email: bool


class AppConfigOut(BaseModel):
    platforms: PlatformsOut
    features: FeaturesOut
    message: str | None


@router.get("/config", response_model=AppConfigOut)
def app_config(
    response: Response, settings: SettingsDep, google: GoogleDep, ai: AIDep
) -> AppConfigOut:
    """What the app needs to know first: versions, features, and a note."""
    response.headers["Cache-Control"] = CACHE
    return AppConfigOut(
        platforms=PlatformsOut(
            android=PlatformOut(
                min_version=settings.app_min_version_android,
                latest_version=settings.app_latest_version_android,
                store_url=settings.app_store_url_android,
            ),
            ios=PlatformOut(
                min_version=settings.app_min_version_ios,
                latest_version=settings.app_latest_version_ios,
                store_url=settings.app_store_url_ios,
            ),
        ),
        features=FeaturesOut(
            google=google is not None and settings.google_for_apps,
            stylist=ai is not None,
            email=settings.email_set_up,
        ),
        message=settings.app_message,
    )
