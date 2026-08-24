from decimal import Decimal
from rest_framework import serializers
from django.utils import timezone
from apps.orders.models import Order, OrderStatusHistory, RescheduleRequest, OrderStatus, FailureReasonCode
from apps.users.serializers import UserSerializer
from apps.zones.serializers import ZoneSerializer
from apps.rate_cards.serializers import RateCardSerializer, InterZoneRateSerializer, CODSurchargeRuleSerializer

class QuoteRequestSerializer(serializers.Serializer):
    order_type = serializers.ChoiceField(choices=['B2B', 'B2C'])
    payment_type = serializers.ChoiceField(choices=['PREPAID', 'COD'])
    pickup_pincode = serializers.CharField(max_length=10)
    pickup_address_line = serializers.CharField()
    drop_pincode = serializers.CharField(max_length=10)
    drop_address_line = serializers.CharField()
    length_cm = serializers.IntegerField(min_value=1)
    breadth_cm = serializers.IntegerField(min_value=1)
    height_cm = serializers.IntegerField(min_value=1)
    actual_weight_kg = serializers.DecimalField(max_digits=8, decimal_places=3, min_value=Decimal('0.01'))

class OrderCreateFromQuoteSerializer(serializers.Serializer):
    quote_token = serializers.CharField()
    customer_id = serializers.UUIDField(required=False)
    scheduled_delivery_date = serializers.DateField(required=False, default=timezone.localdate)
    auto_assign = serializers.BooleanField(default=True)

class OrderStatusHistorySerializer(serializers.ModelSerializer):
    changed_by_name = serializers.CharField(source='changed_by_user.name', read_only=True)

    class Meta:
        model = OrderStatusHistory
        fields = [
            'id', 'from_status', 'to_status', 'changed_by_user', 'changed_by_name',
            'actor_role', 'reason', 'metadata', 'created_at'
        ]
        read_only_fields = ['id', 'created_at']

class CustomerTrackingTimelineSerializer(serializers.ModelSerializer):
    """Customer-safe tracking representation per Section 7.7 — no internal actor/reason details."""
    human_label = serializers.SerializerMethodField()

    class Meta:
        model = OrderStatusHistory
        fields = ['id', 'from_status', 'to_status', 'human_label', 'created_at']

    def get_human_label(self, obj):
        STATUS_LABELS = {
            'CREATED': 'Order Placed',
            'ASSIGNED': 'Agent Assigned',
            'PICKED_UP': 'Package Picked Up',
            'IN_TRANSIT': 'Package In Transit',
            'OUT_FOR_DELIVERY': 'Out for Delivery',
            'DELIVERED': 'Successfully Delivered',
            'FAILED': 'Delivery Attempt Failed',
            'RESCHEDULED': 'Delivery Rescheduled',
            'CANCELLED': 'Order Cancelled',
        }
        return STATUS_LABELS.get(obj.to_status, obj.to_status)

class RescheduleRequestSerializer(serializers.ModelSerializer):
    requested_by_name = serializers.CharField(source='requested_by_user.name', read_only=True)
    previous_agent_name = serializers.CharField(source='previous_agent.name', read_only=True)
    new_agent_name = serializers.CharField(source='new_agent.name', read_only=True)

    class Meta:
        model = RescheduleRequest
        fields = [
            'id', 'order', 'failed_attempt_status_history', 'requested_by_user',
            'requested_by_name', 'previous_scheduled_date', 'new_scheduled_date',
            'previous_agent', 'previous_agent_name', 'new_agent', 'new_agent_name', 'created_at'
        ]
        read_only_fields = ['id', 'created_at']

class OrderSerializer(serializers.ModelSerializer):
    customer = UserSerializer(read_only=True)
    created_by = UserSerializer(read_only=True)
    assigned_agent = UserSerializer(read_only=True)
    pickup_zone = ZoneSerializer(read_only=True)
    drop_zone = ZoneSerializer(read_only=True)
    rate_card = RateCardSerializer(read_only=True)
    inter_zone_rate = InterZoneRateSerializer(read_only=True)
    cod_rule = CODSurchargeRuleSerializer(read_only=True)
    status_history = OrderStatusHistorySerializer(many=True, read_only=True)
    reschedule_requests = RescheduleRequestSerializer(many=True, read_only=True)

    class Meta:
        model = Order
        fields = '__all__'
        read_only_fields = ['id', 'order_number', 'created_at', 'updated_at']

class OrderAssignSerializer(serializers.Serializer):
    agent_id = serializers.UUIDField()
    force = serializers.BooleanField(default=False)

class OrderStatusUpdateSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=OrderStatus.choices)
    reason = serializers.CharField(required=False, allow_blank=True)
    failure_code = serializers.ChoiceField(choices=FailureReasonCode.choices, required=False)
    override = serializers.BooleanField(default=False)

class OrderRescheduleSerializer(serializers.Serializer):
    new_scheduled_date = serializers.DateField()

    def validate_new_scheduled_date(self, value):
        if value < timezone.now().date():
            raise serializers.ValidationError("New scheduled delivery date must be today or a future date.")
        return value

class OrderCancelSerializer(serializers.Serializer):
    reason = serializers.CharField(required=False, allow_blank=True)
