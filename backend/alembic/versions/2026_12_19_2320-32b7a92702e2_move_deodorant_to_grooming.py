"""Move deodorant to the grooming slot, so suggested outfits no longer include it (D75).

Deodorant was a fragrance, and every suggested outfit took one when the wardrobe had it.
Grooming items are kept in the wardrobe but never added to an outfit. Items copy their
category's slot, so existing deodorants move too, and come off any saved outfit (fragrance
was an optional slot, so those outfits stay complete). Wear logs keep the slot they were
logged with.

Revision ID: 32b7a92702e2
Revises: baae58c37d98
Create Date: 2026-12-19 23:20:43.015933
"""

from collections.abc import Sequence

from alembic import op

revision: str = "32b7a92702e2"
down_revision: str | Sequence[str] | None = "baae58c37d98"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute("UPDATE categories SET slot = 'grooming' WHERE id = 'deodorant'")
    op.execute(
        "DELETE FROM outfit_items WHERE item_id IN "
        "(SELECT id FROM items WHERE category_id = 'deodorant')"
    )
    op.execute("UPDATE items SET slot = 'grooming' WHERE category_id = 'deodorant'")


def downgrade() -> None:
    # The slot comes back; pieces taken off saved outfits don't.
    op.execute("UPDATE items SET slot = 'fragrance' WHERE category_id = 'deodorant'")
    op.execute("UPDATE categories SET slot = 'fragrance' WHERE id = 'deodorant'")
