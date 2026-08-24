from django.urls import path
from apps.rate_cards.views import (
    RateCardsCombinedListView,
    RateCardIntraCreateView,
    RateCardInterCreateView,
    InterZoneRateMirrorView,
    CODSurchargeRuleListCreateView,
    CODSurchargeRuleDetailView
)

urlpatterns = [
    path('rate-cards', RateCardsCombinedListView.as_view(), name='rate-cards-list'),
    path('rate-cards/intra-zone', RateCardIntraCreateView.as_view(), name='rate-cards-intra-create'),
    path('rate-cards/inter-zone', RateCardInterCreateView.as_view(), name='rate-cards-inter-create'),
    path('rate-cards/inter-zone/<uuid:pk>/mirror', InterZoneRateMirrorView.as_view(), name='rate-cards-inter-mirror'),
    path('cod-rules', CODSurchargeRuleListCreateView.as_view(), name='cod-rules-list-create'),
    path('cod-rules/<uuid:pk>', CODSurchargeRuleDetailView.as_view(), name='cod-rules-detail'),
]
