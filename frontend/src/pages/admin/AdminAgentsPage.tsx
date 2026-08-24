import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../../api/client';
import type { AgentProfile, Zone } from '../../api/types';
import { Modal } from '../../components/Modal';
import { Edit2, Plus, Users } from 'lucide-react';

const safeArray = <T,>(value: unknown): T[] => {
  return Array.isArray(value) ? (value as T[]) : [];
};

export const AdminAgentsPage: React.FC = () => {
  const [agents, setAgents] = useState<AgentProfile[]>([]);
  const [zones, setZones] = useState<Zone[]>([]);
  const [loading, setLoading] = useState(true);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [agentName, setAgentName] = useState('');
  const [agentEmail, setAgentEmail] = useState('');
  const [agentPhone, setAgentPhone] = useState('+91');
  const [agentPassword, setAgentPassword] = useState('AgentPass123!');
  const [agentHomeZoneId, setAgentHomeZoneId] = useState('');
  const [agentMaxOrders, setAgentMaxOrders] = useState('5');
  const [createLoading, setCreateLoading] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const [isEditOpen, setIsEditOpen] = useState(false);
  const [selectedAgent, setSelectedAgent] = useState<AgentProfile | null>(null);
  const [editHomeZoneId, setEditHomeZoneId] = useState('');
  const [editMaxOrders, setEditMaxOrders] = useState(5);
  const [editIsActive, setEditIsActive] = useState(true);
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const fetchAgentsData = useCallback(async () => {
    setLoading(true);

    try {
      const [agentsResponse, zonesResponse] = await Promise.all([
        api.getAgents(),
        api.getZones(),
      ]);

      const agentList = safeArray<AgentProfile>(agentsResponse);
      const zoneList = safeArray<Zone>(zonesResponse);

      setAgents(agentList);
      setZones(zoneList);

      if (zoneList.length > 0 && !agentHomeZoneId) {
        setAgentHomeZoneId(zoneList[0].id);
      }
    } catch {
      setAgents([]);
      setZones([]);
    } finally {
      setLoading(false);
    }
  }, [agentHomeZoneId]);

  useEffect(() => {
    void fetchAgentsData();
  }, [fetchAgentsData]);

  const handleCreateAgent = async (event: React.FormEvent) => {
    event.preventDefault();

    const parsedMaxOrders = Number.parseInt(agentMaxOrders, 10);

    if (!Number.isFinite(parsedMaxOrders) || parsedMaxOrders < 1) {
      setCreateError('Max active orders must be at least 1.');
      return;
    }

    setCreateLoading(true);
    setCreateError(null);

    try {
      await api.createAgent({
        name: agentName.trim(),
        email: agentEmail.trim(),
        phone: agentPhone.trim(),
        password: agentPassword,
        home_zone_id: agentHomeZoneId,
        max_active_orders: parsedMaxOrders,
      });

      setIsCreateOpen(false);
      setAgentName('');
      setAgentEmail('');
      setAgentPhone('+91');
      setAgentPassword('AgentPass123!');
      setAgentMaxOrders('5');

      await fetchAgentsData();
    } catch (error: any) {
      setCreateError(error?.error?.message || 'Failed to create agent account.');
    } finally {
      setCreateLoading(false);
    }
  };

  const handleOpenEdit = (agent: AgentProfile) => {
    setSelectedAgent(agent);
    setEditHomeZoneId(agent.home_zone_id);
    setEditMaxOrders(agent.max_active_orders);
    setEditIsActive(agent.is_active);
    setEditError(null);
    setIsEditOpen(true);
  };

  const handleSaveEdit = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!selectedAgent) return;

    if (!Number.isFinite(editMaxOrders) || editMaxOrders < 1) {
      setEditError('Max active orders must be at least 1.');
      return;
    }

    setEditLoading(true);
    setEditError(null);

    try {
      await api.updateAgent(selectedAgent.id, {
        home_zone_id: editHomeZoneId,
        max_active_orders: editMaxOrders,
        is_active: editIsActive,
      });

      setIsEditOpen(false);
      await fetchAgentsData();
    } catch (error: any) {
      setEditError(error?.error?.message || 'Failed to update agent.');
    } finally {
      setEditLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="py-20 text-center text-slate-400">
        <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
        <p className="font-mono text-xs">Loading delivery agents...</p>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 py-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-3 text-3xl font-bold text-white">
            <Users className="h-8 w-8 text-cyan-400" />
            Delivery Agent Fleet Management
          </h1>
          <p className="mt-1 text-base text-slate-400">
            Provision field staff, configure operating zones, and manage concurrent load
            limits.
          </p>
        </div>

        <button onClick={() => setIsCreateOpen(true)} className="btn btn-primary font-bold">
          <Plus className="h-4 w-4" />
          Provision New Agent
        </button>
      </div>

      <div className="table-container bg-[#121824]">
        {agents.length === 0 ? (
          <div className="py-16 text-center text-sm text-slate-400">
            No delivery agents found.
          </div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Agent Name</th>
                <th>Contact Details</th>
                <th>Home Zone</th>
                <th>Active Capacity</th>
                <th>Availability</th>
                <th>Account Status</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>

            <tbody>
              {agents.map((agent) => {
                const isFull = agent.active_order_count >= agent.max_active_orders;

                return (
                  <tr key={agent.id}>
                    <td>
                      <div className="text-sm font-bold text-white">{agent.name}</div>
                      <div className="mt-0.5 font-mono text-xs text-slate-400">
                        ID: {agent.id.slice(0, 8)}...
                      </div>
                    </td>

                    <td>
                      <div className="text-sm text-slate-300">{agent.email}</div>
                      <div className="mt-0.5 font-mono text-xs text-slate-400">
                        {agent.phone}
                      </div>
                    </td>

                    <td>
                      <div className="text-sm font-semibold text-cyan-300">
                        {agent.home_zone_name}
                      </div>
                      <div className="mt-0.5 font-mono text-xs text-slate-400">
                        {agent.home_zone_code}
                      </div>
                    </td>

                    <td>
                      <div className="font-mono text-sm font-bold text-white">
                        {agent.active_order_count} / {agent.max_active_orders} Orders
                      </div>
                      {isFull && (
                        <span className="badge-disabled mt-1">CAPACITY REACHED</span>
                      )}
                    </td>

                    <td>
                      <span
                        className={
                          agent.availability_status === 'AVAILABLE'
                            ? 'badge-avail-available'
                            : agent.availability_status === 'BUSY'
                              ? 'badge-avail-busy'
                              : 'badge-avail-offline'
                        }
                      >
                        ● {agent.availability_status}
                      </span>
                    </td>

                    <td>
                      <span className={agent.is_active ? 'badge-active' : 'badge-disabled'}>
                        {agent.is_active ? 'ACTIVE' : 'DISABLED'}
                      </span>
                    </td>

                    <td className="text-right">
                      <button
                        onClick={() => handleOpenEdit(agent)}
                        className="rounded-lg bg-white/5 p-1.5 text-slate-300 transition hover:bg-white/10"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Create Agent Modal */}
      <Modal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title="Provision Delivery Agent"
      >
        <form onSubmit={handleCreateAgent} className="flex flex-col gap-4">
          {createError && (
            <div className="rounded border border-rose-500/30 bg-rose-950/50 p-3 text-xs text-rose-300">
              {createError}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="form-group">
              <label className="form-label">Agent Full Name</label>
              <input
                type="text"
                required
                value={agentName}
                onChange={(event) => setAgentName(event.target.value)}
                placeholder="Rajesh Kumar"
                className="form-input"
              />
            </div>

            <div className="form-group">
              <label className="form-label">Email Address</label>
              <input
                type="email"
                required
                value={agentEmail}
                onChange={(event) => setAgentEmail(event.target.value)}
                placeholder="rajesh@lastmile.test"
                className="form-input"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="form-group">
              <label className="form-label">Phone Number (E.164)</label>
              <input
                type="text"
                required
                value={agentPhone}
                onChange={(event) => setAgentPhone(event.target.value)}
                placeholder="+919876543210"
                className="form-input"
              />
            </div>

            <div className="form-group">
              <label className="form-label">Initial Password</label>
              <input
                type="password"
                required
                value={agentPassword}
                onChange={(event) => setAgentPassword(event.target.value)}
                className="form-input"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="form-group">
              <label className="form-label">Home Operating Zone</label>
              <select
                required
                value={agentHomeZoneId}
                onChange={(event) => setAgentHomeZoneId(event.target.value)}
                className="form-select font-semibold"
              >
                {zones.map((zone) => (
                  <option key={zone.id} value={zone.id}>
                    {zone.name} ({zone.code})
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Max Active Orders Capacity</label>
              <input
                type="number"
                min="1"
                max="20"
                required
                value={agentMaxOrders}
                onChange={(event) => setAgentMaxOrders(event.target.value)}
                className="form-input font-mono"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setIsCreateOpen(false)}
              className="btn btn-secondary btn-sm"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={createLoading}
              className="btn btn-primary btn-sm font-bold"
            >
              {createLoading ? 'Provisioning...' : 'Create Agent Account'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Agent Modal */}
      <Modal
        isOpen={isEditOpen}
        onClose={() => setIsEditOpen(false)}
        title={`Configure Agent: ${selectedAgent?.name || ''}`}
      >
        <form onSubmit={handleSaveEdit} className="flex flex-col gap-4">
          {editError && (
            <div className="rounded border border-rose-500/30 bg-rose-950/50 p-3 text-xs text-rose-300">
              {editError}
            </div>
          )}

          <div className="form-group">
            <label className="form-label">Home Operating Zone</label>
            <select
              value={editHomeZoneId}
              onChange={(event) => setEditHomeZoneId(event.target.value)}
              className="form-select font-semibold"
            >
              {zones.map((zone) => (
                <option key={zone.id} value={zone.id}>
                  {zone.name} ({zone.code})
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Max Active Orders Capacity</label>
            <input
              type="number"
              min="1"
              max="30"
              value={editMaxOrders}
              onChange={(event) =>
                setEditMaxOrders(Number.parseInt(event.target.value, 10) || 5)
              }
              className="form-input font-mono"
            />
          </div>

          <div className="flex items-center gap-3 rounded-lg border border-white/[0.08] bg-white/[0.02] p-3">
            <input
              type="checkbox"
              id="editIsActiveCheck"
              checked={editIsActive}
              onChange={(event) => setEditIsActive(event.target.checked)}
              className="h-4 w-4 rounded border-white/20 bg-slate-900 text-indigo-600"
            />
            <label
              htmlFor="editIsActiveCheck"
              className="cursor-pointer text-xs font-semibold text-slate-300"
            >
              Agent Account Active (Eligible for Auto-Assignment)
            </label>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setIsEditOpen(false)}
              className="btn btn-secondary btn-sm"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={editLoading}
              className="btn btn-primary btn-sm font-bold"
            >
              {editLoading ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};