import type {
  User, Zone, Pincode, ZoneAdjacency, RateCard, InterZoneRate,
  CODSurchargeRule, AgentProfile, Order, QuoteResponse, TrackingResponse,
  PaginatedResponse, OrderStatus, FailureReasonCode, AvailabilityStatus, ApiError
} from './types';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000/api';

class ApiClient {
  private accessToken: string | null = null;
  private refreshToken: string | null = null;
  private refreshPromise: Promise<boolean> | null = null;

  constructor() {
    this.accessToken = localStorage.getItem('lmd_access_token');
    this.refreshToken = localStorage.getItem('lmd_refresh_token');
  }

  public setTokens(access: string, refresh?: string) {
    this.accessToken = access;
    localStorage.setItem('lmd_access_token', access);
    if (refresh) {
      this.refreshToken = refresh;
      localStorage.setItem('lmd_refresh_token', refresh);
    }
  }

  public clearTokens() {
    this.accessToken = null;
    this.refreshToken = null;
    localStorage.removeItem('lmd_access_token');
    localStorage.removeItem('lmd_refresh_token');
    localStorage.removeItem('lmd_user');
  }

  public getAccessToken(): string | null {
    return this.accessToken;
  }

  private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const url = `${API_BASE}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string> || {}),
    };

    if (this.accessToken) {
      headers['Authorization'] = `Bearer ${this.accessToken}`;
    }

    let response = await fetch(url, { ...options, headers, credentials: 'include' });

    if (response.status === 401 && this.refreshToken && !endpoint.includes('/auth/')) {
      const refreshed = await this.tryRefreshToken();
      if (refreshed) {
        headers['Authorization'] = `Bearer ${this.accessToken}`;
        response = await fetch(url, { ...options, headers, credentials: 'include' });
      }
    }

    if (response.status === 204) return {} as T;

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const err: ApiError = {
        error: data?.error || {
          code: 'REQUEST_FAILED',
          message: data?.detail || response.statusText || 'An unexpected error occurred.',
          details: data
        },
        status: response.status
      };
      throw err;
    }

    return data as T;
  }

  private async tryRefreshToken(): Promise<boolean> {
    if (this.refreshPromise) return this.refreshPromise;

    this.refreshPromise = (async () => {
      try {
        const res = await fetch(`${API_BASE}/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken: this.refreshToken }),
          credentials: 'include',
        });
        
        if (res.ok) {
          const data = await res.json();
          if (data.accessToken) {
            this.setTokens(data.accessToken, data.refreshToken || this.refreshToken || undefined);
            return true;
          }
        }
      } catch {
        // Network error
      } finally {
        this.refreshPromise = null;
      }
      
      this.clearTokens();
      return false;
    })();

    return this.refreshPromise;
  }

  // Auth
  public async register(body: { name: string; email: string; password: string; phone: string }): Promise<{ user: User }> {
    return this.request<{ user: User }>('/auth/register', { method: 'POST', body: JSON.stringify(body) });
  }

  public async login(body: { email: string; password: string }): Promise<{ accessToken: string; refreshToken: string; user: User }> {
    const res = await this.request<{ accessToken: string; refreshToken: string; user: User }>('/auth/login', { method: 'POST', body: JSON.stringify(body) });
    this.setTokens(res.accessToken, res.refreshToken);
    localStorage.setItem('lmd_user', JSON.stringify(res.user));
    return res;
  }

  public async logout(): Promise<void> {
    try {
      await this.request('/auth/logout', { method: 'POST', body: JSON.stringify({ refreshToken: this.refreshToken }) });
    } finally {
      this.clearTokens();
    }
  }

  public async getMe(): Promise<{ user: User }> {
    return this.request<{ user: User }>('/auth/me');
  }

  // Zones
  public async getZones(): Promise<Zone[]> { return this.request<Zone[]>('/zones/'); }
  public async createZone(body: { name: string; code: string }): Promise<Zone> {
    return this.request<Zone>('/zones/', { method: 'POST', body: JSON.stringify(body) });
  }
  public async updateZone(id: string, body: Partial<{ name: string; code: string; is_active: boolean }>): Promise<Zone> {
    return this.request<Zone>(`/zones/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
  }
  public async lookupPincode(pincode: string): Promise<Pincode> { return this.request<Pincode>(`/zones/pincode/${pincode}`); }
  public async addZonePincodes(zoneId: string, body: { pincodes: string[]; city?: string; state?: string }): Promise<{ added: number; skipped: string[]; pincodes: Pincode[] }> {
    return this.request<{ added: number; skipped: string[]; pincodes: Pincode[] }>(`/zones/${zoneId}/pincodes`, { method: 'POST', body: JSON.stringify(body) });
  }
  public async deleteZonePincode(zoneId: string, pincode: string): Promise<void> {
    return this.request<void>(`/zones/${zoneId}/pincodes/${pincode}`, { method: 'DELETE' });
  }
  public async getZoneAdjacencies(): Promise<ZoneAdjacency[]> { return this.request<ZoneAdjacency[]>('/zones/adjacency'); }
  public async createZoneAdjacency(body: { zone_id: string; adjacent_zone_id: string }): Promise<ZoneAdjacency> {
    return this.request<ZoneAdjacency>('/zones/adjacency', { method: 'POST', body: JSON.stringify(body) });
  }

  // Rates & COD
  public async getRateCards(params?: { zone_id?: string; order_type?: string }): Promise<{ intra_zone_rates: RateCard[]; inter_zone_rates: InterZoneRate[] }> {
    const query = new URLSearchParams();
    if (params?.zone_id) query.append('zone_id', params.zone_id);
    if (params?.order_type) query.append('order_type', params.order_type);
    const qs = query.toString() ? `?${query.toString()}` : '';
    return this.request<{ intra_zone_rates: RateCard[]; inter_zone_rates: InterZoneRate[] }>(`/rate-cards${qs}`);
  }
  public async createIntraZoneRate(body: { zone_id: string; order_type: 'B2B' | 'B2C'; base_charge: number; base_weight_kg: number; per_kg_rate: number; min_charge: number; effective_from?: string }): Promise<RateCard> {
    return this.request<RateCard>('/rate-cards/intra-zone', { method: 'POST', body: JSON.stringify(body) });
  }
  public async createInterZoneRate(body: { origin_zone_id: string; destination_zone_id: string; order_type: 'B2B' | 'B2C'; base_charge: number; base_weight_kg: number; per_kg_rate: number; min_charge: number; effective_from?: string }): Promise<InterZoneRate> {
    return this.request<InterZoneRate>('/rate-cards/inter-zone', { method: 'POST', body: JSON.stringify(body) });
  }
  public async mirrorInterZoneRate(id: string): Promise<InterZoneRate> {
    return this.request<InterZoneRate>(`/rate-cards/inter-zone/${id}/mirror`, { method: 'POST' });
  }
  public async getCODRules(): Promise<CODSurchargeRule[]> { return this.request<CODSurchargeRule[]>('/cod-rules'); }
  public async createCODRule(body: { order_type: 'B2B' | 'B2C'; surcharge_type: 'FLAT' | 'PERCENT'; surcharge_value: number; min_surcharge: number; effective_from?: string }): Promise<CODSurchargeRule> {
    return this.request<CODSurchargeRule>('/cod-rules', { method: 'POST', body: JSON.stringify(body) });
  }

  // Agents
  public async getAgents(params?: { zone_id?: string; availability?: string }): Promise<AgentProfile[]> {
    const query = new URLSearchParams();
    if (params?.zone_id) query.append('zone_id', params.zone_id);
    if (params?.availability) query.append('availability', params.availability);
    const qs = query.toString() ? `?${query.toString()}` : '';
    return this.request<AgentProfile[]>(`/agents/${qs}`);
  }
  public async createAgent(body: { name: string; email: string; phone: string; password?: string; home_zone_id: string; max_active_orders?: number }): Promise<AgentProfile> {
    return this.request<AgentProfile>('/agents/', { method: 'POST', body: JSON.stringify(body) });
  }
  public async getAgentMeProfile(): Promise<AgentProfile> { return this.request<AgentProfile>('/agents/me/profile'); }
  public async updateAgentAvailability(id: string, availability_status: AvailabilityStatus): Promise<AgentProfile> {
    return this.request<AgentProfile>(`/agents/${id}/availability`, { method: 'PATCH', body: JSON.stringify({ availability_status }) });
  }
  public async updateAgentLocation(id: string, lat: number, lng: number): Promise<{ message: string; lat: number; lng: number }> {
    return this.request<{ message: string; lat: number; lng: number }>(`/agents/${id}/location`, { method: 'PATCH', body: JSON.stringify({ lat, lng }) });
  }
  public async updateAgent(id: string, body: Partial<{ home_zone_id: string; max_active_orders: number; is_active: boolean }>): Promise<AgentProfile> {
    return this.request<AgentProfile>(`/agents/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
  }

  // Orders
  public async quoteOrder(body: { order_type: 'B2B' | 'B2C'; payment_type: 'PREPAID' | 'COD'; pickup_pincode: string; pickup_address_line: string; drop_pincode: string; drop_address_line: string; length_cm: number; breadth_cm: number; height_cm: number; actual_weight_kg: number }): Promise<QuoteResponse> {
    return this.request<QuoteResponse>('/orders/quote', { method: 'POST', body: JSON.stringify(body) });
  }
  public async createOrder(body: { quote_token: string; customer_id?: string; scheduled_delivery_date?: string; auto_assign?: boolean }): Promise<Order> {
    return this.request<Order>('/orders/', { method: 'POST', body: JSON.stringify(body) });
  }
  public async getMyOrders(params?: { status?: string; page?: number; limit?: number }): Promise<PaginatedResponse<Order>> {
    const query = new URLSearchParams();
    if (params?.status) query.append('status', params.status);
    if (params?.page) query.append('page', String(params.page));
    if (params?.limit) query.append('limit', String(params.limit));
    const qs = query.toString() ? `?${query.toString()}` : '';
    return this.request<PaginatedResponse<Order>>(`/orders/${qs}`);
  }
  public async getAgentOrders(params?: { status?: string; page?: number; limit?: number }): Promise<PaginatedResponse<Order>> {
    const query = new URLSearchParams();
    if (params?.status) query.append('status', params.status);
    if (params?.page) query.append('page', String(params.page));
    if (params?.limit) query.append('limit', String(params.limit));
    const qs = query.toString() ? `?${query.toString()}` : '';
    return this.request<PaginatedResponse<Order>>(`/orders/agent/mine${qs}`);
  }
  public async getAdminOrders(params?: { status?: string; zone_id?: string; agent_id?: string; order_type?: string; payment_type?: string; from?: string; to?: string; search?: string; page?: number; limit?: number }): Promise<PaginatedResponse<Order>> {
    const query = new URLSearchParams();
    Object.entries(params || {}).forEach(([k, v]) => { if (v !== undefined && v !== '') query.append(k, String(v)); });
    const qs = query.toString() ? `?${query.toString()}` : '';
    return this.request<PaginatedResponse<Order>>(`/orders/admin/all${qs}`);
  }
  public async getOrderDetail(id: string): Promise<Order> { return this.request<Order>(`/orders/${id}`); }
  public async getOrderTracking(id: string): Promise<TrackingResponse> { return this.request<TrackingResponse>(`/orders/${id}/tracking`); }
  public async assignOrder(id: string, body: { agent_id: string; force?: boolean }): Promise<Order> {
    return this.request<Order>(`/orders/${id}/assign`, { method: 'POST', body: JSON.stringify(body) });
  }
  public async autoAssignOrder(id: string): Promise<Order> { return this.request<Order>(`/orders/${id}/auto-assign`, { method: 'POST' }); }
  public async updateOrderStatus(id: string, body: { status: OrderStatus; reason?: string; failure_code?: FailureReasonCode }, override = false): Promise<Order> {
    const qs = override ? '?override=true' : '';
    return this.request<Order>(`/orders/${id}/status${qs}`, { method: 'PATCH', body: JSON.stringify(body) });
  }
  public async rescheduleOrder(id: string, new_scheduled_date: string): Promise<Order> {
    return this.request<Order>(`/orders/${id}/reschedule`, { method: 'POST', body: JSON.stringify({ new_scheduled_date }) });
  }
  public async cancelOrder(id: string, reason?: string): Promise<Order> {
    return this.request<Order>(`/orders/${id}/cancel`, { method: 'POST', body: JSON.stringify({ reason }) });
  }
}

export const api = new ApiClient();