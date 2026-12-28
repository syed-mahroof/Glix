from types import SimpleNamespace
from unittest.mock import Mock

import pytest
import requests
from django.core.cache import cache
from rest_framework.exceptions import Throttled

from core.search_views import UniversalSearchView
from core.services import TMDBRateLimitError, TMDBService


def test_glix_throttle_logs_request_id_and_route_without_the_query(client, monkeypatch, caplog):
    monkeypatch.setattr(
        "rest_framework_simplejwt.authentication.JWTAuthentication.authenticate",
        lambda *_: (SimpleNamespace(is_authenticated=True, pk=1), None),
    )
    monkeypatch.setattr(UniversalSearchView, "check_throttles", Mock(side_effect=Throttled(wait=45)))
    response = client.get("/api/v1/search/universal/", {"query": "private-search"}, headers={"Rndr-Id": "render-test"})

    assert response.status_code == 429
    assert response["X-Glix-Rate-Limit-Source"] == "glix-throttle"
    assert response["X-Glix-Request-Id"] == "render-test"
    assert response["Retry-After"] == "45"
    assert "source=glix-throttle method=GET route=search-universal request_id=render-test" in caplog.text
    assert "retry_after=45" in caplog.text
    assert "private-search" not in caplog.text


def test_tmdb_throttle_passes_through_without_retrying_and_logs_its_source(client, monkeypatch, caplog, settings):
    settings.TMDB_API_KEY = "test-only"
    monkeypatch.setattr(
        "rest_framework_simplejwt.authentication.JWTAuthentication.authenticate",
        lambda *_: (SimpleNamespace(is_authenticated=True, pk=1), None),
    )
    service = TMDBService()
    retry = service.session.get_adapter("https://").max_retries
    assert not retry.is_retry("GET", 429, has_retry_after=True)
    assert not retry.is_retry("GET", 429, has_retry_after=False)
    assert retry.is_retry("GET", 503, has_retry_after=True)
    upstream = requests.Response()
    upstream.status_code = 429
    upstream.url = "https://example.test/3/search/multi"
    upstream.headers["Retry-After"] = "75"
    monkeypatch.setattr(requests.Session, "get", Mock(return_value=upstream))
    monkeypatch.setattr("core.services.safe_cache_get", lambda *_: None)

    response = client.get("/api/v1/search/universal/", {"query": "test"})

    assert response.status_code == 429
    assert response.json() == {"detail": "TMDB rate limit exceeded."}
    assert response["X-Glix-Rate-Limit-Source"] == "tmdb"
    assert response["Retry-After"] == "75"
    assert "source=tmdb method=GET route=search-universal" in caplog.text
    assert response["X-Glix-Request-Id"] in caplog.text


@pytest.mark.parametrize(("method", "path", "body"), [
    ("get", "discover/feed/?type=tv", None),
    ("get", "discover/feed/?type=movie", None),
    ("get", "discover/genres/?type=tv", None),
    ("get", "discover/genres/?type=movie", None),
    ("get", "discover/filter/?type=movie", None),
    ("get", "discover/providers/?type=tv", None),
    ("get", "discover/releases/?type=movie", None),
    ("get", "profile/avatar-options/", None),
    ("post", "watchlist/add/", {"show_id": 888}),
    ("post", "movies/add/", {"movie_id": 889}),
])
@pytest.mark.django_db
def test_other_tmdb_endpoints_preserve_the_rate_limit(client, monkeypatch, settings, method, path, body):
    settings.TMDB_API_KEY = "test-only"
    settings.WATCHMODE_API_KEY = ""
    settings.CACHES = {
        alias: {"BACKEND": "django.core.cache.backends.locmem.LocMemCache", "LOCATION": f"tmdb-429-{alias}"}
        for alias in settings.CACHES
    }
    cache.clear()
    monkeypatch.setattr(
        "rest_framework_simplejwt.authentication.JWTAuthentication.authenticate",
        lambda *_: (SimpleNamespace(is_authenticated=True, pk=1), None),
    )
    upstream = requests.Response()
    upstream.status_code = 429
    upstream.headers["Retry-After"] = "15"
    monkeypatch.setattr(requests.Session, "get", Mock(return_value=upstream))

    send = getattr(client, method)
    response = send(f"/api/v1/{path}", data=body or {}, headers={"Rndr-Id": "render-rate-limit-test"})

    assert response.status_code == 429
    assert response.json() == {"detail": "TMDB rate limit exceeded."}
    assert response["X-Glix-Rate-Limit-Source"] == "tmdb"
    assert response["Retry-After"] == "15"
    assert response["X-Glix-Request-Id"] == "render-rate-limit-test"


def _tmdb_answers(monkeypatch, settings, *status_and_wait):
    """TMDB sends these answers in order; returns (slept seconds, get mock)."""
    settings.TMDB_API_KEY = "test-only"
    answers = []
    for status, wait in status_and_wait:
        answer = requests.Response()
        answer.status_code = status
        answer._content = b'{"ok": true}'
        if wait is not None:
            answer.headers["Retry-After"] = wait
        answers.append(answer)
    get = Mock(side_effect=answers)
    monkeypatch.setattr(requests.Session, "get", get)
    slept = []
    monkeypatch.setattr("time.sleep", slept.append)
    return slept, get


def test_the_import_waits_out_a_short_tmdb_limit(monkeypatch, settings):
    slept, _ = _tmdb_answers(monkeypatch, settings, (429, "3"), (429, None), (200, None))
    assert TMDBService(wait_on_rate_limit=True)._request("/tv/1") == {"ok": True}
    assert slept == [3, 1]


def test_the_import_gives_up_after_two_capped_waits(monkeypatch, settings):
    slept, get = _tmdb_answers(monkeypatch, settings, (429, "75"), (429, "75"), (429, "75"))
    with pytest.raises(TMDBRateLimitError):
        TMDBService(wait_on_rate_limit=True)._request("/tv/1")
    assert slept == [10, 10]
    assert get.call_count == 3


def test_a_page_request_never_waits_for_tmdb(monkeypatch, settings):
    slept, get = _tmdb_answers(monkeypatch, settings, (429, "3"))
    with pytest.raises(TMDBRateLimitError):
        TMDBService()._request("/tv/1")
    assert slept == []
    assert get.call_count == 1
