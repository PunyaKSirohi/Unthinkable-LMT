import React from 'react';
import type { OrderStatusHistoryItem, OrderStatus } from '../api/types';
import {
  Package, UserCheck, Truck, Send, CheckCircle2, AlertTriangle, 
  RotateCcw, XCircle, Clock, ShieldAlert
} from 'lucide-react';

interface TrackingTimelineProps {
  timeline: OrderStatusHistoryItem[];
  currentStatus: OrderStatus;
  onRescheduleClick?: () => void;
  showActorDetails?: boolean;
}

const statusIcons: Record<string, React.ReactNode> = {
  CREATED: <Package className="w-4 h-4" />,
  ASSIGNED: <UserCheck className="w-4 h-4" />,
  PICKED_UP: <Truck className="w-4 h-4" />,
  IN_TRANSIT: <Send className="w-4 h-4" />,
  OUT_FOR_DELIVERY: <Truck className="w-4 h-4" />,
  DELIVERED: <CheckCircle2 className="w-4 h-4" />,
  FAILED: <AlertTriangle className="w-4 h-4" />,
  RESCHEDULED: <RotateCcw className="w-4 h-4" />,
  CANCELLED: <XCircle className="w-4 h-4" />,
};

const statusLabels: Record<string, string> = {
  CREATED: 'Order Placed & Quoted',
  ASSIGNED: 'Delivery Agent Allocated',
  PICKED_UP: 'Package Picked Up from Origin',
  IN_TRANSIT: 'Package In Transit to Hub/Destination',
  OUT_FOR_DELIVERY: 'Out for Final Delivery',
  DELIVERED: 'Package Successfully Delivered',
  FAILED: 'Delivery Attempt Failed',
  RESCHEDULED: 'Delivery Rescheduled by Customer',
  CANCELLED: 'Order Cancelled',
};

export const TrackingTimeline: React.FC<TrackingTimelineProps> = ({
  timeline,
  onRescheduleClick,
  showActorDetails = false,
}) => {
  if (!timeline || timeline.length === 0) {
    return (
      <div className="p-4 text-center text-slate-400 text-sm glass-panel">
        No tracking history recorded yet.
      </div>
    );
  }

  const sortedTimeline = [...timeline].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  );

  return (
    <div className="timeline-stepper">
      {sortedTimeline.map((item, index) => {
        const isLast = index === sortedTimeline.length - 1;
        const isFailed = item.to_status === 'FAILED';
        const isDelivered = item.to_status === 'DELIVERED';

        let stepClass = 'timeline-step';
        if (isFailed) stepClass += ' failed';
        else if (isDelivered) stepClass += ' completed';
        else if (isLast) stepClass += ' active';
        else stepClass += ' completed';

        const formattedDate = new Date(item.created_at).toLocaleString('en-IN', {
          dateStyle: 'medium',
          timeStyle: 'short',
        });

        return (
          <div key={item.id || index} className={stepClass}>
            {!isLast && <div className="timeline-step-line" />}
            <div className="timeline-step-icon">
              {statusIcons[item.to_status] || <Clock className="w-4 h-4" />}
            </div>

            <div className="timeline-step-content">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h4 className="text-sm font-semibold text-white">
                  {statusLabels[item.to_status] || item.to_status}
                </h4>
                <span className="text-xs text-slate-400 font-mono flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {formattedDate}
                </span>
              </div>

              {item.reason && (
                <p className="text-xs text-slate-300 mt-1 bg-white/5 p-2 rounded border border-white/[0.08]">
                  <span className="text-slate-400 font-medium">Note: </span>
                  {item.reason}
                </p>
              )}

              {item.metadata?.failure_code && (
                <div className="mt-2 p-2.5 rounded-lg bg-rose-950/40 border border-rose-500/30 flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-semibold text-rose-300">
                      Reason: {String(item.metadata.failure_code).replace(/_/g, ' ')}
                    </div>
                    {onRescheduleClick && isLast && (
                      <button
                        onClick={onRescheduleClick}
                        className="mt-2 btn btn-sm btn-primary bg-rose-600 hover:bg-rose-500 border-none"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Reschedule Delivery Now
                      </button>
                    )}
                  </div>
                </div>
              )}

              {showActorDetails && item.actor_role && (
                <div className="text-[11px] text-slate-400 font-mono mt-1">
                  Updated by: <span className="text-indigo-300 font-semibold">{item.actor_role}</span>
                  {item.changed_by_name && ` (${item.changed_by_name})`}
                  {item.metadata?.overridden && (
                    <span className="ml-2 px-1.5 py-0.5 bg-amber-500/20 text-amber-300 rounded border border-amber-500/30">
                      ADMIN OVERRIDE
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};