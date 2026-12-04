"""
Streak days follow the viewer's calendar day (X-Timezone header), not UTC.
At 20:00 UTC on 5 Dec it is already 6 Dec in Asia/Kolkata (+05:30).
Requests without the header (older app builds, Celery imports) keep UTC.
"""
from datetime import date, datetime, timezone as dt_timezone
from unittest.mock import patch

import pytest
from django.contrib.auth.models import User
from django.http import HttpResponse
from django.test import RequestFactory

from core.models import CachedEpisode, CachedShow, WatchState, WatchStreak
from core.request_zone import RequestTimeZoneMiddleware, request_zone

NOW = datetime(2026, 12, 5, 20, 0, tzinfo=dt_timezone.utc)


def _watch(user, zone_header=None):
    show = CachedShow.objects.create(tmdb_id=4242, title="Zone Show", status=CachedShow.Status.ENDED)
    episode = CachedEpisode.objects.create(
        tmdb_id=424201, show=show, season_number=1, episode_number=1,
        title="Pilot", air_date=date(2026, 1, 1), runtime_minutes=30,
    )
    request = RequestFactory().get("/", **({"HTTP_X_TIMEZONE": zone_header} if zone_header else {}))

    def view(_request):
        WatchState.objects.create(user=user, episode=episode)
        return HttpResponse("ok")

    with patch("django.utils.timezone.now", return_value=NOW):
        RequestTimeZoneMiddleware(view)(request)
    return WatchStreak.objects.get(user=user)


@pytest.mark.django_db
def test_streak_day_uses_the_viewers_zone():
    user = User.objects.create_user(username="kolkata", password="pw")
    assert _watch(user, "Asia/Kolkata").last_watch_date == date(2026, 12, 6)


@pytest.mark.django_db
def test_streak_day_stays_utc_without_a_header():
    user = User.objects.create_user(username="legacy", password="pw")
    assert _watch(user).last_watch_date == date(2026, 12, 5)


@pytest.mark.django_db
def test_unknown_zone_falls_back_to_utc():
    user = User.objects.create_user(username="bogus", password="pw")
    assert _watch(user, "Not/AZone").last_watch_date == date(2026, 12, 5)


def test_zone_is_cleared_after_the_request():
    seen = []
    middleware = RequestTimeZoneMiddleware(lambda request: seen.append(request_zone()) or HttpResponse())
    middleware(RequestFactory().get("/", HTTP_X_TIMEZONE="Asia/Kolkata"))
    assert str(seen[0]) == "Asia/Kolkata"
    assert request_zone() is None
