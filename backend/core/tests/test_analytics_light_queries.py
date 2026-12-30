"""
Genres, monthly summary and achievements loaded the whole show and episode,
long overviews included, once per watched episode. On a library with 8,500
watched episodes that took about half a second and 28 MB per request.
"""
from datetime import datetime, timezone as dt_timezone

import pytest
from django.contrib.auth.models import User
from django.core.cache import cache
from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from core.models import CachedEpisode, CachedShow, WatchState


@pytest.fixture
def client(db):
    cache.clear()
    user = User.objects.create_user(username="viewer")
    drama = CachedShow.objects.create(tmdb_id=1, title="Long One", poster_path="/a.jpg", genres=["Drama", "Mystery"])
    comedy = CachedShow.objects.create(tmdb_id=2, title="Short One", genres=["Comedy", "Drama"])
    bare = CachedShow.objects.create(tmdb_id=3, title="No Genres", genres=[])
    # (show, episodes, month watched, minutes)
    for show, count, month, minutes in ((drama, 3, 1, 60), (comedy, 1, 1, 30), (bare, 2, 2, 0)):
        for n in range(1, count + 1):
            episode = CachedEpisode.objects.create(
                tmdb_id=show.tmdb_id * 100 + n, show=show, season_number=1, episode_number=n,
                title=f"E{n}", runtime_minutes=minutes,
            )
            WatchState.objects.create(
                user=user, episode=episode, watched_at=datetime(2025, month, 10 + n, 12, tzinfo=dt_timezone.utc)
            )
    api = APIClient()
    api.force_authenticate(user)
    return api


def get_without_overviews(client, path):
    with CaptureQueriesContext(connection) as queries:
        response = client.get(f"/api/v1/{path}")
    assert response.status_code == 200
    assert not [q["sql"] for q in queries if '"overview"' in q["sql"]]
    return response.json()


def test_genres(client):
    assert get_without_overviews(client, "analytics/genres/") == [
        {"genre": "Drama", "episodes_watched": 4, "shows_watched": 2, "percentage": 50.0},
        {"genre": "Mystery", "episodes_watched": 3, "shows_watched": 1, "percentage": 37.5},
        {"genre": "Comedy", "episodes_watched": 1, "shows_watched": 1, "percentage": 12.5},
    ]


def test_monthly_summary(client):
    months = get_without_overviews(client, "analytics/monthly-summary/?year=2025")
    january, february, march = months[:3]
    assert (january["episodes_watched"], january["hours_watched"], january["top_genre"]) == (4, 3.5, "Drama")
    assert january["top_show"] == {"tmdb_id": 1, "title": "Long One", "poster_path": "/a.jpg", "episodes_watched": 3}
    assert (february["episodes_watched"], february["hours_watched"], february["top_genre"]) == (2, 0, None)
    assert february["top_show"]["title"] == "No Genres"
    assert (march["episodes_watched"], march["top_show"]) == (0, None)


def test_achievements(client):
    badges = {b["slug"]: b for b in get_without_overviews(client, "analytics/achievements/")}
    genre_badges = [b["progress_label"] for b in badges.values() if "genre" in b["progress_label"]]
    assert genre_badges and all(label.startswith("3 / ") for label in genre_badges)
