"""Photo uploads, and the photos themselves, only for the person who uploaded them."""

import logging
import uuid
from datetime import timedelta
from typing import Annotated, Literal

from fastapi import APIRouter, File, Response, UploadFile, status
from pydantic import BaseModel

from app.adapters.cutout import CutoutFailed
from app.adapters.storage import StorageError
from app.api.deps import CurrentUser, CutoutDep, SessionDep, SettingsDep, StorageDep
from app.api.errors import ApiError, error_responses
from app.models import ItemImage
from app.services import photos, rate_limit

log = logging.getLogger(__name__)

router = APIRouter(prefix="/photos", tags=["photos"])

UPLOADS_PER_USER = rate_limit.Limit(attempts=120, window=timedelta(hours=1))
CUTOUTS_PER_USER = rate_limit.Limit(attempts=60, window=timedelta(hours=1))


class PhotoOut(BaseModel):
    id: uuid.UUID
    url: str
    thumb_url: str
    width: int
    height: int
    # The main colour measured in the photo, and the nearest colour family.
    dominant_hex: str | None
    suggested_color: str | None

    @classmethod
    def build(cls, image: ItemImage, suggested: str | None = None) -> PhotoOut:
        return cls(
            id=image.id,
            url=f"/api/v1/photos/{image.id}/full",
            thumb_url=f"/api/v1/photos/{image.id}/thumb",
            width=image.width,
            height=image.height,
            dominant_hex=image.dominant_hex,
            suggested_color=suggested,
        )


def busy() -> ApiError:
    message = "Other photos are being worked on. Try again in a minute."
    return ApiError(503, "photos_busy", message)


def _account_gone() -> ApiError:
    return ApiError(401, "not_authenticated", "Log in to continue.")


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    response_model=PhotoOut,
    responses=error_responses(401, 403, 413, 422, 429, 503),
)
def upload_photo(
    file: Annotated[UploadFile, File(description="A JPEG, PNG, or WebP photo")],
    user: CurrentUser,
    db: SessionDep,
    storage: StorageDep,
    settings: SettingsDep,
) -> PhotoOut:
    """Upload a photo before saving the item, so the colour can be suggested from it."""
    try:
        rate_limit.hit(db, f"upload:user:{user.id}", UPLOADS_PER_USER)
    except rate_limit.RateLimited as error:
        db.commit()
        raise ApiError(429, "rate_limited", "Too many uploads. Try again in an hour.") from error
    db.commit()

    # The server has the whole upload by now, so its size is known before reading it.
    oversized = photos.too_large(file.size or 0, settings.max_upload_mb)
    if oversized:
        raise ApiError(413, "photo_too_large", oversized, fields={"file": oversized})
    try:
        # Read only when it's this photo's turn, so those waiting don't fill the memory.
        with photos.one_at_a_time():
            # One byte past the limit is enough to catch a file whose size wasn't reported.
            data = file.file.read(settings.max_upload_mb * photos.MB + 1)
            processed = photos.process(data, settings.max_upload_mb)
    except photos.PhotosBusy as error:
        raise busy() from error
    except photos.PhotoRejected as error:
        message = str(error)
        raise ApiError(422, "photo_rejected", message, fields={"file": message}) from error

    stale = photos.remove_unattached(db)
    try:
        image = photos.save_upload(db, storage, user, processed)
    except photos.AccountGone as error:
        raise _account_gone() from error
    except StorageError as error:
        db.rollback()
        raise ApiError(
            503, "storage_unavailable", "Couldn't save the photo. Try again in a moment."
        ) from error
    suggested = photos.suggest_family(db, processed.dominant_hex)
    db.commit()
    storage.delete(stale)
    return PhotoOut.build(image, suggested)


@router.post(
    "/{photo_id}/cutout",
    status_code=status.HTTP_201_CREATED,
    response_model=PhotoOut,
    responses=error_responses(401, 403, 404, 422, 429, 503),
)
def remove_background(
    photo_id: uuid.UUID,
    user: CurrentUser,
    db: SessionDep,
    storage: StorageDep,
    cutout: CutoutDep,
) -> PhotoOut:
    """A new photo of the piece without its background. The original isn't changed: save the
    item with the new photo's id to use it."""
    original = photos.find_photo(db, user, photo_id)
    if original is None:
        raise ApiError(404, "photo_not_found", "That photo doesn't exist.")
    key = original.storage_key
    try:
        rate_limit.hit(db, f"cutout:user:{user.id}", CUTOUTS_PER_USER)
    except rate_limit.RateLimited as error:
        db.commit()
        message = "That's a lot of photos at once. Try again in an hour."
        raise ApiError(429, "rate_limited", message) from error
    # Nothing is held open while the photo is worked on.
    db.commit()

    try:
        data = storage.get(key)
        if data is None:
            raise ApiError(404, "photo_not_found", "That photo doesn't exist.")
        with photos.one_at_a_time():
            processed = photos.cut_out(data, cutout)
        image = photos.save_upload(db, storage, user, processed)
    except photos.NothingFound as error:
        message = (
            "Couldn't tell the piece from its background. Your photo is unchanged; "
            "a plainer background may help."
        )
        raise ApiError(422, "nothing_found", message) from error
    except photos.PhotosBusy as error:
        raise busy() from error
    except photos.AccountGone as error:
        raise _account_gone() from error
    except (CutoutFailed, StorageError) as error:
        db.rollback()
        log.warning("Couldn't remove a background", exc_info=True)
        message = "Couldn't remove the background. Try again in a moment."
        raise ApiError(503, "cutout_unavailable", message) from error
    suggested = photos.suggest_family(db, processed.dominant_hex)
    db.commit()
    return PhotoOut.build(image, suggested)


@router.get(
    "/{photo_id}/{size}",
    response_class=Response,
    responses={
        200: {"content": {"image/webp": {}}, "description": "The photo"},
        **error_responses(401, 404, 503),
    },
)
def get_photo(
    photo_id: uuid.UUID,
    size: Literal["thumb", "full"],
    user: CurrentUser,
    db: SessionDep,
    storage: StorageDep,
) -> Response:
    """The photo, if it's this person's. Anyone else gets the same 404 as for no photo."""
    image = photos.find_photo(db, user, photo_id)
    if image is None:
        raise ApiError(404, "photo_not_found", "That photo doesn't exist.")
    key = image.thumb_key if size == "thumb" else image.storage_key
    try:
        data = storage.get(key)
    except StorageError as error:
        raise ApiError(
            503, "storage_unavailable", "Couldn't load the photo. Try again in a moment."
        ) from error
    if data is None:
        raise ApiError(404, "photo_not_found", "That photo doesn't exist.")
    # A key is never reused, so the file under it never changes and the browser can keep it,
    # which also means Backblaze sends each photo to each device about once.
    return Response(
        data,
        media_type="image/webp",
        headers={"Cache-Control": "private, max-age=31536000, immutable"},
    )
