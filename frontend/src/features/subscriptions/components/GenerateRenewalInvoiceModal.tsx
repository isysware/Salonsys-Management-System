import { useSubmissionKey } from '../../../api/useSubmissionKey';
/**
 * SalonSys SaaS Platform Portal — Preview & Generate Renewal Invoice Modal
 * 
 * Functional modal allowing administrators to preview, configure, and issue
 * canonical renewal invoices for any active or grace subscription.
 * 
 * Invariants:
 * 1. Setup fee is strictly 0 PKR (one-time setup fee is never repeated).
 * 2. Natural billing identity: (tenantId + purpose + periodStart + periodEnd) is unique.
 * 3. Issuing an invoice does NOT mark it paid or extend subscription entitlement.
 * 4. Advance credit application consumes existing liability without duplicate cash entry.
 */

import React, { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Subscription, Tenant, PlanVersion, BillingCycle } from '../../../domain/types';
import { usePlatformStore } from '../../../store/PlatformStore';
import { invoicesApi, khataApi } from '../../../api/finance';
import { ApiError } from '../../../api/client';
import {
  calculateRenewalInvoicePreview,
  calculateNextRenewalPeriod,
} from '../../../domain/calculations/renewalBilling';
import { selectTenantAvailableAdvancePaisa } from '../../../domain/selectors';
import { formatPKR } from '../../../domain/calculations/money';
import {
  formatDisplayDate,
  calculateDaysRemaining,
  addDays,
} from '../../../domain/calculations/dates';
import {
  X,
  Receipt,
  FileCheck2,
  Calendar,
  Building2,
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  ExternalLink,
  Sparkles,
  CreditCard,
  Percent,
} from 'lucide-react';

export interface GenerateRenewalInvoiceModalProps {
  subscription: Subscription | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (invoiceId: string) => void;
}

export const GenerateRenewalInvoiceModal: React.FC<GenerateRenewalInvoiceModalProps> = ({
  subscription,
  isOpen,
  onClose,
  onSuccess,
}) => {
  const navigate = useNavigate();
  const submissionKey = useSubmissionKey();
  const { state, executeCommand } = usePlatformStore();
  const currentDate = state.simulationSettings?.currentDate || '2026-11-02';

  // Configurable options
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('MONTHLY');
  const [customDiscountPKR, setCustomDiscountPKR] = useState<string>('');
  const [discountReason, setDiscountReason] = useState<string>('');
  const [applyAdvanceCredit, setApplyAdvanceCredit] = useState<boolean>(false);
  const [advanceAmountPKR, setAdvanceAmountPKR] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [issuedInvoiceId, setIssuedInvoiceId] = useState<string | null>(null);
  const [issuedInvoiceNumber, setIssuedInvoiceNumber] = useState<string | null>(null);

  // Sync initial state when subscription changes
  useEffect(() => {
    if (subscription) {
      setBillingCycle(subscription.billingCycle || 'MONTHLY');
      setCustomDiscountPKR('');
      setDiscountReason('');
      setApplyAdvanceCredit(false);
      setAdvanceAmountPKR('');
      setErrorMsg(null);
      setIssuedInvoiceId(null);
      setIssuedInvoiceNumber(null);
      setIsSubmitting(false);
    }
  }, [subscription, isOpen]);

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

  if (!isOpen || !subscription) return null;

  const tenant = (state.tenants || []).find((t) => t.id === subscription.tenantId);
  const plan = (state.plans || []).find((p) => p.code === subscription.planCode);
  const planVersion =
    plan?.versions.find((v) => v.id === subscription.planVersionId) ||
    plan?.currentVersion || {
      id: subscription.planVersionId || 'pv-default',
      versionNumber: '1.0',
      name: subscription.planCode,
      monthlyPricePaisa: subscription.contractMonthlyPaisa,
      annualPricePaisa: subscription.contractMonthlyPaisa * 12,
      setupFeePaisa: 0,
      includedBranches: 1,
      extraBranchMonthlyPricePaisa: 100000,
      features: [],
      effectiveFrom: '2026-01-01',
      isCurrent: true,
    };

  const availableAdvancePaisa = tenant
    ? selectTenantAvailableAdvancePaisa(state, tenant.id)
    : 0;

  // Convert discount input to paisa safely
  const customDiscountPaisa = useMemo(() => {
    const num = parseFloat(customDiscountPKR);
    if (isNaN(num) || num <= 0) return 0;
    return Math.round(num * 100);
  }, [customDiscountPKR]);

  // Compute live preview
  const preview = useMemo(() => {
    if (!tenant) return null;
    try {
      return calculateRenewalInvoicePreview({
        subscription,
        tenant,
        planVersion: planVersion as PlanVersion,
        existingInvoices: state.invoices || [],
        currentDate,
        billingCycle,
        customDiscountPaisa,
        customDiscountReason: discountReason.trim() || undefined,
        leadTimeDays: 7,
      });
    } catch (err: unknown) {
      return null;
    }
  }, [subscription, tenant, planVersion, state.invoices, currentDate, billingCycle, customDiscountPaisa, discountReason]);

  // Effective advance amount to apply
  const effectiveAdvancePaisaToApply = useMemo(() => {
    if (!applyAdvanceCredit || !preview || availableAdvancePaisa <= 0) return 0;
    if (advanceAmountPKR.trim() !== '') {
      const parsed = parseFloat(advanceAmountPKR);
      if (!isNaN(parsed) && parsed > 0) {
        const requestedPaisa = Math.round(parsed * 100);
        return Math.min(requestedPaisa, availableAdvancePaisa, preview.totalPaisa);
      }
    }
    // Default to maximum applicable up to invoice total
    return Math.min(availableAdvancePaisa, preview.totalPaisa);
  }, [applyAdvanceCredit, preview, availableAdvancePaisa, advanceAmountPKR]);

  const netPayableAfterAdvancePaisa = useMemo(() => {
    if (!preview) return 0;
    return Math.max(0, preview.totalPaisa - effectiveAdvancePaisaToApply);
  }, [preview, effectiveAdvancePaisaToApply]);

  // Handle invoice generation
  const handleConfirmAndIssue = async () => {
    if (!preview || !tenant || preview.isAlreadyBilled) return;
    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      // 1. Issue the renewal invoice
      const payload = { subscriptionId: subscription!.id, issueDate: preview.invoice.issueDate, dueDate: preview.invoice.dueDate, billingCycle, customDiscountPaisa: preview.invoice.discountPaisa, customDiscountReason: discountReason || undefined };
      const issued = await invoicesApi.createRenewal(payload, submissionKey(payload));

      // 2. If advance credit selected, apply it immediately
      if (applyAdvanceCredit && effectiveAdvancePaisaToApply > 0) {
        await khataApi.applyAdvance(tenant.id, {
          invoiceId: issued.id,
          idempotencyKey: submissionKey({ invoiceId: issued.id, amountPaisa: effectiveAdvancePaisaToApply }),
          amountPaisa: effectiveAdvancePaisaToApply,
        });
      }

      setIssuedInvoiceId(issued.id);
      setIssuedInvoiceNumber(issued.invoiceNumber);
      if (onSuccess) {
        onSuccess(issued.id);
      }
    } catch (err: unknown) {
      setErrorMsg((err as Error).message || 'Failed to issue renewal invoice.');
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
                  <Receipt className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#9D2558] bg-rose-100/60 px-2.5 py-0.5 rounded-full border border-[#9D2558]/20">
                      Renewal Billing Engine
                    </span>
                    <span className="text-xs text-slate-400">•</span>
                    <span className="text-xs font-mono text-slate-500">
                      Sim Date: <strong>{formatDisplayDate(currentDate)}</strong>
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 tracking-tight mt-0.5">
                    Preview &amp; Issue Renewal Invoice
                  </h3>
                  <p className="text-xs text-slate-500">
                    Generate canonical recurring subscription invoice for upcoming billing period.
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
            {/* SUCCESS STATE */}
            {issuedInvoiceId && issuedInvoiceNumber ? (
              <div className="p-6 rounded-2xl bg-emerald-50/90 border border-emerald-200 text-center space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-600 mx-auto flex items-center justify-center">
                  <CheckCircle2 className="w-7 h-7" />
                </div>
                <div className="space-y-1">
                  <h4 className="text-base font-bold text-emerald-950">
                    Renewal Invoice Successfully Issued
                  </h4>
                  <p className="text-xs text-emerald-700 font-mono">
                    Invoice #{issuedInvoiceNumber} ({issuedInvoiceId})
                  </p>
                  <p className="text-xs text-emerald-600 max-w-md mx-auto pt-1">
                    Coverage period has been locked with natural billing identity.
                    {effectiveAdvancePaisaToApply > 0
                      ? ` Applied ${formatPKR(effectiveAdvancePaisaToApply)} from customer advance.`
                      : ' Invoice is now awaiting payment clearance.'}
                  </p>
                </div>

                <div className="pt-3 flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 rounded-xl bg-white border border-emerald-300 text-emerald-800 text-xs font-bold hover:bg-emerald-100/50 transition-colors cursor-pointer"
                  >
                    Done
                  </button>
                  {tenant && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        navigate(`/tenants/${tenant.id}`);
                      }}
                      className="px-4 py-2 rounded-xl bg-linear-to-r from-[#9D2558] to-[#750D35] text-white text-xs font-bold hover:from-[#851C47] transition-all inline-flex items-center gap-1.5 shadow-2xs cursor-pointer"
                    >
                      <span>View Salon Profile</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  )}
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

                {/* Tenant & Contract Header Card */}
                {tenant && (
                  <div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200/80 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-linear-to-br from-[#9D2558]/10 to-[#851C47]/20 text-[#9D2558] flex items-center justify-center font-bold text-xs shrink-0">
                          {tenant.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <div className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                            <span>{tenant.name}</span>
                            <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-white text-slate-600 font-semibold border border-slate-200">
                              {tenant.id}
                            </span>
                          </div>
                          <div className="text-[11px] font-mono text-slate-400">
                            salonsys.pk/{tenant.slug} • Plan {subscription.planCode} ({planVersion.versionNumber ? `v${planVersion.versionNumber}` : 'v1.0'})
                          </div>
                        </div>
                      </div>

                      <div className="text-right">
                        <span className="text-[10px] text-slate-400 uppercase font-bold block">Current Run-Rate</span>
                        <span className="font-mono font-bold text-slate-900 text-sm tabular-nums">
                          {formatPKR(subscription.contractMonthlyPaisa)}/mo
                        </span>
                      </div>
                    </div>

                    {/* Coverage & Anchor Strip */}
                    <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-200/70 text-xs font-mono">
                      <div className="p-2 rounded-xl bg-white border border-slate-100">
                        <span className="text-[10px] text-slate-400 uppercase block font-sans">Current Service Coverage</span>
                        <span className="font-bold text-slate-700">
                          {subscription.currentPeriodStart} → {subscription.currentPeriodEnd}
                        </span>
                      </div>
                      <div className="p-2 rounded-xl bg-rose-50/60 border border-rose-100">
                        <span className="text-[10px] text-rose-600 uppercase block font-sans font-bold">Upcoming Renewal Period</span>
                        <span className="font-bold text-[#9D2558]">
                          {preview ? `${preview.periodStart} → ${preview.periodEnd}` : 'Calculating...'}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* ALREADY BILLED WARNING BANNER */}
                {preview?.isAlreadyBilled && (
                  <div className="p-4 rounded-2xl bg-amber-50/90 border border-amber-200 text-amber-900 text-xs space-y-2">
                    <div className="flex items-center gap-2 font-bold text-amber-800">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>Natural Billing Identity: Already Invoiced</span>
                    </div>
                    <p className="text-amber-700">
                      An invoice covering coverage period <strong>{preview.periodStart}</strong> to <strong>{preview.periodEnd}</strong> has already been issued ({preview.existingInvoice?.invoiceNumber || preview.existingInvoice?.id}).
                      Duplicate billing for the same period is strictly prohibited.
                    </p>
                    {preview.existingInvoice && tenant && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          navigate(`/tenants/${tenant.id}`);
                        }}
                        className="text-[11px] font-bold text-[#9D2558] hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span>View existing invoice in Salon Profile</span>
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                )}

                {/* Configuration: Billing Cycle & Authorized Discount */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Billing Cycle Toggle */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 block">
                      Billing Cycle
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setBillingCycle('MONTHLY')}
                        disabled={preview?.isAlreadyBilled}
                        className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                          billingCycle === 'MONTHLY'
                            ? 'bg-[#9D2558] text-white border-[#9D2558] shadow-2xs'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        Monthly Renewal
                      </button>
                      <button
                        type="button"
                        onClick={() => setBillingCycle('ANNUAL')}
                        disabled={preview?.isAlreadyBilled}
                        className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                          billingCycle === 'ANNUAL'
                            ? 'bg-[#9D2558] text-white border-[#9D2558] shadow-2xs'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        Annual (12 Mo.)
                      </button>
                    </div>
                  </div>

                  {/* Authorized Discount */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 block">
                      Authorized Discount (PKR)
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-2.5 text-xs font-mono font-bold text-slate-400">
                        PKR
                      </span>
                      <input
                        type="number"
                        min="0"
                        step="100"
                        placeholder="0"
                        value={customDiscountPKR}
                        onChange={(e) => setCustomDiscountPKR(e.target.value)}
                        disabled={preview?.isAlreadyBilled}
                        className="w-full pl-12 pr-3 py-2 rounded-xl border border-slate-200 text-xs font-mono font-bold text-slate-900 focus:outline-hidden focus:border-[#9D2558] focus:ring-1 focus:ring-[#9D2558]"
                      />
                    </div>
                  </div>
                </div>

                {/* Optional Discount Reason */}
                {customDiscountPaisa > 0 && (
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-600 block">
                      Discount Reason / Approval Ref:
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Approved loyalty discount for Q4"
                      value={discountReason}
                      onChange={(e) => setDiscountReason(e.target.value)}
                      disabled={preview?.isAlreadyBilled}
                      className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-hidden focus:border-[#9D2558]"
                    />
                  </div>
                )}

                {/* Strict Invariant Notification */}
                <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/80 text-emerald-800 text-xs flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    <strong>Zero Setup Fee Invariant:</strong> The one-time setup fee is strictly 0 PKR on renewals. Only recurring subscription and branch services are billed.
                  </span>
                </div>

                {/* Line Item Breakdown */}
                {preview && (
                  <div className="rounded-2xl border border-slate-200/90 overflow-hidden space-y-0">
                    <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200/80 flex items-center justify-between text-xs font-bold text-slate-700">
                      <span>Invoice Line Items</span>
                      <span className="font-mono text-[11px] text-slate-500">
                        Coverage: [{preview.periodStart}, {preview.periodEnd})
                      </span>
                    </div>

                    <div className="divide-y divide-slate-100 p-2 space-y-1 text-xs">
                      {preview.invoice.lines.map((line) => (
                        <div key={line.id} className="p-2 flex items-center justify-between gap-3">
                          <div>
                            <div className="font-semibold text-slate-900">{line.description}</div>
                            <div className="text-[10px] font-mono text-slate-400">
                              Purpose: {line.purpose} • Qty: {line.quantity} @ {formatPKR(line.unitPricePaisa)}
                            </div>
                          </div>
                          <div className="text-right font-mono font-bold text-slate-900 tabular-nums">
                            {formatPKR(line.subtotalPaisa)}
                          </div>
                        </div>
                      ))}

                      {preview.discountPaisa > 0 && (
                        <div className="p-2 flex items-center justify-between gap-3 text-emerald-700">
                          <div>
                            <div className="font-semibold">Authorized Discount</div>
                            {preview.discountReason && (
                              <div className="text-[10px]">{preview.discountReason}</div>
                            )}
                          </div>
                          <div className="font-mono font-bold tabular-nums">
                            -{formatPKR(preview.discountPaisa)}
                          </div>
                        </div>
                      )}

                      {preview.taxPaisa > 0 && (
                        <div className="p-2 flex items-center justify-between gap-3 text-slate-600">
                          <div>
                            <div className="font-semibold">Sales Tax</div>
                          </div>
                          <div className="font-mono font-bold tabular-nums">
                            +{formatPKR(preview.taxPaisa)}
                          </div>
                        </div>
                      )}

                      {/* Grand Total Row */}
                      <div className="p-3 bg-slate-50/80 rounded-xl flex items-center justify-between gap-3 border-t border-slate-200">
                        <div>
                          <div className="font-bold text-slate-900 text-sm">Invoice Grand Total</div>
                          <div className="text-[10px] text-slate-500 font-mono">
                            Status: ISSUED (Unpaid)
                          </div>
                        </div>
                        <div className="font-mono font-bold text-lg text-[#9D2558] tabular-nums">
                          {formatPKR(preview.totalPaisa)}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Customer Advance Credit Application Option */}
                {availableAdvancePaisa > 0 && !preview?.isAlreadyBilled && (
                  <div className="p-4 rounded-2xl bg-violet-50/70 border border-violet-200/80 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <CreditCard className="w-4 h-4 text-violet-700" />
                        <span className="text-xs font-bold text-violet-950">
                          Customer Advance Credit Available
                        </span>
                      </div>
                      <span className="font-mono text-xs font-bold text-violet-800 bg-white px-2 py-0.5 rounded-md border border-violet-200">
                        {formatPKR(availableAdvancePaisa)} Available
                      </span>
                    </div>

                    <label className="flex items-start gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={applyAdvanceCredit}
                        onChange={(e) => setApplyAdvanceCredit(e.target.checked)}
                        className="mt-0.5 rounded text-[#9D2558] focus:ring-[#9D2558]"
                      />
                      <span className="text-xs text-violet-900">
                        Apply unapplied advance credit to this renewal invoice.
                        <span className="block text-[11px] text-violet-700/80 mt-0.5">
                          Consumes existing advance liability without recording duplicate cash receipts.
                        </span>
                      </span>
                    </label>

                    {applyAdvanceCredit && (
                      <div className="pt-2 border-t border-violet-200/70 flex items-center justify-between text-xs font-mono">
                        <span className="text-violet-700 font-sans">
                          Advance Applied: <strong>{formatPKR(effectiveAdvancePaisaToApply)}</strong>
                        </span>
                        <span className="text-violet-950 font-bold">
                          Remaining Open: <strong>{formatPKR(netPayableAfterAdvancePaisa)}</strong>
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Footer Actions */}
          {!issuedInvoiceId && (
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
                onClick={handleConfirmAndIssue}
                disabled={isSubmitting || !preview || preview.isAlreadyBilled}
                className={`px-5 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 shadow-sm transition-all cursor-pointer ${
                  preview?.isAlreadyBilled || !preview
                    ? 'bg-slate-200 text-slate-400 cursor-not-allowed shadow-none'
                    : 'bg-linear-to-r from-[#9D2558] to-[#750D35] hover:from-[#851C47] text-white hover:shadow-md'
                }`}
              >
                {isSubmitting ? (
                  <span>Issuing Invoice...</span>
                ) : preview?.isAlreadyBilled ? (
                  <span>Period Already Invoiced</span>
                ) : (
                  <>
                    <span>Confirm &amp; Issue Renewal Invoice</span>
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
