import uuid
from django.db import models
from apps.users.models import User
from apps.zones.models import Zone

class AvailabilityStatus(models.TextChoices):
    AVAILABLE = 'AVAILABLE', 'Available'
    BUSY = 'BUSY', 'Busy'
    OFFLINE = 'OFFLINE', 'Offline'

class AgentProfile(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='agent_profile')
    home_zone = models.ForeignKey(Zone, on_delete=models.RESTRICT, related_name='agents')
    current_lat = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    current_lng = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    location_updated_at = models.DateTimeField(null=True, blank=True)
    availability_status = models.CharField(
        max_length=20,
        choices=AvailabilityStatus.choices,
        default=AvailabilityStatus.OFFLINE
    )
    max_active_orders = models.IntegerField(default=5)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'agent_profiles'
        ordering = ['user__name']

    def __str__(self):
        return f"Agent {self.user.name} ({self.user.email}) - {self.home_zone.code} [{self.availability_status}]"

    def get_active_orders_count(self):
        from apps.orders.models import Order
        return Order.objects.filter(
            assigned_agent=self.user,
            status__in=['ASSIGNED', 'PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY']
        ).count()

    def sync_availability_status(self):
        """Auto updates to BUSY if active orders >= max_active_orders, or back to AVAILABLE if previously BUSY."""
        if self.availability_status == AvailabilityStatus.OFFLINE:
            return
        count = self.get_active_orders_count()
        if count >= self.max_active_orders:
            if self.availability_status != AvailabilityStatus.BUSY:
                self.availability_status = AvailabilityStatus.BUSY
                self.save(update_fields=['availability_status', 'updated_at'])
        else:
            if self.availability_status == AvailabilityStatus.BUSY:
                self.availability_status = AvailabilityStatus.AVAILABLE
                self.save(update_fields=['availability_status', 'updated_at'])
