import math
import time
import jwt
from decimal import Decimal, ROUND_HALF_UP
from django.conf import settings
from django.utils import timezone
from apps.zones.models import Pincode, Zone
from apps.rate_cards.models import RateCard, InterZoneRate, CODSurchargeRule, OrderType, SurchargeType
from apps.users.views import AppException

QUOTE_EXPIRY_SECONDS = 600  # 10 minutes

def round_up_to_half_kg(val):
    """Rounds a weight in kg UP to the nearest 0.5 kg increment."""
    dec_val = Decimal(str(val))
    # Multiply by 2, ceiling to integer, divide by 2
    units = math.ceil(dec_val * 2)
    return Decimal(units) / Decimal('2.0')

class RateEngine:
    @classmethod
    def calculate_rate(cls, pickup_pincode, drop_pincode, order_type, payment_type,
                       length_cm, breadth_cm, height_cm, actual_weight_kg, **kwargs):
        """
        Executes the 6-step deterministic rate calculation.
        Returns a dict with all computed fields, zone objects, and rate card objects.
        """
        today = timezone.now().date()
        divisor = getattr(settings, 'VOLUMETRIC_DIVISOR', 5000)

        # -------------------------------------------------------------
        # Step 1: Zone Detection
        # -------------------------------------------------------------
        pickup_pin_obj = Pincode.objects.filter(pincode=str(pickup_pincode).strip()).select_related('zone').first()
        if not pickup_pin_obj or not pickup_pin_obj.zone.is_active:
            raise AppException(
                detail=f"Pickup pincode {pickup_pincode} is not serviceable.",
                code="PINCODE_NOT_SERVICEABLE",
                status_code=422,
                details={"pickup_pincode": pickup_pincode}
            )

        drop_pin_obj = Pincode.objects.filter(pincode=str(drop_pincode).strip()).select_related('zone').first()
        if not drop_pin_obj or not drop_pin_obj.zone.is_active:
            raise AppException(
                detail=f"Drop pincode {drop_pincode} is not serviceable.",
                code="PINCODE_NOT_SERVICEABLE",
                status_code=422,
                details={"drop_pincode": drop_pincode}
            )

        pickup_zone = pickup_pin_obj.zone
        drop_zone = drop_pin_obj.zone
        is_intra_zone = (pickup_zone.id == drop_zone.id)

        # -------------------------------------------------------------
        # Step 2: Volumetric Weight & Chargeable Weight (0.5kg rounding)
        # -------------------------------------------------------------
        raw_volumetric = Decimal(length_cm * breadth_cm * height_cm) / Decimal(str(divisor))
        volumetric_weight_kg = raw_volumetric.quantize(Decimal('0.001'), rounding=ROUND_HALF_UP)
        rounded_volumetric_weight_kg = round_up_to_half_kg(raw_volumetric)

        actual_weight_dec = Decimal(str(actual_weight_kg)).quantize(Decimal('0.001'), rounding=ROUND_HALF_UP)
        rounded_actual_weight_kg = round_up_to_half_kg(actual_weight_dec)

        chargeable_weight_kg = max(rounded_actual_weight_kg, rounded_volumetric_weight_kg)

        # -------------------------------------------------------------
        # Step 3: Rate Card Lookup (Fail-closed)
        # -------------------------------------------------------------
        rate_card = None
        inter_zone_rate = None

        if is_intra_zone:
            rate_card = RateCard.objects.filter(
                zone=pickup_zone,
                order_type=order_type,
                effective_from__lte=today,
                is_active=True
            ).order_by('-effective_from', '-created_at').first()

            if not rate_card:
                raise AppException(
                    detail=f"No intra-zone rate card configured for zone {pickup_zone.name} and order type {order_type}.",
                    code="RATE_NOT_CONFIGURED",
                    status_code=422,
                    details={"zone": pickup_zone.code, "order_type": order_type}
                )
            base_charge = Decimal(str(rate_card.base_charge))
            base_weight_kg = Decimal(str(rate_card.base_weight_kg))
            per_kg_rate = Decimal(str(rate_card.per_kg_rate))
            min_charge = Decimal(str(rate_card.min_charge))
        else:
            inter_zone_rate = InterZoneRate.objects.filter(
                origin_zone=pickup_zone,
                destination_zone=drop_zone,
                order_type=order_type,
                effective_from__lte=today,
                is_active=True
            ).order_by('-effective_from', '-created_at').first()

            if not inter_zone_rate:
                raise AppException(
                    detail=f"No inter-zone rate configured from {pickup_zone.name} to {drop_zone.name} for {order_type}.",
                    code="RATE_NOT_CONFIGURED",
                    status_code=422,
                    details={
                        "origin_zone": pickup_zone.code,
                        "destination_zone": drop_zone.code,
                        "order_type": order_type
                    }
                )
            base_charge = Decimal(str(inter_zone_rate.base_charge))
            base_weight_kg = Decimal(str(inter_zone_rate.base_weight_kg))
            per_kg_rate = Decimal(str(inter_zone_rate.per_kg_rate))
            min_charge = Decimal(str(inter_zone_rate.min_charge))

        # -------------------------------------------------------------
        # Step 4: Freight Charge Formula
        # -------------------------------------------------------------
        extra_weight = max(Decimal('0'), chargeable_weight_kg - base_weight_kg)
        extra_units = math.ceil(extra_weight / Decimal('0.5'))
        freight_charge = base_charge + (Decimal(extra_units) * Decimal('0.5') * per_kg_rate)
        freight_charge = max(freight_charge, min_charge).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)

        # -------------------------------------------------------------
        # Step 5: COD Surcharge
        # -------------------------------------------------------------
        cod_surcharge = Decimal('0.00')
        cod_rule = None

        if payment_type == 'COD':
            cod_rule = CODSurchargeRule.objects.filter(
                order_type=order_type,
                effective_from__lte=today,
                is_active=True
            ).order_by('-effective_from', '-created_at').first()

            if not cod_rule:
                raise AppException(
                    detail=f"No active COD surcharge rule configured for {order_type}.",
                    code="COD_SURCHARGE_NOT_CONFIGURED",
                    status_code=422,
                    details={"order_type": order_type}
                )

            if cod_rule.surcharge_type == SurchargeType.FLAT:
                cod_surcharge = Decimal(str(cod_rule.surcharge_value))
            elif cod_rule.surcharge_type == SurchargeType.PERCENT:
                calculated_pct = (freight_charge * Decimal(str(cod_rule.surcharge_value))) / Decimal('100')
                cod_surcharge = max(calculated_pct, Decimal(str(cod_rule.min_surcharge)))

            cod_surcharge = cod_surcharge.quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)

        # -------------------------------------------------------------
        # Step 6: Total Charge
        # -------------------------------------------------------------
        total_charge = (freight_charge + cod_surcharge).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)

        return {
            "pickup_zone": pickup_zone,
            "drop_zone": drop_zone,
            "is_intra_zone": is_intra_zone,
            "actual_weight_kg": actual_weight_dec,
            "volumetric_weight_kg": volumetric_weight_kg,
            "rounded_actual_weight_kg": rounded_actual_weight_kg,
            "rounded_volumetric_weight_kg": rounded_volumetric_weight_kg,
            "chargeable_weight_kg": chargeable_weight_kg,
            "rate_card": rate_card,
            "inter_zone_rate": inter_zone_rate,
            "cod_rule": cod_rule,
            "freight_charge": freight_charge,
            "cod_surcharge": cod_surcharge,
            "total_charge": total_charge,
        }

    @classmethod
    def generate_quote_token(cls, quote_payload):
        """Generates an HMAC-signed quote token embedding the calculated rate and resolved IDs with a 10-minute TTL."""
        token_payload = {
            **quote_payload,
            "exp": int(time.time()) + QUOTE_EXPIRY_SECONDS,
            "iat": int(time.time())
        }
        return jwt.encode(token_payload, settings.SECRET_KEY, algorithm="HS256")

    @classmethod
    def verify_and_decode_quote_token(cls, quote_token):
        """Validates and unpacks a quote token. Fails with 409 QUOTE_EXPIRED if expired."""
        try:
            payload = jwt.decode(quote_token, settings.SECRET_KEY, algorithms=["HS256"])
            return payload
        except jwt.ExpiredSignatureError:
            raise AppException(
                detail="The quote token has expired. Please re-request a quote.",
                code="QUOTE_EXPIRED",
                status_code=409
            )
        except jwt.InvalidTokenError as e:
            raise AppException(
                detail="Invalid quote token.",
                code="VALIDATION_ERROR",
                status_code=422,
                details={"token_error": str(e)}
            )
