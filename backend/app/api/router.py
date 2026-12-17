"""Every route lives under /api/v1, and every state-changing request needs a custom header."""

from fastapi import APIRouter, Depends

from app.api import (
    account,
    agents_admin,
    app_config,
    auth,
    auth_app,
    brand_notes,
    categories,
    digest_settings,
    digests,
    email_links,
    google_sign_in,
    health,
    insights,
    items,
    ops,
    outfits,
    photos,
    places,
    plan,
    profile,
    reference,
    shopping,
    sign_in_methods,
    stylist,
    suggestions,
    trips,
    wear_logs,
)
from app.api.deps import require_requested_with, write_budget

api_router = APIRouter(prefix="/api/v1", dependencies=[Depends(require_requested_with)])
# Open to anyone: the health check, what the phone apps read first, logging in and out (from the
# apps and with Google too, and the links sent by email to confirm an address or set a new
# password), and the browser's error reports (each with its own limits).
api_router.include_router(health.router)
api_router.include_router(app_config.router)
api_router.include_router(auth.router)
api_router.include_router(auth_app.router)
api_router.include_router(google_sign_in.router)
api_router.include_router(ops.reports)
# The pages that links in emails open: guarded by the signed token in the link.
api_router.include_router(email_links.router)
# Everything else is a person's own data, and every change counts against their budget. The
# order matters: /outfits/suggest must come before /outfits/{outfit_id}.
for router in (
    account.router,
    sign_in_methods.router,
    reference.router,
    profile.router,
    places.router,
    brand_notes.router,
    categories.router,
    photos.router,
    items.router,
    suggestions.suggest_router,
    outfits.router,
    suggestions.router,
    wear_logs.router,
    plan.router,
    trips.router,
    insights.router,
    shopping.router,
    digests.router,
    digest_settings.router,
    stylist.router,
    ops.admin,
    agents_admin.router,
):
    api_router.include_router(router, dependencies=[Depends(write_budget)])
