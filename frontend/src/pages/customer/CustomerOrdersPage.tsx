import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client';
import type { Order, PaginatedResponse } from '../../api/types';
import { StatusBadge } from '../../components/StatusBadge';
import { Package, PlusCircle, Search, Truck, MapPin, AlertTriangle, ArrowRight } from 'lucide-react';

const extractOrders = (res: PaginatedResponse<Order> | Order[] | any): Order[] => {
  if (Array.isArray(res)) return res;
  return res?.orders || res?.results || res?.items || [];
};

export const CustomerOrdersPage: React.FC = () => {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterTab, setFilterTab] = useState<'ALL' | 'ACTIVE' | 'DELIVERED' | 'FAILED'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const fetchOrders = async () => {
    setLoading(true);
    try {
      const res = await api.getMyOrders();
      setOrders(extractOrders(res));
    } catch {
      setOrders([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void fetchOrders(); }, []);

  const filteredOrders = orders.filter((order) => {
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const matchNum = order.order_number.toLowerCase().includes(q);
      const matchPick = order.pickup_address_line.toLowerCase().includes(q);
      const matchDrop = order.drop_address_line.toLowerCase().includes(q);
      if (!matchNum && !matchPick && !matchDrop) return false;
    }
    if (filterTab === 'ACTIVE') return ['CREATED', 'ASSIGNED', 'PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'RESCHEDULED'].includes(order.status);
    if (filterTab === 'DELIVERED') return order.status === 'DELIVERED';
    if (filterTab === 'FAILED') return order.status === 'FAILED';
    return true;
  });

  return (
    <div className="max-w-6xl mx-auto py-10 flex flex-col gap-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-3xl font-bold text-white flex items-center gap-3">
            <Package className="w-8 h-8 text-indigo-400" />
            My Delivery Orders
          </h1>
          <p className="text-base text-slate-400 mt-1">Track packages, view delivery charges, and manage reschedules.</p>
        </div>
        <Link to="/customer/new-order" className="btn btn-primary font-bold">
          <PlusCircle className="w-4 h-4" /> Create New Order
        </Link>
      </div>

      <div className="glass-card p-6 flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center gap-3 flex-wrap">
          {(['ALL', 'ACTIVE', 'DELIVERED', 'FAILED'] as const).map((tab) => (
            <button key={tab} onClick={() => setFilterTab(tab)} className={`px-4 py-2 rounded-lg text-xs font-bold tracking-wider uppercase transition cursor-pointer ${filterTab === tab ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30' : 'text-slate-400 hover:text-white hover:bg-white/5'}`}>
              {tab === 'FAILED' ? 'FAILED / ACTION REQUIRED' : tab}
            </button>
          ))}
        </div>
        <div className="relative min-w-[280px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search order number or address..." className="form-input pl-10 text-xs py-2" />
        </div>
      </div>

      {loading ? (
        <div className="py-20 text-center text-slate-400">
          <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-xs font-mono">Fetching your orders...</p>
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="glass-card text-center py-20">
          <Package className="w-14 h-14 text-slate-600 mx-auto mb-4" />
          <h3 className="text-xl font-bold text-white mb-2">No orders found</h3>
          <p className="text-sm text-slate-400 mb-6 max-w-md mx-auto">{searchQuery ? 'No orders match your search query.' : "You haven't placed any orders in this category yet."}</p>
          <Link to="/customer/new-order" className="btn btn-primary">Place Your First Order</Link>
        </div>
      ) : (
        <div className="grid gap-6">
          {filteredOrders.map((order) => {
            const isFailed = order.status === 'FAILED';
            return (
              <div key={order.id} className={`glass-card hover:border-indigo-500/40 transition-all duration-200 p-7 ${isFailed ? 'border-rose-500/40 bg-rose-950/10' : ''}`}>
                <div className="flex items-start justify-between flex-wrap gap-4 pb-5 border-b border-white/[0.08]">
                  <div className="flex items-center gap-4">
                    <div className="w-11 h-11 rounded-lg bg-white/5 flex items-center justify-center text-indigo-400 font-mono font-bold text-base">
                      <Truck className="w-6 h-6" />
                    </div>
                    <div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono font-bold text-white text-lg">{order.order_number}</span>
                        <StatusBadge status={order.status} />
                      </div>
                      <div className="text-xs text-slate-400 flex items-center gap-2 mt-1">
                        <span>Type: <strong className="text-slate-300">{order.order_type}</strong> ({order.payment_type})</span>
                        <span>•</span>
                        <span>Weight: <strong className="text-slate-300">{order.chargeable_weight_kg} kg</strong></span>
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-2xl font-extrabold text-emerald-400 font-mono">₹{Number(order.total_charge).toFixed(2)}</div>
                    <div className="text-xs text-slate-400 font-mono mt-0.5">{new Date(order.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</div>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4 py-5 text-sm text-slate-300">
                  <div className="p-4 rounded-lg bg-indigo-500/5 border border-indigo-500/15 flex items-start gap-3">
                    <MapPin className="w-5 h-5 text-indigo-400 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-bold text-xs text-indigo-400 uppercase tracking-wider mb-1">Pickup ({order.pickup_pincode})</div>
                      <div className="text-slate-200 leading-relaxed">{order.pickup_address_line}</div>
                    </div>
                  </div>
                  <div className="p-4 rounded-lg bg-cyan-500/5 border border-cyan-500/15 flex items-start gap-3">
                    <MapPin className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-bold text-xs text-cyan-400 uppercase tracking-wider mb-1">Drop ({order.drop_pincode})</div>
                      <div className="text-slate-200 leading-relaxed">{order.drop_address_line}</div>
                    </div>
                  </div>
                </div>

                {isFailed && (
                  <div className="mb-5 p-3 rounded-lg bg-rose-950/50 border border-rose-500/30 flex items-center justify-between flex-wrap gap-3 text-xs text-rose-300">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                      <span>Delivery attempt failed. Reschedule is required to re-allocate an agent.</span>
                    </div>
                    <Link to={`/customer/orders/${order.id}`} className="btn btn-sm btn-primary bg-rose-600 hover:bg-rose-500 border-none font-bold">Reschedule Now</Link>
                  </div>
                )}

                <div className="flex items-center justify-between pt-3 border-t border-white/[0.08] text-xs text-slate-400">
                  <div>
                    {order.assigned_agent ? (
                      <span>Agent: <strong className="text-cyan-300">{order.assigned_agent.name}</strong></span>
                    ) : (
                      <span className="text-amber-400">Agent assignment pending</span>
                    )}
                  </div>
                  <Link to={`/customer/orders/${order.id}`} className="flex items-center gap-1 text-indigo-400 hover:text-indigo-300 font-semibold">
                    View Live Tracking & Details <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};