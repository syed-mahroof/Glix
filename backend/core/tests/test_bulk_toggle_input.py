import pytest
from django.contrib.auth.models import User
from rest_framework.test import APIClient

URL = "/api/v1/watch-state/bulk-toggle/"


@pytest.fixture
def client(db):
    c = APIClient()
    c.force_authenticate(User.objects.create_user(username="bulk", password="pw"))
    return c


def test_rejects_non_integer_ids_with_400_not_500(client):
    assert client.post(URL, {"episode_ids": ["abc"], "watched": True}, format="json").status_code == 400


def test_rejects_oversized_payload(client):
    ids = list(range(1, 5002))
    assert client.post(URL, {"episode_ids": ids, "watched": True}, format="json").status_code == 400
