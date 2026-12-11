import uuid

from sqlalchemy import ForeignKey, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, IdMixin, TimestampMixin


class AuthIdentity(IdMixin, TimestampMixin, Base):
    """A way to sign in other than the password: today a Google account (M13). Sign in with
    Apple would be another provider here, with no new column."""

    __tablename__ = "auth_identities"
    __table_args__ = (UniqueConstraint("provider", "subject"),)

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    # "google".
    provider: Mapped[str]
    # The provider's own id for the person (Google's `sub`), which never changes.
    subject: Mapped[str]
    # As the provider gave it when the identity was linked, for Settings to show.
    email: Mapped[str]
    email_verified: Mapped[bool]
