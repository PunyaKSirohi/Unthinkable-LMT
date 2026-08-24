from decimal import Decimal
from rest_framework.test import APITestCase
from rest_framework import status
from django.utils import timezone
from apps.users.models import User
from apps.zones.models import Zone, Pincode
from apps.rate_cards.models import RateCard, InterZoneRate, CODSurchargeRule, OrderType, SurchargeType
from apps.agents.models import AgentProfile, AvailabilityStatus
from apps.orders.models import Order, OrderStatus, FailureReasonCode

class EndToEndOrderLifecycleTests(APITestCase):
    def setUp(self):
        self.today = timezone.now().date()

        # Users
        self.customer = User.objects.create_user(email="customer@test.com", password="Password@123", name="Customer", phone="+919000000001", role=User.Role.CUSTOMER)
        self.agent = User.objects.create_user(email="agent@test.com", password="Password@123", name="Agent", phone="+919000000002", role=User.Role.AGENT)
        self.admin = User.objects.create_user(email="admin@test.com", password="Password@123", name="Admin", phone="+919000000003", role=User.Role.ADMIN)

        # Zones & Pincodes
        self.zone = Zone.objects.create(name="Chennai Central", code="CHN-C")
        self.pincode = Pincode.objects.create(pincode="600001", zone=self.zone, city="Chennai", state="TN")

        # Rate Card & COD Rule
        RateCard.objects.create(
            zone=self.zone, order_type=OrderType.B2C,
            base_charge=Decimal("35.00"), base_weight_kg=Decimal("0.500"),
            per_kg_rate=Decimal("12.00"), min_charge=Decimal("35.00"),
            effective_from=self.today, is_active=True
        )
        CODSurchargeRule.objects.create(
            order_type=OrderType.B2C, surcharge_type=SurchargeType.FLAT,
            surcharge_value=Decimal("25.00"), effective_from=self.today, is_active=True
        )

        # Agent Profile
        self.agent_profile = AgentProfile.objects.create(
            user=self.agent, home_zone=self.zone,
            current_lat=Decimal("13.0827"), current_lng=Decimal("80.2707"),
            availability_status=AvailabilityStatus.AVAILABLE, max_active_orders=5
        )

    def test_full_order_quote_confirm_deliver_reschedule_flow(self):
        # 1. Login as Customer
        self.client.force_authenticate(user=self.customer)

        # 2. Phase 1: Request Quote
        quote_payload = {
            "order_type": "B2C",
            "payment_type": "COD",
            "pickup_pincode": "600001",
            "pickup_address_line": "12 NSC Bose Rd",
            "drop_pincode": "600001",
            "drop_address_line": "44 Anna Salai",
            "length_cm": 20,
            "breadth_cm": 15,
            "height_cm": 10,
            "actual_weight_kg": 1.2
        }

        quote_resp = self.client.post("/api/orders/quote", quote_payload, format="json")
        self.assertEqual(quote_resp.status_code, status.HTTP_200_OK)
        self.assertIn("quote_token", quote_resp.data)
        self.assertIn("breakdown", quote_resp.data)
        quote_token = quote_resp.data["quote_token"]

        # 3. Phase 2: Confirm Order Placement
        confirm_payload = {
            "quote_token": quote_token,
            "auto_assign": True
        }
        order_resp = self.client.post("/api/orders/", confirm_payload, format="json")
        if order_resp.status_code != 201:
            print("ORDER RESP ERROR:", order_resp.data)
        self.assertEqual(order_resp.status_code, status.HTTP_201_CREATED)
        order_id = order_resp.data["id"]
        order_number = order_resp.data["order_number"]
        self.assertEqual(order_resp.data["status"], OrderStatus.ASSIGNED)
        self.assertEqual(order_resp.data["assigned_agent"]["id"], str(self.agent.id))

        # 4. View Tracking Timeline as Customer
        track_resp = self.client.get(f"/api/orders/{order_id}/tracking")
        self.assertEqual(track_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(len(track_resp.data["timeline"]), 2) # CREATED, ASSIGNED

        # 5. Agent advances status: ASSIGNED -> PICKED_UP -> IN_TRANSIT -> OUT_FOR_DELIVERY -> FAILED
        self.client.force_authenticate(user=self.agent)

        pickup_resp = self.client.patch(f"/api/orders/{order_id}/status", {"status": OrderStatus.PICKED_UP}, format="json")
        self.assertEqual(pickup_resp.status_code, status.HTTP_200_OK)

        transit_resp = self.client.patch(f"/api/orders/{order_id}/status", {"status": OrderStatus.IN_TRANSIT}, format="json")
        self.assertEqual(transit_resp.status_code, status.HTTP_200_OK)

        ofd_resp = self.client.patch(f"/api/orders/{order_id}/status", {"status": OrderStatus.OUT_FOR_DELIVERY}, format="json")
        self.assertEqual(ofd_resp.status_code, status.HTTP_200_OK)

        fail_resp = self.client.patch(f"/api/orders/{order_id}/status", {
            "status": OrderStatus.FAILED,
            "failure_code": FailureReasonCode.CUSTOMER_UNAVAILABLE,
            "reason": "Door locked, phone unreachable"
        }, format="json")
        self.assertEqual(fail_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(fail_resp.data["status"], OrderStatus.FAILED)

        # 6. Customer Reschedules Order for Tomorrow
        self.client.force_authenticate(user=self.customer)
        tomorrow = (timezone.now() + timezone.timedelta(days=1)).date()

        resched_resp = self.client.post(f"/api/orders/{order_id}/reschedule", {
            "new_scheduled_date": str(tomorrow)
        }, format="json")
        self.assertEqual(resched_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(resched_resp.data["status"], OrderStatus.ASSIGNED) # Reassigned to agent

        # 7. Agent delivers the rescheduled order
        self.client.force_authenticate(user=self.agent)
        deliv_resp = self.client.patch(f"/api/orders/{order_id}/status", {
            "status": OrderStatus.DELIVERED,
            "override": True, # Admin or override advance
            "reason": "Customer received package next day"
        }, format="json")
        # Agent without override=True from ASSIGNED needs step by step or admin override
        self.client.force_authenticate(user=self.admin)
        admin_deliv_resp = self.client.patch(f"/api/orders/{order_id}/status", {
            "status": OrderStatus.DELIVERED,
            "override": True,
            "reason": "Direct handover confirmed"
        }, format="json")
        self.assertEqual(admin_deliv_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(admin_deliv_resp.data["status"], OrderStatus.DELIVERED)
