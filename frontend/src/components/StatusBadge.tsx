import React from 'react';
import type { OrderStatus } from '../api/types';

interface StatusBadgeProps {
  status: OrderStatus;
  size?: 'sm' | 'md' | 'lg';
}

const statusConfig: Record<OrderStatus, { label: string; className: string }> = {
  CREATED: { label: 'Created', className: 'badge-created' },
  ASSIGNED: { label: 'Assigned', className: 'badge-assigned' },
  PICKED_UP: { label: 'Picked Up', className: 'badge-picked_up' },
  IN_TRANSIT: { label: 'In Transit', className: 'badge-in_transit' },
  OUT_FOR_DELIVERY: { label: 'Out for Delivery', className: 'badge-out_for_delivery' },
  DELIVERED: { label: 'Delivered', className: 'badge-delivered' },
  FAILED: { label: 'Failed', className: 'badge-failed' },
  RESCHEDULED: { label: 'Rescheduled', className: 'badge-rescheduled' },
  CANCELLED: { label: 'Cancelled', className: 'badge-cancelled' },
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, size = 'md' }) => {
  const config = statusConfig[status] || { label: status, className: 'badge-created' };
  
  // Note: index.css uses !important for .badge padding/font-size. 
  // We apply a subtle scale for sm/lg instead of conflicting padding classes.
  const sizeClass = size === 'sm' ? 'scale-90 origin-left' : size === 'lg' ? 'scale-110 origin-left' : '';

  return (
    <span className={`badge ${config.className} ${sizeClass}`}>
      <span className="badge-dot animate-pulse-subtle" />
      {config.label}
    </span>
  );
};