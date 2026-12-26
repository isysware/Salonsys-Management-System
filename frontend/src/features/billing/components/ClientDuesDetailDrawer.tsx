/**
 * SalonSys SaaS Platform Portal — Client Dues Detail Drawer
 * 
 * Deep slide-over drawer displaying a salon client's full accounts receivable profile:
 * - Outstanding and overdue balances with aging classification
 * - Itemized list of open unpaid invoices with allocations
 * - Available Customer Advance (Khata) credit balance
 * - Complete payment and allocation history
 * - Direct navigation to Receive Payment, Invoice Details, and Client Profile
 */

import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  X,
  Building2,
  Calendar,
  Clock,
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  ArrowRight,
  ExternalLink,
  Wallet,
  FileText,
  DollarSign,
  Receipt,
  User,
  Phone,
  Mail,
  ShieldAlert,
  FileSpreadsheet,
  RotateCcw,
  BookOpen,
} from 'lucide-react';
import { usePlatformStore } from '../../../store/PlatformStore';
import { ClientReceivablesItem, getInvoiceAgingBucket, AGING_BUCKET_CONFIGS } from '../../../domain/calculations/receivablesAging';
import { formatPKR } from '../../../domain/calculations/money';
import { formatDisplayDate } from '../../../domain/calculations/dates';
import { Invoice } from '../../../domain/types';
import { ApplyCreditNoteModal } from './ApplyCreditNoteModal';

export interface ClientDuesDetailDrawerProps {
  clientItem: ClientReceivablesItem | null;
  isOpen: boolean;
  onClose: () => void;
  onSelectInvoice: (invoice: Invoice) => void;
  onReceivePayment: (tenantId: string, invoice?: Invoice) => void;
}

export function ClientDuesDetailDrawer({
  clientItem,
  isOpen,
  onClose,
  onSelectInvoice,
  onReceivePayment,
}: ClientDuesDetailDrawerProps) {
  const navigate = useNavigate();
  const { state } = usePlatformStore();
  const currentDate = state.simulationSettings?.currentDate || '2026-11-02';
  const [creditNoteInvoice, setCreditNoteInvoice] = useState<Invoice | null>(null);

  const tenant = useMemo(() => {
    if (!clientItem) return null;
    return state.tenants.find((t) => t.id === clientItem.tenantId) || null;
  }, [clientItem, state.tenants]);

  const clientPayments = useMemo(() => {
    if (!clientItem) return [];
    return (state.payments || [])
      .filter((p) => p.tenantId === clientItem.tenantId)
      .sort((a, b) => b.paymentDate.localeCompare(a.paymentDate));
  }, [clientItem, state.payments]);

  if (!isOpen || !clientItem) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />

      <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
        <div className="w-screen max-w-2xl bg-white shadow-2xl border-l border-slate-200 flex flex-col">
          {/* Header */}
          <div className="p-6 bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-white flex items-start justify-between">
            <div>
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#9D2558] to-[#70153B] flex items-center justify-center font-bold text-white shadow-md">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold tracking-tight">{clientItem.tenantName}</h2>
                  <div className="flex items-center gap-2 text-xs text-slate-300 font-mono mt-0.5">
                    <span>{clientItem.slug}</span>
                    <span>•</span>
                    <span className="uppercase px-1.5 py-0.2 rounded bg-white/10 text-white font-bold text-[10px]">
                      {clientItem.planCode} PLAN
                    </span>
                    <span>•</span>
                    <span className={`px-2 py-0.2 rounded-full text-[10px] font-bold uppercase ${
                      clientItem.status === 'ACTIVE'
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                        : clientItem.status === 'SUSPENDED'
                        ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                        : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                    }`}>
                      {clientItem.status}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  navigate(`/finance/client-ledgers?tenantId=${clientItem.tenantId}`);
                }}
                className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Open Client Khata Ledger"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Khata Ledger</span>
              </button>
              <button
                type="button"
                onClick={() => navigate(`/tenants/${clientItem.tenantId}`)}
                className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                title="View Full Client Profile"
              >
                <span>Profile</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {/* Contact strip if available */}
            {tenant?.owner && (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 text-slate-700">
                  <User className="w-4 h-4 text-slate-400" />
                  <span className="font-semibold">{tenant.owner.name}</span>
                </div>
                {tenant.owner.phone && (
                  <div className="flex items-center gap-1.5 text-slate-600 font-mono text-[11px]">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    <span>{tenant.owner.phone}</span>
                  </div>
                )}
                {tenant.owner.email && (
                  <div className="flex items-center gap-1.5 text-slate-600 text-[11px]">
                    <Mail className="w-3.5 h-3.5 text-slate-400" />
                    <span>{tenant.owner.email}</span>
                  </div>
                )}
              </div>
            )}

            {/* Financial Dues Summary Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-2xl bg-gradient-to-br from-slate-50 to-slate-100 border border-slate-200">
                <div className="text-[10px] font-bold uppercase text-slate-400 tracking-wider">Total Invoiced</div>
                <div className="text-base font-bold text-slate-900 font-mono tabular-nums mt-1">
                  {formatPKR(clientItem.totalInvoicedPaisa)}
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-gradient-to-br from-emerald-50 to-emerald-100/60 border border-emerald-200">
                <div className="text-[10px] font-bold uppercase text-emerald-700 tracking-wider">Total Collected</div>
                <div className="text-base font-bold text-emerald-800 font-mono tabular-nums mt-1">
                  {formatPKR(clientItem.totalCollectedPaisa)}
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-gradient-to-br from-rose-50 to-rose-100/60 border border-rose-200">
                <div className="text-[10px] font-bold uppercase text-rose-700 tracking-wider">Outstanding Balance</div>
                <div className="text-base font-bold text-rose-800 font-mono tabular-nums mt-1">
                  {formatPKR(clientItem.totalOutstandingPaisa)}
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-gradient-to-br from-amber-50 to-amber-100/60 border border-amber-200">
                <div className="text-[10px] font-bold uppercase text-amber-700 tracking-wider">Overdue Dues</div>
                <div className="text-base font-bold text-amber-800 font-mono tabular-nums mt-1">
                  {formatPKR(clientItem.totalOverduePaisa)}
                </div>
              </div>
            </div>

            {/* Customer Advance Credit Notice */}
            {clientItem.unappliedAdvancePaisa > 0 && (
              <div className="p-4 rounded-2xl bg-teal-50 border border-teal-200 flex items-start justify-between gap-3 text-xs text-teal-900">
                <div className="flex items-start gap-2.5">
                  <Wallet className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                  <div>
                    <strong className="font-bold">Available Customer Advance (Khata):</strong>{' '}
                    <span className="font-mono font-bold text-teal-800">
                      {formatPKR(clientItem.unappliedAdvancePaisa)}
                    </span>
                    <p className="text-[11px] text-teal-700 mt-0.5">
                      This unapplied credit can be applied against open invoices or future billing cycles.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onReceivePayment(clientItem.tenantId)}
                  className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs shrink-0 transition-colors cursor-pointer"
                >
                  Apply Advance
                </button>
              </div>
            )}

            {/* Open Invoices Section */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-[#9D2558]" />
                  <h3 className="text-sm font-bold text-slate-900">
                    Open Invoices ({clientItem.openInvoicesCount})
                  </h3>
                </div>
                {clientItem.totalOutstandingPaisa > 0 && (
                  <button
                    type="button"
                    onClick={() => onReceivePayment(clientItem.tenantId)}
                    className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#9D2558] to-[#801D48] text-white text-xs font-bold shadow-sm hover:opacity-95 transition-opacity flex items-center gap-1.5 cursor-pointer"
                  >
                    <CreditCard className="w-3.5 h-3.5" />
                    <span>Receive Payment</span>
                  </button>
                )}
              </div>

              {clientItem.invoices.length === 0 ? (
                <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-500">
                  <CheckCircle2 className="w-6 h-6 text-emerald-500 mx-auto mb-2" />
                  <span>No outstanding invoices. This salon account has zero pending receivables.</span>
                </div>
              ) : (
                <div className="space-y-2">
                  {clientItem.invoices.map((inv) => {
                    const liveInvoice = state.invoices.find((i) => i.id === inv.id) || inv;
                    const bucket = getInvoiceAgingBucket(liveInvoice, currentDate);
                    const config = AGING_BUCKET_CONFIGS[bucket];
                    const isOverdue = liveInvoice.dueDate < currentDate;

                    return (
                      <div
                        key={liveInvoice.id}
                        className="p-4 rounded-2xl border border-slate-200 bg-white hover:border-[#9D2558]/40 hover:shadow-sm transition-all text-xs space-y-2.5"
                      >
                        <div className="flex items-start justify-between">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-slate-900 text-sm">
                                {liveInvoice.invoiceNumber}
                              </span>
                              <span className="text-[10px] px-2 py-0.5 rounded font-mono font-bold bg-slate-100 text-slate-700">
                                {liveInvoice.purpose.replace(/_/g, ' ')}
                              </span>
                              <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${config.badgeClass}`}>
                                {config.shortLabel}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-2">
                              <span>Issued: {formatDisplayDate(liveInvoice.issueDate)}</span>
                              <span>•</span>
                              <span className={isOverdue ? 'text-rose-600 font-bold' : 'text-slate-600'}>
                                Due: {formatDisplayDate(liveInvoice.dueDate)}
                              </span>
                              {isOverdue && (
                                <span className="text-rose-600 font-mono text-[10px]">
                                  (Overdue)
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="text-right">
                            <div className="text-[10px] uppercase font-bold text-slate-400">Balance Due</div>
                            <div className="font-mono font-bold text-sm text-[#9D2558]">
                              {formatPKR(liveInvoice.outstandingPaisa)}
                            </div>
                            <div className="text-[10px] text-slate-400 font-mono">
                              of {formatPKR(liveInvoice.totalPaisa)}
                            </div>
                          </div>
                        </div>

                        {/* Partial payment progress */}
                        {liveInvoice.paidAmountPaisa > 0 && (
                          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-600">
                            <span>Partially Paid:</span>
                            <span className="font-mono font-semibold text-emerald-700">
                              +{formatPKR(liveInvoice.paidAmountPaisa)}
                            </span>
                          </div>
                        )}

                        {/* Applied Credit Notes if present */}
                        {liveInvoice.creditNotes && liveInvoice.creditNotes.length > 0 && (
                          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-purple-800 bg-purple-50/60 px-2.5 py-1.5 rounded-xl border border-purple-200/60">
                            <span className="flex items-center gap-1.5 font-medium">
                              <FileSpreadsheet className="w-3.5 h-3.5 text-purple-600" />
                              <span>Credit Note ({liveInvoice.creditNotes.map((c) => c.creditNoteNumber).join(', ')})</span>
                            </span>
                            <span className="font-mono font-bold text-purple-900">
                              -{formatPKR(liveInvoice.creditNotes.reduce((s, c) => s + c.amountPaisa, 0))}
                            </span>
                          </div>
                        )}

                        {/* Applied Refunds if present */}
                        {liveInvoice.refunds && liveInvoice.refunds.length > 0 && (
                          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-amber-800 bg-amber-50/60 px-2.5 py-1.5 rounded-xl border border-amber-200/60">
                            <span className="flex items-center gap-1.5 font-medium">
                              <RotateCcw className="w-3.5 h-3.5 text-amber-600" />
                              <span>Refund ({liveInvoice.refunds.map((r) => r.refundNumber).join(', ')})</span>
                            </span>
                            <span className="font-mono font-bold text-amber-900">
                              -{formatPKR(liveInvoice.refunds.reduce((s, r) => s + r.amountPaisa, 0))}
                            </span>
                          </div>
                        )}

                        {/* Invoice Actions */}
                        <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => onSelectInvoice(liveInvoice)}
                            className="px-2.5 py-1 rounded-lg text-slate-600 hover:bg-slate-100 text-[11px] font-semibold transition-colors cursor-pointer"
                          >
                            View Invoice Details
                          </button>
                          {liveInvoice.outstandingPaisa > 0 && liveInvoice.status !== 'VOIDED' && (
                            <button
                              type="button"
                              onClick={() => setCreditNoteInvoice(liveInvoice)}
                              className="px-2.5 py-1 rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-800 text-[11px] font-bold transition-colors cursor-pointer flex items-center gap-1"
                              title="Issue Credit Note / Adjust"
                            >
                              <FileSpreadsheet className="w-3 h-3 text-purple-700" />
                              <span>Credit Note</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onReceivePayment(clientItem.tenantId, liveInvoice)}
                            className="px-3 py-1 rounded-lg bg-[#9D2558] hover:bg-[#801D48] text-white text-[11px] font-bold transition-colors cursor-pointer"
                          >
                            Collect Payment
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Payment & Allocation History */}
            <div className="space-y-3 pt-4 border-t border-slate-200">
              <div className="flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-emerald-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  Payment & Receipt History ({clientPayments.length})
                </h3>
              </div>

              {clientPayments.length === 0 ? (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500 text-center">
                  No payment records found for this salon client.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl bg-white overflow-hidden text-xs">
                  {clientPayments.map((pay) => (
                    <div key={pay.id} className="p-3.5 flex items-center justify-between hover:bg-slate-50/50">
                      <div>
                        <div className="font-mono font-bold text-slate-900 flex items-center gap-1.5">
                          <span>{pay.receiptNumber || pay.referenceNumber || pay.id}</span>
                          <span className={`text-[9px] px-1.5 py-0.2 rounded font-sans font-bold ${
                            pay.status === 'CLEARED'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : pay.status === 'REVERSED'
                              ? 'bg-rose-50 text-rose-700 border border-rose-200'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}>
                            {pay.status.replace(/_/g, ' ')}
                          </span>
                          {Boolean(pay.refundedAmountPaisa && pay.refundedAmountPaisa > 0) && (
                            <span className="text-[9px] px-1.5 py-0.2 rounded font-sans font-bold bg-amber-50 text-amber-700 border border-amber-200">
                              Refunded {formatPKR(pay.refundedAmountPaisa || 0)}
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          {formatDisplayDate(pay.paymentDate)} • {pay.method.replace(/_/g, ' ')}
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="font-mono font-bold text-slate-900">
                          {formatPKR(pay.amountPaisa)}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {pay.isAdvanceDeposit ? 'Khata Advance Deposit' : 'Invoice Allocation'}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-white transition-colors cursor-pointer"
            >
              Close Drawer
            </button>
            <button
              type="button"
              onClick={() => navigate(`/billing/invoices?search=${encodeURIComponent(clientItem.tenantName)}`)}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5"
            >
              <span>View All Invoices</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Credit Note Modal */}
      {creditNoteInvoice && (
        <ApplyCreditNoteModal
          invoice={creditNoteInvoice}
          isOpen={Boolean(creditNoteInvoice)}
          onClose={() => setCreditNoteInvoice(null)}
        />
      )}
    </div>
  );
}
