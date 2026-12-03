/**
 * SalonSys SaaS Platform Portal — Change Subscription Price Modal
 * 
 * Commercial price adjustment workflow:
 * - Current vs Proposed monthly contract price
 * - Immediate (prorated charge or credit) vs Next-Renewal timing
 * - Custom negotiated contract rate flag
 * - Optional temporary promotional / goodwill discount
 * - Strict 0 setup fee invariant & customer advance credit on decrease
 * - Mandatory audit justification & authorized approver attribution
 */

import React, { useState, useMemo, useEffect } from 'react';
import {
  Subscription,
  PriceAdjustmentTiming,
} from '../../../domain/types';
import { usePlatformStore } from '../../../store/PlatformStore';
import { selectCurrentPortalUser } from '../../../domain/selectors';
import { formatPKR, rupeesToPaisa } from '../../../domain/calculations/money';
import { formatDisplayDate } from '../../../domain/calculations/dates';
import {
  calculatePriceAdjustmentPreview,
} from '../../../domain/calculations/pricingAdjustments';
import { SubscriptionPriceHistoryCard } from './SubscriptionPriceHistoryCard';
import {
  X,
  Tag,
  Calendar,
  AlertTriangle,
  Clock,
  Sparkles,
  Percent,
  History,
  CheckCircle2,
  TrendingUp,
  Receipt,
  Wallet,
} from 'lucide-react';

export interface ChangeSubscriptionPriceModalProps {
  subscription: Subscription | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export const ChangeSubscriptionPriceModal: React.FC<ChangeSubscriptionPriceModalProps> = ({
  subscription,
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { state, executeCommand } = usePlatformStore();
  const currentDate = state.simulationSettings?.currentDate || '2026-11-02';
  const currentUser = selectCurrentPortalUser(state);

  // Tenant associated with subscription
  const tenant = useMemo(() => {
    if (!subscription) return null;
    return (state.tenants || []).find((t) => t.id === subscription.tenantId) || null;
  }, [state.tenants, subscription]);

  // Form states
  const [proposedPriceRupees, setProposedPriceRupees] = useState<number>(0);
  const [timing, setTiming] = useState<PriceAdjustmentTiming>('NEXT_RENEWAL');
  const [isCustomNegotiated, setIsCustomNegotiated] = useState<boolean>(false);
  const [reason, setReason] = useState<string>('');
  const [operator, setOperator] = useState<string>('');
  const [showHistory, setShowHistory] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Temporary Discount Form states
  const [enableTempDiscount, setEnableTempDiscount] = useState<boolean>(false);
  const [discountType, setDiscountType] = useState<'PERCENTAGE' | 'FIXED_AMOUNT'>('PERCENTAGE');
  const [discountValue, setDiscountValue] = useState<number>(10);
  const [discountStartDate, setDiscountStartDate] = useState<string>(currentDate);
  const [discountEndDate, setDiscountEndDate] = useState<string>('');

  // Initialize form when subscription opens
  useEffect(() => {
    if (subscription) {
      const currentRupees = Math.round(subscription.contractMonthlyPaisa / 100);
      setProposedPriceRupees(currentRupees);
      setTiming('NEXT_RENEWAL');
      setIsCustomNegotiated(subscription.customBasePricePaisa !== undefined);
      setReason('');
      setOperator(currentUser?.name || 'Super Administrator');
      setShowHistory(false);
      setErrorMsg(null);
      setIsSubmitting(false);

      // Discount defaults
      setEnableTempDiscount(false);
      setDiscountType('PERCENTAGE');
      setDiscountValue(10);
      setDiscountStartDate(currentDate);
      // default end date 3 months out
      setDiscountEndDate(subscription.currentPeriodEnd);
    }
  }, [subscription, isOpen, currentUser, currentDate]);

  // Handle ESC key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Calculate proposed paisa
  const proposedPaisa = useMemo(() => {
    return Math.max(0, rupeesToPaisa(proposedPriceRupees || 0));
  }, [proposedPriceRupees]);

  // Calculate live preview
  const preview = useMemo(() => {
    if (!subscription || !tenant) return null;
    return calculatePriceAdjustmentPreview({
      subscription,
      tenant,
      newMonthlyPaisa: proposedPaisa,
      timing,
      asOfDate: currentDate,
      isCustomNegotiated,
    });
  }, [subscription, tenant, proposedPaisa, timing, currentDate, isCustomNegotiated]);

  if (!isOpen || !subscription || !tenant) return null;

  const currentMonthlyPaisa = subscription.contractMonthlyPaisa;
  const isPriceChanged = proposedPaisa !== currentMonthlyPaisa;
  const canSubmit =
    !isSubmitting &&
    reason.trim().length >= 5 &&
    (isPriceChanged || enableTempDiscount) &&
    (preview ? preview.isValid : false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      // 1. If price changed, dispatch ADJUST_SUBSCRIPTION_PRICE
      if (isPriceChanged) {
        const result = executeCommand({
          type: 'ADJUST_SUBSCRIPTION_PRICE',
          payload: {
            subscriptionId: subscription.id,
            newMonthlyPaisa: proposedPaisa,
            timing,
            effectiveDate: timing === 'NEXT_RENEWAL' ? subscription.currentPeriodEnd : currentDate,
            reason: reason.trim(),
            actor: operator.trim() || currentUser?.name || 'Super Administrator',
            approvedBy: operator.trim() || currentUser?.name || 'Super Administrator',
            isCustomNegotiated,
          },
        });

        if (!result.success) {
          setErrorMsg(result.error || 'Failed to adjust subscription price.');
          setIsSubmitting(false);
          return;
        }
      }

      // 2. If temporary discount is configured, dispatch APPLY_TEMPORARY_DISCOUNT
      if (enableTempDiscount) {
        const discValuePaisa =
          discountType === 'FIXED_AMOUNT'
            ? rupeesToPaisa(discountValue)
            : discountValue;

        const discountResult = executeCommand({
          type: 'APPLY_TEMPORARY_DISCOUNT',
          payload: {
            subscriptionId: subscription.id,
            discountType,
            discountValue: discValuePaisa,
            startDate: discountStartDate,
            endDate: discountEndDate,
            reason: `Temporary Discount: ${reason.trim()}`,
            actor: operator.trim() || currentUser?.name || 'Super Administrator',
            approvedBy: operator.trim() || currentUser?.name || 'Super Administrator',
          },
        });

        if (!discountResult.success) {
          setErrorMsg(discountResult.error || 'Failed to apply temporary discount.');
          setIsSubmitting(false);
          return;
        }
      }

      onSuccess?.();
      onClose();
    } catch (err: unknown) {
      setErrorMsg((err as Error).message || 'An unexpected error occurred.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      <div className="min-h-full flex items-center justify-center p-4">
        <div className="relative bg-white rounded-2xl shadow-2xl border border-rose-100 max-w-2xl w-full overflow-hidden text-slate-800">
          {/* Header */}
          <div className="px-6 py-5 bg-gradient-to-r from-rose-50/80 via-white to-pink-50/40 border-b border-rose-100/80 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-[#9D2558] flex items-center justify-center shadow-xs">
                <Tag className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">Adjust Subscription Price</h2>
                <p className="text-xs text-slate-500">
                  {tenant.name} &bull; {subscription.planCode} Plan &bull; {subscription.id}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit}>
            <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
              {/* Salon Summary Card */}
              <div className="p-4 rounded-xl bg-slate-50/90 border border-slate-200/80 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <span className="text-slate-400 block text-[11px] uppercase tracking-wider">Current Contract</span>
                  <strong className="text-sm text-slate-900 font-bold tabular-nums">
                    {formatPKR(subscription.contractMonthlyPaisa)}
                  </strong>
                  <span className="text-[11px] text-slate-500 block">/ month</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px] uppercase tracking-wider">Plan & Status</span>
                  <strong className="text-sm text-slate-800 font-semibold">{subscription.planCode}</strong>
                  <span className="text-[11px] text-emerald-600 block font-medium">{subscription.status}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px] uppercase tracking-wider">Current Period</span>
                  <span className="text-slate-700 block font-medium">
                    {formatDisplayDate(subscription.currentPeriodStart)}
                  </span>
                  <span className="text-[11px] text-slate-500">to {formatDisplayDate(subscription.currentPeriodEnd)}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px] uppercase tracking-wider">Cycle & Rate Type</span>
                  <span className="text-slate-700 block font-medium">{subscription.billingCycle}</span>
                  <span className="text-[11px] text-slate-500">
                    {subscription.customBasePricePaisa !== undefined ? 'Custom Negotiated' : 'Standard Catalog'}
                  </span>
                </div>
              </div>

              {/* Proposed Monthly Price Input */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
                  Proposed Monthly Contract Price (PKR) <span className="text-rose-500">*</span>
                </label>
                <div className="flex items-center gap-3">
                  <div className="relative flex-1">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400 font-semibold text-sm">
                      PKR
                    </div>
                    <input
                      type="number"
                      min="0"
                      step="50"
                      value={proposedPriceRupees}
                      onChange={(e) => setProposedPriceRupees(Number(e.target.value) || 0)}
                      className="w-full pl-14 pr-4 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-900 font-bold text-base tabular-nums focus:outline-hidden focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558] transition-all"
                      placeholder="e.g. 3500"
                      required
                    />
                  </div>

                  {/* Delta Pill */}
                  {preview && (
                    <div className={`px-4 py-2.5 rounded-xl border text-xs font-bold tabular-nums shrink-0 flex items-center gap-1.5 ${
                      preview.isIncrease
                        ? 'bg-rose-50 border-rose-200 text-rose-700'
                        : preview.isDecrease
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : 'bg-slate-100 border-slate-200 text-slate-600'
                    }`}>
                      <TrendingUp className="w-3.5 h-3.5" />
                      <span>
                        {preview.isIncrease ? '+' : ''}
                        {formatPKR(preview.deltaMonthlyPaisa)} / mo
                        {preview.deltaPercent !== 0 && ` (${preview.deltaPercent > 0 ? '+' : ''}${preview.deltaPercent}%)`}
                      </span>
                    </div>
                  )}
                </div>

                {/* Custom Negotiated Checkbox */}
                <label className="flex items-center gap-2 pt-1 text-xs text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={isCustomNegotiated}
                    onChange={(e) => setIsCustomNegotiated(e.target.checked)}
                    className="w-4 h-4 text-[#9D2558] rounded-sm border-slate-300 focus:ring-[#9D2558]"
                  />
                  <span>
                    Mark as <strong>Custom Negotiated Contract Rate</strong> (exempt from automated catalog updates)
                  </span>
                </label>
              </div>

              {/* Adjustment Timing Selector */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
                  Effective Timing <span className="text-rose-500">*</span>
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Next Renewal */}
                  <label
                    className={`p-3.5 rounded-xl border cursor-pointer transition-all flex items-start gap-3 select-none ${
                      timing === 'NEXT_RENEWAL'
                        ? 'bg-rose-50/50 border-[#9D2558] ring-1 ring-[#9D2558]'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <input
                      type="radio"
                      name="timing"
                      value="NEXT_RENEWAL"
                      checked={timing === 'NEXT_RENEWAL'}
                      onChange={() => setTiming('NEXT_RENEWAL')}
                      className="mt-0.5 text-[#9D2558] focus:ring-[#9D2558]"
                    />
                    <div className="text-xs space-y-1">
                      <div className="flex items-center gap-1.5 font-bold text-slate-900">
                        <Calendar className="w-3.5 h-3.5 text-[#9D2558]" />
                        <span>Next Billing Renewal</span>
                      </div>
                      <p className="text-slate-500 leading-relaxed">
                        Takes effect on <strong>{formatDisplayDate(subscription.currentPeriodEnd)}</strong>. Current period remains unchanged (Recommended).
                      </p>
                    </div>
                  </label>

                  {/* Immediate Adjustment */}
                  <label
                    className={`p-3.5 rounded-xl border cursor-pointer transition-all flex items-start gap-3 select-none ${
                      timing === 'IMMEDIATE'
                        ? 'bg-rose-50/50 border-[#9D2558] ring-1 ring-[#9D2558]'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <input
                      type="radio"
                      name="timing"
                      value="IMMEDIATE"
                      checked={timing === 'IMMEDIATE'}
                      onChange={() => setTiming('IMMEDIATE')}
                      className="mt-0.5 text-[#9D2558] focus:ring-[#9D2558]"
                    />
                    <div className="text-xs space-y-1">
                      <div className="flex items-center gap-1.5 font-bold text-slate-900">
                        <Clock className="w-3.5 h-3.5 text-[#9D2558]" />
                        <span>Immediate Adjustment</span>
                      </div>
                      <p className="text-slate-500 leading-relaxed">
                        Takes effect today (<strong>{formatDisplayDate(currentDate)}</strong>). Prorated for remaining days in cycle.
                      </p>
                    </div>
                  </label>
                </div>
              </div>

              {/* Immediate Proration Financial Preview */}
              {timing === 'IMMEDIATE' && preview && preview.proratedAdjustmentPaisa > 0 && (
                <div className={`p-4 rounded-xl border ${
                  preview.isIncrease
                    ? 'bg-amber-50/80 border-amber-200 text-amber-900'
                    : 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
                }`}>
                  <div className="flex items-start gap-3">
                    {preview.isIncrease ? (
                      <Receipt className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                    ) : (
                      <Wallet className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                    )}
                    <div className="text-xs space-y-1.5 flex-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold">
                          {preview.isIncrease
                            ? 'Immediate Mid-Cycle Prorated Charge'
                            : 'Immediate Mid-Cycle Unearned Prorated Credit'}
                        </span>
                        <span className="font-bold text-sm tabular-nums">
                          {formatPKR(preview.proratedAdjustmentPaisa)}
                        </span>
                      </div>
                      <p className="leading-relaxed opacity-90">
                        Prorated for <strong>{preview.daysRemaining} days</strong> remaining out of {preview.totalDaysInPeriod} total days in the active billing cycle.
                      </p>
                      <div className="text-[11px] font-medium pt-1 border-t border-current/15">
                        {preview.isIncrease ? (
                          <span>
                            &bull; Issues an immediate <strong>ADJUSTMENT</strong> invoice ({formatPKR(preview.proratedAdjustmentPaisa)}) with <strong>zero setup fee</strong>.
                          </span>
                        ) : (
                          <span>
                            &bull; Deposits <strong>{formatPKR(preview.proratedAdjustmentPaisa)}</strong> into client's <strong>Customer Advance Khata</strong> (never issues negative invoices).
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Temporary Promotional / Goodwill Discount Section */}
              <div className="pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between mb-2">
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={enableTempDiscount}
                      onChange={(e) => setEnableTempDiscount(e.target.checked)}
                      className="w-4 h-4 text-[#9D2558] rounded-sm border-slate-300 focus:ring-[#9D2558]"
                    />
                    <span className="flex items-center gap-1.5">
                      <Percent className="w-3.5 h-3.5 text-[#9D2558]" />
                      Apply Temporary Promotional / Goodwill Discount
                    </span>
                  </label>
                </div>

                {enableTempDiscount && (
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Discount Type
                        </label>
                        <select
                          value={discountType}
                          onChange={(e) => setDiscountType(e.target.value as 'PERCENTAGE' | 'FIXED_AMOUNT')}
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-800"
                        >
                          <option value="PERCENTAGE">Percentage (%)</option>
                          <option value="FIXED_AMOUNT">Fixed Amount (PKR)</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Discount Value {discountType === 'PERCENTAGE' ? '(%)' : '(PKR)'}
                        </label>
                        <input
                          type="number"
                          min="1"
                          max={discountType === 'PERCENTAGE' ? 100 : proposedPriceRupees}
                          value={discountValue}
                          onChange={(e) => setDiscountValue(Number(e.target.value) || 0)}
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900 font-semibold tabular-nums"
                          placeholder={discountType === 'PERCENTAGE' ? 'e.g. 15' : 'e.g. 500'}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Start Date (Effective)
                        </label>
                        <input
                          type="date"
                          value={discountStartDate}
                          onChange={(e) => setDiscountStartDate(e.target.value)}
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-800 tabular-nums"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          End Date (Automatic Expiry)
                        </label>
                        <input
                          type="date"
                          value={discountEndDate}
                          onChange={(e) => setDiscountEndDate(e.target.value)}
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-800 tabular-nums"
                          required
                        />
                      </div>
                    </div>

                    <p className="text-[11px] text-slate-500">
                      Discounts automatically deactivate when the end date passes without altering the base contract price.
                    </p>
                  </div>
                )}
              </div>

              {/* Mandatory Reason & Approver */}
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                    Mandatory Justification / Business Reason <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    rows={2}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Enter audit justification (e.g. Annual commercial repricing, multi-branch negotiated concession, executive goodwill)..."
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558] transition-all"
                    required
                  />
                  {reason.trim().length > 0 && reason.trim().length < 5 && (
                    <span className="text-[11px] text-rose-500">Reason must be at least 5 characters long.</span>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                    Authorized Operator / Approver
                  </label>
                  <input
                    type="text"
                    value={operator}
                    onChange={(e) => setOperator(e.target.value)}
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700"
                    placeholder="Approver name"
                  />
                </div>
              </div>

              {/* Price History Toggle */}
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowHistory(!showHistory)}
                  className="text-xs font-medium text-[#9D2558] hover:text-[#801D48] flex items-center gap-1.5 cursor-pointer"
                >
                  <History className="w-3.5 h-3.5" />
                  {showHistory ? 'Hide Price History' : `View Price History (${subscription.priceHistory?.length || 0})`}
                </button>

                {showHistory && (
                  <div className="mt-3">
                    <SubscriptionPriceHistoryCard subscription={subscription} currentDate={currentDate} />
                  </div>
                )}
              </div>

              {/* Error Alert */}
              {errorMsg && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-6 py-4 bg-slate-50/90 border-t border-slate-200 flex items-center justify-between">
              <span className="text-xs text-slate-500">
                Strict SaaS Invariant: Zero setup fee on adjustments.
              </span>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={isSubmitting}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={!canSubmit}
                  className={`px-5 py-2 text-xs font-semibold text-white rounded-xl shadow-xs transition-colors flex items-center gap-2 ${
                    canSubmit
                      ? 'bg-[#9D2558] hover:bg-[#801D48] cursor-pointer'
                      : 'bg-slate-300 cursor-not-allowed opacity-60'
                  }`}
                >
                  {isSubmitting ? (
                    'Processing...'
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      Apply Price Adjustment
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
