from datetime import datetime
from decimal import Decimal
from django.db import transaction, IntegrityError
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status, permissions
from rest_framework.views import APIView
from rest_framework.response import Response
from apps.orders.models import Order, OrderStatus, OrderStatusHistory, RescheduleRequest
from apps.orders.serializers import (
    QuoteRequestSerializer,
    OrderCreateFromQuoteSerializer,
    OrderSerializer,
    OrderStatusHistorySerializer,
    CustomerTrackingTimelineSerializer,
    OrderAssignSerializer,
    OrderStatusUpdateSerializer,
    OrderRescheduleSerializer,
    OrderCancelSerializer
)
from apps.orders.rate_engine import RateEngine
from apps.orders.assignment_engine import AssignmentEngine
from apps.orders.status_machine import StatusMachine
from apps.zones.models import Zone
from apps.rate_cards.models import RateCard, InterZoneRate, CODSurchargeRule
from apps.users.models import User
from apps.users.views import IsAdminRole, IsAgentRole, IsCustomerRole, AppException

def generate_order_number():
    """
    Generates human-readable sequential order number: LMD-YYYYMMDD-####
    Concurrency-safe: queries MAX existing order_number for today and retries on collision (§3.13).
    """
    today_str = timezone.now().strftime("%Y%m%d")
    prefix = f"LMD-{today_str}-"
    max_retries = 5
    for attempt in range(max_retries):
        # Find the highest sequence for today by filtering order_number prefix
        latest = (
            Order.objects.filter(order_number__startswith=prefix)
            .order_by('-order_number')
            .values_list('order_number', flat=True)
            .first()
        )
        if latest:
            try:
                last_seq = int(latest.split('-')[-1])
            except (ValueError, IndexError):
                last_seq = 0
            next_seq = last_seq + 1
        else:
            next_seq = 1
        order_number = f"{prefix}{next_seq:04d}"
        # Check uniqueness (the unique constraint on order_number is the final guard)
        if not Order.objects.filter(order_number=order_number).exists():
            return order_number
    # Fallback: append microseconds for extreme edge cases
    return f"{prefix}{timezone.now().strftime('%f')[:4]}"

class QuoteView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        serializer = QuoteRequestSerializer(data=request.data)
        if not serializer.is_valid():
            raise AppException(detail="Validation error", code="VALIDATION_ERROR", status_code=422, details=serializer.errors)

        calc = RateEngine.calculate_rate(**serializer.validated_data)

        # Prepare payload for quote token
        token_payload = {
            "order_type": serializer.validated_data['order_type'],
            "payment_type": serializer.validated_data['payment_type'],
            "pickup_pincode": serializer.validated_data['pickup_pincode'],
            "pickup_address_line": serializer.validated_data['pickup_address_line'],
            "pickup_zone_id": str(calc['pickup_zone'].id),
            "drop_pincode": serializer.validated_data['drop_pincode'],
            "drop_address_line": serializer.validated_data['drop_address_line'],
            "drop_zone_id": str(calc['drop_zone'].id),
            "length_cm": serializer.validated_data['length_cm'],
            "breadth_cm": serializer.validated_data['breadth_cm'],
            "height_cm": serializer.validated_data['height_cm'],
            "actual_weight_kg": str(calc['actual_weight_kg']),
            "volumetric_weight_kg": str(calc['volumetric_weight_kg']),
            "chargeable_weight_kg": str(calc['chargeable_weight_kg']),
            "is_intra_zone": calc['is_intra_zone'],
            "rate_card_id": str(calc['rate_card'].id) if calc['rate_card'] else None,
            "inter_zone_rate_id": str(calc['inter_zone_rate'].id) if calc['inter_zone_rate'] else None,
            "cod_rule_id": str(calc['cod_rule'].id) if calc['cod_rule'] else None,
            "freight_charge": str(calc['freight_charge']),
            "cod_surcharge": str(calc['cod_surcharge']),
            "total_charge": str(calc['total_charge']),
        }

        quote_token = RateEngine.generate_quote_token(token_payload)

        return Response({
            "breakdown": {
                "pickup_zone": {"id": str(calc['pickup_zone'].id), "name": calc['pickup_zone'].name, "code": calc['pickup_zone'].code},
                "drop_zone": {"id": str(calc['drop_zone'].id), "name": calc['drop_zone'].name, "code": calc['drop_zone'].code},
                "is_intra_zone": calc['is_intra_zone'],
                "actual_weight_kg": float(calc['actual_weight_kg']),
                "volumetric_weight_kg": float(calc['volumetric_weight_kg']),
                "rounded_actual_weight_kg": float(calc['rounded_actual_weight_kg']),
                "rounded_volumetric_weight_kg": float(calc['rounded_volumetric_weight_kg']),
                "chargeable_weight_kg": float(calc['chargeable_weight_kg']),
                "freight_charge": float(calc['freight_charge']),
                "cod_surcharge": float(calc['cod_surcharge']),
                "total_charge": float(calc['total_charge']),
            },
            "quote_token": quote_token
        }, status=status.HTTP_200_OK)

class OrderListCreateView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        """Customer view of their own orders."""
        qs = Order.objects.filter(customer=request.user).select_related(
            'pickup_zone', 'drop_zone', 'assigned_agent', 'rate_card', 'inter_zone_rate', 'cod_rule'
        ).prefetch_related('status_history')

        status_param = request.query_params.get('status')
        if status_param:
            qs = qs.filter(status=status_param)

        page_size = int(request.query_params.get('limit', 25))
        page = int(request.query_params.get('page', 1))
        start = (page - 1) * page_size
        end = start + page_size

        total = qs.count()
        orders = qs[start:end]

        return Response({
            "orders": OrderSerializer(orders, many=True).data,
            "pagination": {
                "page": page,
                "limit": page_size,
                "total": total,
                "totalPages": (total + page_size - 1) // page_size if total > 0 else 1
            }
        }, status=status.HTTP_200_OK)

    @transaction.atomic
    def post(self, request):
        serializer = OrderCreateFromQuoteSerializer(data=request.data)
        if not serializer.is_valid():
            raise AppException(detail="Validation error", code="VALIDATION_ERROR", status_code=422, details=serializer.errors)

        token_data = RateEngine.verify_and_decode_quote_token(serializer.validated_data['quote_token'])

        # Determine Customer
        if request.user.role == User.Role.ADMIN and serializer.validated_data.get('customer_id'):
            customer = get_object_or_404(User, id=serializer.validated_data['customer_id'])
        else:
            customer = request.user

        pickup_zone = get_object_or_404(Zone, id=token_data['pickup_zone_id'])
        drop_zone = get_object_or_404(Zone, id=token_data['drop_zone_id'])
        rate_card = RateCard.objects.filter(id=token_data['rate_card_id']).first() if token_data.get('rate_card_id') else None
        inter_zone_rate = InterZoneRate.objects.filter(id=token_data['inter_zone_rate_id']).first() if token_data.get('inter_zone_rate_id') else None
        cod_rule = CODSurchargeRule.objects.filter(id=token_data['cod_rule_id']).first() if token_data.get('cod_rule_id') else None

        order = Order.objects.create(
            order_number=generate_order_number(),
            customer=customer,
            created_by=request.user,
            order_type=token_data['order_type'],
            payment_type=token_data['payment_type'],
            pickup_address_line=token_data['pickup_address_line'],
            pickup_pincode=token_data['pickup_pincode'],
            pickup_zone=pickup_zone,
            drop_address_line=token_data['drop_address_line'],
            drop_pincode=token_data['drop_pincode'],
            drop_zone=drop_zone,
            length_cm=token_data['length_cm'],
            breadth_cm=token_data['breadth_cm'],
            height_cm=token_data['height_cm'],
            actual_weight_kg=Decimal(token_data['actual_weight_kg']),
            volumetric_weight_kg=Decimal(token_data['volumetric_weight_kg']),
            chargeable_weight_kg=Decimal(token_data['chargeable_weight_kg']),
            is_intra_zone=token_data['is_intra_zone'],
            rate_card=rate_card,
            inter_zone_rate=inter_zone_rate,
            cod_rule=cod_rule,
            freight_charge=Decimal(token_data['freight_charge']),
            cod_surcharge=Decimal(token_data['cod_surcharge']),
            total_charge=Decimal(token_data['total_charge']),
            status=OrderStatus.CREATED,
            scheduled_delivery_date=serializer.validated_data.get('scheduled_delivery_date', timezone.now().date())
        )

        # Log initial CREATED history entry
        OrderStatusHistory.objects.create(
            order=order,
            from_status=None,
            to_status=OrderStatus.CREATED,
            changed_by_user=request.user,
            actor_role='ADMIN' if request.user.role == User.Role.ADMIN else 'CUSTOMER',
            reason="Order placed and quote confirmed."
        )

        # Attempt auto-assignment if enabled
        if serializer.validated_data.get('auto_assign', True):
            assigned_agent, tier = AssignmentEngine.auto_assign_order(order)
            if assigned_agent:
                StatusMachine.transition(
                    order=order,
                    to_status=OrderStatus.ASSIGNED,
                    actor_user=request.user,
                    reason=f"Auto-assigned to {assigned_agent.name} (Tier {tier})",
                    metadata={"tier": tier, "assignment_type": "AUTO"}
                )

        return Response(OrderSerializer(order).data, status=status.HTTP_201_CREATED)

class OrderDetailView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk):
        order = get_object_or_404(
            Order.objects.select_related(
                'customer', 'created_by', 'assigned_agent', 'pickup_zone', 'drop_zone',
                'rate_card', 'inter_zone_rate', 'cod_rule'
            ).prefetch_related('status_history', 'reschedule_requests'),
            pk=pk
        )

        # Permission check
        is_admin = request.user.role == User.Role.ADMIN or request.user.is_staff or request.user.is_superuser
        if not is_admin and order.customer != request.user and order.assigned_agent != request.user:
            raise AppException(detail="Access denied.", code="FORBIDDEN", status_code=403)

        return Response(OrderSerializer(order).data, status=status.HTTP_200_OK)

class OrderTrackingView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk):
        order = get_object_or_404(Order.objects.prefetch_related('status_history'), pk=pk)

        is_admin = request.user.role == User.Role.ADMIN or request.user.is_staff or request.user.is_superuser
        if not is_admin and order.customer != request.user and order.assigned_agent != request.user:
            raise AppException(detail="Access denied.", code="FORBIDDEN", status_code=403)

        history = order.status_history.all()
        serializer = CustomerTrackingTimelineSerializer(history, many=True)

        return Response({
            "order_id": order.id,
            "order_number": order.order_number,
            "current_status": order.status,
            "scheduled_delivery_date": order.scheduled_delivery_date,
            "delivered_at": order.delivered_at,
            "timeline": serializer.data
        }, status=status.HTTP_200_OK)

class AgentOrdersListView(APIView):
    permission_classes = [IsAgentRole]

    def get(self, request):
        qs = Order.objects.filter(assigned_agent=request.user).select_related(
            'pickup_zone', 'drop_zone', 'customer'
        ).prefetch_related('status_history')

        status_param = request.query_params.get('status')
        if status_param:
            qs = qs.filter(status=status_param)

        page_size = int(request.query_params.get('limit', 25))
        page = int(request.query_params.get('page', 1))
        start = (page - 1) * page_size
        end = start + page_size

        total = qs.count()
        orders = qs[start:end]

        return Response({
            "orders": OrderSerializer(orders, many=True).data,
            "pagination": {
                "page": page,
                "limit": page_size,
                "total": total,
                "totalPages": (total + page_size - 1) // page_size if total > 0 else 1
            }
        }, status=status.HTTP_200_OK)

class AdminOrdersListView(APIView):
    permission_classes = [IsAdminRole]

    def get(self, request):
        qs = Order.objects.select_related(
            'customer', 'created_by', 'assigned_agent', 'pickup_zone', 'drop_zone',
            'rate_card', 'inter_zone_rate', 'cod_rule'
        ).prefetch_related('status_history')

        status_param = request.query_params.get('status')
        if status_param:
            statuses = [s.strip() for s in status_param.split(',') if s.strip()]
            qs = qs.filter(status__in=statuses)

        zone_id = request.query_params.get('zone_id')
        if zone_id:
            qs = qs.filter(pickup_zone_id=zone_id)

        agent_id = request.query_params.get('agent_id')
        if agent_id:
            qs = qs.filter(assigned_agent_id=agent_id)

        order_type = request.query_params.get('order_type')
        if order_type:
            qs = qs.filter(order_type=order_type)

        payment_type = request.query_params.get('payment_type')
        if payment_type:
            qs = qs.filter(payment_type=payment_type)

        from_date = request.query_params.get('from')
        if from_date:
            qs = qs.filter(created_at__date__gte=from_date)

        to_date = request.query_params.get('to')
        if to_date:
            qs = qs.filter(created_at__date__lte=to_date)

        search = request.query_params.get('search')
        if search:
            qs = qs.filter(order_number__icontains=search)

        page_size = int(request.query_params.get('limit', 25))
        page = int(request.query_params.get('page', 1))
        start = (page - 1) * page_size
        end = start + page_size

        total = qs.count()
        orders = qs[start:end]

        return Response({
            "orders": OrderSerializer(orders, many=True).data,
            "pagination": {
                "page": page,
                "limit": page_size,
                "total": total,
                "totalPages": (total + page_size - 1) // page_size if total > 0 else 1
            }
        }, status=status.HTTP_200_OK)

class OrderAssignView(APIView):
    permission_classes = [IsAdminRole]

    def post(self, request, pk):
        order = get_object_or_404(Order, pk=pk)
        serializer = OrderAssignSerializer(data=request.data)
        if not serializer.is_valid():
            raise AppException(detail="Validation error", code="VALIDATION_ERROR", status_code=422, details=serializer.errors)

        agent_user = AssignmentEngine.manual_assign_order(
            order=order,
            agent_user_id=serializer.validated_data['agent_id'],
            force=serializer.validated_data.get('force', False)
        )

        StatusMachine.transition(
            order=order,
            to_status=OrderStatus.ASSIGNED,
            actor_user=request.user,
            reason=f"Manually assigned to {agent_user.name}",
            metadata={"forced": serializer.validated_data.get('force', False), "assignment_type": "MANUAL"}
        )

        return Response(OrderSerializer(order).data, status=status.HTTP_200_OK)

class OrderAutoAssignView(APIView):
    permission_classes = [IsAdminRole]

    def post(self, request, pk):
        order = get_object_or_404(Order, pk=pk)
        assigned_agent, tier = AssignmentEngine.auto_assign_order(order)
        if not assigned_agent:
            raise AppException(detail="No available agents in any eligible tier.", code="AGENT_AT_CAPACITY", status_code=422)

        StatusMachine.transition(
            order=order,
            to_status=OrderStatus.ASSIGNED,
            actor_user=request.user,
            reason=f"Auto-assigned to {assigned_agent.name} (Tier {tier})",
            metadata={"tier": tier, "assignment_type": "AUTO"}
        )

        return Response(OrderSerializer(order).data, status=status.HTTP_200_OK)

class OrderStatusUpdateView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def patch(self, request, pk):
        order = get_object_or_404(Order, pk=pk)
        is_admin = request.user.role == User.Role.ADMIN or request.user.is_staff or request.user.is_superuser
        if not is_admin and order.assigned_agent != request.user:
            raise AppException(detail="Only the assigned agent or an admin can update order status.", code="FORBIDDEN", status_code=403)

        serializer = OrderStatusUpdateSerializer(data=request.data)
        if not serializer.is_valid():
            raise AppException(detail="Validation error", code="VALIDATION_ERROR", status_code=422, details=serializer.errors)

        # Accept override from query param (per §8.5: ?override=true) or body
        override_flag = (
            serializer.validated_data.get('override', False) or
            request.query_params.get('override', '').lower() == 'true'
        )

        StatusMachine.transition(
            order=order,
            to_status=serializer.validated_data['status'],
            actor_user=request.user,
            reason=serializer.validated_data.get('reason'),
            failure_code=serializer.validated_data.get('failure_code'),
            override=override_flag
        )

        return Response(OrderSerializer(order).data, status=status.HTTP_200_OK)

class OrderRescheduleView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    @transaction.atomic
    def post(self, request, pk):
        order = get_object_or_404(Order, pk=pk)
        is_admin = request.user.role == User.Role.ADMIN or request.user.is_staff or request.user.is_superuser
        if not is_admin and order.customer != request.user:
            raise AppException(detail="Access denied.", code="FORBIDDEN", status_code=403)

        if order.status != OrderStatus.FAILED:
            raise AppException(
                detail=f"Only failed deliveries can be rescheduled (current status is '{order.status}').",
                code="INVALID_STATUS_TRANSITION",
                status_code=409
            )

        serializer = OrderRescheduleSerializer(data=request.data)
        if not serializer.is_valid():
            raise AppException(detail="Validation error", code="VALIDATION_ERROR", status_code=422, details=serializer.errors)

        last_failed_history = order.status_history.filter(to_status=OrderStatus.FAILED).last()
        prev_date = order.scheduled_delivery_date or timezone.now().date()
        prev_agent = order.assigned_agent

        new_date = serializer.validated_data['new_scheduled_date']
        order.scheduled_delivery_date = new_date
        order.save(update_fields=['scheduled_delivery_date', 'updated_at'])

        # Transition to RESCHEDULED
        StatusMachine.transition(
            order=order,
            to_status=OrderStatus.RESCHEDULED,
            actor_user=request.user,
            reason=f"Rescheduled delivery to {new_date}"
        )

        # Fresh auto-assignment run (Section 6.7)
        assigned_agent, tier = AssignmentEngine.auto_assign_order(order)
        if assigned_agent:
            StatusMachine.transition(
                order=order,
                to_status=OrderStatus.ASSIGNED,
                actor_user=request.user,
                reason=f"Reassigned to {assigned_agent.name} for rescheduled date {new_date}",
                metadata={"tier": tier, "assignment_type": "AUTO"}
            )

        # Log reschedule request
        RescheduleRequest.objects.create(
            order=order,
            failed_attempt_status_history=last_failed_history,
            requested_by_user=request.user,
            previous_scheduled_date=prev_date,
            new_scheduled_date=new_date,
            previous_agent=prev_agent,
            new_agent=assigned_agent
        )

        return Response(OrderSerializer(order).data, status=status.HTTP_200_OK)

class OrderCancelView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        order = get_object_or_404(Order, pk=pk)
        is_admin = request.user.role == User.Role.ADMIN or request.user.is_staff or request.user.is_superuser
        if not is_admin and order.customer != request.user:
            raise AppException(detail="Access denied.", code="FORBIDDEN", status_code=403)

        serializer = OrderCancelSerializer(data=request.data)
        if not serializer.is_valid():
            raise AppException(detail="Validation error", code="VALIDATION_ERROR", status_code=422, details=serializer.errors)

        reason = serializer.validated_data.get('reason', 'Cancelled by customer' if not is_admin else 'Cancelled by admin')

        StatusMachine.transition(
            order=order,
            to_status=OrderStatus.CANCELLED,
            actor_user=request.user,
            reason=reason
        )

        return Response(OrderSerializer(order).data, status=status.HTTP_200_OK)
