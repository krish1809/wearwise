"""The two cookies that keep a browser signed in (M13), and the short-lived one for a Google
sign-in in progress. This is the only code that reads or writes them, so the token logic knows
nothing about cookies.

- The access cookie holds the 15-minute access token and goes with every request. It lives as
  long as the refresh token, so an expired access token can still be told apart from none, and
  can still say which device is logging out.
- The refresh cookie holds the refresh token, and goes only to the refresh route.
- The Google cookie holds the sign-in's state, nonce, PKCE verifier, and where to go after,
  signed so nobody can change them, for 10 minutes. The callback reads it and clears it.

All are httpOnly, so page scripts can't read them, and SameSite=Lax, so other sites' requests
don't carry them. In production they're Secure, with the __Host- and __Secure- prefixes, which
browsers enforce. Local development runs over plain http, where Safari drops Secure cookies, so
there the names have no prefix. They're first-party because the browser only ever talks to the
frontend's domain, which forwards /api/* here.
"""

from fastapi import Request, Response

from app.api.session_cookie import SESSION_COOKIE, clear_session_cookie
from app.core.config import Settings
from app.services.tokens import Issued

REFRESH_PATH = "/api/v1/auth/refresh"


def _access_name(settings: Settings) -> str:
    return "__Host-wearwise_access" if settings.is_production else "wearwise_access"


def _refresh_name(settings: Settings) -> str:
    return "__Secure-wearwise_refresh" if settings.is_production else "wearwise_refresh"


def _google_name(settings: Settings) -> str:
    return "__Host-wearwise_oauth" if settings.is_production else "wearwise_oauth"


def access_token(request: Request, settings: Settings) -> str | None:
    return request.cookies.get(_access_name(settings)) or None


def refresh_token(request: Request, settings: Settings) -> str | None:
    return request.cookies.get(_refresh_name(settings)) or None


def google_flow(request: Request, settings: Settings) -> str | None:
    return request.cookies.get(_google_name(settings)) or None


def set_google_flow(response: Response, value: str, settings: Settings, seconds: int) -> None:
    # Lax still sends it when Google sends the browser back: that's a top-level GET.
    response.set_cookie(
        _google_name(settings),
        value,
        max_age=seconds,
        path="/",
        httponly=True,
        secure=settings.is_production,
        samesite="lax",
    )


def clear_google_flow(response: Response, settings: Settings) -> None:
    response.delete_cookie(
        _google_name(settings),
        path="/",
        httponly=True,
        secure=settings.is_production,
        samesite="lax",
    )


def has_old_session(request: Request) -> bool:
    """The cookie from before M13, still in browsers that haven't signed in since."""
    return SESSION_COOKIE in request.cookies


def set_tokens(response: Response, issued: Issued, settings: Settings) -> None:
    max_age = settings.refresh_token_days * 24 * 60 * 60
    for name, value, path in (
        (_access_name(settings), issued.access_token, "/"),
        (_refresh_name(settings), issued.refresh_token, REFRESH_PATH),
    ):
        response.set_cookie(
            name,
            value,
            max_age=max_age,
            path=path,
            httponly=True,
            secure=settings.is_production,
            samesite="lax",
        )
    clear_session_cookie(response, settings)


def clear_tokens(response: Response, settings: Settings) -> None:
    for name, path in ((_access_name(settings), "/"), (_refresh_name(settings), REFRESH_PATH)):
        response.delete_cookie(
            name, path=path, httponly=True, secure=settings.is_production, samesite="lax"
        )
    clear_session_cookie(response, settings)


def cleared(settings: Settings) -> list[str]:
    """The Set-Cookie values that sign the browser out, for an error response."""
    response = Response()
    clear_tokens(response, settings)
    return _set_cookies(response)


def cleared_old_session(settings: Settings) -> list[str]:
    response = Response()
    clear_session_cookie(response, settings)
    return _set_cookies(response)


def _set_cookies(response: Response) -> list[str]:
    return [value.decode() for key, value in response.raw_headers if key == b"set-cookie"]
