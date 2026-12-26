/**
 * SalonSys SaaS Platform Portal — Subscription Price History Card
 * 
 * Displays current contract rate, custom negotiated flags, scheduled price adjustments,
 * active temporary discounts, and a complete chronological price history audit trail.
 */

import React from 'react';
import {
  Subscription,
  SubscriptionPriceHistoryEntry,
  SubscriptionPriceHistoryType,
} from '../../../domain/types';
import { formatPKR } from '../../../domain/calculations/money';
import { formatDisplayDate } from '../../../domain/calculations/dates';
import { isTemporaryDiscountActive } from '../../../domain/calculations/pricingAdjustments';
import {
  Tag,
  Clock,
  CheckCircle2,
  AlertCircle,
  ArrowUpRight,
  ArrowDownRight,
  Calendar,
  Sparkles,
  UserCheck,
  Percent,
  History,
} from 'lucide-react';

export interface SubscriptionPriceHistoryCardProps {
  subscription: Subscription;
  currentDate?: string;
  className?: string;
  onOpenAdjustModal?: () => void;
}

function getPriceChangeBadge(type: SubscriptionPriceHistoryType): {
  label: string;
  bg: string;
  text: string;
  border: string;
} {
  switch (type) {
    case 'MANUAL_ADJUSTMENT':
      return { label: 'Manual Adjustment', bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200' };
    case 'CUSTOM_NEGOTIATION':
      return { label: 'Custom Negotiated Rate', bg: 'bg-amber-50', text: 'text-amber-800', border: 'border-amber-200' };
    case 'GLOBAL_MIGRATION':
      return { label: 'Global Version Migration', bg: 'bg-indigo-50', text: 'text-indigo-700', border: 'border-indigo-200' };
    case 'TEMPORARY_DISCOUNT_APPLIED':
      return { label: 'Temporary Discount', bg: 'bg-teal-50', text: 'text-teal-700', border: 'border-teal-200' };
    case 'TEMPORARY_DISCOUNT_REMOVED':
      return { label: 'Discount Removed', bg: 'bg-rose-50', text: 'text-rose-700', border: 'border-rose-200' };
    case 'TEMPORARY_DISCOUNT_EXPIRED':
      return { label: 'Discount Expired', bg: 'bg-slate-100', text: 'text-slate-600', border: 'border-slate-200' };
    default:
      return { label: 'Price Change', bg: 'bg-slate-50', text: 'text-slate-700', border: 'border-slate-200' };
  }
}

export const SubscriptionPriceHistoryCard: React.FC<SubscriptionPriceHistoryCardProps> = ({
  subscription,
  currentDate = '2026-11-02',
  className = '',
  onOpenAdjustModal,
}) => {
  const isCustomRate = subscription.customBasePricePaisa !== undefined;
  const tempDiscount = subscription.temporaryDiscount;
  const isDiscountActive = tempDiscount ? isTemporaryDiscountActive(tempDiscount, currentDate) : false;
  const scheduledAdj = subscription.scheduledPriceAdjustment;
  const historyEntries = subscription.priceHistory || [];

  return (
    <div className={`bg-white rounded-xl border border-rose-100/80 shadow-xs overflow-hidden ${className}`}>
      {/* Header */}
      <div className="px-5 py-4 bg-gradient-to-r from-rose-50/70 via-white to-pink-50/30 border-b border-rose-100/60 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-rose-100 text-[#9D2558] flex items-center justify-center">
            <Tag className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-800">Subscription Pricing & Contract Rate</h3>
            <p className="text-xs text-slate-500">Commercial billing terms, scheduled shifts and price history</p>
          </div>
        </div>
        {onOpenAdjustModal && (
          <button
            type="button"
            onClick={onOpenAdjustModal}
            className="px-3 py-1.5 text-xs font-medium text-white bg-[#9D2558] hover:bg-[#801D48] rounded-lg shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Tag className="w-3.5 h-3.5" />
            Adjust Price
          </button>
        )}
      </div>

      <div className="p-5 space-y-4">
        {/* Active Rate Summary Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-3.5 rounded-lg bg-rose-50/40 border border-rose-100/70">
            <span className="text-[11px] font-medium text-slate-500 uppercase tracking-wider block mb-1">
              Contract Monthly Rate
            </span>
            <div className="text-lg font-bold text-slate-900 tabular-nums">
              {formatPKR(subscription.contractMonthlyPaisa)}
              <span className="text-xs font-normal text-slate-500 ml-1">/ month</span>
            </div>
            {isCustomRate && (
              <span className="inline-flex items-center gap-1 mt-1.5 text-[10px] font-medium text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                <Sparkles className="w-2.5 h-2.5" /> Custom Negotiated Fee
              </span>
            )}
          </div>

          <div className="p-3.5 rounded-lg bg-slate-50/80 border border-slate-200/80">
            <span className="text-[11px] font-medium text-slate-500 uppercase tracking-wider block mb-1">
              Billing Cycle
            </span>
            <div className="text-sm font-semibold text-slate-800">
              {subscription.billingCycle === 'ANNUAL' ? 'Annual (12 Months)' : 'Monthly Recurring'}
            </div>
            <span className="text-xs text-slate-500 block mt-1">
              Anchored Day: {Number(subscription.currentPeriodStart.slice(-2)) || 1} of month
            </span>
          </div>

          <div className="p-3.5 rounded-lg bg-slate-50/80 border border-slate-200/80">
            <span className="text-[11px] font-medium text-slate-500 uppercase tracking-wider block mb-1">
              Plan Version
            </span>
            <div className="text-sm font-semibold text-slate-800">
              {subscription.planCode} (v{subscription.planVersionId?.split('-v')?.[1] || '1'})
            </div>
            <span className="text-xs text-slate-500 block mt-1">
              {subscription.extraBranches ? `+${subscription.extraBranches} Extra Branches` : 'Single location'}
            </span>
          </div>
        </div>

        {/* Scheduled Price Adjustment Notice */}
        {scheduledAdj && (
          <div className="p-3.5 rounded-lg bg-blue-50/70 border border-blue-200 flex items-start gap-3">
            <Clock className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
            <div className="text-xs space-y-1 flex-1">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-blue-900">
                  Scheduled Price Adjustment Pending
                </span>
                <span className="text-[11px] font-medium text-blue-700 bg-blue-100 px-2 py-0.5 rounded-full">
                  Effective {formatDisplayDate(scheduledAdj.effectiveDate)}
                </span>
              </div>
              <p className="text-blue-800">
                Monthly rate will adjust from{' '}
                <strong className="tabular-nums">{formatPKR(subscription.contractMonthlyPaisa)}</strong> to{' '}
                <strong className="tabular-nums">{formatPKR(scheduledAdj.newMonthlyPaisa)}</strong> on renewal cycle.
              </p>
              <p className="text-blue-600 text-[11px]">
                Reason: {scheduledAdj.reason} &bull; Authorized by: {scheduledAdj.actor}
              </p>
            </div>
          </div>
        )}

        {/* Active / Scheduled Temporary Discount Banner */}
        {tempDiscount && (
          <div className={`p-3.5 rounded-lg border flex items-start gap-3 ${
            isDiscountActive
              ? 'bg-emerald-50/60 border-emerald-200'
              : 'bg-slate-50 border-slate-200 text-slate-600'
          }`}>
            <Percent className={`w-5 h-5 shrink-0 mt-0.5 ${isDiscountActive ? 'text-emerald-600' : 'text-slate-400'}`} />
            <div className="text-xs space-y-1 flex-1">
              <div className="flex items-center justify-between">
                <span className={`font-semibold ${isDiscountActive ? 'text-emerald-900' : 'text-slate-700'}`}>
                  Temporary Promotional Discount {isDiscountActive ? '(Active)' : '(Expired)'}
                </span>
                <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                  isDiscountActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                }`}>
                  {formatDisplayDate(tempDiscount.startDate)} to {formatDisplayDate(tempDiscount.endDate)}
                </span>
              </div>
              <p className={isDiscountActive ? 'text-emerald-800' : 'text-slate-600'}>
                Benefit:{' '}
                {tempDiscount.discountType === 'PERCENTAGE'
                  ? `${tempDiscount.percentValue}% discount applied at renewal`
                  : `${formatPKR(tempDiscount.discountPaisa)} fixed concession`}
                {tempDiscount.reason ? ` (${tempDiscount.reason})` : ''}
              </p>
            </div>
          </div>
        )}

        {/* Price History Timeline */}
        <div className="pt-2">
          <div className="flex items-center justify-between mb-2.5">
            <h4 className="text-xs font-semibold text-slate-700 flex items-center gap-1.5 uppercase tracking-wider">
              <History className="w-3.5 h-3.5 text-slate-400" />
              Contract Price History ({historyEntries.length})
            </h4>
          </div>

          {historyEntries.length === 0 ? (
            <div className="p-4 text-center rounded-lg bg-slate-50 border border-slate-100 text-xs text-slate-500">
              No historical price modifications on this subscription. Contract is on its baseline agreement.
            </div>
          ) : (
            <div className="border border-slate-200 rounded-lg overflow-hidden divide-y divide-slate-100">
              {historyEntries.slice().reverse().map((entry) => {
                const badge = getPriceChangeBadge(entry.type);
                const isIncrease = entry.newMonthlyPaisa > entry.oldMonthlyPaisa;
                const isDecrease = entry.newMonthlyPaisa < entry.oldMonthlyPaisa;
                const deltaPaisa = Math.abs(entry.newMonthlyPaisa - entry.oldMonthlyPaisa);

                return (
                  <div key={entry.id} className="p-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50/70 transition-colors">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-medium border ${badge.bg} ${badge.text} ${badge.border}`}>
                          {badge.label}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {formatDisplayDate(entry.effectiveDate || entry.createdAt)}
                        </span>
                        {entry.type === 'CUSTOM_NEGOTIATION' && (
                          <span className="text-[10px] bg-amber-50 text-amber-700 px-1.5 py-0.2 rounded border border-amber-200">
                            Custom Rate
                          </span>
                        )}
                      </div>
                      <p className="text-slate-600 text-xs">
                        {entry.reason}
                      </p>
                      <span className="text-[11px] text-slate-400 block">
                        Authorized by: <span className="font-medium text-slate-600">{entry.actor}</span>
                      </span>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="flex items-center gap-1.5 justify-end">
                        <span className="text-slate-400 line-through text-[11px] tabular-nums">
                          {formatPKR(entry.oldMonthlyPaisa)}
                        </span>
                        <span className="text-slate-400">&rarr;</span>
                        <span className="font-bold text-slate-900 text-sm tabular-nums">
                          {formatPKR(entry.newMonthlyPaisa)}
                        </span>
                      </div>
                      {entry.oldMonthlyPaisa !== entry.newMonthlyPaisa && (
                        <div className={`text-[11px] font-medium flex items-center justify-end gap-0.5 ${
                          isIncrease ? 'text-rose-600' : isDecrease ? 'text-emerald-600' : 'text-slate-500'
                        }`}>
                          {isIncrease ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                          <span className="tabular-nums">
                            {isIncrease ? '+' : '-'}{formatPKR(deltaPaisa)} / mo
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
