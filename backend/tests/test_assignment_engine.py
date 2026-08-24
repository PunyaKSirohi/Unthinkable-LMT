from decimal import Decimal
from django.test import TestCase
from django.utils import timezone
from apps.users.models import User
from apps.zones.models import Zone, ZoneAdjacency
from apps.agents.models import AgentProfile, AvailabilityStatus
from apps.orders.models import Order, OrderStatus
from apps.orders.assignment_engine import AssignmentEngine, haversine_km
from apps.users.views import AppException

class AssignmentEngineTests(TestCase):
    def setUp(self):
        self.customer = User.objects.create_user(email="c@test.com", name="Customer", phone="123", role=User.Role.CUSTOMER)
        self.admin = User.objects.create_user(email="admin@test.com", name="Admin", phone="123", role=User.Role.ADMIN)

        # Zones: Central, South, North
        self.zone_c = Zone.objects.create(name="Chennai Central", code="CHN-C")
        self.zone_s = Zone.objects.create(name="Chennai South", code="CHN-S")
        self.zone_n = Zone.objects.create(name="Chennai North", code="CHN-N")

        # Adjacency: Central is adjacent to South and North
        ZoneAdjacency.objects.create(zone=self.zone_c, adjacent_zone=self.zone_s)
        ZoneAdjacency.objects.create(zone=self.zone_s, adjacent_zone=self.zone_c)

        # Agents
        # Agent in Central (Tier 1 for CHN-C)
        self.user_c = User.objects.create_user(email="ac@test.com", name="Agent Central", phone="111", role=User.Role.AGENT)
        self.prof_c = AgentProfile.objects.create(
            user=self.user_c, home_zone=self.zone_c,
            current_lat=Decimal("13.0827"), current_lng=Decimal("80.2707"),
            availability_status=AvailabilityStatus.AVAILABLE, max_active_orders=2
        )

        # Agent in South (Tier 2 for CHN-C via adjacency)
        self.user_s = User.objects.create_user(email="as@test.com", name="Agent South", phone="222", role=User.Role.AGENT)
        self.prof_s = AgentProfile.objects.create(
            user=self.user_s, home_zone=self.zone_s,
            current_lat=Decimal("12.9900"), current_lng=Decimal("80.2400"),
            availability_status=AvailabilityStatus.AVAILABLE, max_active_orders=2
        )

        # Agent in North (Tier 3 for CHN-S if CHN-C and CHN-N not adjacent to CHN-S)
        self.user_n = User.objects.create_user(email="an@test.com", name="Agent North", phone="333", role=User.Role.AGENT)
        self.prof_n = AgentProfile.objects.create(
            user=self.user_n, home_zone=self.zone_n,
            current_lat=Decimal("13.1200"), current_lng=Decimal("80.2500"),
            availability_status=AvailabilityStatus.AVAILABLE, max_active_orders=2
        )

        self.order = Order.objects.create(
            order_number="LMD-TEST-ASSIGN-01",
            customer=self.customer,
            created_by=self.customer,
            order_type="B2C",
            payment_type="PREPAID",
            pickup_address_line="Pickup Central",
            pickup_pincode="600001",
            pickup_zone=self.zone_c,
            pickup_lat=Decimal("13.0827"),
            pickup_lng=Decimal("80.2707"),
            drop_address_line="Drop South",
            drop_pincode="600028",
            drop_zone=self.zone_s,
            length_cm=10, breadth_cm=10, height_cm=10,
            actual_weight_kg=Decimal("1.0"),
            volumetric_weight_kg=Decimal("0.2"),
            chargeable_weight_kg=Decimal("1.0"),
            is_intra_zone=False,
            freight_charge=Decimal("40.00"),
            cod_surcharge=Decimal("0.00"),
            total_charge=Decimal("40.00"),
            status=OrderStatus.CREATED
        )

    def test_haversine_distance(self):
        dist = haversine_km(13.0827, 80.2707, 12.9900, 80.2400)
        self.assertGreater(dist, 10.0)
        self.assertLess(dist, 20.0)

    def test_tier_1_assignment_home_zone(self):
        """When home zone agent is available, Tier 1 should be chosen."""
        agent, tier = AssignmentEngine.auto_assign_order(self.order)
        self.assertEqual(agent, self.user_c)
        self.assertEqual(tier, 1)

    def test_tier_2_fallback_adjacent_zone(self):
        """When home zone agent is offline or full, Tier 2 adjacent zone agent should be chosen."""
        self.prof_c.availability_status = AvailabilityStatus.OFFLINE
        self.prof_c.save()

        agent, tier = AssignmentEngine.auto_assign_order(self.order)
        self.assertEqual(agent, self.user_s)
        self.assertEqual(tier, 2)

    def test_tier_3_fallback_system_wide(self):
        """When Tier 1 and Tier 2 are unavailable, Tier 3 system-wide agent should be chosen."""
        self.prof_c.availability_status = AvailabilityStatus.OFFLINE
        self.prof_c.save()
        self.prof_s.availability_status = AvailabilityStatus.OFFLINE
        self.prof_s.save()

        agent, tier = AssignmentEngine.auto_assign_order(self.order)
        self.assertEqual(agent, self.user_n)
        self.assertEqual(tier, 3)

    def test_zero_candidate_fallback(self):
        """When all agents are offline or at capacity, auto-assign returns None."""
        self.prof_c.availability_status = AvailabilityStatus.OFFLINE
        self.prof_c.save()
        self.prof_s.availability_status = AvailabilityStatus.OFFLINE
        self.prof_s.save()
        self.prof_n.availability_status = AvailabilityStatus.OFFLINE
        self.prof_n.save()

        agent, tier = AssignmentEngine.auto_assign_order(self.order)
        self.assertIsNone(agent)
        self.assertIsNone(tier)

    def test_capacity_exclusion(self):
        """Agent with active orders >= max_active_orders is excluded from auto-assignment."""
        # Create 2 active orders for user_c (max capacity is 2)
        for i in range(2):
            Order.objects.create(
                order_number=f"LMD-CAP-{i}",
                customer=self.customer, created_by=self.customer,
                order_type="B2C", payment_type="PREPAID",
                pickup_address_line="A", pickup_pincode="600001", pickup_zone=self.zone_c,
                drop_address_line="B", drop_pincode="600001", drop_zone=self.zone_c,
                length_cm=10, breadth_cm=10, height_cm=10,
                actual_weight_kg=Decimal("1.0"), volumetric_weight_kg=Decimal("0.2"), chargeable_weight_kg=Decimal("1.0"),
                is_intra_zone=True, freight_charge=Decimal("35"), total_charge=Decimal("35"),
                status=OrderStatus.ASSIGNED, assigned_agent=self.user_c
            )

        self.assertEqual(self.prof_c.get_active_orders_count(), 2)

        # Auto assign should now skip user_c and pick Tier 2 (user_s)
        agent, tier = AssignmentEngine.auto_assign_order(self.order)
        self.assertEqual(agent, self.user_s)
        self.assertEqual(tier, 2)

    def test_manual_assign_and_force_override(self):
        """Manual assign enforces capacity unless force=True."""
        # user_c at capacity 2/2
        for i in range(2):
            Order.objects.create(
                order_number=f"LMD-CAP2-{i}",
                customer=self.customer, created_by=self.customer,
                order_type="B2C", payment_type="PREPAID",
                pickup_address_line="A", pickup_pincode="600001", pickup_zone=self.zone_c,
                drop_address_line="B", drop_pincode="600001", drop_zone=self.zone_c,
                length_cm=10, breadth_cm=10, height_cm=10,
                actual_weight_kg=Decimal("1.0"), volumetric_weight_kg=Decimal("0.2"), chargeable_weight_kg=Decimal("1.0"),
                is_intra_zone=True, freight_charge=Decimal("35"), total_charge=Decimal("35"),
                status=OrderStatus.ASSIGNED, assigned_agent=self.user_c
            )

        with self.assertRaises(AppException) as ctx:
            AssignmentEngine.manual_assign_order(self.order, self.user_c.id, force=False)
        self.assertEqual(ctx.exception.default_code, "AGENT_AT_CAPACITY")
        self.assertEqual(ctx.exception.status_code, 422)

        # Force override succeeds
        assigned_user = AssignmentEngine.manual_assign_order(self.order, self.user_c.id, force=True)
        self.assertEqual(assigned_user, self.user_c)
        self.assertEqual(self.order.assigned_agent, self.user_c)
        self.assertEqual(self.order.assignment_type, 'MANUAL')
