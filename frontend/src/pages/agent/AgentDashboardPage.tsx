import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client';
import type { AgentProfile, Order, AvailabilityStatus, PaginatedResponse } from '../../api/types';
import { StatusBadge } from '../../components/StatusBadge';
import { Truck, Radio, Package, Compass, ArrowRight, MapPin } from 'lucide-react';

const extractOrders = (res: PaginatedResponse<Order> | Order[] | any): Order[] => {
  if (Array.isArray(res)) return res;
  return res?.orders || res?.results || res?.items || [];
};

export const AgentDashboardPage: React.FC = () => {
  const [profile, setProfile] = useState<AgentProfile | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  const [togglingAvailability, setTogglingAvailability] = useState(false);
  const [updatingLocation, setUpdatingLocation] = useState(false);
  const [mockLat, setMockLat] = useState('13.0827');
  const [mockLng, setMockLng] = useState('80.2707');
  const [locationSuccess, setLocationSuccess] = useState(false);

  const fetchAgentData = async () => {
    setLoading(true);
    try {
      const [profileData, ordersData] = await Promise.all([
        api.getAgentMeProfile(),
        api.getAgentOrders(),
      ]);
      setProfile(profileData);
      setOrders(extractOrders(ordersData));
      if (profileData.current_lat && profileData.current_lng) {
        setMockLat(String(profileData.current_lat));
        setMockLng(String(profileData.current_lng));
      }
    } catch { /* ignore */ } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void fetchAgentData(); }, []);

  const handleToggleAvailability = async () => {
    if (!profile) return;
    const nextStatus: AvailabilityStatus = profile.availability_status === 'AVAILABLE' ? 'OFFLINE' : 'AVAILABLE';
    setTogglingAvailability(true);
    try {
      const updated = await api.updateAgentAvailability(profile.id, nextStatus);
      setProfile(updated);
    } catch { /* ignore */ } finally {
      setTogglingAvailability(false);
    }
  };

  const handleUpdateLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setUpdatingLocation(true);
    setLocationSuccess(false);
    try {
      await api.updateAgentLocation(profile.id, parseFloat(mockLat), parseFloat(mockLng));
      setLocationSuccess(true);
      setTimeout(() => setLocationSuccess(false), 3000);
    } catch { /* ignore */ } finally {
      setUpdatingLocation(false);
    }
  };

  if (loading) {
    return (
      <div className="py-20 text-center text-slate-400">
        <div className="w-8 h-8 border-2 border-cyan-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-xs font-mono">Loading agent portal...</p>
      </div>
    );
  }

  const isAvailable = profile?.availability_status === 'AVAILABLE';
  const isBusy = profile?.availability_status === 'BUSY';

  return (
    <div className="max-w-5xl mx-auto py-10 flex flex-col gap-6">
      {profile && (
        <div className="glass-card border-cyan-500/30">
          <div className="flex items-start justify-between flex-wrap gap-6 pb-6 border-b border-white/10">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-xl bg-cyan-600/20 border border-cyan-500/40 flex items-center justify-center text-cyan-300 font-extrabold text-2xl">
                {profile.name.charAt(0)}
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-xl font-bold text-white">{profile.name}</h1>
                  <span className={isAvailable ? 'badge-avail-available' : isBusy ? 'badge-avail-busy' : 'badge-avail-offline'}>
                    ● {profile.availability_status}
                  </span>
                </div>
                <div className="text-xs text-slate-400 font-mono mt-0.5">
                  Operating Zone: <strong className="text-cyan-300">{profile.home_zone_name}</strong> ({profile.home_zone_code})
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={handleToggleAvailability}
                disabled={togglingAvailability}
                className={`btn btn-sm font-bold ${isAvailable ? 'btn-secondary text-rose-300 hover:bg-rose-950/40 border-rose-500/30' : 'btn-success'}`}
              >
                <Radio className="w-4 h-4" />
                {togglingAvailability ? 'Updating...' : isAvailable ? 'Go OFFLINE' : 'Go ONLINE (Available)'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-6 text-xs">
            <div className="p-5 rounded-lg bg-white/[0.03] border border-white/10">
              <div className="text-slate-400 text-xs mb-2">Current Load</div>
              <div className="text-2xl font-extrabold text-white font-mono">{profile.active_order_count} / {profile.max_active_orders}</div>
              <div className="text-xs text-slate-400 mt-1">Active Orders</div>
            </div>

            <div className="p-5 rounded-lg bg-white/[0.03] border border-white/10">
              <div className="text-slate-400 text-xs mb-2">Capacity Status</div>
              <div className="text-xl font-bold text-cyan-300 font-mono">
                {profile.active_order_count >= profile.max_active_orders ? 'AT CAPACITY' : `${profile.max_active_orders - profile.active_order_count} Slots Open`}
              </div>
              <div className="text-xs text-slate-400 mt-1">{profile.availability_status}</div>
            </div>

            <div className="p-5 rounded-lg bg-white/[0.03] border border-white/10 sm:col-span-2">
              <div className="text-slate-400 flex items-center justify-between mb-2">
                <span className="flex items-center gap-1">
                  <Compass className="w-3.5 h-3.5 text-cyan-400" />
                  GPS Location Simulator (Lat/Lng)
                </span>
                {locationSuccess && <span className="text-emerald-400 font-bold animate-fade-in">✓ Location Updated!</span>}
              </div>
              <form onSubmit={handleUpdateLocation} className="flex items-center gap-2 flex-wrap">
                <input type="text" value={mockLat} onChange={(e) => setMockLat(e.target.value)} placeholder="Lat" className="form-input py-1.5 px-2 text-xs font-mono flex-1 min-w-[80px]" />
                <input type="text" value={mockLng} onChange={(e) => setMockLng(e.target.value)} placeholder="Lng" className="form-input py-1.5 px-2 text-xs font-mono flex-1 min-w-[80px]" />
                <button type="submit" disabled={updatingLocation} className="btn btn-secondary btn-sm shrink-0 py-1.5">Ping GPS</button>
              </form>
            </div>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-3">
            <Package className="w-6 h-6 text-indigo-400" />
            Assigned Deliveries Queue ({orders.length})
          </h2>
          <p className="text-sm text-slate-400 mt-1">Manage order pickup, transit, and delivery handovers.</p>
        </div>
      </div>

      {orders.length === 0 ? (
        <div className="glass-card text-center py-16">
          <Truck className="w-12 h-12 text-slate-600 mx-auto mb-3" />
          <h3 className="text-base font-bold text-white mb-1">No Active Orders Assigned</h3>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            Make sure your availability is set to <strong className="text-emerald-400">AVAILABLE</strong> to receive auto-dispatched orders in your zone.
          </p>
        </div>
      ) : (
        <div className="grid gap-6">
          {orders.map((order) => (
            <div key={order.id} className="glass-card hover:border-cyan-500/40 transition-all duration-200 p-7">
              <div className="flex items-start justify-between flex-wrap gap-4 pb-5 border-b border-white/[0.08]">
                <div className="flex items-center gap-4">
                  <div className="w-11 h-11 rounded-lg bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400">
                    <Truck className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-bold text-white text-lg">{order.order_number}</span>
                      <StatusBadge status={order.status} />
                    </div>
                    <div className="text-sm text-slate-400 mt-1">
                      Customer: <strong className="text-slate-200">{order.customer?.name}</strong>
                      <span className="ml-2 text-slate-500">• {order.customer?.phone}</span>
                    </div>
                  </div>
                </div>

                <div className="text-right">
                  <div className="text-xl font-extrabold text-emerald-400 font-mono">₹{Number(order.total_charge).toFixed(2)}</div>
                  <div className="text-xs text-slate-400 font-mono mt-1">{order.payment_type} • {order.chargeable_weight_kg} kg</div>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4 py-5">
                <div className="p-4 rounded-lg bg-indigo-500/5 border border-indigo-500/15">
                  <div className="text-xs font-bold text-indigo-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5" /> Pickup • {order.pickup_pincode}
                  </div>
                  <div className="text-sm text-slate-200 leading-relaxed">{order.pickup_address_line}</div>
                </div>
                <div className="p-4 rounded-lg bg-cyan-500/5 border border-cyan-500/15">
                  <div className="text-xs font-bold text-cyan-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5" /> Drop • {order.drop_pincode}
                  </div>
                  <div className="text-sm text-slate-200 leading-relaxed">{order.drop_address_line}</div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-5 border-t border-white/[0.08] flex-wrap gap-3">
                <div className="text-sm text-slate-400">
                  Scheduled: <strong className="text-white font-semibold">{order.scheduled_delivery_date || 'Today'}</strong>
                </div>
                <Link to={`/agent/orders/${order.id}`} className="btn btn-primary font-bold">
                  Manage Status & Delivery <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};