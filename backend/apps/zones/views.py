from rest_framework import status, permissions
from rest_framework.views import APIView
from rest_framework.response import Response
from django.shortcuts import get_object_or_404
from apps.zones.models import Zone, Pincode, ZoneAdjacency
from apps.zones.serializers import ZoneSerializer, PincodeSerializer, ZoneAdjacencySerializer
from apps.users.views import IsAdminRole, AppException

class ZoneListCreateView(APIView):
    def get_permissions(self):
        if self.request.method == 'POST':
            return [IsAdminRole()]
        return [permissions.IsAuthenticated()]

    def get(self, request):
        zones = Zone.objects.all().prefetch_related('pincodes')
        serializer = ZoneSerializer(zones, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)

    def post(self, request):
        serializer = ZoneSerializer(data=request.data)
        if not serializer.is_valid():
            raise AppException(detail="Validation error", code="VALIDATION_ERROR", status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, details=serializer.errors)
        zone = serializer.save()
        return Response(ZoneSerializer(zone).data, status=status.HTTP_201_CREATED)

class ZoneDetailView(APIView):
    def get_permissions(self):
        if self.request.method in ['PATCH', 'PUT', 'DELETE']:
            return [IsAdminRole()]
        return [permissions.IsAuthenticated()]

    def get(self, request, pk):
        zone = get_object_or_404(Zone.objects.prefetch_related('pincodes'), pk=pk)
        return Response(ZoneSerializer(zone).data, status=status.HTTP_200_OK)

    def patch(self, request, pk):
        zone = get_object_or_404(Zone, pk=pk)
        serializer = ZoneSerializer(zone, data=request.data, partial=True)
        if not serializer.is_valid():
            raise AppException(detail="Validation error", code="VALIDATION_ERROR", status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, details=serializer.errors)
        zone = serializer.save()
        return Response(ZoneSerializer(zone).data, status=status.HTTP_200_OK)

    def delete(self, request, pk):
        zone = get_object_or_404(Zone, pk=pk)
        zone.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

class ZonePincodesAddView(APIView):
    permission_classes = [IsAdminRole]

    def post(self, request, pk):
        zone = get_object_or_404(Zone, pk=pk)
        pincodes_list = request.data.get('pincodes', [])
        city = request.data.get('city', '')
        state_name = request.data.get('state', '')

        if not isinstance(pincodes_list, list) or not pincodes_list:
            raise AppException(detail="pincodes must be a non-empty list of strings", code="VALIDATION_ERROR", status_code=status.HTTP_422_UNPROCESSABLE_ENTITY)

        added = 0
        skipped = []
        for pin in pincodes_list:
            pin_str = str(pin).strip()
            if not pin_str:
                continue
            existing = Pincode.objects.filter(pincode=pin_str).first()
            if existing:
                existing.zone = zone
                if city:
                    existing.city = city
                if state_name:
                    existing.state = state_name
                existing.save()
                skipped.append(pin_str)
            else:
                Pincode.objects.create(
                    pincode=pin_str,
                    zone=zone,
                    city=city,
                    state=state_name
                )
                added += 1

        return Response({
            "added": added,
            "skipped": skipped
        }, status=status.HTTP_201_CREATED)

class ZonePincodeDeleteView(APIView):
    permission_classes = [IsAdminRole]

    def delete(self, request, pk, pincode):
        zone = get_object_or_404(Zone, pk=pk)
        pin_obj = Pincode.objects.filter(zone=zone, pincode=str(pincode).strip()).first()
        if not pin_obj:
            raise AppException(detail=f"Pincode {pincode} not found in zone", code="NOT_FOUND", status_code=status.HTTP_404_NOT_FOUND)
        pin_obj.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

class PincodeLookupView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pincode):
        pin_str = str(pincode).strip()
        pincode_obj = Pincode.objects.filter(pincode=pin_str).select_related('zone').first()
        if not pincode_obj or not pincode_obj.zone.is_active:
            raise AppException(
                detail=f"Pincode {pin_str} is not serviceable.",
                code="PINCODE_NOT_SERVICEABLE",
                status_code=status.HTTP_404_NOT_FOUND,
                details={"pincode": pin_str}
            )
        return Response({
            "pincode": pincode_obj.pincode,
            "city": pincode_obj.city,
            "state": pincode_obj.state,
            "zone": ZoneSerializer(pincode_obj.zone).data
        }, status=status.HTTP_200_OK)

class ZoneAdjacencyView(APIView):
    def get_permissions(self):
        if self.request.method in ['POST', 'DELETE']:
            return [IsAdminRole()]
        return [permissions.IsAuthenticated()]

    def get(self, request):
        adjacencies = ZoneAdjacency.objects.select_related('zone', 'adjacent_zone').all()
        return Response(ZoneAdjacencySerializer(adjacencies, many=True).data, status=status.HTTP_200_OK)

    def post(self, request):
        zone_id = request.data.get('zone_id')
        adjacent_zone_id = request.data.get('adjacent_zone_id')
        if not zone_id or not adjacent_zone_id:
            raise AppException(detail="zone_id and adjacent_zone_id are required", code="VALIDATION_ERROR", status_code=status.HTTP_422_UNPROCESSABLE_ENTITY)
        if zone_id == adjacent_zone_id:
            raise AppException(detail="A zone cannot be adjacent to itself", code="VALIDATION_ERROR", status_code=status.HTTP_422_UNPROCESSABLE_ENTITY)

        zone1 = get_object_or_404(Zone, pk=zone_id)
        zone2 = get_object_or_404(Zone, pk=adjacent_zone_id)

        adj1, _ = ZoneAdjacency.objects.get_or_create(zone=zone1, adjacent_zone=zone2)
        adj2, _ = ZoneAdjacency.objects.get_or_create(zone=zone2, adjacent_zone=zone1)

        return Response({
            "adjacency": ZoneAdjacencySerializer(adj1).data
        }, status=status.HTTP_201_CREATED)

    def delete(self, request):
        zone_id = request.data.get('zone_id')
        adjacent_zone_id = request.data.get('adjacent_zone_id')
        if not zone_id or not adjacent_zone_id:
            raise AppException(detail="zone_id and adjacent_zone_id are required", code="VALIDATION_ERROR", status_code=status.HTTP_422_UNPROCESSABLE_ENTITY)

        ZoneAdjacency.objects.filter(zone_id=zone_id, adjacent_zone_id=adjacent_zone_id).delete()
        ZoneAdjacency.objects.filter(zone_id=adjacent_zone_id, adjacent_zone_id=zone_id).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
