/**
 * SalonSys SaaS Platform Portal — Company Expense Detail Drawer
 *
 * Slide-over drawer for inspecting expense records, audit trails,
 * payment disbursements, and ledger interactions.
 */

import React from 'react';
import {
  X,
  CreditCard,
  CheckCircle2,
  Receipt,
  RotateCcw,
  Printer,
  Calendar,
  Building2,
  FileText,
  AlertTriangle,
  Clock,
  ShieldCheck,
  Edit2,
  ArrowRight,
  Landmark,
} from 'lucide-react';
import { CompanyExpense, PaymentAccount } from '../../../domain/types';
import { formatPKR } from '../../../domain/calculations/money';
import { formatDisplayDate } from '../../../domain/calculations/dates';
import {
  getExpenseCategoryMeta,
  getExpenseStatusBadge,
} from '../../../domain/calculations/companyExpenses';

export interface ExpenseDetailDrawerProps {
  expense: CompanyExpense | null;
  accounts: PaymentAccount[];
  isOpen: boolean;
  onClose: () => void;
  onOpenPayModal: (expense: CompanyExpense) => void;
  onOpenReverseModal: (expense: CompanyExpense) => void;
  onOpenPrintModal: (expense: CompanyExpense) => void;
  onOpenEditModal: (expense: CompanyExpense) => void;
  onApprove: (expenseId: string) => void;
}

export function ExpenseDetailDrawer({
  expense,
  accounts,
  isOpen,
  onClose,
  onOpenPayModal,
  onOpenReverseModal,
  onOpenPrintModal,
  onOpenEditModal,
  onApprove,
}: ExpenseDetailDrawerProps) {
  if (!isOpen || !expense) return null;

  const categoryMeta = getExpenseCategoryMeta(expense.category);
  const statusMeta = getExpenseStatusBadge(expense.status);
  const payeeName = expense.payee || expense.vendor || 'Vendor';

  const paidAmount = expense.paidAmountPaisa !== undefined
    ? expense.paidAmountPaisa
    : (expense.status === 'PAID' || !expense.status ? expense.amountPaisa : 0);
  const balanceDue = Math.max(0, expense.amountPaisa - paidAmount);

  const payingAccount = expense.accountId
    ? accounts.find((a) => a.id === expense.accountId)
    : undefined;

  const canPay = (expense.status === 'APPROVED' || expense.status === 'PARTIALLY_PAID') && balanceDue > 0;
  const canApprove = expense.status === 'DRAFT';
  const canReverse = expense.status !== 'REVERSED' && expense.status !== 'CANCELLED';
  const canEdit = expense.status === 'DRAFT' || (expense.status === 'APPROVED' && paidAmount === 0);

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />

      <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
        <div className="w-screen max-w-md sm:max-w-xl bg-white shadow-2xl flex flex-col font-sans">
          {/* Header */}
          <div className="px-6 py-5 bg-gradient-to-r from-rose-50 via-pink-50/50 to-white border-b border-rose-100 flex items-center justify-between shrink-0">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="font-mono text-base font-bold text-slate-900">
                  {expense.expenseNumber || expense.id}
                </span>
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${statusMeta.badgeClass}`}>
                  {statusMeta.label}
                </span>
              </div>
              <p className="text-xs text-[#9D2558] font-medium">
                {categoryMeta.label}
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {/* Top 3 Financial KPI Cards */}
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider block">
                  Incurred Total
                </span>
                <span className="text-base font-bold font-mono text-slate-900 tabular-nums">
                  {formatPKR(expense.amountPaisa)}
                </span>
                <span className="text-[10px] text-slate-400 block mt-0.5">Accrual P&L</span>
              </div>

              <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200">
                <span className="text-[10px] uppercase font-bold text-emerald-800 tracking-wider block">
                  Cash Disbursed
                </span>
                <span className="text-base font-bold font-mono text-emerald-900 tabular-nums">
                  {formatPKR(paidAmount)}
                </span>
                <span className="text-[10px] text-emerald-700 block mt-0.5">Asset Deducted</span>
              </div>

              <div className="p-3.5 rounded-2xl bg-rose-50/70 border border-rose-200">
                <span className="text-[10px] uppercase font-bold text-rose-800 tracking-wider block">
                  Balance Due
                </span>
                <span className="text-base font-bold font-mono text-rose-900 tabular-nums">
                  {formatPKR(balanceDue)}
                </span>
                <span className="text-[10px] text-rose-700 block mt-0.5">Payable Liability</span>
              </div>
            </div>

            {/* Reversal Advisory Notice (If Reversed) */}
            {expense.status === 'REVERSED' && (
              <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-xs space-y-1.5">
                <div className="font-bold flex items-center gap-1.5 text-rose-800">
                  <RotateCcw className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>Expense Reversed & Funds Restored</span>
                </div>
                <p className="text-[11px] text-rose-700 leading-relaxed">
                  Reason: <strong>{expense.reversalReason || 'Authorized financial reversal'}</strong>
                </p>
                <div className="text-[10px] text-rose-600 font-mono">
                  Reversed on: {formatDisplayDate(expense.reversedAt || '')} by {expense.reversedBy || 'Super Administrator'}
                </div>
              </div>
            )}

            {/* Payee & Commercial Information */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-3">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Payee & Invoice Reference
              </span>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="text-slate-500 block">Payee / Vendor:</span>
                  <span className="font-bold text-slate-900 text-sm">{payeeName}</span>
                </div>

                <div>
                  <span className="text-slate-500 block">Cost Category:</span>
                  <span className="font-semibold text-slate-800">{categoryMeta.label}</span>
                </div>

                <div>
                  <span className="text-slate-500 block">Incurred Date:</span>
                  <span className="font-semibold text-slate-800">{formatDisplayDate(expense.expenseDate)}</span>
                </div>

                <div>
                  <span className="text-slate-500 block">Vendor Bill / Ref #:</span>
                  <span className="font-mono font-bold text-slate-900">{expense.referenceNumber || '—'}</span>
                </div>
              </div>
            </div>

            {/* Business Purpose & Justification */}
            <div className="space-y-1.5">
              <span className="text-xs font-bold text-slate-700 block">
                Business Purpose / Description
              </span>
              <div className="p-4 rounded-2xl border border-slate-200 bg-white text-xs text-slate-700 leading-relaxed font-sans">
                {expense.description}
              </div>
            </div>

            {/* Disbursing Account Details */}
            <div className="p-4 rounded-2xl border border-slate-200 bg-white text-xs space-y-2">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Disbursing Asset Account
              </span>
              {payingAccount ? (
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center text-slate-700 font-bold">
                      <Landmark className="w-4 h-4 text-[#9D2558]" />
                    </div>
                    <div>
                      <div className="font-bold text-slate-900">{payingAccount.name}</div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        {payingAccount.bankName || payingAccount.type} • {payingAccount.accountNumberMasked}
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] text-slate-400">Account Liquidity</div>
                    <div className="font-mono font-bold text-slate-900">{formatPKR(payingAccount.balancePaisa)}</div>
                  </div>
                </div>
              ) : (
                <div className="text-slate-500 italic">No asset account linked yet.</div>
              )}
            </div>

            {/* Payment Disbursements History Table */}
            {expense.payments && expense.payments.length > 0 && (
              <div className="space-y-2">
                <span className="text-xs font-bold text-slate-700 block">
                  Disbursement History ({expense.payments.length})
                </span>
                <div className="rounded-2xl border border-slate-200 overflow-hidden text-xs">
                  <table className="w-full text-left">
                    <thead className="bg-slate-50 text-[10px] uppercase font-bold text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="py-2 px-3">Date</th>
                        <th className="py-2 px-3">Account</th>
                        <th className="py-2 px-3">Ref</th>
                        <th className="py-2 px-3 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {expense.payments.map((p) => {
                        const acc = accounts.find((a) => a.id === p.accountId);
                        return (
                          <tr key={p.id}>
                            <td className="py-2 px-3 text-slate-600 font-mono text-[11px]">
                              {formatDisplayDate(p.paidAt)}
                            </td>
                            <td className="py-2 px-3 text-slate-800 font-medium">
                              {acc ? acc.name : p.accountId}
                            </td>
                            <td className="py-2 px-3 text-slate-500 font-mono text-[11px]">
                              {p.referenceNumber || '—'}
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-bold text-emerald-700">
                              {formatPKR(p.amountPaisa)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Forensic Audit Attribution */}
            <div className="p-4 rounded-2xl bg-slate-50/70 border border-slate-200 text-xs space-y-2">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Forensic Audit Trail
              </span>
              <div className="text-[11px] text-slate-600 space-y-1">
                <div>Created By: <strong>{expense.actor || 'Super Administrator'}</strong></div>
                {expense.approvedAt && (
                  <div>Approved By: <strong>{expense.approvedBy || 'Super Administrator'}</strong> on {formatDisplayDate(expense.approvedAt)}</div>
                )}
                {expense.paidAt && (
                  <div>Disbursed By: <strong>{expense.paidBy || 'Super Administrator'}</strong> on {formatDisplayDate(expense.paidAt)}</div>
                )}
                <div className="text-[10px] text-slate-400 font-mono pt-1">
                  System ID: {expense.id}
                </div>
              </div>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenPrintModal(expense)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 shadow-sm transition-colors cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 text-slate-500" />
                <span>Voucher</span>
              </button>

              {canEdit && (
                <button
                  type="button"
                  onClick={() => onOpenEditModal(expense)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 shadow-sm transition-colors cursor-pointer"
                >
                  <Edit2 className="w-3.5 h-3.5 text-slate-500" />
                  <span>Edit</span>
                </button>
              )}

              {canReverse && (
                <button
                  type="button"
                  onClick={() => onOpenReverseModal(expense)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-700 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-rose-600" />
                  <span>Reverse</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              {canApprove && (
                <button
                  type="button"
                  onClick={() => {
                    onApprove(expense.id);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-md shadow-blue-600/20 transition-all cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Approve Expense</span>
                </button>
              )}

              {canPay && (
                <button
                  type="button"
                  onClick={() => onOpenPayModal(expense)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#9D2558] to-[#801D48] hover:opacity-95 text-white text-xs font-bold shadow-md shadow-[#9D2558]/20 transition-all cursor-pointer"
                >
                  <CreditCard className="w-4 h-4" />
                  <span>Disburse Payment</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
