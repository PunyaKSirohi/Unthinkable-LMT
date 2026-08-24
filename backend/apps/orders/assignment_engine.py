import math
from django.db import transaction
from django.utils import timezone
from apps.users.models import User
from apps.agents.models import AgentProfile, AvailabilityStatus
from apps.zones.models import Zone, ZoneAdjacency
from apps.users.views import AppException

def haversine_km(lat1, lon1, lat2, lon2):
    if lat1 is None or lon1 is None or lat2 is None or lon2 is None:
        return float('inf')
    try:
        lat1, lon1, lat2, lon2 = map(float, [lat1, lon1, lat2, lon2])
        R = 6371.0  # Earth radius in kilometers
        dlat = math.radians(lat2 - lat1)
        dlon = math.radians(lon2 - lon1)
        a = math.sin(dlat / 2)**2 + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlon / 2)**2
        c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
        return R * c
    except (ValueError, TypeError):
        return float('inf')

class AssignmentEngine:
    @classmethod
    def get_candidate_pool(cls, pickup_zone):
        """
        Retrieves candidates following the 3-tier fallback strategy:
        Tier 1: Home zone
        Tier 2: Adjacent zones
        Tier 3: System-wide
        Returns (candidate_profiles, tier_number)
        """
        base_qs = AgentProfile.objects.select_related('user', 'home_zone').filter(
            user__is_active=True,
            user__role=User.Role.AGENT,
            availability_status=AvailabilityStatus.AVAILABLE
        )

        # Capacity filter: active orders < max_active_orders
        all_available = [
            prof for prof in base_qs
            if prof.get_active_orders_count() < prof.max_active_orders
        ]

        if not all_available:
            return [], None

        # Tier 1: Home Zone
        tier1_candidates = [p for p in all_available if p.home_zone_id == pickup_zone.id]
        if tier1_candidates:
            return tier1_candidates, 1

        # Tier 2: Adjacent Zones
        adjacent_zone_ids = list(ZoneAdjacency.objects.filter(zone=pickup_zone).values_list('adjacent_zone_id', flat=True))
        tier2_candidates = [p for p in all_available if p.home_zone_id in adjacent_zone_ids]
        if tier2_candidates:
            return tier2_candidates, 2

        # Tier 3: System-wide available
        return all_available, 3

    @classmethod
    def rank_candidates(cls, candidates, pickup_lat, pickup_lng):
        """
        Ranks candidate profiles by:
        1. Haversine distance from current_lat/lng to pickup_lat/lng (known location first, null last)
        2. Fewer current active orders (load balancing)
        3. Longest idle since last updated_at (fair cycling)
        """
        def ranking_key(prof):
            dist = haversine_km(prof.current_lat, prof.current_lng, pickup_lat, pickup_lng)
            active_count = prof.get_active_orders_count()
            # prof.updated_at timestamp for tie-break
            updated_ts = prof.updated_at.timestamp() if prof.updated_at else 0
            return (dist, active_count, updated_ts)

        return sorted(candidates, key=ranking_key)

    @classmethod
    @transaction.atomic
    def auto_assign_order(cls, order):
        """
        Attempts to automatically assign an order to the best eligible agent.
        Uses select_for_update() on the agent profile to guarantee concurrency safety.
        Returns the assigned User (agent) or None if no candidate exists.
        """
        candidates, tier = cls.get_candidate_pool(order.pickup_zone)
        if not candidates:
            return None, None

        ranked = cls.rank_candidates(candidates, order.pickup_lat, order.pickup_lng)
        
        # Pick top candidate and lock atomically
        for candidate in ranked:
            locked_profile = AgentProfile.objects.select_for_update().filter(id=candidate.id).first()
            if locked_profile and locked_profile.availability_status == AvailabilityStatus.AVAILABLE:
                if locked_profile.get_active_orders_count() < locked_profile.max_active_orders:
                    # Assign candidate
                    order.assigned_agent = locked_profile.user
                    order.assignment_type = 'AUTO'
                    order.save(update_fields=['assigned_agent', 'assignment_type', 'updated_at'])
                    locked_profile.sync_availability_status()
                    return locked_profile.user, tier

        return None, None

    @classmethod
    @transaction.atomic
    def manual_assign_order(cls, order, agent_user_id, force=False):
        """
        Manually assigns an order to an explicit agent.
        Validates active status and capacity (unless force=True).
        """
        agent_user = User.objects.filter(id=agent_user_id, role=User.Role.AGENT, is_active=True).first()
        if not agent_user:
            raise AppException(
                detail="Selected user is not an active delivery agent.",
                code="VALIDATION_ERROR",
                status_code=422
            )

        locked_profile = AgentProfile.objects.select_for_update().filter(user=agent_user).first()
        if not locked_profile:
            raise AppException(detail="Agent profile not found.", code="NOT_FOUND", status_code=404)

        active_count = locked_profile.get_active_orders_count()
        if active_count >= locked_profile.max_active_orders and not force:
            raise AppException(
                detail=f"Agent {agent_user.name} is at maximum capacity ({active_count}/{locked_profile.max_active_orders} orders). Use force=true to override.",
                code="AGENT_AT_CAPACITY",
                status_code=422,
                details={"active_orders": active_count, "max_active_orders": locked_profile.max_active_orders}
            )

        order.assigned_agent = agent_user
        order.assignment_type = 'MANUAL'
        order.save(update_fields=['assigned_agent', 'assignment_type', 'updated_at'])
        locked_profile.sync_availability_status()

        return agent_user
