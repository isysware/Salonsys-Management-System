import React, { useRef } from 'react';
import {
  Printer,
  X,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Receipt,
  CreditCard,
  Sparkles,
} from 'lucide-react';
import { Invoice, Tenant, PaymentAccount, Payment } from '../../../domain/types';
import { formatPKR } from '../../../domain/calculations/money';
import { calculateDaysBetween } from '../../../domain/calculations/dates';
import { CONFIGURED_COMPANY_PROFILE, CompanyProfile } from '../../../domain/constants/companyProfile';
import { DEFAULT_SYSTEM_SETTINGS, SystemSettings } from '../../../domain/constants/systemSettings';

interface PrintInvoiceModalProps {
  invoice: Invoice;
  tenant?: Tenant;
  isOpen: boolean;
  onClose: () => void;
  accounts?: PaymentAccount[];
  payments?: Payment[];
  simulationDate?: string;
  companyProfile?: CompanyProfile;
  systemSettings?: SystemSettings;
}

export function PrintInvoiceModal({
  invoice,
  tenant,
  isOpen,
  onClose,
  accounts = [],
  payments = [],
  simulationDate = '2026-11-02',
  companyProfile,
  systemSettings,
}: PrintInvoiceModalProps) {
  const printContentRef = useRef<HTMLDivElement>(null);

  if (!isOpen) return null;

  const profile = companyProfile || CONFIGURED_COMPANY_PROFILE;
  const settings = systemSettings || DEFAULT_SYSTEM_SETTINGS;
  const invPrefs = settings.invoicePreferences || DEFAULT_SYSTEM_SETTINGS.invoicePreferences;

  const handlePrint = () => {
    window.print();
  };

  const isOverdue =
    invoice.status !== 'PAID' &&
    invoice.status !== 'VOIDED' &&
    invoice.outstandingPaisa > 0 &&
    invoice.dueDate < simulationDate;

  const coverageDays = calculateDaysBetween(invoice.periodStart, invoice.periodEnd);

  // Status badge config
  const getStatusBadge = () => {
    if (invoice.status === 'PAID') {
      return {
        label: 'PAID IN FULL',
        bg: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        icon: CheckCircle2,
      };
    }
    if (invoice.status === 'VOIDED') {
      return {
        label: 'VOIDED',
        bg: 'bg-slate-100 text-slate-600 border-slate-300',
        icon: X,
      };
    }
    if (isOverdue) {
      return {
        label: 'OVERDUE',
        bg: 'bg-rose-50 text-rose-800 border-rose-200',
        icon: AlertTriangle,
      };
    }
    if (invoice.status === 'PARTIALLY_PAID') {
      return {
        label: 'PARTIALLY PAID',
        bg: 'bg-amber-50 text-amber-800 border-amber-200',
        icon: Clock,
      };
    }
    return {
      label: 'UNPAID / ISSUED',
      bg: 'bg-blue-50 text-blue-800 border-blue-200',
      icon: Clock,
    };
  };

  const statusBadge = getStatusBadge();
  const StatusIcon = statusBadge.icon;

  const settlementAccounts = (accounts && accounts.length > 0)
    ? accounts.filter((a) => a.isActive && (a.type === 'BANK' || a.type === 'JAZZCASH' || a.type === 'EASYPAISA'))
    : [];

  const primaryBranch = tenant?.branches?.find((b) => b.isPrimary) || tenant?.branches?.[0];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-900/60 backdrop-blur-md overflow-y-auto print:p-0 print:bg-white print:static">
      {/* Modal Container */}
      <div className="relative w-full max-w-4xl bg-white rounded-3xl shadow-2xl border border-slate-200/90 overflow-hidden flex flex-col my-auto print:border-none print:shadow-none print:max-w-none print:w-full print:rounded-none">
        
        {/* Top Control Bar (Hidden when printing) */}
        <div className="flex items-center justify-between px-6 py-4 bg-slate-50 border-b border-slate-200 print:hidden">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#9D2558]/10 text-[#9D2558] flex items-center justify-center">
              <Receipt className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-bold text-slate-900 flex items-center gap-2">
                <span>Invoice Document Preview</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full font-mono font-semibold bg-slate-200/80 text-slate-700">
                  {invoice.invoiceNumber}
                </span>
              </div>
              <div className="text-[10px] text-slate-500">
                Official iSysware SalonSys Commercial Billing Record
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#9D2558] to-[#801D48] text-white text-xs font-bold shadow-sm hover:opacity-95 transition-opacity flex items-center gap-2 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print Invoice / Save PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 transition-colors cursor-pointer"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Invoice Sheet */}
        <div
          ref={printContentRef}
          id="printable-invoice"
          className="p-8 sm:p-12 text-slate-800 bg-white space-y-8 font-sans print:p-8"
        >
          {/* Header Block */}
          <div className="flex flex-col sm:flex-row justify-between items-start gap-6 border-b border-slate-200 pb-8">
            <div className="space-y-2">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#9D2558] to-[#601235] text-white flex items-center justify-center font-bold text-xl shadow-sm">
                  S
                </div>
                <div>
                  <div className="text-xl font-bold tracking-tight text-slate-900 leading-none">
                    SalonSys
                  </div>
                  <div className="text-[10px] font-bold text-[#9D2558] tracking-widest uppercase">
                    By iSysware Technologies
                  </div>
                </div>
              </div>
              <div className="text-xs text-slate-500 leading-relaxed max-w-sm pt-1">
                {profile.legalName}<br />
                {profile.operatingPortal} • {profile.country}<br />
                {profile.supportEmail}
                {profile.phone && <> • {profile.phone}</>}
                {profile.isVerifiedCorporate && profile.taxNumberNTN && (
                  <div>NTN: {profile.taxNumberNTN} {profile.registrationNumberSTRN ? `• STRN: ${profile.registrationNumberSTRN}` : ''}</div>
                )}
                {profile.isVerifiedCorporate && profile.registeredAddress && (
                  <div>{profile.registeredAddress}</div>
                )}
              </div>
            </div>

            <div className="text-left sm:text-right space-y-2">
              <div className="text-2xl font-bold text-slate-900 tracking-tight uppercase">
                Tax Invoice
              </div>
              <div className="font-mono text-sm font-bold text-[#9D2558] bg-[#9D2558]/5 px-2.5 py-1 rounded-lg inline-block border border-[#9D2558]/20">
                {invoice.invoiceNumber}
              </div>
              <div className="pt-1">
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${statusBadge.bg}`}
                >
                  <StatusIcon className="w-3.5 h-3.5" />
                  <span>{statusBadge.label}</span>
                </span>
              </div>
            </div>
          </div>

          {/* Bill To & Billing Meta Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 bg-slate-50/70 p-6 rounded-2xl border border-slate-100">
            {/* Bill To */}
            <div className="space-y-1.5">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Billed To (Salon Client):
              </div>
              <div className="text-base font-bold text-slate-900">
                {tenant?.name || 'Salon Client'}
              </div>
              <div className="text-xs text-slate-600">
                {primaryBranch?.name && <div>Branch: {primaryBranch.name}</div>}
                {primaryBranch?.address && <div>{primaryBranch.address}</div>}
                {tenant?.owner?.city && <div>{tenant.owner.city}, Pakistan</div>}
                {tenant?.owner?.name && (
                  <div className="pt-1 text-slate-500">
                    Attn: {tenant.owner.name} ({tenant.owner.phone || tenant.owner.email})
                  </div>
                )}
              </div>
            </div>

            {/* Invoicing Metadata */}
            <div className="grid grid-cols-2 gap-4 text-xs">
              <div>
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Issue Date:
                </div>
                <div className="font-semibold text-slate-800 pt-0.5">
                  {invoice.issueDate}
                </div>
              </div>

              <div>
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Payment Due Date:
                </div>
                <div
                  className={`font-semibold pt-0.5 ${
                    isOverdue ? 'text-rose-600 font-bold' : 'text-slate-800'
                  }`}
                >
                  {invoice.dueDate}
                </div>
              </div>

              <div>
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Billing Purpose:
                </div>
                <div className="font-semibold text-slate-800 pt-0.5">
                  {invoice.purpose.replace(/_/g, ' ')}
                </div>
              </div>

              <div>
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Coverage Period:
                </div>
                <div className="font-semibold text-slate-800 pt-0.5">
                  {invoice.periodStart} to {invoice.periodEnd}
                  <span className="text-[10px] text-slate-400 font-normal ml-1">
                    ({coverageDays}d)
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Itemized Lines Table */}
          <div className="overflow-hidden rounded-2xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 text-slate-600 border-b border-slate-200 uppercase font-bold text-[10px] tracking-wider">
                <tr>
                  <th className="py-3 px-4">#</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4 text-center">Qty</th>
                  <th className="py-3 px-4 text-right">Unit Price</th>
                  <th className="py-3 px-4 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoice.lines.map((line, idx) => (
                  <tr key={line.id || idx} className="hover:bg-slate-50/60">
                    <td className="py-3 px-4 text-slate-400 font-mono text-[11px]">
                      {idx + 1}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{line.description}</div>
                      {line.discountPaisa && line.discountPaisa > 0 ? (
                        <div className="text-[10px] text-emerald-600">
                          Includes discount of {formatPKR(line.discountPaisa)}
                        </div>
                      ) : null}
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-600">
                        {line.purpose.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center font-mono text-slate-700">
                      {line.quantity}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-700 tabular-nums">
                      {formatPKR(line.unitPricePaisa)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 tabular-nums">
                      {formatPKR(line.subtotalPaisa)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Financial Totals Calculation Box */}
          <div className="flex flex-col sm:flex-row justify-between items-start gap-6 pt-2">
            {/* Payment & Bank Reference */}
            <div className="w-full sm:max-w-md space-y-3">
              {/* Settlement Bank Accounts (rendered only when genuinely configured and enabled) */}
              {invPrefs.showBankDetailsOnInvoices && settlementAccounts.length > 0 && (
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-2">
                  <div className="font-bold text-slate-900 flex items-center gap-1.5 text-[11px] uppercase tracking-wider">
                    <CreditCard className="w-3.5 h-3.5 text-[#9D2558]" />
                    <span>Settlement Bank Accounts</span>
                  </div>
                  <div className="text-[11px] text-slate-600 space-y-1">
                    {settlementAccounts.map((acc) => (
                      <div key={acc.id}>
                        <span className="font-semibold text-slate-800">
                          {acc.id === 'acc-meezan'
                            ? 'Meezan Bank Ltd:'
                            : acc.id === 'acc-hbl'
                            ? 'Habib Bank Ltd (HBL):'
                            : `${acc.bankName || acc.name}:`}
                        </span>{' '}
                        {acc.accountNumberMasked}
                      </div>
                    ))}
                    <div className="text-[10px] text-slate-500 pt-1">
                      Beneficiary: <span className="font-bold">{profile.legalName || profile.tradeName}</span>
                      <br />
                      {invPrefs.paymentInstructions ? (
                        <span>{invPrefs.paymentInstructions}</span>
                      ) : (
                        <>Reference: Quote Invoice Number <span className="font-mono font-bold">{invoice.invoiceNumber}</span></>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Payment Allocations Summary (if paid) */}
              {invoice.allocations && invoice.allocations.length > 0 && (
                <div className="p-4 rounded-2xl bg-emerald-50/60 border border-emerald-200/80 text-xs space-y-2">
                  <div className="font-bold text-emerald-900 flex items-center gap-1.5 text-[11px] uppercase tracking-wider">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Allocated Payments ({invoice.allocations.length})</span>
                  </div>
                  <div className="space-y-1">
                    {invoice.allocations.map((alloc) => (
                      <div
                        key={alloc.id}
                        className="flex items-center justify-between text-[11px] text-emerald-800 pt-0.5"
                      >
                        <span>
                          {alloc.sourceType.replace(/_/g, ' ')} ({alloc.allocatedAt})
                        </span>
                        <span className="font-mono font-bold">
                          {formatPKR(alloc.amountPaisa)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Totals Summary */}
            <div className="w-full sm:w-72 space-y-2 text-xs">
              <div className="flex justify-between py-1 text-slate-600">
                <span>Subtotal:</span>
                <span className="font-mono tabular-nums">{formatPKR(invoice.subtotalPaisa)}</span>
              </div>

              {invoice.discountPaisa > 0 && (
                <div className="flex justify-between py-1 text-emerald-600">
                  <span>Authorized Discount:</span>
                  <span className="font-mono tabular-nums">-{formatPKR(invoice.discountPaisa)}</span>
                </div>
              )}

              {invoice.taxPaisa > 0 && (
                <div className="flex justify-between py-1 text-slate-600">
                  <span>Sales Tax ({invoice.taxRatePercent}%):</span>
                  <span className="font-mono tabular-nums">+{formatPKR(invoice.taxPaisa)}</span>
                </div>
              )}

              <div className="flex justify-between py-2 border-t border-slate-200 text-sm font-bold text-slate-900">
                <span>Total Invoiced:</span>
                <span className="font-mono text-[#9D2558] tabular-nums">
                  {formatPKR(invoice.totalPaisa)}
                </span>
              </div>

              <div className="flex justify-between py-1 text-emerald-700">
                <span>Amount Cleared / Paid:</span>
                <span className="font-mono font-bold tabular-nums">
                  {formatPKR(invoice.paidAmountPaisa)}
                </span>
              </div>

              <div
                className={`flex justify-between py-2.5 px-3 rounded-xl font-bold text-sm border ${
                  invoice.outstandingPaisa > 0
                    ? 'bg-rose-50 border-rose-200 text-rose-900'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                }`}
              >
                <span>Balance Due:</span>
                <span className="font-mono tabular-nums">
                  {formatPKR(invoice.outstandingPaisa)}
                </span>
              </div>
            </div>
          </div>

          {/* Footer & Signature */}
          <div className="pt-8 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4 text-[10px] text-slate-400">
            <div>
              {invPrefs.footerNote || 'Generated electronically via SalonSys SaaS Master Platform Desk.'}
              {invPrefs.defaultNotes && (
                <div className="text-[10px] text-slate-500 italic pt-0.5 max-w-md">
                  {invPrefs.defaultNotes}
                </div>
              )}
              <br />
              Audit Ref: {invoice.idempotencyKey || invoice.id}
            </div>

            <div className="text-right">
              <div className="border-b border-slate-300 w-44 pb-1 mb-1 font-serif text-slate-500 italic">
                Super Administrator
              </div>
              <div className="uppercase tracking-widest font-bold text-[9px] text-slate-400">
                Authorized Signature
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
