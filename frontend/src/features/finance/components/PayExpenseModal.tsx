/**
 * SalonSys SaaS Platform Portal — Pay Company Expense Modal
 *
 * Implements cash disbursement workflow for approved or partially paid expenses:
 * - Supports full settlement or partial payments.
 * - Enforces liquidity check on selected paying account.
 * - Decreases asset account balance and appends CREDIT AccountLedgerEntry.
 * - Prevents overdrafts and overpayments exceeding remaining balance due.
 */

import React, { useState, useEffect } from 'react';
import {
  CreditCard,
  X,
  AlertTriangle,
  CheckCircle2,
  Receipt,
  Landmark,
  ShieldCheck,
} from 'lucide-react';
import { CompanyExpense, PaymentAccount } from '../../../domain/types';
import { formatPKR, parsePKRInput } from '../../../domain/calculations/money';
import { getExpenseCategoryMeta } from '../../../domain/calculations/companyExpenses';

export interface PayExpenseModalProps {
  expense: CompanyExpense | null;
  accounts: PaymentAccount[];
  isOpen: boolean;
  onClose: () => void;
  onPay: (
    expenseId: string,
    accountId: string,
    amountPaisa: number,
    referenceNumber?: string
  ) => void;
  simulationDate?: string;
}

export function PayExpenseModal({
  expense,
  accounts,
  isOpen,
  onClose,
  onPay,
  simulationDate = '2026-11-02',
}: PayExpenseModalProps) {
  const [selectedAccountId, setSelectedAccountId] = useState<string>('');
  const [amountRupees, setAmountRupees] = useState<string>('');
  const [referenceNumber, setReferenceNumber] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  const activeAccounts = accounts.filter((a) => a.isActive);

  // Initialize defaults when expense changes
  useEffect(() => {
    if (expense && isOpen) {
      const alreadyPaid = expense.paidAmountPaisa || 0;
      const remainingDue = Math.max(0, expense.amountPaisa - alreadyPaid);
      const remainingRupees = (remainingDue / 100).toString();
      setAmountRupees(remainingRupees);

      // Default to Meezan Bank or first active account with sufficient balance
      const defaultAcc =
        activeAccounts.find((a) => a.id === expense.accountId && a.balancePaisa >= remainingDue) ||
        activeAccounts.find((a) => a.id === 'acc-meezan' && a.balancePaisa >= remainingDue) ||
        activeAccounts.find((a) => a.balancePaisa >= remainingDue) ||
        activeAccounts[0];

      setSelectedAccountId(defaultAcc ? defaultAcc.id : '');
      setReferenceNumber('');
      setError(null);
    }
  }, [expense, isOpen]);

  if (!isOpen || !expense) return null;

  const categoryMeta = getExpenseCategoryMeta(expense.category);
  const payeeName = expense.payee || expense.vendor || 'Vendor';
  const currentPaid = expense.paidAmountPaisa || 0;
  const remainingDuePaisa = Math.max(0, expense.amountPaisa - currentPaid);

  const selectedAccount = activeAccounts.find((a) => a.id === selectedAccountId);
  const parsedPaisa = parsePKRInput(amountRupees);
  const paymentPaisa = parsedPaisa !== null && parsedPaisa > 0 ? parsedPaisa : 0;

  const isOverpaying = paymentPaisa > remainingDuePaisa;
  const isInsufficientFunds = selectedAccount ? selectedAccount.balancePaisa < paymentPaisa : false;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAccount) {
      setError('Please select an active disbursing account.');
      return;
    }
    if (paymentPaisa <= 0) {
      setError('Please enter a valid disbursement amount greater than 0.');
      return;
    }
    if (isOverpaying) {
      setError(`Payment cannot exceed the remaining balance due of ${formatPKR(remainingDuePaisa)}.`);
      return;
    }
    if (isInsufficientFunds) {
      setError(`Insufficient liquid balance in '${selectedAccount.name}'. Available: ${formatPKR(selectedAccount.balancePaisa)}.`);
      return;
    }

    try {
      onPay(expense.id, selectedAccount.id, paymentPaisa, referenceNumber.trim() || undefined);
      setError(null);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Payment failed.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md overflow-y-auto">
      <div className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200/90 overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-5 bg-gradient-to-r from-emerald-50 via-teal-50 to-pink-50/30 border-b border-emerald-100 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold shadow-sm">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 tracking-tight">
                Disburse Expense Payment
              </h3>
              <p className="text-xs text-emerald-800 font-mono">
                {expense.expenseNumber || expense.id} • {categoryMeta.label}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-white/80 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {error && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {/* Expense Snapshot Card */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-2">
            <div className="flex justify-between items-center text-slate-600">
              <span>Payee / Vendor:</span>
              <span className="font-bold text-slate-900">{payeeName}</span>
            </div>
            <div className="flex justify-between items-center text-slate-600">
              <span>Total Incurred:</span>
              <span className="font-mono font-bold text-slate-900 tabular-nums">
                {formatPKR(expense.amountPaisa)}
              </span>
            </div>
            <div className="flex justify-between items-center text-slate-600">
              <span>Already Disbursed:</span>
              <span className="font-mono font-bold text-emerald-700 tabular-nums">
                {formatPKR(currentPaid)}
              </span>
            </div>
            <div className="flex justify-between items-center text-slate-700 pt-1 border-t border-slate-200 font-bold">
              <span>Remaining Balance Due:</span>
              <span className="font-mono text-base text-[#9D2558] tabular-nums">
                {formatPKR(remainingDuePaisa)}
              </span>
            </div>
          </div>

          {/* Disbursing Account Selector */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 flex items-center justify-between">
              <span>Disbursing Asset Account <span className="text-rose-500">*</span></span>
              {selectedAccount && (
                <span className="text-[11px] font-mono text-slate-500">
                  Liquidity: <strong className={isInsufficientFunds ? 'text-rose-600' : 'text-emerald-700'}>{formatPKR(selectedAccount.balancePaisa)}</strong>
                </span>
              )}
            </label>
            <select
              value={selectedAccountId}
              onChange={(e) => {
                setSelectedAccountId(e.target.value);
                setError(null);
              }}
              className="w-full text-xs p-3 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558] cursor-pointer"
            >
              {activeAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} ({acc.bankName || acc.type}) — Bal: {formatPKR(acc.balancePaisa)}
                </option>
              ))}
            </select>
          </div>

          {/* Payment Amount with quick chips */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700">
                Payment Amount (PKR) <span className="text-rose-500">*</span>
              </label>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setAmountRupees((remainingDuePaisa / 100).toString());
                    setError(null);
                  }}
                  className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 cursor-pointer"
                >
                  Full Due ({formatPKR(remainingDuePaisa)})
                </button>
                {remainingDuePaisa > 200000 && (
                  <button
                    type="button"
                    onClick={() => {
                      setAmountRupees((Math.floor(remainingDuePaisa / 200)).toString());
                      setError(null);
                    }}
                    className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 hover:bg-slate-200 cursor-pointer"
                  >
                    50%
                  </button>
                )}
              </div>
            </div>
            <div className="relative">
              <span className="absolute left-3 top-3 text-xs font-bold text-slate-400">PKR</span>
              <input
                type="text"
                value={amountRupees}
                onChange={(e) => {
                  setAmountRupees(e.target.value);
                  setError(null);
                }}
                placeholder="0"
                className="w-full text-xs pl-12 pr-4 py-2.5 rounded-xl border border-slate-200 font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
              />
            </div>
          </div>

          {/* Reference # */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 block">
              Payment Reference / Cheque # (Optional)
            </label>
            <input
              type="text"
              value={referenceNumber}
              onChange={(e) => setReferenceNumber(e.target.value)}
              placeholder="e.g. CHQ-9481, IBFT-20261102"
              className="w-full text-xs px-3 py-2.5 rounded-xl border border-slate-200 font-mono focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
            />
          </div>

          {/* Impact Reassurance Box */}
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-slate-800">
              <ShieldCheck className="w-3.5 h-3.5 text-[#9D2558]" />
              <span>Double-Entry Asset Ledger Impact</span>
            </div>
            <p className="leading-relaxed">
              Recording this disbursement will post a <strong>CREDIT</strong> of{' '}
              <strong className="font-mono text-emerald-800">{formatPKR(paymentPaisa)}</strong> to{' '}
              <strong>{selectedAccount ? selectedAccount.name : 'the selected account'}</strong>, settling{' '}
              {paymentPaisa >= remainingDuePaisa ? 'the entire outstanding liability' : 'a partial installment'}.
            </p>
          </div>

          {/* Actions */}
          <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isInsufficientFunds || isOverpaying || paymentPaisa <= 0}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#9D2558] to-[#801D48] hover:opacity-95 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold shadow-md shadow-[#9D2558]/20 transition-all flex items-center gap-2 cursor-pointer"
            >
              <CreditCard className="w-4 h-4" />
              <span>Confirm & Disburse Payment</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
