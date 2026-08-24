from rest_framework import serializers
from apps.users.models import User
from apps.users.serializers import UserSerializer
from apps.agents.models import AgentProfile
from apps.zones.models import Zone
from apps.zones.serializers import ZoneSerializer

class AgentProfileSerializer(serializers.ModelSerializer):
    user = UserSerializer(read_only=True)
    # Flat fields the frontend expects directly on the profile object
    name = serializers.CharField(source='user.name', read_only=True)
    email = serializers.EmailField(source='user.email', read_only=True)
    phone = serializers.CharField(source='user.phone', read_only=True)
    role = serializers.CharField(source='user.role', read_only=True)
    is_active = serializers.BooleanField(source='user.is_active', read_only=True)
    home_zone_code = serializers.CharField(source='home_zone.code', read_only=True)
    home_zone_name = serializers.CharField(source='home_zone.name', read_only=True)
    active_order_count = serializers.SerializerMethodField()

    class Meta:
        model = AgentProfile
        fields = [
            'id', 'user', 'name', 'email', 'phone', 'role', 'is_active',
            'home_zone', 'home_zone_code', 'home_zone_name',
            'current_lat', 'current_lng', 'location_updated_at',
            'availability_status', 'max_active_orders', 'active_order_count',
            'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']

    def get_active_order_count(self, obj):
        return obj.get_active_orders_count()

class AgentCreateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=120)
    email = serializers.EmailField()
    phone = serializers.CharField(max_length=20)
    password = serializers.CharField(write_only=True, min_length=6)
    home_zone_id = serializers.UUIDField()
    max_active_orders = serializers.IntegerField(default=5, min_value=1)

    def validate_email(self, value):
        if User.objects.filter(email=value).exists():
            raise serializers.ValidationError("A user with this email already exists.")
        return value

    def validate_home_zone_id(self, value):
        if not Zone.objects.filter(id=value, is_active=True).exists():
            raise serializers.ValidationError("Active home zone not found.")
        return value

    def create(self, validated_data):
        user = User.objects.create_user(
            email=validated_data['email'],
            name=validated_data['name'],
            phone=validated_data['phone'],
            password=validated_data['password'],
            role=User.Role.AGENT
        )
        home_zone = Zone.objects.get(id=validated_data['home_zone_id'])
        profile = AgentProfile.objects.create(
            user=user,
            home_zone=home_zone,
            max_active_orders=validated_data.get('max_active_orders', 5),
            availability_status='AVAILABLE'
        )
        return profile
