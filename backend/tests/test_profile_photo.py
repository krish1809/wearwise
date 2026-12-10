"""The profile photo (M13): private to its owner, cleaned of metadata, cropped square, replaced
and removed with its files, refused for demo accounts, and out of the tagging route's reach."""

import io
import uuid
from datetime import UTC, datetime, timedelta

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from photo_support import photo_bytes
from PIL import Image
from sqlalchemy import delete, select, update
from sqlalchemy.orm import Session

from app.adapters.ai.fake import FakeAI
from app.adapters.storage import MemoryStorage, StorageError
from app.api import profile as profile_api
from app.core.config import Settings, get_settings
from app.models import ProfilePhoto, User
from app.services import housekeeping, photos, profile_photos, rate_limit

PHOTO = "/api/v1/profile/photo"
ME = "/api/v1/auth/me"


def put(client: TestClient, data: bytes, name: str = "me.png", kind: str = "image/png"):  # type: ignore[no-untyped-def]
    return client.put(PHOTO, files={"file": (name, data, kind)})


def profile_files(storage: MemoryStorage) -> list[str]:
    return sorted(key for key in storage.files if "/profile/" in key)


def test_a_photo_is_cropped_square_at_two_sizes_and_comes_with_the_account(
    sam: TestClient, storage: MemoryStorage
) -> None:
    response = put(sam, photo_bytes(size=(1200, 900)))

    assert response.status_code == 200, response.text
    photo = response.json()
    assert sam.get(ME).json()["photo"] == photo
    for url, size in ((photo["url"], 512), (photo["thumb_url"], 128)):
        got = sam.get(url)
        assert got.headers["content-type"] == "image/webp"
        # A new photo gets a new address, so the browser can keep each one.
        assert got.headers["cache-control"] == "private, max-age=31536000, immutable"
        image = Image.open(io.BytesIO(got.content))
        assert (image.format, image.size) == ("WEBP", (size, size))
    assert len(profile_files(storage)) == 2


def test_only_its_owner_can_see_or_remove_it(sam: TestClient, ana: TestClient) -> None:
    photo = put(sam, photo_bytes()).json()

    assert ana.get(photo["url"]).status_code == 404
    assert ana.get(photo["thumb_url"]).status_code == 404
    assert ana.delete(PHOTO).status_code == 404
    assert ana.get(ME).json()["photo"] is None
    assert sam.get(photo["url"]).status_code == 200


def test_the_format_is_decided_by_the_content_not_the_name(sam: TestClient) -> None:
    png_named_jpeg = put(sam, photo_bytes(fmt="PNG"), "me.jpg", "image/jpeg")
    text_named_jpeg = put(sam, b"not a photo at all", "me.jpg", "image/jpeg")

    assert png_named_jpeg.status_code == 200
    assert text_named_jpeg.status_code == 422
    assert text_named_jpeg.json()["error"]["fields"]["file"] == (
        "That file isn't a photo WearWise can read. Use a JPEG, PNG, or WebP image."
    )


def test_files_too_big_or_with_too_many_pixels_are_refused(
    app: FastAPI, sam: TestClient, storage: MemoryStorage, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(photos, "MAX_PIXELS", 100 * 100)
    many = put(sam, photo_bytes(size=(200, 200)))

    app.dependency_overrides[get_settings] = lambda: Settings(
        _env_file=None, database_url="postgresql://unused", max_upload_mb=1
    )
    big = put(sam, b"\0" * (1024 * 1024 * 3 // 2))

    assert many.status_code == 422
    assert "too many pixels" in many.json()["error"]["message"]
    assert big.status_code == 413
    assert big.json()["error"]["message"] == "That file is 1.5 MB. Photos can be up to 1 MB."
    assert profile_files(storage) == []


def test_location_and_other_metadata_are_removed(sam: TestClient, storage: MemoryStorage) -> None:
    exif = Image.Exif()
    exif[0x010F] = "PhoneMaker"  # camera make
    exif[0x8825] = {1: "N", 2: (12.0, 58.0, 0.0)}  # GPS position

    response = put(sam, photo_bytes(fmt="JPEG", exif=exif), "me.jpg", "image/jpeg")

    assert response.status_code == 200
    for key in profile_files(storage):
        data = storage.files[key]
        assert not Image.open(io.BytesIO(data)).getexif()
        assert b"PhoneMaker" not in data


def test_a_sideways_phone_photo_is_turned_upright_before_it_is_cropped(sam: TestClient) -> None:
    # 400 x 300, with a red band down the left side, tagged "turn 90 degrees to display".
    # Upright, the band runs across the top; cropped without turning, it would be at the left.
    image = Image.new("RGB", (400, 300), (255, 255, 255))
    image.paste((200, 0, 0), (0, 0, 100, 300))
    exif = Image.Exif()
    exif[0x0112] = 6  # orientation
    buffer = io.BytesIO()
    image.save(buffer, format="JPEG", exif=exif, quality=95)

    photo = put(sam, buffer.getvalue(), "me.jpg", "image/jpeg").json()

    stored = Image.open(io.BytesIO(sam.get(photo["url"]).content)).convert("RGB")
    top = stored.getpixel((256, 10))
    bottom = stored.getpixel((256, 500))
    assert isinstance(top, tuple) and isinstance(bottom, tuple)
    assert top[0] > 150 and top[1] < 80
    assert min(bottom) > 200


def test_replacing_it_deletes_the_old_files(
    sam: TestClient, storage: MemoryStorage, db: Session
) -> None:
    first = put(sam, photo_bytes()).json()
    second = put(sam, photo_bytes(garment=(120, 30, 30))).json()

    assert second["id"] != first["id"]
    assert sam.get(first["url"]).status_code == 404
    files = profile_files(storage)
    assert len(files) == 2 and all(second["id"] in key for key in files)
    statuses = {str(photo.id): photo.status for photo in db.scalars(select(ProfilePhoto))}
    assert statuses == {first["id"]: "removed", second["id"]: "current"}


def test_removing_it_deletes_its_files_and_brings_the_initials_back(
    sam: TestClient, storage: MemoryStorage
) -> None:
    photo = put(sam, photo_bytes()).json()

    assert sam.delete(PHOTO).status_code == 204
    assert profile_files(storage) == []
    assert sam.get(ME).json()["photo"] is None
    assert sam.get(photo["url"]).status_code == 404
    assert sam.delete(PHOTO).status_code == 404


def test_a_demo_account_cant_add_one(client: TestClient, storage: MemoryStorage) -> None:
    """It would be a stranger's photo with no account behind it."""
    client.post("/api/v1/auth/demo", json={"section": "womenswear"})

    response = put(client, photo_bytes())

    assert response.status_code == 409
    assert response.json()["error"]["code"] == "demo_account"
    assert profile_files(storage) == []


def test_uploads_are_limited_with_the_time_to_wait(
    sam: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(
        profile_api,
        "PHOTO_UPLOADS_PER_USER",
        rate_limit.Limit(attempts=2, window=timedelta(hours=1)),
    )

    allowed = [put(sam, photo_bytes()).status_code for _ in range(2)]
    limited = put(sam, photo_bytes())

    assert allowed == [200, 200]
    assert limited.status_code == 429
    assert int(limited.headers["retry-after"]) > 0


def test_when_storage_is_down_the_old_photo_stays(
    sam: TestClient, storage: MemoryStorage, db: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    photo = put(sam, photo_bytes()).json()

    def unreachable(key: str, data: bytes, content_type: str) -> None:
        raise StorageError("timed out")

    monkeypatch.setattr(storage, "put", unreachable)
    response = put(sam, photo_bytes())

    assert response.status_code == 503
    assert response.json()["error"]["code"] == "storage_unavailable"
    assert sam.get(ME).json()["photo"]["id"] == photo["id"]
    # The unfinished upload is left for housekeeping.
    assert sorted(p.status for p in db.scalars(select(ProfilePhoto))) == ["current", "pending"]


def test_an_upload_that_finishes_after_the_account_is_deleted_leaves_no_files(
    sam: TestClient, storage: MemoryStorage, db: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    user_id = uuid.UUID(sam.get(ME).json()["id"])
    stored = storage.put

    def then_the_account_is_deleted(key: str, data: bytes, content_type: str) -> None:
        stored(key, data, content_type)
        # As if "Delete account" in another tab committed now: the cascade takes the upload's
        # row, and the account's file list didn't have these files yet.
        db.execute(delete(User).where(User.id == user_id))

    monkeypatch.setattr(storage, "put", then_the_account_is_deleted)
    response = put(sam, photo_bytes())

    assert response.status_code == 401
    assert response.json()["error"]["code"] == "not_authenticated"
    assert profile_files(storage) == []


def test_housekeeping_clears_unfinished_and_replaced_photos_after_a_day(
    sam: TestClient, db: Session, storage: MemoryStorage
) -> None:
    replaced = put(sam, photo_bytes()).json()
    kept = put(sam, photo_bytes()).json()
    user_id = uuid.UUID(sam.get(ME).json()["id"])
    # An upload that stopped halfway, with one of its files stored, and one still going.
    unfinished = ProfilePhoto(user_id=user_id, status="pending")
    fresh = ProfilePhoto(user_id=user_id, status="pending")
    db.add_all([unfinished, fresh])
    db.flush()
    storage.put(profile_photos.key(unfinished, "512"), b"half", "image/webp")
    day_ago = datetime.now(UTC) - timedelta(days=1, minutes=1)
    old = [uuid.UUID(replaced["id"]), unfinished.id, uuid.UUID(kept["id"])]
    db.execute(update(ProfilePhoto).where(ProfilePhoto.id.in_(old)).values(updated_at=day_ago))

    counts, keys = housekeeping.tidy(db, datetime.now(UTC))
    storage.delete(keys)

    assert counts["profile photo leftovers"] == 2
    left = {str(photo.id) for photo in db.scalars(select(ProfilePhoto))}
    assert left == {kept["id"], str(fresh.id)}
    files = profile_files(storage)
    assert len(files) == 2 and all(kept["id"] in key for key in files)


def test_the_tagging_route_cant_reach_a_profile_photo(sam: TestClient, ai: FakeAI) -> None:
    """Tagging sends a photo to the model provider; a profile photo must never go."""
    photo = put(sam, photo_bytes()).json()

    tagged = sam.post(f"/api/v1/photos/{photo['id']}/tag")

    assert tagged.status_code == 404
    assert ai.images == []
