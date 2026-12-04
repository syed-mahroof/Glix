"""
backend/core/request_zone.py

The viewer's IANA time zone for the current request, from the optional
`X-Timezone` header the app sends (e.g. "Asia/Kolkata"). Code that has no
request object (the WatchState post_save signal that counts streak days)
reads it through `request_zone()`. None when absent or invalid: older app
builds and Celery tasks keep today's UTC behaviour.
"""

from contextvars import ContextVar
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

_zone: ContextVar[ZoneInfo | None] = ContextVar("request_zone", default=None)


def _parse(name: str | None) -> ZoneInfo | None:
    if not name:
        return None
    try:
        return ZoneInfo(name)
    except (ValueError, TypeError, OSError, ZoneInfoNotFoundError):  # OSError: over-long names
        return None


def request_zone() -> ZoneInfo | None:
    return _zone.get()


class RequestTimeZoneMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        token = _zone.set(_parse(request.headers.get("X-Timezone")))
        try:
            return self.get_response(request)
        finally:
            _zone.reset(token)
