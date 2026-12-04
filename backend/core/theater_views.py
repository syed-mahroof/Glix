"""
backend/core/theater_views.py

"Theater watches" — a dated log of cinema trips (see TheaterVisit), shown
on the client as a pinned list on My Lists plus a yearly analytics screen.
Routes live in lists_urls.py since the client treats this as a list.
"""

import calendar
from collections import Counter
from datetime import date, datetime, time, timedelta

from django.db import transaction
from django.db.models import F
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from core.dates import has_released
from core.models import MovieCache, MovieWatchlist, MovieWatchState, TheaterVisit, UserProfile

SCREEN_LABELS = dict(TheaterVisit.Screen.choices)
UNRELEASED_MESSAGE = "This movie hasn't released yet — you can't log a theater visit."


def format_label(screen: str, is_3d: bool) -> str:
    """'IMAX 3D', 'PXL', '3D' or '' (nothing set)."""
    parts = [SCREEN_LABELS[screen]] if screen else []
    if is_3d:
        parts.append("3D")
    return " ".join(parts)


def _visit_year(visit) -> int:
    # An undated visit belongs to the year it was logged.
    return visit.watched_on.year if visit.watched_on else visit.created_at.year


def _newest_first(visit):
    return (visit.watched_on or visit.created_at.date(), visit.created_at)


def visit_json(visit) -> dict:
    movie = visit.movie
    return {
        "id": visit.id,
        "tmdb_id": movie.tmdb_id,
        "title": movie.title,
        "poster_path": movie.poster_path,
        "watched_on": visit.watched_on,
        "screen": visit.screen,
        "is_3d": visit.is_3d,
        "format": format_label(visit.screen, visit.is_3d),
        "created_at": visit.created_at,
    }


def _stats(visits: list) -> dict:
    """All analytics for one year (or all time) in a single Python pass over
    rows already loaded — no extra queries."""
    languages: Counter = Counter()
    genres: Counter = Counter()
    formats: Counter = Counter()
    weekdays: Counter = Counter()
    per_movie: Counter = Counter()
    by_month = [0] * 12
    minutes = first_day = undated = 0

    for visit in visits:
        movie = visit.movie
        per_movie[movie.tmdb_id] += 1
        minutes += movie.runtime_minutes or 0
        languages[movie.original_language or "unknown"] += 1
        for genre in (movie.genres_string or "").split(","):
            if genre.strip():
                genres[genre.strip()] += 1
        label = format_label(visit.screen, visit.is_3d)
        if label:
            formats[label] += 1
        if visit.watched_on is None:
            undated += 1
            continue
        by_month[visit.watched_on.month - 1] += 1
        weekdays[visit.watched_on.weekday()] += 1
        if movie.release_date and visit.watched_on == movie.release_date:
            first_day += 1

    movies = {v.movie.tmdb_id: v.movie for v in visits}
    repeats = [
        {"tmdb_id": tmdb_id, "title": movies[tmdb_id].title,
         "poster_path": movies[tmdb_id].poster_path, "count": count}
        for tmdb_id, count in per_movie.most_common(3) if count > 1
    ]
    return {
        "visits": len(visits),
        "films": len(per_movie),
        "minutes": minutes,
        "undated": undated,
        "first_day": first_day,
        "by_language": [{"language": k, "count": n} for k, n in languages.most_common()],
        "by_genre": [{"genre": k, "count": n} for k, n in genres.most_common(8)],
        "by_format": [{"format": k, "count": n} for k, n in formats.most_common()],
        "by_month": by_month,
        "favorite_weekday": calendar.day_name[weekdays.most_common(1)[0][0]] if weekdays else None,
        "repeats": repeats,
    }


def parse_visit_fields(data) -> tuple[dict, str | None]:
    """Optional fields shared by create and edit. Absent keys are left out
    so PATCH only touches what was sent."""
    fields: dict = {}
    if "watched_on" in data:
        raw = data.get("watched_on")
        if raw in (None, ""):
            fields["watched_on"] = None
        else:
            try:
                watched_on = date.fromisoformat(str(raw))
            except ValueError:
                return {}, "watched_on must be a YYYY-MM-DD date."
            # +1 day: a user ahead of the server's time zone can be on "tomorrow".
            if watched_on > timezone.localdate() + timedelta(days=1):
                return {}, "That date is in the future."
            fields["watched_on"] = watched_on
    if "screen" in data:
        screen = data.get("screen") or ""
        if screen not in TheaterVisit.Screen.values:
            return {}, "Unknown screen format."
        fields["screen"] = screen
    if "is_3d" in data:
        fields["is_3d"] = data.get("is_3d") in (True, "true", "1", 1)
    return fields, None


def log_theater_visit(user, movie, fields: dict) -> tuple[TheaterVisit, bool]:
    """Create a visit and, if the movie isn't watched yet, mark it watched
    the same way MovieWatchStateToggleView does (profile row locked, F()
    update, watchlist entry). Returns (visit, newly_marked). Call inside
    transaction.atomic(); the caller owns the release gate."""
    profile, _ = UserProfile.objects.select_for_update().get_or_create(user=user)
    visit = TheaterVisit.objects.create(user=user, movie=movie, **fields)
    if MovieWatchState.objects.filter(user=user, movie=movie).exists():
        return visit, False
    watched_on = fields.get("watched_on")
    watched_at = (timezone.make_aware(datetime.combine(watched_on, time(12)))
                  if watched_on else timezone.now())
    UserProfile.objects.filter(pk=profile.pk).update(
        total_time_watched=F("total_time_watched") + movie.runtime_minutes
    )
    MovieWatchState.objects.create(user=user, movie=movie, watched_at=watched_at)
    MovieWatchlist.objects.get_or_create(user=user, movie=movie)
    return visit, True


def _visits_for(user):
    return TheaterVisit.objects.filter(user=user).select_related("movie").only(
        "id", "watched_on", "screen", "is_3d", "created_at", "movie_id",
        "movie__tmdb_id", "movie__title", "movie__poster_path", "movie__release_date",
        "movie__runtime_minutes", "movie__genres_string", "movie__original_language",
    )


class TheaterVisitsView(APIView):
    """
    GET  /api/theater/?year=2026|all  — {year, available_years, visits, stats}
    GET  /api/theater/?movie=<tmdb_id> — {visits} for one movie (Add to list sheet)
    POST /api/theater/  Body: {movie_id, watched_on?, screen?, is_3d?}

    Not paginated (AI_RULES §3.10 exception): it's the user's own cinema
    trips — tens per year — and the stats need every row anyway.
    # ponytail: one indexed query per GET, then Python; add a cache key
    # like analytics_movies_cache_key if a user ever logs thousands.
    """

    permission_classes = [IsAuthenticated]

    def get(self, request):
        visits = _visits_for(request.user)
        movie = request.query_params.get("movie")
        if movie is not None:
            if not movie.isdigit():
                return Response({"detail": "movie must be a TMDB id."}, status=status.HTTP_400_BAD_REQUEST)
            rows = sorted(visits.filter(movie_id=int(movie)), key=_newest_first, reverse=True)
            return Response({"visits": [visit_json(v) for v in rows]})

        rows = list(visits)
        current_year = timezone.localdate().year
        available_years = sorted({_visit_year(v) for v in rows} | {current_year}, reverse=True)
        raw_year = request.query_params.get("year", "")
        if raw_year == "all":
            year, selected = "all", rows
        else:
            year = int(raw_year) if raw_year.isdigit() else current_year
            selected = [v for v in rows if _visit_year(v) == year]
        selected.sort(key=_newest_first, reverse=True)
        return Response({
            "year": year,
            "available_years": available_years,
            "visits": [visit_json(v) for v in selected],
            "stats": _stats(selected),
        })

    def post(self, request):
        movie_id = str(request.data.get("movie_id", ""))
        if not movie_id.isdigit():
            return Response({"detail": "movie_id is required."}, status=status.HTTP_400_BAD_REQUEST)
        movie = get_object_or_404(MovieCache, pk=int(movie_id))
        fields, error = parse_visit_fields(request.data)
        if error:
            return Response({"detail": error}, status=status.HTTP_400_BAD_REQUEST)
        if not has_released(movie.release_date):
            return Response({"detail": UNRELEASED_MESSAGE}, status=status.HTTP_400_BAD_REQUEST)
        with transaction.atomic():
            visit, marked = log_theater_visit(request.user, movie, fields)
        return Response({**visit_json(visit), "marked_watched": marked}, status=status.HTTP_201_CREATED)


class TheaterVisitDetailView(APIView):
    """
    PATCH  /api/theater/<id>/  — edit date/screen/3D (any subset; null clears the date)
    DELETE /api/theater/<id>/  — remove the visit; the movie stays watched.
    """

    permission_classes = [IsAuthenticated]

    def patch(self, request, visit_id):
        visit = get_object_or_404(_visits_for(request.user), pk=visit_id)
        fields, error = parse_visit_fields(request.data)
        if error:
            return Response({"detail": error}, status=status.HTTP_400_BAD_REQUEST)
        for name, value in fields.items():
            setattr(visit, name, value)
        if fields:
            visit.save(update_fields=list(fields))
        return Response(visit_json(visit))

    def delete(self, request, visit_id):
        get_object_or_404(TheaterVisit, pk=visit_id, user=request.user).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
