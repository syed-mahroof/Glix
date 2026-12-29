"""
With TMDB down, a view that did not catch the failure itself answered
"An unexpected server error occurred." (500), and others showed text meant for
logs, such as "Show 777 unavailable from TMDB and not cached."
"""
from unittest.mock import patch

import pytest
from django.contrib.auth.models import User
from rest_framework.test import APIClient


@pytest.mark.django_db
@pytest.mark.parametrize("path, detail", [
    ("discover/genres/", "Discovery is temporarily unavailable."),
    ("shows/777/", "Couldn't load this show. Please try again."),
    ("movies/777/detail/", "Couldn't load this movie. Please try again."),
    ("search/universal/?query=thor", "Search isn't working right now. Please try again."),
])
def test_says_so_in_plain_words(path, detail):
    client = APIClient(raise_request_exception=False)
    client.force_authenticate(User.objects.create_user(username="viewer"))
    with patch("core.services.TMDBService._request", return_value=None), \
            patch("core.views.safe_cache_get", return_value=None):
        response = client.get(f"/api/v1/{path}")
    assert (response.status_code, response.json()["detail"]) == (502, detail)
