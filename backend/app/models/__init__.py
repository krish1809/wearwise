"""SQLAlchemy tables. Import every model here so Alembic's autogenerate can see it."""

from app.models.agents import AgentRun
from app.models.app_meta import AppMeta
from app.models.app_sign_in import AppSignInCode
from app.models.auth_identity import AuthIdentity
from app.models.base import Base
from app.models.chat import AIUsage, ChatAction, ChatMessage, ChatThread
from app.models.digests import Digest, DigestPick
from app.models.email import EmailEvent, EmailToken
from app.models.insights import SavedMeasures
from app.models.item import Item, ItemImage
from app.models.ops import ErrorEvent
from app.models.outfit import Outfit, OutfitItem, WearLog, WearLogItem
from app.models.planning import Event, PlanDay, Trip, TripItem, WeatherForecast
from app.models.profile import BrandNote, Profile, ProfilePhoto
from app.models.rate_limit import RateLimitHit
from app.models.reference import (
    Archetype,
    Category,
    CategoryGroup,
    ColorFamily,
    GuideEntry,
    Occasion,
    OutfitTemplate,
    StyleProfile,
    VocabularyTerm,
)
from app.models.refresh_token import RefreshFamily, RefreshToken
from app.models.shopping import Candidate, CatalogProduct, LinkPreview
from app.models.suggestion import Suggestion, SuggestionFeedback
from app.models.trends import Trend, TrendSource
from app.models.user import User

__all__ = [
    "AIUsage",
    "AgentRun",
    "AppMeta",
    "AppSignInCode",
    "Archetype",
    "AuthIdentity",
    "Base",
    "BrandNote",
    "Candidate",
    "CatalogProduct",
    "Category",
    "CategoryGroup",
    "ChatAction",
    "ChatMessage",
    "ChatThread",
    "ColorFamily",
    "Digest",
    "DigestPick",
    "EmailEvent",
    "EmailToken",
    "ErrorEvent",
    "Event",
    "GuideEntry",
    "Item",
    "ItemImage",
    "LinkPreview",
    "Occasion",
    "Outfit",
    "OutfitItem",
    "OutfitTemplate",
    "PlanDay",
    "Profile",
    "ProfilePhoto",
    "RefreshFamily",
    "RefreshToken",
    "RateLimitHit",
    "SavedMeasures",
    "StyleProfile",
    "Suggestion",
    "SuggestionFeedback",
    "Trend",
    "TrendSource",
    "Trip",
    "TripItem",
    "User",
    "VocabularyTerm",
    "WeatherForecast",
    "WearLog",
    "WearLogItem",
]
