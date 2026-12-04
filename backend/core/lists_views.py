"""
backend/core/lists_views.py

User-created lists ("Movies2026", etc.) — distinct from Watchlist/
MovieWatchlist, the built-in "want to watch" trackers. Split out of
core/views.py following the same precedent as analytics_views.py/
profile_views.py/search_views.py, rather than growing that already
1300+-line file further.
"""

from collections import defaultdict

from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from core.dates import has_released
from core.models import CachedShow, CustomList, CustomListItem, MovieCache, TheaterVisit
from core.serializers import CustomListItemSerializer, CustomListSerializer
from core.theater_views import log_theater_visit


def _parse_bool(value) -> bool:
    """JSON true/false, or "true"/"false"/1/0 from other clients; junk is a 400.
    (bool("false") is True, which made lists private by mistake.)"""
    return serializers.BooleanField().to_internal_value(value)


def _build_cover_map(items):
    """
    One query per media type (not per item) to resolve title/poster_path
    for a batch of (media_type, tmdb_id) pairs — see CachedShow/MovieCache,
    both already kept fresh by TMDBService regardless of this feature.
    """
    tv_ids = {i.tmdb_id for i in items if i.media_type == CustomListItem.MediaType.TV}
    movie_ids = {i.tmdb_id for i in items if i.media_type == CustomListItem.MediaType.MOVIE}

    cover_map = {}
    if tv_ids:
        for show in CachedShow.objects.filter(tmdb_id__in=tv_ids):
            cover_map[(CustomListItem.MediaType.TV, show.tmdb_id)] = {
                "title": show.title,
                "poster_path": show.poster_path,
            }
    if movie_ids:
        for movie in MovieCache.objects.filter(tmdb_id__in=movie_ids):
            cover_map[(CustomListItem.MediaType.MOVIE, movie.tmdb_id)] = {
                "title": movie.title,
                "poster_path": movie.poster_path,
            }
    return cover_map


class CustomListsView(APIView):
    """
    GET  /api/lists/          — the user's lists, with item_count + up to
                                 4 cover posters each (for a collage).
    POST /api/lists/          — quick-create. Body: {"name": "...",
                                 "description"?: "...", "is_private"?: bool}
    """

    permission_classes = [IsAuthenticated]

    def get(self, request):
        lists = list(CustomList.objects.filter(user=request.user))
        list_ids = [l.id for l in lists]

        # One query for the whole response, not three separate scans of
        # CustomListItem — this is a user's own list items (a personal
        # collection, not a global table), so a single ordered fetch and
        # deriving all three outputs (counts, per-media-type counts, and
        # the capped-4-per-list cover preview) in one Python pass is cheap
        # and avoids the two round trips the old per-purpose queries cost,
        # one of which (the cover preview) already fetched every item
        # across every list just to keep 4 of them.
        item_counts: dict = defaultdict(int)
        media_counts: dict = defaultdict(int)
        items_by_list: dict = defaultdict(list)
        for item in CustomListItem.objects.filter(list_id__in=list_ids).order_by("list_id", "-added_at"):
            item_counts[item.list_id] += 1
            media_counts[(item.list_id, item.media_type)] += 1
            if len(items_by_list[item.list_id]) < 4:
                items_by_list[item.list_id].append(item)

        all_preview_items = [i for items in items_by_list.values() for i in items]
        cover_map = _build_cover_map(all_preview_items)

        serializer = CustomListSerializer(
            lists,
            many=True,
            context={
                "item_counts": item_counts,
                "media_counts": media_counts,
                "items_by_list": items_by_list,
                "cover_map": cover_map,
            },
        )
        return Response(serializer.data, status=status.HTTP_200_OK)

    def post(self, request):
        name = (request.data.get("name") or "").strip()
        if not name:
            return Response({"detail": "name is required."}, status=status.HTTP_400_BAD_REQUEST)

        custom_list = CustomList.objects.create(
            user=request.user,
            name=name[:100],
            description=(request.data.get("description") or "").strip()[:280],
            is_private=_parse_bool(request.data.get("is_private", True)),
        )
        serializer = CustomListSerializer(
            custom_list,
            context={"item_counts": {}, "items_by_list": {}, "cover_map": {}},
        )
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class CustomListDetailView(APIView):
    """
    GET    /api/lists/<id>/   — list metadata + full items.
    PATCH  /api/lists/<id>/   — rename / edit description / toggle privacy.
    DELETE /api/lists/<id>/   — delete the list and its items (CASCADE).
    """

    permission_classes = [IsAuthenticated]

    def _get_list(self, request, list_id):
        # Ad hoc inline ownership check — the convention every other
        # per-object endpoint in this codebase already uses (see
        # MovieRemoveView/ShowRemoveView), not the unused IsOwner class.
        return get_object_or_404(CustomList, pk=list_id, user=request.user)

    def get(self, request, list_id):
        custom_list = self._get_list(request, list_id)
        items = list(custom_list.items.all())
        cover_map = _build_cover_map(items)

        list_data = CustomListSerializer(
            custom_list,
            context={"item_counts": {custom_list.id: len(items)}, "items_by_list": {}, "cover_map": {}},
        ).data
        list_data["items"] = CustomListItemSerializer(
            items, many=True, context={"cover_map": cover_map}
        ).data
        return Response(list_data, status=status.HTTP_200_OK)

    def patch(self, request, list_id):
        custom_list = self._get_list(request, list_id)
        if "name" in request.data:
            name = (request.data.get("name") or "").strip()
            if not name:
                return Response({"detail": "name cannot be blank."}, status=status.HTTP_400_BAD_REQUEST)
            custom_list.name = name[:100]
        if "description" in request.data:
            custom_list.description = (request.data.get("description") or "").strip()[:280]
        if "is_private" in request.data:
            custom_list.is_private = _parse_bool(request.data.get("is_private"))
        custom_list.save()

        serializer = CustomListSerializer(
            custom_list,
            context={"item_counts": {}, "items_by_list": {}, "cover_map": {}},
        )
        return Response(serializer.data, status=status.HTTP_200_OK)

    def delete(self, request, list_id):
        custom_list = self._get_list(request, list_id)
        custom_list.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class CustomListItemToggleView(APIView):
    """
    POST /api/lists/items/toggle/
    Body: {"list_id": <int>, "media_type": "movie"|"tv", "tmdb_id": <int>}

    Presence-based, same pattern as WatchStateToggleView: item exists in
    the list -> remove it; absent -> add it. Returns {"added": bool}.
    """

    permission_classes = [IsAuthenticated]

    def post(self, request):
        list_id = request.data.get("list_id")
        media_type = request.data.get("media_type")
        tmdb_id = request.data.get("tmdb_id")

        if not list_id or media_type not in CustomListItem.MediaType.values or not tmdb_id:
            return Response(
                {"detail": "list_id, media_type ('movie'|'tv'), and tmdb_id are required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        custom_list = get_object_or_404(CustomList, pk=list_id, user=request.user)
        existing = CustomListItem.objects.filter(
            list=custom_list, media_type=media_type, tmdb_id=tmdb_id
        ).first()

        if existing is not None:
            existing.delete()
            added = False
        else:
            CustomListItem.objects.create(list=custom_list, media_type=media_type, tmdb_id=tmdb_id)
            added = True

        custom_list.save(update_fields=["updated_at"])
        return Response({"added": added}, status=status.HTTP_200_OK)


class CustomListMembershipView(APIView):
    """
    GET /api/lists/membership/?media_type=movie&tmdb_id=123

    Which of the user's lists already contain this item — powers the "Add
    to List" sheet's checkmarks.
    """

    permission_classes = [IsAuthenticated]

    def get(self, request):
        media_type = request.query_params.get("media_type")
        tmdb_id = request.query_params.get("tmdb_id")

        if media_type not in CustomListItem.MediaType.values or not tmdb_id:
            return Response(
                {"detail": "media_type ('movie'|'tv') and tmdb_id are required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        list_ids = list(
            CustomListItem.objects.filter(
                media_type=media_type, tmdb_id=tmdb_id, list__user=request.user
            ).values_list("list_id", flat=True)
        )
        return Response({"list_ids": list_ids}, status=status.HTTP_200_OK)


class CustomListItemCopyView(APIView):
    """
    POST /api/lists/items/copy/
    Body: {"items": [{"media_type": "movie"|"tv", "tmdb_id": <int>}, ...],
           "list_ids": [<int>, ...], "to_theater"?: bool}

    Copies items into each target list (items already there are skipped),
    and with to_theater, logs one undated theater visit for each movie that
    has none yet (unreleased movies are skipped and counted). Returns
    {"copied": {list_id: added}, "theater_added": n, "skipped_unreleased": n}.
    """

    permission_classes = [IsAuthenticated]
    MAX_ITEMS = 500

    def post(self, request):
        raw_items = request.data.get("items")
        raw_list_ids = request.data.get("list_ids") or []
        to_theater = request.data.get("to_theater") is True
        if not isinstance(raw_items, list) or not raw_items or len(raw_items) > self.MAX_ITEMS                 or not isinstance(raw_list_ids, list) or (not raw_list_ids and not to_theater):
            return Response(
                {"detail": f"Send 1-{self.MAX_ITEMS} items and at least one list or to_theater."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            pairs = {(i["media_type"], int(i["tmdb_id"])) for i in raw_items}
            list_ids = {int(x) for x in raw_list_ids}
        except (KeyError, TypeError, ValueError):
            return Response({"detail": "Each item needs media_type and tmdb_id."}, status=status.HTTP_400_BAD_REQUEST)
        if any(media_type not in CustomListItem.MediaType.values for media_type, _ in pairs):
            return Response({"detail": "media_type must be 'movie' or 'tv'."}, status=status.HTTP_400_BAD_REQUEST)

        targets = list(CustomList.objects.filter(user=request.user, pk__in=list_ids))
        if len(targets) != len(list_ids):
            return Response({"detail": "List not found."}, status=status.HTTP_404_NOT_FOUND)

        existing = set(
            CustomListItem.objects.filter(list__in=targets).values_list("list_id", "media_type", "tmdb_id")
        )
        new_items = [
            CustomListItem(list=target, media_type=media_type, tmdb_id=tmdb_id)
            for target in targets
            for media_type, tmdb_id in pairs
            if (target.id, media_type, tmdb_id) not in existing
        ]
        copied = {str(target.id): 0 for target in targets}
        for item in new_items:
            copied[str(item.list_id)] += 1

        theater_added = skipped_unreleased = 0
        with transaction.atomic():
            # ignore_conflicts covers a race with a concurrent toggle.
            CustomListItem.objects.bulk_create(new_items, ignore_conflicts=True)
            touched = [int(list_id) for list_id, n in copied.items() if n]
            if touched:
                CustomList.objects.filter(pk__in=touched).update(updated_at=timezone.now())

            if to_theater:
                movie_ids = {tmdb_id for media_type, tmdb_id in pairs if media_type == "movie"}
                logged = set(
                    TheaterVisit.objects.filter(user=request.user, movie_id__in=movie_ids)
                    .values_list("movie_id", flat=True)
                )
                # ponytail: one log_theater_visit per movie (keeps badge/cache
                # signals firing); bounded by MAX_ITEMS.
                for movie in MovieCache.objects.filter(pk__in=movie_ids - logged):
                    if not has_released(movie.release_date):
                        skipped_unreleased += 1
                        continue
                    log_theater_visit(request.user, movie, {})
                    theater_added += 1

        return Response(
            {"copied": copied, "theater_added": theater_added, "skipped_unreleased": skipped_unreleased},
            status=status.HTTP_200_OK,
        )
