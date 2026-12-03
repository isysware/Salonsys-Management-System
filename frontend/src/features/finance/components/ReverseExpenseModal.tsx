/**
 * SalonSys SaaS Platform Portal — Reverse Company Expense Modal
 *
 * Implements safe expense reversal workflow without destructive edits:
 * - If funds were disbursed, restores liquid funds to asset account(s) via DEBIT ledger entries.
 * - Requires mandatory reason (min 5 characters) with commercial presets.
 * - Confirms compliance with company financial audit requirements.
 */

import React, { useState, useEffect } from 'react';
import {
  RotateCcw,
  X,
  AlertTriangle,
  CheckCircle2,
  Receipt,
  Landmark,
  ShieldAlert,
} from 'lucide-react';
import { CompanyExpense, PaymentAccount } from '../../../domain/types';
import { formatPKR } from '../../../domain/calculations/money';
import { getExpenseCategoryMeta } from '../../../domain/calculations/companyExpenses';

export interface ReverseExpenseModalProps {
  expense: CompanyExpense | null;
  accounts: PaymentAccount[];
  isOpen: boolean;
  onClose: () => void;
  onReverse: (
    expenseId: string,
    reason: string,
    recoveryOptions?: {
      recoveryReceived?: boolean;
      recoveryAccountId?: string;
      recoveryReference?: string;
    }
  ) => void;
}

const REVERSAL_REASON_PRESETS = [
  'Duplicate bill recorded by mistake',
  'Incorrect amount entered during expense recording',
  'Vendor refund or credit adjustment received',
  'Service contract cancelled or disputed',
  'Wrong disbursing account selected during payment',
  'Reversal requested following internal financial audit',
];

export function ReverseExpenseModal({
  expense,
  accounts,
  isOpen,
  onClose,
  onReverse,
}: ReverseExpenseModalProps) {
  const [reason, setReason] = useState('');
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [recoveryReceived, setRecoveryReceived] = useState(false);
  const [recoveryAccountId, setRecoveryAccountId] = useState('');
  const [recoveryReference, setRecoveryReference] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (expense) {
      setReason('');
      setIsAuthorized(false);
      setRecoveryReceived(false);
      setRecoveryAccountId(expense.accountId || (accounts[0]?.id || ''));
      setRecoveryReference('');
      setError(null);
    }
  }, [expense, accounts]);

  if (!isOpen || !expense) return null;

  const categoryMeta = getExpenseCategoryMeta(expense.category);
  const payeeName = expense.payee || expense.vendor || 'Vendor';
  const paidAmount = expense.paidAmountPaisa !== undefined
    ? expense.paidAmountPaisa
    : (expense.status === 'PAID' || !expense.status ? expense.amountPaisa : 0);

  const payingAccount = expense.accountId
    ? accounts.find((a) => a.id === expense.accountId)
    : undefined;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason || reason.trim().length < 5) {
      setError('Please provide a specific justification reason (minimum 5 characters).');
      return;
    }
    if (!isAuthorized) {
      setError('Please verify and confirm authorization before proceeding.');
      return;
    }

    try {
      onReverse(expense.id, reason.trim(), {
        recoveryReceived: paidAmount > 0 ? recoveryReceived : false,
        recoveryAccountId: (paidAmount > 0 && recoveryReceived) ? recoveryAccountId : undefined,
        recoveryReference: (paidAmount > 0 && recoveryReceived && recoveryReference.trim()) ? recoveryReference.trim() : undefined,
      });
      setReason('');
      setIsAuthorized(false);
      setError(null);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to reverse expense.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md overflow-y-auto">
      <div className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200/90 overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-5 bg-gradient-to-r from-rose-50 to-pink-50/50 border-b border-rose-100 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center font-bold shadow-sm">
              <RotateCcw className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 tracking-tight">
                Reverse Company Expense
              </h3>
              <p className="text-xs text-rose-800 font-mono">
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

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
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
              <span>Incurred Amount:</span>
              <span className="font-mono font-bold text-slate-900 tabular-nums">
                {formatPKR(expense.amountPaisa)}
              </span>
            </div>
            <div className="flex justify-between items-center text-slate-600">
              <span>Cash Disbursed:</span>
              <span className="font-mono font-bold text-emerald-700 tabular-nums">
                {formatPKR(paidAmount)}
              </span>
            </div>
            {payingAccount && (
              <div className="flex justify-between items-center text-slate-600">
                <span>Disbursing Account:</span>
                <span className="font-medium text-slate-800">
                  {payingAccount.name} ({payingAccount.accountNumberMasked})
                </span>
              </div>
            )}
          </div>

          {/* Cash Recovery Control (Accounting Invariant Compliance) */}
          {paidAmount > 0 ? (
            <div className="p-4 rounded-2xl border transition-all space-y-3 bg-slate-50 border-slate-200">
              <div className="flex items-start gap-2.5">
                <input
                  type="checkbox"
                  id="recovery-received-checkbox"
                  checked={recoveryReceived}
                  onChange={(e) => setRecoveryReceived(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded text-emerald-600 border-slate-300 focus:ring-emerald-500 cursor-pointer"
                />
                <label
                  htmlFor="recovery-received-checkbox"
                  className="text-xs text-slate-800 font-bold leading-snug cursor-pointer select-none"
                >
                  Vendor Cash Refund / Recovery Received
                  <span className="block text-[11px] font-normal text-slate-500 mt-0.5">
                    Check only if physical cash or a bank deposit has already cleared into a company account.
                  </span>
                </label>
              </div>

              {recoveryReceived ? (
                <div className="pl-6 space-y-3 border-t border-slate-200 pt-3">
                  <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-1">
                    <div className="font-bold flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>Liquid Account Balance Will Be Restored</span>
                    </div>
                    <p className="text-[11px] text-emerald-800 leading-relaxed">
                      Offsetting <strong>DEBIT</strong> ledger adjustment of{' '}
                      <strong className="font-mono">{formatPKR(paidAmount)}</strong> will be credited to the receiving account.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-bold text-slate-700 block mb-1">
                        Deposit Into Account <span className="text-rose-500">*</span>
                      </label>
                      <select
                        value={recoveryAccountId}
                        onChange={(e) => setRecoveryAccountId(e.target.value)}
                        className="w-full text-xs p-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
                      >
                        {accounts.filter((a) => a.isActive).map((acc) => (
                          <option key={acc.id} value={acc.id}>
                            {acc.name} ({formatPKR(acc.balancePaisa)})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-slate-700 block mb-1">
                        Recovery Ref / Deposit Slip #
                      </label>
                      <input
                        type="text"
                        value={recoveryReference}
                        onChange={(e) => setRecoveryReference(e.target.value)}
                        placeholder="e.g. REC-2026-001"
                        className="w-full text-xs p-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558] font-mono"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 text-[11px] text-amber-900 flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    <strong>Strict Accounting Invariant:</strong> Without recorded recovery, cash balances will <strong>NOT</strong> be artificially restored. The expense is reversed in P&L as a recognized accounting adjustment.
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div className="p-3.5 rounded-2xl bg-blue-50/70 border border-blue-200 text-xs text-blue-900">
              <p className="text-[11px] leading-relaxed">
                This expense is unpaid or in draft status. Reversal will void the accrued liability without any cash movement.
              </p>
            </div>
          )}

          {/* Quick Presets */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
              Quick Reason Presets:
            </label>
            <div className="flex flex-wrap gap-1.5">
              {REVERSAL_REASON_PRESETS.map((p) => (
                <button
                  type="button"
                  key={p}
                  onClick={() => {
                    setReason(p);
                    setError(null);
                  }}
                  className={`text-[11px] px-2.5 py-1 rounded-lg border transition-all text-left cursor-pointer ${
                    reason === p
                      ? 'bg-rose-100 text-rose-800 border-rose-300 font-semibold'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          {/* Reason Input */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 block">
              Audit Justification Reason <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={2}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                setError(null);
              }}
              placeholder="Provide a mandatory explanation for reversing this expense entry..."
              className="w-full text-xs p-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 font-sans"
            />
          </div>

          {/* Authorization Checkbox */}
          <div className="flex items-start gap-2.5 pt-1">
            <input
              type="checkbox"
              id="confirm-expense-reversal"
              checked={isAuthorized}
              onChange={(e) => {
                setIsAuthorized(e.target.checked);
                setError(null);
              }}
              className="mt-0.5 w-4 h-4 rounded text-rose-600 border-slate-300 focus:ring-rose-500 cursor-pointer"
            />
            <label
              htmlFor="confirm-expense-reversal"
              className="text-xs text-slate-600 leading-snug cursor-pointer select-none"
            >
              I confirm that I am authorized to reverse this company expenditure and that this transaction will be recorded permanently in the forensic audit trail.
            </label>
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
              disabled={!isAuthorized || reason.trim().length < 5}
              className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold shadow-md shadow-rose-600/20 transition-all flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Confirm & Reverse Expense</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
