import logging
from django.core.mail import send_mail
from django.conf import settings
from apps.notifications.models import NotificationLog, ChannelType, NotificationStatus

logger = logging.getLogger(__name__)

STATUS_HUMAN_NAMES = {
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

class EmailProvider:
    @staticmethod
    def send(recipient_email, subject, body_text):
        try:
            send_mail(
                subject=subject,
                message=body_text,
                from_email=settings.DEFAULT_FROM_EMAIL,
                recipient_list=[recipient_email],
                fail_silently=False,
            )
            return True, None
        except Exception as e:
            logger.error(f"Failed to send email to {recipient_email}: {str(e)}")
            return False, str(e)

class SMSProvider:
    @staticmethod
    def send(recipient_phone, message_text):
        provider = getattr(settings, 'SMS_PROVIDER', 'NONE')
        if provider == 'NONE' or not getattr(settings, 'TWILIO_ACCOUNT_SID', ''):
            # Gracefully skip if no SMS provider configured per section 9.4
            return False, "SMS provider not configured (SKIPPED)"
        
        try:
            # Twilio integration if credentials exist
            from twilio.rest import Client
            client = Client(settings.TWILIO_ACCOUNT_SID, settings.TWILIO_AUTH_TOKEN)
            client.messages.create(
                body=message_text,
                from_=settings.TWILIO_FROM_NUMBER,
                to=recipient_phone
            )
            return True, None
        except Exception as e:
            logger.error(f"Failed to send SMS to {recipient_phone}: {str(e)}")
            return False, str(e)

class NotificationService:
    @classmethod
    def notify_order_event(cls, order, event_type, reason=None, failure_code=None, extra_message=None):
        """Dispatches notification for an order event synchronously without blocking on failure."""
        customer = order.customer
        if not customer or not customer.email:
            return

        order_num = order.order_number
        status_display = STATUS_HUMAN_NAMES.get(order.status, order.status)
        frontend_tracking_url = f"{settings.FRONTEND_URL}/customer/orders/{order.id}"

        # 1. Email notification
        email_subject = f"[{order_num}] Order Update: {status_display}"
        
        email_body_lines = [
            f"Hello {customer.name},",
            "",
            f"Your order {order_num} status has been updated to: {status_display}.",
            f"Pickup: {order.pickup_address_line} ({order.pickup_pincode})",
            f"Drop: {order.drop_address_line} ({order.drop_pincode})",
        ]

        if order.scheduled_delivery_date:
            email_body_lines.append(f"Scheduled Delivery Date: {order.scheduled_delivery_date}")

        if order.assigned_agent:
            email_body_lines.append(f"Assigned Delivery Agent: {order.assigned_agent.name} (Phone: {order.assigned_agent.phone})")

        if order.status == 'FAILED':
            fail_reason = failure_code or reason or "Delivery attempt unsuccessful"
            email_body_lines.extend([
                f"\nReason: {fail_reason}",
                "Please reschedule your delivery using the link below:",
                f"{frontend_tracking_url}"
            ])
        elif order.status == 'DELIVERED':
            email_body_lines.append(f"\nPackage delivered at: {order.delivered_at or 'Today'}")

        email_body_lines.extend([
            "",
            f"Track your order live anytime at: {frontend_tracking_url}",
            "",
            "Thank you for choosing Last-Mile Delivery Tracker!"
        ])

        email_body = "\n".join(email_body_lines)

        # Idempotency check for email
        already_sent_email = NotificationLog.objects.filter(
            order_id=order.id,
            channel=ChannelType.EMAIL,
            event_type=f"{event_type}_{order.status}",
            status=NotificationStatus.SENT
        ).exists()

        if not already_sent_email:
            success, err = EmailProvider.send(customer.email, email_subject, email_body)
            NotificationLog.objects.create(
                order_id=order.id,
                channel=ChannelType.EMAIL,
                event_type=f"{event_type}_{order.status}",
                recipient=customer.email,
                status=NotificationStatus.SENT if success else NotificationStatus.FAILED,
                error_message=err
            )

        # 2. SMS notification (optional)
        if customer.phone:
            sms_text = f"Order {order_num}: {status_display}. Track: {frontend_tracking_url}"
            success_sms, err_sms = SMSProvider.send(customer.phone, sms_text)
            sms_status = NotificationStatus.SENT if success_sms else (
                NotificationStatus.SKIPPED if "SKIPPED" in str(err_sms) else NotificationStatus.FAILED
            )
            NotificationLog.objects.create(
                order_id=order.id,
                channel=ChannelType.SMS,
                event_type=f"{event_type}_{order.status}",
                recipient=customer.phone,
                status=sms_status,
                error_message=err_sms
            )
