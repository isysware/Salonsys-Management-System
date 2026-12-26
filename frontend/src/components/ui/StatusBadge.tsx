import React from 'react';
import { cn } from '../../lib/utils';
import { TenantStatus } from '../../types';

export type StatusVariant =
  | TenantStatus
  | 'PENDING_ACTIVATION'
  | 'PENDING_VERIFICATION'
  | 'VERIFIED'
  | 'REJECTED'
  | 'PAID'
  | 'UNPAID'
  | 'PARTIALLY_PAID';

export interface StatusBadgeProps {
  status: StatusVariant | string;
  label?: string;
  showDot?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  status,
  label,
  showDot = true,
  size = 'md',
  className,
}) => {
  const displayLabel =
    label ||
    (status === 'PENDING_ACTIVATION'
      ? 'Pending Activation'
      : status.replace(/_/g, ' '));

  const getVariantStyles = (st: string) => {
    switch (st.toUpperCase()) {
      case 'ACTIVE':
      case 'VERIFIED':
      case 'PAID':
        return {
          bg: 'bg-emerald-50/90 text-emerald-800 border-emerald-200/90',
          dot: 'bg-emerald-500',
        };
      case 'TRIAL':
      case 'TRIALING':
        return {
          bg: 'bg-sky-50/90 text-sky-800 border-sky-200/90',
          dot: 'bg-sky-500',
        };
      case 'PENDING_ACTIVATION':
      case 'PENDING_VERIFICATION':
      case 'PENDING':
      case 'GRACE':
        return {
          bg: 'bg-amber-50/90 text-amber-800 border-amber-200/90',
          dot: 'bg-amber-500',
        };
      case 'SUSPENDED':
      case 'REJECTED':
      case 'DANGER':
        return {
          bg: 'bg-rose-50/90 text-rose-800 border-rose-200/90',
          dot: 'bg-rose-500',
        };
      case 'PAST_DUE':
      case 'OVERDUE':
      case 'UNPAID':
        return {
          bg: 'bg-orange-50/90 text-orange-800 border-orange-200/90',
          dot: 'bg-orange-500',
        };
      case 'CANCELLED':
      case 'EXPIRED':
      case 'INACTIVE':
      default:
        return {
          bg: 'bg-slate-100/90 text-slate-700 border-slate-200/90',
          dot: 'bg-slate-400',
        };
    }
  };

  const style = getVariantStyles(status);

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 font-medium border rounded-full select-none capitalize tracking-normal',
        size === 'sm' && 'px-2 py-0.5 text-[11px]',
        size === 'md' && 'px-2.5 py-1 text-xs',
        style.bg,
        className
      )}
    >
      {showDot && (
        <span
          className={cn(
            'rounded-full shrink-0',
            size === 'sm' ? 'w-1.5 h-1.5' : 'w-2 h-2',
            style.dot
          )}
          aria-hidden="true"
        />
      )}
      <span>{displayLabel}</span>
    </span>
  );
};
