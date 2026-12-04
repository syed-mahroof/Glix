"""
backend/core/lists_urls.py

URL patterns for user-created lists. Included from core/urls.py with the
same pattern used for analytics_urls.py/comment_urls.py.
"""

from django.urls import path

from core.lists_views import (
    CustomListDetailView,
    CustomListItemCopyView,
    CustomListItemToggleView,
    CustomListMembershipView,
    CustomListsView,
)
from core.theater_views import TheaterVisitDetailView, TheaterVisitsView

urlpatterns = [
    path("lists/", CustomListsView.as_view(), name="custom-lists"),
    path("lists/<int:list_id>/", CustomListDetailView.as_view(), name="custom-list-detail"),
    path("lists/items/toggle/", CustomListItemToggleView.as_view(), name="custom-list-item-toggle"),
    path("lists/membership/", CustomListMembershipView.as_view(), name="custom-list-membership"),
    path("lists/items/copy/", CustomListItemCopyView.as_view(), name="custom-list-item-copy"),
    # Theater watches — a dated cinema log the client shows as a pinned list.
    path("theater/", TheaterVisitsView.as_view(), name="theater-visits"),
    path("theater/<int:visit_id>/", TheaterVisitDetailView.as_view(), name="theater-visit-detail"),
]
