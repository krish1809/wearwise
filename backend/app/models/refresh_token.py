import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, IdMixin, TimestampMixin


class RefreshFamily(IdMixin, TimestampMixin, Base):
    """One signed-in device. Every refresh token it's given belongs to this family, so signing
    the device out, or catching a stolen token, ends them all. `created_at` is when the person
    signed in."""

    __tablename__ = "refresh_families"

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    # Coarse, such as "Chrome on Android"; the browser's own string and the IP aren't kept.
    device_label: Mapped[str]
    last_used_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class RefreshToken(IdMixin, TimestampMixin, Base):
    """A refresh token, stored only as a hash. Using it replaces it with a successor; using it
    again after that, past a short grace, ends its family."""

    __tablename__ = "refresh_tokens"

    family_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("refresh_families.id", ondelete="CASCADE"), index=True
    )
    token_hash: Mapped[str] = mapped_column(unique=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    last_used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    replaced_by_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("refresh_tokens.id", ondelete="SET NULL"), index=True
    )
    # Set when it's replaced: with this token, it works out the successor again (no stored
    # value can be handed out as a token).
    successor_salt: Mapped[str | None]
