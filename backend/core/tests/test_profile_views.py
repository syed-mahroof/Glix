import pytest
from django.urls import reverse
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from core.models import (
    CachedEpisode,
    CachedShow,
    MovieCache,
    MovieWatchlist,
    MovieWatchState,
    UserProfile,
    Watchlist,
    WatchState,
)

User = get_user_model()


@pytest.fixture
def api_client():
    return APIClient()


@pytest.fixture
def create_user():
    def make_user(username="testuser", password="password"):
        return User.objects.create_user(username=username, password=password)
    return make_user


@pytest.mark.django_db
def test_resync_stats_recomputes_drifted_total_time_watched(api_client, create_user):
    user = create_user()
    api_client.force_authenticate(user=user)

    show = CachedShow.objects.create(tmdb_id=7001, title="Resync Show", status=CachedShow.Status.ENDED)
    episode = CachedEpisode.objects.create(
        show=show, season_number=1, episode_number=1, tmdb_id=70011,
        air_date="2026-01-01", runtime_minutes=45,
    )
    Watchlist.objects.create(user=user, show=show)
    WatchState.objects.create(user=user, episode=episode)

    movie = MovieCache.objects.create(tmdb_id=7002, title="Resync Movie", runtime_minutes=100)
    MovieWatchlist.objects.create(user=user, movie=movie)
    MovieWatchState.objects.create(user=user, movie=movie)

    # Simulate drift: the running counter disagrees with ground truth
    # (45 + 100 = 145), e.g. from a partial import failure.
    profile, _ = UserProfile.objects.get_or_create(user=user)
    profile.total_time_watched = 9999
    profile.save(update_fields=["total_time_watched"])

    response = api_client.post(reverse("profile-resync-stats"))
    assert response.status_code == 200
    assert response.data["total_time_watched"] == 145
    assert response.data["shows_count"] == 1
    assert response.data["movies_count"] == 1

    profile.refresh_from_db()
    assert profile.total_time_watched == 145


@pytest.mark.django_db
def test_resync_stats_zero_state(api_client, create_user):
    user = create_user()
    api_client.force_authenticate(user=user)

    response = api_client.post(reverse("profile-resync-stats"))
    assert response.status_code == 200
    assert response.data["total_time_watched"] == 0
    assert response.data["shows_count"] == 0
    assert response.data["movies_count"] == 0


@pytest.mark.django_db
def test_resync_stats_requires_auth(api_client):
    response = api_client.post(reverse("profile-resync-stats"))
    assert response.status_code == 401


# ── Resync keeps rewatch minutes (2026-12-04 audit P2 #11e) ──────────────
# Rewatch ticks add their minutes to total_time_watched, but the resync
# summed first watches only, so it quietly dropped them.

@pytest.mark.django_db
def test_resync_counts_rewatch_minutes():
    from django.contrib.auth import get_user_model
    from django.urls import reverse
    from rest_framework.test import APIClient

    from core.models import (
        CachedEpisode, CachedShow, MovieCache, MovieRewatch, RewatchEpisodeState, ShowRewatch, WatchState,
    )

    user = get_user_model().objects.create_user(username="rewatcher", password="x")
    show = CachedShow.objects.create(tmdb_id=9601, title="S", status=CachedShow.Status.ENDED)
    episode = CachedEpisode.objects.create(
        show=show, season_number=1, episode_number=1, tmdb_id=96011, air_date="2020-01-01", runtime_minutes=20,
    )
    WatchState.objects.create(user=user, episode=episode)
    rewatch = ShowRewatch.objects.create(user=user, show=show, round_number=1)
    RewatchEpisodeState.objects.create(rewatch=rewatch, episode=episode)
    movie = MovieCache.objects.create(tmdb_id=9602, title="M", release_date="2020-01-01", runtime_minutes=100)
    MovieRewatch.objects.create(user=user, movie=movie)

    client = APIClient()
    client.force_authenticate(user=user)
    response = client.post(reverse("profile-resync-stats"))
    assert response.status_code == 200
    assert response.data["total_time_watched"] == 20 + 20 + 100


@pytest.mark.django_db
def test_untick_never_drives_watch_time_below_zero():
    # A counter that drifted below the truth (e.g. an old resync) used to make
    # F() - minutes go negative, which the PositiveIntegerField rejects (500).
    from django.contrib.auth import get_user_model
    from django.urls import reverse
    from rest_framework.test import APIClient

    from core.models import CachedEpisode, CachedShow, UserProfile, WatchState

    user = get_user_model().objects.create_user(username="drifted", password="x")
    show = CachedShow.objects.create(tmdb_id=9701, title="S", status=CachedShow.Status.ENDED)
    episode = CachedEpisode.objects.create(
        show=show, season_number=1, episode_number=1, tmdb_id=97011, air_date="2020-01-01", runtime_minutes=45,
    )
    WatchState.objects.create(user=user, episode=episode)
    UserProfile.objects.update_or_create(user=user, defaults={"total_time_watched": 10})

    client = APIClient()
    client.force_authenticate(user=user)
    response = client.post(reverse("watch-state-toggle"), {"episode_id": episode.pk}, format="json")
    assert response.status_code == 200
    assert UserProfile.objects.get(user=user).total_time_watched == 0
