from rest_framework import serializers
from apps.rate_cards.models import RateCard, InterZoneRate, CODSurchargeRule
from apps.zones.models import Zone

class RateCardSerializer(serializers.ModelSerializer):
    zone_code = serializers.CharField(source='zone.code', read_only=True)
    zone_name = serializers.CharField(source='zone.name', read_only=True)

    class Meta:
        model = RateCard
        fields = [
            'id', 'zone', 'zone_code', 'zone_name', 'order_type',
            'base_charge', 'base_weight_kg', 'per_kg_rate', 'min_charge',
            'effective_from', 'is_active', 'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']

class InterZoneRateSerializer(serializers.ModelSerializer):
    origin_zone_code = serializers.CharField(source='origin_zone.code', read_only=True)
    origin_zone_name = serializers.CharField(source='origin_zone.name', read_only=True)
    destination_zone_code = serializers.CharField(source='destination_zone.code', read_only=True)
    destination_zone_name = serializers.CharField(source='destination_zone.name', read_only=True)

    class Meta:
        model = InterZoneRate
        fields = [
            'id', 'origin_zone', 'origin_zone_code', 'origin_zone_name',
            'destination_zone', 'destination_zone_code', 'destination_zone_name',
            'order_type', 'base_charge', 'base_weight_kg', 'per_kg_rate',
            'min_charge', 'effective_from', 'is_active', 'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']

    def validate(self, data):
        origin = data.get('origin_zone') or (self.instance.origin_zone if self.instance else None)
        dest = data.get('destination_zone') or (self.instance.destination_zone if self.instance else None)
        if origin and dest and origin == dest:
            raise serializers.ValidationError("Origin and destination zones must be different for inter-zone rates.")
        return data

class CODSurchargeRuleSerializer(serializers.ModelSerializer):
    class Meta:
        model = CODSurchargeRule
        fields = [
            'id', 'order_type', 'surcharge_type', 'surcharge_value',
            'min_surcharge', 'effective_from', 'is_active', 'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']
