"""The migration that moves deodorant to grooming (D75), run on data saved before it."""

import importlib.util
from pathlib import Path
from types import ModuleType

from alembic.migration import MigrationContext
from alembic.operations import Operations
from fastapi.testclient import TestClient
from sqlalchemy import select, text
from sqlalchemy.orm import Session
from wardrobe_support import add_item, save_outfit

from app.models import Item, OutfitItem

VERSIONS = Path(__file__).resolve().parents[1] / "alembic" / "versions"


def _migration() -> ModuleType:
    path = next(VERSIONS.glob("*_move_deodorant_to_grooming.py"))
    spec = importlib.util.spec_from_file_location("move_deodorant", path)
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_saved_deodorants_move_to_grooming_and_leave_their_outfits(
    sam: TestClient, db: Session
) -> None:
    # Before the change, deodorant was a fragrance and could finish an outfit.
    db.execute(text("UPDATE categories SET slot = 'fragrance' WHERE id = 'deodorant'"))
    db.flush()
    shirt = add_item(sam, "casual_shirt", "navy")
    chinos = add_item(sam, "chinos", "olive")
    loafers = add_item(sam, "loafers", "brown")
    deodorant = add_item(sam, "deodorant", "white")
    assert deodorant["slot"] == "fragrance"
    outfit = save_outfit(sam, shirt, chinos, loafers, deodorant)

    with Operations.context(MigrationContext.configure(db.connection())):
        _migration().upgrade()
    db.expire_all()

    item = db.get(Item, deodorant["id"])
    assert item is not None and item.slot == "grooming"
    pieces = set(db.scalars(select(OutfitItem.slot).where(OutfitItem.outfit_id == outfit["id"])))
    assert pieces == {"top", "bottom", "footwear"}
    category_slot = db.execute(
        text("SELECT slot FROM categories WHERE id = 'deodorant'")
    ).scalar_one()
    assert category_slot == "grooming"
    # The outfit is still whole: fragrance was optional.
    response = sam.get(f"/api/v1/outfits/{outfit['id']}")
    assert response.status_code == 200
    assert response.json()["complete"] is True
