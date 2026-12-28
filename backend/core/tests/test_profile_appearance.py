from unittest.mock import patch

import pytest
from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework.test import APIClient


@pytest.mark.django_db
def test_appearance_round_trip_and_public_privacy():
    owner = get_user_model().objects.create_user(username="owner")
    visitor = get_user_model().objects.create_user(username="visitor")
    own = APIClient()
    own.force_authenticate(owner)
    other = APIClient()
    other.force_authenticate(visitor)
    profile_url = reverse("profile")
    public_url = reverse("user-profile-detail", args=["owner"])
    assert other.get(public_url).data["appearance"] == {}

    owner.profile.earned_badges = ["legend"]
    owner.profile.save(update_fields=["earned_badges"])
    appearance = {
        "avatar": "dragon", "cover": "/cover.jpg", "crop": 76,
        "frame": "jade", "badge": "legend", "bio": "Festival nights.",
    }
    response = own.patch(profile_url, {"appearance": appearance}, format="json")
    assert response.status_code == 200, response.data
    assert response.data["appearance"] == appearance
    assert other.get(public_url).data["appearance"] == appearance

    for bad in [{"cover": "https://other.invalid/cover.jpg"}, {"crop": 101},
                {"avatar": "unknown"}, {"frame": "metal"}, {"badge": "hall_of_fame"}, {"bio": "x" * 57}]:
        assert own.patch(profile_url, {"appearance": bad}, format="json").status_code == 400
    assert own.get(profile_url).data["appearance"] == appearance

    response = own.patch(profile_url, {"appearance": {"cover": None}, "profile_picture": "https://example.org/a.png"}, format="json")
    assert response.status_code == 200
    assert response.data["appearance"] == {**appearance, "avatar": None, "cover": None}
    assert other.get(public_url).data["profile_picture"] == "https://example.org/a.png"
    own.patch(profile_url, {"is_private": True}, format="json")
    assert other.get(public_url).status_code == 404


@pytest.mark.django_db
def test_backdrops_only_return_tmdb_image_paths(settings):
    settings.TMDB_API_KEY = "test"
    owner = get_user_model().objects.create_user(username="owner")
    client = APIClient()
    url = reverse("profile-backdrops", args=["movie", 1003596])
    assert client.get(url).status_code in (401, 403)
    client.force_authenticate(owner)
    with patch("core.services.TMDBService._request", return_value={
        "backdrops": [{"file_path": "/still.jpg"}, {"file_path": "//unsafe.jpg"}, {"file_path": "/still.jpg"}],
        "posters": [{"file_path": "/poster.jpg"}],
    }) as request:
        assert client.get(url).data == {"backdrops": ["/still.jpg"]}
        assert request.call_args.args[0] == "/movie/1003596/images"
    assert client.get(reverse("profile-backdrops", args=["person", 2])).status_code == 404

