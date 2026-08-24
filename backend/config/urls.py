from django.contrib import admin
from django.urls import path, include

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/auth/', include('apps.users.urls')),
    path('api/zones/', include('apps.zones.urls')),
    path('api/', include('apps.rate_cards.urls')),
    path('api/agents/', include('apps.agents.urls')),
    path('api/orders/', include('apps.orders.urls')),
]
