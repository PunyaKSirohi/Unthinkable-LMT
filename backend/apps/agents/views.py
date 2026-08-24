from rest_framework import status, permissions
from rest_framework.views import APIView
from rest_framework.response import Response
from django.shortcuts import get_object_or_404
from django.utils import timezone
from apps.agents.models import AgentProfile, AvailabilityStatus
from apps.agents.serializers import AgentProfileSerializer, AgentCreateSerializer
from apps.users.models import User
from apps.users.views import IsAdminRole, IsAgentRole, AppException
from apps.zones.models import Zone

class AgentListCreateView(APIView):
    def get_permissions(self):
        if self.request.method == 'POST':
            return [IsAdminRole()]
        return [permissions.IsAuthenticated()]

    def get(self, request):
        zone_id = request.query_params.get('zone_id')
        availability = request.query_params.get('availability')

        qs = AgentProfile.objects.select_related('user', 'home_zone').all()
        if zone_id:
            qs = qs.filter(home_zone_id=zone_id)
        if availability:
            qs = qs.filter(availability_status=availability)

        serializer = AgentProfileSerializer(qs, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)

    def post(self, request):
        serializer = AgentCreateSerializer(data=request.data)
        if not serializer.is_valid():
            raise AppException(detail="Validation error", code="VALIDATION_ERROR", status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, details=serializer.errors)
        profile = serializer.save()
        return Response(AgentProfileSerializer(profile).data, status=status.HTTP_201_CREATED)

class AgentMeProfileView(APIView):
    permission_classes = [IsAgentRole]

    def get(self, request):
        profile = get_object_or_404(AgentProfile.objects.select_related('user', 'home_zone'), user=request.user)
        return Response(AgentProfileSerializer(profile).data, status=status.HTTP_200_OK)

class AgentAvailabilityUpdateView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def patch(self, request, pk):
        profile = get_object_or_404(AgentProfile, pk=pk)

        # Ensure agent can only update self, or user is admin
        is_admin = request.user.role == User.Role.ADMIN or request.user.is_staff or request.user.is_superuser
        if not is_admin and profile.user != request.user:
            raise AppException(detail="You can only update your own availability.", code="FORBIDDEN", status_code=status.HTTP_403_FORBIDDEN)

        status_val = request.data.get('availability_status')
        if not status_val or status_val not in [AvailabilityStatus.AVAILABLE, AvailabilityStatus.OFFLINE, AvailabilityStatus.BUSY]:
            raise AppException(detail="Valid availability_status is required ('AVAILABLE', 'OFFLINE')", code="VALIDATION_ERROR", status_code=status.HTTP_422_UNPROCESSABLE_ENTITY)

        profile.availability_status = status_val
        profile.save(update_fields=['availability_status', 'updated_at'])
        profile.sync_availability_status()

        return Response(AgentProfileSerializer(profile).data, status=status.HTTP_200_OK)

class AgentLocationUpdateView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def patch(self, request, pk):
        profile = get_object_or_404(AgentProfile, pk=pk)

        is_admin = request.user.role == User.Role.ADMIN or request.user.is_staff or request.user.is_superuser
        if not is_admin and profile.user != request.user:
            raise AppException(detail="You can only update your own location.", code="FORBIDDEN", status_code=status.HTTP_403_FORBIDDEN)

        lat = request.data.get('lat')
        lng = request.data.get('lng')

        if lat is None or lng is None:
            raise AppException(detail="Both lat and lng are required", code="VALIDATION_ERROR", status_code=status.HTTP_422_UNPROCESSABLE_ENTITY)

        profile.current_lat = lat
        profile.current_lng = lng
        profile.location_updated_at = timezone.now()
        profile.save(update_fields=['current_lat', 'current_lng', 'location_updated_at', 'updated_at'])

        return Response(AgentProfileSerializer(profile).data, status=status.HTTP_200_OK)

class AgentDetailUpdateView(APIView):
    permission_classes = [IsAdminRole]

    def get(self, request, pk):
        profile = get_object_or_404(AgentProfile.objects.select_related('user', 'home_zone'), pk=pk)
        return Response(AgentProfileSerializer(profile).data, status=status.HTTP_200_OK)

    def patch(self, request, pk):
        profile = get_object_or_404(AgentProfile, pk=pk)
        home_zone_id = request.data.get('home_zone_id')
        max_active_orders = request.data.get('max_active_orders')
        is_active = request.data.get('is_active')

        if home_zone_id:
            zone = get_object_or_404(Zone, pk=home_zone_id)
            profile.home_zone = zone
        if max_active_orders is not None:
            profile.max_active_orders = int(max_active_orders)
        if is_active is not None:
            profile.user.is_active = bool(is_active)
            profile.user.save(update_fields=['is_active'])

        profile.save()
        return Response(AgentProfileSerializer(profile).data, status=status.HTTP_200_OK)
