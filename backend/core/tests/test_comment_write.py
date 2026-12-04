"""
backend/core/tests/test_comment_write.py

Comment writes (2026-12-05): `body` was a read-only SerializerMethodField,
so POST/PATCH silently dropped the text and every comment saved empty.
Edits could also move a comment to another show or thread.
"""

import pytest
from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework.test import APIClient

from core.models import CachedShow, Comment

User = get_user_model()


@pytest.fixture
def author():
    return User.objects.create_user(username="author", password="password")


@pytest.fixture
def client(author):
    api = APIClient()
    api.force_authenticate(user=author)
    return api


@pytest.fixture
def show():
    return CachedShow.objects.create(tmdb_id=8101, title="Show A", status=CachedShow.Status.ENDED)


@pytest.fixture
def other_show():
    return CachedShow.objects.create(tmdb_id=8102, title="Show B", status=CachedShow.Status.ENDED)


@pytest.mark.django_db
def test_create_saves_body(client, show):
    response = client.post(
        reverse("comment-list-create"), {"show": show.pk, "body": "hello world"}, format="json"
    )
    assert response.status_code == 201
    assert response.data["body"] == "hello world"
    assert Comment.objects.get().body == "hello world"


@pytest.mark.django_db
def test_create_rejects_missing_body(client, show):
    response = client.post(reverse("comment-list-create"), {"show": show.pk}, format="json")
    assert response.status_code == 400
    assert not Comment.objects.exists()


@pytest.mark.django_db
def test_reply_saves_body(client, author, show):
    parent = Comment.objects.create(user=author, show=show, body="top")
    response = client.post(
        reverse("comment-replies", args=[parent.id]), {"body": "a reply"}, format="json"
    )
    assert response.status_code == 201
    assert Comment.objects.get(parent=parent).body == "a reply"


@pytest.mark.django_db
def test_edit_changes_body(client, author, show):
    comment = Comment.objects.create(user=author, show=show, body="before")
    response = client.patch(
        reverse("comment-detail", args=[comment.id]), {"body": "after", "is_spoiler": True}, format="json"
    )
    assert response.status_code == 200
    comment.refresh_from_db()
    assert (comment.body, comment.is_spoiler, comment.is_edited) == ("after", True, True)


@pytest.mark.django_db
def test_edit_cannot_move_comment(client, author, show, other_show):
    other_thread = Comment.objects.create(user=author, show=other_show, body="elsewhere")
    comment = Comment.objects.create(user=author, show=show, body="before")
    response = client.patch(
        reverse("comment-detail", args=[comment.id]),
        {"body": "after", "show": other_show.pk, "parent": str(other_thread.id)},
        format="json",
    )
    assert response.status_code == 200
    comment.refresh_from_db()
    assert comment.body == "after"
    assert comment.show_id == show.pk
    assert comment.parent_id is None


@pytest.mark.django_db
def test_deleted_comment_still_shows_placeholder(client, author, show):
    Comment.objects.create(user=author, show=show, body="secret", is_deleted=True)
    response = client.get(reverse("comment-list-create"), {"show_id": show.pk})
    assert response.status_code == 200
    assert response.data["results"][0]["body"] == "[This comment was deleted]"
