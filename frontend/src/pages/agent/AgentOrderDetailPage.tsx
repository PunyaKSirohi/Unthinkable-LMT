import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { api } from '../../api/client';
import type { Order, OrderStatus, FailureReasonCode } from '../../api/types';
import { StatusBadge } from '../../components/StatusBadge';
import { TrackingTimeline } from '../../components/TrackingTimeline';
import { Modal } from '../../components/Modal';
import { Truck, MapPin, Scale, ArrowLeft, CheckCircle2, AlertTriangle, Send, Package, ShieldAlert } from 'lucide-react';

export const AgentOrderDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const [isFailedModalOpen, setIsFailedModalOpen] = useState(false);
  const [failureCode, setFailureCode] = useState<FailureReasonCode>('CUSTOMER_UNAVAILABLE');
  const [failureReasonNotes, setFailureReasonNotes] = useState('');

  const fetchOrder = async () => {
    if (!id) return;
    setLoading(true); setError(null);
    try {
      setOrder(await api.getOrderDetail(id));
    } catch (err: any) {
      setError(err?.error?.message || 'Failed to load order.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void fetchOrder(); }, [id]);

  const handleAdvanceStatus = async (nextStatus: OrderStatus) => {
    if (!id) return;
    setUpdatingStatus(true); setActionError(null);
    try {
      await api.updateOrderStatus(id, { status: nextStatus, reason: `Status advanced by delivery agent to ${nextStatus}` });
      await fetchOrder();
    } catch (err: any) {
      setActionError(err?.error?.message || 'Status update rejected by state machine.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleConfirmFailed = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    setUpdatingStatus(true); setActionError(null);
    try {
      await api.updateOrderStatus(id, { status: 'FAILED', failure_code: failureCode, reason: failureReasonNotes || `Delivery failed due to ${failureCode}` });
      setIsFailedModalOpen(false);
      await fetchOrder();
    } catch (err: any) {
      setActionError(err?.error?.message || 'Failed to report delivery failure.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  if (loading) {
    return (
      <div className="py-20 text-center text-slate-400">
        <div className="w-8 h-8 border-2 border-cyan-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-xs font-mono">Loading order delivery view...</p>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="max-w-2xl mx-auto py-12 text-center glass-card p-6">
        <ShieldAlert className="w-12 h-12 text-rose-500 mx-auto mb-3" />
        <h2 className="text-xl font-bold text-white mb-2">Order Unavailable</h2>
        <p className="text-xs text-slate-400 mb-6">{error || 'Order not found or unassigned.'}</p>
        <Link to="/agent/dashboard" className="btn btn-secondary btn-sm">Back to Dashboard</Link>
      </div>
    );
  }

  const renderActionControls = () => {
    const btnBase = "btn px-5 py-3 gap-2 font-bold shadow-lg";
    switch (order.status) {
      case 'ASSIGNED':
        return (
          <button onClick={() => handleAdvanceStatus('PICKED_UP')} disabled={updatingStatus} className={`${btnBase} btn-primary`}>
            <Package className="w-4 h-4" /> Confirm Package Picked Up
          </button>
        );
      case 'PICKED_UP':
        return (
          <div className="flex items-center gap-3 flex-wrap">
            <button onClick={() => handleAdvanceStatus('IN_TRANSIT')} disabled={updatingStatus} className={`${btnBase} bg-cyan-600 hover:bg-cyan-500 text-white`}>
              <Send className="w-4 h-4" /> Mark In Transit
            </button>
            <button onClick={() => setIsFailedModalOpen(true)} disabled={updatingStatus} className="btn btn-secondary px-5 py-3 gap-2 text-rose-400 hover:bg-rose-950/40 border-rose-500/30 font-semibold">
              <AlertTriangle className="w-4 h-4" /> Report Failed
            </button>
          </div>
        );
      case 'IN_TRANSIT':
        return (
          <div className="flex items-center gap-3 flex-wrap">
            <button onClick={() => handleAdvanceStatus('OUT_FOR_DELIVERY')} disabled={updatingStatus} className={`${btnBase} bg-amber-600 hover:bg-amber-500 text-white`}>
              <Truck className="w-4 h-4" /> Mark Out for Delivery
            </button>
            <button onClick={() => setIsFailedModalOpen(true)} disabled={updatingStatus} className="btn btn-secondary px-5 py-3 gap-2 text-rose-400 hover:bg-rose-950/40 border-rose-500/30 font-semibold">
              <AlertTriangle className="w-4 h-4" /> Report Failed
            </button>
          </div>
        );
      case 'OUT_FOR_DELIVERY':
        return (
          <div className="flex items-center gap-3 flex-wrap">
            <button onClick={() => handleAdvanceStatus('DELIVERED')} disabled={updatingStatus} className={`${btnBase} btn-success text-white`}>
              <CheckCircle2 className="w-4 h-4" /> Confirm Handover & DELIVERED
            </button>
            <button onClick={() => setIsFailedModalOpen(true)} disabled={updatingStatus} className="btn btn-secondary px-5 py-3 gap-2 text-rose-400 hover:bg-rose-950/40 border-rose-500/30 font-semibold">
              <AlertTriangle className="w-4 h-4" /> Mark Attempt Failed
            </button>
          </div>
        );
      case 'DELIVERED':
        return (
          <div className="p-3 rounded-lg bg-emerald-950/40 border border-emerald-500/30 text-emerald-300 text-xs font-semibold flex items-center gap-2 w-fit">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" /> Order delivered successfully! Terminal state reached.
          </div>
        );
      case 'FAILED':
        return (
          <div className="p-3 rounded-lg bg-rose-950/40 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2 w-fit">
            <AlertTriangle className="w-4 h-4 text-rose-400" /> Marked as Failed. Awaiting customer reschedule action.
          </div>
        );
      default: return null;
    }
  };

  return (
    <div className="max-w-5xl mx-auto py-10 flex flex-col gap-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <Link to="/agent/dashboard" className="flex items-center gap-2 text-sm text-slate-400 hover:text-white transition font-medium">
          <ArrowLeft className="w-4 h-4" /> Back to Agent Deliveries
        </Link>
      </div>

      <div className="glass-card p-6 flex flex-col gap-5">
        <div className="flex items-start justify-between flex-wrap gap-4 pb-5 border-b border-white/10">
          <div>
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-3xl font-mono font-extrabold text-white">{order.order_number}</h1>
              <StatusBadge status={order.status} size="lg" />
            </div>
            <div className="text-sm text-slate-400 mt-2">
              Customer: <strong className="text-slate-200">{order.customer?.name}</strong> • Phone: <strong className="text-cyan-300">{order.customer?.phone}</strong>
            </div>
          </div>
          <div className="text-right">
            <div className="text-3xl font-extrabold text-emerald-400 font-mono">₹{Number(order.total_charge).toFixed(2)}</div>
            <div className="text-xs text-amber-300 font-bold font-mono mt-1">Payment: {order.payment_type}</div>
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">Delivery Lifecycle Advancement:</div>
          {renderActionControls()}
          {actionError && (
            <div className="p-4 rounded-lg bg-rose-950/50 border border-rose-500/30 text-rose-300 text-sm">{actionError}</div>
          )}
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        <div className="glass-card p-6 flex flex-col gap-3">
          <div className="flex items-center gap-2 text-indigo-400 font-bold text-sm uppercase tracking-wider">
            <MapPin className="w-4 h-4" /> Pickup Origin
          </div>
          <div className="font-mono text-base font-bold text-white">PIN: {order.pickup_pincode}</div>
          <div className="text-sm text-slate-300 leading-relaxed">{order.pickup_address_line}</div>
          <div className="text-xs text-slate-400 pt-3 border-t border-white/[0.08]">
            Zone: <strong className="text-indigo-300">{order.pickup_zone?.name}</strong> ({order.pickup_zone?.code})
          </div>
        </div>
        <div className="glass-card p-6 flex flex-col gap-3">
          <div className="flex items-center gap-2 text-cyan-400 font-bold text-sm uppercase tracking-wider">
            <MapPin className="w-4 h-4" /> Drop Destination
          </div>
          <div className="font-mono text-base font-bold text-white">PIN: {order.drop_pincode}</div>
          <div className="text-sm text-slate-300 leading-relaxed">{order.drop_address_line}</div>
          <div className="text-xs text-slate-400 pt-3 border-t border-white/[0.08]">
            Zone: <strong className="text-cyan-300">{order.drop_zone?.name}</strong> ({order.drop_zone?.code})
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 flex flex-col gap-6">
          <div className="glass-card p-6 flex flex-col gap-4">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Scale className="w-5 h-5 text-indigo-400" /> Package Specifications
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
                <div className="text-slate-400 mb-1">Chargeable Slab</div>
                <div className="font-mono font-bold text-cyan-300 text-sm">{order.chargeable_weight_kg} kg</div>
              </div>
              <div className="p-4 rounded-lg bg-white/[0.03] border border-white/[0.08]">
                <div className="text-slate-400 mb-1">Order Type</div>
                <div className="font-mono font-bold text-white text-sm">{order.order_type}</div>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 sticky top-24">
          <div className="glass-card p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between pb-4 border-b border-white/10">
              <h3 className="font-bold text-white text-base">Status Progression History</h3>
              <span className="text-xs font-mono text-slate-400 font-bold">IMMUTABLE</span>
            </div>
            <TrackingTimeline timeline={order.status_history || []} currentStatus={order.status} showActorDetails={true} />
          </div>
        </div>
      </div>

      <Modal isOpen={isFailedModalOpen} onClose={() => setIsFailedModalOpen(false)} title="Record Delivery Attempt Failure">
        <form onSubmit={handleConfirmFailed} className="flex flex-col gap-4">
          <p className="text-xs text-slate-300 leading-relaxed">Select a structured failure reason code. The customer will be immediately notified to reschedule.</p>
          <div className="flex flex-col gap-2">
            <label className="form-label">Failure Reason Code</label>
            <select value={failureCode} onChange={(e) => setFailureCode(e.target.value as FailureReasonCode)} className="form-select font-semibold">
              <option value="CUSTOMER_UNAVAILABLE">Customer Unavailable / Door Locked</option>
              <option value="ADDRESS_NOT_FOUND">Address Not Found / Incorrect Address</option>
              <option value="CUSTOMER_REFUSED">Customer Refused Package</option>
              <option value="PACKAGE_DAMAGED">Package Damaged in Transit</option>
              <option value="COD_PAYMENT_ISSUE">COD Payment Declined / Issue</option>
              <option value="OTHER">Other Operational Exception</option>
            </select>
          </div>
          <div className="flex flex-col gap-2">
            <label className="form-label">Additional Operator Notes</label>
            <textarea rows={3} value={failureReasonNotes} onChange={(e) => setFailureReasonNotes(e.target.value)} placeholder="e.g. Called customer 3 times, phone switched off." className="form-textarea" />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setIsFailedModalOpen(false)} className="btn btn-secondary btn-sm">Cancel</button>
            <button type="submit" disabled={updatingStatus} className="btn btn-danger btn-sm font-bold">
              {updatingStatus ? 'Logging Failure...' : 'Confirm Delivery Failed'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};