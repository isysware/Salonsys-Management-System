import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  X,
  Receipt,
  Printer,
  Building2,
  Calendar,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  CreditCard,
  Layers,
  Sparkles,
  ShieldCheck,
  FileText,
  User,
  Phone,
  Mail,
  MapPin,
  ArrowRight,
  Info,
  DollarSign,
  History,
  FileSpreadsheet,
  RotateCcw,
} from 'lucide-react';
import { Invoice, Tenant, PaymentAccount, Payment } from '../../../domain/types';
import { usePlatformStore } from '../../../store/PlatformStore';
import { isInvoiceOverdue, selectEffectiveCompanyProfile } from '../../../domain/selectors';
import { formatPKR } from '../../../domain/calculations/money';
import { calculateDaysBetween, formatDisplayDate } from '../../../domain/calculations/dates';
import { PrintInvoiceModal } from './PrintInvoiceModal';
import { ReceivePaymentModal } from './ReceivePaymentModal';
import { ApplyCreditNoteModal } from './ApplyCreditNoteModal';
import { IssueRefundModal } from './IssueRefundModal';

export interface InvoiceDetailDrawerProps {
  invoice: Invoice | null;
  isOpen: boolean;
  onClose: () => void;
  onPrint?: (invoice: Invoice) => void;
  onReceivePayment?: (invoice: Invoice) => void;
}

export function InvoiceDetailDrawer({
  invoice: propInvoice,
  isOpen,
  onClose,
  onPrint,
  onReceivePayment,
}: InvoiceDetailDrawerProps) {
  const navigate = useNavigate();
  const { state } = usePlatformStore();
  const currentDate = state.simulationSettings?.currentDate || '2026-11-02';
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [isReceivePaymentOpen, setIsReceivePaymentOpen] = useState(false);
  const [isCreditNoteModalOpen, setIsCreditNoteModalOpen] = useState(false);
  const [isRefundModalOpen, setIsRefundModalOpen] = useState(false);

  // Reactive lookup so state updates immediately reflect inside the open drawer
  const invoice = (propInvoice && state.invoices.find((i) => i.id === propInvoice.id)) || propInvoice;

  // Handle ESC key to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !invoice) return null;

  const tenant = state.tenants.find((t) => t.id === invoice.tenantId);
  const subscription = state.subscriptions.find((s) => s.tenantId === invoice.tenantId);
  const isOverdue = isInvoiceOverdue(invoice, currentDate);
  const primaryBranch = tenant?.branches?.find((b) => b.isPrimary) || tenant?.branches?.[0];
  const coverageDays =
    invoice.periodStart && invoice.periodEnd
      ? calculateDaysBetween(invoice.periodStart, invoice.periodEnd)
      : 0;

  // Status Badge Helper
  const getStatusBadge = () => {
    if (invoice.status === 'PAID') {
      return {
        label: 'PAID IN FULL',
        bg: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        dot: 'bg-emerald-500',
        icon: CheckCircle2,
      };
    }
    if (invoice.status === 'VOIDED') {
      return {
        label: 'VOIDED',
        bg: 'bg-slate-100 text-slate-600 border-slate-300',
        dot: 'bg-slate-400',
        icon: X,
      };
    }
    if (isOverdue) {
      return {
        label: 'OVERDUE',
        bg: 'bg-rose-50 text-rose-800 border-rose-200',
        dot: 'bg-rose-500',
        icon: AlertTriangle,
      };
    }
    if (invoice.status === 'PARTIALLY_PAID') {
      return {
        label: 'PARTIALLY PAID',
        bg: 'bg-amber-50 text-amber-800 border-amber-200',
        dot: 'bg-amber-500',
        icon: Clock,
      };
    }
    return {
      label: 'UNPAID',
      bg: 'bg-blue-50 text-blue-800 border-blue-200',
      dot: 'bg-blue-500',
      icon: Clock,
    };
  };

  const statusBadge = getStatusBadge();
  const StatusIcon = statusBadge.icon;

  // Purpose badge config
  const getPurposeBadge = () => {
    switch (invoice.purpose) {
      case 'FIRST_INVOICE':
        return { label: 'Onboarding & Setup', bg: 'bg-[#9D2558]/10 text-[#9D2558] border-[#9D2558]/20' };
      case 'MONTHLY_RENEWAL':
        return { label: 'Monthly Renewal', bg: 'bg-purple-50 text-purple-700 border-purple-200' };
      case 'ANNUAL_SUBSCRIPTION':
        return { label: 'Annual Contract', bg: 'bg-indigo-50 text-indigo-700 border-indigo-200' };
      case 'ADJUSTMENT':
        return { label: 'Plan Adjustment', bg: 'bg-cyan-50 text-cyan-700 border-cyan-200' };
      case 'SETUP_FEE':
        return { label: 'Setup Fee', bg: 'bg-amber-50 text-amber-700 border-amber-200' };
      default:
        return { label: invoice.purpose.replace(/_/g, ' '), bg: 'bg-slate-100 text-slate-700 border-slate-200' };
    }
  };

  const purposeBadge = getPurposeBadge();

  // Progress percentage
  const paidPercent =
    invoice.totalPaisa > 0
      ? Math.min(100, Math.round((invoice.paidAmountPaisa / invoice.totalPaisa) * 100))
      : 0;

  // Related audit events
  const invoiceAuditEvents = (state.auditEvents || []).filter(
    (a) =>
      a.entityId === invoice.id ||
      a.details?.invoiceId === invoice.id ||
      (invoice.idempotencyKey && a.details?.idempotencyKey === invoice.idempotencyKey)
  );

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-xs transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Slide-over Drawer */}
      <div className="fixed inset-y-0 right-0 z-50 w-full max-w-2xl bg-white/95 backdrop-blur-2xl shadow-2xl border-l border-slate-200/90 flex flex-col overflow-hidden animate-in slide-in-from-right duration-200">
        {/* Drawer Header */}
        <div className="px-6 py-5 border-b border-slate-200/90 bg-gradient-to-r from-slate-50/90 to-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#9D2558]/10 text-[#9D2558] flex items-center justify-center font-bold">
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono font-bold text-sm text-slate-900 tracking-tight">
                  {invoice.invoiceNumber}
                </span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${purposeBadge.bg}`}>
                  {purposeBadge.label}
                </span>
              </div>
              <div className="flex items-center gap-2 mt-0.5">
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusBadge.bg}`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${statusBadge.dot}`} />
                  <span>{statusBadge.label}</span>
                </span>
                <span className="text-xs text-slate-400">•</span>
                <span className="text-xs text-slate-500">
                  Issued: {formatDisplayDate(invoice.issueDate)}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => (onPrint ? onPrint(invoice) : setIsPrintModalOpen(true))}
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer"
              title="Print Official Invoice"
            >
              <Printer className="w-3.5 h-3.5 text-slate-500" />
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              aria-label="Close drawer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* 1. Salon Client Card */}
          <div className="p-4 rounded-2xl bg-white border border-slate-200/90 shadow-2xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-[#9D2558]" />
                <span>Salon Client Profile</span>
              </span>
              {tenant && (
                <button
                  type="button"
                  onClick={() => {
                    navigate(`/tenants/${tenant.id}`);
                    onClose();
                  }}
                  className="text-[11px] font-bold text-[#9D2558] hover:text-[#801D48] flex items-center gap-1 cursor-pointer"
                >
                  <span>Open Client Profile</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              )}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-slate-900">
                  {tenant?.name || 'Salon Client'}
                </div>
                <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
                  <span className="font-mono text-[11px] bg-slate-100 px-1.5 py-0.5 rounded text-slate-600">
                    /{tenant?.slug || 'unknown'}
                  </span>
                  {primaryBranch && (
                    <span className="flex items-center gap-1 text-[11px]">
                      <MapPin className="w-3 h-3 text-slate-400" />
                      <span>{primaryBranch.name}</span>
                    </span>
                  )}
                </div>
              </div>

              {tenant?.owner && (
                <div className="text-right text-xs space-y-0.5">
                  <div className="font-semibold text-slate-800 flex items-center justify-end gap-1">
                    <User className="w-3 h-3 text-slate-400" />
                    <span>{tenant.owner.name}</span>
                  </div>
                  <div className="text-slate-500 text-[11px]">{tenant.owner.phone}</div>
                </div>
              )}
            </div>
          </div>

          {/* 2. Invoicing Dates & Coverage Terms */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-2xl bg-slate-50/80 border border-slate-200/80">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                <Calendar className="w-3 h-3 text-slate-400" />
                <span>Issue Date</span>
              </div>
              <div className="text-xs font-bold text-slate-900 mt-1">
                {invoice.issueDate}
              </div>
            </div>

            <div
              className={`p-3.5 rounded-2xl border ${
                isOverdue
                  ? 'bg-rose-50/80 border-rose-200 text-rose-900'
                  : 'bg-slate-50/80 border-slate-200/80 text-slate-900'
              }`}
            >
              <div className="text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 opacity-75">
                <Clock className="w-3 h-3" />
                <span>Due Date</span>
              </div>
              <div className="text-xs font-bold mt-1">
                {invoice.dueDate}
                {isOverdue && (
                  <span className="block text-[10px] font-normal text-rose-600">
                    Past Due
                  </span>
                )}
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50/80 border border-slate-200/80">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                <Calendar className="w-3 h-3 text-slate-400" />
                <span>Coverage</span>
              </div>
              <div className="text-xs font-bold text-slate-900 mt-1">
                {coverageDays} Days
                <span className="block text-[10px] font-normal text-slate-500 truncate">
                  {invoice.periodStart.slice(5)} to {invoice.periodEnd.slice(5)}
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50/80 border border-slate-200/80">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                <Layers className="w-3 h-3 text-slate-400" />
                <span>Plan Tier</span>
              </div>
              <div className="text-xs font-bold text-slate-900 mt-1">
                {subscription?.planCode || tenant?.contractPlanCode || 'CONTRACT'}
                <span className="block text-[10px] font-normal text-slate-500">
                  {subscription?.billingCycle || 'MONTHLY'}
                </span>
              </div>
            </div>
          </div>

          {/* 3. Itemized Financial Lines Table */}
          <div className="p-4 rounded-2xl bg-white border border-slate-200/90 shadow-2xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-[#9D2558]" />
                <span>Itemized Commercial Line Items</span>
              </span>
              <span className="text-[11px] text-slate-400 font-mono">
                {(invoice.lines || []).length} Line{(invoice.lines || []).length !== 1 ? 's' : ''}
              </span>
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-100">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 font-bold text-[10px] uppercase tracking-wider">
                  <tr>
                    <th className="py-2.5 px-3">Description</th>
                    <th className="py-2.5 px-2 text-center">Qty</th>
                    <th className="py-2.5 px-3 text-right">Unit Price</th>
                    <th className="py-2.5 px-3 text-right">Line Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(invoice.lines || []).map((line, idx) => (
                    <tr key={line.id || idx} className="hover:bg-slate-50/50">
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900">{line.description}</div>
                        <div className="text-[10px] text-slate-400 mt-0.5 flex items-center gap-1.5">
                          <span className="px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 font-mono">
                            {line.purpose}
                          </span>
                          {line.discountPaisa && line.discountPaisa > 0 ? (
                            <span className="text-emerald-600 font-medium">
                              (Discount: {formatPKR(line.discountPaisa)})
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="py-3 px-2 text-center font-mono text-slate-600">
                        {line.quantity}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-slate-600 tabular-nums">
                        {formatPKR(line.unitPricePaisa)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-slate-900 tabular-nums">
                        {formatPKR(line.subtotalPaisa)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* 4. Commercial Totals, Discounts & Tax */}
          <div className="p-4 rounded-2xl bg-white border border-slate-200/90 shadow-2xs space-y-3">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block border-b border-slate-100 pb-2.5">
              Financial Summary & Balance Due
            </span>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-1 text-slate-600">
                <span>Gross Invoiced Subtotal:</span>
                <span className="font-mono tabular-nums">{formatPKR(invoice.subtotalPaisa)}</span>
              </div>

              {invoice.discountPaisa > 0 && (
                <div className="flex justify-between py-1 text-emerald-700">
                  <span className="flex items-center gap-1">
                    <span>Authorized Discount:</span>
                    {invoice.pricingSnapshot?.setupDiscountReason && (
                      <span className="text-[10px] text-slate-400">
                        ({invoice.pricingSnapshot.setupDiscountReason})
                      </span>
                    )}
                  </span>
                  <span className="font-mono tabular-nums">-{formatPKR(invoice.discountPaisa)}</span>
                </div>
              )}

              {invoice.taxPaisa > 0 && (
                <div className="flex justify-between py-1 text-slate-600">
                  <span>
                    Sales Tax ({invoice.taxRatePercent}%)
                    {invoice.isTaxInclusive ? ' [Inclusive]' : ' [Exclusive]'}:
                  </span>
                  <span className="font-mono tabular-nums">+{formatPKR(invoice.taxPaisa)}</span>
                </div>
              )}

              <div className="flex justify-between py-2 border-t border-slate-200 text-sm font-bold text-slate-900">
                <span>Total Invoiced Amount:</span>
                <span className="font-mono text-[#9D2558] tabular-nums">
                  {formatPKR(invoice.totalPaisa)}
                </span>
              </div>

              {/* Payment Settlement Bar */}
              <div className="pt-2 border-t border-slate-100 space-y-1.5">
                <div className="flex justify-between text-xs font-semibold">
                  <span className="text-slate-600">Settlement Progress:</span>
                  <span className="font-mono text-slate-900">{paidPercent}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      paidPercent === 100
                        ? 'bg-emerald-500'
                        : paidPercent > 0
                        ? 'bg-amber-500'
                        : 'bg-slate-300'
                    }`}
                    style={{ width: `${paidPercent}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2">
                <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/80 text-emerald-900">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                    Paid / Cleared
                  </div>
                  <div className="font-mono font-bold text-base mt-0.5 tabular-nums">
                    {formatPKR(invoice.paidAmountPaisa)}
                  </div>
                </div>

                <div
                  className={`p-3 rounded-xl border ${
                    invoice.outstandingPaisa > 0
                      ? 'bg-rose-50/70 border-rose-200 text-rose-900'
                      : 'bg-slate-50 border-slate-200 text-slate-600'
                  }`}
                >
                  <div className="text-[10px] font-bold uppercase tracking-wider opacity-80">
                    Balance Outstanding
                  </div>
                  <div className="font-mono font-bold text-base mt-0.5 tabular-nums">
                    {formatPKR(invoice.outstandingPaisa)}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 5. Payment Allocations & Credit Notes */}
          <div className="p-4 rounded-2xl bg-white border border-slate-200/90 shadow-2xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5 text-[#9D2558]" />
                <span>Settlement Allocations & Credit Notes</span>
              </span>
              <span className="text-[11px] text-slate-400 font-mono">
                {(invoice.allocations?.length || 0) + (invoice.creditNotes?.length || 0)} Record(s)
              </span>
            </div>

            {invoice.allocations && invoice.allocations.length > 0 ? (
              <div className="space-y-2">
                {invoice.allocations.map((alloc) => {
                  const payment = state.payments.find((p) => p.id === alloc.paymentId);
                  const account = payment ? state.accounts.find((a) => a.id === payment.accountId) : undefined;

                  return (
                    <div
                      key={alloc.id}
                      className="p-3 rounded-xl bg-slate-50/80 border border-slate-200/80 flex items-center justify-between text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>
                            {alloc.sourceType === 'CLEARED_PAYMENT'
                              ? 'Cleared Direct Payment'
                              : alloc.sourceType === 'CUSTOMER_ADVANCE'
                              ? 'Customer Advance Credit (Khata)'
                              : 'Credit Note'}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Allocated: {alloc.allocatedAt}
                          {payment?.receiptNumber && ` • Receipt #${payment.receiptNumber}`}
                          {account && ` • ${account.name}`}
                        </div>
                      </div>

                      <div className="text-right">
                        <span className="font-mono font-bold text-emerald-700 tabular-nums">
                          {formatPKR(alloc.amountPaisa)}
                        </span>
                        <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                          Gross component settlement
                        </div>
                        {(alloc.setupFeeNetPaisa !== undefined || alloc.subscriptionNetPaisa !== undefined) && (
                          <div className="text-[10px] text-slate-500 mt-1 space-y-0.5">
                            <div>Net: {formatPKR((alloc.setupFeeNetPaisa || 0) + (alloc.subscriptionNetPaisa || 0))}</div>
                            <div>Tax: {formatPKR((alloc.setupTaxPaisa || 0) + (alloc.subscriptionTaxPaisa || 0))}</div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : null}

            {/* Credit Notes (if any) */}
            {invoice.creditNotes && invoice.creditNotes.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Applied Credit Notes
                </div>
                {invoice.creditNotes.map((cn) => (
                  <div
                    key={cn.id}
                    className="p-3 rounded-xl bg-purple-50/60 border border-purple-200/80 flex items-center justify-between text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="font-semibold text-purple-900 font-mono">
                        {cn.creditNoteNumber}
                      </div>
                      <div className="text-[11px] text-purple-700">
                        {cn.reason} • {cn.issuedAt}
                      </div>
                    </div>
                    <div className="text-right font-mono font-bold text-purple-800 tabular-nums">
                      -{formatPKR(cn.amountPaisa)}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Refunds (if any) */}
            {invoice.refunds && invoice.refunds.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center justify-between">
                  <span>Disbursed Refunds</span>
                  <span className="text-amber-700 font-mono font-medium">
                    Total: {formatPKR(invoice.refunds.reduce((acc, r) => acc + r.amountPaisa, 0))}
                  </span>
                </div>
                {invoice.refunds.map((ref) => (
                  <div
                    key={ref.id}
                    className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 flex items-center justify-between text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="font-semibold text-amber-900 font-mono flex items-center gap-1.5">
                        <RotateCcw className="w-3.5 h-3.5 text-amber-700" />
                        <span>{ref.refundNumber}</span>
                      </div>
                      <div className="text-[11px] text-amber-800">
                        {ref.reason} • {ref.refundDate} • By {ref.actor}
                      </div>
                    </div>
                    <div className="text-right font-mono font-bold text-amber-800 tabular-nums">
                      -{formatPKR(ref.amountPaisa)}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {(!invoice.allocations || invoice.allocations.length === 0) &&
              (!invoice.creditNotes || invoice.creditNotes.length === 0) &&
              (!invoice.refunds || invoice.refunds.length === 0) && (
                <div className="py-6 text-center text-slate-400 text-xs">
                  <Clock className="w-6 h-6 mx-auto mb-1.5 opacity-40" />
                  <div>No payments, credit notes, or refunds recorded yet.</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Invoice is awaiting customer payment collection.
                  </div>
                </div>
              )}
          </div>

          {/* 6. Pricing Snapshot & Forensic Audit Trail */}
          <div className="p-4 rounded-2xl bg-white border border-slate-200/90 shadow-2xs space-y-3">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block border-b border-slate-100 pb-2.5 flex items-center gap-1.5">
              <History className="w-3.5 h-3.5 text-[#9D2558]" />
              <span>Contract Snapshot & Audit Reference</span>
            </span>

            <div className="space-y-2 text-xs text-slate-600">
              <div className="flex justify-between py-1">
                <span className="text-slate-400">Idempotency Key:</span>
                <span className="font-mono text-[11px] text-slate-700">
                  {invoice.idempotencyKey || invoice.id}
                </span>
              </div>

              {invoice.pricingSnapshot && (
                <>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400">Snapshot Plan Version:</span>
                    <span className="font-semibold text-slate-800">
                      {invoice.pricingSnapshot.planCode} (v{invoice.pricingSnapshot.planVersionId})
                    </span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400">Contracted Monthly Rate:</span>
                    <span className="font-mono text-slate-800">
                      {formatPKR(invoice.pricingSnapshot.contractMonthlyPricePaisa)}
                    </span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400">Contract Signoff:</span>
                    <span className="text-slate-800">
                      {invoice.pricingSnapshot.actor} ({
                        invoice.pricingSnapshot.timestamp?.slice(0, 10) || invoice.issueDate
                      })
                    </span>
                  </div>
                </>
              )}

              {invoiceAuditEvents.length > 0 && (
                <div className="pt-2 border-t border-slate-100 space-y-1.5">
                  <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    Recent System Events
                  </div>
                  {invoiceAuditEvents.slice(0, 3).map((aud) => (
                    <div key={aud.id} className="text-[11px] text-slate-500 flex items-start gap-1.5">
                      <span className="text-[#9D2558] font-mono mt-0.5">•</span>
                      <div>
                        <span className="font-semibold text-slate-700">{aud.action}:</span>{' '}
                        {aud.actorName} on {aud.timestamp.slice(0, 10)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Drawer Footer */}
        <div className="px-6 py-4 border-t border-slate-200/90 bg-slate-50/80 flex items-center justify-between shrink-0">
          <div className="text-xs text-slate-500">
            Invoice Status: <span className="font-bold text-slate-900">{statusBadge.label}</span>
          </div>

          <div className="flex items-center gap-2">
            {invoice.paidAmountPaisa > 0 && invoice.status !== 'VOIDED' && (
              <button
                type="button"
                onClick={() => setIsRefundModalOpen(true)}
                className="px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
                title="Issue Cash/Bank Refund"
              >
                <RotateCcw className="w-4 h-4 text-amber-700" />
                <span>Issue Refund</span>
              </button>
            )}

            {invoice.outstandingPaisa > 0 && invoice.status !== 'VOIDED' && (
              <>
                <button
                  type="button"
                  onClick={() => setIsCreditNoteModalOpen(true)}
                  className="px-3.5 py-2 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-900 border border-purple-200 text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
                  title="Issue Credit Note / Adjust Balance"
                >
                  <FileSpreadsheet className="w-4 h-4 text-purple-700" />
                  <span>Credit Note</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onReceivePayment ? onReceivePayment(invoice) : setIsReceivePaymentOpen(true)
                  }
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <CreditCard className="w-4 h-4" />
                  <span>Receive Payment</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => (onPrint ? onPrint(invoice) : setIsPrintModalOpen(true))}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#9D2558] to-[#801D48] text-white text-xs font-bold shadow-sm hover:opacity-95 transition-opacity flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print Official Invoice</span>
            </button>
          </div>
        </div>
      </div>

      {/* Standalone Refund Modal */}
      {isRefundModalOpen && (
        <IssueRefundModal
          invoice={invoice}
          isOpen={isRefundModalOpen}
          onClose={() => setIsRefundModalOpen(false)}
        />
      )}

      {/* Standalone Credit Note Modal */}
      {isCreditNoteModalOpen && (
        <ApplyCreditNoteModal
          invoice={invoice}
          isOpen={isCreditNoteModalOpen}
          onClose={() => setIsCreditNoteModalOpen(false)}
        />
      )}

      {/* Standalone Print Modal if opened internally */}
      {isPrintModalOpen && (
        <PrintInvoiceModal
          invoice={invoice}
          tenant={tenant}
          isOpen={isPrintModalOpen}
          onClose={() => setIsPrintModalOpen(false)}
          accounts={state.accounts}
          payments={state.payments}
          simulationDate={currentDate}
          companyProfile={selectEffectiveCompanyProfile(state)}
          systemSettings={state.systemSettings}
        />
      )}

      {/* Standalone Receive Payment Modal if opened internally */}
      {isReceivePaymentOpen && (
        <ReceivePaymentModal
          isOpen={isReceivePaymentOpen}
          onClose={() => setIsReceivePaymentOpen(false)}
          preselectedInvoice={invoice}
          preselectedTenantId={invoice.tenantId}
        />
      )}
    </>
  );
}
