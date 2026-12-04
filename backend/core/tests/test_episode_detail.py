from datetime import date
from unittest.mock import patch

import pytest
from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework.test import APIClient

from core.models import CachedEpisode, CachedShow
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
