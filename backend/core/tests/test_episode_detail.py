from datetime import date
from unittest.mock import patch

import pytest
from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework.test import APIClient

from core.models import CachedEpisode, CachedShow, Comment, WatchState
from core.services import TMDBServiceError


@pytest.mark.django_db
def test_episode_detail_show_summary_carries_the_broadcast_slot():
    # The client gates "mark watched" on the real air instant; without an
    # exact air_datetime it falls back to the show's broadcast slot, so the
    # episode screen needs that slot too (2026-12-01).
    show = CachedShow.objects.create(tmdb_id=4001, title="Stick", airs_time="19:00",
                                     airs_timezone="America/New_York")
    episode = CachedEpisode.objects.create(tmdb_id=4001001, show=show, season_number=2, episode_number=6,
                                           title="Jung and the Restless", air_date=date(2026, 12, 1))
    api = APIClient()
    api.force_authenticate(get_user_model().objects.create_user(username="viewer"))
    with patch("core.search_views.TMDBService.get_episode_full_credits", side_effect=TMDBServiceError("offline")):
        response = api.get(reverse("episode-detail", args=[episode.tmdb_id]))
    assert response.status_code == 200
    body = response.json()
    assert body["show"]["airs_time"] == "19:00:00"
    assert body["show"]["airs_timezone"] == "America/New_York"
    assert "air_datetime" in body


@pytest.mark.django_db
def test_episode_detail_carries_what_the_episode_page_shows():
    # The page names the day it was watched, counts its comments, and needs
    # the season count to know whether a next season exists (2026-12-28).
    show = CachedShow.objects.create(tmdb_id=4002, title="Severance", total_seasons=2)
    episode = CachedEpisode.objects.create(tmdb_id=4002001, show=show, season_number=2, episode_number=7,
                                           title="Chikhai Bardo", air_date=date(2025, 2, 28))
    user = get_user_model().objects.create_user(username="viewer2")
    api = APIClient()
    api.force_authenticate(user)
    with patch("core.search_views.TMDBService.get_episode_full_credits", side_effect=TMDBServiceError("offline")):
        before = api.get(reverse("episode-detail", args=[episode.tmdb_id])).json()
        WatchState.objects.create(user=user, episode=episode)
        first = Comment.objects.create(user=user, episode=episode, body="What an hour")
        Comment.objects.create(user=user, parent=first, episode=episode, body="A reply")
        after = api.get(reverse("episode-detail", args=[episode.tmdb_id])).json()
    assert before["watched_at"] is None and before["comment_count"] == 0
    assert before["show"]["total_seasons"] == 2
    assert after["watched_at"] and after["comment_count"] == 1
