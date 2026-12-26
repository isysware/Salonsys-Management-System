import { useSubmissionKey } from '../../../api/useSubmissionKey';
/**
 * SalonSys SaaS Platform Portal — Batch Renewal Invoice Generation Modal
 * 
 * Simulated administrator billing run that detects all salons due for renewal
 * within a configurable lead-time horizon (default 7 days) and generates
 * canonical renewal invoices in one atomic operation.
 * 
 * Strict invariants:
 * - Natural billing identity: skips any salon already billed for the upcoming period.
 * - Setup fees are strictly 0 PKR on renewals.
 * - Does not mark invoices paid or extend subscription entitlement.
 */

import React, { useState, useMemo } from 'react';
import { usePlatformStore } from '../../../store/PlatformStore';
import { invoicesApi } from '../../../api/finance';
import { ApiError } from '../../../api/client';
import {
  findDueRenewalSubscriptions,
  DueRenewalItem,
} from '../../../domain/calculations/renewalBilling';
import { formatPKR } from '../../../domain/calculations/money';
import { formatDisplayDate } from '../../../domain/calculations/dates';
import {
  X,
  Play,
  CheckCircle2,
  AlertTriangle,
  Receipt,
  Layers,
  Clock,
  ShieldCheck,
  Building2,
  ArrowRight,
  ExternalLink,
} from 'lucide-react';

export interface BatchRenewalBillingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (count: number) => void;
}

export const BatchRenewalBillingModal: React.FC<BatchRenewalBillingModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const submissionKey = useSubmissionKey();
  const { state, executeCommand } = usePlatformStore();
  const currentDate = state.simulationSettings?.currentDate || '2026-11-02';

  const [leadTimeDays, setLeadTimeDays] = useState<number>(7);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [generatedCount, setGeneratedCount] = useState<number | null>(null);
  const [generatedTotalPaisa, setGeneratedTotalPaisa] = useState<number>(0);
  const [failures, setFailures] = useState<Array<{ salonName: string; reason: string }>>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Find eligible subscriptions
  const dueItems = useMemo(() => {
    return findDueRenewalSubscriptions(state, leadTimeDays);
  }, [state, leadTimeDays]);

  const totalRunRatePaisa = useMemo(() => {
    return dueItems.reduce((sum, item) => sum + item.preview.totalPaisa, 0);
  }, [dueItems]);

  if (!isOpen) return null;

  const handleRunBatchBilling = async () => {
    if (dueItems.length === 0) return;
    setIsSubmitting(true);
    setErrorMsg(null);
    setFailures([]);

    try {
      const selectedIds = dueItems.map((item) => item.subscription.id);
      const payload = { subscriptionIds: selectedIds, asOfDate: currentDate, leadTimeDays };
      const result = await invoicesApi.executeBatchRenewal(payload, submissionKey(payload));
      const batch = (result as { batchRun?: { createdCount?: number; outcomes?: Array<{ outcome?: string; tenantName?: string; message?: string }> } }).batchRun;
      const outcomes = batch?.outcomes || [];
      const count = Number(batch?.createdCount || 0);
      const totalPaisa = outcomes.reduce((sum, outcome) => {
        return sum + Number((outcome as { grossTotalPaisa?: number }).grossTotalPaisa || 0);
      }, 0);
      const failedBatches = outcomes
        .filter((outcome) => outcome.outcome === 'FAILED' || outcome.outcome === 'SKIPPED')
        .map((outcome) => ({ salonName: outcome.tenantName || 'Selected salon', reason: outcome.message || 'Billing run did not create an invoice' }));

      setGeneratedCount(count);
      setGeneratedTotalPaisa(totalPaisa);
      setFailures(failedBatches);
      if (onSuccess) {
        onSuccess(count);
      }
    } catch (err: unknown) {
      setErrorMsg((err as Error).message || 'Failed to complete batch renewal billing run.');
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
        <div className="relative transform overflow-hidden rounded-3xl bg-white text-left shadow-2xl transition-all sm:my-8 sm:w-full sm:max-w-2xl border border-slate-200/80">
          {/* Header */}
          <div className="p-6 border-b border-slate-100 bg-linear-to-r from-rose-50/70 via-white to-rose-50/30">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[#9D2558]/10 text-[#9D2558] flex items-center justify-center shrink-0 shadow-2xs">
                  <Play className="w-5 h-5 ml-0.5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#9D2558] bg-rose-100/60 px-2.5 py-0.5 rounded-full border border-[#9D2558]/20">
                      Batch Billing Simulator
                    </span>
                    <span className="text-xs text-slate-400">•</span>
                    <span className="text-xs font-mono text-slate-500">
                      Sim Date: <strong>{formatDisplayDate(currentDate)}</strong>
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 tracking-tight mt-0.5">
                    Batch Renewal Invoice Generation
                  </h3>
                  <p className="text-xs text-slate-500">
                    Simulate scheduled renewal invoice issuance across eligible salons within lead time.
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
            {/* SUCCESS OR PARTIAL FAILURE STATE */}
            {generatedCount !== null ? (
              <div className={`p-6 rounded-2xl border text-center space-y-4 ${
                failures.length > 0
                  ? 'bg-amber-50/90 border-amber-200'
                  : 'bg-emerald-50/90 border-emerald-200'
              }`}>
                <div className={`w-12 h-12 rounded-2xl mx-auto flex items-center justify-center ${
                  failures.length > 0
                    ? 'bg-amber-100 text-amber-700'
                    : 'bg-emerald-100 text-emerald-600'
                }`}>
                  {failures.length > 0 ? (
                    <AlertTriangle className="w-7 h-7" />
                  ) : (
                    <CheckCircle2 className="w-7 h-7" />
                  )}
                </div>
                <div className="space-y-1">
                  <h4 className={`text-base font-bold ${
                    failures.length > 0 ? 'text-amber-950' : 'text-emerald-950'
                  }`}>
                    {failures.length > 0
                      ? 'Batch Billing Run Completed with Partial Failures'
                      : 'Batch Billing Run Completed Successfully'}
                  </h4>
                  <p className={`text-xs font-mono font-bold ${
                    failures.length > 0 ? 'text-amber-800' : 'text-emerald-800'
                  }`}>
                    Issued {generatedCount} invoice{generatedCount === 1 ? '' : 's'} ({formatPKR(generatedTotalPaisa)})
                    {failures.length > 0 && ` • Skipped/Failed: ${failures.length}`}
                  </p>
                  <p className="text-xs text-slate-600 max-w-md mx-auto pt-1">
                    Coverage periods for successfully invoiced salons have been locked with natural billing identities.
                  </p>
                </div>

                {failures.length > 0 && (
                  <div className="rounded-xl border border-amber-200 bg-white p-3 text-left space-y-1.5 max-h-40 overflow-y-auto">
                    <span className="text-[11px] font-bold text-amber-900 block">
                      Skipped / Failed Salons ({failures.length}):
                    </span>
                    {failures.map((f, idx) => (
                      <div key={idx} className="text-xs flex items-start justify-between gap-2 border-b border-slate-100 pb-1">
                        <strong className="text-slate-900">{f.salonName}:</strong>
                        <span className="text-rose-600 text-[11px]">{f.reason}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="pt-3">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-5 py-2.5 rounded-xl bg-linear-to-r from-[#9D2558] to-[#750D35] text-white text-xs font-bold hover:from-[#851C47] transition-all shadow-2xs cursor-pointer"
                  >
                    View Updated Renewals Calendar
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

                {/* Lead-Time Horizon Selector */}
                <div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200/80 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <label className="text-xs font-bold text-slate-800 block">
                        Invoice Generation Lead Time
                      </label>
                      <p className="text-[11px] text-slate-500">
                        Generate renewal invoices for subscriptions expiring within this horizon:
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 p-1 rounded-xl bg-white border border-slate-200 self-start sm:self-auto">
                      {[3, 7, 14, 30].map((days) => (
                        <button
                          key={days}
                          type="button"
                          onClick={() => setLeadTimeDays(days)}
                          className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            leadTimeDays === days
                              ? 'bg-[#9D2558] text-white shadow-2xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {days} Days
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-200/70 flex items-center justify-between text-xs font-mono">
                    <span className="text-slate-500 font-sans">
                      Eligible Salons: <strong className="text-slate-900">{dueItems.length}</strong>
                    </span>
                    <span className="text-slate-500 font-sans">
                      Total Invoiceable Value: <strong className="text-[#9D2558] font-mono">{formatPKR(totalRunRatePaisa)}</strong>
                    </span>
                  </div>
                </div>

                {/* Strict Invariant Badge */}
                <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/80 text-emerald-800 text-xs flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    <strong>Idempotent &amp; Zero Setup Fee:</strong> Duplicate invoices for identical coverage periods are automatically prevented. Setup fee is strictly 0 PKR.
                  </span>
                </div>

                {/* Eligible Salons List */}
                <div className="rounded-2xl border border-slate-200/90 overflow-hidden space-y-0">
                  <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200/80 flex items-center justify-between text-xs font-bold text-slate-700">
                    <span>Eligible Salons for Renewal Invoicing ({dueItems.length})</span>
                    <span className="font-mono text-[11px] text-slate-500">
                      Window: ≤ {leadTimeDays} days
                    </span>
                  </div>

                  {dueItems.length === 0 ? (
                    <div className="p-8 text-center space-y-2">
                      <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-400 mx-auto flex items-center justify-center">
                        <CheckCircle2 className="w-5 h-5" />
                      </div>
                      <p className="text-xs font-bold text-slate-700">
                        No subscriptions currently due for renewal
                      </p>
                      <p className="text-[11px] text-slate-400 max-w-xs mx-auto">
                        All subscriptions expiring within {leadTimeDays} days have either already been invoiced or are beyond the lead time window.
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 p-2 space-y-1 text-xs max-h-60 overflow-y-auto">
                      {dueItems.map((item) => (
                        <div
                          key={item.subscription.id}
                          className="p-2.5 rounded-xl hover:bg-slate-50/80 transition-colors flex items-center justify-between gap-3"
                        >
                          <div className="space-y-0.5">
                            <div className="font-bold text-slate-900 flex items-center gap-1.5">
                              <span>{item.tenant.name}</span>
                              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-slate-100 text-slate-500">
                                {item.subscription.planCode}
                              </span>
                            </div>
                            <div className="text-[11px] font-mono text-slate-400">
                              Renewal: {item.preview.periodStart} → {item.preview.periodEnd} (
                              {item.preview.daysUntilRenewal < 0
                                ? `${Math.abs(item.preview.daysUntilRenewal)}d overdue`
                                : `in ${item.preview.daysUntilRenewal}d`}
                              )
                            </div>
                          </div>

                          <div className="text-right">
                            <div className="font-mono font-bold text-slate-900 tabular-nums">
                              {formatPKR(item.preview.totalPaisa)}
                            </div>
                            <div className="text-[10px] text-slate-400 font-mono">
                              {item.subscription.billingCycle}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Footer Actions */}
          {generatedCount === null && (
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
                onClick={handleRunBatchBilling}
                disabled={isSubmitting || dueItems.length === 0}
                className={`px-5 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 shadow-sm transition-all cursor-pointer ${
                  dueItems.length === 0
                    ? 'bg-slate-200 text-slate-400 cursor-not-allowed shadow-none'
                    : 'bg-linear-to-r from-[#9D2558] to-[#750D35] hover:from-[#851C47] text-white hover:shadow-md'
                }`}
              >
                {isSubmitting ? (
                  <span>Issuing Invoices...</span>
                ) : (
                  <>
                    <span>Generate Invoices for {dueItems.length} Salon{dueItems.length === 1 ? '' : 's'}</span>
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
