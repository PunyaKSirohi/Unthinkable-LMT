export type Role = 'CUSTOMER' | 'AGENT' | 'ADMIN';

export type OrderType = 'B2B' | 'B2C';
export type PaymentType = 'PREPAID' | 'COD';

export type OrderStatus =
  | 'CREATED'
  | 'ASSIGNED'
  | 'PICKED_UP'
  | 'IN_TRANSIT'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'FAILED'
  | 'RESCHEDULED'
  | 'CANCELLED';

export type AvailabilityStatus = 'AVAILABLE' | 'BUSY' | 'OFFLINE';

export type FailureReasonCode =
  | 'CUSTOMER_UNAVAILABLE'
  | 'ADDRESS_NOT_FOUND'
  | 'CUSTOMER_REFUSED'
  | 'PACKAGE_DAMAGED'
  | 'COD_PAYMENT_ISSUE'
  | 'OTHER';

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: Role;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Zone {
  id: string;
  name: string;
  code: string;
  is_active: boolean;
  pincodes?: Pincode[];
  pincode_count?: number;
  created_at?: string;
  updated_at?: string;
}

export interface Pincode {
  id: string;
  pincode: string;
  zone: string | Zone;
  city?: string;
  state?: string;
}

export interface ZoneAdjacency {
  id: string;
  zone: string;
  zone_name?: string;
  zone_code?: string;
  adjacent_zone: string;
  adjacent_zone_name?: string;
  adjacent_zone_code?: string;
}

export interface RateCard {
  id: string;
  zone: string;
  zone_name?: string;
  zone_code?: string;
  order_type: OrderType;
  base_charge: string | number;
  base_weight_kg: string | number;
  per_kg_rate: string | number;
  min_charge: string | number;
  effective_from: string;
  is_active: boolean;
  created_at?: string;
}

export interface InterZoneRate {
  id: string;
  origin_zone: string;
  origin_zone_name?: string;
  origin_zone_code?: string;
  destination_zone: string;
  destination_zone_name?: string;
  destination_zone_code?: string;
  order_type: OrderType;
  base_charge: string | number;
  base_weight_kg: string | number;
  per_kg_rate: string | number;
  min_charge: string | number;
  effective_from: string;
  is_active: boolean;
  created_at?: string;
}

export interface CODSurchargeRule {
  id: string;
  order_type: OrderType;
  surcharge_type: 'FLAT' | 'PERCENT';
  surcharge_value: string | number;
  min_surcharge: string | number;
  effective_from: string;
  is_active: boolean;
  created_at?: string;
}

export interface AgentProfile {
  id: string;
  user_id: string;
  name: string;
  email: string;
  phone: string;
  role: Role;
  home_zone_id: string;
  home_zone_name: string;
  home_zone_code: string;
  current_lat?: number | string | null;
  current_lng?: number | string | null;
  location_updated_at?: string | null;
  availability_status: AvailabilityStatus;
  max_active_orders: number;
  active_order_count: number;
  is_active: boolean;
  created_at?: string;
}

export interface OrderStatusHistoryItem {
  id: string;
  from_status: OrderStatus | null;
  to_status: OrderStatus;
  changed_by_user?: string;
  changed_by_name?: string;
  actor_role: string;
  reason?: string | null;
  metadata?: Record<string, any> | null;
  created_at: string;
}

export interface RescheduleRequest {
  id: string;
  order: string;
  failed_attempt_status_history: string;
  requested_by_user: string;
  requested_by_name?: string;
  previous_scheduled_date: string;
  new_scheduled_date: string;
  previous_agent?: string | null;
  previous_agent_name?: string | null;
  new_agent?: string | null;
  new_agent_name?: string | null;
  created_at: string;
}

export interface Order {
  id: string;
  order_number: string;
  customer: User;
  created_by: User;
  order_type: OrderType;
  payment_type: PaymentType;
  pickup_address_line: string;
  pickup_pincode: string;
  pickup_zone: Zone;
  pickup_lat?: string | number | null;
  pickup_lng?: string | number | null;
  drop_address_line: string;
  drop_pincode: string;
  drop_zone: Zone;
  drop_lat?: string | number | null;
  drop_lng?: string | number | null;
  length_cm: number;
  breadth_cm: number;
  height_cm: number;
  actual_weight_kg: string | number;
  volumetric_weight_kg: string | number;
  chargeable_weight_kg: string | number;
  is_intra_zone: boolean;
  rate_card?: RateCard | null;
  inter_zone_rate?: InterZoneRate | null;
  cod_rule?: CODSurchargeRule | null;
  freight_charge: string | number;
  cod_surcharge: string | number;
  total_charge: string | number;
  status: OrderStatus;
  assigned_agent?: User | null;
  assigned_agent_profile?: AgentProfile | null;
  assignment_type?: 'MANUAL' | 'AUTO' | null;
  scheduled_delivery_date?: string | null;
  delivered_at?: string | null;
  cancelled_at?: string | null;
  status_history?: OrderStatusHistoryItem[];
  reschedule_requests?: RescheduleRequest[];
  created_at: string;
  updated_at: string;
}

export interface QuoteBreakdown {
  order_type: OrderType;
  payment_type: PaymentType;
  pickup_pincode: string;
  pickup_zone_id: string;
  pickup_zone_name: string;
  drop_pincode: string;
  drop_zone_id: string;
  drop_zone_name: string;
  is_intra_zone: boolean;
  dimensions_cm: { length: number; breadth: number; height: number };
  actual_weight_kg: number;
  volumetric_weight_kg: number;
  chargeable_weight_kg: number;
  rate_card_id?: string | null;
  inter_zone_rate_id?: string | null;
  cod_rule_id?: string | null;
  pricing_components: {
    base_charge: number;
    base_weight_kg: number;
    per_kg_rate: number;
    min_charge: number;
    extra_weight_kg: number;
    extra_units: number;
  };
  freight_charge: number;
  cod_surcharge: number;
  total_charge: number;
}

export interface QuoteResponse {
  quote_token: string;
  breakdown: QuoteBreakdown;
  expires_in_seconds: number;
}

export interface TrackingResponse {
  order_number: string;
  current_status: OrderStatus;
  timeline: OrderStatusHistoryItem[];
}

export interface PaginatedResponse<T> {
  count?: number;
  next?: string | null;
  previous?: string | null;
  results?: T[];
  orders?: T[];
  items?: T[];
  page?: number;
  limit?: number;
  total?: number;
  totalPages?: number;
  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface ApiError {
  error: {
    code: string;
    message: string;
    details?: Record<string, any>;
  };
  status?: number;
}