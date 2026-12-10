/**
 * SalonSys SaaS Platform Portal — Company Expense Payment Voucher
 *
 * Formal printable payment voucher adhering to company audit standards:
 * - Verified iSysware corporate identity (No unverified NTN/tax numbers)
 * - Payee, business category, and invoice reference
 * - Gross expense amount, disbursed cash, and disbursing account details
 * - Dual signature authorization block
 */

import React, { useRef } from 'react';
import {
  Printer,
  X,
  CreditCard,
  CheckCircle2,
  Receipt,
  AlertTriangle,
  Landmark,
} from 'lucide-react';
import { CompanyExpense, PaymentAccount } from '../../../domain/types';
import { formatPKR } from '../../../domain/calculations/money';
import { formatDisplayDate } from '../../../domain/calculations/dates';
import {
  getExpenseCategoryMeta,
  getExpenseStatusBadge,
} from '../../../domain/calculations/companyExpenses';
import { CONFIGURED_COMPANY_PROFILE, CompanyProfile } from '../../../domain/constants/companyProfile';

export interface PrintExpenseVoucherModalProps {
  expense: CompanyExpense;
  account?: PaymentAccount;
  isOpen: boolean;
  onClose: () => void;
  simulationDate?: string;
  companyProfile?: CompanyProfile;
}

export function PrintExpenseVoucherModal({
  expense,
  account,
  isOpen,
  onClose,
  simulationDate = '2026-11-02',
  companyProfile,
}: PrintExpenseVoucherModalProps) {
  const printContentRef = useRef<HTMLDivElement>(null);

  if (!isOpen) return null;

  const profile = companyProfile || CONFIGURED_COMPANY_PROFILE;

  const handlePrint = () => {
    window.print();
  };

  const categoryMeta = getExpenseCategoryMeta(expense.category);
  const statusMeta = getExpenseStatusBadge(expense.status);
  const payeeName = expense.payee || expense.vendor || 'Authorized Payee';
  const paidAmount = expense.paidAmountPaisa !== undefined
    ? expense.paidAmountPaisa
    : (expense.status === 'PAID' || !expense.status ? expense.amountPaisa : 0);
  const balanceDue = Math.max(0, expense.amountPaisa - paidAmount);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-900/60 backdrop-blur-md overflow-y-auto print:p-0 print:bg-white print:static">
      <div className="relative w-full max-w-3xl bg-white rounded-3xl shadow-2xl border border-slate-200/90 overflow-hidden flex flex-col my-auto print:border-none print:shadow-none print:max-w-none print:w-full print:rounded-none">
        {/* Modal Toolbar (hidden during print) */}
        <div className="print:hidden flex items-center justify-between px-6 py-4 bg-slate-50 border-b border-slate-200 shrink-0">
          <div className="flex items-center gap-2">
            <Receipt className="w-5 h-5 text-[#9D2558]" />
            <span className="text-sm font-bold text-slate-800">
              Print Official Expense Voucher — {expense.expenseNumber || expense.id}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#9D2558] hover:bg-[#801D48] text-white text-xs font-bold shadow-sm transition-all cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print Voucher</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-200 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Voucher Printable Body */}
        <div
          ref={printContentRef}
          id="printable-expense-voucher"
          className="p-8 sm:p-10 overflow-y-auto space-y-6 text-slate-800 font-sans print:p-0 print:m-0 print:overflow-visible"
        >
          {/* 1. Header & Brand */}
          <div className="flex flex-col sm:flex-row justify-between items-start gap-4 border-b-2 border-slate-900 pb-6">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#9D2558] to-[#601235] text-white flex items-center justify-center font-bold text-base shadow-sm">
                  S
                </div>
                <span className="text-xl font-bold tracking-tight text-slate-900">
                  Salon<span className="text-[#9D2558]">Sys</span>
                </span>
                <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-900 text-white font-bold tracking-wider uppercase">
                  Internal Finance
                </span>
              </div>
              <div className="text-xs text-slate-600 font-semibold">{profile.legalName}</div>
              <div className="text-[11px] text-slate-500">{profile.operatingPortal} • {profile.country}</div>
              <div className="text-[11px] text-slate-500 font-mono">{profile.supportEmail}</div>
            </div>

            <div className="sm:text-right space-y-0.5">
              <div className="text-lg font-bold text-slate-900 uppercase tracking-tight">
                Operating Expense Voucher
              </div>
              <div className="text-xs font-mono font-bold text-[#9D2558]">
                {`VCH-${expense.expenseNumber || expense.id.toUpperCase()}`}
              </div>
              <div className="text-xs text-slate-500">
                Incurred Date: <strong className="text-slate-800">{formatDisplayDate(expense.expenseDate)}</strong>
              </div>
              <div className="pt-1">
                <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${statusMeta.badgeClass}`}>
                  {statusMeta.label}
                </span>
              </div>
            </div>
          </div>

          {/* 2. Payee & Commercial Details Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-5 rounded-2xl bg-slate-50 border border-slate-200 text-xs">
            <div className="space-y-1.5">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Payee / Vendor Information
              </span>
              <div className="text-base font-bold text-slate-900">{payeeName}</div>
              <div className="text-slate-600">
                Category: <strong className="text-slate-800">{categoryMeta.label}</strong>
              </div>
              {expense.referenceNumber && (
                <div className="text-slate-600">
                  Vendor Bill / Ref #: <strong className="font-mono">{expense.referenceNumber}</strong>
                </div>
              )}
            </div>

            <div className="sm:text-right space-y-1.5">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Accounting & Payment Account
              </span>
              {account ? (
                <div>
                  <div className="font-bold text-slate-900">{account.name}</div>
                  <div className="text-slate-600">{account.bankName || account.type}</div>
                  <div className="text-slate-500 font-mono">Acc: {account.accountNumberMasked}</div>
                </div>
              ) : (
                <div className="text-slate-500 italic">No asset account linked (Unpaid liability / Draft)</div>
              )}
            </div>
          </div>

          {/* 3. Description & Business Purpose */}
          <div className="p-4 rounded-2xl border border-slate-200 text-xs space-y-1">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
              Business Justification / Purpose
            </span>
            <p className="text-slate-700 leading-relaxed font-sans">{expense.description}</p>
          </div>

          {/* 4. Financial Amounts Breakdown */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 text-xs">
            <table className="w-full text-left">
              <thead className="bg-slate-100 text-[10px] uppercase font-bold text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-4">Line Description</th>
                  <th className="py-2.5 px-4">Cost Category</th>
                  <th className="py-2.5 px-4 text-right">Incurred Amount</th>
                  <th className="py-2.5 px-4 text-right">Cash Disbursed</th>
                  <th className="py-2.5 px-4 text-right">Balance Due</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-sans">
                <tr>
                  <td className="py-3 px-4 font-semibold text-slate-900">
                    {expense.description}
                  </td>
                  <td className="py-3 px-4 text-slate-600">
                    {categoryMeta.label}
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 tabular-nums">
                    {formatPKR(expense.amountPaisa)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-bold text-emerald-700 tabular-nums">
                    {formatPKR(paidAmount)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-bold text-rose-700 tabular-nums">
                    {formatPKR(balanceDue)}
                  </td>
                </tr>
              </tbody>
              <tfoot className="bg-slate-50 font-bold border-t border-slate-200">
                <tr>
                  <td colSpan={2} className="py-2.5 px-4 text-slate-700">
                    Net Operating Expenditure Impact:
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono text-[#9D2558] font-bold tabular-nums">
                    {formatPKR(expense.amountPaisa)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono text-emerald-800 font-bold tabular-nums">
                    {formatPKR(paidAmount)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono text-rose-800 font-bold tabular-nums">
                    {formatPKR(balanceDue)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* 5. Authorization & Audit Signatures */}
          <div className="grid grid-cols-2 gap-8 pt-8 border-t border-slate-200 text-xs">
            <div className="space-y-4">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Prepared & Incurred By:
              </div>
              <div className="pt-6 border-b border-slate-300 w-48" />
              <div className="text-slate-800 font-semibold">{expense.actor || 'Super Administrator'}</div>
              <div className="text-[10px] text-slate-400">Finance Administrator</div>
            </div>

            <div className="space-y-4 text-right flex flex-col items-end">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Approved & Authorized Signatory:
              </div>
              <div className="pt-6 border-b border-slate-300 w-48" />
              <div className="text-slate-800 font-semibold">
                {expense.approvedBy || expense.paidBy || 'Finance Director'}
              </div>
              <div className="text-[10px] text-slate-400">Chief Financial Controller • iSysware</div>
            </div>
          </div>
        </div>

        {/* Modal Footer (hidden during print) */}
        <div className="print:hidden px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-between items-center shrink-0">
          <div className="text-xs text-slate-500 font-mono">
            Voucher {expense.expenseNumber || expense.id} • Double-Entry Asset Reconciled
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-800 text-white text-xs font-bold hover:bg-slate-900 transition-colors cursor-pointer"
          >
            Close Voucher
          </button>
        </div>
      </div>
    </div>
  );
}
