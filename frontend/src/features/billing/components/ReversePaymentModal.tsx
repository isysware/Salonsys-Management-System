/**
 * SalonSys SaaS Platform Portal — Reverse Payment Modal
 * 
 * Complies with strict SaaS accounting rules:
 * - Marks payment permanently as REVERSED.
 * - Deducts original amount from target asset account via CREDIT ledger entry.
 * - Unwinds downstream invoice allocations and restores unpaid balances.
 * - Safely unwinds downstream customer advance deposits without clamping.
 * - Enforces mandatory non-empty reason, simulated operator attribution, and confirmation.
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  RotateCcw,
  AlertCircle,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  Building2,
  Calendar,
  Receipt,
  FileText,
  DollarSign,
  Info,
  Sparkles,
  ArrowRight,
  Landmark,
} from 'lucide-react';
import { Payment } from '../../../domain/types';
import { usePlatformStore } from '../../../store/PlatformStore';
import { paymentsApi } from '../../../api/finance';
import { ApiError } from '../../../api/client';
import { formatPKR, subtractPaisa } from '../../../domain/calculations/money';
import { formatDisplayDate } from '../../../domain/calculations/dates';

export interface ReversePaymentModalProps {
  payment: Payment | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export const PRESET_REVERSAL_REASONS = [
  'Bank transfer recall / customer chargeback',
  'Erroneous duplicate entry cancellation',
  'Bounced instrument / dishonored cheque',
  'Dishonored online gateway transaction',
  'Customer cancellation of annual advance agreement',
  'Other (Custom Justification)',
] as const;

export const AUTHORIZED_APPROVERS = [
  'Super Administrator (Finance Director)',
  'Finance Controller',
  'Senior Billing & Audit Officer',
] as const;

export function ReversePaymentModal({
  payment: propPayment,
  isOpen,
  onClose,
  onSuccess,
}: ReversePaymentModalProps) {
  const { state, executeCommand } = usePlatformStore();

  const payment = useMemo(() => {
    if (!propPayment) return null;
    return state.payments.find((p) => p.id === propPayment.id) || propPayment;
  }, [propPayment, state.payments]);

  const tenant = useMemo(() => {
    if (!payment) return null;
    return state.tenants.find((t) => t.id === payment.tenantId);
  }, [payment, state.tenants]);

  const account = useMemo(() => {
    if (!payment) return null;
    return state.accounts.find((a) => a.id === payment.accountId);
  }, [payment, state.accounts]);

  // Form states
  const [reasonPreset, setReasonPreset] = useState<string>(PRESET_REVERSAL_REASONS[0]);
  const [customReason, setCustomReason] = useState<string>('');
  const [actor, setActor] = useState<string>(AUTHORIZED_APPROVERS[0]);
  const [isConfirmed, setIsConfirmed] = useState<boolean>(false);

  // Submission feedback states
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [successResult, setSuccessResult] = useState<boolean>(false);

  // Sync state on open
  useEffect(() => {
    if (isOpen) {
      setReasonPreset(PRESET_REVERSAL_REASONS[0]);
      setCustomReason('');
      setActor(AUTHORIZED_APPROVERS[0]);
      setIsConfirmed(false);
      setErrorMessage(null);
      setIsSubmitting(false);
      setSuccessResult(false);
    }
  }, [isOpen, payment?.id]);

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
    if (!payment) return 'No payment selected.';
    if (payment.status === 'REVERSED') {
      return `Payment '${payment.receiptNumber}' has already been reversed.`;
    }
    if (payment.status !== 'CLEARED') {
      return `Only CLEARED payments can be reversed. Current status: ${payment.status}`;
    }
    if (!account) {
      return 'Payment account not found.';
    }
    if (account.balancePaisa < payment.amountPaisa) {
      return `Account '${account.name}' has insufficient balance (${formatPKR(account.balancePaisa)}) to reverse ${formatPKR(payment.amountPaisa)}.`;
    }
    if (!finalReason || finalReason.length < 5) {
      return 'A detailed justification reason (minimum 5 characters) is mandatory.';
    }
    if (!isConfirmed) {
      return 'You must review and check the reversal authorization confirmation.';
    }
    return null;
  }, [payment, account, finalReason, isConfirmed]);

  const canSubmit = validationError === null && !isSubmitting && !successResult;

  // Submit Handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || !payment) return;

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      await paymentsApi.reverse(payment.id, { reason: finalReason });
      setSuccessResult(true);
      setIsSubmitting(false);

      if (onSuccess) {
        onSuccess();
      }
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : 'Failed to reverse payment.');
      setIsSubmitting(false);
    }
  };

  if (!isOpen || !payment) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />

      {/* Modal Dialog Card */}
      <div className="relative w-full max-w-xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col z-10 animate-in fade-in zoom-in-95 duration-150">
        {/* Header Strip */}
        <div className="px-6 py-5 bg-gradient-to-r from-rose-900 via-rose-800 to-slate-900 text-white flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center shrink-0">
              <RotateCcw className="w-5 h-5 text-rose-200" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold tracking-tight">Reverse Payment Transaction</h2>
                <span className="px-2 py-0.5 rounded-full bg-white/20 text-white font-mono text-[10px] font-bold">
                  {payment.receiptNumber}
                </span>
              </div>
              <p className="text-xs text-rose-200/90 mt-0.5">
                {tenant?.name || 'Salon Client'} • Total reversal and downstream ledger unwinding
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
          /* SUCCESS CONFIRMATION STATE */
          /* ================================================================ */
          <div className="p-8 text-center space-y-6">
            <div className="w-16 h-16 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto text-emerald-600 shadow-inner">
              <CheckCircle2 className="w-9 h-9" />
            </div>

            <div className="space-y-1.5">
              <span className="px-3 py-1 rounded-full bg-rose-50 text-rose-800 border border-rose-200 text-xs font-mono font-bold">
                REVERSED
              </span>
              <h3 className="text-xl font-bold text-slate-900 mt-2">
                Payment Reversed Successfully
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Receipt <strong className="text-slate-800">{payment.receiptNumber}</strong> ({formatPKR(payment.amountPaisa)}) has been permanently reversed.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 max-w-md mx-auto text-xs space-y-1.5 text-left">
              <div className="flex justify-between">
                <span className="text-slate-500">Debited Account:</span>
                <span className="font-semibold text-slate-800">{account?.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Amount Reversed:</span>
                <span className="font-mono font-bold text-rose-700">-{formatPKR(payment.amountPaisa)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Ledger Entry:</span>
                <span className="font-mono text-purple-800 font-semibold">CREDIT (REVERSAL)</span>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-6 py-2.5 rounded-xl bg-slate-900 text-white font-bold text-xs hover:bg-black transition-colors cursor-pointer"
              >
                Done / Close Window
              </button>
            </div>
          </div>
        ) : (
          /* ================================================================ */
          /* REVERSAL FORM */
          /* ================================================================ */
          <form onSubmit={handleSubmit} className="p-6 space-y-5 overflow-y-auto max-h-[78vh]">
            {/* 1. Payment Summary Card */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-800 flex items-center gap-1.5">
                  <Receipt className="w-4 h-4 text-rose-700" />
                  <span>{payment.receiptNumber}</span>
                  {payment.referenceNumber && (
                    <span className="text-slate-400 font-mono">(Ref: {payment.referenceNumber})</span>
                  )}
                </span>
                <span className="font-mono text-slate-500">{formatDisplayDate(payment.paymentDate)}</span>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-200/70">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block">
                    Salon Payer
                  </span>
                  <span className="font-bold text-slate-900">{tenant?.name || payment.tenantId}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block">
                    Receiving Account
                  </span>
                  <span className="font-semibold text-slate-800">{account?.name || payment.accountId}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block">
                    Payment Method
                  </span>
                  <span className="font-semibold text-slate-800">{payment.method.replace(/_/g, ' ')}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-rose-600 tracking-wider block">
                    Reversal Amount
                  </span>
                  <span className="font-mono font-bold text-sm text-rose-700">{formatPKR(payment.amountPaisa)}</span>
                </div>
              </div>
            </div>

            {/* 2. Downstream Impact Warning */}
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200/90 text-xs space-y-2 text-rose-900">
              <div className="font-bold flex items-center gap-1.5 text-rose-800">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>Forensic Reversal Impact Notice</span>
              </div>
              <ul className="list-disc pl-5 space-y-1 text-rose-800/90 text-[11px]">
                <li>
                  Deducts <strong className="font-mono">{formatPKR(payment.amountPaisa)}</strong> from <strong>{account?.name}</strong>.
                </li>
                <li>
                  Posts a permanent <strong>CREDIT</strong> entry to the account ledger referencing this reversal.
                </li>
                <li>
                  Unwinds any invoice allocations funded by this payment and <strong>re-opens unpaid invoice receivables</strong>.
                </li>
                <li>
                  Unwinds unapplied customer advances or downstream consumed advances without clamping.
                </li>
              </ul>
            </div>

            {/* 3. Reversal Reason */}
            <div className="space-y-3">
              <div>
                <label className="text-xs font-bold text-slate-700 block uppercase tracking-wider mb-1.5">
                  Reversal Reason <span className="text-rose-500">*</span>
                </label>
                <select
                  value={reasonPreset}
                  onChange={(e) => setReasonPreset(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 transition-all cursor-pointer"
                >
                  {PRESET_REVERSAL_REASONS.map((r) => (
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
                      ? 'State the forensic reason for voiding this payment...'
                      : 'Reference bank chargeback ticket, transaction dispute ID, or audit note...'
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 transition-all resize-none"
                />
              </div>
            </div>

            {/* 4. Authorized Approver */}
            <div>
              <label className="text-xs font-bold text-slate-700 block uppercase tracking-wider mb-1.5">
                Authorized Approver
              </label>
              <select
                value={actor}
                onChange={(e) => setActor(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 transition-all cursor-pointer"
              >
                {AUTHORIZED_APPROVERS.map((app) => (
                  <option key={app} value={app}>
                    {app}
                  </option>
                ))}
              </select>
            </div>

            {/* 5. Authorization Checkbox */}
            <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200/80 space-y-2">
              <label className="flex items-start gap-2.5 cursor-pointer text-xs text-amber-900 leading-snug">
                <input
                  type="checkbox"
                  checked={isConfirmed}
                  onChange={(e) => setIsConfirmed(e.target.checked)}
                  className="mt-0.5 rounded text-rose-600 focus:ring-rose-500 cursor-pointer"
                />
                <span>
                  I authorize this permanent transaction reversal. I understand this action permanently debits <strong>{account?.name}</strong> and unwinds downstream invoice settlements.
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

            {/* Footer */}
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
                    ? 'bg-rose-600 hover:bg-rose-700 text-white shadow-rose-600/20 cursor-pointer'
                    : 'bg-slate-200 text-slate-400 cursor-not-allowed shadow-none'
                }`}
              >
                {isSubmitting ? (
                  <span>Reversing Transaction...</span>
                ) : (
                  <>
                    <RotateCcw className="w-4 h-4" />
                    <span>Confirm &amp; Reverse ({formatPKR(payment.amountPaisa)})</span>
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
