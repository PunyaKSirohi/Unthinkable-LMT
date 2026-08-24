from rest_framework import status, permissions
from rest_framework.views import APIView
from rest_framework.response import Response
from django.shortcuts import get_object_or_404
from django.db.models import Q
from apps.rate_cards.models import RateCard, InterZoneRate, CODSurchargeRule
from apps.rate_cards.serializers import RateCardSerializer, InterZoneRateSerializer, CODSurchargeRuleSerializer
from apps.users.views import IsAdminRole, AppException

class RateCardsCombinedListView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        zone_id = request.query_params.get('zone_id')
        order_type = request.query_params.get('order_type')

        intra_qs = RateCard.objects.select_related('zone').all()
        inter_qs = InterZoneRate.objects.select_related('origin_zone', 'destination_zone').all()

        if zone_id:
            intra_qs = intra_qs.filter(zone_id=zone_id)
            inter_qs = inter_qs.filter(Q(origin_zone_id=zone_id) | Q(destination_zone_id=zone_id))

        if order_type:
            intra_qs = intra_qs.filter(order_type=order_type)
            inter_qs = inter_qs.filter(order_type=order_type)

        return Response({
            "intra_zone_rates": RateCardSerializer(intra_qs, many=True).data,
            "inter_zone_rates": InterZoneRateSerializer(inter_qs, many=True).data
        }, status=status.HTTP_200_OK)

class RateCardIntraCreateView(APIView):
    permission_classes = [IsAdminRole]

    def post(self, request):
        serializer = RateCardSerializer(data=request.data)
        if not serializer.is_valid():
            raise AppException(detail="Validation error", code="VALIDATION_ERROR", status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, details=serializer.errors)
        rate_card = serializer.save()
        return Response(RateCardSerializer(rate_card).data, status=status.HTTP_201_CREATED)

class RateCardInterCreateView(APIView):
    permission_classes = [IsAdminRole]

    def post(self, request):
        serializer = InterZoneRateSerializer(data=request.data)
        if not serializer.is_valid():
            raise AppException(detail="Validation error", code="VALIDATION_ERROR", status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, details=serializer.errors)
        rate = serializer.save()
        return Response(InterZoneRateSerializer(rate).data, status=status.HTTP_201_CREATED)

class InterZoneRateMirrorView(APIView):
    permission_classes = [IsAdminRole]

    def post(self, request, pk):
        rate = get_object_or_404(InterZoneRate, pk=pk)
        # Reverse origin and destination
        mirrored_data = {
            'origin_zone': rate.destination_zone_id,
            'destination_zone': rate.origin_zone_id,
            'order_type': rate.order_type,
            'base_charge': rate.base_charge,
            'base_weight_kg': rate.base_weight_kg,
            'per_kg_rate': rate.per_kg_rate,
            'min_charge': rate.min_charge,
            'effective_from': rate.effective_from,
            'is_active': rate.is_active,
        }
        
        # Check if already exists for same effective_from
        existing = InterZoneRate.objects.filter(
            origin_zone_id=rate.destination_zone_id,
            destination_zone_id=rate.origin_zone_id,
            order_type=rate.order_type,
            effective_from=rate.effective_from
        ).first()

        if existing:
            serializer = InterZoneRateSerializer(existing, data=mirrored_data, partial=True)
        else:
            serializer = InterZoneRateSerializer(data=mirrored_data)

        if not serializer.is_valid():
            raise AppException(detail="Validation error", code="VALIDATION_ERROR", status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, details=serializer.errors)
        mirrored_rate = serializer.save()
        return Response(InterZoneRateSerializer(mirrored_rate).data, status=status.HTTP_201_CREATED)

class CODSurchargeRuleListCreateView(APIView):
    def get_permissions(self):
        if self.request.method == 'POST':
            return [IsAdminRole()]
        return [permissions.IsAuthenticated()]

    def get(self, request):
        rules = CODSurchargeRule.objects.all()
        return Response(CODSurchargeRuleSerializer(rules, many=True).data, status=status.HTTP_200_OK)

    def post(self, request):
        serializer = CODSurchargeRuleSerializer(data=request.data)
        if not serializer.is_valid():
            raise AppException(detail="Validation error", code="VALIDATION_ERROR", status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, details=serializer.errors)
        rule = serializer.save()
        return Response(CODSurchargeRuleSerializer(rule).data, status=status.HTTP_201_CREATED)

class CODSurchargeRuleDetailView(APIView):
    permission_classes = [IsAdminRole]

    def get(self, request, pk):
        rule = get_object_or_404(CODSurchargeRule, pk=pk)
        return Response(CODSurchargeRuleSerializer(rule).data, status=status.HTTP_200_OK)

    def patch(self, request, pk):
        rule = get_object_or_404(CODSurchargeRule, pk=pk)
        serializer = CODSurchargeRuleSerializer(rule, data=request.data, partial=True)
        if not serializer.is_valid():
            raise AppException(detail="Validation error", code="VALIDATION_ERROR", status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, details=serializer.errors)
        rule = serializer.save()
        return Response(CODSurchargeRuleSerializer(rule).data, status=status.HTTP_200_OK)

    def delete(self, request, pk):
        rule = get_object_or_404(CODSurchargeRule, pk=pk)
        rule.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
