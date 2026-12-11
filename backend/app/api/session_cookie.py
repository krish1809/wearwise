"""The session cookie from before M13. Nothing sets or reads it now: it's removed whenever the
sign-in cookies are set or cleared (app/api/auth_cookies.py), until no browser can still hold
one."""

from fastapi import Response

from app.core.config import Settings

SESSION_COOKIE = "wearwise_session"


def clear_session_cookie(response: Response, settings: Settings) -> None:
    response.delete_cookie(
        SESSION_COOKIE,
        path="/",
        httponly=True,
        secure=settings.is_production,
        samesite="lax",
    )
