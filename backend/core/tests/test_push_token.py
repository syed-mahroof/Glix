import pytest
from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from core.models import NotificationPreference

User = get_user_model()
TOKEN = "ExponentPushToken[shared-phone]"


def _client_for(user):
    client = APIClient()
    client.force_authenticate(user)
    return client


@pytest.mark.django_db
def test_registering_a_device_token_takes_it_off_the_previous_account():
    a = User.objects.create_user(username="pa", email="pa@example.com", password="pw12345678")
    b = User.objects.create_user(username="pb", email="pb@example.com", password="pw12345678")
    NotificationPreference.objects.create(user=a, push_token=TOKEN)

    response = _client_for(b).patch(reverse("notification-preferences"), {"push_token": TOKEN}, format="json")

    assert response.status_code == 200
    assert NotificationPreference.objects.get(user=a).push_token is None
    assert NotificationPreference.objects.get(user=b).push_token == TOKEN


@pytest.mark.django_db
def test_logout_with_this_devices_token_stops_its_pushes():
    a = User.objects.create_user(username="pc", email="pc@example.com", password="pw12345678")
    NotificationPreference.objects.create(user=a, push_token=TOKEN)

    response = APIClient().post(
        reverse("auth-logout"), {"refresh": str(RefreshToken.for_user(a)), "push_token": TOKEN}, format="json"
    )

    assert response.status_code == 205
    assert NotificationPreference.objects.get(user=a).push_token is None


@pytest.mark.django_db
def test_logout_keeps_another_devices_token_and_old_builds_unchanged():
    a = User.objects.create_user(username="pd", email="pd@example.com", password="pw12345678")
    NotificationPreference.objects.create(user=a, push_token=TOKEN)

    other = APIClient().post(
        reverse("auth-logout"), {"refresh": str(RefreshToken.for_user(a)), "push_token": "ExponentPushToken[other]"}, format="json"
    )
    old_build = APIClient().post(reverse("auth-logout"), {"refresh": str(RefreshToken.for_user(a))}, format="json")

    assert other.status_code == 205 and old_build.status_code == 205
    assert NotificationPreference.objects.get(user=a).push_token == TOKEN
