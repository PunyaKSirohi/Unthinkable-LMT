import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client';
import type { AgentProfile, Order, Zone } from '../../api/types';
import {
  AlertTriangle,
  BarChart3,
  DollarSign,
  MapPin,
  ShieldCheck,
  Truck,
} from 'lucide-react';

const ACTIVE_ORDER_STATUSES = new Set([
  'ASSIGNED',
  'PICKED_UP',
  'IN_TRANSIT',
  'OUT_FOR_DELIVERY',
]);

const UNASSIGNED_ORDER_STATUSES = new Set(['CREATED', 'RESCHEDULED']);

const safeArray = <T,>(value: unknown): T[] => {
  return Array.isArray(value) ? (value as T[]) : [];
};

const extractOrders = (response: any): Order[] => {
  if (!response) return [];

  if (Array.isArray(response)) {
    return response as Order[];
  }

  return response.orders || response.results || response.items || [];
};

const toNumber = (value: unknown): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

export const AdminDashboardPage: React.FC = () => {
  const [orders, setOrders] = useState<Order[]>([]);
  const [agents, setAgents] = useState<AgentProfile[]>([]);
  const [zones, setZones] = useState<Zone[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchDashboardData = useCallback(async () => {
    setLoading(true);

    try {
      const [ordersResponse, agentsResponse, zonesResponse] = await Promise.all([
        api.getAdminOrders({ limit: 100 }),
        api.getAgents(),
        api.getZones(),
      ]);

      setOrders(extractOrders(ordersResponse));
      setAgents(safeArray<AgentProfile>(agentsResponse));
      setZones(safeArray<Zone>(zonesResponse));
    } catch {
      setOrders([]);
      setAgents([]);
      setZones([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchDashboardData();
  }, [fetchDashboardData]);

  if (loading) {
    return (
      <div className="py-20 text-center text-slate-400">
        <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
        <p className="font-mono text-xs">Loading operations dashboard metrics...</p>
      </div>
    );
  }

  const totalOrdersCount = orders.length;

  const activeOrdersCount = orders.filter((order) =>
    ACTIVE_ORDER_STATUSES.has(order.status),
  ).length;

  const unassignedCount = orders.filter(
    (order) => UNASSIGNED_ORDER_STATUSES.has(order.status) && !order.assigned_agent,
  ).length;

  const deliveredCount = orders.filter((order) => order.status === 'DELIVERED').length;
  const failedCount = orders.filter((order) => order.status === 'FAILED').length;

  const totalRevenue = orders.reduce((sum, order) => {
    return sum + toNumber(order.total_charge);
  }, 0);

  const activeAgentsCount = agents.filter(
    (agent) => agent.availability_status === 'AVAILABLE',
  ).length;

  const completionRate =
    totalOrdersCount > 0 ? Math.round((deliveredCount / totalOrdersCount) * 100) : 0;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 py-10">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-3 text-3xl font-bold text-white">
            <BarChart3 className="h-8 w-8 text-indigo-400" />
            Operations Command Center
          </h1>
          <p className="mt-1 text-base text-slate-400">
            Real-time fleet telemetry, unassigned queue, and SLA fulfillment metrics.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link to="/admin/orders/new" className="btn btn-primary btn-sm font-bold">
            Create Order on Behalf
          </Link>
          <Link to="/admin/orders" className="btn btn-secondary btn-sm">
            View All Orders
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <div className="stat-card">
          <div className="stat-label">Total Orders</div>
          <div className="stat-value text-indigo-300">{totalOrdersCount}</div>
          <div className="mt-1 font-mono text-xs text-slate-400">
            ₹{totalRevenue.toFixed(0)} billed
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-label">Active In Delivery</div>
          <div className="stat-value text-cyan-400">{activeOrdersCount}</div>
          <div className="mt-1 font-mono text-xs text-cyan-300">In field transit</div>
        </div>

        <div className="stat-card border-amber-500/30">
          <div className="stat-label text-amber-300">Unassigned Queue</div>
          <div className="stat-value text-amber-400">{unassignedCount}</div>
          <div className="mt-1 font-mono text-xs text-amber-300">Needs dispatch</div>
        </div>

        <div className="stat-card">
          <div className="stat-label">Delivered</div>
          <div className="stat-value text-emerald-400">{deliveredCount}</div>
          <div className="mt-1 font-mono text-xs text-emerald-300">
            {completionRate}% completion
          </div>
        </div>

        <div className="stat-card border-rose-500/30">
          <div className="stat-label text-rose-300">Failed Attempts</div>
          <div className="stat-value text-rose-400">{failedCount}</div>
          <div className="mt-1 font-mono text-xs text-rose-300">Awaiting reschedule</div>
        </div>

        <div className="stat-card">
          <div className="stat-label">Active Agents</div>
          <div className="stat-value text-white">
            {activeAgentsCount}{' '}
            <span className="text-sm font-normal text-slate-400">/ {agents.length}</span>
          </div>
          <div className="mt-1 font-mono text-xs text-slate-400">Online fleet</div>
        </div>
      </div>

      {/* Unassigned Warning Banner */}
      {unassignedCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-amber-500/40 bg-amber-950/40 p-5">
          <div className="flex items-center gap-4">
            <AlertTriangle className="h-5 w-5 shrink-0 text-amber-400" />
            <div>
              <div className="text-sm font-bold text-amber-200">
                {unassignedCount} Unassigned Order{unassignedCount > 1 ? 's' : ''} in Queue
              </div>
              <div className="text-xs text-amber-300/80">
                Orders where 3-tier auto-assignment found no available agent capacity. Manual
                dispatch recommended.
              </div>
            </div>
          </div>

          <Link
            to="/admin/orders?status=CREATED,RESCHEDULED"
            className="btn btn-primary btn-sm border-none bg-amber-600 font-bold hover:bg-amber-500"
          >
            Review Unassigned Orders
          </Link>
        </div>
      )}

      {/* Fleet Utilization Grid */}
      <div className="glass-card">
        <div className="mb-5 flex items-center justify-between border-b border-white/10 pb-5">
          <div>
            <h3 className="flex items-center gap-3 text-lg font-bold text-white">
              <Truck className="h-5 w-5 text-cyan-400" />
              Delivery Fleet Capacity & Utilization
            </h3>
            <p className="mt-0.5 text-sm text-slate-400">
              Live active load against configured capacity caps.
            </p>
          </div>

          <Link to="/admin/agents" className="btn btn-secondary btn-sm">
            Manage Fleet
          </Link>
        </div>

        {agents.length === 0 ? (
          <div className="py-16 text-center text-sm text-slate-400">
            No delivery agents found.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {agents.map((agent) => {
              const activeOrderCount = toNumber(agent.active_order_count);
              const maxActiveOrders = toNumber(agent.max_active_orders);

              const isFull = maxActiveOrders > 0 && activeOrderCount >= maxActiveOrders;

              const utilizationPercent =
                maxActiveOrders > 0
                  ? Math.min(100, Math.round((activeOrderCount / maxActiveOrders) * 100))
                  : activeOrderCount > 0
                    ? 100
                    : 0;

              return (
                <div
                  key={agent.id}
                  className="rounded-xl border border-white/10 bg-white/[0.03] p-5 transition-all duration-200 hover:border-white/20"
                >
                  <div className="mb-3 flex items-center justify-between">
                    <div className="text-base font-bold text-white">{agent.name}</div>
                    <span
                      className={
                        agent.availability_status === 'AVAILABLE'
                          ? 'badge-avail-available'
                          : agent.availability_status === 'BUSY'
                            ? 'badge-avail-busy'
                            : 'badge-avail-offline'
                      }
                    >
                      {agent.availability_status}
                    </span>
                  </div>

                  <div className="mb-3 flex items-center justify-between text-sm text-slate-400">
                    <span>
                      Zone: <strong className="text-cyan-300">{agent.home_zone_name}</strong>
                    </span>
                    <span className="font-mono">
                      {activeOrderCount} / {maxActiveOrders} Active
                    </span>
                  </div>

                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`h-full rounded-full transition-all ${
                        isFull
                          ? 'bg-rose-500'
                          : utilizationPercent > 60
                            ? 'bg-amber-400'
                            : 'bg-cyan-500'
                      }`}
                      style={{ width: `${utilizationPercent}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Quick Navigation Cards */}
      <div className="grid gap-5 sm:grid-cols-3">
        <Link
          to="/admin/zones"
          className="glass-card group flex items-center gap-4 p-6 text-decoration-none transition-all duration-200 hover:border-indigo-500/40"
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-indigo-500/30 bg-indigo-600/20 text-indigo-400 transition group-hover:scale-110">
            <MapPin className="h-6 w-6" />
          </div>
          <div>
            <h4 className="text-base font-bold text-white">Zone & Pincode Matrix</h4>
            <p className="mt-0.5 text-sm text-slate-400">
              {zones.length} active operating zones
            </p>
          </div>
        </Link>

        <Link
          to="/admin/rate-cards"
          className="glass-card group flex items-center gap-4 p-6 text-decoration-none transition-all duration-200 hover:border-emerald-500/40"
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-600/20 text-emerald-400 transition group-hover:scale-110">
            <DollarSign className="h-6 w-6" />
          </div>
          <div>
            <h4 className="text-base font-bold text-white">Rate Cards & Pricing</h4>
            <p className="mt-0.5 text-sm text-slate-400">Intra & inter-zone versioned slabs</p>
          </div>
        </Link>

        <Link
          to="/admin/cod-rules"
          className="glass-card group flex items-center gap-4 p-6 text-decoration-none transition-all duration-200 hover:border-amber-500/40"
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-600/20 text-amber-400 transition group-hover:scale-110">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <h4 className="text-base font-bold text-white">COD Surcharge Rules</h4>
            <p className="mt-0.5 text-sm text-slate-400">B2B & B2C payment handling rules</p>
          </div>
        </Link>
      </div>
    </div>
  );
};