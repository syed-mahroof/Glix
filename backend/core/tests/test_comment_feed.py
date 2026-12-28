"""
backend/core/tests/test_comment_feed.py

CommentFeedView (Phase 75.6) — GET /api/comments/feed/, the single-query
replacement for community.tsx's old client-side fan-out (up to 8 parallel
GET /comments/?show_id= requests, one per tracked show, merged in JS).
"""

import pytest
from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework.test import APIClient

from core.models import CachedEpisode, CachedShow, Comment, Watchlist, WatchState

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
def test_comment_feed_only_includes_tracked_shows(api_client, create_user):
    user = create_user("viewer")
    tracked_show = CachedShow.objects.create(tmdb_id=8001, title="Tracked Show", status=CachedShow.Status.ENDED)
    untracked_show = CachedShow.objects.create(tmdb_id=8002, title="Untracked Show", status=CachedShow.Status.ENDED)
    Watchlist.objects.create(user=user, show=tracked_show)

    other_user = create_user("commenter")
    Comment.objects.create(user=other_user, show=tracked_show, body="Great episode")
    Comment.objects.create(user=other_user, show=untracked_show, body="Shouldn't appear")

    api_client.force_authenticate(user=user)
    response = api_client.get(reverse("comment-feed"))
    assert response.status_code == 200
    bodies = {row["body"] for row in response.data["results"]}
    assert bodies == {"Great episode"}


@pytest.mark.django_db
def test_comment_feed_excludes_replies(api_client, create_user):
    user = create_user("viewer2")
    show = CachedShow.objects.create(tmdb_id=8003, title="Show", status=CachedShow.Status.ENDED)
    Watchlist.objects.create(user=user, show=show)

    other_user = create_user("commenter2")
    top_level = Comment.objects.create(user=other_user, show=show, body="Top level")
    Comment.objects.create(user=other_user, show=show, body="A reply", parent=top_level)

    api_client.force_authenticate(user=user)
    response = api_client.get(reverse("comment-feed"))
    assert response.status_code == 200
    bodies = [row["body"] for row in response.data["results"]]
    assert bodies == ["Top level"]


@pytest.mark.django_db
def test_comment_feed_empty_when_nothing_tracked(api_client, create_user):
    user = create_user("viewer3")
    api_client.force_authenticate(user=user)
    response = api_client.get(reverse("comment-feed"))
    assert response.status_code == 200
    assert response.data["results"] == []


@pytest.mark.django_db
def test_comment_feed_says_what_each_comment_is_about(api_client, create_user, django_assert_num_queries):
    """The feed mixes shows, so each row names its show and episode. Episode
    comments appear only once the viewer has watched that episode, and the
    names cost no query per comment."""
    user = create_user("viewer4")
    show = CachedShow.objects.create(tmdb_id=8004, title="Silo", poster_path="/silo.jpg", status=CachedShow.Status.RETURNING)
    seen, unseen = (
        CachedEpisode.objects.create(tmdb_id=80040 + n, show=show, season_number=3, episode_number=n, title=f"E{n}")
        for n in (6, 7)
    )
    Watchlist.objects.create(user=user, show=show)
    WatchState.objects.create(user=user, episode=seen)
    other = create_user("commenter4")
    Comment.objects.create(user=other, show=show, body="About the show")
    Comment.objects.create(user=other, episode=seen, body="About E06")
    Comment.objects.create(user=other, episode=unseen, body="About E07")

    api_client.force_authenticate(user=user)
    with django_assert_num_queries(2):  # the page's count and its rows
        rows = {row["body"]: row for row in api_client.get(reverse("comment-feed")).data["results"]}

    about = {"show": 8004, "title": "Silo", "poster_path": "/silo.jpg"}
    assert set(rows) == {"About the show", "About E06"}
    assert rows["About the show"]["about"] == {**about, "season": None, "episode": None}
    assert rows["About E06"]["about"] == {**about, "season": 3, "episode": 6}
