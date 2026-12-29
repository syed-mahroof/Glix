"""
Watch history is read in pages. Episodes marked together (a season, an import)
share one watched_at, and rows that tie have no fixed order between two page
queries, so one could appear twice and another not at all.
"""
from datetime import date, datetime, timezone

import pytest
from django.contrib.auth.models import User
from rest_framework.test import APIClient

from core.models import CachedEpisode, CachedShow, WatchState


@pytest.mark.django_db
def test_pages_hold_every_episode_once_when_all_share_one_time():
    user = User.objects.create_user(username="binger", password="pw")
    client = APIClient()
    client.force_authenticate(user=user)
    show = CachedShow.objects.create(tmdb_id=4242, title="S", status=CachedShow.Status.ENDED)
    for number in range(1, 46):
        episode = CachedEpisode.objects.create(
            tmdb_id=424200 + number, show=show, season_number=1, episode_number=number,
            title=f"E{number}", air_date=date(2020, 1, 1), runtime_minutes=20,
        )
        WatchState.objects.create(user=user, episode=episode)
    WatchState.objects.filter(user=user).update(watched_at=datetime(2026, 1, 1, tzinfo=timezone.utc))

    seen, url = [], "/api/v1/watch-history/"
    while url:
        page = client.get(url).json()
        seen += [row["episode"]["episode_number"] for row in page["results"]]
        url = page["next"]

    assert seen == list(range(45, 0, -1))  # each once, latest episode first
