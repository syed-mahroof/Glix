"""Personal End Credits tint: the dominant colour of the user's #1 poster."""

import colorsys
import io

import requests
from PIL import Image

from core.cache_utils import safe_cache_get, safe_cache_set

_TTL = 30 * 24 * 3600
_FAIL_TTL = 3600  # failures retry after an hour
_NONE = ""  # cached stand-in for "no colour" (cache.get returns None on a miss)


def _compute(poster_path):
    resp = requests.get(f"https://image.tmdb.org/t/p/w92{poster_path}", timeout=3, allow_redirects=False)
    resp.raise_for_status()
    img = Image.open(io.BytesIO(resp.content)).convert("RGB").resize((24, 36))
    q = img.quantize(colors=5)
    palette = q.getpalette()
    # getcolors() on a P image: (count, palette index), most common first
    ranked = sorted(q.getcolors(), reverse=True)
    rgbs = [tuple(palette[i * 3:i * 3 + 3]) for _, i in ranked]
    for r, g, b in rgbs:
        _, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
        if s >= 0.25 and 0.2 <= v <= 0.95:
            return "#%02x%02x%02x" % (r, g, b)
    return "#%02x%02x%02x" % rgbs[0]


def dominant_color(poster_path):
    """`#rrggbb` for a TMDB poster path, or None. Never raises."""
    if not isinstance(poster_path, str) or not poster_path.startswith("/"):
        return None
    key = f"poster_color:{poster_path}"
    try:
        hit = safe_cache_get(key)
        if hit is not None:
            return hit or None
        try:
            color = _compute(poster_path)
        except Exception:
            color = None
        safe_cache_set(key, color or _NONE, _TTL if color else _FAIL_TTL)
        return color
    except Exception:
        return None
