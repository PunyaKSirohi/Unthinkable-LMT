import uuid
from decimal import Decimal
from django.core.management.base import BaseCommand
from django.utils import timezone
from apps.users.models import User
from apps.zones.models import Zone, Pincode, ZoneAdjacency
from apps.rate_cards.models import RateCard, InterZoneRate, CODSurchargeRule, OrderType, SurchargeType
from apps.agents.models import AgentProfile, AvailabilityStatus
from apps.orders.models import Order, OrderStatus, OrderStatusHistory, FailureReasonCode
from apps.orders.rate_engine import RateEngine
from apps.orders.assignment_engine import AssignmentEngine
from apps.orders.status_machine import StatusMachine

class Command(BaseCommand):
    help = 'Seeds complete demonstration data for Last-Mile Delivery Tracker'

    def handle(self, *args, **kwargs):
        self.stdout.write("Starting database seeding...")

        # -------------------------------------------------------------
        # 1. Zones & Pincodes
        # -------------------------------------------------------------
        self.stdout.write("Creating Zones and Pincodes...")
        zone_c, _ = Zone.objects.get_or_create(code="CHN-C", defaults={"name": "Chennai Central", "is_active": True})
        zone_s, _ = Zone.objects.get_or_create(code="CHN-S", defaults={"name": "Chennai South", "is_active": True})
        zone_n, _ = Zone.objects.get_or_create(code="CHN-N", defaults={"name": "Chennai North", "is_active": True})

        pincodes_data = [
            # Central
            {"pincode": "600001", "zone": zone_c, "city": "Chennai", "state": "Tamil Nadu"},
            {"pincode": "600002", "zone": zone_c, "city": "Chennai", "state": "Tamil Nadu"},
            {"pincode": "600003", "zone": zone_c, "city": "Chennai", "state": "Tamil Nadu"},
            {"pincode": "600006", "zone": zone_c, "city": "Chennai", "state": "Tamil Nadu"},
            # South
            {"pincode": "600028", "zone": zone_s, "city": "Chennai", "state": "Tamil Nadu"},
            {"pincode": "600020", "zone": zone_s, "city": "Chennai", "state": "Tamil Nadu"},
            {"pincode": "600041", "zone": zone_s, "city": "Chennai", "state": "Tamil Nadu"},
            {"pincode": "600096", "zone": zone_s, "city": "Chennai", "state": "Tamil Nadu"},
            # North
            {"pincode": "600011", "zone": zone_n, "city": "Chennai", "state": "Tamil Nadu"},
            {"pincode": "600012", "zone": zone_n, "city": "Chennai", "state": "Tamil Nadu"},
            {"pincode": "600021", "zone": zone_n, "city": "Chennai", "state": "Tamil Nadu"},
            {"pincode": "600081", "zone": zone_n, "city": "Chennai", "state": "Tamil Nadu"},
        ]

        for p in pincodes_data:
            Pincode.objects.update_or_create(
                pincode=p['pincode'],
                defaults={'zone': p['zone'], 'city': p['city'], 'state': p['state']}
            )

        # -------------------------------------------------------------
        # 2. Zone Adjacency (Central adjacent to North & South)
        # -------------------------------------------------------------
        self.stdout.write("Configuring Zone Adjacency...")
        ZoneAdjacency.objects.get_or_create(zone=zone_c, adjacent_zone=zone_s)
        ZoneAdjacency.objects.get_or_create(zone=zone_s, adjacent_zone=zone_c)
        ZoneAdjacency.objects.get_or_create(zone=zone_c, adjacent_zone=zone_n)
        ZoneAdjacency.objects.get_or_create(zone=zone_n, adjacent_zone=zone_c)

        # -------------------------------------------------------------
        # 3. Intra-Zone Rate Cards (3 zones x 2 types = 6 rows)
        # -------------------------------------------------------------
        self.stdout.write("Configuring Intra-Zone Rate Cards...")
        today = timezone.now().date()
        for z in [zone_c, zone_s, zone_n]:
            RateCard.objects.update_or_create(
                zone=z, order_type=OrderType.B2C, effective_from=today,
                defaults={
                    "base_charge": Decimal("35.00"),
                    "base_weight_kg": Decimal("0.500"),
                    "per_kg_rate": Decimal("12.00"),
                    "min_charge": Decimal("35.00"),
                    "is_active": True
                }
            )
            RateCard.objects.update_or_create(
                zone=z, order_type=OrderType.B2B, effective_from=today,
                defaults={
                    "base_charge": Decimal("50.00"),
                    "base_weight_kg": Decimal("1.000"),
                    "per_kg_rate": Decimal("10.00"),
                    "min_charge": Decimal("50.00"),
                    "is_active": True
                }
            )

        # -------------------------------------------------------------
        # 4. Inter-Zone Rate Cards (6 pairs x 2 types = 12 rows)
        # -------------------------------------------------------------
        self.stdout.write("Configuring Inter-Zone Rate Cards...")
        zone_pairs = [
            (zone_c, zone_s), (zone_s, zone_c),
            (zone_c, zone_n), (zone_n, zone_c),
            (zone_s, zone_n), (zone_n, zone_s),
        ]

        for orig, dest in zone_pairs:
            InterZoneRate.objects.update_or_create(
                origin_zone=orig, destination_zone=dest, order_type=OrderType.B2C, effective_from=today,
                defaults={
                    "base_charge": Decimal("40.00"),
                    "base_weight_kg": Decimal("0.500"),
                    "per_kg_rate": Decimal("15.00"),
                    "min_charge": Decimal("40.00"),
                    "is_active": True
                }
            )
            InterZoneRate.objects.update_or_create(
                origin_zone=orig, destination_zone=dest, order_type=OrderType.B2B, effective_from=today,
                defaults={
                    "base_charge": Decimal("65.00"),
                    "base_weight_kg": Decimal("1.000"),
                    "per_kg_rate": Decimal("14.00"),
                    "min_charge": Decimal("65.00"),
                    "is_active": True
                }
            )

        # -------------------------------------------------------------
        # 5. COD Surcharge Rules
        # -------------------------------------------------------------
        self.stdout.write("Configuring COD Surcharge Rules...")
        CODSurchargeRule.objects.update_or_create(
            order_type=OrderType.B2C, effective_from=today,
            defaults={
                "surcharge_type": SurchargeType.FLAT,
                "surcharge_value": Decimal("25.00"),
                "min_surcharge": Decimal("0.00"),
                "is_active": True
            }
        )
        CODSurchargeRule.objects.update_or_create(
            order_type=OrderType.B2B, effective_from=today,
            defaults={
                "surcharge_type": SurchargeType.PERCENT,
                "surcharge_value": Decimal("2.50"),
                "min_surcharge": Decimal("50.00"),
                "is_active": True
            }
        )

        # -------------------------------------------------------------
        # 6. Users (Admin, 6 Agents, 3 Customers)
        # -------------------------------------------------------------
        self.stdout.write("Creating Users...")
        # Admin
        admin, _ = User.objects.get_or_create(
            email="admin@lastmile.test",
            defaults={
                "name": "Operations Admin",
                "phone": "+919888800001",
                "role": User.Role.ADMIN,
                "is_staff": True,
                "is_superuser": True
            }
        )
        admin.set_password("Admin@123")
        admin.save()

        # Agents
        agents_specs = [
            {"email": "agent.c1@lastmile.test", "name": "Karthik Raja (Central 1)", "zone": zone_c, "lat": 13.0827, "lng": 80.2707},
            {"email": "agent.c2@lastmile.test", "name": "Deepak Kumar (Central 2)", "zone": zone_c, "lat": 13.0850, "lng": 80.2750},
            {"email": "agent.s1@lastmile.test", "name": "Suresh Raina (South 1)", "zone": zone_s, "lat": 12.9900, "lng": 80.2400},
            {"email": "agent.s2@lastmile.test", "name": "Vikram Seth (South 2)", "zone": zone_s, "lat": 12.9800, "lng": 80.2200},
            {"email": "agent.n1@lastmile.test", "name": "Manoj Tiwari (North 1)", "zone": zone_n, "lat": 13.1100, "lng": 80.2400},
            {"email": "agent.n2@lastmile.test", "name": "Arun Kumar (North 2)", "zone": zone_n, "lat": 13.1200, "lng": 80.2500},
        ]

        agent_users = []
        for a in agents_specs:
            agent_u, _ = User.objects.get_or_create(
                email=a['email'],
                defaults={
                    "name": a['name'],
                    "phone": "+919876543210",
                    "role": User.Role.AGENT,
                }
            )
            agent_u.set_password("Agent@123")
            agent_u.save()
            agent_users.append(agent_u)

            AgentProfile.objects.update_or_create(
                user=agent_u,
                defaults={
                    "home_zone": a['zone'],
                    "current_lat": Decimal(str(a['lat'])),
                    "current_lng": Decimal(str(a['lng'])),
                    "location_updated_at": timezone.now(),
                    "availability_status": AvailabilityStatus.AVAILABLE,
                    "max_active_orders": 5
                }
            )

        # Customers
        customers_specs = [
            {"email": "customer1@lastmile.test", "name": "Ananya Sharma", "phone": "+919123456781"},
            {"email": "customer2@lastmile.test", "name": "Rohit Verma", "phone": "+919123456782"},
            {"email": "customer3@lastmile.test", "name": "Meera Nambiar", "phone": "+919123456783"},
        ]

        customer_users = []
        for c in customers_specs:
            cust_u, _ = User.objects.get_or_create(
                email=c['email'],
                defaults={
                    "name": c['name'],
                    "phone": c['phone'],
                    "role": User.Role.CUSTOMER
                }
            )
            cust_u.set_password("Customer@123")
            cust_u.save()
            customer_users.append(cust_u)

        # -------------------------------------------------------------
        # 7. Demo Orders Across Lifecycle Stages
        # -------------------------------------------------------------
        self.stdout.write("Creating Demo Orders...")

        # Helper to create order with rate engine
        def create_seed_order(cust, pickup_pin, pickup_addr, drop_pin, drop_addr, otype, ptype, l, b, h, wt, agent, status_target, fail_code=None):
            calc = RateEngine.calculate_rate(
                pickup_pincode=pickup_pin,
                drop_pincode=drop_pin,
                order_type=otype,
                payment_type=ptype,
                length_cm=l,
                breadth_cm=b,
                height_cm=h,
                actual_weight_kg=wt
            )

            date_str = timezone.now().strftime("%Y%m%d")
            rand_suffix = str(uuid.uuid4())[:4].upper()
            ord_num = f"LMD-{date_str}-{rand_suffix}"

            order = Order.objects.create(
                order_number=ord_num,
                customer=cust,
                created_by=cust,
                order_type=otype,
                payment_type=ptype,
                pickup_address_line=pickup_addr,
                pickup_pincode=pickup_pin,
                pickup_zone=calc['pickup_zone'],
                pickup_lat=Decimal("13.0827"),
                pickup_lng=Decimal("80.2707"),
                drop_address_line=drop_addr,
                drop_pincode=drop_pin,
                drop_zone=calc['drop_zone'],
                drop_lat=Decimal("12.9900"),
                drop_lng=Decimal("80.2400"),
                length_cm=l,
                breadth_cm=b,
                height_cm=h,
                actual_weight_kg=Decimal(str(wt)),
                volumetric_weight_kg=calc['volumetric_weight_kg'],
                chargeable_weight_kg=calc['chargeable_weight_kg'],
                is_intra_zone=calc['is_intra_zone'],
                rate_card=calc['rate_card'],
                inter_zone_rate=calc['inter_zone_rate'],
                cod_rule=calc['cod_rule'],
                freight_charge=calc['freight_charge'],
                cod_surcharge=calc['cod_surcharge'],
                total_charge=calc['total_charge'],
                status=OrderStatus.CREATED,
                assigned_agent=agent,
                assignment_type='AUTO' if agent else None,
                scheduled_delivery_date=timezone.now().date()
            )

            # Record CREATED
            OrderStatusHistory.objects.create(
                order=order,
                from_status=None,
                to_status=OrderStatus.CREATED,
                changed_by_user=cust,
                actor_role='CUSTOMER',
                reason="Order placed online"
            )

            # Advance to target status through status machine
            if status_target != OrderStatus.CREATED and agent:
                StatusMachine.transition(order, OrderStatus.ASSIGNED, admin, reason="Auto-assigned to agent")
                if status_target in [OrderStatus.PICKED_UP, OrderStatus.IN_TRANSIT, OrderStatus.OUT_FOR_DELIVERY, OrderStatus.DELIVERED, OrderStatus.FAILED]:
                    StatusMachine.transition(order, OrderStatus.PICKED_UP, agent, reason="Picked up from seller")
                if status_target in [OrderStatus.IN_TRANSIT, OrderStatus.OUT_FOR_DELIVERY, OrderStatus.DELIVERED, OrderStatus.FAILED]:
                    StatusMachine.transition(order, OrderStatus.IN_TRANSIT, agent, reason="Package dispatched towards hub")
                if status_target in [OrderStatus.OUT_FOR_DELIVERY, OrderStatus.DELIVERED, OrderStatus.FAILED]:
                    StatusMachine.transition(order, OrderStatus.OUT_FOR_DELIVERY, agent, reason="Out for final delivery leg")
                if status_target == OrderStatus.DELIVERED:
                    StatusMachine.transition(order, OrderStatus.DELIVERED, agent, reason="Handed over to recipient")
                elif status_target == OrderStatus.FAILED:
                    StatusMachine.transition(
                        order,
                        OrderStatus.FAILED,
                        agent,
                        reason="Customer phone was unreachable and door locked",
                        failure_code=fail_code or FailureReasonCode.CUSTOMER_UNAVAILABLE
                    )

            return order

        # 1. Unassigned CREATED Order
        create_seed_order(
            customer_users[0], "600001", "12 NSC Bose Rd, George Town",
            "600006", "44 Thousand Lights, Anna Salai",
            OrderType.B2C, "PREPAID", 20, 15, 10, 1.2,
            None, OrderStatus.CREATED
        )

        # 2. ASSIGNED Order
        create_seed_order(
            customer_users[1], "600002", "88 Mount Road",
            "600028", "15 Greenways Road, RA Puram",
            OrderType.B2C, "COD", 40, 30, 20, 3.2,
            agent_users[0], OrderStatus.ASSIGNED
        )

        # 3. IN_TRANSIT Order
        create_seed_order(
            customer_users[0], "600028", "21 Chamier's Road, RA Puram",
            "600011", "5 Patel Road, Perambur",
            OrderType.B2B, "PREPAID", 50, 40, 30, 8.5,
            agent_users[2], OrderStatus.IN_TRANSIT
        )

        # 4. DELIVERED Order
        create_seed_order(
            customer_users[2], "600003", "10 Evening Bazaar, Park Town",
            "600020", "7 2nd Main Rd, Gandhi Nagar, Adyar",
            OrderType.B2C, "COD", 25, 20, 15, 2.0,
            agent_users[1], OrderStatus.DELIVERED
        )

        # 5. FAILED Order (Ready for Reschedule test!)
        create_seed_order(
            customer_users[1], "600020", "14 Lattice Bridge Road, Adyar",
            "600001", "90 Rajaji Salai, Parry's Corner",
            OrderType.B2C, "COD", 30, 25, 20, 2.8,
            agent_users[3], OrderStatus.FAILED, FailureReasonCode.CUSTOMER_UNAVAILABLE
        )

        self.stdout.write(self.style.SUCCESS("Database seeded successfully with demo zones, rate cards, users, and orders!"))
