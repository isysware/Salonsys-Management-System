/**
 * SalonSys SaaS Platform Portal — Apply Credit Note & Invoice Adjustment Modal
 * 
 * Complies with strict SaaS financial accounting rules:
 * - Directly adjusts target invoice totalPaisa and outstandingPaisa without cash movement.
 * - Enforces positive adjustment amounts not exceeding remaining balance.
 * - Strictly rejects credit notes against fully settled invoices (no surplus credit or cash refunds).
 * - Requires mandatory justification reason and simulated authorized approver.
 * - Records forensic audit entry and links Credit Note allocation to the invoice.
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  FileSpreadsheet,
  AlertCircle,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Building2,
  Calendar,
  Receipt,
  FileText,
  DollarSign,
  Info,
  HelpCircle,
  Sparkles,
  ArrowRight,
} from 'lucide-react';
import { Invoice } from '../../../domain/types';
import { usePlatformStore } from '../../../store/PlatformStore';
import {
  formatPKR,
  rupeesToPaisa,
  paisaToRupees,
  parsePKRInput,
  subtractPaisa,
} from '../../../domain/calculations/money';
import { formatDisplayDate } from '../../../domain/calculations/dates';

export interface ApplyCreditNoteModalProps {
  invoice: Invoice | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (creditNoteId: string) => void;
}

export const PRESET_CREDIT_REASONS = [
  'Billing rate adjustment / negotiated discount',
  'Service SLA credit / downtime compensation',
  'Goodwill waiver / executive courtesy credit',
  'Customer onboarding promotional waiver',
  'Contract tier transition correction',
  'Hardware / terminal delay billing concession',
  'Other (Custom Justification)',
] as const;

export const AUTHORIZED_APPROVERS = [
  'Super Administrator (Finance Director)',
  'Finance Controller',
  'Senior Billing & Audit Officer',
  'Head of Customer Accounts',
] as const;

export function ApplyCreditNoteModal({
  invoice,
  isOpen,
  onClose,
  onSuccess,
}: ApplyCreditNoteModalProps) {
  const { state, executeCommand } = usePlatformStore();

  // Reactive lookup from live store so updates are immediate
  const activeInvoice = useMemo(() => {
    if (!invoice) return null;
    return state.invoices.find((i) => i.id === invoice.id) || invoice;
  }, [invoice, state.invoices]);

  const tenant = useMemo(() => {
    if (!activeInvoice) return null;
    return state.tenants.find((t) => t.id === activeInvoice.tenantId);
  }, [activeInvoice, state.tenants]);

  // Form states
  const [adjustmentMode, setAdjustmentMode] = useState<'FULL' | 'PARTIAL'>('FULL');
  const [amountRupees, setAmountRupees] = useState<string>('');
  const [reasonPreset, setReasonPreset] = useState<string>(PRESET_CREDIT_REASONS[0]);
  const [customReason, setCustomReason] = useState<string>('');
  const [actor, setActor] = useState<string>(AUTHORIZED_APPROVERS[0]);
  const [targetPurpose, setTargetPurpose] = useState<'ALL' | 'SETUP_FEE' | 'SUBSCRIPTION'>('ALL');
  const [isConfirmed, setIsConfirmed] = useState<boolean>(false);

  // Status & feedback
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [successResult, setSuccessResult] = useState<{
    creditNoteNumber: string;
    amountPaisa: number;
    newOutstandingPaisa: number;
    newTotalPaisa: number;
  } | null>(null);

  const maxCreditablePaisa = activeInvoice?.outstandingPaisa || 0;
  const currentTotalPaisa = activeInvoice?.totalPaisa || 0;
  const currentPaidPaisa = activeInvoice?.paidAmountPaisa || 0;

  // Sync state on modal open
  useEffect(() => {
    if (isOpen && activeInvoice) {
      const maxPaisa = activeInvoice.outstandingPaisa;
      setAdjustmentMode('FULL');
      setAmountRupees(paisaToRupees(maxPaisa).toString());
      setReasonPreset(PRESET_CREDIT_REASONS[0]);
      setCustomReason('');
      setActor(AUTHORIZED_APPROVERS[0]);
      setTargetPurpose('ALL');
      setIsConfirmed(false);
      setErrorMessage(null);
      setIsSubmitting(false);
      setSuccessResult(null);
    }
  }, [isOpen, activeInvoice?.id]);

  // Calculate parsed paisa based on mode
  const parsedAmountPaisa = useMemo(() => {
    if (adjustmentMode === 'FULL') {
      return maxCreditablePaisa;
    }
    const parsed = parsePKRInput(amountRupees);
    return parsed !== null && parsed > 0 ? parsed : 0;
  }, [adjustmentMode, maxCreditablePaisa, amountRupees]);

  // Projected values
  const projectedOutstandingPaisa = Math.max(0, subtractPaisa(maxCreditablePaisa, parsedAmountPaisa));
  const projectedTotalPaisa = Math.max(0, subtractPaisa(currentTotalPaisa, parsedAmountPaisa));
  const isFullySettling = parsedAmountPaisa === maxCreditablePaisa && maxCreditablePaisa > 0;

  // Build the final recorded justification reason
  const finalReason = useMemo(() => {
    if (reasonPreset === 'Other (Custom Justification)') {
      return customReason.trim();
    }
    if (customReason.trim()) {
      return `${reasonPreset}: ${customReason.trim()}`;
    }
    return reasonPreset;
  }, [reasonPreset, customReason]);

  // Validation
  const validationError = useMemo((): string | null => {
    if (!activeInvoice) return 'No invoice selected.';
    if (activeInvoice.status === 'VOIDED') return 'Cannot apply credit note to a voided invoice.';
    if (maxCreditablePaisa <= 0) {
      return 'This invoice is already fully settled. Credit notes cannot be issued against an invoice with zero balance.';
    }
    if (parsedAmountPaisa <= 0) {
      return 'Please enter a valid adjustment amount greater than PKR 0.';
    }
    if (parsedAmountPaisa > maxCreditablePaisa) {
      return `Credit note amount (${formatPKR(parsedAmountPaisa)}) cannot exceed remaining invoice balance (${formatPKR(maxCreditablePaisa)}).`;
    }
    if (!finalReason || finalReason.length < 5) {
      return 'A detailed justification reason (minimum 5 characters) is mandatory.';
    }
    if (!isConfirmed) {
      return 'You must review and check the authorization confirmation before submitting.';
    }
    return null;
  }, [activeInvoice, maxCreditablePaisa, parsedAmountPaisa, finalReason, isConfirmed]);

  const canSubmit = validationError === null && !isSubmitting && !successResult;

  // Handle quick percentage selection
  const handleSetQuickPercentage = (fraction: number) => {
    setAdjustmentMode('PARTIAL');
    const calculatedPaisa = Math.round(maxCreditablePaisa * fraction);
    setAmountRupees(paisaToRupees(calculatedPaisa).toString());
  };

  // Handle Submit
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || !activeInvoice) return;

    setIsSubmitting(true);
    setErrorMessage(null);

    const result = executeCommand({
      type: 'APPLY_CREDIT_NOTE',
      payload: {
        invoiceId: activeInvoice.id,
        amountPaisa: parsedAmountPaisa,
        reason: finalReason,
        actor,
        targetPurpose: targetPurpose === 'ALL' ? undefined : targetPurpose,
      },
    });

    if (!result.success) {
      setErrorMessage(result.error || 'Failed to apply credit note.');
      setIsSubmitting(false);
      return;
    }

    // Lookup latest invoice to extract credit note number
    const updatedInvoice = state.invoices.find((i) => i.id === activeInvoice.id);
    const latestCn = updatedInvoice?.creditNotes?.[updatedInvoice.creditNotes.length - 1];
    const cnNumber = latestCn?.creditNoteNumber || 'CN-2026-XXXX';

    setSuccessResult({
      creditNoteNumber: cnNumber,
      amountPaisa: parsedAmountPaisa,
      newOutstandingPaisa: projectedOutstandingPaisa,
      newTotalPaisa: projectedTotalPaisa,
    });
    setIsSubmitting(false);

    if (onSuccess && latestCn) {
      onSuccess(latestCn.id);
    }
  };

  if (!isOpen || !activeInvoice) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />

      {/* Modal Dialog Card */}
      <div className="relative w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col z-10 animate-in fade-in zoom-in-95 duration-150">
        {/* Header Strip with Rose Velvet Gradient */}
        <div className="px-6 py-5 bg-gradient-to-r from-[#9D2558] via-[#851C47] to-[#70153B] text-white flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5 text-pink-200" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold tracking-tight">Issue Credit Note / Adjust Invoice</h2>
                <span className="px-2 py-0.5 rounded-full bg-white/20 text-white font-mono text-[10px] font-bold">
                  {activeInvoice.invoiceNumber}
                </span>
              </div>
              <p className="text-xs text-pink-100/90 mt-0.5">
                {tenant?.name || 'Salon Client'} • Commercial balance reduction without cash disbursement
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-white/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        {successResult ? (
          /* ================================================================ */
          /* SUCCESS STATE */
          /* ================================================================ */
          <div className="p-8 text-center space-y-6">
            <div className="w-16 h-16 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto text-emerald-600 shadow-inner">
              <CheckCircle2 className="w-9 h-9" />
            </div>

            <div className="space-y-1.5">
              <span className="px-3 py-1 rounded-full bg-purple-50 text-purple-800 border border-purple-200 text-xs font-mono font-bold">
                {successResult.creditNoteNumber}
              </span>
              <h3 className="text-xl font-bold text-slate-900 mt-2">
                Credit Note Issued Successfully
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Invoice <strong className="text-slate-800">{activeInvoice.invoiceNumber}</strong> has been adjusted by{' '}
                <strong className="text-[#9D2558] font-mono">{formatPKR(successResult.amountPaisa)}</strong>.
              </p>
            </div>

            {/* Adjusted Balances Card */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 max-w-md mx-auto grid grid-cols-2 gap-4 text-xs">
              <div className="text-left">
                <span className="text-slate-400 block font-medium">New Total Billed:</span>
                <span className="font-mono font-bold text-slate-900 text-sm">
                  {formatPKR(successResult.newTotalPaisa)}
                </span>
              </div>
              <div className="text-right">
                <span className="text-slate-400 block font-medium">New Outstanding:</span>
                <span className="font-mono font-bold text-[#9D2558] text-sm">
                  {formatPKR(successResult.newOutstandingPaisa)}
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-purple-50/70 border border-purple-200/80 text-[11px] text-purple-900 text-left max-w-md mx-auto space-y-1">
              <div className="font-bold flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-purple-700" />
                <span>Accounting &amp; Audit Reference</span>
              </div>
              <p className="text-purple-700">
                A permanent credit allocation was posted to the invoice. Accounts receivable has been reduced and no cash ledger was touched.
              </p>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#9D2558] to-[#801D48] text-white font-bold text-xs shadow-md shadow-[#9D2558]/20 hover:opacity-95 transition-opacity cursor-pointer"
              >
                Done / Close Window
              </button>
            </div>
          </div>
        ) : (
          /* ================================================================ */
          /* FORM STATE */
          /* ================================================================ */
          <form onSubmit={handleSubmit} className="p-6 space-y-5 overflow-y-auto max-h-[78vh]">
            {/* 1. Target Invoice Summary Card */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-[#9D2558]" />
                  <span className="font-bold text-slate-900">{activeInvoice.invoiceNumber}</span>
                  <span className="text-slate-400 font-mono">({activeInvoice.purpose.replace(/_/g, ' ')})</span>
                </div>
                <div className="text-[11px] text-slate-500">
                  Due: <strong className="text-slate-700">{formatDisplayDate(activeInvoice.dueDate)}</strong>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-200/70 text-xs">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block">
                    Original Total
                  </span>
                  <span className="font-mono font-bold text-slate-800 tabular-nums">
                    {formatPKR(currentTotalPaisa)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block">
                    Paid / Cleared
                  </span>
                  <span className="font-mono font-bold text-emerald-700 tabular-nums">
                    {formatPKR(currentPaidPaisa)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-rose-500 tracking-wider block">
                    Balance Due (Max Credit)
                  </span>
                  <span className="font-mono font-bold text-[#9D2558] tabular-nums text-sm">
                    {formatPKR(maxCreditablePaisa)}
                  </span>
                </div>
              </div>
            </div>

            {/* Zero-Balance / Fully Paid Guardrail Warning */}
            {maxCreditablePaisa <= 0 && (
              <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 flex items-start gap-3 text-xs text-rose-800">
                <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="font-bold block">Credit Note Not Permitted</strong>
                  <span>
                    This invoice has an outstanding balance of PKR 0. In this release, credit notes can only reduce unpaid receivables and cannot be used for cash refunds or unapplied advance credits.
                  </span>
                </div>
              </div>
            )}

            {maxCreditablePaisa > 0 && (
              <>
                {/* 2. Adjustment Mode Selector: Full vs Partial */}
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-700 block uppercase tracking-wider">
                    Adjustment Type
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setAdjustmentMode('FULL');
                        setAmountRupees(paisaToRupees(maxCreditablePaisa).toString());
                      }}
                      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                        adjustmentMode === 'FULL'
                          ? 'bg-[#9D2558]/5 border-[#9D2558] text-[#9D2558] font-bold shadow-xs'
                          : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span>Full Balance Waiver (100%)</span>
                        {adjustmentMode === 'FULL' && <CheckCircle2 className="w-4 h-4 text-[#9D2558]" />}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Settles remaining {formatPKR(maxCreditablePaisa)} in full
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setAdjustmentMode('PARTIAL');
                        if (parsedAmountPaisa === maxCreditablePaisa || parsedAmountPaisa === 0) {
                          setAmountRupees(paisaToRupees(Math.round(maxCreditablePaisa * 0.5)).toString());
                        }
                      }}
                      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                        adjustmentMode === 'PARTIAL'
                          ? 'bg-[#9D2558]/5 border-[#9D2558] text-[#9D2558] font-bold shadow-xs'
                          : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span>Partial Adjustment</span>
                        {adjustmentMode === 'PARTIAL' && <CheckCircle2 className="w-4 h-4 text-[#9D2558]" />}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Specify exact PKR amount or percentage
                      </div>
                    </button>
                  </div>
                </div>

                {/* Partial Amount Input & Quick Percentage Buttons */}
                {adjustmentMode === 'PARTIAL' && (
                  <div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200/80 space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-slate-700">
                        Credit Amount (PKR) <span className="text-rose-500">*</span>
                      </label>
                      <span className="text-[11px] text-slate-500 font-mono">
                        Max Allowed: {formatPKR(maxCreditablePaisa)}
                      </span>
                    </div>

                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 font-mono">
                        PKR
                      </span>
                      <input
                        type="number"
                        min="1"
                        max={paisaToRupees(maxCreditablePaisa)}
                        step="any"
                        value={amountRupees}
                        onChange={(e) => setAmountRupees(e.target.value)}
                        placeholder="0.00"
                        className="w-full pl-12 pr-4 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-900 font-mono font-bold text-base focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558] transition-all"
                      />
                    </div>

                    {/* Quick Percentage Chips */}
                    <div className="flex items-center gap-1.5 pt-1">
                      <span className="text-[10px] uppercase font-bold text-slate-400 mr-1">Quick:</span>
                      {[
                        { label: '25%', fraction: 0.25 },
                        { label: '50%', fraction: 0.5 },
                        { label: '75%', fraction: 0.75 },
                        { label: 'Max (100%)', fraction: 1.0 },
                      ].map((chip) => (
                        <button
                          key={chip.label}
                          type="button"
                          onClick={() => handleSetQuickPercentage(chip.fraction)}
                          className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-semibold transition-colors cursor-pointer"
                        >
                          {chip.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* 3. Live Financial Impact Preview Strip */}
                <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-700 border-b border-slate-100 pb-2">
                    <span className="flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#9D2558]" />
                      <span>Financial Impact Projection</span>
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200">
                      NO CASH IMPACT
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-3 text-xs">
                    <div>
                      <span className="text-slate-400 block text-[11px]">Adjustment:</span>
                      <span className="font-mono font-bold text-purple-800 text-sm tabular-nums">
                        -{formatPKR(parsedAmountPaisa)}
                      </span>
                    </div>

                    <div>
                      <span className="text-slate-400 block text-[11px]">New Total:</span>
                      <span className="font-mono font-bold text-slate-800 tabular-nums">
                        {formatPKR(projectedTotalPaisa)}
                      </span>
                    </div>

                    <div>
                      <span className="text-slate-400 block text-[11px]">New Balance Due:</span>
                      <span
                        className={`font-mono font-bold text-sm tabular-nums ${
                          projectedOutstandingPaisa === 0 ? 'text-emerald-600' : 'text-[#9D2558]'
                        }`}
                      >
                        {formatPKR(projectedOutstandingPaisa)}
                      </span>
                    </div>
                  </div>

                  <div className="text-[11px] text-slate-500 pt-1 flex items-center justify-between">
                    <span>
                      Resulting Status:{' '}
                      <strong className="text-slate-800 uppercase font-mono">
                        {projectedOutstandingPaisa === 0
                          ? 'PAID (Settled)'
                          : currentPaidPaisa > 0
                          ? 'PARTIALLY PAID'
                          : activeInvoice.status}
                      </strong>
                    </span>
                    {isFullySettling && (
                      <span className="text-emerald-700 font-semibold flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        <span>Closes invoice completely</span>
                      </span>
                    )}
                  </div>
                </div>

                {/* 4. Mandatory Reason Selection & Details */}
                <div className="space-y-3">
                  <div>
                    <label className="text-xs font-bold text-slate-700 block uppercase tracking-wider mb-1.5">
                      Commercial Justification Reason <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={reasonPreset}
                      onChange={(e) => setReasonPreset(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558] transition-all cursor-pointer"
                    >
                      {PRESET_CREDIT_REASONS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-medium text-slate-600 block mb-1">
                      {reasonPreset === 'Other (Custom Justification)'
                        ? 'Custom Reason (Required, min 5 chars)'
                        : 'Supplemental Audit Note (Optional)'}
                    </label>
                    <textarea
                      rows={2}
                      value={customReason}
                      onChange={(e) => setCustomReason(e.target.value)}
                      placeholder={
                        reasonPreset === 'Other (Custom Justification)'
                          ? 'Provide clear accounting reason for this credit note adjustment...'
                          : 'Reference SLA incident ticket, board resolution or commercial email thread...'
                      }
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558] transition-all resize-none"
                    />
                  </div>
                </div>

                {/* 5. Target Purpose Scope (Optional) */}
                {activeInvoice.lines && activeInvoice.lines.length > 1 && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 block uppercase tracking-wider">
                      Target Line Purpose Scope
                    </label>
                    <div className="flex items-center gap-2">
                      {[
                        { key: 'ALL', label: 'Entire Invoice' },
                        { key: 'SUBSCRIPTION', label: 'Subscription Fee' },
                        { key: 'SETUP_FEE', label: 'Setup Fee' },
                      ].map((item) => (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => setTargetPurpose(item.key as any)}
                          className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                            targetPurpose === item.key
                              ? 'bg-[#9D2558] text-white border-[#9D2558]'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* 6. Authorized Approver Selector */}
                <div>
                  <label className="text-xs font-bold text-slate-700 block uppercase tracking-wider mb-1.5">
                    Authorized Signatory / Approver
                  </label>
                  <select
                    value={actor}
                    onChange={(e) => setActor(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558] transition-all cursor-pointer"
                  >
                    {AUTHORIZED_APPROVERS.map((app) => (
                      <option key={app} value={app}>
                        {app}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 7. Legal / Compliance Checkbox */}
                <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200/80 space-y-2">
                  <label className="flex items-start gap-2.5 cursor-pointer text-xs text-amber-900 leading-snug">
                    <input
                      type="checkbox"
                      checked={isConfirmed}
                      onChange={(e) => setIsConfirmed(e.target.checked)}
                      className="mt-0.5 rounded text-[#9D2558] focus:ring-[#9D2558] cursor-pointer"
                    />
                    <span>
                      I authorize this credit note adjustment under SaaS commercial compliance guidelines. I confirm that this transaction will permanently reduce accounts receivable for <strong>{tenant?.name || 'this client'}</strong> without cash disbursement.
                    </span>
                  </label>
                </div>

                {/* Error Banner */}
                {errorMessage && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                {/* Soft Form Warning if not submittable */}
                {!isConfirmed && !errorMessage && (
                  <div className="text-[11px] text-slate-400 text-center flex items-center justify-center gap-1.5">
                    <Info className="w-3.5 h-3.5" />
                    <span>Check the authorization box above to activate submission.</span>
                  </div>
                )}
              </>
            )}

            {/* Modal Footer Controls */}
            <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 text-xs font-semibold transition-colors cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={!canSubmit}
                className={`px-5 py-2.5 rounded-xl font-bold text-xs shadow-md transition-all flex items-center gap-2 ${
                  canSubmit
                    ? 'bg-gradient-to-r from-[#9D2558] to-[#801D48] text-white hover:opacity-95 shadow-[#9D2558]/20 cursor-pointer'
                    : 'bg-slate-200 text-slate-400 cursor-not-allowed shadow-none'
                }`}
              >
                {isSubmitting ? (
                  <span>Processing Adjustment...</span>
                ) : (
                  <>
                    <FileSpreadsheet className="w-4 h-4" />
                    <span>Post Credit Note ({formatPKR(parsedAmountPaisa)})</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
