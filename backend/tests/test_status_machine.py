from decimal import Decimal
from django.test import TestCase
from django.utils import timezone
from apps.users.models import User
from apps.zones.models import Zone, Pincode
from apps.orders.models import Order, OrderStatus, OrderStatusHistory, FailureReasonCode
from apps.orders.status_machine import StatusMachine
from apps.users.views import AppException

class StatusMachineTests(TestCase):
    def setUp(self):
        self.customer = User.objects.create_user(email="c@test.com", name="Customer", phone="123", role=User.Role.CUSTOMER)
        self.agent = User.objects.create_user(email="a@test.com", name="Agent", phone="123", role=User.Role.AGENT)
        self.admin = User.objects.create_user(email="admin@test.com", name="Admin", phone="123", role=User.Role.ADMIN)

        self.zone = Zone.objects.create(name="Chennai Central", code="CHN-C")
        self.order = Order.objects.create(
            order_number="LMD-TEST-0001",
            customer=self.customer,
            created_by=self.customer,
            order_type="B2C",
            payment_type="PREPAID",
            pickup_address_line="Pickup Addr",
            pickup_pincode="600001",
            pickup_zone=self.zone,
            drop_address_line="Drop Addr",
            drop_pincode="600001",
            drop_zone=self.zone,
            length_cm=10,
            breadth_cm=10,
            height_cm=10,
            actual_weight_kg=Decimal("1.0"),
            volumetric_weight_kg=Decimal("0.2"),
            chargeable_weight_kg=Decimal("1.0"),
            is_intra_zone=True,
            freight_charge=Decimal("35.00"),
            cod_surcharge=Decimal("0.00"),
            total_charge=Decimal("35.00"),
            status=OrderStatus.CREATED,
            assigned_agent=self.agent
        )

    def test_valid_lifecycle_progression(self):
        """CREATED -> ASSIGNED -> PICKED_UP -> IN_TRANSIT -> OUT_FOR_DELIVERY -> DELIVERED"""
        StatusMachine.transition(self.order, OrderStatus.ASSIGNED, self.admin, reason="Assigned")
        self.assertEqual(self.order.status, OrderStatus.ASSIGNED)

        StatusMachine.transition(self.order, OrderStatus.PICKED_UP, self.agent, reason="Picked up")
        self.assertEqual(self.order.status, OrderStatus.PICKED_UP)

        StatusMachine.transition(self.order, OrderStatus.IN_TRANSIT, self.agent, reason="In transit")
        self.assertEqual(self.order.status, OrderStatus.IN_TRANSIT)

        StatusMachine.transition(self.order, OrderStatus.OUT_FOR_DELIVERY, self.agent, reason="Out for delivery")
        self.assertEqual(self.order.status, OrderStatus.OUT_FOR_DELIVERY)

        StatusMachine.transition(self.order, OrderStatus.DELIVERED, self.agent, reason="Delivered")
        self.assertEqual(self.order.status, OrderStatus.DELIVERED)
        self.assertIsNotNone(self.order.delivered_at)

        # 5 transitions recorded in history
        self.assertEqual(self.order.status_history.count(), 5)

    def test_invalid_status_transition_rejected(self):
        """Jumping from CREATED directly to DELIVERED must raise 409 INVALID_STATUS_TRANSITION."""
        with self.assertRaises(AppException) as ctx:
            StatusMachine.transition(self.order, OrderStatus.DELIVERED, self.agent)
        self.assertEqual(ctx.exception.default_code, "INVALID_STATUS_TRANSITION")
        self.assertEqual(ctx.exception.status_code, 409)

    def test_terminal_state_rejection(self):
        """Cannot transition an already DELIVERED order."""
        self.order.status = OrderStatus.DELIVERED
        self.order.save()

        with self.assertRaises(AppException) as ctx:
            StatusMachine.transition(self.order, OrderStatus.ASSIGNED, self.admin)
        self.assertEqual(ctx.exception.default_code, "INVALID_STATUS_TRANSITION")
        self.assertEqual(ctx.exception.status_code, 409)

    def test_failed_status_requires_failure_code(self):
        """Transitioning to FAILED without failure_code must raise 422."""
        StatusMachine.transition(self.order, OrderStatus.ASSIGNED, self.admin)
        StatusMachine.transition(self.order, OrderStatus.PICKED_UP, self.agent)

        with self.assertRaises(AppException) as ctx:
            StatusMachine.transition(self.order, OrderStatus.FAILED, self.agent)
        self.assertEqual(ctx.exception.status_code, 422)

        # Transition with valid failure code succeeds
        StatusMachine.transition(
            self.order,
            OrderStatus.FAILED,
            self.agent,
            failure_code=FailureReasonCode.CUSTOMER_UNAVAILABLE
        )
        self.assertEqual(self.order.status, OrderStatus.FAILED)

    def test_customer_cancellation_rules(self):
        """Customer can cancel in CREATED, but cannot cancel once PICKED_UP."""
        # Cancellation from CREATED is valid
        StatusMachine.transition(self.order, OrderStatus.CANCELLED, self.customer, reason="Changed my mind")
        self.assertEqual(self.order.status, OrderStatus.CANCELLED)

        # Reset order to PICKED_UP
        self.order.status = OrderStatus.PICKED_UP
        self.order.save()

        with self.assertRaises(AppException) as ctx:
            StatusMachine.transition(self.order, OrderStatus.CANCELLED, self.customer)
        self.assertEqual(ctx.exception.default_code, "CANNOT_CANCEL_AFTER_PICKUP")
        self.assertEqual(ctx.exception.status_code, 409)

    def test_admin_override_with_reason(self):
        """Admin override allows arbitrary non-terminal transition with mandatory reason."""
        self.order.status = OrderStatus.CREATED
        self.order.save()

        # Admin override from CREATED -> IN_TRANSIT
        StatusMachine.transition(
            self.order,
            OrderStatus.IN_TRANSIT,
            self.admin,
            reason="Correcting human data entry error",
            override=True
        )
        self.assertEqual(self.order.status, OrderStatus.IN_TRANSIT)
        history = self.order.status_history.last()
        self.assertTrue(history.metadata.get('overridden'))
        self.assertEqual(history.actor_role, 'ADMIN')
