import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Index
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, IdMixin, TimestampMixin


class AppSignInCode(IdMixin, TimestampMixin, Base):
    """The one-time code that ends Google sign-in in a phone app (M14): the browser hands it to
    the app, which swaps it, with the PKCE verifier only the app knows, for tokens. Works once,
    for 60 seconds. Only its hash is stored, like a session's."""

    __tablename__ = "app_sign_in_codes"

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    code_hash: Mapped[str] = mapped_column(unique=True)
    # The app's PKCE challenge (S256), from the start of the flow.
    challenge: Mapped[str]
    # What the website shows as pages, the app gets as flags: a new account goes to
    # onboarding, and linking may have removed an unconfirmed password.
    new_account: Mapped[bool]
    password_removed: Mapped[bool]
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


Index("ix_app_sign_in_codes_user_id", AppSignInCode.user_id)
# Housekeeping removes rows by age.
Index("ix_app_sign_in_codes_created_at", AppSignInCode.created_at)
