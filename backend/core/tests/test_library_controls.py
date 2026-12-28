from unittest.mock import patch

import pytest
from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework.test import APIClient

from core.models import CachedShow, MovieCache, MovieReview, MovieWatchlist, ShowReview, Watchlist

pytestmark = pytest.mark.django_db


def test_taste_requires_both_opt_ins_and_honours_revocation_and_private_mode():
    user = get_user_model().objects.create_user(username="viewer")
    friend = get_user_model().objects.create_user(username="friend")
    client = APIClient()
    url = reverse("user-taste", args=["friend"])
    assert client.get(url).status_code in (401, 403)
    client.force_authenticate(user)
    assert client.get(url).status_code == 403
    assert client.patch(reverse("profile"), {"share_taste": True}, format="json").data["share_taste"]
    assert client.get(url).status_code == 404
    friend.profile.share_taste = True
    friend.profile.save()
    assert client.get(url).data == {"shared": 0, "agreed": 0, "favourites": []}
    show = CachedShow.objects.create(tmdb_id=1, title="Show", poster_path="/s.jpg")
    movie = MovieCache.objects.create(tmdb_id=1, title="Movie")
    for person, a, b in [(user, 5, 2), (friend, 4, 3.5)]:
        ShowReview.objects.create(user=person, show=show, rating=a, note="private")
        MovieReview.objects.create(user=person, movie=movie, rating=b)
    assert client.get(url).data == {
        "shared": 2, "agreed": 1,
        "favourites": [{"kind": "show", "title": "Show", "poster_path": "/s.jpg", "tmdb_id": 1}],
    }
    friend.profile.is_private = True
    friend.profile.save()
    assert client.get(url).status_code == 404
    friend.profile.is_private = False
    friend.profile.save()
    client.patch(reverse("profile"), {"share_taste": False}, format="json")
    assert client.get(url).status_code == 403


@pytest.mark.parametrize("kind", ["movie", "tv"])
@patch("core.services.TMDBService._request")
def test_saved_posters_only(request_tmdb, kind, settings):
    settings.TMDB_API_KEY = "test"
    user = get_user_model().objects.create_user(username="viewer")
    client = APIClient()
    client.force_authenticate(user)
    url = reverse("library-posters", args=[kind, 1])
    assert client.get(url).status_code == 404
    request_tmdb.assert_not_called()
    if kind == "tv":
        Watchlist.objects.create(user=user, show=CachedShow.objects.create(tmdb_id=1, title="Show"))
    else:
        MovieWatchlist.objects.create(user=user, movie=MovieCache.objects.create(tmdb_id=1, title="Movie"))
    request_tmdb.return_value = {"posters": [{"file_path": p} for p in ("/a.jpg", "/a.jpg", None, "/b.png", "//bad")]}
    assert client.get(url).data == {"posters": ["/a.jpg", "/b.png"]}
    assert request_tmdb.call_args.args[0] == f"/{kind}/1/images"

