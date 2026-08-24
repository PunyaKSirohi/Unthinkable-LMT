import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { api } from '../../api/client';
import type { Order } from '../../api/types';
import { StatusBadge } from '../../components/StatusBadge';
import { TrackingTimeline } from '../../components/TrackingTimeline';
import { Modal } from '../../components/Modal';
import { MapPin, Scale, DollarSign, User, RotateCcw, XCircle, ArrowLeft, Clock, ShieldAlert, Phone } from 'lucide-react';

export const CustomerOrderDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [isRescheduleOpen, setIsRescheduleOpen] = useState(false);
  const [newDeliveryDate, setNewDeliveryDate] = useState(() => {
    const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1); return tomorrow.toISOString().split('T')[0];
  });
  const [rescheduleLoading, setRescheduleLoading] = useState(false);
  const [rescheduleError, setRescheduleError] = useState<string | null>(null);

  const [isCancelOpen, setIsCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('Change of plans');
  const [cancelLoading, setCancelLoading] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const fetchOrder = async () => {
    if (!id) return;
    setLoading(true); setError(null);
    try {
      setOrder(await api.getOrderDetail(id));
    } catch (err: any) {
      setError(err?.error?.message || 'Failed to load order details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void fetchOrder(); }, [id]);

  const handleReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !newDeliveryDate) return;
    setRescheduleLoading(true); setRescheduleError(null);
    try {
      await api.rescheduleOrder(id, newDeliveryDate);
      setIsRescheduleOpen(false); await fetchOrder();
    } catch (err: any) {
      setRescheduleError(err?.error?.message || 'Reschedule failed.');
    } finally {
      setRescheduleLoading(false);
    }
  };

  const handleCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    setCancelLoading(true); setCancelError(null);
    try {
      await api.cancelOrder(id, cancelReason);
      setIsCancelOpen(false); await fetchOrder();
    } catch (err: any) {
      setCancelError(err?.error?.message || 'Cancellation failed.');
    } finally {
      setCancelLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="py-20 text-center text-slate-400">
        <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-xs font-mono">Loading order tracking...</p>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="max-w-2xl mx-auto py-12 text-center glass-card">
        <ShieldAlert className="w-12 h-12 text-rose-500 mx-auto mb-3" />
        <h2 className="text-xl font-bold text-white mb-2">Order Not Found</h2>
        <p className="text-xs text-slate-400 mb-6">{error || 'The requested order could not be retrieved.'}</p>
        <Link to="/customer/orders" className="btn btn-secondary btn-sm">Back to My Orders</Link>
      </div>
    );
  }

  const isFailed = order.status === 'FAILED';
  const canCancel = ['CREATED', 'ASSIGNED'].includes(order.status);

  return (
    <div className="max-w-5xl mx-auto py-10 flex flex-col gap-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <Link to="/customer/orders" className="flex items-center gap-2 text-sm text-slate-400 hover:text-white transition font-medium">
          <ArrowLeft className="w-4 h-4" /> Back to Orders List
        </Link>
        <div className="flex items-center gap-3">
          {isFailed && (
            <button onClick={() => setIsRescheduleOpen(true)} className="btn btn-primary bg-rose-600 hover:bg-rose-500 border-none font-bold">
              <RotateCcw className="w-4 h-4" /> Reschedule Delivery
            </button>
          )}
          {canCancel && (
            <button onClick={() => setIsCancelOpen(true)} className="btn btn-secondary text-rose-300 hover:bg-rose-950/40 border-rose-500/30">
              <XCircle className="w-4 h-4" /> Cancel Order
            </button>
          )}
        </div>
      </div>

      <div className="glass-card p-7 flex flex-col gap-6">
        <div className="flex items-start justify-between flex-wrap gap-5 pb-6 border-b border-white/10">
          <div>
            <div className="flex items-center gap-4">
              <h1 className="text-3xl font-mono font-extrabold text-white">{order.order_number}</h1>
              <StatusBadge status={order.status} size="lg" />
            </div>
            <div className="text-sm text-slate-400 mt-2 flex items-center gap-3 flex-wrap">
              <span>Placed: <strong className="text-slate-200">{new Date(order.created_at).toLocaleString('en-IN')}</strong></span>
              {order.scheduled_delivery_date && <span>• Scheduled: <strong className="text-cyan-300">{order.scheduled_delivery_date}</strong></span>}
              <span>• Type: <strong className="text-slate-200">{order.order_type}</strong></span>
              <span>• Payment: <strong className="text-slate-200">{order.payment_type}</strong></span>
            </div>
          </div>
          <div className="text-right">
            <div className="text-3xl font-extrabold text-emerald-400 font-mono">₹{Number(order.total_charge).toFixed(2)}</div>
            <div className="text-xs text-slate-400 mt-1">Total Billed Amount</div>
          </div>
        </div>

        {isFailed && (
          <div className="p-5 rounded-lg bg-rose-950/50 border border-rose-500/40 flex items-center justify-between flex-wrap gap-4">
            <div className="flex items-center gap-4">
              <ShieldAlert className="w-6 h-6 text-rose-400 shrink-0" />
              <div>
                <h4 className="text-base font-bold text-rose-200">Delivery Attempt Failed</h4>
                <p className="text-sm text-rose-300/90 mt-0.5">Your delivery could not be completed. Please reschedule with a suitable future date.</p>
              </div>
            </div>
            <button onClick={() => setIsRescheduleOpen(true)} className="btn btn-primary bg-rose-600 hover:bg-rose-500 border-none font-bold">
              <RotateCcw className="w-4 h-4" /> Reschedule Date
            </button>
          </div>
        )}
      </div>

      <div className="grid lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 flex flex-col gap-6">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="glass-card p-6 flex flex-col gap-2">
              <div className="flex items-center gap-2 text-indigo-400 font-bold text-xs uppercase tracking-wider mb-1">
                <MapPin className="w-4 h-4" /> Pickup Location
              </div>
              <div className="text-sm font-bold text-white">PIN: <span className="font-mono">{order.pickup_pincode}</span> ({order.pickup_zone?.name || 'Origin Zone'})</div>
              <div className="text-sm text-slate-300 leading-relaxed">{order.pickup_address_line}</div>
            </div>
            <div className="glass-card p-6 flex flex-col gap-2">
              <div className="flex items-center gap-2 text-cyan-400 font-bold text-xs uppercase tracking-wider mb-1">
                <MapPin className="w-4 h-4" /> Destination
              </div>
              <div className="text-sm font-bold text-white">PIN: <span className="font-mono">{order.drop_pincode}</span> ({order.drop_zone?.name || 'Destination Zone'})</div>
              <div className="text-sm text-slate-300 leading-relaxed">{order.drop_address_line}</div>
            </div>
          </div>

          <div className="glass-card p-6 flex flex-col gap-4">
            <h3 className="text-base font-bold text-white flex items-center gap-3">
              <User className="w-5 h-5 text-cyan-400" /> Delivery Agent Information
            </h3>
            {order.assigned_agent ? (
              <div className="flex items-center justify-between p-4 rounded-lg bg-white/[0.03] border border-white/10">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-full bg-cyan-600/20 border border-cyan-500/30 flex items-center justify-center font-bold text-cyan-300 text-lg">
                    {order.assigned_agent.name.charAt(0)}
                  </div>
                  <div>
                    <div className="text-base font-bold text-white">{order.assigned_agent.name}</div>
                    <div className="text-sm text-slate-400 flex items-center gap-2 mt-0.5">
                      <Phone className="w-3.5 h-3.5 text-slate-500" /> <span>{order.assigned_agent.phone}</span>
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <span className="tag-code">{order.assignment_type || 'AUTO'} ALLOCATED</span>
                </div>
              </div>
            ) : (
              <div className="p-5 text-center text-sm text-amber-400/90 rounded-lg bg-amber-950/20 border border-amber-500/20">
                Agent assignment is currently pending dispatch allocation.
              </div>
            )}
          </div>

          <div className="glass-card p-6 flex flex-col gap-4">
            <h3 className="text-base font-bold text-white flex items-center gap-3">
              <Scale className="w-5 h-5 text-indigo-400" /> Package & Volumetric Specifications
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
              <div className="p-4 rounded-lg bg-white/[0.03] border border-white/[0.08]">
                <div className="text-slate-400 mb-1">Dimensions</div>
                <div className="font-mono font-bold text-white text-sm">{order.length_cm}×{order.breadth_cm}×{order.height_cm} cm</div>
              </div>
              <div className="p-4 rounded-lg bg-white/[0.03] border border-white/[0.08]">
                <div className="text-slate-400 mb-1">Actual Weight</div>
                <div className="font-mono font-bold text-white text-sm">{order.actual_weight_kg} kg</div>
              </div>
              <div className="p-4 rounded-lg bg-white/[0.03] border border-white/[0.08]">
                <div className="text-slate-400 mb-1">Volumetric Wt</div>
                <div className="font-mono font-bold text-cyan-300 text-sm">{order.volumetric_weight_kg} kg</div>
              </div>
              <div className="p-4 rounded-lg bg-indigo-950/30 border border-indigo-500/30">
                <div className="text-indigo-300 mb-1 font-semibold">Chargeable Slab</div>
                <div className="font-mono font-extrabold text-indigo-100 text-sm">{order.chargeable_weight_kg} kg</div>
              </div>
            </div>
          </div>

          <div className="glass-card p-6 flex flex-col gap-4">
            <h3 className="text-base font-bold text-white flex items-center gap-3">
              <DollarSign className="w-5 h-5 text-emerald-400" /> Rate Card & Price Summary
            </h3>
            <div className="flex flex-col gap-3 text-sm">
              <div className="flex justify-between text-slate-300">
                <span>Base & Slab Freight Charge:</span>
                <span className="font-mono font-semibold">₹{Number(order.freight_charge).toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>COD Handling Surcharge ({order.payment_type}):</span>
                <span className="font-mono font-semibold text-amber-300">₹{Number(order.cod_surcharge).toFixed(2)}</span>
              </div>
              <div className="pt-3 border-t border-white/10 flex justify-between items-baseline text-base font-bold text-white">
                <span>Final Total Charge:</span>
                <span className="text-emerald-400 font-mono text-2xl font-extrabold">₹{Number(order.total_charge).toFixed(2)}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 sticky top-24">
          <div className="glass-card p-6 flex flex-col gap-5">
            <div className="flex items-center justify-between pb-4 border-b border-white/10">
              <h3 className="font-bold text-white text-base flex items-center gap-2">
                <Clock className="w-5 h-5 text-indigo-400" /> Live Tracking Timeline
              </h3>
              <span className="text-xs font-mono text-slate-400 font-bold">IMMUTABLE LOG</span>
            </div>
            <TrackingTimeline timeline={order.status_history || []} currentStatus={order.status} onRescheduleClick={() => setIsRescheduleOpen(true)} />
          </div>
        </div>
      </div>

      <Modal isOpen={isRescheduleOpen} onClose={() => setIsRescheduleOpen(false)} title="Reschedule Failed Delivery">
        <form onSubmit={handleReschedule} className="flex flex-col gap-4">
          <p className="text-xs text-slate-300 leading-relaxed">Select a new delivery date. The auto-assignment engine will automatically re-run to allocate an available delivery agent.</p>
          {rescheduleError && <div className="p-3 rounded-lg bg-rose-950/50 border border-rose-500/40 text-rose-300 text-xs">{rescheduleError}</div>}
          <div className="form-group">
            <label className="form-label">New Scheduled Delivery Date</label>
            <input type="date" required min={new Date().toISOString().split('T')[0]} value={newDeliveryDate} onChange={(e) => setNewDeliveryDate(e.target.value)} className="form-input font-mono" />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setIsRescheduleOpen(false)} className="btn btn-secondary btn-sm">Cancel</button>
            <button type="submit" disabled={rescheduleLoading} className="btn btn-primary btn-sm bg-rose-600 hover:bg-rose-500 border-none font-bold">
              {rescheduleLoading ? 'Reassigning...' : 'Confirm Reschedule'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={isCancelOpen} onClose={() => setIsCancelOpen(false)} title="Cancel Delivery Order">
        <form onSubmit={handleCancel} className="flex flex-col gap-4">
          <p className="text-xs text-slate-300 leading-relaxed">Are you sure you want to cancel order <strong className="text-white font-mono">{order.order_number}</strong>? Cancellation is permitted before package collection.</p>
          {cancelError && <div className="p-3 rounded-lg bg-rose-950/50 border border-rose-500/40 text-rose-300 text-xs">{cancelError}</div>}
          <div className="form-group">
            <label className="form-label">Cancellation Reason</label>
            <input type="text" required value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} className="form-input" />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setIsCancelOpen(false)} className="btn btn-secondary btn-sm">Keep Order</button>
            <button type="submit" disabled={cancelLoading} className="btn btn-danger btn-sm font-bold">
              {cancelLoading ? 'Cancelling...' : 'Confirm Cancel'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};