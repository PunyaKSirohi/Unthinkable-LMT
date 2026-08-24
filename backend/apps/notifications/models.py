import uuid
from django.db import models

class ChannelType(models.TextChoices):
    EMAIL = 'EMAIL', 'Email'
    SMS = 'SMS', 'SMS'

class NotificationStatus(models.TextChoices):
    SENT = 'SENT', 'Sent'
    FAILED = 'FAILED', 'Failed'
    SKIPPED = 'SKIPPED', 'Skipped'

class NotificationLog(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    order_id = models.UUIDField(db_index=True)
    channel = models.CharField(max_length=10, choices=ChannelType.choices)
    event_type = models.CharField(max_length=50)
    recipient = models.CharField(max_length=160)
    status = models.CharField(max_length=20, choices=NotificationStatus.choices)
    error_message = models.TextField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'notification_log'
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.channel} to {self.recipient} ({self.event_type}): {self.status}"
