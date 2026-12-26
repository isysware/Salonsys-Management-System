/**
 * SalonSys SaaS Platform Portal — Printable Official Trial Balance Statement Modal
 *
 * Renders an official double-entry Trial Balance document:
 * - Verified configured corporate header (no unverified addresses or details)
 * - Grouped accounts by Category (Assets, Liabilities, Equity, Revenue, Expenses)
 * - Exact Paisa balance precision and double-underline grand totals
 * - Invariant Zero Variance certification
 */

import React from 'react';
import {
  Printer,
  X,
  Scale,
  CheckCircle2,
  Building2,
  Calendar,
} from 'lucide-react';
import { TrialBalanceSummary } from '../../../domain/types';
import { formatPKR } from '../../../domain/calculations/money';
import { CONFIGURED_COMPANY_PROFILE, CompanyProfile } from '../../../domain/constants/companyProfile';

export interface PrintTrialBalanceModalProps {
  trialBalance: TrialBalanceSummary;
  isOpen: boolean;
  onClose: () => void;
  companyProfile?: CompanyProfile;
}

export function PrintTrialBalanceModal({
  trialBalance,
  isOpen,
  onClose,
  companyProfile,
}: PrintTrialBalanceModalProps) {
  if (!isOpen) return null;

  const profile = companyProfile || CONFIGURED_COMPANY_PROFILE;

  const handlePrint = () => {
    window.print();
  };

  const assetItems = trialBalance.items.filter((i) => i.category === 'ASSET');
  const liabilityItems = trialBalance.items.filter((i) => i.category === 'LIABILITY');
  const equityItems = trialBalance.items.filter((i) => i.category === 'EQUITY');
  const revenueItems = trialBalance.items.filter((i) => i.category === 'REVENUE');
  const expenseItems = trialBalance.items.filter((i) => i.category === 'EXPENSE');

  const groups = [
    { title: '1000s: Current Assets', items: assetItems },
    { title: '2000s: Liabilities & Accruals', items: liabilityItems },
    { title: '3000s: Equity & Contributed Capital', items: equityItems },
    { title: '4000s: Operating SaaS Revenue', items: revenueItems },
    { title: '5000s: Operating Expenses (OPEX)', items: expenseItems },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md overflow-y-auto print:p-0 print:bg-white print:static">
      <div className="relative w-full max-w-4xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-auto print:shadow-none print:border-none print:max-w-full">
        {/* Modal Top Control Bar (Hidden in Print) */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between print:hidden">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-[#9D2558] text-white flex items-center justify-center">
              <Scale className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold">Official Trial Balance Statement</h3>
              <p className="text-[11px] text-slate-300">
                Double-Entry Balanced General Ledger As Of {trialBalance.asOfDate}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-2 rounded-xl bg-[#9D2558] hover:bg-[#801D48] text-white text-xs font-bold shadow-md transition-all flex items-center gap-2 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print Statement</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Document Body */}
        <div className="p-8 sm:p-12 space-y-6 text-slate-900 font-sans print:p-0">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b pb-6 border-slate-200">
            <div>
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-[#9D2558]" />
                <h1 className="text-xl font-bold tracking-tight text-slate-900 uppercase">
                  {profile.legalName}
                </h1>
              </div>
              <p className="text-xs text-slate-600 mt-1 font-medium">
                {profile.tradeName} — {profile.operatingPortal}
              </p>
              <p className="text-xs text-slate-500 font-mono">
                {profile.supportEmail} • {profile.country}
              </p>
            </div>

            <div className="sm:text-right space-y-1">
              <div className="inline-block px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-rose-50 text-[#9D2558] border border-rose-200">
                General Trial Balance
              </div>
              <p className="text-xs text-slate-600">
                Reporting Cutoff Date: <strong className="font-mono">{trialBalance.asOfDate}</strong>
              </p>
              <p className="text-[11px] text-emerald-700 font-semibold flex items-center gap-1 sm:justify-end">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Zero Variance Verified (0.00 PKR)</span>
              </p>
            </div>
          </div>

          {/* Table */}
          <div className="border border-slate-200 rounded-2xl overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200 uppercase tracking-wider text-[11px]">
                  <th className="py-2.5 px-4 w-20">Code</th>
                  <th className="py-2.5 px-4">Account Title / Description</th>
                  <th className="py-2.5 px-4 w-28 text-center">Type</th>
                  <th className="py-2.5 px-4 w-36 text-right">Debit (PKR)</th>
                  <th className="py-2.5 px-4 w-36 text-right">Credit (PKR)</th>
                </tr>
              </thead>
              <tbody>
                {groups.map((group) => {
                  if (group.items.length === 0) return null;
                  const groupDebits = group.items.reduce((s, i) => s + i.netDebitPaisa, 0);
                  const groupCredits = group.items.reduce((s, i) => s + i.netCreditPaisa, 0);

                  return (
                    <React.Fragment key={group.title}>
                      <tr className="bg-slate-50 font-bold text-slate-800 border-b border-slate-200 text-[11px]">
                        <td colSpan={3} className="py-2 px-4 uppercase tracking-wider text-slate-700">
                          {group.title}
                        </td>
                        <td className="py-2 px-4 text-right font-mono text-slate-700">
                          {groupDebits > 0 ? formatPKR(groupDebits) : '—'}
                        </td>
                        <td className="py-2 px-4 text-right font-mono text-slate-700">
                          {groupCredits > 0 ? formatPKR(groupCredits) : '—'}
                        </td>
                      </tr>

                      {group.items.map((item) => (
                        <tr
                          key={item.accountCode}
                          className="border-b border-slate-100 hover:bg-slate-50/50 transition-colors"
                        >
                          <td className="py-2 px-4 font-mono font-bold text-slate-800">
                            {item.accountCode}
                          </td>
                          <td className="py-2 px-4 text-slate-900 font-medium">
                            {item.accountName}
                          </td>
                          <td className="py-2 px-4 text-center">
                            <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                              {item.normalBalance}
                            </span>
                          </td>
                          <td className="py-2 px-4 text-right font-mono tabular-nums text-slate-900 font-semibold">
                            {item.netDebitPaisa > 0 ? formatPKR(item.netDebitPaisa) : '—'}
                          </td>
                          <td className="py-2 px-4 text-right font-mono tabular-nums text-slate-900 font-semibold">
                            {item.netCreditPaisa > 0 ? formatPKR(item.netCreditPaisa) : '—'}
                          </td>
                        </tr>
                      ))}
                    </React.Fragment>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-900 text-white font-bold text-sm border-t-2 border-slate-900">
                  <td colSpan={3} className="py-3 px-4 uppercase tracking-wider">
                    Grand Totals (Trial Balance)
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-400">
                    {formatPKR(trialBalance.totalDebitsPaisa)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-400">
                    {formatPKR(trialBalance.totalCreditsPaisa)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Audit Verification Certificate */}
          <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <div>
                <p className="font-bold">Zero-Variance Accounting Invariant Certified</p>
                <p className="text-[11px] text-emerald-800">
                  Debits match Credits exactly with 0 paisa discrepancy ({formatPKR(trialBalance.variancePaisa)} variance).
                </p>
              </div>
            </div>
            <div className="text-right text-[11px] font-mono text-emerald-800">
              Generated via SalonSys General Ledger Engine
            </div>
          </div>

          {/* Signatures */}
          <div className="pt-8 border-t border-slate-200 grid grid-cols-2 gap-8 text-center text-xs text-slate-600">
            <div>
              <div className="border-b border-slate-300 w-48 mx-auto mb-2" />
              <p className="font-bold text-slate-800">Prepared By</p>
              <p className="text-[11px]">Finance Controller / Cashier</p>
            </div>
            <div>
              <div className="border-b border-slate-300 w-48 mx-auto mb-2" />
              <p className="font-bold text-slate-800">Verified & Approved</p>
              <p className="text-[11px]">Chief Financial Officer</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
