import pytest
from django.contrib.auth.models import User
from django.core.cache import caches


@pytest.fixture(autouse=True)
def _clear_throttle_cache():
    caches["throttling"].clear()
    yield
    caches["throttling"].clear()


@pytest.mark.django_db
def test_admin_login_blocks_after_repeated_failures_for_a_username(client):
    User.objects.create_superuser("boss", "boss@example.com", "right-pass-123")
    for _ in range(5):
        response = client.post("/admin/login/", {"username": "boss", "password": "wrong"})
        assert response.status_code == 200  # the normal "wrong password" form
    blocked = client.post("/admin/login/", {"username": "Boss", "password": "right-pass-123"})
    assert blocked.status_code == 429


@pytest.mark.django_db
def test_admin_login_still_works_below_the_limit(client):
    User.objects.create_superuser("boss", "boss@example.com", "right-pass-123")
    client.post("/admin/login/", {"username": "boss", "password": "wrong"})
    ok = client.post("/admin/login/", {"username": "boss", "password": "right-pass-123"})
    assert ok.status_code == 302


@pytest.mark.django_db
def test_admin_login_page_get_is_not_throttled(client):
    for _ in range(10):
        assert client.get("/admin/login/").status_code == 200
