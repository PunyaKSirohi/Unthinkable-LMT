import uuid
from django.db import models
from django.utils import timezone
from apps.users.models import User
from apps.zones.models import Zone
from apps.rate_cards.models import RateCard, InterZoneRate, CODSurchargeRule, OrderType

class PaymentType(models.TextChoices):
    PREPAID = 'PREPAID', 'Prepaid'
    COD = 'COD', 'Cash on Delivery (COD)'

class OrderStatus(models.TextChoices):
    CREATED = 'CREATED', 'Created'
    ASSIGNED = 'ASSIGNED', 'Assigned'
    PICKED_UP = 'PICKED_UP', 'Picked Up'
    IN_TRANSIT = 'IN_TRANSIT', 'In Transit'
    OUT_FOR_DELIVERY = 'OUT_FOR_DELIVERY', 'Out for Delivery'
    DELIVERED = 'DELIVERED', 'Delivered'
    FAILED = 'FAILED', 'Delivery Failed'
    RESCHEDULED = 'RESCHEDULED', 'Rescheduled'
    CANCELLED = 'CANCELLED', 'Cancelled'

class AssignmentType(models.TextChoices):
    MANUAL = 'MANUAL', 'Manual'
    AUTO = 'AUTO', 'Automatic'

class FailureReasonCode(models.TextChoices):
    CUSTOMER_UNAVAILABLE = 'CUSTOMER_UNAVAILABLE', 'Customer Unavailable'
    ADDRESS_NOT_FOUND = 'ADDRESS_NOT_FOUND', 'Address Not Found'
    CUSTOMER_REFUSED = 'CUSTOMER_REFUSED', 'Customer Refused Delivery'
    PACKAGE_DAMAGED = 'PACKAGE_DAMAGED', 'Package Damaged'
    COD_PAYMENT_ISSUE = 'COD_PAYMENT_ISSUE', 'COD Payment Issue'
    OTHER = 'OTHER', 'Other (specify reason)'

class Order(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    order_number = models.CharField(max_length=30, unique=True, db_index=True)
    customer = models.ForeignKey(User, on_delete=models.RESTRICT, related_name='customer_orders')
    created_by = models.ForeignKey(User, on_delete=models.RESTRICT, related_name='created_orders')
    order_type = models.CharField(max_length=10, choices=OrderType.choices)
    payment_type = models.CharField(max_length=10, choices=PaymentType.choices)

    # Pickup Details
    pickup_address_line = models.TextField()
    pickup_pincode = models.CharField(max_length=10)
    pickup_zone = models.ForeignKey(Zone, on_delete=models.RESTRICT, related_name='pickup_orders')
    pickup_lat = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    pickup_lng = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)

    # Drop Details
    drop_address_line = models.TextField()
    drop_pincode = models.CharField(max_length=10)
    drop_zone = models.ForeignKey(Zone, on_delete=models.RESTRICT, related_name='drop_orders')
    drop_lat = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    drop_lng = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)

    # Package Specifications
    length_cm = models.IntegerField()
    breadth_cm = models.IntegerField()
    height_cm = models.IntegerField()
    actual_weight_kg = models.DecimalField(max_digits=8, decimal_places=3)
    volumetric_weight_kg = models.DecimalField(max_digits=8, decimal_places=3)
    chargeable_weight_kg = models.DecimalField(max_digits=8, decimal_places=3)

    # Charge Breakdown & Rate Snapshots
    is_intra_zone = models.BooleanField()
    rate_card = models.ForeignKey(RateCard, on_delete=models.SET_NULL, null=True, blank=True, related_name='orders')
    inter_zone_rate = models.ForeignKey(InterZoneRate, on_delete=models.SET_NULL, null=True, blank=True, related_name='orders')
    cod_rule = models.ForeignKey(CODSurchargeRule, on_delete=models.SET_NULL, null=True, blank=True, related_name='orders')

    freight_charge = models.DecimalField(max_digits=10, decimal_places=2)
    cod_surcharge = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    total_charge = models.DecimalField(max_digits=10, decimal_places=2)

    # Status & Assignment
    status = models.CharField(max_length=30, choices=OrderStatus.choices, default=OrderStatus.CREATED, db_index=True)
    assigned_agent = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='assigned_orders')
    assignment_type = models.CharField(max_length=20, choices=AssignmentType.choices, null=True, blank=True)
    scheduled_delivery_date = models.DateField(null=True, blank=True)
    delivered_at = models.DateTimeField(null=True, blank=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)

    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'orders'
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.order_number} ({self.status}) - ₹{self.total_charge}"

class OrderStatusHistory(models.Model):
    """Immutable audit trail for order status transitions."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name='status_history')
    from_status = models.CharField(max_length=30, null=True, blank=True)
    to_status = models.CharField(max_length=30)
    changed_by_user = models.ForeignKey(User, on_delete=models.RESTRICT, related_name='status_changes')
    actor_role = models.CharField(max_length=20)
    reason = models.TextField(null=True, blank=True)
    metadata = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = 'order_status_history'
        ordering = ['created_at']

    def __str__(self):
        return f"{self.order.order_number}: {self.from_status} -> {self.to_status} by {self.actor_role} ({self.created_at})"

    def save(self, *args, **kwargs):
        # Enforce append-only in application layer
        if not self._state.adding and OrderStatusHistory.objects.filter(pk=self.pk).exists():
            raise RuntimeError("OrderStatusHistory is append-only and cannot be modified.")
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise RuntimeError("OrderStatusHistory is append-only and cannot be deleted.")

class RescheduleRequest(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name='reschedule_requests')
    failed_attempt_status_history = models.ForeignKey(OrderStatusHistory, on_delete=models.RESTRICT, related_name='reschedule_requests')
    requested_by_user = models.ForeignKey(User, on_delete=models.RESTRICT, related_name='requested_reschedules')
    previous_scheduled_date = models.DateField()
    new_scheduled_date = models.DateField()
    previous_agent = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='previous_rescheduled_orders')
    new_agent = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='new_rescheduled_orders')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'reschedule_requests'
        ordering = ['-created_at']

    def __str__(self):
        return f"Reschedule for {self.order.order_number}: {self.previous_scheduled_date} -> {self.new_scheduled_date}"
