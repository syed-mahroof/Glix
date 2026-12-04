from datetime import date, timedelta

import pytest
from django.contrib.auth import get_user_model
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient

from core.models import (CustomList, CustomListItem, MovieCache, MovieWatchlist,
                         MovieWatchState, TheaterVisit, UserProfile)

User = get_user_model()
LAST_MONTH = timezone.localdate() - timedelta(days=30)


@pytest.fixture
def user(db):
    return User.objects.create_user(username="cinephile", password="pw")


@pytest.fixture
def client(user):
    api = APIClient()
    api.force_authenticate(user=user)
    return api


def movie(tmdb_id=9001, **kw):
    defaults = dict(title=f"Film {tmdb_id}", poster_path=f"/{tmdb_id}.jpg", runtime_minutes=150,
                    release_date=LAST_MONTH, genres_string="Action, Thriller", original_language="ml")
    defaults.update(kw)
    return MovieCache.objects.create(tmdb_id=tmdb_id, **defaults)


def test_requires_auth(db):
    assert APIClient().get(reverse("theater-visits")).status_code == 401


def test_log_visit_without_date_or_format_marks_watched_once(client, user):
    film = movie()
    response = client.post(reverse("theater-visits"), {"movie_id": film.pk}, format="json")
    assert response.status_code == 201
    assert response.data["watched_on"] is None and response.data["format"] == ""
    assert response.data["marked_watched"] is True
    assert MovieWatchState.objects.filter(user=user, movie=film).exists()
    assert MovieWatchlist.objects.filter(user=user, movie=film).exists()
    assert UserProfile.objects.get(user=user).total_time_watched == 150

    # A repeat visit is its own entry but never double-counts watch time.
    again = client.post(reverse("theater-visits"),
                        {"movie_id": film.pk, "watched_on": str(LAST_MONTH), "screen": "imax", "is_3d": True},
                        format="json")
    assert again.status_code == 201 and again.data["marked_watched"] is False
    assert again.data["format"] == "IMAX 3D"
    assert TheaterVisit.objects.filter(user=user, movie=film).count() == 2
    assert UserProfile.objects.get(user=user).total_time_watched == 150


@pytest.mark.parametrize("body, message", [
    ({"screen": "laser"}, "screen"),
    ({"watched_on": "15-11-2026"}, "watched_on"),
    ({"watched_on": str(timezone.localdate() + timedelta(days=5))}, "future"),
])
def test_rejects_bad_fields(client, body, message):
    film = movie()
    response = client.post(reverse("theater-visits"), {"movie_id": film.pk, **body}, format="json")
    assert response.status_code == 400
    assert message in response.data["detail"]


def test_rejects_unreleased_and_unknown_movie(client):
    film = movie(release_date=timezone.localdate() + timedelta(days=20))
    assert client.post(reverse("theater-visits"), {"movie_id": film.pk}, format="json").status_code == 400
    assert client.post(reverse("theater-visits"), {"movie_id": "abc"}, format="json").status_code == 400
    assert client.post(reverse("theater-visits"), {"movie_id": 123456}, format="json").status_code == 404


def test_year_view_buckets_undated_by_logged_year_and_builds_stats(client, user):
    this_year = timezone.localdate().year
    a = movie(9001, release_date=date(this_year - 1, 3, 1))
    b = movie(9002, original_language="ta", genres_string="Drama", release_date=date(this_year - 1, 6, 6))
    TheaterVisit.objects.create(user=user, movie=a, watched_on=date(this_year - 1, 3, 1), screen="imax", is_3d=True)
    TheaterVisit.objects.create(user=user, movie=a, watched_on=date(this_year - 1, 3, 9), screen="imax", is_3d=True)
    TheaterVisit.objects.create(user=user, movie=b, watched_on=date(this_year - 1, 6, 8))
    TheaterVisit.objects.create(user=user, movie=b)  # undated, logged now

    last = client.get(reverse("theater-visits"), {"year": this_year - 1}).data
    assert last["available_years"] == [this_year, this_year - 1]
    assert [v["watched_on"] for v in last["visits"]] == [
        date(this_year - 1, 6, 8), date(this_year - 1, 3, 9), date(this_year - 1, 3, 1)]
    stats = last["stats"]
    assert (stats["visits"], stats["films"], stats["minutes"], stats["undated"]) == (3, 2, 450, 0)
    assert stats["first_day"] == 1
    assert stats["by_language"][0] == {"language": "ml", "count": 2}
    assert stats["by_format"] == [{"format": "IMAX 3D", "count": 2}]
    assert stats["by_month"][2] == 2 and stats["by_month"][5] == 1
    assert stats["repeats"][0]["tmdb_id"] == a.pk and stats["repeats"][0]["count"] == 2

    current = client.get(reverse("theater-visits")).data
    assert current["year"] == this_year
    assert current["stats"]["undated"] == 1 and current["stats"]["by_month"] == [0] * 12

    everything = client.get(reverse("theater-visits"), {"year": "all"}).data
    assert everything["stats"]["visits"] == 4


def test_movie_filter_patch_and_delete_are_owner_only(client, user):
    film = movie()
    visit = TheaterVisit.objects.create(user=user, movie=film)
    other = User.objects.create_user(username="other")
    theirs = TheaterVisit.objects.create(user=other, movie=film)

    listed = client.get(reverse("theater-visits"), {"movie": film.pk}).data
    assert [v["id"] for v in listed["visits"]] == [visit.id]

    url = reverse("theater-visit-detail", args=[visit.id])
    patched = client.patch(url, {"watched_on": str(LAST_MONTH), "screen": "pxl"}, format="json")
    assert patched.status_code == 200 and patched.data["format"] == "PXL"
    cleared = client.patch(url, {"watched_on": None}, format="json")
    assert cleared.data["watched_on"] is None and cleared.data["format"] == "PXL"

    assert client.patch(reverse("theater-visit-detail", args=[theirs.id]), {}, format="json").status_code == 404
    assert client.delete(url).status_code == 204
    assert not TheaterVisit.objects.filter(pk=visit.id).exists()
    # Removing a visit never un-watches the movie.
    assert client.delete(reverse("theater-visit-detail", args=[theirs.id])).status_code == 404


def test_copy_items_to_lists_and_theater(client, user):
    a, b = movie(9001), movie(9002, release_date=timezone.localdate() + timedelta(days=9))
    source = CustomList.objects.create(user=user, name="Movies 2026")
    target = CustomList.objects.create(user=user, name="Favourites")
    CustomListItem.objects.create(list=target, media_type="movie", tmdb_id=a.pk)
    TheaterVisit.objects.create(user=user, movie=a)
    items = [{"media_type": "movie", "tmdb_id": a.pk}, {"media_type": "movie", "tmdb_id": b.pk},
             {"media_type": "tv", "tmdb_id": 77}]

    response = client.post(reverse("custom-list-item-copy"),
                           {"items": items, "list_ids": [target.id], "to_theater": True}, format="json")
    assert response.status_code == 200
    assert response.data["copied"] == {str(target.id): 2}  # a was already there
    assert response.data["theater_added"] == 0  # a already logged, b unreleased
    assert response.data["skipped_unreleased"] == 1
    assert target.items.count() == 3 and source.items.count() == 0

    other_list = CustomList.objects.create(user=User.objects.create_user(username="x"), name="Theirs")
    denied = client.post(reverse("custom-list-item-copy"), {"items": items, "list_ids": [other_list.id]}, format="json")
    assert denied.status_code == 404
    assert client.post(reverse("custom-list-item-copy"), {"items": [], "list_ids": [target.id]},
                       format="json").status_code == 400


def test_copy_into_theater_logs_undated_visit_and_marks_watched(client, user):
    film = movie(9003)
    response = client.post(reverse("custom-list-item-copy"),
                           {"items": [{"media_type": "movie", "tmdb_id": film.pk}], "to_theater": True}, format="json")
    assert response.data["theater_added"] == 1
    visit = TheaterVisit.objects.get(user=user, movie=film)
    assert visit.watched_on is None
    assert MovieWatchState.objects.filter(user=user, movie=film).exists()
