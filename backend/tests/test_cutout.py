"""Removing a photo's background: the route with a fake model, then the real model itself."""

import io
import threading
import time

import pytest
from fastapi.testclient import TestClient
from photo_support import NAVY, photo_bytes
from PIL import Image, ImageDraw
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.adapters.cutout import CutoutFailed, FakeCutout, ModelCutout
from app.adapters.storage import MemoryStorage
from app.api import photos as photo_routes
from app.models import ItemImage, User
from app.services import photos, rate_limit

PHOTOS = "/api/v1/photos"


def upload(client: TestClient, data: bytes | None = None) -> dict[str, str]:
    file = {"file": ("shirt.png", data or photo_bytes(), "image/png")}
    response = client.post(PHOTOS, files=file)
    assert response.status_code == 201
    return dict(response.json())


def opened(client: TestClient, url: str) -> Image.Image:
    return Image.open(io.BytesIO(client.get(url).content))


def test_the_background_goes_and_the_original_stays(sam: TestClient) -> None:
    original = upload(sam)
    before = sam.get(original["url"]).content

    response = sam.post(f"{PHOTOS}/{original['id']}/cutout")

    assert response.status_code == 201
    clean = response.json()
    assert clean["id"] != original["id"]
    image = opened(sam, clean["url"])
    assert image.format == "WEBP"
    assert image.mode == "RGBA"
    # Cropped to the piece (150 by 200 in the middle), with a little room around it.
    assert (clean["width"], clean["height"]) == image.size == (162, 212)
    middle = image.getpixel((81, 106))
    corner = image.getpixel((0, 0))
    assert isinstance(middle, tuple) and isinstance(corner, tuple)
    assert middle[3] == 255
    assert all(abs(a - b) < 8 for a, b in zip(middle, NAVY, strict=False))
    assert corner[3] == 0
    assert opened(sam, clean["thumb_url"]).mode == "RGBA"
    assert sam.get(original["url"]).content == before


def test_dark_clothes_get_a_light_edge(sam: TestClient) -> None:
    clean = sam.post(f"{PHOTOS}/{upload(sam)['id']}/cutout").json()
    # Just outside the piece, which starts 6 pixels in.
    edge = opened(sam, clean["url"]).getpixel((5, 106))
    assert isinstance(edge, tuple)
    assert min(edge[:3]) > 180
    assert 60 < edge[3] < 255


def test_the_colour_comes_from_the_piece_only(sam: TestClient, cutout: FakeCutout) -> None:
    # A small navy piece in a corner: the photo as a whole looks pale.
    image = Image.new("RGB", (400, 400), (236, 234, 230))
    image.paste(NAVY, (0, 0, 100, 100))
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    original = upload(sam, buffer.getvalue())
    assert original["suggested_color"] != "navy"
    cutout.piece = (0, 0, 0.25, 0.25)

    clean = sam.post(f"{PHOTOS}/{original['id']}/cutout").json()

    assert clean["suggested_color"] == "navy"


def test_the_clean_photo_can_be_saved_with_an_item(sam: TestClient, db: Session) -> None:
    original = upload(sam)
    item = sam.post(
        "/api/v1/items",
        json={"category_id": "tshirt", "color_primary": "navy", "photo_id": original["id"]},
    ).json()
    clean = sam.post(f"{PHOTOS}/{original['id']}/cutout").json()

    saved = sam.patch(f"/api/v1/items/{item['id']}", json={"photo_id": clean["id"]})

    assert saved.json()["photo"]["id"] == clean["id"]
    # The original goes when the item is saved without it.
    assert [str(i) for i in db.scalars(select(ItemImage.id))] == [clean["id"]]


@pytest.mark.parametrize("piece", [None, (0.5, 0.5, 0.55, 0.55)])
def test_no_piece_found_says_so_and_changes_nothing(
    sam: TestClient,
    cutout: FakeCutout,
    storage: MemoryStorage,
    piece: tuple[float, float, float, float] | None,
) -> None:
    original = upload(sam)
    files = set(storage.files)
    cutout.piece = piece

    response = sam.post(f"{PHOTOS}/{original['id']}/cutout")

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "nothing_found"
    assert set(storage.files) == files


def test_a_model_that_cant_run_is_a_503(sam: TestClient, cutout: FakeCutout) -> None:
    original = upload(sam)
    cutout.error = CutoutFailed("out of memory")

    response = sam.post(f"{PHOTOS}/{original['id']}/cutout")

    assert response.status_code == 503
    assert response.json()["error"]["code"] == "cutout_unavailable"
    assert "out of memory" not in response.text


def test_photos_are_worked_on_one_at_a_time(
    sam: TestClient, cutout: FakeCutout, monkeypatch: pytest.MonkeyPatch
) -> None:
    original = upload(sam)
    monkeypatch.setattr(photos, "WAIT_SECONDS", 0.01)

    with photos.one_at_a_time():
        removing = sam.post(f"{PHOTOS}/{original['id']}/cutout")
        file = {"file": ("shirt.png", photo_bytes(), "image/png")}
        uploading = sam.post(PHOTOS, files=file)
        profile = sam.put("/api/v1/profile/photo", files=file)

    for response in (removing, uploading, profile):
        assert response.status_code == 503
        assert response.json()["error"]["code"] == "photos_busy"
    assert cutout.calls == 0
    # Once the other photo is done, it works.
    assert sam.post(f"{PHOTOS}/{original['id']}/cutout").status_code == 201


def test_only_a_few_photos_wait(monkeypatch: pytest.MonkeyPatch) -> None:
    # Everyone else is turned away at once, rather than each holding one of the server's threads.
    monkeypatch.setattr(photos, "_places", threading.BoundedSemaphore(1))
    with photos.one_at_a_time():
        started = time.monotonic()
        with pytest.raises(photos.PhotosBusy), photos.one_at_a_time():
            pass
        assert time.monotonic() - started < 1
    with photos.one_at_a_time():
        pass


def test_an_account_deleted_meanwhile_leaves_no_files(
    sam: TestClient,
    db: Session,
    cutout: FakeCutout,
    storage: MemoryStorage,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    original = upload(sam)
    files = set(storage.files)
    find = cutout.mask

    def delete_then_find(image: Image.Image) -> Image.Image:
        db.execute(delete(User).where(User.email == "sam@example.com"))
        db.commit()
        return find(image)

    monkeypatch.setattr(cutout, "mask", delete_then_find)

    assert sam.post(f"{PHOTOS}/{original['id']}/cutout").status_code == 401
    assert set(storage.files) == files


def test_someone_elses_photo_is_a_404(sam: TestClient, ana: TestClient, cutout: FakeCutout) -> None:
    original = upload(sam)
    assert ana.post(f"{PHOTOS}/{original['id']}/cutout").status_code == 404
    assert cutout.calls == 0


def test_too_many_in_an_hour_are_refused(
    sam: TestClient, cutout: FakeCutout, monkeypatch: pytest.MonkeyPatch
) -> None:
    original = upload(sam)
    hit = rate_limit.hit

    def used_up(db: Session, bucket: str, limit: rate_limit.Limit) -> None:
        if limit == photo_routes.CUTOUTS_PER_USER and bucket.startswith("cutout:user:"):
            raise rate_limit.RateLimited(60)
        hit(db, bucket, limit)

    monkeypatch.setattr(rate_limit, "hit", used_up)

    assert sam.post(f"{PHOTOS}/{original['id']}/cutout").status_code == 429
    assert cutout.calls == 0


def test_a_cut_out_is_laid_on_white_for_the_tagging_model(sam: TestClient) -> None:
    clean = sam.post(f"{PHOTOS}/{upload(sam)['id']}/cutout").json()
    flat = Image.open(io.BytesIO(photos.on_white(sam.get(clean["thumb_url"]).content)))
    assert flat.mode == "RGB"
    corner = flat.getpixel((0, 0))
    assert isinstance(corner, tuple)
    assert min(corner) > 245


def test_the_real_model_finds_a_shirt() -> None:
    image = Image.new("RGB", (600, 800), (228, 224, 216))
    shirt = [(200, 200), (400, 200), (520, 320), (460, 380), (410, 330)]
    shirt += [(410, 640), (190, 640), (190, 330), (140, 380), (80, 320)]
    ImageDraw.Draw(image).polygon(shirt, fill=NAVY)

    mask = ModelCutout().mask(image)

    assert mask.size == image.size
    assert mask.getpixel((300, 450)) > 200  # type: ignore[operator]
    for corner in [(10, 10), (590, 10), (10, 790), (590, 790)]:
        assert mask.getpixel(corner) < 60  # type: ignore[operator]
