"""
backend/core/analytics_serializers.py

Plain DRF Serializer (not ModelSerializer) classes for all Analytics
endpoint response shapes. These are data-transfer objects only — no
model writes happen through them.
"""

from rest_framework import serializers


class WatchTimeSummarySerializer(serializers.Serializer):
    total_minutes = serializers.IntegerField()
    total_hours = serializers.FloatField()
    total_days = serializers.FloatField()
    avg_minutes_per_day = serializers.FloatField()
    avg_minutes_per_week = serializers.FloatField()
    avg_minutes_per_month = serializers.FloatField()


class DashboardSerializer(serializers.Serializer):
    total_episodes_watched = serializers.IntegerField()
    total_shows_tracked = serializers.IntegerField()
    total_minutes_watched = serializers.IntegerField()
    total_hours_watched = serializers.FloatField()
    total_days_watched = serializers.FloatField()
    series_minutes_watched = serializers.IntegerField()
    series_hours_watched = serializers.FloatField()
    series_daily_pace = serializers.FloatField()
    current_streak = serializers.IntegerField()
    longest_streak = serializers.IntegerField()
    total_streak_days = serializers.IntegerField()
    badges_earned = serializers.IntegerField()
    shows_completed = serializers.IntegerField()
    shows_archived = serializers.IntegerField()
    watch_time = WatchTimeSummarySerializer()
    # Phase 75.7 — the "Rewatched" tile. A subset already counted inside
    # total_minutes_watched above, not additional time on top of it; see
    # UserProfile.total_rewatch_time_watched's own help_text.
    total_rewatch_minutes_watched = serializers.IntegerField()
    total_rewatch_hours_watched = serializers.FloatField()


class PeriodStatSerializer(serializers.Serializer):
    period = serializers.CharField()   # e.g. "2025-01" or "Mon" or "2025-W01"
    label = serializers.CharField()    # human-readable label
    episodes_watched = serializers.IntegerField()
    minutes_watched = serializers.IntegerField()


class StatisticsSerializer(serializers.Serializer):
    watch_time = WatchTimeSummarySerializer()
    daily = PeriodStatSerializer(many=True)
    weekly = PeriodStatSerializer(many=True)
    monthly = PeriodStatSerializer(many=True)
    yearly = PeriodStatSerializer(many=True)
    top_shows = serializers.ListField(child=serializers.DictField())
    most_watched_day = serializers.CharField(allow_null=True)


class GenreStatSerializer(serializers.Serializer):
    genre = serializers.CharField()
    episodes_watched = serializers.IntegerField()
    shows_watched = serializers.IntegerField()
    percentage = serializers.FloatField()


class ActorStatSerializer(serializers.Serializer):
    actor_name = serializers.CharField()
    vote_count = serializers.IntegerField()


class CompletionSerializer(serializers.Serializer):
    episode_completion_pct = serializers.FloatField()
    season_completion_pct = serializers.FloatField()
    show_completion_pct = serializers.FloatField()
    # Phase 74: was hardcoded 0.0 in the view AND absent from this
    # serializer (DRF silently dropped it even after the view stopped
    # hardcoding it) — the client's Movies ring rendered a confident
    # falsehood. movies_watched/movies_tracked are watched-or-not counts,
    # not episode-style partial progress — a movie has no "50% complete".
    movie_completion_pct = serializers.FloatField()
    movies_watched = serializers.IntegerField()
    movies_tracked = serializers.IntegerField()
    episodes_watched = serializers.IntegerField()
    episodes_aired = serializers.IntegerField()
    shows_completed = serializers.IntegerField()
    shows_total = serializers.IntegerField()


class LongestMovieSerializer(serializers.Serializer):
    tmdb_id = serializers.IntegerField()
    title = serializers.CharField()
    poster_path = serializers.CharField(allow_null=True)
    runtime_minutes = serializers.IntegerField()


class MovieGenreStatSerializer(serializers.Serializer):
    genre = serializers.CharField()
    count = serializers.IntegerField()
    percentage = serializers.FloatField()


class DecadeStatSerializer(serializers.Serializer):
    decade = serializers.CharField()
    count = serializers.IntegerField()


class RecentMovieSerializer(serializers.Serializer):
    tmdb_id = serializers.IntegerField()
    title = serializers.CharField()
    poster_path = serializers.CharField(allow_null=True)
    watched_at = serializers.DateTimeField()


# ── Movie analytics expansion (Phase 85, Batch C) ──────────────────────────

class LanguageStatSerializer(serializers.Serializer):
    # ISO 639-1 code (e.g. "en", "ko", "hi") or "unknown" for a movie cached
    # before MovieCache.original_language existed / not yet re-synced from
    # TMDB — see that field's own model comment. Display-name lookup (code
    # -> "Korean") happens client-side, same as the existing language filter.
    language = serializers.CharField()
    count = serializers.IntegerField()
    percentage = serializers.FloatField()


class MonthStatSerializer(serializers.Serializer):
    month = serializers.IntegerField(help_text="1-12, current year only.")
    count = serializers.IntegerField()


class RatingBucketSerializer(serializers.Serializer):
    # coerce_to_string=False matches review_serializers.py's own rating
    # fields — a real number on the wire, not "3.5" as a string.
    rating = serializers.DecimalField(max_digits=2, decimal_places=1, coerce_to_string=False)
    count = serializers.IntegerField()


class AnalyticsMoviesSerializer(serializers.Serializer):
    movies_watched = serializers.IntegerField()
    movies_tracked = serializers.IntegerField()
    completion_pct = serializers.FloatField()
    total_runtime_minutes = serializers.IntegerField()
    rewatch_count = serializers.IntegerField()
    rewatch_minutes = serializers.IntegerField()
    average_runtime_minutes = serializers.FloatField()
    watched_this_year = serializers.IntegerField()
    longest_movie = LongestMovieSerializer(allow_null=True)
    # Shortest tracked movie with a known (non-zero) runtime — pairs with
    # longest_movie above. Null if nothing watched has a runtime yet.
    shortest_movie = LongestMovieSerializer(allow_null=True)
    top_genres = MovieGenreStatSerializer(many=True)
    by_decade = DecadeStatSerializer(many=True)
    recent_movies = RecentMovieSerializer(many=True)
    # Movies watched THIS calendar year, most-recent-first — same shape as
    # recent_movies (which is a 5-item teaser), capped at a real list length
    # for a "Watched in {year}" browse section.
    this_year_movies = RecentMovieSerializer(many=True)
    by_language = LanguageStatSerializer(many=True)
    by_month = MonthStatSerializer(many=True)
    # Null when the user hasn't rated any watched movie yet (MovieReview is
    # optional, gated on watched — not every watched movie has one).
    average_rating = serializers.FloatField(allow_null=True)
    rated_count = serializers.IntegerField()
    rating_distribution = RatingBucketSerializer(many=True)


class HeatmapDaySerializer(serializers.Serializer):
    date = serializers.DateField()
    episodes_watched = serializers.IntegerField()
    minutes_watched = serializers.IntegerField()
    intensity = serializers.IntegerField(
        help_text="0–4 heat level for the cell colour (0=none, 4=max)."
    )


class HeatmapYearSerializer(serializers.Serializer):
    year = serializers.IntegerField()
    episodes_watched = serializers.IntegerField()
    minutes_watched = serializers.IntegerField()
    days_active = serializers.IntegerField()
    max_episodes_in_a_day = serializers.IntegerField()
    days = HeatmapDaySerializer(many=True)


class HeatmapAllTimeSerializer(serializers.Serializer):
    years = HeatmapYearSerializer(many=True)


class StreakSerializer(serializers.Serializer):
    current_streak = serializers.IntegerField()
    longest_streak = serializers.IntegerField()
    total_streak_days = serializers.IntegerField()
    last_watch_date = serializers.DateField(allow_null=True)
    recent_activity = HeatmapDaySerializer(many=True)   # last 30 days


class YearReviewSerializer(serializers.Serializer):
    year = serializers.IntegerField()
    timezone = serializers.CharField()
    is_year_to_date = serializers.BooleanField()
    available_years = serializers.ListField(child=serializers.IntegerField())
    hours_watched = serializers.FloatField()
    series_hours = serializers.FloatField()
    movie_hours = serializers.FloatField()
    minutes_watched = serializers.IntegerField()
    episodes_watched = serializers.IntegerField()
    movies_watched = serializers.IntegerField()
    first_watch_episodes = serializers.IntegerField()
    first_watch_movies = serializers.IntegerField()
    episode_rewatches = serializers.IntegerField()
    movie_rewatches = serializers.IntegerField()
    unique_shows = serializers.IntegerField()
    unique_movies = serializers.IntegerField()
    active_days = serializers.IntegerField()
    minutes_per_active_day = serializers.FloatField()
    unknown_runtime_watches = serializers.IntegerField()
    busiest_day = serializers.DictField(allow_null=True)
    favorite_weekday = serializers.CharField(allow_null=True)
    rated_titles = serializers.IntegerField()
    average_rating = serializers.FloatField(allow_null=True)
    shows_finished = serializers.IntegerField()
    most_watched_show = serializers.DictField(allow_null=True)
    favorite_genre = serializers.CharField(allow_null=True)
    favorite_actor = serializers.CharField(allow_null=True)
    longest_streak = serializers.IntegerField()
    biggest_month = serializers.CharField(allow_null=True)
    biggest_week = serializers.CharField(allow_null=True)
    top_shows = serializers.ListField(child=serializers.DictField())
    top_movies = serializers.ListField(child=serializers.DictField())
    watched_shows = serializers.ListField(child=serializers.DictField())
    watched_movies = serializers.ListField(child=serializers.DictField())
    months = serializers.ListField(child=serializers.DictField())
    top_genres = serializers.ListField(child=serializers.DictField())
    # Watches per local hour of day (0-23), for the End Credits "prime time".
    hour_counts = serializers.ListField(child=serializers.IntegerField())
    # Only present for ?accent=1 (End Credits personal tint); may be null. No allow_null: DRF returns None for a missing key when allow_null is set, which would add the key.
    accent_color = serializers.CharField(required=False)


class MonthlySummaryItemSerializer(serializers.Serializer):
    month = serializers.CharField()        # "2025-01"
    label = serializers.CharField()        # "January 2025"
    hours_watched = serializers.FloatField()
    episodes_watched = serializers.IntegerField()
    shows_finished = serializers.IntegerField()
    top_genre = serializers.CharField(allow_null=True)
    top_show = serializers.DictField(allow_null=True)


class AchievementItemSerializer(serializers.Serializer):
    slug = serializers.CharField()
    label = serializers.CharField()
    description = serializers.CharField()
    icon = serializers.CharField()
    category = serializers.CharField()
    earned = serializers.BooleanField()
    progress = serializers.FloatField(
        help_text="0.0–1.0 fraction towards earning this badge (1.0 if earned)."
    )
    progress_label = serializers.CharField(
        help_text="Human-readable progress string, e.g. '47 / 100 episodes'."
    )
