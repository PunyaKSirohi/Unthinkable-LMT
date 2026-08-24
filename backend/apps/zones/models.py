import uuid
from django.db import models

class Zone(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=80, unique=True)
    code = models.CharField(max_length=20, unique=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'zones'
        ordering = ['name']

    def __str__(self):
        return f"{self.name} ({self.code})"

class Pincode(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    pincode = models.CharField(max_length=10, unique=True, db_index=True)
    zone = models.ForeignKey(Zone, on_delete=models.CASCADE, related_name='pincodes')
    city = models.CharField(max_length=80, null=True, blank=True)
    state = models.CharField(max_length=80, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'pincodes'
        ordering = ['pincode']

    def __str__(self):
        return f"{self.pincode} -> {self.zone.code}"

class ZoneAdjacency(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    zone = models.ForeignKey(Zone, on_delete=models.CASCADE, related_name='adjacent_from')
    adjacent_zone = models.ForeignKey(Zone, on_delete=models.CASCADE, related_name='adjacent_to')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'zone_adjacency'
        unique_together = ('zone', 'adjacent_zone')

    def __str__(self):
        return f"{self.zone.code} <-> {self.adjacent_zone.code}"
