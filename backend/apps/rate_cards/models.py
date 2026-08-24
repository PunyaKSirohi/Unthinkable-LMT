import uuid
from django.db import models
from django.utils import timezone
from apps.zones.models import Zone

class OrderType(models.TextChoices):
    B2B = 'B2B', 'B2B'
    B2C = 'B2C', 'B2C'

class SurchargeType(models.TextChoices):
    FLAT = 'FLAT', 'Flat (₹)'
    PERCENT = 'PERCENT', 'Percentage (%)'

class RateCard(models.Model):
    """Intra-Zone Rate Card (Pickup Zone == Drop Zone)"""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    zone = models.ForeignKey(Zone, on_delete=models.RESTRICT, related_name='intra_rate_cards')
    order_type = models.CharField(max_length=10, choices=OrderType.choices)
    base_charge = models.DecimalField(max_digits=10, decimal_places=2)
    base_weight_kg = models.DecimalField(max_digits=6, decimal_places=3, default=0.5)
    per_kg_rate = models.DecimalField(max_digits=10, decimal_places=2)
    min_charge = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    effective_from = models.DateField(default=timezone.now)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'rate_cards'
        ordering = ['-effective_from', '-created_at']
        unique_together = ('zone', 'order_type', 'effective_from')

    def __str__(self):
        return f"Intra {self.zone.code} ({self.order_type}) - Base ₹{self.base_charge} / +₹{self.per_kg_rate}/kg [from {self.effective_from}]"

class InterZoneRate(models.Model):
    """Directional Inter-Zone Rate (Origin Zone != Destination Zone)"""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    origin_zone = models.ForeignKey(Zone, on_delete=models.RESTRICT, related_name='inter_rate_origins')
    destination_zone = models.ForeignKey(Zone, on_delete=models.RESTRICT, related_name='inter_rate_destinations')
    order_type = models.CharField(max_length=10, choices=OrderType.choices)
    base_charge = models.DecimalField(max_digits=10, decimal_places=2)
    base_weight_kg = models.DecimalField(max_digits=6, decimal_places=3, default=0.5)
    per_kg_rate = models.DecimalField(max_digits=10, decimal_places=2)
    min_charge = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    effective_from = models.DateField(default=timezone.now)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'inter_zone_rates'
        ordering = ['-effective_from', '-created_at']
        unique_together = ('origin_zone', 'destination_zone', 'order_type', 'effective_from')

    def __str__(self):
        return f"Inter {self.origin_zone.code} -> {self.destination_zone.code} ({self.order_type}) - Base ₹{self.base_charge} / +₹{self.per_kg_rate}/kg"

class CODSurchargeRule(models.Model):
    """COD Surcharge Rule per Order Type"""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    order_type = models.CharField(max_length=10, choices=OrderType.choices)
    surcharge_type = models.CharField(max_length=10, choices=SurchargeType.choices, default=SurchargeType.FLAT)
    surcharge_value = models.DecimalField(max_digits=10, decimal_places=2)
    min_surcharge = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    effective_from = models.DateField(default=timezone.now)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'cod_surcharge_rules'
        ordering = ['-effective_from', '-created_at']
        unique_together = ('order_type', 'effective_from')

    def __str__(self):
        val_str = f"₹{self.surcharge_value}" if self.surcharge_type == SurchargeType.FLAT else f"{self.surcharge_value}%"
        return f"COD {self.order_type}: {val_str} (min ₹{self.min_surcharge}) [from {self.effective_from}]"
