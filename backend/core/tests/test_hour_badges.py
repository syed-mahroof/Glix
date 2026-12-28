"""Every badge on the achievements screen for hours watched can be earned."""

import pytest

from core.models import CachedEpisode, CachedShow, UserProfile, WatchState
from core.tasks import recalculate_user_badges

HOUR_BADGES = {
    5_999: set(),
    6_000: {"time_titan", "hundred_hours"},
    30_000: {"time_titan", "hundred_hours", "five_hundred_hours"},
    60_000: {"time_titan", "hundred_hours", "five_hundred_hours", "thousand_hours"},
}
ALL_HOUR_BADGES = HOUR_BADGES[60_000]


def _profile(user, minutes):
    UserProfile.objects.update_or_create(user=user, defaults={"total_time_watched": minutes})


def _earned(user):
    return [b for b in UserProfile.objects.get(user=user).earned_badges if b in ALL_HOUR_BADGES]


@pytest.mark.django_db
@pytest.mark.parametrize("minutes, expected", HOUR_BADGES.items())
def test_watching_an_episode_awards_hour_badges(django_user_model, minutes, expected):
    user = django_user_model.objects.create_user(username="hours_signal")
    _profile(user, minutes)
    show = CachedShow.objects.create(tmdb_id=9101, title="Hours")
    episode = CachedEpisode.objects.create(tmdb_id=91011, show=show, season_number=1, episode_number=1, title="One")

    WatchState.objects.create(user=user, episode=episode)

    assert sorted(_earned(user)) == sorted(expected)


@pytest.mark.django_db
@pytest.mark.parametrize("minutes, expected", HOUR_BADGES.items())
def test_recalculation_awards_hour_badges_once(django_user_model, minutes, expected):
    user = django_user_model.objects.create_user(username="hours_task")
    _profile(user, minutes)

    recalculate_user_badges(user.id)
    recalculate_user_badges(user.id)

    assert sorted(_earned(user)) == sorted(expected)
