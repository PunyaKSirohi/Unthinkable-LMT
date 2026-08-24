from rest_framework import serializers
from apps.zones.models import Zone, Pincode, ZoneAdjacency

class PincodeSerializer(serializers.ModelSerializer):
    zone_code = serializers.CharField(source='zone.code', read_only=True)
    zone_name = serializers.CharField(source='zone.name', read_only=True)

    class Meta:
        model = Pincode
        fields = ['id', 'pincode', 'zone', 'zone_code', 'zone_name', 'city', 'state', 'created_at']
        read_only_fields = ['id', 'created_at']

class ZoneAdjacencySerializer(serializers.ModelSerializer):
    zone_code = serializers.CharField(source='zone.code', read_only=True)
    adjacent_zone_code = serializers.CharField(source='adjacent_zone.code', read_only=True)
    adjacent_zone_name = serializers.CharField(source='adjacent_zone.name', read_only=True)

    class Meta:
        model = ZoneAdjacency
        fields = ['id', 'zone', 'adjacent_zone', 'zone_code', 'adjacent_zone_code', 'adjacent_zone_name']
        read_only_fields = ['id']

class ZoneSerializer(serializers.ModelSerializer):
    pincodes_count = serializers.SerializerMethodField()
    pincodes = PincodeSerializer(many=True, read_only=True)
    adjacent_zones = serializers.SerializerMethodField()

    class Meta:
        model = Zone
        fields = ['id', 'name', 'code', 'is_active', 'pincodes_count', 'pincodes', 'adjacent_zones', 'created_at', 'updated_at']
        read_only_fields = ['id', 'created_at', 'updated_at']

    def get_pincodes_count(self, obj):
        return obj.pincodes.count()

    def get_adjacent_zones(self, obj):
        adj = ZoneAdjacency.objects.filter(zone=obj).select_related('adjacent_zone')
        return [{'id': a.adjacent_zone.id, 'name': a.adjacent_zone.name, 'code': a.adjacent_zone.code} for a in adj]
