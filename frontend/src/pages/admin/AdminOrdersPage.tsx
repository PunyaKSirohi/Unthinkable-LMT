import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../../api/client';
import type { AgentProfile, Order, OrderStatus, Zone } from '../../api/types';
import { StatusBadge } from '../../components/StatusBadge';
import { TrackingTimeline } from '../../components/TrackingTimeline';
import { Modal } from '../../components/Modal';
import { Eye, Package, ShieldAlert, UserCheck, Zap } from 'lucide-react';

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

export const AdminOrdersPage: React.FC = () => {
  const [searchParams] = useSearchParams();

  const [orders, setOrders] = useState<Order[]>([]);
  const [agents, setAgents] = useState<AgentProfile[]>([]);
  const [zones, setZones] = useState<Zone[]>([]);
  const [loading, setLoading] = useState(true);

  const [statusFilter, setStatusFilter] = useState<string>(
    searchParams.get('status') || '',
  );
  const [zoneFilter, setZoneFilter] = useState<string>('');
  const [agentFilter, setAgentFilter] = useState<string>('');
  const [orderTypeFilter, setOrderTypeFilter] = useState<string>('');
  const [paymentTypeFilter, setPaymentTypeFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');

  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);

  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [assignAgentId, setAssignAgentId] = useState('');
  const [assignForce, setAssignForce] = useState(false);
  const [assignLoading, setAssignLoading] = useState(false);
  const [assignError, setAssignError] = useState<string | null>(null);

  const [isOverrideModalOpen, setIsOverrideModalOpen] = useState(false);
  const [overrideStatus, setOverrideStatus] = useState<OrderStatus>('DELIVERED');
  const [overrideReason, setOverrideReason] = useState('');
  const [overrideLoading, setOverrideLoading] = useState(false);
  const [overrideError, setOverrideError] = useState<string | null>(null);

  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
    }, 350);

    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const fetchOrders = useCallback(async () => {
    setLoading(true);

    try {
      const response = await api.getAdminOrders({
        status: statusFilter || undefined,
        zone_id: zoneFilter || undefined,
        agent_id: agentFilter || undefined,
        order_type: orderTypeFilter || undefined,
        payment_type: paymentTypeFilter || undefined,
        search: debouncedSearch || undefined,
        limit: 100,
      });

      setOrders(extractOrders(response));
    } catch {
      setOrders([]);
    } finally {
      setLoading(false);
    }
  }, [
    statusFilter,
    zoneFilter,
    agentFilter,
    orderTypeFilter,
    paymentTypeFilter,
    debouncedSearch,
  ]);

  const fetchAuxData = useCallback(async () => {
    try {
      const [agentsResponse, zonesResponse] = await Promise.all([
        api.getAgents(),
        api.getZones(),
      ]);

      setAgents(safeArray<AgentProfile>(agentsResponse));
      setZones(safeArray<Zone>(zonesResponse));
    } catch {
      setAgents([]);
      setZones([]);
    }
  }, []);

  useEffect(() => {
    void fetchAuxData();
  }, [fetchAuxData]);

  useEffect(() => {
    void fetchOrders();
  }, [fetchOrders]);

  const handleOpenAssignModal = (order: Order) => {
    setSelectedOrder(order);
    setAssignAgentId(
      order.assigned_agent?.id || order.assigned_agent?.id || '',
    );
    setAssignForce(false);
    setAssignError(null);
    setIsAssignModalOpen(true);
  };

  const handleManualAssign = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!selectedOrder || !assignAgentId) return;

    setAssignLoading(true);
    setAssignError(null);

    try {
      await api.assignOrder(selectedOrder.id, {
        agent_id: assignAgentId,
        force: assignForce,
      });

      setIsAssignModalOpen(false);
      await fetchOrders();
    } catch (error: any) {
      setAssignError(error?.error?.message || 'Assignment failed. Check agent capacity.');
    } finally {
      setAssignLoading(false);
    }
  };

  const handleAutoAssign = async (orderId: string) => {
    try {
      await api.autoAssignOrder(orderId);
      await fetchOrders();
    } catch (error: any) {
      alert(error?.error?.message || 'Auto-assignment found no available agents.');
    }
  };

  const handleOpenOverrideModal = (order: Order) => {
    setSelectedOrder(order);
    setOverrideStatus(order.status);
    setOverrideReason('');
    setOverrideError(null);
    setIsOverrideModalOpen(true);
  };

  const handleStatusOverride = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!selectedOrder) return;

    if (!overrideReason.trim()) {
      setOverrideError('Admin override requires a mandatory justification reason.');
      return;
    }

    setOverrideLoading(true);
    setOverrideError(null);

    try {
      await api.updateOrderStatus(
        selectedOrder.id,
        {
          status: overrideStatus,
          reason: `Admin Override: ${overrideReason.trim()}`,
        },
        true,
      );

      setIsOverrideModalOpen(false);
      await fetchOrders();
    } catch (error: any) {
      setOverrideError(error?.error?.message || 'Status override failed.');
    } finally {
      setOverrideLoading(false);
    }
  };

  const handleOpenDetailModal = (order: Order) => {
    setSelectedOrder(order);
    setIsDetailModalOpen(true);
  };

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6 py-10">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-3 text-3xl font-bold text-white">
            <Package className="h-8 w-8 text-indigo-400" />
            System Orders Registry
          </h1>
          <p className="mt-1 text-base text-slate-400">
            Multi-dimensional order filtering, manual agent dispatch, and admin status
            overrides.
          </p>
        </div>

        <Link to="/admin/orders/new" className="btn btn-primary font-bold">
          Create Order on Behalf
        </Link>
      </div>

      {/* Filter Bar */}
      <div className="glass-card flex flex-col gap-4 p-6">
        <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
          Filter Registry
        </div>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          <div className="form-group mb-0">
            <label className="form-label text-xs">Status</label>
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className="form-select py-2 text-xs font-semibold"
            >
              <option value="">All Statuses</option>
              <option value="CREATED">CREATED</option>
              <option value="ASSIGNED">ASSIGNED</option>
              <option value="PICKED_UP">PICKED_UP</option>
              <option value="IN_TRANSIT">IN_TRANSIT</option>
              <option value="OUT_FOR_DELIVERY">OUT_FOR_DELIVERY</option>
              <option value="DELIVERED">DELIVERED</option>
              <option value="FAILED">FAILED</option>
              <option value="RESCHEDULED">RESCHEDULED</option>
              <option value="CANCELLED">CANCELLED</option>
              <option value="CREATED,RESCHEDULED">Unassigned Only</option>
            </select>
          </div>

          <div className="form-group mb-0">
            <label className="form-label text-xs">Origin Zone</label>
            <select
              value={zoneFilter}
              onChange={(event) => setZoneFilter(event.target.value)}
              className="form-select py-2 text-xs font-semibold"
            >
              <option value="">All Zones</option>
              {zones.map((zone) => (
                <option key={zone.id} value={zone.id}>
                  {zone.name} ({zone.code})
                </option>
              ))}
            </select>
          </div>

          <div className="form-group mb-0">
            <label className="form-label text-xs">Assigned Agent</label>
            <select
              value={agentFilter}
              onChange={(event) => setAgentFilter(event.target.value)}
              className="form-select py-2 text-xs font-semibold"
            >
              <option value="">All Agents</option>
              {agents.map((agent) => (
                <option key={agent.id} value={agent.id}>
                  {agent.name} ({agent.home_zone_code})
                </option>
              ))}
            </select>
          </div>

          <div className="form-group mb-0">
            <label className="form-label text-xs">Order Type</label>
            <select
              value={orderTypeFilter}
              onChange={(event) => setOrderTypeFilter(event.target.value)}
              className="form-select py-2 text-xs font-semibold"
            >
              <option value="">All Types</option>
              <option value="B2B">B2B</option>
              <option value="B2C">B2C</option>
            </select>
          </div>

          <div className="form-group mb-0">
            <label className="form-label text-xs">Payment</label>
            <select
              value={paymentTypeFilter}
              onChange={(event) => setPaymentTypeFilter(event.target.value)}
              className="form-select py-2 text-xs font-semibold"
            >
              <option value="">All Payment</option>
              <option value="PREPAID">PREPAID</option>
              <option value="COD">COD</option>
            </select>
          </div>

          <div className="form-group mb-0">
            <label className="form-label text-xs">Search Order / PIN</label>
            <input
              type="text"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search..."
              className="form-input py-2 text-xs"
            />
          </div>
        </div>
      </div>

      {/* Orders Table */}
      <div className="table-container bg-[#121824]">
        {loading ? (
          <div className="py-20 text-center text-slate-400">
            <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
            <p className="font-mono text-xs">Loading orders...</p>
          </div>
        ) : orders.length === 0 ? (
          <div className="py-16 text-center text-xs text-slate-400">
            No orders match the selected filters.
          </div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Order Number</th>
                <th>Status</th>
                <th>Customer</th>
                <th>Route (Zones)</th>
                <th>Slab (Kg)</th>
                <th>Total (₹)</th>
                <th>Assigned Agent</th>
                <th className="text-right">Admin Actions</th>
              </tr>
            </thead>

            <tbody>
              {orders.map((order) => (
                <tr key={order.id}>
                  <td>
                    <button
                      onClick={() => handleOpenDetailModal(order)}
                      className="text-left font-mono font-bold text-white transition hover:text-indigo-400"
                    >
                      {order.order_number}
                    </button>
                    <div className="font-mono text-[11px] text-slate-400">
                      {order.order_type} • {order.payment_type}
                    </div>
                  </td>

                  <td>
                    <StatusBadge status={order.status} size="sm" />
                  </td>

                  <td>
                    <div className="text-xs font-semibold text-white">
                      {order.customer?.name}
                    </div>
                    <div className="font-mono text-[11px] text-slate-400">
                      {order.customer?.phone}
                    </div>
                  </td>

                  <td className="text-xs">
                    <div className="font-mono text-indigo-300">
                      {order.pickup_pincode} → {order.drop_pincode}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {order.pickup_zone?.name} → {order.drop_zone?.name}
                    </div>
                  </td>

                  <td className="font-mono text-xs text-white">
                    {order.chargeable_weight_kg} kg
                  </td>

                  <td>
                    <div className="font-mono text-sm font-bold text-emerald-400">
                      ₹{Number(order.total_charge || 0).toFixed(2)}
                    </div>
                  </td>

                  <td>
                    {order.assigned_agent ? (
                      <div>
                        <div className="text-xs font-semibold text-cyan-300">
                          {order.assigned_agent.name}
                        </div>
                        <div className="font-mono text-[10px] text-slate-400">
                          {order.assignment_type || 'AUTO'}
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-semibold text-amber-400">
                          Unassigned
                        </span>
                        <button
                          onClick={() => handleAutoAssign(order.id)}
                          title="Trigger 3-Tier Auto-Assign"
                          className="rounded bg-amber-500/20 p-1 text-amber-300 transition hover:bg-amber-500/40"
                        >
                          <Zap className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                  </td>

                  <td className="text-right">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        onClick={() => handleOpenAssignModal(order)}
                        title="Assign / Reassign Agent"
                        className="rounded-lg border border-white/[0.08] bg-white/5 p-1.5 text-indigo-300 transition hover:bg-indigo-600/30"
                      >
                        <UserCheck className="h-3.5 w-3.5" />
                      </button>

                      <button
                        onClick={() => handleOpenOverrideModal(order)}
                        title="Override Status"
                        className="rounded-lg border border-white/[0.08] bg-white/5 p-1.5 text-amber-300 transition hover:bg-amber-600/30"
                      >
                        <ShieldAlert className="h-3.5 w-3.5" />
                      </button>

                      <button
                        onClick={() => handleOpenDetailModal(order)}
                        title="View Details & Tracking"
                        className="rounded-lg border border-white/[0.08] bg-white/5 p-1.5 text-cyan-300 transition hover:bg-cyan-600/30"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Manual Assign Modal */}
      <Modal
        isOpen={isAssignModalOpen}
        onClose={() => setIsAssignModalOpen(false)}
        title={`Assign Delivery Agent: ${selectedOrder?.order_number || ''}`}
      >
        <form onSubmit={handleManualAssign} className="flex flex-col gap-4">
          <p className="text-xs leading-relaxed text-slate-300">
            Select a delivery agent. Server enforces active capacity checks unless Force
            Assign override is selected.
          </p>

          {assignError && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-950/50 p-3 text-xs text-rose-300">
              {assignError}
            </div>
          )}

          <div className="form-group">
            <label className="form-label">Select Agent</label>
            <select
              required
              value={assignAgentId}
              onChange={(event) => setAssignAgentId(event.target.value)}
              className="form-select font-medium"
            >
              <option value="">-- Choose an Agent --</option>
              {agents.map((agent) => {
                const isFull = agent.active_order_count >= agent.max_active_orders;
                const isHomeZone =
                  agent.home_zone_id === selectedOrder?.pickup_zone?.id;

                return (
                  <option key={agent.id} value={agent.id}>
                    {agent.name} [{agent.home_zone_name}] - {agent.active_order_count}/
                    {agent.max_active_orders} Active ({agent.availability_status})
                    {isHomeZone ? ' ★ Tier 1' : ''}
                    {isFull ? ' ⚠ FULL' : ''}
                  </option>
                );
              })}
            </select>
          </div>

          <div className="flex items-center gap-3 rounded-lg border border-white/[0.08] bg-white/[0.02] p-3">
            <input
              type="checkbox"
              id="forceAssignCheck"
              checked={assignForce}
              onChange={(event) => setAssignForce(event.target.checked)}
              className="h-4 w-4 rounded border-white/20 bg-slate-900 text-indigo-600"
            />
            <label
              htmlFor="forceAssignCheck"
              className="cursor-pointer text-xs font-semibold text-slate-300"
            >
              Force Assign (Emergency capacity bypass)
            </label>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setIsAssignModalOpen(false)}
              className="btn btn-secondary btn-sm"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={assignLoading}
              className="btn btn-primary btn-sm font-bold"
            >
              {assignLoading ? 'Assigning...' : 'Confirm Assignment'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Admin Override Status Modal */}
      <Modal
        isOpen={isOverrideModalOpen}
        onClose={() => setIsOverrideModalOpen(false)}
        title={`Admin Status Override: ${selectedOrder?.order_number || ''}`}
      >
        <form onSubmit={handleStatusOverride} className="flex flex-col gap-4">
          <div className="rounded-lg border border-amber-500/30 bg-amber-950/40 p-3 text-xs text-amber-200">
            Admin overrides bypass the strict transition matrix. All overrides are logged
            with actor role and mandatory reason.
          </div>

          {overrideError && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-950/50 p-3 text-xs text-rose-300">
              {overrideError}
            </div>
          )}

          <div className="form-group">
            <label className="form-label">Target Status</label>
            <select
              value={overrideStatus}
              onChange={(event) => setOverrideStatus(event.target.value as OrderStatus)}
              className="form-select font-bold"
            >
              <option value="CREATED">CREATED</option>
              <option value="ASSIGNED">ASSIGNED</option>
              <option value="PICKED_UP">PICKED_UP</option>
              <option value="IN_TRANSIT">IN_TRANSIT</option>
              <option value="OUT_FOR_DELIVERY">OUT_FOR_DELIVERY</option>
              <option value="DELIVERED">DELIVERED</option>
              <option value="FAILED">FAILED</option>
              <option value="RESCHEDULED">RESCHEDULED</option>
              <option value="CANCELLED">CANCELLED</option>
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Mandatory Override Justification Reason</label>
            <textarea
              required
              rows={3}
              value={overrideReason}
              onChange={(event) => setOverrideReason(event.target.value)}
              placeholder="e.g. Correcting mistaken agent status trigger as requested by logistics team."
              className="form-textarea"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setIsOverrideModalOpen(false)}
              className="btn btn-secondary btn-sm"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={overrideLoading}
              className="btn btn-primary btn-sm border-none bg-amber-600 font-bold hover:bg-amber-500"
            >
              {overrideLoading ? 'Overriding...' : 'Execute Status Override'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Detail & Tracking Timeline Modal */}
      <Modal
        isOpen={isDetailModalOpen}
        onClose={() => setIsDetailModalOpen(false)}
        title={`Order Details & Audit: ${selectedOrder?.order_number || ''}`}
        maxWidth="max-w-2xl"
      >
        {selectedOrder && (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-white/[0.08] bg-white/[0.02] p-3 text-xs">
              <div>
                <span className="text-slate-400">Customer: </span>
                <strong className="text-white">{selectedOrder.customer?.name}</strong>
              </div>

              <div>
                <span className="text-slate-400">Type / Payment: </span>
                <strong className="font-mono text-cyan-300">
                  {selectedOrder.order_type} • {selectedOrder.payment_type}
                </strong>
              </div>

              <div>
                <span className="text-slate-400">Weight Slab: </span>
                <strong className="font-mono text-white">
                  {selectedOrder.chargeable_weight_kg} kg
                </strong>
              </div>

              <div>
                <span className="text-slate-400">Total Billed: </span>
                <strong className="font-mono text-emerald-400">
                  ₹{Number(selectedOrder.total_charge || 0).toFixed(2)}
                </strong>
              </div>
            </div>

            <div className="pt-2">
              <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                Immutable Status Progression Timeline
              </h4>
              <TrackingTimeline
                timeline={selectedOrder.status_history || []}
                currentStatus={selectedOrder.status}
                showActorDetails={true}
              />
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};