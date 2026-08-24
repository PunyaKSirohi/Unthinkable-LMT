import time
from decimal import Decimal
from django.test import TestCase
from django.utils import timezone
from apps.zones.models import Zone, Pincode
from apps.rate_cards.models import RateCard, InterZoneRate, CODSurchargeRule, OrderType, SurchargeType
from apps.orders.rate_engine import RateEngine, round_up_to_half_kg
from apps.users.views import AppException

class RateEngineTests(TestCase):
    def setUp(self):
        self.today = timezone.now().date()
        # Zones
        self.zone_c = Zone.objects.create(name="Chennai Central", code="CHN-C")
        self.zone_s = Zone.objects.create(name="Chennai South", code="CHN-S")
        self.zone_n = Zone.objects.create(name="Chennai North", code="CHN-N")

        # Pincodes
        self.pin_c = Pincode.objects.create(pincode="600001", zone=self.zone_c, city="Chennai", state="Tamil Nadu")
        self.pin_s = Pincode.objects.create(pincode="600028", zone=self.zone_s, city="Chennai", state="Tamil Nadu")

        # Intra-zone rate (CHN-C)
        RateCard.objects.create(
            zone=self.zone_c,
            order_type=OrderType.B2C,
            base_charge=Decimal("35.00"),
            base_weight_kg=Decimal("0.500"),
            per_kg_rate=Decimal("12.00"),
            min_charge=Decimal("35.00"),
            effective_from=self.today,
            is_active=True
        )

        # Inter-zone rate (CHN-S -> CHN-C) per worked example Section 5.7
        InterZoneRate.objects.create(
            origin_zone=self.zone_s,
            destination_zone=self.zone_c,
            order_type=OrderType.B2C,
            base_charge=Decimal("40.00"),
            base_weight_kg=Decimal("0.500"),
            per_kg_rate=Decimal("15.00"),
            min_charge=Decimal("40.00"),
            effective_from=self.today,
            is_active=True
        )

        # COD Rules
        CODSurchargeRule.objects.create(
            order_type=OrderType.B2C,
            surcharge_type=SurchargeType.FLAT,
            surcharge_value=Decimal("25.00"),
            effective_from=self.today,
            is_active=True
        )
        CODSurchargeRule.objects.create(
            order_type=OrderType.B2B,
            surcharge_type=SurchargeType.PERCENT,
            surcharge_value=Decimal("5.00"),
            min_surcharge=Decimal("30.00"),
            effective_from=self.today,
            is_active=True
        )

    def test_round_up_to_half_kg(self):
        self.assertEqual(round_up_to_half_kg(0.1), Decimal("0.5"))
        self.assertEqual(round_up_to_half_kg(0.5), Decimal("0.5"))
        self.assertEqual(round_up_to_half_kg(0.51), Decimal("1.0"))
        self.assertEqual(round_up_to_half_kg(2.13), Decimal("2.5"))
        self.assertEqual(round_up_to_half_kg(3.2), Decimal("3.5"))
        self.assertEqual(round_up_to_half_kg(4.8), Decimal("5.0"))

    def test_worked_example_section_5_7(self):
        """Tests the exact worked example in design_doc.md Section 5.7: Total should be ₹132.50."""
        calc = RateEngine.calculate_rate(
            pickup_pincode="600028",
            drop_pincode="600001",
            order_type="B2C",
            payment_type="COD",
            length_cm=40,
            breadth_cm=30,
            height_cm=20,
            actual_weight_kg=3.2
        )

        self.assertFalse(calc['is_intra_zone'])
        self.assertEqual(calc['volumetric_weight_kg'], Decimal("4.800"))
        self.assertEqual(calc['rounded_volumetric_weight_kg'], Decimal("5.0"))
        self.assertEqual(calc['rounded_actual_weight_kg'], Decimal("3.5"))
        self.assertEqual(calc['chargeable_weight_kg'], Decimal("5.0"))
        self.assertEqual(calc['freight_charge'], Decimal("107.50"))
        self.assertEqual(calc['cod_surcharge'], Decimal("25.00"))
        self.assertEqual(calc['total_charge'], Decimal("132.50"))

    def test_intra_zone_prepaid_calculation(self):
        """Tests intra-zone prepaid calculation without COD."""
        calc = RateEngine.calculate_rate(
            pickup_pincode="600001",
            drop_pincode="600001",
            order_type="B2C",
            payment_type="PREPAID",
            length_cm=10,
            breadth_cm=10,
            height_cm=10,
            actual_weight_kg=0.4
        )

        self.assertTrue(calc['is_intra_zone'])
        self.assertEqual(calc['chargeable_weight_kg'], Decimal("0.5"))
        self.assertEqual(calc['freight_charge'], Decimal("35.00"))
        self.assertEqual(calc['cod_surcharge'], Decimal("0.00"))
        self.assertEqual(calc['total_charge'], Decimal("35.00"))

    def test_unserviceable_pincode_raises_422(self):
        """Unmapped pincode should fail-closed with PINCODE_NOT_SERVICEABLE."""
        with self.assertRaises(AppException) as ctx:
            RateEngine.calculate_rate(
                pickup_pincode="999999",
                drop_pincode="600001",
                order_type="B2C",
                payment_type="PREPAID",
                length_cm=10,
                breadth_cm=10,
                height_cm=10,
                actual_weight_kg=1.0
            )
        self.assertEqual(ctx.exception.default_code, "PINCODE_NOT_SERVICEABLE")
        self.assertEqual(ctx.exception.status_code, 422)

    def test_unconfigured_rate_raises_422(self):
        """Route without active rate card should fail-closed with RATE_NOT_CONFIGURED."""
        with self.assertRaises(AppException) as ctx:
            RateEngine.calculate_rate(
                pickup_pincode="600001",
                drop_pincode="600028", # CHN-C -> CHN-S (reverse direction not configured)
                order_type="B2C",
                payment_type="PREPAID",
                length_cm=10,
                breadth_cm=10,
                height_cm=10,
                actual_weight_kg=1.0
            )
        self.assertEqual(ctx.exception.default_code, "RATE_NOT_CONFIGURED")
        self.assertEqual(ctx.exception.status_code, 422)

    def test_quote_token_generation_and_verification(self):
        payload = {
            "order_type": "B2C",
            "payment_type": "PREPAID",
            "pickup_pincode": "600001",
            "pickup_address_line": "Addr 1",
            "pickup_zone_id": str(self.zone_c.id),
            "drop_pincode": "600001",
            "drop_address_line": "Addr 2",
            "drop_zone_id": str(self.zone_c.id),
            "length_cm": 10,
            "breadth_cm": 10,
            "height_cm": 10,
            "actual_weight_kg": "0.400",
            "volumetric_weight_kg": "0.200",
            "chargeable_weight_kg": "0.500",
            "is_intra_zone": True,
            "rate_card_id": None,
            "inter_zone_rate_id": None,
            "cod_rule_id": None,
            "freight_charge": "35.00",
            "cod_surcharge": "0.00",
            "total_charge": "35.00"
        }

        token = RateEngine.generate_quote_token(payload)
        self.assertIsInstance(token, str)

        decoded = RateEngine.verify_and_decode_quote_token(token)
        self.assertEqual(decoded['total_charge'], "35.00")
        self.assertEqual(decoded['order_type'], "B2C")
