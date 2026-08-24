from django.urls import path
from apps.orders.views import (
    QuoteView,
    OrderListCreateView,
    OrderDetailView,
    OrderTrackingView,
    AgentOrdersListView,
    AdminOrdersListView,
    OrderAssignView,
    OrderAutoAssignView,
    OrderStatusUpdateView,
    OrderRescheduleView,
    OrderCancelView
)

urlpatterns = [
    path('quote', QuoteView.as_view(), name='orders-quote'),
    path('', OrderListCreateView.as_view(), name='orders-list-create'),
    path('agent/mine', AgentOrdersListView.as_view(), name='orders-agent-mine'),
    path('admin/all', AdminOrdersListView.as_view(), name='orders-admin-all'),
    path('<uuid:pk>', OrderDetailView.as_view(), name='orders-detail'),
    path('<uuid:pk>/tracking', OrderTrackingView.as_view(), name='orders-tracking'),
    path('<uuid:pk>/assign', OrderAssignView.as_view(), name='orders-assign'),
    path('<uuid:pk>/auto-assign', OrderAutoAssignView.as_view(), name='orders-auto-assign'),
    path('<uuid:pk>/status', OrderStatusUpdateView.as_view(), name='orders-status-update'),
    path('<uuid:pk>/reschedule', OrderRescheduleView.as_view(), name='orders-reschedule'),
    path('<uuid:pk>/cancel', OrderCancelView.as_view(), name='orders-cancel'),
]
