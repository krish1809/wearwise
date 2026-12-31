"""The logged-in person's profile and profile photo, and finishing or skipping onboarding."""

import uuid
from datetime import timedelta
from typing import Annotated, Literal

from fastapi import APIRouter, File, Response, UploadFile, status
from pydantic import AfterValidator, BaseModel, ConfigDict, Field

from app.adapters.storage import StorageError
from app.api.deps import CurrentUser, SessionDep, SettingsDep, StorageDep
from app.api.errors import ApiError, error_responses
from app.api.fields import Amount, IdList, ShortText, centimetres, required_text
from app.api.photos import busy
from app.models import Profile, ProfilePhoto
from app.services import photos, profile_photos, rate_limit
from app.services import profile as profiles

router = APIRouter(tags=["profile"])

PHOTO_UPLOADS_PER_USER = rate_limit.Limit(attempts=20, window=timedelta(hours=1))


class Measurements(BaseModel):
    """Body measurements in cm. The app converts to inches for display only."""

    model_config = ConfigDict(extra="forbid")

    chest: Annotated[float | None, AfterValidator(centimetres(50, 200))] = None
    waist: Annotated[float | None, AfterValidator(centimetres(40, 200))] = None
    hips: Annotated[float | None, AfterValidator(centimetres(50, 200))] = None
    shoulder: Annotated[float | None, AfterValidator(centimetres(25, 80))] = None
    inseam: Annotated[float | None, AfterValidator(centimetres(40, 120))] = None


class SizeChoice(BaseModel):
    model_config = ConfigDict(extra="forbid")

    # As written on the label ("M", "32", "9"). Never converted between systems.
    label: Annotated[
        str, AfterValidator(required_text(20, "Enter a size, or leave the whole size empty."))
    ]
    system: str | None = None


class Sizes(BaseModel):
    model_config = ConfigDict(extra="forbid")

    top: SizeChoice | None = None
    bottom: SizeChoice | None = None
    shoe: SizeChoice | None = None


class ProfileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    sections: list[str]
    city: str | None
    units: Literal["cm", "in"]
    currency: str
    height_cm: float | None
    measurements: Measurements
    sizes: Sizes
    fit_preference: str | None
    style_profile_ids: list[str]
    preferred_colors: list[str]
    avoided_colors: list[str]
    occasion_ids: list[str]
    # Minor units (paise).
    budget_monthly: int | None
    category_budgets: dict[str, int]
    onboarding_step: int
    onboarding_skipped: bool
    # The place chosen for `city`, for the forecast.
    latitude: float | None
    longitude: float | None
    # hot, mild, cold, or rainy: used when there's no forecast. Null: go by the season.
    manual_weather: Literal["hot", "mild", "cold", "rainy"] | None
    # The usual occasion for each weekday, "0" (Monday) to "6" (Sunday).
    weekday_occasions: dict[str, str]
    # 0 (Monday) to 6: the planner counts everything clean again from that day.
    laundry_weekday: int | None
    # True when Home should offer to finish setting up: onboarding was skipped, and the
    # reminder hasn't been dismissed.
    show_onboarding_reminder: bool

    @classmethod
    def build(cls, profile: Profile) -> ProfileOut:
        stored = {
            name: getattr(profile, name) for name in cls.model_fields if hasattr(profile, name)
        }
        reminder = profile.onboarding_skipped and profile.onboarding_reminder_dismissed_at is None
        return cls.model_validate({**stored, "show_onboarding_reminder": reminder})


class ProfileUpdate(BaseModel):
    """Only the fields sent are changed. Null clears a field."""

    model_config = ConfigDict(extra="forbid")

    sections: IdList = None
    city: ShortText = None
    units: Literal["cm", "in"] | None = None
    height_cm: Annotated[float | None, AfterValidator(centimetres(50, 250))] = None
    measurements: Measurements | None = None
    sizes: Sizes | None = None
    fit_preference: str | None = None
    style_profile_ids: IdList = None
    preferred_colors: IdList = None
    avoided_colors: IdList = None
    occasion_ids: IdList = None
    budget_monthly: Amount | None = None
    category_budgets: dict[str, Amount] | None = None
    onboarding_step: int | None = Field(default=None, ge=0, le=profiles.ONBOARDING_STEPS)
    # Sent with `city` when a place is chosen from the search.
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    manual_weather: Literal["hot", "mild", "cold", "rainy"] | None = None
    weekday_occasions: dict[str, str] | None = None
    laundry_weekday: int | None = Field(default=None, ge=0, le=6)


class FinishOnboardingRequest(BaseModel):
    # True for "Skip all": Home then offers, once, to finish setting up.
    skipped: bool


@router.get("/profile", response_model=ProfileOut, responses=error_responses(401))
def get_profile(user: CurrentUser, db: SessionDep) -> ProfileOut:
    profile = profiles.get_or_create_profile(db, user)
    db.commit()
    return ProfileOut.build(profile)


@router.patch("/profile", response_model=ProfileOut, responses=error_responses(401, 403, 422))
def update_profile(body: ProfileUpdate, user: CurrentUser, db: SessionDep) -> ProfileOut:
    """Change some answers. Send only the fields that changed; null clears one."""
    changes = body.model_dump(exclude_unset=True)
    for name in ("units", "onboarding_step"):
        # These always have a value; null leaves them as they are.
        if name in changes and changes[name] is None:
            del changes[name]
    for name in ("measurements", "sizes"):
        if changes.get(name) is not None:
            # Keep only the parts given, so the stored object has no null placeholders.
            changes[name] = getattr(body, name).model_dump(exclude_none=True)
    try:
        profile = profiles.update_profile(db, user, changes)
    except profiles.ProfileInvalid as error:
        raise ApiError(
            422, "invalid_input", "Check the highlighted fields.", fields=error.fields
        ) from error
    db.commit()
    return ProfileOut.build(profile)


@router.post(
    "/onboarding/finish",
    status_code=status.HTTP_204_NO_CONTENT,
    responses=error_responses(401, 403, 422),
)
def finish_onboarding(body: FinishOnboardingRequest, user: CurrentUser, db: SessionDep) -> None:
    """Mark onboarding done, whether every step was answered or skipped."""
    profiles.finish_onboarding(db, user, skipped=body.skipped)
    db.commit()


@router.post(
    "/onboarding/reminder/dismiss",
    status_code=status.HTTP_204_NO_CONTENT,
    responses=error_responses(401, 403),
)
def dismiss_onboarding_reminder(user: CurrentUser, db: SessionDep) -> None:
    """Stop offering to finish setting up."""
    profiles.dismiss_onboarding_reminder(db, user)
    db.commit()


class ProfilePhotoOut(BaseModel):
    """The profile photo, at addresses only its owner can open."""

    id: uuid.UUID
    # 512 px square, for Settings.
    url: str
    # 128 px square, for the avatar menu.
    thumb_url: str

    @classmethod
    def build(cls, photo: ProfilePhoto) -> ProfilePhotoOut:
        address = f"/api/v1/profile/photo/{photo.id}"
        return cls(id=photo.id, url=f"{address}/512", thumb_url=f"{address}/128")


@router.put(
    "/profile/photo",
    response_model=ProfilePhotoOut,
    responses=error_responses(401, 403, 409, 413, 422, 429, 503),
)
def upload_profile_photo(
    file: Annotated[UploadFile, File(description="A JPEG, PNG, or WebP photo")],
    user: CurrentUser,
    db: SessionDep,
    storage: StorageDep,
    settings: SettingsDep,
) -> ProfilePhotoOut:
    """Add or replace the profile photo. It's cropped to a centred square, its metadata is
    removed, and a replaced photo's files are deleted."""
    if user.is_demo:
        raise ApiError(
            409, "demo_account", "A demo account can't have a photo. Make your own account first."
        )
    try:
        rate_limit.hit(db, f"profile-photo:user:{user.id}", PHOTO_UPLOADS_PER_USER)
    except rate_limit.RateLimited as error:
        db.commit()
        minutes = max(1, round(error.retry_after_seconds / 60))
        raise ApiError(
            429,
            "rate_limited",
            f"Too many photo uploads. Try again in {minutes} minute{'s' if minutes != 1 else ''}.",
            headers={"Retry-After": str(error.retry_after_seconds)},
        ) from error
    db.commit()

    # The server has the whole upload by now, so its size is known before reading it.
    oversized = photos.too_large(file.size or 0, settings.max_upload_mb)
    if oversized:
        raise ApiError(413, "photo_too_large", oversized, fields={"file": oversized})
    try:
        with photos.one_at_a_time():
            # One byte past the limit is enough to catch a file whose size wasn't reported.
            data = file.file.read(settings.max_upload_mb * photos.MB + 1)
            files = profile_photos.process(data, settings.max_upload_mb)
    except photos.PhotosBusy as error:
        raise busy() from error
    except photos.PhotoRejected as error:
        message = str(error)
        raise ApiError(422, "photo_rejected", message, fields={"file": message}) from error

    photo = profile_photos.start(db, user)
    db.commit()
    try:
        profile_photos.store(storage, photo, files)
    except StorageError as error:
        # The pending row stays, and housekeeping clears it and any file written a day later.
        raise ApiError(
            503, "storage_unavailable", "Couldn't save the photo. Try again in a moment."
        ) from error
    try:
        replaced = profile_photos.make_current(db, user, photo)
    except profile_photos.AccountGone as error:
        # Deleting the account deleted this upload's row but couldn't see its files yet.
        stored = profile_photos.keys([photo])
        db.rollback()
        storage.delete(stored)
        raise ApiError(401, "not_authenticated", "Log in to continue.") from error
    db.commit()
    storage.delete(replaced)
    return ProfilePhotoOut.build(photo)


@router.delete(
    "/profile/photo",
    status_code=status.HTTP_204_NO_CONTENT,
    responses=error_responses(401, 403, 404),
)
def remove_profile_photo(user: CurrentUser, db: SessionDep, storage: StorageDep) -> None:
    """Remove the profile photo and delete its files. The initials show again."""
    removed = profile_photos.remove(db, user)
    if removed is None:
        raise ApiError(404, "photo_not_found", "There's no profile photo to remove.")
    db.commit()
    storage.delete(removed)


@router.get(
    "/profile/photo/{photo_id}/{size}",
    response_class=Response,
    responses={
        200: {"content": {"image/webp": {}}, "description": "The photo"},
        **error_responses(401, 404, 503),
    },
)
def get_profile_photo(
    photo_id: uuid.UUID,
    size: Literal["512", "128"],
    user: CurrentUser,
    db: SessionDep,
    storage: StorageDep,
) -> Response:
    """The profile photo, only for its owner and only while it's current. Anyone else gets
    the same 404 as for no photo."""
    photo = profile_photos.current(db, user.id)
    if photo is None or photo.id != photo_id:
        raise ApiError(404, "photo_not_found", "That photo doesn't exist.")
    try:
        data = storage.get(profile_photos.key(photo, size))
    except StorageError as error:
        raise ApiError(
            503, "storage_unavailable", "Couldn't load the photo. Try again in a moment."
        ) from error
    if data is None:
        raise ApiError(404, "photo_not_found", "That photo doesn't exist.")
    # A new photo gets a new id, so the file at this address never changes.
    return Response(
        data,
        media_type="image/webp",
        headers={"Cache-Control": "private, max-age=31536000, immutable"},
    )
