from datetime import timedelta
from unittest.mock import Mock

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from core.models import CachedEpisode, CachedShow, EpisodeInteraction, MovieCache, RewatchEpisodeState, ShowRewatch, WatchState
from core.services import TMDBNotFoundError, TMDBRateLimitError, TMDBService, TMDBServiceError
from core.tasks import refresh_show_cache


@pytest.mark.django_db
def test_replacement_episode_keeps_cached_identity_and_progress(monkeypatch, django_user_model):
    show = CachedShow.objects.create(tmdb_id=901, title="Example")
    episode = CachedEpisode.objects.create(tmdb_id=910, show=show, season_number=2, episode_number=2)
    watched_at = timezone.now() - timedelta(days=3)
    CachedEpisode.objects.filter(pk=episode.pk).update(last_synced_at=watched_at, notified_at=watched_at)
    user = django_user_model.objects.create_user(username="season-viewer")
    watched = WatchState.objects.create(user=user, episode=episode, watched_at=watched_at)
    EpisodeInteraction.objects.create(user=user, episode=episode, emotion_emoji="GOOD")
    rewatch = ShowRewatch.objects.create(user=user, show=show, round_number=2)
    RewatchEpisodeState.objects.create(rewatch=rewatch, episode=episode)
    service = TMDBService(api_key="test-only")
    monkeypatch.setattr(service, "get_show_details", lambda _: show)
    monkeypatch.setattr(service, "_request", lambda _: {"episodes": [
        {"id": 911, "season_number": 2, "episode_number": 2, "name": "Refreshed"},
        {"id": 912, "season_number": 2, "episode_number": 3, "name": "New episode"},
    ]})

    episodes = service.get_season_episodes(show.pk, 2)

    assert [(row.pk, row.title) for row in episodes] == [(910, "Refreshed"), (912, "New episode")]
    assert episodes[0].notified_at == watched_at
    watched.refresh_from_db()
    assert (watched.episode_id, watched.watched_at) == (910, watched_at)
    assert EpisodeInteraction.objects.filter(user=user, episode_id=910, emotion_emoji="GOOD").exists()
    assert RewatchEpisodeState.objects.filter(rewatch=rewatch, episode_id=910).exists()

    client = APIClient()
    client.force_authenticate(user)
    response = client.get(f"/api/v1/shows/{show.pk}/season/2/")
    assert response.status_code == 200
    assert [(row["tmdb_id"], row["is_watched"]) for row in response.json()] == [(910, True), (912, False)]


@pytest.mark.django_db
def test_cached_show_movie_and_episodes_still_load_when_tmdb_limits_requests(monkeypatch):
    show = CachedShow.objects.create(tmdb_id=904, title="Cached show")
    movie = MovieCache.objects.create(tmdb_id=940, title="Cached movie")
    episode = CachedEpisode.objects.create(tmdb_id=941, show=show, season_number=1, episode_number=1)
    stale = timezone.now() - timedelta(days=3)
    CachedShow.objects.filter(pk=show.pk).update(last_synced_at=stale)
    MovieCache.objects.filter(pk=movie.pk).update(last_synced_at=stale)
    CachedEpisode.objects.filter(pk=episode.pk).update(last_synced_at=stale)
    service = TMDBService(api_key="test-only")
    monkeypatch.setattr(service, "_request", Mock(side_effect=TMDBRateLimitError("limited", retry_after="60")))

    assert service.get_show_details(show.pk) == show
    assert service.get_movie_details(movie.pk) == movie
    assert service.get_season_episodes(show.pk, 1) == [episode]


@pytest.mark.django_db
def test_conflicting_renumbering_keeps_both_episodes_and_refreshes_other_rows(monkeypatch):
    show = CachedShow.objects.create(tmdb_id=902, title="Example")
    for tmdb_id, number in [(921, 1), (922, 2)]:
        CachedEpisode.objects.create(tmdb_id=tmdb_id, show=show, season_number=1, episode_number=number)
    show.episodes.update(last_synced_at=timezone.now() - timedelta(days=3))
    service = TMDBService(api_key="test-only")
    monkeypatch.setattr(service, "get_show_details", lambda _: show)
    monkeypatch.setattr(service, "_request", lambda _: {"episodes": [
        {"id": 922, "season_number": 1, "episode_number": 1},
        {"id": 921, "season_number": 1, "episode_number": 2},
        {"id": 923, "season_number": 1, "episode_number": 3},
    ]})

    episodes = service.get_season_episodes(show.pk, 1)

    assert [(row.pk, row.episode_number) for row in episodes] == [(921, 1), (922, 2), (923, 3)]


@pytest.mark.django_db
@pytest.mark.parametrize("error", [TMDBNotFoundError("missing season"), TMDBServiceError("temporarily unavailable")])
def test_missing_season_continues_but_a_transient_failure_retries(monkeypatch, error):
    show = CachedShow.objects.create(tmdb_id=903, title="Example", total_seasons=2)
    fetch = Mock(side_effect=[error, []])
    sync_air_time = Mock()
    retry = Mock(side_effect=error)
    monkeypatch.setattr(TMDBService, "get_show_details", lambda *args, **kwargs: show)
    monkeypatch.setattr(TMDBService, "get_season_episodes", fetch)
    monkeypatch.setattr("core.tasks._sync_air_time", sync_air_time)
    monkeypatch.setattr(refresh_show_cache, "retry", retry)

    if isinstance(error, TMDBNotFoundError):
        refresh_show_cache.run(show.pk)
        assert fetch.call_count == 2
        sync_air_time.assert_called_once()
        retry.assert_not_called()
    else:
        with pytest.raises(TMDBServiceError):
            refresh_show_cache.run(show.pk)
        retry.assert_called_once_with(exc=error)
