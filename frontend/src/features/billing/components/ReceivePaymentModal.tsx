import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Receipt,
  CreditCard,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Wallet,
  Landmark,
  ShieldCheck,
  ArrowRight,
  FileText,
  Sparkles,
  Info,
} from 'lucide-react';
import { usePlatformStore } from '../../../store/PlatformStore';
import {
  Invoice,
  Tenant,
  PaymentAccount,
  Payment,
  PaymentMethod,
  PaymentStatus,
} from '../../../domain/types';
import {
  formatPKR,
  parsePKRInput,
  paisaToRupees,
  rupeesToPaisa,
  subtractPaisa,
  addPaisa,
} from '../../../domain/calculations/money';
import { selectTenantAvailableAdvancePaisa } from '../../../domain/selectors';

export interface ReceivePaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  preselectedTenantId?: string;
  preselectedInvoice?: Invoice | null;
  onSuccess?: (payment: Payment) => void;
}

export function ReceivePaymentModal({
  isOpen,
  onClose,
  preselectedTenantId,
  preselectedInvoice,
  onSuccess,
}: ReceivePaymentModalProps) {
  const { state, executeCommand } = usePlatformStore();
  const currentDate = state.simulationSettings?.currentDate || '2026-11-02';

  // Active accounts only
  const activeAccounts = useMemo(
    () => (state.accounts || []).filter((a) => a.isActive),
    [state.accounts]
  );

  // Client selection
  const [selectedTenantId, setSelectedTenantId] = useState<string>(
    preselectedInvoice?.tenantId || preselectedTenantId || state.tenants[0]?.id || ''
  );

  // Open invoices for selected tenant
  const tenantOpenInvoices = useMemo(() => {
    if (!selectedTenantId) return [];
    return (state.invoices || []).filter(
      (inv) =>
        inv.tenantId === selectedTenantId &&
        inv.status !== 'VOIDED' &&
        inv.outstandingPaisa > 0
    );
  }, [state.invoices, selectedTenantId]);

  // Payment mode: 'INVOICE' or 'ADVANCE'
  const [paymentMode, setPaymentMode] = useState<'INVOICE' | 'ADVANCE'>('INVOICE');
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string>('');

  // Form Fields
  const [selectedAccountId, setSelectedAccountId] = useState<string>('');
  const [method, setMethod] = useState<PaymentMethod>('BANK_TRANSFER');
  const [amountRupees, setAmountRupees] = useState<string>('');
  const [paymentDate, setPaymentDate] = useState<string>(currentDate);
  const [receiptNumber, setReceiptNumber] = useState<string>('');
  const [referenceNumber, setReferenceNumber] = useState<string>('');
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('CLEARED');
  const [notes, setNotes] = useState<string>('');

  // Submission & Validation UI states
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [recordedPayment, setRecordedPayment] = useState<Payment | null>(null);

  // Synchronize on modal open / props change
  useEffect(() => {
    if (isOpen) {
      const initialTenantId =
        preselectedInvoice?.tenantId || preselectedTenantId || state.tenants[0]?.id || '';
      setSelectedTenantId(initialTenantId);

      const targetInvoice =
        preselectedInvoice ||
        (state.invoices || []).find(
          (i) => i.tenantId === initialTenantId && i.status !== 'VOIDED' && i.outstandingPaisa > 0
        );

      if (targetInvoice) {
        setPaymentMode('INVOICE');
        setSelectedInvoiceId(targetInvoice.id);
        setAmountRupees(paisaToRupees(targetInvoice.outstandingPaisa).toString());
      } else {
        setPaymentMode('ADVANCE');
        setSelectedInvoiceId('');
        setAmountRupees('');
      }

      // Default active account (prefer Meezan or first active)
      const defaultAcc =
        activeAccounts.find((a) => a.id === 'acc-meezan') || activeAccounts[0];
      setSelectedAccountId(defaultAcc ? defaultAcc.id : '');

      // Generate deterministic unique receipt number
      const randomSuffix = Math.floor(10000 + Math.random() * 90000);
      setReceiptNumber(`REC-2026-${randomSuffix}`);
      setReferenceNumber('');
      setPaymentDate(currentDate);
      setPaymentStatus('CLEARED');
      setMethod('BANK_TRANSFER');
      setNotes('');
      setErrorMessage(null);
      setRecordedPayment(null);
      setIsSubmitting(false);
    }
  }, [isOpen, preselectedTenantId, preselectedInvoice, state.tenants, activeAccounts, currentDate]);

  // When tenant changes, adjust invoice selection and mode
  const handleTenantChange = (tenantId: string) => {
    setSelectedTenantId(tenantId);
    setErrorMessage(null);
    const openInvs = (state.invoices || []).filter(
      (inv) => inv.tenantId === tenantId && inv.status !== 'VOIDED' && inv.outstandingPaisa > 0
    );
    if (openInvs.length > 0) {
      setPaymentMode('INVOICE');
      setSelectedInvoiceId(openInvs[0].id);
      setAmountRupees(paisaToRupees(openInvs[0].outstandingPaisa).toString());
    } else {
      setPaymentMode('ADVANCE');
      setSelectedInvoiceId('');
      setAmountRupees('');
    }
  };

  // When selected invoice changes, update suggested amount
  const handleInvoiceChange = (invId: string) => {
    setSelectedInvoiceId(invId);
    setErrorMessage(null);
    const inv = (state.invoices || []).find((i) => i.id === invId);
    if (inv) {
      setAmountRupees(paisaToRupees(inv.outstandingPaisa).toString());
    }
  };

  // Selected target invoice
  const targetInvoice = useMemo(() => {
    if (paymentMode !== 'INVOICE') return null;
    return (state.invoices || []).find((i) => i.id === selectedInvoiceId) || null;
  }, [state.invoices, paymentMode, selectedInvoiceId]);

  // Selected tenant
  const currentTenant = useMemo(
    () => (state.tenants || []).find((t) => t.id === selectedTenantId),
    [state.tenants, selectedTenantId]
  );

  // Selected receiving account
  const currentAccount = useMemo(
    () => (state.accounts || []).find((a) => a.id === selectedAccountId),
    [state.accounts, selectedAccountId]
  );

  // Current client's available advance
  const clientAdvancePaisa = useMemo(() => {
    if (!selectedTenantId) return 0;
    return selectTenantAvailableAdvancePaisa(state, selectedTenantId);
  }, [state, selectedTenantId]);

  // Parsed amount in paisa
  const parsedAmountPaisa = useMemo(() => {
    return parsePKRInput(amountRupees);
  }, [amountRupees]);

  // Surplus calculation if paying invoice
  const allocationBreakdown = useMemo(() => {
    if (!parsedAmountPaisa || parsedAmountPaisa <= 0) {
      return { invoiceAllocationPaisa: 0, surplusPaisa: 0 };
    }
    if (paymentMode !== 'INVOICE' || !targetInvoice || paymentStatus !== 'CLEARED') {
      return { invoiceAllocationPaisa: 0, surplusPaisa: 0 };
    }
    const invoiceAllocationPaisa = Math.min(parsedAmountPaisa, targetInvoice.outstandingPaisa);
    const surplusPaisa = subtractPaisa(parsedAmountPaisa, invoiceAllocationPaisa);
    return { invoiceAllocationPaisa, surplusPaisa };
  }, [parsedAmountPaisa, paymentMode, targetInvoice, paymentStatus]);

  if (!isOpen) return null;

  // Handle Form Submission
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    // 1. Validation: Tenant
    if (!selectedTenantId) {
      setErrorMessage('Please select a salon client.');
      return;
    }

    // 2. Validation: Amount
    if (!parsedAmountPaisa || parsedAmountPaisa <= 0) {
      setErrorMessage('Please enter a valid positive payment amount.');
      return;
    }

    // 3. Validation: Receiving Account
    if (!selectedAccountId) {
      setErrorMessage('Please select an active receiving account.');
      return;
    }
    const acc = activeAccounts.find((a) => a.id === selectedAccountId);
    if (!acc) {
      setErrorMessage('The selected receiving account is not active or not recognized.');
      return;
    }

    // 4. Validation: Receipt Number
    if (!receiptNumber || !receiptNumber.trim()) {
      setErrorMessage('Receipt number is required.');
      return;
    }
    const trimmedReceipt = receiptNumber.trim();
    if (state.payments.some((p) => p.receiptNumber.toLowerCase() === trimmedReceipt.toLowerCase())) {
      setErrorMessage(`Receipt number '${trimmedReceipt}' has already been registered in the platform.`);
      return;
    }

    // 5. Validation: Reference Number for non-cash
    const trimmedRef = referenceNumber.trim();
    if (method !== 'CASH' && !trimmedRef) {
      setErrorMessage('Reference number (Bank IBFT / Cheque / Wallet Txn #) is required for non-cash payments.');
      return;
    }

    // 6. Validation: Reference uniqueness per account
    if (trimmedRef && method !== 'CASH') {
      const isDuplicateRef = state.payments.some(
        (p) =>
          p.accountId === selectedAccountId &&
          p.referenceNumber.toLowerCase() === trimmedRef.toLowerCase() &&
          p.status !== 'REVERSED'
      );
      if (isDuplicateRef) {
        setErrorMessage(
          `Reference number '${trimmedRef}' has already been recorded for this receiving account.`
        );
        return;
      }
    }

    // 7. Validation: In case of invoice mode, target invoice must exist
    if (paymentMode === 'INVOICE' && paymentStatus === 'CLEARED') {
      if (!targetInvoice) {
        setErrorMessage('Please select a valid open invoice to settle, or switch to Customer Advance mode.');
        return;
      }
    }

    setIsSubmitting(true);

    try {
      const paymentId = `pay-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const idempotencyKey = `idemp-pay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      const newPayment: Payment = {
        id: paymentId,
        receiptNumber: trimmedReceipt,
        tenantId: selectedTenantId,
        accountId: selectedAccountId,
        amountPaisa: parsedAmountPaisa,
        paymentDate: paymentDate || currentDate,
        method,
        referenceNumber: trimmedRef || `CASH-${Date.now().toString().slice(-4)}`,
        status: paymentStatus,
        isAdvanceDeposit: paymentMode === 'ADVANCE',
        idempotencyKey,
        createdAt: new Date().toISOString(),
      };

      // Determine allocation
      const shouldAllocateToInvoice =
        paymentMode === 'INVOICE' &&
        targetInvoice &&
        paymentStatus === 'CLEARED' &&
        allocationBreakdown.invoiceAllocationPaisa > 0;

      const allocationPayload = shouldAllocateToInvoice
        ? {
            invoiceId: targetInvoice!.id,
            amountPaisa: allocationBreakdown.invoiceAllocationPaisa,
          }
        : undefined;

      // 1. Dispatch RECORD_PAYMENT
      const recordResult = executeCommand({
        type: 'RECORD_PAYMENT',
        payload: {
          payment: newPayment,
          allocation: allocationPayload,
        },
      });

      if (!recordResult.success) {
        setErrorMessage(recordResult.error || 'Failed to record payment in ledger.');
        setIsSubmitting(false);
        return;
      }

      // 2. If surplus advance or direct advance, record advance deposit
      if (paymentStatus === 'CLEARED') {
        if (paymentMode === 'ADVANCE') {
          // Direct Advance Deposit
          const advResult = executeCommand({
            type: 'RECORD_ADVANCE',
            payload: {
              tenantId: selectedTenantId,
              paymentId: newPayment.id,
              amountPaisa: parsedAmountPaisa,
              description: notes.trim() || `Customer advance deposit via receipt ${trimmedReceipt}`,
            },
          });
          if (!advResult.success) {
            console.warn('[ReceivePaymentModal] RECORD_ADVANCE warning:', advResult.error);
          }
        } else if (allocationBreakdown.surplusPaisa > 0 && targetInvoice) {
          // Surplus Credit Deposit
          const advResult = executeCommand({
            type: 'RECORD_ADVANCE',
            payload: {
              tenantId: selectedTenantId,
              paymentId: newPayment.id,
              amountPaisa: allocationBreakdown.surplusPaisa,
              description: `Surplus payment credit from ${targetInvoice.invoiceNumber}`,
            },
          });
          if (!advResult.success) {
            console.warn('[ReceivePaymentModal] RECORD_ADVANCE surplus warning:', advResult.error);
          }
        }
      }

      setRecordedPayment(newPayment);
      if (onSuccess) {
        onSuccess(newPayment);
      }
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Unexpected payment posting error.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-900/60 backdrop-blur-md overflow-y-auto">
      <div className="relative w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-slate-200/90 overflow-hidden flex flex-col my-auto animate-in fade-in zoom-in-95 duration-200">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-5 bg-gradient-to-r from-slate-50 via-white to-slate-50 border-b border-slate-200">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#9D2558] to-[#70153B] text-white flex items-center justify-center shadow-sm">
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <span>Receive & Record Payment</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full font-mono font-semibold bg-[#9D2558]/10 text-[#9D2558] border border-[#9D2558]/20">
                  Atomic Posting
                </span>
              </h2>
              <p className="text-xs text-slate-500">
                Double-entry receiving account debit with real-time invoice settlement
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto max-h-[80vh]">
          {/* Success Screen */}
          {recordedPayment ? (
            <div className="space-y-6 py-4 text-center">
              <div className="w-16 h-16 mx-auto rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center border-2 border-emerald-200 shadow-sm animate-in zoom-in">
                <CheckCircle2 className="w-8 h-8" />
              </div>

              <div className="space-y-1">
                <h3 className="text-lg font-bold text-slate-900">Payment Successfully Posted!</h3>
                <p className="text-xs text-slate-500">
                  Transaction has been recorded into the platform journal and account ledger.
                </p>
              </div>

              {/* Receipt Summary Card */}
              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 text-left text-xs space-y-3 font-sans">
                <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                  <span className="text-slate-500 font-medium">Official Receipt #:</span>
                  <span className="font-mono font-bold text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-200">
                    {recordedPayment.receiptNumber}
                  </span>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-slate-500 font-medium">Salon Client:</span>
                  <span className="font-bold text-slate-900">{currentTenant?.name || recordedPayment.tenantId}</span>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-slate-500 font-medium">Amount Received:</span>
                  <span className="font-mono font-bold text-base text-[#9D2558]">
                    {formatPKR(recordedPayment.amountPaisa)}
                  </span>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-slate-500 font-medium">Receiving Account:</span>
                  <span className="font-semibold text-slate-800">
                    {currentAccount?.name} ({currentAccount?.accountNumberMasked})
                  </span>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-slate-500 font-medium">Method / Reference:</span>
                  <span className="text-slate-800">
                    {recordedPayment.method} • <span className="font-mono">{recordedPayment.referenceNumber}</span>
                  </span>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-slate-500 font-medium">Clearance Status:</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                      recordedPayment.status === 'CLEARED'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {recordedPayment.status.replace(/_/g, ' ')}
                  </span>
                </div>

                {/* Allocation Note */}
                <div className="pt-2 border-t border-slate-200 text-[11px] text-slate-600">
                  {recordedPayment.status === 'PENDING_CLEARANCE' ? (
                    <span className="text-amber-700">
                      Payment recorded as pending clearance float. Receiving account balance and invoices will update upon bank clearance.
                    </span>
                  ) : paymentMode === 'INVOICE' && targetInvoice ? (
                    <span className="text-emerald-700">
                      Applied {formatPKR(allocationBreakdown.invoiceAllocationPaisa)} to {targetInvoice.invoiceNumber}.
                      {allocationBreakdown.surplusPaisa > 0 &&
                        ` Surplus of ${formatPKR(allocationBreakdown.surplusPaisa)} deposited to Customer Advance Khata.`}
                    </span>
                  ) : (
                    <span className="text-blue-700">
                      Entire amount of {formatPKR(recordedPayment.amountPaisa)} deposited to Customer Advance Khata liability.
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setRecordedPayment(null);
                    setReceiptNumber(`REC-2026-${Math.floor(10000 + Math.random() * 90000)}`);
                    setReferenceNumber('');
                    setAmountRupees('');
                    setNotes('');
                  }}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Record Another Payment
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#9D2558] to-[#801D48] text-white text-xs font-bold shadow-sm hover:opacity-95 transition-opacity cursor-pointer"
                >
                  Done / Close
                </button>
              </div>
            </div>
          ) : (
            /* Entry Form */
            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Error Message */}
              {errorMessage && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2.5 animate-in fade-in">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div className="leading-relaxed font-medium">{errorMessage}</div>
                </div>
              )}

              {/* 1. Salon Client Selector */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 flex items-center justify-between">
                  <span>Salon Client (Payer):</span>
                  {clientAdvancePaisa > 0 && (
                    <span className="text-[11px] font-normal text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                      Existing Advance Khata: <strong className="font-mono">{formatPKR(clientAdvancePaisa)}</strong>
                    </span>
                  )}
                </label>
                <select
                  value={selectedTenantId}
                  onChange={(e) => handleTenantChange(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/30 focus:border-[#9D2558] font-medium"
                >
                  {state.tenants.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.slug}) • {t.owner?.city || 'Pakistan'}
                    </option>
                  ))}
                </select>
              </div>

              {/* 2. Allocation Destination: Invoice vs Customer Advance */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-700">Payment Destination / Purpose:</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentMode('INVOICE');
                      if (tenantOpenInvoices.length > 0 && !selectedInvoiceId) {
                        setSelectedInvoiceId(tenantOpenInvoices[0].id);
                        setAmountRupees(paisaToRupees(tenantOpenInvoices[0].outstandingPaisa).toString());
                      }
                    }}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      paymentMode === 'INVOICE'
                        ? 'border-[#9D2558] bg-[#9D2558]/5 ring-1 ring-[#9D2558]'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900">Settle Open Invoice</span>
                      <Receipt className="w-3.5 h-3.5 text-[#9D2558]" />
                    </div>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      {tenantOpenInvoices.length} open invoice(s) available
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPaymentMode('ADVANCE');
                      setSelectedInvoiceId('');
                    }}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      paymentMode === 'ADVANCE'
                        ? 'border-[#9D2558] bg-[#9D2558]/5 ring-1 ring-[#9D2558]'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900">Customer Advance (Khata)</span>
                      <Wallet className="w-3.5 h-3.5 text-blue-600" />
                    </div>
                    <p className="text-[10px] text-slate-500 mt-0.5">Deposit prepayment as liability</p>
                  </button>
                </div>

                {/* Open Invoice Picker (if Settle Open Invoice is active) */}
                {paymentMode === 'INVOICE' && (
                  <div className="pt-1 space-y-1.5">
                    {tenantOpenInvoices.length === 0 ? (
                      <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
                        This client has no open or overdue invoices. Please switch to <strong>Customer Advance</strong> to record a prepayment.
                      </div>
                    ) : (
                      <>
                        <label className="text-[11px] font-semibold text-slate-600">Select Target Invoice:</label>
                        <select
                          value={selectedInvoiceId}
                          onChange={(e) => handleInvoiceChange(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/30 font-medium"
                        >
                          {tenantOpenInvoices.map((inv) => (
                            <option key={inv.id} value={inv.id}>
                              {inv.invoiceNumber} — Balance Due: {formatPKR(inv.outstandingPaisa)} ({inv.purpose.replace(/_/g, ' ')})
                            </option>
                          ))}
                        </select>

                        {/* Invoice Summary Card */}
                        {targetInvoice && (
                          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                            <div>
                              <span className="text-slate-500">Invoice Total:</span>{' '}
                              <span className="font-mono font-semibold">{formatPKR(targetInvoice.totalPaisa)}</span>
                              <span className="mx-2 text-slate-300">|</span>
                              <span className="text-slate-500">Paid so far:</span>{' '}
                              <span className="font-mono text-emerald-600 font-semibold">{formatPKR(targetInvoice.paidAmountPaisa)}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-slate-700 font-bold">Due:</span>
                              <span className="font-mono font-bold text-rose-700">{formatPKR(targetInvoice.outstandingPaisa)}</span>
                              <button
                                type="button"
                                onClick={() => setAmountRupees(paisaToRupees(targetInvoice.outstandingPaisa).toString())}
                                className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#9D2558]/10 text-[#9D2558] hover:bg-[#9D2558]/20 transition-colors cursor-pointer"
                              >
                                Fill Full Due
                              </button>
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* 3. Payment Amount (PKR) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700">Payment Amount (PKR):</label>
                  {parsedAmountPaisa !== null && parsedAmountPaisa > 0 && (
                    <span className="text-xs font-mono font-bold text-[#9D2558]">
                      {formatPKR(parsedAmountPaisa)}
                    </span>
                  )}
                </div>
                <div className="relative rounded-xl shadow-xs">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400 font-bold text-xs">
                    PKR
                  </div>
                  <input
                    type="text"
                    required
                    value={amountRupees}
                    onChange={(e) => setAmountRupees(e.target.value)}
                    placeholder="e.g. 2,700 or 15,000"
                    className="w-full pl-12 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/30 focus:border-[#9D2558]"
                  />
                </div>

                {/* Amount Helper / Surplus Indicator */}
                {parsedAmountPaisa !== null && parsedAmountPaisa > 0 && paymentMode === 'INVOICE' && targetInvoice && (
                  <div className="text-[11px] leading-tight pt-0.5">
                    {parsedAmountPaisa < targetInvoice.outstandingPaisa ? (
                      <span className="text-amber-700 font-medium">
                        Partial payment: Leaves remaining balance of{' '}
                        <strong className="font-mono">{formatPKR(subtractPaisa(targetInvoice.outstandingPaisa, parsedAmountPaisa))}</strong> on {targetInvoice.invoiceNumber}.
                      </span>
                    ) : parsedAmountPaisa === targetInvoice.outstandingPaisa ? (
                      <span className="text-emerald-700 font-medium">
                        Exact settlement: Settle {targetInvoice.invoiceNumber} in full.
                      </span>
                    ) : (
                      <span className="text-purple-700 font-medium">
                        Surplus payment: Settles {targetInvoice.invoiceNumber} in full ({formatPKR(targetInvoice.outstandingPaisa)}) and automatically credits surplus of{' '}
                        <strong className="font-mono">{formatPKR(allocationBreakdown.surplusPaisa)}</strong> to Customer Advance Khata.
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* 4. Receiving Account & Method */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Receiving Account */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Receiving Account:</label>
                  <select
                    value={selectedAccountId}
                    onChange={(e) => setSelectedAccountId(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/30 font-medium"
                  >
                    {activeAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} ({acc.accountNumberMasked}) • bal: {formatPKR(acc.balancePaisa)}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Payment Method */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Payment Method:</label>
                  <select
                    value={method}
                    onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/30 font-medium"
                  >
                    <option value="BANK_TRANSFER">Bank Transfer (IBFT / RTGS)</option>
                    <option value="CASH">Cash Counter Deposit</option>
                    <option value="ONLINE_GATEWAY">Mobile Wallet / Online</option>
                    <option value="CHEQUE">Corporate Cheque</option>
                  </select>
                </div>
              </div>

              {/* 5. Reference & Receipt Numbers */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Reference Number */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">
                    Reference / Cheque # {method !== 'CASH' && <span className="text-rose-500">*</span>}
                  </label>
                  <input
                    type="text"
                    value={referenceNumber}
                    onChange={(e) => setReferenceNumber(e.target.value)}
                    placeholder={method === 'CASH' ? 'Optional cash voucher #' : 'e.g. TRX-948123 or Cheque #'}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/30 focus:border-[#9D2558]"
                  />
                  <div className="text-[10px] text-slate-400">
                    Unique per receiving account for audit reconciliation
                  </div>
                </div>

                {/* Receipt Number */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Official Receipt #:</label>
                  <input
                    type="text"
                    required
                    value={receiptNumber}
                    onChange={(e) => setReceiptNumber(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/30 focus:border-[#9D2558]"
                  />
                  <div className="text-[10px] text-slate-400">Auto-generated platform receipt identifier</div>
                </div>
              </div>

              {/* 6. Date & Clearance Status */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Payment Date */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Payment Date:</label>
                  <input
                    type="date"
                    required
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/30"
                  />
                </div>

                {/* Clearance Status */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">Clearance Status:</label>
                  <div className="flex items-center gap-2 pt-0.5">
                    <label
                      className={`flex-1 p-2 rounded-xl border text-center text-xs font-bold cursor-pointer transition-all ${
                        paymentStatus === 'CLEARED'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-300 ring-1 ring-emerald-400'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name="clearanceStatus"
                        value="CLEARED"
                        checked={paymentStatus === 'CLEARED'}
                        onChange={() => setPaymentStatus('CLEARED')}
                        className="sr-only"
                      />
                      Cleared (Settled)
                    </label>

                    <label
                      className={`flex-1 p-2 rounded-xl border text-center text-xs font-bold cursor-pointer transition-all ${
                        paymentStatus === 'PENDING_CLEARANCE'
                          ? 'bg-amber-50 text-amber-800 border-amber-300 ring-1 ring-amber-400'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name="clearanceStatus"
                        value="PENDING_CLEARANCE"
                        checked={paymentStatus === 'PENDING_CLEARANCE'}
                        onChange={() => setPaymentStatus('PENDING_CLEARANCE')}
                        className="sr-only"
                      />
                      Pending Float
                    </label>
                  </div>
                </div>
              </div>

              {/* Pending Clearance Warning */}
              {paymentStatus === 'PENDING_CLEARANCE' && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                  <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <strong>Uncleared Float Policy:</strong> Pending payments will be tracked under Float and will NOT debit the receiving account or settle invoices until cleared.
                  </div>
                </div>
              )}

              {/* 7. Operator Notes / Memo */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Operator Notes / Internal Memo:</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Deposited via Habib Bank mobile app; slip confirmed by Finance Desk"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/30 resize-none"
                />
              </div>

              {/* Footer Buttons */}
              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#9D2558] to-[#801D48] text-white text-xs font-bold shadow-sm hover:opacity-95 transition-opacity disabled:opacity-50 cursor-pointer flex items-center gap-2"
                >
                  {isSubmitting ? (
                    <span>Posting to Ledger...</span>
                  ) : (
                    <>
                      <span>Post & Record Payment</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
