from django.db import transaction
from django.utils import timezone
from apps.orders.models import Order, OrderStatus, OrderStatusHistory, FailureReasonCode
from apps.users.models import User
from apps.users.views import AppException
from apps.notifications.services import NotificationService

VALID_TRANSITIONS = {
    OrderStatus.CREATED: [OrderStatus.ASSIGNED, OrderStatus.CANCELLED],
    OrderStatus.ASSIGNED: [OrderStatus.PICKED_UP, OrderStatus.CANCELLED, OrderStatus.ASSIGNED],
    OrderStatus.PICKED_UP: [OrderStatus.IN_TRANSIT, OrderStatus.FAILED],
    OrderStatus.IN_TRANSIT: [OrderStatus.OUT_FOR_DELIVERY, OrderStatus.FAILED],
    OrderStatus.OUT_FOR_DELIVERY: [OrderStatus.DELIVERED, OrderStatus.FAILED],
    OrderStatus.FAILED: [OrderStatus.RESCHEDULED],
    OrderStatus.RESCHEDULED: [OrderStatus.ASSIGNED],
    OrderStatus.DELIVERED: [], # Terminal
    OrderStatus.CANCELLED: [], # Terminal
}

class StatusMachine:
    @classmethod
    @transaction.atomic
    def transition(cls, order, to_status, actor_user, reason=None, failure_code=None, override=False, metadata=None):
        """
        Centrally enforces order status transitions.
        Writes immutable OrderStatusHistory and dispatches notifications.
        """
        current_status = order.status
        metadata = metadata or {}

        # Terminal state check
        if current_status in [OrderStatus.DELIVERED, OrderStatus.CANCELLED]:
            raise AppException(
                detail=f"Order is in terminal state '{current_status}' and cannot be transitioned.",
                code="INVALID_STATUS_TRANSITION",
                status_code=409,
                details={"current_status": current_status, "attempted_status": to_status}
            )

        # Actor role determination
        actor_role = 'SYSTEM'
        if actor_user:
            if actor_user.role == User.Role.ADMIN or actor_user.is_staff or actor_user.is_superuser:
                actor_role = 'ADMIN'
            elif actor_user.role == User.Role.AGENT:
                actor_role = 'AGENT'
            elif actor_user.role == User.Role.CUSTOMER:
                actor_role = 'CUSTOMER'

        # Special check: Customer cancellation rules (Section 7.6)
        # Customers can only cancel from CREATED or ASSIGNED
        if to_status == OrderStatus.CANCELLED and actor_role == 'CUSTOMER':
            if current_status not in [OrderStatus.CREATED, OrderStatus.ASSIGNED]:
                raise AppException(
                    detail="Customers cannot cancel an order after package pickup.",
                    code="CANNOT_CANCEL_AFTER_PICKUP",
                    status_code=409
                )

        # Admin cancellation from PICKED_UP+ requires override (§7.6)
        if to_status == OrderStatus.CANCELLED and current_status not in [OrderStatus.CREATED, OrderStatus.ASSIGNED]:
            if not override:
                raise AppException(
                    detail=f"Cancellation from '{current_status}' requires admin override (override=true).",
                    code="INVALID_STATUS_TRANSITION",
                    status_code=409,
                    details={"current_status": current_status, "attempted_status": to_status}
                )

        # Admin override validation
        if override:
            if actor_role != 'ADMIN':
                raise AppException(detail="Only administrators can perform status overrides.", code="FORBIDDEN", status_code=403)
            if not reason:
                raise AppException(detail="A detailed reason is mandatory for admin status overrides.", code="VALIDATION_ERROR", status_code=422)
            metadata['overridden'] = True
        else:
            # Standard transition check
            allowed_next = VALID_TRANSITIONS.get(current_status, [])
            if to_status not in allowed_next:
                raise AppException(
                    detail=f"Invalid status transition from '{current_status}' to '{to_status}'.",
                    code="INVALID_STATUS_TRANSITION",
                    status_code=409,
                    details={
                        "current_status": current_status,
                        "attempted_status": to_status,
                        "allowed_transitions": allowed_next
                    }
                )

        # Failure validation
        if to_status == OrderStatus.FAILED:
            if not failure_code:
                raise AppException(
                    detail="A valid failure_code is mandatory when marking a delivery as FAILED.",
                    code="VALIDATION_ERROR",
                    status_code=422,
                    details={"allowed_failure_codes": [c.value for c in FailureReasonCode]}
                )
            if failure_code == FailureReasonCode.OTHER and not reason:
                raise AppException(
                    detail="A written reason is mandatory when failure_code is 'OTHER'.",
                    code="VALIDATION_ERROR",
                    status_code=422
                )
            metadata['failure_code'] = failure_code

        # Timestamp recording
        if to_status == OrderStatus.CANCELLED:
            order.cancelled_at = timezone.now()

        if to_status == OrderStatus.DELIVERED:
            order.delivered_at = timezone.now()

        # Update order status
        from_status = order.status
        order.status = to_status
        order.save(update_fields=['status', 'delivered_at', 'cancelled_at', 'updated_at'])

        # Write immutable audit history
        history_entry = OrderStatusHistory.objects.create(
            order=order,
            from_status=from_status if from_status != to_status else None if not order.status_history.exists() else from_status,
            to_status=to_status,
            changed_by_user=actor_user or order.created_by,
            actor_role=actor_role,
            reason=reason,
            metadata=metadata
        )

        # Synchronize agent profile capacity
        if order.assigned_agent and hasattr(order.assigned_agent, 'agent_profile'):
            order.assigned_agent.agent_profile.sync_availability_status()

        # Dispatch notification
        NotificationService.notify_order_event(
            order=order,
            event_type="STATUS_CHANGED",
            reason=reason,
            failure_code=failure_code
        )

        return history_entry
