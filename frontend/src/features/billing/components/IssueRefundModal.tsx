/**
 * SalonSys SaaS Platform Portal — Issue Cash / Bank Refund Modal
 * 
 * Complies with strict SaaS accounting rules:
 * - Posts approved cash/bank refunds as CREDIT movements in asset accounts.
 * - Enforces positive refund amounts not exceeding actual cash collected.
 * - Strictly prevents refunding non-cash credit notes in cash.
 * - Checks source account balance to prevent negative cash accounts.
 * - Unwinds paid invoice balances and re-opens outstanding receivables.
 * - Requires mandatory reason, simulated authorized approver, and confirmation.
 */

import React, { useState, useEffect, useMemo } from 'react';
import { uuidV4 } from '../../../lib/uuid';
import {
  X,
  RotateCcw,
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
  Sparkles,
  ArrowRight,
  Landmark,
  Wallet,
} from 'lucide-react';
import { Invoice, Payment, PaymentAccount } from '../../../domain/types';
import { usePlatformStore } from '../../../store/PlatformStore';
import { khataApi } from '../../../api/finance';
import { ApiError } from '../../../api/client';
import {
  formatPKR,
  rupeesToPaisa,
  paisaToRupees,
  parsePKRInput,
  subtractPaisa,
  addPaisa,
} from '../../../domain/calculations/money';
import { formatDisplayDate } from '../../../domain/calculations/dates';

export interface IssueRefundModalProps {
  isOpen: boolean;
  onClose: () => void;
  invoice?: Invoice | null;
  payment?: Payment | null;
  tenantId?: string;
  onSuccess?: (refundId: string) => void;
}

export const PRESET_REFUND_REASONS = [
  'Customer cancellation / early termination refund',
  'Billing overcharge refund',
  'SLA downtime service credit refund',
  'Duplicate payment cash return',
  'Customer advance balance withdrawal',
  'Commercial courtesy concession refund',
  'Other (Custom Justification)',
] as const;

export const AUTHORIZED_APPROVERS = [
  'Super Administrator (Finance Director)',
  'Finance Controller',
  'Senior Billing & Audit Officer',
  'Head of Commercial Operations',
] as const;

export function IssueRefundModal({
  isOpen,
  onClose,
  invoice: propInvoice,
  payment: propPayment,
  tenantId: propTenantId,
  onSuccess,
}: IssueRefundModalProps) {
  const { state, executeCommand } = usePlatformStore();

  // Reactive lookups
  const invoice = useMemo(() => {
    if (!propInvoice) return null;
    return state.invoices.find((i) => i.id === propInvoice.id) || propInvoice;
  }, [propInvoice, state.invoices]);

  const payment = useMemo(() => {
    if (!propPayment) return null;
    return state.payments.find((p) => p.id === propPayment.id) || propPayment;
  }, [propPayment, state.payments]);

  const targetTenantId = invoice?.tenantId || payment?.tenantId || propTenantId || '';
  const tenant = useMemo(() => {
    if (!targetTenantId) return null;
    return state.tenants.find((t) => t.id === targetTenantId);
  }, [targetTenantId, state.tenants]);

  const activeAccounts = useMemo(() => {
    return (state.accounts || []).filter((a) => a.isActive);
  }, [state.accounts]);

  // Determine maximum refundable cash amount
  const maxRefundablePaisa = useMemo(() => {
    if (invoice) {
      return invoice.paidAmountPaisa;
    }
    if (payment) {
      return Math.max(0, subtractPaisa(payment.amountPaisa, payment.refundedAmountPaisa || 0));
    }
    if (targetTenantId) {
      const adv = state.customerAdvances?.[targetTenantId];
      return adv?.unappliedBalancePaisa || 0;
    }
    return 0;
  }, [invoice, payment, targetTenantId, state.customerAdvances]);

  // Form states
  const [refundMode, setRefundMode] = useState<'FULL' | 'PARTIAL'>('FULL');
  const [amountRupees, setAmountRupees] = useState<string>('');
  const [selectedAccountId, setSelectedAccountId] = useState<string>('');
  const [reasonPreset, setReasonPreset] = useState<string>(PRESET_REFUND_REASONS[0]);
  const [customReason, setCustomReason] = useState<string>('');
  const [actor, setActor] = useState<string>(AUTHORIZED_APPROVERS[0]);
  const [isConfirmed, setIsConfirmed] = useState<boolean>(false);

  // Submission feedback states
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [successResult, setSuccessResult] = useState<{
    refundNumber: string;
    amountPaisa: number;
    accountName: string;
    newAccountBalancePaisa: number;
  } | null>(null);

  // Sync state on open
  useEffect(() => {
    if (isOpen) {
      setRefundMode('FULL');
      setAmountRupees(paisaToRupees(maxRefundablePaisa).toString());

      // Default payout account
      const defaultAcc =
        payment?.accountId && activeAccounts.some((a) => a.id === payment.accountId)
          ? payment.accountId
          : activeAccounts[0]?.id || '';
      setSelectedAccountId(defaultAcc);

      setReasonPreset(PRESET_REFUND_REASONS[0]);
      setCustomReason('');
      setActor(AUTHORIZED_APPROVERS[0]);
      setIsConfirmed(false);
      setErrorMessage(null);
      setIsSubmitting(false);
      setSuccessResult(null);
    }
  }, [isOpen, maxRefundablePaisa, payment?.accountId, activeAccounts]);

  // Selected account entity
  const selectedAccount = useMemo(() => {
    return activeAccounts.find((a) => a.id === selectedAccountId) || activeAccounts[0];
  }, [activeAccounts, selectedAccountId]);

  // Parsed paisa based on mode
  const parsedAmountPaisa = useMemo(() => {
    if (refundMode === 'FULL') {
      return maxRefundablePaisa;
    }
    const parsed = parsePKRInput(amountRupees);
    return parsed !== null && parsed > 0 ? parsed : 0;
  }, [refundMode, maxRefundablePaisa, amountRupees]);

  // Final reason
  const finalReason = useMemo(() => {
    if (reasonPreset === 'Other (Custom Justification)') {
      return customReason.trim();
    }
    if (customReason.trim()) {
      return `${reasonPreset}: ${customReason.trim()}`;
    }
    return reasonPreset;
  }, [reasonPreset, customReason]);

  // Credit note audit check
  const hasCreditNotes = Boolean(invoice && invoice.creditNotes && invoice.creditNotes.length > 0);
  const creditNotesTotalPaisa = invoice?.creditNotes?.reduce((s, c) => addPaisa(s, c.amountPaisa), 0) || 0;

  // Validation
  const validationError = useMemo((): string | null => {
    if (!targetTenantId) return 'No tenant associated with refund.';
    if (maxRefundablePaisa <= 0) {
      if (hasCreditNotes) {
        return 'Cannot issue cash refund: This invoice was settled by commercial credit notes. Credit notes cannot be refunded in cash.';
      }
      return 'No cleared cash available for refund on this record.';
    }
    if (parsedAmountPaisa <= 0) {
      return 'Please enter a valid refund amount greater than PKR 0.';
    }
    if (parsedAmountPaisa > maxRefundablePaisa) {
      return `Refund amount (${formatPKR(parsedAmountPaisa)}) cannot exceed available cash (${formatPKR(maxRefundablePaisa)}).`;
    }
    if (!selectedAccount) {
      return 'Please select an active payout account.';
    }
    if (selectedAccount.balancePaisa < parsedAmountPaisa) {
      return `Selected account '${selectedAccount.name}' has insufficient funds (${formatPKR(selectedAccount.balancePaisa)}) to disburse ${formatPKR(parsedAmountPaisa)}.`;
    }
    if (!finalReason || finalReason.length < 5) {
      return 'A detailed justification reason (minimum 5 characters) is required.';
    }
    if (!isConfirmed) {
      return 'You must review and check the authorization confirmation before submitting.';
    }
    return null;
  }, [targetTenantId, maxRefundablePaisa, hasCreditNotes, parsedAmountPaisa, selectedAccount, finalReason, isConfirmed]);

  const canSubmit = validationError === null && !isSubmitting && !successResult;

  // Quick percentage handler
  const handleSetQuickPercentage = (fraction: number) => {
    setRefundMode('PARTIAL');
    const calculatedPaisa = Math.round(maxRefundablePaisa * fraction);
    setAmountRupees(paisaToRupees(calculatedPaisa).toString());
  };

  // Submit Handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || !selectedAccount) return;

    setIsSubmitting(true);
    setErrorMessage(null);

    const refundType = invoice
      ? 'INVOICE_REFUND'
      : payment
      ? 'PAYMENT_REFUND'
      : 'ADVANCE_REFUND';

    try {
      const res = await khataApi.recordRefund(
        {
          tenantId: targetTenantId,
          accountId: selectedAccount.id,
          amountPaisa: parsedAmountPaisa,
          reason: finalReason,
          refundType,
          paymentId: payment?.id,
          invoiceId: invoice?.id,
        },
        uuidV4(),
      ) as { id?: string; refundNumber?: string } | null;

      const refundNumber = res?.refundNumber;
      if (!refundNumber) {
        throw new Error('Backend did not return a refund reference.');
      }

      setSuccessResult({
        refundNumber,
        amountPaisa: parsedAmountPaisa,
        accountName: selectedAccount.name,
        newAccountBalancePaisa: subtractPaisa(selectedAccount.balancePaisa, parsedAmountPaisa),
      });
      setIsSubmitting(false);

      if (onSuccess && res?.id) {
        onSuccess(res.id);
      }
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : 'Failed to record refund.');
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />

      {/* Modal Dialog Card */}
      <div className="relative w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col z-10 animate-in fade-in zoom-in-95 duration-150">
        {/* Header Strip with Velvet Rose Gradient */}
        <div className="px-6 py-5 bg-gradient-to-r from-[#9D2558] via-[#851C47] to-[#70153B] text-white flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center shrink-0">
              <RotateCcw className="w-5 h-5 text-pink-200" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold tracking-tight">Issue Cash / Bank Refund</h2>
                {invoice && (
                  <span className="px-2 py-0.5 rounded-full bg-white/20 text-white font-mono text-[10px] font-bold">
                    {invoice.invoiceNumber}
                  </span>
                )}
                {payment && !invoice && (
                  <span className="px-2 py-0.5 rounded-full bg-white/20 text-white font-mono text-[10px] font-bold">
                    {payment.receiptNumber}
                  </span>
                )}
              </div>
              <p className="text-xs text-pink-100/90 mt-0.5">
                {tenant?.name || 'Salon Client'} • Disburse funds from company asset account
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
                {successResult.refundNumber}
              </span>
              <h3 className="text-xl font-bold text-slate-900 mt-2">
                Refund Disbursed Successfully
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                <strong className="text-slate-800 font-mono text-sm text-[#9D2558]">
                  {formatPKR(successResult.amountPaisa)}
                </strong>{' '}
                was refunded to <strong className="text-slate-800">{tenant?.name}</strong> from{' '}
                <strong className="text-slate-800">{successResult.accountName}</strong>.
              </p>
            </div>

            {/* Account & Ledger Impact Card */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 max-w-md mx-auto grid grid-cols-2 gap-4 text-xs">
              <div className="text-left">
                <span className="text-slate-400 block font-medium">Source Account:</span>
                <span className="font-semibold text-slate-900">{successResult.accountName}</span>
              </div>
              <div className="text-right">
                <span className="text-slate-400 block font-medium">Remaining Balance:</span>
                <span className="font-mono font-bold text-slate-900">
                  {formatPKR(successResult.newAccountBalancePaisa)}
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-purple-50/70 border border-purple-200/80 text-[11px] text-purple-900 text-left max-w-md mx-auto space-y-1">
              <div className="font-bold flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-purple-700" />
                <span>Accounting &amp; Ledger Audit Reference</span>
              </div>
              <p className="text-purple-700">
                A CREDIT transaction was posted to the asset account ledger. Net cash collections have been reduced and receivable records have been reconciled.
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
          /* REFUND FORM */
          /* ================================================================ */
          <form onSubmit={handleSubmit} className="p-6 space-y-5 overflow-y-auto max-h-[78vh]">
            {/* 1. Target Summary Strip */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-[#9D2558]" />
                  <span className="font-bold text-slate-900">
                    {invoice ? invoice.invoiceNumber : payment ? payment.receiptNumber : 'Customer Advance'}
                  </span>
                  <span className="text-slate-400 font-mono">({tenant?.name || 'Salon Client'})</span>
                </div>
                <div className="text-[11px] text-slate-500">
                  Client: <strong className="text-slate-700">{tenant?.slug || targetTenantId}</strong>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-200/70 text-xs">
                {invoice && (
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block">
                      Invoiced Total
                    </span>
                    <span className="font-mono font-bold text-slate-800 tabular-nums">
                      {formatPKR(invoice.totalPaisa)}
                    </span>
                  </div>
                )}
                {payment && (
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block">
                      Payment Received
                    </span>
                    <span className="font-mono font-bold text-slate-800 tabular-nums">
                      {formatPKR(payment.amountPaisa)}
                    </span>
                  </div>
                )}
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block">
                    Cash Cleared
                  </span>
                  <span className="font-mono font-bold text-emerald-700 tabular-nums">
                    {formatPKR(maxRefundablePaisa)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-rose-500 tracking-wider block">
                    Max Refundable
                  </span>
                  <span className="font-mono font-bold text-[#9D2558] tabular-nums text-sm">
                    {formatPKR(maxRefundablePaisa)}
                  </span>
                </div>
              </div>

              {/* Credit Note Separation Callout if invoice has credit notes */}
              {hasCreditNotes && (
                <div className="mt-2 p-2.5 rounded-xl bg-purple-50 border border-purple-200 text-[11px] text-purple-900 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-purple-600" />
                    <span>Applied Non-Cash Credit Notes:</span>
                  </span>
                  <span className="font-mono font-bold">
                    -{formatPKR(creditNotesTotalPaisa)} (Non-Refundable)
                  </span>
                </div>
              )}
            </div>

            {/* Zero Cash Refund Guardrail */}
            {maxRefundablePaisa <= 0 && (
              <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 flex items-start gap-3 text-xs text-rose-800">
                <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="font-bold block">Cash Refund Not Available</strong>
                  <span>
                    {hasCreditNotes
                      ? 'This invoice was settled via commercial credit notes. In accordance with strict accounting rules, non-cash credit notes cannot be disbursed as cash.'
                      : 'This record has zero cleared cash available for refund.'}
                  </span>
                </div>
              </div>
            )}

            {maxRefundablePaisa > 0 && (
              <>
                {/* 2. Refund Mode: Full vs Partial */}
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-700 block uppercase tracking-wider">
                    Refund Amount Selection
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setRefundMode('FULL');
                        setAmountRupees(paisaToRupees(maxRefundablePaisa).toString());
                      }}
                      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                        refundMode === 'FULL'
                          ? 'bg-[#9D2558]/5 border-[#9D2558] text-[#9D2558] font-bold shadow-xs'
                          : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span>Full Cash Refund (100%)</span>
                        {refundMode === 'FULL' && <CheckCircle2 className="w-4 h-4 text-[#9D2558]" />}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Disburses entire {formatPKR(maxRefundablePaisa)}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setRefundMode('PARTIAL');
                        if (parsedAmountPaisa === maxRefundablePaisa || parsedAmountPaisa === 0) {
                          setAmountRupees(paisaToRupees(Math.round(maxRefundablePaisa * 0.5)).toString());
                        }
                      }}
                      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                        refundMode === 'PARTIAL'
                          ? 'bg-[#9D2558]/5 border-[#9D2558] text-[#9D2558] font-bold shadow-xs'
                          : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span>Partial Refund</span>
                        {refundMode === 'PARTIAL' && <CheckCircle2 className="w-4 h-4 text-[#9D2558]" />}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Custom amount / percentage
                      </div>
                    </button>
                  </div>
                </div>

                {/* Partial Amount Input & Percentage Chips */}
                {refundMode === 'PARTIAL' && (
                  <div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200/80 space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-slate-700">
                        Refund Amount (PKR) <span className="text-rose-500">*</span>
                      </label>
                      <span className="text-[11px] text-slate-500 font-mono">
                        Max Allowed: {formatPKR(maxRefundablePaisa)}
                      </span>
                    </div>

                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 font-mono">
                        PKR
                      </span>
                      <input
                        type="number"
                        min="1"
                        max={paisaToRupees(maxRefundablePaisa)}
                        step="any"
                        value={amountRupees}
                        onChange={(e) => setAmountRupees(e.target.value)}
                        placeholder="0.00"
                        className="w-full pl-12 pr-4 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-900 font-mono font-bold text-base focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558] transition-all"
                      />
                    </div>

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

                {/* 3. Source Disbursing Account */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-bold text-slate-700 block uppercase tracking-wider">
                      Payout Source Account <span className="text-rose-500">*</span>
                    </label>
                    {selectedAccount && (
                      <span className="text-[11px] text-slate-500 font-mono">
                        Available Balance: <strong>{formatPKR(selectedAccount.balancePaisa)}</strong>
                      </span>
                    )}
                  </div>

                  <select
                    value={selectedAccountId}
                    onChange={(e) => setSelectedAccountId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558] transition-all cursor-pointer"
                  >
                    {activeAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} ({acc.accountNumberMasked}) — Balance: {formatPKR(acc.balancePaisa)}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 4. Live Impact Projection */}
                <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-700 border-b border-slate-100 pb-2">
                    <span className="flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#9D2558]" />
                      <span>Financial &amp; Ledger Impact</span>
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200">
                      CREDIT DISBURSEMENT
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-3 text-xs">
                    <div>
                      <span className="text-slate-400 block text-[11px]">Disbursement:</span>
                      <span className="font-mono font-bold text-rose-700 text-sm tabular-nums">
                        -{formatPKR(parsedAmountPaisa)}
                      </span>
                    </div>

                    <div>
                      <span className="text-slate-400 block text-[11px]">Source Account:</span>
                      <span className="font-mono font-semibold text-slate-800 tabular-nums">
                        {selectedAccount
                          ? formatPKR(Math.max(0, subtractPaisa(selectedAccount.balancePaisa, parsedAmountPaisa)))
                          : '—'}
                      </span>
                    </div>

                    <div>
                      <span className="text-slate-400 block text-[11px]">Receivable Restored:</span>
                      <span className="font-mono font-bold text-[#9D2558] tabular-nums">
                        +{formatPKR(parsedAmountPaisa)}
                      </span>
                    </div>
                  </div>

                  <div className="text-[11px] text-slate-500 pt-1 flex items-center justify-between">
                    <span>
                      Effect: <strong>Reduces cash collections &amp; asset ledger by {formatPKR(parsedAmountPaisa)}</strong>
                    </span>
                  </div>
                </div>

                {/* 5. Mandatory Reason */}
                <div className="space-y-3">
                  <div>
                    <label className="text-xs font-bold text-slate-700 block uppercase tracking-wider mb-1.5">
                      Refund Justification Reason <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={reasonPreset}
                      onChange={(e) => setReasonPreset(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558] transition-all cursor-pointer"
                    >
                      {PRESET_REFUND_REASONS.map((r) => (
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
                          ? 'Provide clear banking/commercial justification for refund payout...'
                          : 'Reference bank transaction reference, customer ticket, or executive authorization...'
                      }
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558] transition-all resize-none"
                    />
                  </div>
                </div>

                {/* 6. Authorized Approver */}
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

                {/* 7. Legal Authorization Checkbox */}
                <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200/80 space-y-2">
                  <label className="flex items-start gap-2.5 cursor-pointer text-xs text-amber-900 leading-snug">
                    <input
                      type="checkbox"
                      checked={isConfirmed}
                      onChange={(e) => setIsConfirmed(e.target.checked)}
                      className="mt-0.5 rounded text-[#9D2558] focus:ring-[#9D2558] cursor-pointer"
                    />
                    <span>
                      I authorize this cash/bank refund. I understand this action permanently disburses company funds and posts a CREDIT entry to the designated asset ledger for <strong>{tenant?.name || 'this client'}</strong>.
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
                  <span>Processing Refund...</span>
                ) : (
                  <>
                    <RotateCcw className="w-4 h-4" />
                    <span>Post Cash Refund ({formatPKR(parsedAmountPaisa)})</span>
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
