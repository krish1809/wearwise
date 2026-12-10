"""The profile photo (M13): one per account, private, and shown only to its owner.

An upload goes through the same checks as an item photo (services/photos.py): the format is
decided by the content, only three decoders are tried, the size and pixel limits apply, it's
turned upright, and its metadata, including any location, is dropped. Then it's cropped to a
centred square and stored at two sizes.

It's kept apart from item photos on purpose: an unattached item photo can be sent to the model
provider for tagging, and a profile photo never is.
"""

import uuid
from collections.abc import Iterable
from datetime import datetime, timedelta

from PIL import Image, ImageOps
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.adapters.storage import Storage
from app.models import ProfilePhoto, User
from app.services import photos

# 512 px for Settings and 128 px for the avatar menu: sharp on a 3x phone screen at about
# 170 px and 40 px across.
SIZES = ("512", "128")
PENDING = "pending"
CURRENT = "current"
REMOVED = "removed"
# Rows of uploads that never finished, and of replaced or removed photos, are cleared after
# this long, with their files.
LEFT_FOR = timedelta(days=1)


def process(data: bytes, max_mb: int) -> dict[str, bytes]:
    """Check an upload, crop it to a centred square, and encode each size as WebP."""
    image = photos.open_upload(data, max_mb)
    return {
        size: photos.webp(
            ImageOps.fit(image, (int(size), int(size)), Image.Resampling.LANCZOS), quality=82
        )
        for size in SIZES
    }


def key(photo: ProfilePhoto, size: str) -> str:
    # Its own prefix, so a profile photo's files never mix with item photos'.
    return f"users/{photo.user_id}/profile/{photo.id}/{size}.webp"


def keys(found: Iterable[ProfilePhoto]) -> list[str]:
    return [key(photo, size) for photo in found for size in SIZES]


def current(db: Session, user_id: uuid.UUID) -> ProfilePhoto | None:
    return db.scalar(
        select(ProfilePhoto).where(ProfilePhoto.user_id == user_id, ProfilePhoto.status == CURRENT)
    )


def start(db: Session, user: User) -> ProfilePhoto:
    """Record a new upload as pending before any file is stored, so housekeeping can find its
    files if the upload never finishes."""
    photo = ProfilePhoto(id=uuid.uuid7(), user_id=user.id, status=PENDING)
    db.add(photo)
    db.flush()
    return photo


def store(storage: Storage, photo: ProfilePhoto, files: dict[str, bytes]) -> None:
    for size, data in files.items():
        storage.put(key(photo, size), data, "image/webp")


class AccountGone(Exception):
    """The account was deleted, in another tab, while its photo was being stored."""


def make_current(db: Session, user: User, photo: ProfilePhoto) -> list[str]:
    """Make a stored upload the current photo. Returns the replaced photo's files, to delete
    once this is committed. Raises AccountGone if the account was deleted meanwhile, which also
    deleted the upload's row: its files are then the caller's to delete."""
    replaced = _retire(db, user)
    if replaced is None:
        raise AccountGone
    photo.status = CURRENT
    db.flush()
    return keys(replaced)


def remove(db: Session, user: User) -> list[str] | None:
    """Remove the current photo. Returns its files, to delete once this is committed, or None
    if there's no photo."""
    removed = _retire(db, user)
    return keys(removed) if removed else None


def _retire(db: Session, user: User) -> list[ProfilePhoto] | None:
    """Mark the current photo removed. None if the account no longer exists."""
    # Locking the person's row makes two uploads at once take turns, so they can't both
    # become current.
    if db.scalar(select(User.id).where(User.id == user.id).with_for_update()) is None:
        return None
    found = list(
        db.scalars(
            select(ProfilePhoto).where(
                ProfilePhoto.user_id == user.id, ProfilePhoto.status == CURRENT
            )
        )
    )
    for photo in found:
        photo.status = REMOVED
    # Before anything else becomes current: only one current photo is allowed at a time.
    db.flush()
    return found


def every_key(db: Session, user: User) -> list[str]:
    """The files of all the person's profile photos, in any state, for deleting the account."""
    return keys(db.scalars(select(ProfilePhoto).where(ProfilePhoto.user_id == user.id)))


def remove_leftovers(db: Session, now: datetime, limit: int) -> list[str]:
    """Delete the rows, anyone's, of uploads that never finished and of photos replaced or
    removed, over a day ago, a batch at a time. Returns their files, to delete once this is
    committed. A replaced or removed photo's files were deleted already, so for those this is
    only a retry."""
    stale = list(
        db.scalars(
            select(ProfilePhoto)
            .where(ProfilePhoto.status != CURRENT, ProfilePhoto.updated_at < now - LEFT_FOR)
            .order_by(ProfilePhoto.updated_at)
            .limit(limit)
        )
    )
    if stale:
        db.execute(delete(ProfilePhoto).where(ProfilePhoto.id.in_([p.id for p in stale])))
    return keys(stale)
