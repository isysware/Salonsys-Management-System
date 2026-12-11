/**
 * SalonSys SaaS Platform Portal — Subscription Lifecycle Modal
 * 
 * Functional modal for managing subscription lifecycle states:
 * - Grant or Extend Grace Period
 * - Mark Past Due
 * - Toggle Manual Protection Hold
 * - Suspend Subscription
 * - Reactivate Subscription (with authorized exception override)
 * - Cancel Subscription Agreement
 * - Change Contract Billing Cycle (Monthly / Annual)
 * 
 * Invariants:
 * 1. Sensitive lifecycle operations require a non-empty audit reason.
 * 2. Unpaid coverage is not activated without authorized administrative override.
 * 3. Historical invoices, payments, and snapshots are strictly preserved.
 */

import React, { useState, useMemo, useEffect } from 'react';
import {
  Subscription,
  Tenant,
  SubscriptionLifecycleActionType,
  BillingCycle,
} from '../../../domain/types';
import { usePlatformStore } from '../../../store/PlatformStore';
import { subscriptionsApi } from '../../../api/domain';
import { ApiError } from '../../../api/client';
import { isInvoiceOverdue, selectTenantInvoices } from '../../../domain/selectors';
import { formatPKR } from '../../../domain/calculations/money';
import {
  formatDisplayDate,
  addDays,
  isDateAfter,
} from '../../../domain/calculations/dates';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import {
  X,
  AlertTriangle,
  ShieldCheck,
  ShieldAlert,
  Clock,
  PauseCircle,
  PlayCircle,
  XCircle,
  RefreshCw,
  Lock,
  Unlock,
  CheckCircle2,
  ArrowRight,
  FileText,
} from 'lucide-react';

export interface SubscriptionLifecycleModalProps {
  subscription: Subscription | null;
  initialAction?: SubscriptionLifecycleActionType;
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export const SubscriptionLifecycleModal: React.FC<SubscriptionLifecycleModalProps> = ({
  subscription,
  initialAction = 'GRANT_GRACE',
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { state, executeCommand } = usePlatformStore();
  const currentDate = state.simulationSettings?.currentDate || '2026-11-02';

  const [activeAction, setActiveAction] = useState<SubscriptionLifecycleActionType>(initialAction);
  const [reason, setReason] = useState<string>('');
  const [graceDays, setGraceDays] = useState<number>(3);
  const [customGraceUntil, setCustomGraceUntil] = useState<string>('');
  const [useCustomGraceDate, setUseCustomGraceDate] = useState<boolean>(false);
  const [authorizedOverride, setAuthorizedOverride] = useState<boolean>(false);
  const [cancelConfirmationText, setCancelConfirmationText] = useState<string>('');
  const [targetBillingCycle, setTargetBillingCycle] = useState<BillingCycle>('MONTHLY');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState<boolean>(false);

  // Sync state when props change
  useEffect(() => {
    if (subscription) {
      setActiveAction(initialAction);
      setReason('');
      setGraceDays(3);
      setCustomGraceUntil('');
      setUseCustomGraceDate(false);
      setAuthorizedOverride(false);
      setCancelConfirmationText('');
      setTargetBillingCycle(
        subscription.billingCycle === 'MONTHLY' ? 'ANNUAL' : 'MONTHLY'
      );
      setErrorMsg(null);
      setIsSuccess(false);
      setIsSubmitting(false);
    }
  }, [subscription, initialAction, isOpen]);

  // Handle ESC key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  // ── All hooks must run before any early return ──────────────────────────────
  // These useMemo calls were previously after the `if (!isOpen || !subscription)`
  // guard, causing "Rendered more hooks than during the previous render" crashes
  // when the modal opened. Moved above the guard per Rules of Hooks.

  const tenant = (state.tenants || []).find((t) => t.id === subscription?.tenantId);
  const tenantInvoices = tenant ? selectTenantInvoices(state, tenant.id) : [];

  // Check for unpaid overdue invoices
  const overdueInvoices = useMemo(() => {
    if (!tenant) return [];
    return tenantInvoices.filter(
      (inv) => isInvoiceOverdue(inv, currentDate) && inv.outstandingPaisa > 0
    );
  }, [tenant, tenantInvoices, currentDate]);

  const totalOverduePaisa = useMemo(() => {
    return overdueInvoices.reduce((sum, inv) => sum + inv.outstandingPaisa, 0);
  }, [overdueInvoices]);

  // Projected grace until date
  const calculatedGraceUntil = useMemo(() => {
    if (useCustomGraceDate && customGraceUntil) {
      return customGraceUntil;
    }
    const baseDate =
      subscription && isDateAfter(subscription.currentPeriodEnd, currentDate)
        ? subscription.currentPeriodEnd
        : currentDate;
    return addDays(baseDate, graceDays);
  }, [subscription, currentDate, graceDays, useCustomGraceDate, customGraceUntil]);

  // Validate form readiness
  const isFormValid = useMemo(() => {
    if (!subscription) return false;
    const trimmedReason = reason.trim();
    switch (activeAction) {
      case 'GRANT_GRACE':
        return true;
      case 'SET_PAST_DUE':
        return trimmedReason.length > 0;
      case 'TOGGLE_HOLD':
        return trimmedReason.length > 0;
      case 'SUSPEND':
        return trimmedReason.length > 0;
      case 'REACTIVATE':
        if (overdueInvoices.length > 0 && !authorizedOverride) {
          return false;
        }
        return trimmedReason.length > 0;
      case 'CANCEL':
        return trimmedReason.length > 0 && cancelConfirmationText.toUpperCase() === 'CANCEL';
      case 'CHANGE_BILLING_CYCLE':
        return trimmedReason.length > 0 && targetBillingCycle !== subscription.billingCycle;
      default:
        return false;
    }
  }, [activeAction, reason, overdueInvoices, authorizedOverride, cancelConfirmationText, targetBillingCycle, subscription]);

  if (!isOpen || !subscription) return null;

  const handleSubmit = async () => {
    if (!isFormValid || !tenant) return;
    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      await subscriptionsApi.lifecycle(subscription.id, {
        action: activeAction,
        reason: reason.trim() || `${activeAction} executed via lifecycle console`,
        graceDays: useCustomGraceDate ? undefined : graceDays,
        graceUntil: useCustomGraceDate ? customGraceUntil : undefined,
        manualHold:
          activeAction === 'TOGGLE_HOLD' ? !subscription.manualHold : undefined,
        authorizedOverride:
          activeAction === 'REACTIVATE' ? authorizedOverride : undefined,
          billingCycle:
            activeAction === 'CHANGE_BILLING_CYCLE' ? targetBillingCycle : undefined,
      });

      setIsSuccess(true);
      if (onSuccess) {
        onSuccess();
      }
    } catch (err: unknown) {
      setErrorMsg((err as Error).message || 'Failed to update subscription lifecycle state.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs transition-opacity"
        onClick={isSubmitting ? undefined : onClose}
      />

      <div className="flex min-h-full items-center justify-center p-4 text-center sm:p-0">
        <div className="relative transform overflow-hidden rounded-3xl bg-white text-left shadow-2xl transition-all sm:my-8 sm:w-full sm:max-w-xl border border-slate-200/80">
          {/* Header */}
          <div className="p-6 border-b border-slate-100 bg-linear-to-r from-rose-50/70 via-white to-rose-50/30">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-[#9D2558]/10 text-[#9D2558] flex items-center justify-center shrink-0">
                  <RefreshCw className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#9D2558] bg-rose-100/60 px-2.5 py-0.5 rounded-full border border-[#9D2558]/20">
                      Lifecycle Console
                    </span>
                    <span className="text-xs text-slate-400">•</span>
                    <span className="text-xs font-mono text-slate-500">
                      Sim Date: <strong>{formatDisplayDate(currentDate)}</strong>
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 tracking-tight mt-0.5">
                    Subscription Lifecycle &amp; Access Controls
                  </h3>
                  <p className="text-xs text-slate-500">
                    Execute governed lifecycle transitions with mandatory audit logging.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Modal Body */}
          <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
            {/* SUCCESS BANNER */}
            {isSuccess ? (
              <div className="p-6 rounded-2xl bg-emerald-50 border border-emerald-200 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-600 mx-auto flex items-center justify-center">
                  <CheckCircle2 className="w-7 h-7" />
                </div>
                <div className="space-y-1">
                  <h4 className="text-base font-bold text-emerald-950">
                    Lifecycle Transition Recorded
                  </h4>
                  <p className="text-xs text-emerald-700">
                    Action <strong>{activeAction}</strong> was successfully executed and logged to the platform audit stream.
                  </p>
                </div>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-5 py-2.5 rounded-xl bg-linear-to-r from-[#9D2558] to-[#750D35] text-white text-xs font-bold hover:from-[#851C47] transition-all cursor-pointer shadow-2xs"
                  >
                    Close Console
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Error Banner */}
                {errorMsg && (
                  <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {/* Tenant & Subscription Snapshot Card */}
                {tenant && (
                  <div className="p-3.5 rounded-2xl bg-slate-50/80 border border-slate-200/80 flex items-center justify-between gap-3 text-xs">
                    <div className="space-y-0.5">
                      <div className="font-bold text-slate-900 flex items-center gap-1.5">
                        <span>{tenant.name}</span>
                        <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-white text-slate-600 border border-slate-200">
                          {subscription.id}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-slate-400">
                        Plan {subscription.planCode} • Cycle: {subscription.billingCycle} • Anchor: {subscription.billingAnchorType}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <StatusBadge status={subscription.status} size="sm" />
                      {subscription.manualHold && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 border border-amber-200 flex items-center gap-1">
                          <Lock className="w-3 h-3" />
                          <span>Hold</span>
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {/* Action Selector Pills */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 block">
                    Select Lifecycle Operation
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {/* 1. Grace Period */}
                    <button
                      type="button"
                      onClick={() => setActiveAction('GRANT_GRACE')}
                      disabled={subscription.status === 'CANCELLED'}
                      className={`p-2 rounded-xl text-xs font-bold border text-left transition-all cursor-pointer flex items-center gap-2 ${
                        activeAction === 'GRANT_GRACE'
                          ? 'bg-[#9D2558] text-white border-[#9D2558] shadow-2xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      <span>Grant Grace</span>
                    </button>

                    {/* 2. Manual Hold */}
                    <button
                      type="button"
                      onClick={() => setActiveAction('TOGGLE_HOLD')}
                      className={`p-2 rounded-xl text-xs font-bold border text-left transition-all cursor-pointer flex items-center gap-2 ${
                        activeAction === 'TOGGLE_HOLD'
                          ? 'bg-[#9D2558] text-white border-[#9D2558] shadow-2xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {subscription.manualHold ? (
                        <Unlock className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <Lock className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>{subscription.manualHold ? 'Release Hold' : 'Manual Hold'}</span>
                    </button>

                    {/* 3. Mark Past Due */}
                    <button
                      type="button"
                      onClick={() => setActiveAction('SET_PAST_DUE')}
                      disabled={subscription.status === 'CANCELLED'}
                      className={`p-2 rounded-xl text-xs font-bold border text-left transition-all cursor-pointer flex items-center gap-2 ${
                        activeAction === 'SET_PAST_DUE'
                          ? 'bg-[#9D2558] text-white border-[#9D2558] shadow-2xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>Past Due</span>
                    </button>

                    {/* 4. Suspend */}
                    <button
                      type="button"
                      onClick={() => setActiveAction('SUSPEND')}
                      disabled={subscription.status === 'SUSPENDED' || subscription.status === 'CANCELLED'}
                      className={`p-2 rounded-xl text-xs font-bold border text-left transition-all cursor-pointer flex items-center gap-2 ${
                        activeAction === 'SUSPEND'
                          ? 'bg-rose-700 text-white border-rose-700 shadow-2xs'
                          : 'bg-white text-rose-700 border-slate-200 hover:bg-rose-50'
                      }`}
                    >
                      <PauseCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>Suspend</span>
                    </button>

                    {/* 5. Reactivate */}
                    <button
                      type="button"
                      onClick={() => setActiveAction('REACTIVATE')}
                      disabled={subscription.status === 'ACTIVE' || subscription.status === 'CANCELLED'}
                      className={`p-2 rounded-xl text-xs font-bold border text-left transition-all cursor-pointer flex items-center gap-2 ${
                        activeAction === 'REACTIVATE'
                          ? 'bg-emerald-700 text-white border-emerald-700 shadow-2xs'
                          : 'bg-white text-emerald-700 border-slate-200 hover:bg-emerald-50'
                      }`}
                    >
                      <PlayCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>Reactivate</span>
                    </button>

                    {/* 6. Cancel */}
                    <button
                      type="button"
                      onClick={() => setActiveAction('CANCEL')}
                      disabled={subscription.status === 'CANCELLED'}
                      className={`p-2 rounded-xl text-xs font-bold border text-left transition-all cursor-pointer flex items-center gap-2 ${
                        activeAction === 'CANCEL'
                          ? 'bg-slate-900 text-white border-slate-900 shadow-2xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <XCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>Cancel</span>
                    </button>
                  </div>
                </div>

                {/* ACTION DETAILS SECTION */}
                <div className="p-4 rounded-2xl bg-slate-50/70 border border-slate-200/80 space-y-4">
                  {/* Action 1: Grant Grace */}
                  {activeAction === 'GRANT_GRACE' && (
                    <div className="space-y-3">
                      <div className="text-xs text-slate-700">
                        <span className="font-bold text-slate-900 block mb-1">Grant Grace Extension</span>
                        Grace policy protects salon operations while awaiting invoice payment clearance.
                      </div>

                      <div className="flex items-center gap-2">
                        {[3, 5, 7, 14].map((days) => (
                          <button
                            key={days}
                            type="button"
                            onClick={() => {
                              setGraceDays(days);
                              setUseCustomGraceDate(false);
                            }}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                              !useCustomGraceDate && graceDays === days
                                ? 'bg-[#9D2558] text-white border-[#9D2558]'
                                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            +{days} Days
                          </button>
                        ))}
                      </div>

                      <div className="p-2.5 rounded-xl bg-white border border-slate-200 text-xs font-mono flex items-center justify-between">
                        <span className="text-slate-500 font-sans">Projected Grace Deadline:</span>
                        <strong className="text-[#9D2558]">{formatDisplayDate(calculatedGraceUntil)}</strong>
                      </div>
                    </div>
                  )}

                  {/* Action 2: Toggle Hold */}
                  {activeAction === 'TOGGLE_HOLD' && (
                    <div className="space-y-2 text-xs">
                      <div className="font-bold text-slate-900">
                        {subscription.manualHold ? 'Release Administrative Hold' : 'Apply Administrative Hold'}
                      </div>
                      <p className="text-slate-600">
                        {subscription.manualHold
                          ? 'Releasing hold restores standard automated lifecycle suspension rules if grace or invoices expire.'
                          : 'Administrative hold protects this salon from automated suspension during scheduled lifecycle runs, regardless of overdue invoices.'}
                      </p>
                    </div>
                  )}

                  {/* Action 3: Set Past Due */}
                  {activeAction === 'SET_PAST_DUE' && (
                    <div className="space-y-2 text-xs">
                      <div className="font-bold text-slate-900">Mark Subscription Past Due</div>
                      <p className="text-slate-600">
                        Explicitly records that the subscription period has expired and unpaid invoices remain unsettled.
                      </p>
                    </div>
                  )}

                  {/* Action 4: Suspend */}
                  {activeAction === 'SUSPEND' && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs space-y-1.5">
                      <div className="font-bold flex items-center gap-1.5 text-rose-800">
                        <PauseCircle className="w-4 h-4 text-rose-600 shrink-0" />
                        <span>Service Withholding Notice</span>
                      </div>
                      <p className="text-rose-700">
                        Suspending this salon withholds access and removes it from active MRR calculations. Historical invoices and financial ledgers remain completely intact.
                      </p>
                    </div>
                  )}

                  {/* Action 5: Reactivate */}
                  {activeAction === 'REACTIVATE' && (
                    <div className="space-y-3 text-xs">
                      <div className="font-bold text-slate-900">Restore Subscription Service</div>
                      {overdueInvoices.length > 0 ? (
                        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 space-y-2">
                          <div className="flex items-center gap-1.5 font-bold text-amber-800">
                            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                            <span>Unpaid Overdue Arrears Detected</span>
                          </div>
                          <p className="text-amber-700">
                            This salon has {overdueInvoices.length} unpaid overdue invoice(s) totalling <strong>{formatPKR(totalOverduePaisa)}</strong>.
                          </p>
                          <label className="flex items-start gap-2 pt-1 border-t border-amber-200 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={authorizedOverride}
                              onChange={(e) => setAuthorizedOverride(e.target.checked)}
                              className="mt-0.5 rounded text-[#9D2558] focus:ring-[#9D2558]"
                            />
                            <span className="font-bold text-amber-900">
                              Authorize administrative exception override to restore service prior to full invoice settlement.
                            </span>
                          </label>
                        </div>
                      ) : (
                        <p className="text-emerald-700 bg-emerald-50 p-2.5 rounded-xl border border-emerald-200">
                          All prior invoices are fully settled. Service can be reactivated cleanly.
                        </p>
                      )}
                    </div>
                  )}

                  {/* Action 6: Cancel */}
                  {activeAction === 'CANCEL' && (
                    <div className="p-3.5 rounded-xl bg-slate-900 text-white text-xs space-y-3">
                      <div className="font-bold flex items-center gap-1.5 text-rose-400">
                        <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                        <span>Irreversible Agreement Termination</span>
                      </div>
                      <p className="text-slate-300">
                        Cancelling terminates the client agreement and de-provisions active access. Run-rate is moved to Lost MRR (churn). All historical invoices, payment proofs, and ledgers remain preserved.
                      </p>
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-400 block">
                          Type CANCEL to confirm termination:
                        </label>
                        <input
                          type="text"
                          placeholder="CANCEL"
                          value={cancelConfirmationText}
                          onChange={(e) => setCancelConfirmationText(e.target.value)}
                          className="w-full px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-white font-mono text-xs focus:outline-hidden focus:border-rose-500"
                        />
                      </div>
                    </div>
                  )}

                  {/* Mandatory Reason Input */}
                  <div className="space-y-1 pt-2 border-t border-slate-200">
                    <label className="text-xs font-bold text-slate-700 block">
                      Audit Reason &amp; Authorization Notes <span className="text-rose-500">*</span>
                    </label>
                    <textarea
                      rows={2}
                      placeholder="Specify business reason, authorization ticket, or client agreement context..."
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      className="w-full p-2.5 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-hidden focus:border-[#9D2558] focus:ring-1 focus:ring-[#9D2558]"
                    />
                  </div>

                  {/* Simulated Actor Footer */}
                  <div className="text-[11px] font-mono text-slate-400 flex items-center justify-between">
                    <span>Simulated Operator: <strong>Super Administrator</strong></span>
                    <span>Date: {currentDate}</span>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Footer Actions */}
          {!isSuccess && (
            <div className="p-4 border-t border-slate-100 bg-slate-50/80 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="px-4 py-2 rounded-xl text-slate-600 hover:text-slate-900 text-xs font-bold transition-colors cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleSubmit}
                disabled={isSubmitting || !isFormValid}
                className={`px-5 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 shadow-sm transition-all cursor-pointer ${
                  !isFormValid || isSubmitting
                    ? 'bg-slate-200 text-slate-400 cursor-not-allowed shadow-none'
                    : activeAction === 'CANCEL'
                    ? 'bg-slate-900 hover:bg-black text-white'
                    : activeAction === 'SUSPEND'
                    ? 'bg-rose-700 hover:bg-rose-800 text-white'
                    : 'bg-linear-to-r from-[#9D2558] to-[#750D35] hover:from-[#851C47] text-white hover:shadow-md'
                }`}
              >
                {isSubmitting ? (
                  <span>Applying Transition...</span>
                ) : (
                  <>
                    <span>Confirm {activeAction.replace(/_/g, ' ')}</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
