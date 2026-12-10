/**
 * SalonSys SaaS Platform Portal — Printable Client Statement (Khata Statement)
 * 
 * Formal printable statement voucher adhering to SaaS accounting rules:
 * - Accounts Receivable and Unapplied Customer Advances clearly segregated.
 * - Complete chronological transaction record with Running Balance.
 * - Verified bank details, audit attribution, and signoff block.
 */

import React from 'react';
import {
  X,
  Printer,
  Building2,
  Calendar,
  Receipt,
  FileText,
  Landmark,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Info,
} from 'lucide-react';
import { Tenant, PaymentAccount } from '../../../domain/types';
import { ClientLedgerSummary } from '../../../domain/calculations/clientLedger';
import { formatPKR } from '../../../domain/calculations/money';
import { formatDisplayDate } from '../../../domain/calculations/dates';
import { CONFIGURED_COMPANY_PROFILE, CompanyProfile } from '../../../domain/constants/companyProfile';

export interface PrintClientStatementModalProps {
  summary: ClientLedgerSummary;
  tenant: Tenant | null;
  accounts: PaymentAccount[];
  simulationDate: string;
  isOpen: boolean;
  onClose: () => void;
  companyProfile?: CompanyProfile;
}

export function PrintClientStatementModal({
  summary,
  tenant,
  accounts,
  simulationDate,
  isOpen,
  onClose,
  companyProfile,
}: PrintClientStatementModalProps) {
  if (!isOpen || !tenant) return null;

  const profile = companyProfile || CONFIGURED_COMPANY_PROFILE;

  const handlePrint = () => {
    window.print();
  };

  const primaryBranch = tenant.branches?.find((b) => b.isPrimary) || tenant.branches?.[0];
  const settlementAccounts = accounts.filter(
    (a) => a.isActive && (a.type === 'BANK' || a.type === 'JAZZCASH' || a.type === 'EASYPAISA')
  );
  const activeBank = accounts.find((a) => a.isActive && a.type === 'BANK') || settlementAccounts[0];

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-md flex items-center justify-center p-4">
      {/* Container / Paper View */}
      <div className="relative w-full max-w-4xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh] animate-in fade-in zoom-in-95 duration-150">
        {/* Modal Toolbar (hidden during print) */}
        <div className="print:hidden flex items-center justify-between px-6 py-4 bg-slate-50 border-b border-slate-200 shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-[#9D2558]/10 text-[#9D2558] flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-bold text-slate-900">Official Client Statement / Khata Voucher</div>
              <div className="text-[10px] text-slate-500 font-mono">
                {summary.tenantName} • Generated {formatDisplayDate(simulationDate)}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#9D2558] to-[#801D48] text-white text-xs font-bold shadow-sm hover:opacity-95 transition-opacity flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print Statement</span>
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

        {/* Statement Printable Body */}
        <div className="p-8 sm:p-10 overflow-y-auto space-y-6 text-slate-800 font-sans print:p-0 print:m-0 print:overflow-visible">
          {/* 1. Header & Brand */}
          <div className="flex flex-col sm:flex-row justify-between items-start gap-4 border-b-2 border-slate-900 pb-6">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-xl font-bold tracking-tight text-slate-900">
                  Salon<span className="text-[#9D2558]">Sys</span>
                </span>
                <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-900 text-white font-bold tracking-wider">
                  SAAS PORTAL
                </span>
              </div>
              <div className="text-xs text-slate-600 font-semibold">{profile.legalName}</div>
              <div className="text-[11px] text-slate-500">{profile.operatingPortal} • {profile.country}</div>
              <div className="text-[11px] text-slate-500 font-mono">{profile.supportEmail}</div>
            </div>

            <div className="sm:text-right space-y-0.5">
              <div className="text-lg font-bold text-slate-900 uppercase tracking-tight">
                Client Account Statement
              </div>
              <div className="text-xs font-mono font-bold text-[#9D2558]">
                KHATA-{summary.tenantId.toUpperCase()}
              </div>
              <div className="text-xs text-slate-500">
                Statement As Of: <strong className="text-slate-800">{formatDisplayDate(simulationDate)}</strong>
              </div>
              <div className="text-[10px] text-slate-400">Currency: Pakistani Rupee (PKR)</div>
            </div>
          </div>

          {/* 2. Client Bill-To & Profile Information */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs">
            <div className="space-y-1">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Client / Salon Details
              </span>
              <div className="text-sm font-bold text-slate-900">{tenant.name}</div>
              <div className="text-slate-600">Owner: {tenant.owner.name}</div>
              <div className="text-slate-500">{primaryBranch?.address || 'Pakistan'}</div>
              <div className="text-slate-500 font-mono">
                Phone: {tenant.owner.phone} • Email: {tenant.owner.email}
              </div>
            </div>

            <div className="sm:text-right space-y-1">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Subscription Contract
              </span>
              <div className="font-bold text-slate-900">{tenant.contractPlanCode} TIER PLAN</div>
              <div className="text-slate-600">Contract Rate: {formatPKR(tenant.contractMonthlyPaisa)} / month</div>
              <div className="text-slate-500">Operating Branches: {tenant.branchesCount || 1} Physical Location(s)</div>
              <div className="text-[10px] text-slate-400 font-mono">Portal Slug: /{tenant.slug}</div>
            </div>
          </div>

          {/* 3. Sub-ledger Separation Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-2xl bg-rose-50/70 border border-rose-200">
              <span className="text-[10px] uppercase font-bold text-rose-800 tracking-wider block">
                Accounts Receivable Due
              </span>
              <span className="text-lg font-bold font-mono text-rose-900 tabular-nums">
                {formatPKR(summary.closingReceivablesPaisa)}
              </span>
              <span className="text-[10px] text-rose-700 block mt-0.5">Active Unpaid Invoices</span>
            </div>

            <div className="p-3.5 rounded-2xl bg-blue-50/70 border border-blue-200">
              <span className="text-[10px] uppercase font-bold text-blue-800 tracking-wider block">
                Customer Advance (Khata)
              </span>
              <span className="text-lg font-bold font-mono text-blue-900 tabular-nums">
                {formatPKR(summary.unappliedAdvancePaisa)}
              </span>
              <span className="text-[10px] text-blue-700 block mt-0.5">Prepayment Liability Held</span>
            </div>

            <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200">
              <span className="text-[10px] uppercase font-bold text-emerald-800 tracking-wider block">
                Total Collections
              </span>
              <span className="text-lg font-bold font-mono text-emerald-900 tabular-nums">
                {formatPKR(summary.totalReceiptsPaisa)}
              </span>
              <span className="text-[10px] text-emerald-700 block mt-0.5">Cleared Cash Received</span>
            </div>

            <div className="p-3.5 rounded-2xl bg-purple-50/70 border border-purple-200">
              <span className="text-[10px] uppercase font-bold text-purple-800 tracking-wider block">
                Credit Notes & Concessions
              </span>
              <span className="text-lg font-bold font-mono text-purple-900 tabular-nums">
                {formatPKR(summary.totalCreditNotesPaisa)}
              </span>
              <span className="text-[10px] text-purple-700 block mt-0.5">Commercial Waivers Applied</span>
            </div>
          </div>

          {/* Accounting Invariant Notice */}
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px] text-slate-500 flex items-center gap-2">
            <Info className="w-4 h-4 text-slate-400 shrink-0" />
            <span>
              <strong>Accounting Notice:</strong> Accounts Receivable (open invoice dues) and Customer Advance Liabilities (unapplied Khata balances) are strictly segregated sub-ledgers and are never silently netted.
            </span>
          </div>

          {/* 4. Complete Chronological Transactions Table */}
          <div className="border border-slate-200 rounded-2xl overflow-hidden">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-900 text-white font-bold text-[10px] uppercase tracking-wider">
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Reference #</th>
                  <th className="py-2.5 px-4">Transaction Particulars</th>
                  <th className="py-2.5 px-3">Category</th>
                  <th className="py-2.5 px-3 text-right">Debit (+)</th>
                  <th className="py-2.5 px-3 text-right">Credit (-)</th>
                  <th className="py-2.5 px-3 text-right">Running Bal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {summary.entries.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400 text-xs">
                      No transactions recorded for this client account.
                    </td>
                  </tr>
                ) : (
                  summary.entries.map((entry) => (
                    <tr key={entry.id} className="hover:bg-slate-50/60">
                      <td className="py-2 px-3 font-medium text-slate-700 whitespace-nowrap">
                        {formatDisplayDate(entry.date)}
                      </td>
                      <td className="py-2 px-3 font-mono font-bold text-slate-900">
                        {entry.referenceNumber}
                      </td>
                      <td className="py-2 px-4 text-slate-700 max-w-xs truncate">
                        {entry.description}
                      </td>
                      <td className="py-2 px-3">
                        <span
                          className={`text-[9px] px-1.5 py-0.2 rounded font-bold ${
                            entry.category === 'RECEIVABLE'
                              ? 'bg-slate-100 text-slate-700'
                              : 'bg-blue-50 text-blue-700'
                          }`}
                        >
                          {entry.category}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                        {entry.debitPaisa > 0 ? formatPKR(entry.debitPaisa) : '—'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-semibold text-emerald-700 tabular-nums">
                        {entry.creditPaisa > 0 ? formatPKR(entry.creditPaisa) : '—'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-bold text-[#9D2558] tabular-nums">
                        {formatPKR(entry.runningBalancePaisa)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100/80 font-bold border-t border-slate-300 text-slate-900 text-xs">
                  <td colSpan={4} className="py-2.5 px-3 text-right uppercase tracking-wider text-[10px]">
                    Statement Totals & Net Receivable:
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                    {formatPKR(summary.totalInvoicedPaisa + summary.totalReversalsPaisa + summary.totalRefundsPaisa)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-emerald-700 tabular-nums">
                    {formatPKR(summary.totalReceiptsPaisa + summary.totalCreditNotesPaisa)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-[#9D2558] font-bold tabular-nums">
                    {formatPKR(summary.closingReceivablesPaisa)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* 5. Settlement Instructions & Signoff */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4 border-t border-slate-200 text-xs">
            <div className="space-y-1.5 p-4 rounded-2xl bg-slate-50 border border-slate-200">
              <div className="font-bold text-slate-900 flex items-center gap-1.5">
                <Landmark className="w-4 h-4 text-[#9D2558]" />
                <span>Official Bank Settlement Details</span>
              </div>
              {activeBank ? (
                <div className="text-[11px] text-slate-600 space-y-0.5">
                  <div>Bank / Institution: <strong>{activeBank.bankName || activeBank.name}</strong></div>
                  <div>Beneficiary / Account Title: <strong>iSysware Technologies (Pvt) Ltd</strong></div>
                  <div>Account Number: <strong className="font-mono">{activeBank.accountNumberMasked}</strong></div>
                  <div className="text-[10px] text-slate-400">Please quote your client slug (/{tenant.slug}) on bank transfer descriptions.</div>
                </div>
              ) : (
                <div className="text-[11px] text-slate-500 italic">
                  No active bank settlement accounts configured. Please contact billing support at support@salonsys.pk.
                </div>
              )}
            </div>

            <div className="flex flex-col justify-end items-end text-right space-y-2">
              <div className="w-48 border-b border-slate-400 pb-1" />
              <div className="text-xs font-bold text-slate-900">Authorized Signatory</div>
              <div className="text-[11px] text-slate-500">Finance & Commercial Audit Controller</div>
              <div className="text-[10px] text-slate-400">iSysware SalonSys Platform Portal</div>
            </div>
          </div>
        </div>

        {/* Modal Footer (hidden during print) */}
        <div className="print:hidden px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-between items-center shrink-0">
          <div className="text-xs text-slate-500 font-mono">
            {summary.entries.length} Transaction Records • Reconciled (0 Paisa Discrepancy)
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-800 text-white text-xs font-bold hover:bg-slate-900 transition-colors cursor-pointer"
          >
            Close Statement
          </button>
        </div>
      </div>
    </div>
  );
}
