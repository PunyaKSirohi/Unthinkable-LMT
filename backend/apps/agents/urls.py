from django.urls import path
from apps.agents.views import (
    AgentListCreateView,
    AgentMeProfileView,
    AgentAvailabilityUpdateView,
    AgentLocationUpdateView,
    AgentDetailUpdateView
)

urlpatterns = [
    path('', AgentListCreateView.as_view(), name='agents-list-create'),
    path('me/profile', AgentMeProfileView.as_view(), name='agents-me-profile'),
    path('<uuid:pk>', AgentDetailUpdateView.as_view(), name='agents-detail-update'),
    path('<uuid:pk>/availability', AgentAvailabilityUpdateView.as_view(), name='agents-availability-update'),
    path('<uuid:pk>/location', AgentLocationUpdateView.as_view(), name='agents-location-update'),
]
