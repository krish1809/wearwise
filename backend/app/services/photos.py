"""Photo uploads: check the file, clean it, resize it, store it, and suggest a colour."""

import io
import threading
import uuid
import warnings
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from PIL import Image, ImageFilter, ImageOps, UnidentifiedImageError
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.adapters.cutout import Cutout
from app.adapters.storage import Storage
from app.engine.color import dominant_color, hex_to_rgb, nearest_family, rgb_to_hex
from app.models import ColorFamily, ItemImage, User

# The formats phones and cameras save, decided by the file's content, not its name.
ALLOWED_FORMATS = {"JPEG": "JPEG", "PNG": "PNG", "WEBP": "WebP", "MPO": "JPEG"}
# The only decoders Pillow tries on an upload. MPO (two-lens phone photos) is opened by the
# JPEG decoder; no other format's parser ever sees the file.
DECODERS = ["JPEG", "PNG", "WEBP"]
# Refuses "decompression bombs": small files that expand to enormous images.
MAX_PIXELS = 50_000_000
MB = 1024 * 1024
FULL_SIZE = 1600
THUMB_SIZE = 400
# Photos uploaded but never saved with an item are removed after this long.
UNATTACHED_FOR = timedelta(days=1)
# How many of those one upload clears, so an upload never waits on a big cleanup.
CLEANUP_BATCH = 50


# A cut-out keeps this much room around the piece, as a share of its longest side.
CUTOUT_MARGIN = 0.03
# Less of the photo than this, and there was no piece to find.
SMALLEST_PIECE = 0.01


# Photos are worked on one at a time: a few at once don't fit in the free server's 512 MB, and
# running out stops the whole API (D82). Others wait this long, then are told to try again.
WAIT_SECONDS = 60.0
_working = threading.Lock()
# One being worked on and four waiting; more are turned away at once, since each one waiting holds
# one of the server's 40 threads.
_places = threading.BoundedSemaphore(5)


class PhotosBusy(Exception):
    """Too many photos are waiting, or the wait was too long."""


@contextmanager
def one_at_a_time() -> Iterator[None]:
    if not _places.acquire(blocking=False):
        raise PhotosBusy
    try:
        if not _working.acquire(timeout=WAIT_SECONDS):
            raise PhotosBusy
        try:
            yield
        finally:
            _working.release()
    finally:
        _places.release()


class AccountGone(Exception):
    """The account was deleted while its photo was being worked on."""


class NothingFound(Exception):
    """No piece stands out from the background."""


class PhotoRejected(Exception):
    """The upload isn't a photo we can use. The message says why, for the person."""


@dataclass(frozen=True)
class ProcessedPhoto:
    full: bytes
    thumb: bytes
    width: int
    height: int
    dominant_hex: str


def too_large(size: int, max_mb: int) -> str | None:
    """The message for a file over the limit, or None if it fits."""
    if size <= max_mb * MB:
        return None
    return f"That file is {size / MB:.1f} MB. Photos can be up to {max_mb} MB."


def open_upload(data: bytes, max_mb: int) -> Image.Image:
    """Check an upload and open it, upright and in RGB. Raises PhotoRejected with the reason.
    Its metadata goes no further: saving without exif= leaves out every tag."""
    message = too_large(len(data), max_mb)
    if message:
        raise PhotoRejected(message)
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            opened = Image.open(io.BytesIO(data), formats=DECODERS)
            if opened.format not in ALLOWED_FORMATS:
                raise PhotoRejected(_NOT_A_PHOTO)
            if opened.width * opened.height > MAX_PIXELS:
                raise PhotoRejected(_TOO_MANY_PIXELS)
            opened.load()
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError) as error:
        raise PhotoRejected(_NOT_A_PHOTO) from error
    except (Image.DecompressionBombError, Image.DecompressionBombWarning) as error:
        raise PhotoRejected(_TOO_MANY_PIXELS) from error

    # Phones store rotation as a tag; apply it, since the tag is dropped when saving.
    return _flatten(ImageOps.exif_transpose(opened))


def process(data: bytes, max_mb: int) -> ProcessedPhoto:
    """Check and convert an upload: upright, no metadata, WebP at two sizes."""
    image = open_upload(data, max_mb)

    full = image.copy()
    full.thumbnail((FULL_SIZE, FULL_SIZE), Image.Resampling.LANCZOS)
    thumb = image.copy()
    thumb.thumbnail((THUMB_SIZE, THUMB_SIZE), Image.Resampling.LANCZOS)
    sample = image.copy()
    sample.thumbnail((64, 64), Image.Resampling.BILINEAR)

    return ProcessedPhoto(
        # Saving without exif= leaves out every tag, including the location.
        full=webp(full, quality=82),
        thumb=webp(thumb, quality=78),
        width=full.width,
        height=full.height,
        dominant_hex=rgb_to_hex(dominant_color(list(_rgb_pixels(sample)), *sample.size)),
    )


def cut_out(data: bytes, cutout: Cutout) -> ProcessedPhoto:
    """A stored photo without its background, cropped to the piece, at two sizes. Raises
    NothingFound when no piece stands out."""
    image = _flatten(Image.open(io.BytesIO(data), formats=["WEBP"]))
    # Firm up the edge: faint leftovers of the background go, and the piece is solid.
    mask = cutout.mask(image).point(lambda value: max(0, min(255, (value - 64) * 2)))
    piece = mask.point(lambda value: 255 if value > 127 else 0)
    box = piece.getbbox()
    if box is None or piece.histogram()[255] < SMALLEST_PIECE * image.width * image.height:
        raise NothingFound

    margin = round(max(box[2] - box[0], box[3] - box[1]) * CUTOUT_MARGIN)
    box = (
        max(0, box[0] - margin),
        max(0, box[1] - margin),
        min(image.width, box[2] + margin),
        min(image.height, box[3] + margin),
    )
    image, mask = image.crop(box), mask.crop(box)

    # A thin light edge around the piece, or a black shirt would vanish on dark mode's tiles.
    edge = mask.filter(ImageFilter.GaussianBlur(max(1, max(image.size) * 0.006)))
    full = Image.new("RGBA", image.size, (255, 255, 255, 0))
    full.putalpha(edge.point(lambda value: min(255, value * 3) * 150 // 255))
    solid = image.convert("RGBA")
    solid.putalpha(mask)
    full.alpha_composite(solid)
    thumb = full.copy()
    thumb.thumbnail((THUMB_SIZE, THUMB_SIZE), Image.Resampling.LANCZOS)

    # The colour is measured from the piece alone, so the background can't be mistaken for it.
    sample = solid.resize((64, 64), Image.Resampling.NEAREST)
    kept = sample.getchannel("A").tobytes()
    pixels = [
        pixel
        for pixel, alpha in zip(_rgb_pixels(sample.convert("RGB")), kept, strict=True)
        if alpha > 200
    ]
    if not pixels:
        raise NothingFound
    return ProcessedPhoto(
        full=webp(full, quality=82),
        thumb=webp(thumb, quality=78),
        width=full.width,
        height=full.height,
        # One row: with no middle or border, the most common colour wins.
        dominant_hex=rgb_to_hex(dominant_color(pixels, len(pixels), 1)),
    )


def on_white(data: bytes) -> bytes:
    """A stored photo with any transparency laid on white."""
    image = Image.open(io.BytesIO(data), formats=["WEBP"])
    return data if image.mode == "RGB" else webp(_flatten(image), quality=78)


_NOT_A_PHOTO = "That file isn't a photo WearWise can read. Use a JPEG, PNG, or WebP image."
_TOO_MANY_PIXELS = "That photo has too many pixels to process. Use one under 50 megapixels."


def _flatten(image: Image.Image) -> Image.Image:
    """RGB, with any transparency laid on white."""
    if image.mode in ("RGBA", "LA") or (image.mode == "P" and "transparency" in image.info):
        rgba = image.convert("RGBA")
        background = Image.new("RGB", rgba.size, (255, 255, 255))
        background.paste(rgba, mask=rgba.getchannel("A"))
        return background
    return image.convert("RGB")


def webp(image: Image.Image, quality: int) -> bytes:
    buffer = io.BytesIO()
    image.save(buffer, format="WEBP", quality=quality, method=4)
    return buffer.getvalue()


def _rgb_pixels(image: Image.Image) -> list[tuple[int, int, int]]:
    data = image.tobytes()
    return [(data[i], data[i + 1], data[i + 2]) for i in range(0, len(data), 3)]


def suggest_family(db: Session, dominant_hex: str) -> str | None:
    """The colour family closest to the photo's main colour."""
    families = [(id_, hex_) for id_, hex_ in db.execute(select(ColorFamily.id, ColorFamily.hex))]
    usable = [(id_, hex_) for id_, hex_ in families if hex_]
    return nearest_family(hex_to_rgb(dominant_hex), usable) if usable else None


def save_upload(db: Session, storage: Storage, user: User, photo: ProcessedPhoto) -> ItemImage:
    """Store both sizes, then record them. The files are written before the database row, so a
    failed write leaves no row pointing at nothing. Raises AccountGone, with the files deleted
    again, if the account was deleted meanwhile."""
    image_id = uuid.uuid7()
    prefix = f"users/{user.id}/{image_id}"
    storage.put(f"{prefix}/full.webp", photo.full, "image/webp")
    storage.put(f"{prefix}/thumb.webp", photo.thumb, "image/webp")
    image = ItemImage(
        id=image_id,
        user_id=user.id,
        storage_key=f"{prefix}/full.webp",
        thumb_key=f"{prefix}/thumb.webp",
        width=photo.width,
        height=photo.height,
        dominant_hex=photo.dominant_hex,
    )
    db.add(image)
    try:
        db.flush()
    except IntegrityError as error:
        # Deleting the account couldn't see these files yet, and no row will point to them.
        db.rollback()
        storage.delete([f"{prefix}/full.webp", f"{prefix}/thumb.webp"])
        raise AccountGone from error
    return image


def find_photo(db: Session, user: User, image_id: uuid.UUID) -> ItemImage | None:
    query = select(ItemImage).where(ItemImage.id == image_id, ItemImage.user_id == user.id)
    return db.scalar(query)


def remove_unattached(db: Session, limit: int = CLEANUP_BATCH) -> list[str]:
    """Delete photos (anyone's) that were uploaded over a day ago but never saved with an item
    or a shopping candidate, a batch at a time. Returns the storage keys, to delete once the
    change is committed."""
    cutoff = datetime.now(UTC) - UNATTACHED_FOR
    stale = list(
        db.scalars(
            select(ItemImage)
            .where(
                ItemImage.item_id.is_(None),
                ItemImage.candidate_id.is_(None),
                ItemImage.created_at < cutoff,
            )
            .order_by(ItemImage.created_at)
            .limit(limit)
        )
    )
    keys = [key for image in stale for key in (image.storage_key, image.thumb_key)]
    for image in stale:
        db.delete(image)
    db.flush()
    return keys
