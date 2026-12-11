import io
from unittest.mock import MagicMock, patch

import pytest
from django.core.cache import cache
from django.test import override_settings
from PIL import Image

from core.poster_color import dominant_color

LOCMEM = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache", "LOCATION": "poster-color-tests"}}


@pytest.fixture(autouse=True)
def local_cache():
    with override_settings(CACHES=LOCMEM):
        cache.clear()
        yield
        cache.clear()


def png_response(color=(58, 110, 165)):
    buf = io.BytesIO()
    Image.new("RGB", (92, 138), color).save(buf, "PNG")
    resp = MagicMock()
    resp.content = buf.getvalue()
    resp.raise_for_status.return_value = None
    return resp


def test_solid_poster_returns_its_hex():
    with patch("core.poster_color.requests.get", return_value=png_response()) as get:
        out = dominant_color("/abc.jpg")
    assert get.call_args.args[0] == "https://image.tmdb.org/t/p/w92/abc.jpg"
    assert get.call_args.kwargs["timeout"] == 3
    got = tuple(int(out[i:i + 2], 16) for i in (1, 3, 5))
    assert out.startswith("#") and len(out) == 7
    assert all(abs(g - w) <= 2 for g, w in zip(got, (58, 110, 165)))


def test_none_poster_returns_none_without_network():
    with patch("core.poster_color.requests.get") as get:
        assert dominant_color(None) is None
    get.assert_not_called()


def test_network_failure_returns_none_and_is_cached():
    with patch("core.poster_color.requests.get", side_effect=RuntimeError("boom")) as get:
        assert dominant_color("/bad.jpg") is None
        assert dominant_color("/bad.jpg") is None
    assert get.call_count == 1


def test_bad_image_bytes_return_none():
    resp = MagicMock()
    resp.content = b"not an image"
    with patch("core.poster_color.requests.get", return_value=resp):
        assert dominant_color("/junk.jpg") is None


def test_second_call_is_cached():
    with patch("core.poster_color.requests.get", return_value=png_response()) as get:
        first = dominant_color("/abc.jpg")
        assert dominant_color("/abc.jpg") == first
    assert get.call_count == 1


def test_prefers_saturated_colour_over_larger_grey():
    img = Image.new("RGB", (92, 138), (128, 128, 128))
    img.paste((200, 30, 30), (0, 0, 92, 40))
    buf = io.BytesIO()
    img.save(buf, "PNG")
    resp = MagicMock()
    resp.content = buf.getvalue()
    with patch("core.poster_color.requests.get", return_value=resp):
        out = dominant_color("/mix.jpg")
    assert int(out[1:3], 16) > 150 and int(out[3:5], 16) < 90


def test_path_without_leading_slash_returns_none_without_network():
    with patch("core.poster_color.requests.get") as get:
        assert dominant_color("http://evil.test/x.jpg") is None
        assert dominant_color(123) is None
    get.assert_not_called()


def test_request_does_not_follow_redirects():
    with patch("core.poster_color.requests.get", return_value=png_response()) as get:
        dominant_color("/redir.jpg")
    assert get.call_args.kwargs["allow_redirects"] is False


def test_failure_sentinel_cached_for_an_hour_success_for_30_days():
    with patch("core.poster_color.requests.get", side_effect=RuntimeError("boom")),          patch("core.poster_color.safe_cache_set") as put:
        dominant_color("/bad2.jpg")
    assert put.call_args.args[2] == 3600
    with patch("core.poster_color.requests.get", return_value=png_response()),          patch("core.poster_color.safe_cache_set") as put:
        dominant_color("/ok2.jpg")
    assert put.call_args.args[2] == 30 * 24 * 3600
