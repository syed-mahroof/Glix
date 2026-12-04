"""
is_watched used to run one EXISTS query per row (movie watchlist, watch
history, season episodes, show detail), so DB load grew with library size.
Each endpoint must now answer in a query count that doesn't grow with rows,
and still return the right is_watched values.
"""
from datetime import date
from unittest.mock import patch

import pytest
from django.contrib.auth.models import User
from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from core.models import CachedEpisode, CachedShow, MovieCache, MovieWatchlist, MovieWatchState, WatchState

API = "/api/v1"


@pytest.fixture
def client_user(db):
    user = User.objects.create_user(username="counter", password="pw")
    client = APIClient()
    client.force_authenticate(user=user)
    return client, user


def _count(client, url):
    with CaptureQueriesContext(connection) as ctx:
        response = client.get(url)
    assert response.status_code == 200, response.content
    return len(ctx.captured_queries), response.json()


def _show(n_episodes, tmdb_id=777):
    show = CachedShow.objects.create(tmdb_id=tmdb_id, title="S", status=CachedShow.Status.ENDED)
    eps = [
        CachedEpisode.objects.create(
            tmdb_id=tmdb_id * 1000 + i, show=show, season_number=1, episode_number=i,
            title=f"E{i}", air_date=date(2020, 1, i), runtime_minutes=20,
        )
        for i in range(1, n_episodes + 1)
    ]
    return show, eps


def test_movie_watchlist(client_user):
    client, user = client_user
    def add(n, start):
        for i in range(start, start + n):
            movie = MovieCache.objects.create(tmdb_id=9000 + i, title=f"M{i}", runtime_minutes=90)
            MovieWatchlist.objects.create(user=user, movie=movie)
            if i % 2:
                MovieWatchState.objects.create(user=user, movie=movie)
    add(2, 0)
    small, _ = _count(client, f"{API}/movies/watchlist/")
    add(6, 2)
    with patch("core.views.safe_cache_get", return_value=None):
        big, body = _count(client, f"{API}/movies/watchlist/")
    assert big == small
    assert all(e["movie"]["is_watched"] for e in body["watched"])
    assert not any(e["movie"]["is_watched"] for e in body["watch_next"])


def test_watch_history(client_user):
    client, user = client_user
    _, eps = _show(8)
    WatchState.objects.create(user=user, episode=eps[0])
    small, _ = _count(client, f"{API}/watch-history/")
    for ep in eps[1:]:
        WatchState.objects.create(user=user, episode=ep)
    big, body = _count(client, f"{API}/watch-history/")
    assert big == small
    assert all(row["episode"]["is_watched"] for row in body["results"])


def test_season_episodes(client_user):
    client, user = client_user
    show, eps = _show(8)
    WatchState.objects.create(user=user, episode=eps[0])
    with patch("core.search_views.TMDBService.get_season_episodes", return_value=eps[:2]):
        small, _ = _count(client, f"{API}/shows/{show.tmdb_id}/season/1/")
    with patch("core.search_views.TMDBService.get_season_episodes", return_value=eps):
        big, body = _count(client, f"{API}/shows/{show.tmdb_id}/season/1/")
    assert big == small
    assert [e["is_watched"] for e in body] == [True] + [False] * 7


def test_show_detail(client_user):
    client, user = client_user
    small_show, _ = _show(2, tmdb_id=500)
    big_show, eps = _show(8, tmdb_id=600)
    WatchState.objects.create(user=user, episode=eps[3])
    with patch("core.search_views.TMDBService.get_show_trailer", return_value=None):
        with patch("core.search_views.TMDBService.get_show_details", return_value=small_show):
            small, _ = _count(client, f"{API}/shows/500/")
        with patch("core.search_views.TMDBService.get_show_details", return_value=big_show):
            big, body = _count(client, f"{API}/shows/600/")
    assert big == small
    assert [e["is_watched"] for e in body["episodes"]] == [False, False, False, True, False, False, False, False]
