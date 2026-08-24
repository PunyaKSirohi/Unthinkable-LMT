from django.urls import path
from apps.zones.views import (
    ZoneListCreateView,
    ZoneDetailView,
    ZonePincodesAddView,
    ZonePincodeDeleteView,
    PincodeLookupView,
    ZoneAdjacencyView
)

urlpatterns = [
    path('', ZoneListCreateView.as_view(), name='zone-list-create'),
    path('adjacency', ZoneAdjacencyView.as_view(), name='zone-adjacency'),
    path('pincode/<str:pincode>', PincodeLookupView.as_view(), name='pincode-lookup'),
    path('<uuid:pk>', ZoneDetailView.as_view(), name='zone-detail'),
    path('<uuid:pk>/pincodes', ZonePincodesAddView.as_view(), name='zone-pincodes-add'),
    path('<uuid:pk>/pincodes/<str:pincode>', ZonePincodeDeleteView.as_view(), name='zone-pincode-delete'),
]
