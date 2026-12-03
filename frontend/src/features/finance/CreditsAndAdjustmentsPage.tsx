/**
 * SalonSys SaaS Platform Portal — Credits & Financial Adjustments Page
 * 
 * Central registry and control center for managing non-destructive financial adjustments:
 * - Commercial Credit Notes (Contra-Revenue reductions against Accounts Receivable)
 * - Actual Cash Refunds (Asset account disbursement against cleared payments or customer advances)
 * - Payment Reversals (Dishonored cheques, gateway chargebacks, and erroneous entries)
 * 
 * Invariants:
 * 1. Double-Entry Integrity: Adjustments post strictly balanced opposing entries to General Ledger.
 * 2. Non-Destructive Audit: Reversals and credits preserve original transactions and append adjustments.
 * 3. Supervisor Authorization: Mandatory justification and authorized approver for all adjustments.
 */

import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePlatformStore } from '../../store/PlatformStore';
import { selectTotalRefundsPaisa } from '../../domain/selectors';
import {
  formatPKR,
  addPaisa,
} from '../../domain/calculations/money';
import { formatDisplayDate } from '../../domain/calculations/dates';
import { ApplyCreditNoteModal } from '../billing/components/ApplyCreditNoteModal';
import { IssueRefundModal } from '../billing/components/IssueRefundModal';
import { ReversePaymentModal } from '../billing/components/ReversePaymentModal';
import {
  Invoice,
  Payment,
  CreditNote,
  RefundRecord,
  Tenant,
} from '../../domain/types';
import {
  Scale,
  Receipt,
  RotateCcw,
  BadgeDollarSign,
  Search,
  Filter,
  Plus,
  ArrowRight,
  ShieldAlert,
  ShieldCheck,
  Building2,
  Calendar,
  ExternalLink,
  ChevronRight,
  FileText,
  AlertTriangle,
  CheckCircle2,
  X,
  Eye,
  ArrowUpRight,
  ArrowDownLeft,
} from 'lucide-react';

export type AdjustmentType = 'CREDIT_NOTE' | 'REFUND' | 'REVERSAL';

export interface UnifiedAdjustmentItem {
  id: string;
  referenceNumber: string;
  type: AdjustmentType;
  date: string;
  tenantId: string;
  tenantName: string;
  amountPaisa: number;
  reason: string;
  actor: string;
  targetReference: string;
  targetEntityId: string;
  opposingAccount: string;
  rawInvoice?: Invoice;
  rawPayment?: Payment;
  rawRefund?: RefundRecord;
  rawCreditNote?: CreditNote;
}

export const CreditsAndAdjustmentsPage: React.FC = () => {
  const navigate = useNavigate();
  const { state } = usePlatformStore();
  const currentDate = state.simulationSettings?.currentDate || '2026-11-02';

  // Filters & Tabs
  const [activeTab, setActiveTab] = useState<'ALL' | AdjustmentType>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedTenantFilter, setSelectedTenantFilter] = useState<string>('ALL');

  // Modals state
  const [creditNoteModalOpen, setCreditNoteModalOpen] = useState(false);
  const [selectedCreditInvoice, setSelectedCreditInvoice] = useState<Invoice | null>(null);

  const [refundModalOpen, setRefundModalOpen] = useState(false);
  const [selectedRefundPayment, setSelectedRefundPayment] = useState<Payment | null>(null);
  const [selectedRefundInvoice, setSelectedRefundInvoice] = useState<Invoice | null>(null);

  const [reversalModalOpen, setReversalModalOpen] = useState(false);
  const [selectedReversalPayment, setSelectedReversalPayment] = useState<Payment | null>(null);

  // Quick picker modal state when opening an action without a preselected row
  const [pickerModalType, setPickerModalType] = useState<AdjustmentType | null>(null);

  // Detail Drawer
  const [detailItem, setDetailItem] = useState<UnifiedAdjustmentItem | null>(null);

  // 1. Compile Credit Notes
  const creditNoteItems = useMemo<UnifiedAdjustmentItem[]>(() => {
    const list: UnifiedAdjustmentItem[] = [];
    for (const inv of state.invoices || []) {
      for (const cn of inv.creditNotes || []) {
        const tenant = state.tenants.find((t) => t.id === cn.tenantId);
        list.push({
          id: cn.id,
          referenceNumber: cn.creditNoteNumber || `CN-${cn.id.slice(0, 8)}`,
          type: 'CREDIT_NOTE',
          date: cn.issuedAt ? cn.issuedAt.split('T')[0] : currentDate,
          tenantId: cn.tenantId,
          tenantName: tenant?.name || 'Unknown Salon',
          amountPaisa: cn.amountPaisa,
          reason: cn.reason,
          actor: cn.issuedBy || 'Super Administrator',
          targetReference: inv.invoiceNumber,
          targetEntityId: inv.id,
          opposingAccount: '4010 Subscription Revenue / 1100 Accounts Receivable',
          rawInvoice: inv,
          rawCreditNote: cn,
        });
      }
    }
    return list;
  }, [state.invoices, state.tenants, currentDate]);

  // 2. Compile Refunds
  const refundItems = useMemo<UnifiedAdjustmentItem[]>(() => {
    return (state.refunds || []).map((r) => {
      const tenant = state.tenants.find((t) => t.id === r.tenantId);
      const acc = state.accounts.find((a) => a.id === r.accountId);
      let targetRef = 'Client Account';
      let rawInv: Invoice | undefined;
      let rawPay: Payment | undefined;

      if (r.invoiceId) {
        rawInv = state.invoices.find((i) => i.id === r.invoiceId);
        if (rawInv) targetRef = `Invoice ${rawInv.invoiceNumber}`;
      } else if (r.paymentId) {
        rawPay = state.payments.find((p) => p.id === r.paymentId);
        if (rawPay) targetRef = `Payment ${rawPay.referenceNumber}`;
      }

      return {
        id: r.id,
        referenceNumber: r.refundNumber || `REF-${r.id.slice(0, 8)}`,
        type: 'REFUND',
        date: r.refundDate || (r.createdAt ? r.createdAt.split('T')[0] : currentDate),
        tenantId: r.tenantId,
        tenantName: tenant?.name || 'Unknown Salon',
        amountPaisa: r.amountPaisa,
        reason: r.reason,
        actor: r.actor || 'Super Administrator',
        targetReference: targetRef,
        targetEntityId: r.invoiceId || r.paymentId || r.tenantId,
        opposingAccount: acc ? `${acc.name} (${acc.type})` : 'Disbursed Asset Account',
        rawInvoice: rawInv,
        rawPayment: rawPay,
        rawRefund: r,
      };
    });
  }, [state.refunds, state.tenants, state.accounts, state.invoices, state.payments, currentDate]);

  // 3. Compile Reversals
  const reversalItems = useMemo<UnifiedAdjustmentItem[]>(() => {
    const list: UnifiedAdjustmentItem[] = [];
    for (const pay of state.payments || []) {
      if (pay.status === 'REVERSED' || pay.reversedAt) {
        const tenant = state.tenants.find((t) => t.id === pay.tenantId);
        const acc = state.accounts.find((a) => a.id === pay.accountId);
        list.push({
          id: `rev-${pay.id}`,
          referenceNumber: `REV-${pay.referenceNumber}`,
          type: 'REVERSAL',
          date: pay.reversedAt ? pay.reversedAt.split('T')[0] : (pay.createdAt ? pay.createdAt.split('T')[0] : currentDate),
          tenantId: pay.tenantId,
          tenantName: tenant?.name || 'Unknown Salon',
          amountPaisa: pay.amountPaisa,
          reason: pay.reversalReason || 'Payment reversed / cancelled',
          actor: pay.reversedBy || 'Super Administrator',
          targetReference: `Payment ${pay.referenceNumber}`,
          targetEntityId: pay.id,
          opposingAccount: acc ? `${acc.name} (${acc.type})` : 'Source Asset Account',
          rawPayment: pay,
        });
      }
    }
    return list;
  }, [state.payments, state.tenants, state.accounts, currentDate]);

  // Unified items sorted descending by date
  const allAdjustments = useMemo<UnifiedAdjustmentItem[]>(() => {
    return [...creditNoteItems, ...refundItems, ...reversalItems].sort((a, b) => {
      return b.date.localeCompare(a.date);
    });
  }, [creditNoteItems, refundItems, reversalItems]);

  // KPI Totals
  const totalCreditNotesPaisa = useMemo(() => {
    return creditNoteItems.reduce((sum, item) => sum + item.amountPaisa, 0);
  }, [creditNoteItems]);

  const totalRefundsPaisa = useMemo(() => {
    return refundItems.reduce((sum, item) => sum + item.amountPaisa, 0);
  }, [refundItems]);

  const totalReversalsPaisa = useMemo(() => {
    return reversalItems.reduce((sum, item) => sum + item.amountPaisa, 0);
  }, [reversalItems]);

  const netAdjustmentsTotalPaisa = useMemo(() => {
    return totalCreditNotesPaisa + totalRefundsPaisa + totalReversalsPaisa;
  }, [totalCreditNotesPaisa, totalRefundsPaisa, totalReversalsPaisa]);

  // Filtered Items
  const filteredAdjustments = useMemo(() => {
    return allAdjustments.filter((item) => {
      // Tab filter
      if (activeTab !== 'ALL' && item.type !== activeTab) {
        return false;
      }

      // Tenant filter
      if (selectedTenantFilter !== 'ALL' && item.tenantId !== selectedTenantFilter) {
        return false;
      }

      // Text search
      if (searchTerm.trim()) {
        const query = searchTerm.toLowerCase();
        const matchRef = item.referenceNumber.toLowerCase().includes(query);
        const matchTenant = item.tenantName.toLowerCase().includes(query);
        const matchReason = item.reason.toLowerCase().includes(query);
        const matchActor = item.actor.toLowerCase().includes(query);
        const matchTarget = item.targetReference.toLowerCase().includes(query);
        if (!matchRef && !matchTenant && !matchReason && !matchActor && !matchTarget) {
          return false;
        }
      }

      return true;
    });
  }, [allAdjustments, activeTab, selectedTenantFilter, searchTerm]);

  // Eligible invoices for credit notes (has outstanding balance)
  const creditableInvoices = useMemo(() => {
    return (state.invoices || []).filter(
      (inv) => inv.status !== 'PAID' && inv.status !== 'VOIDED' && inv.outstandingPaisa > 0
    );
  }, [state.invoices]);

  // Eligible payments for reversal (cleared and not yet reversed)
  const reversiblePayments = useMemo(() => {
    return (state.payments || []).filter(
      (pay) => pay.status === 'CLEARED' && !pay.reversedAt
    );
  }, [state.payments]);

  // Open appropriate modal with selected target
  const handleOpenAdjustmentForInvoice = (inv: Invoice) => {
    setSelectedCreditInvoice(inv);
    setCreditNoteModalOpen(true);
    setPickerModalType(null);
  };

  const handleOpenRefundForPayment = (pay: Payment) => {
    setSelectedRefundPayment(pay);
    setSelectedRefundInvoice(null);
    setRefundModalOpen(true);
    setPickerModalType(null);
  };

  const handleOpenReversalForPayment = (pay: Payment) => {
    setSelectedReversalPayment(pay);
    setReversalModalOpen(true);
    setPickerModalType(null);
  };

  return (
    <div className="space-y-6 max-w-full">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Credits & Financial Adjustments</h1>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-pink-100 text-[#B82E69]">
              Audit Verifiable
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Issue credit notes, commercial fee waivers, cash refunds, and payment reversals with strict double-entry ledger attribution.
          </p>
        </div>

        {/* Global Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => {
              if (creditableInvoices.length > 0) {
                setSelectedCreditInvoice(creditableInvoices[0]);
                setCreditNoteModalOpen(true);
              } else {
                setPickerModalType('CREDIT_NOTE');
              }
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-pink-50 hover:bg-pink-100 text-[#B82E69] border border-pink-200 transition-colors shadow-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Apply Credit Note</span>
          </button>

          <button
            onClick={() => {
              setSelectedRefundPayment(null);
              setSelectedRefundInvoice(null);
              setRefundModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 transition-colors shadow-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Issue Cash Refund</span>
          </button>

          <button
            onClick={() => {
              if (reversiblePayments.length > 0) {
                setSelectedReversalPayment(reversiblePayments[0]);
                setReversalModalOpen(true);
              } else {
                setPickerModalType('REVERSAL');
              }
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-slate-900 hover:bg-slate-800 text-white transition-colors shadow-xs"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reverse Payment</span>
          </button>
        </div>
      </div>

      {/* 4 Rose Velvet KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-sm hover:border-pink-200 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Total Credit Notes</span>
            <div className="w-8 h-8 rounded-lg bg-pink-50 flex items-center justify-center text-[#B82E69]">
              <Receipt className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900 tabular-nums">
              {formatPKR(totalCreditNotesPaisa)}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">{creditNoteItems.length} credit notes issued</p>
        </div>

        <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-sm hover:border-pink-200 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Cash Refunds Disbursed</span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 flex items-center justify-center text-amber-600">
              <ArrowDownLeft className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-amber-700 tabular-nums">
              {formatPKR(totalRefundsPaisa)}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">{refundItems.length} cash refunds logged</p>
        </div>

        <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-sm hover:border-pink-200 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Payment Reversals</span>
            <div className="w-8 h-8 rounded-lg bg-rose-50 flex items-center justify-center text-rose-600">
              <RotateCcw className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-rose-700 tabular-nums">
              {formatPKR(totalReversalsPaisa)}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">{reversalItems.length} cancelled transactions</p>
        </div>

        <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-sm hover:border-pink-200 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Gross Adjustment Impact</span>
            <div className="w-8 h-8 rounded-lg bg-purple-50 flex items-center justify-center text-purple-600">
              <Scale className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-purple-700 tabular-nums">
              {formatPKR(netAdjustmentsTotalPaisa)}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">{allAdjustments.length} total adjustment events</p>
        </div>
      </div>

      {/* Accounting Invariant Notice */}
      <div className="p-4 rounded-xl bg-gradient-to-r from-pink-50/70 via-purple-50/40 to-slate-50 border border-pink-100 flex flex-col md:flex-row items-start md:items-center justify-between gap-3 text-xs">
        <div className="flex items-start gap-3">
          <div className="w-8 h-8 rounded-lg bg-[#B82E69]/10 text-[#B82E69] flex items-center justify-center flex-shrink-0 mt-0.5">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div>
            <h4 className="font-semibold text-slate-900">Double-Entry Ledger Integrity Rules</h4>
            <p className="text-slate-600 mt-0.5">
              Credit notes debit <strong>Contra-Revenue (4010)</strong> and credit <strong>Accounts Receivable (1100)</strong>. Cash refunds reduce bank balances and reverse advances.
              Reversals mark receipts cancelled without altering historical journal timestamps.
            </p>
          </div>
        </div>
        <div className="font-semibold text-[#B82E69] bg-white px-3 py-1.5 rounded-lg border border-pink-200 shadow-xs whitespace-nowrap self-end md:self-auto tabular-nums">
          Zero-Variance Posting Guaranteed
        </div>
      </div>

      {/* Tabs & Filter Toolbar */}
      <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-sm space-y-3">
        <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          {/* Search */}
          <div className="relative flex-1 min-w-[240px]">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search reference #, salon name, justification, or approver..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-sm rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#B82E69]/20 focus:border-[#B82E69] transition-all bg-slate-50/50"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs"
              >
                Clear
              </button>
            )}
          </div>

          {/* Salon Filter */}
          <div className="flex items-center gap-2">
            <select
              value={selectedTenantFilter}
              onChange={(e) => setSelectedTenantFilter(e.target.value)}
              className="px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#B82E69]/20 focus:border-[#B82E69]"
            >
              <option value="ALL">All Salons</option>
              {state.tenants.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Tab Buttons */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 text-xs">
          <span className="text-slate-400 font-medium">Category:</span>
          <button
            onClick={() => setActiveTab('ALL')}
            className={`px-3 py-1 rounded-full font-medium transition-colors ${
              activeTab === 'ALL' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            All Adjustments ({allAdjustments.length})
          </button>
          <button
            onClick={() => setActiveTab('CREDIT_NOTE')}
            className={`px-3 py-1 rounded-full font-medium transition-colors ${
              activeTab === 'CREDIT_NOTE' ? 'bg-pink-600 text-white' : 'bg-pink-50 text-pink-700 hover:bg-pink-100'
            }`}
          >
            Credit Notes ({creditNoteItems.length})
          </button>
          <button
            onClick={() => setActiveTab('REFUND')}
            className={`px-3 py-1 rounded-full font-medium transition-colors ${
              activeTab === 'REFUND' ? 'bg-amber-600 text-white' : 'bg-amber-50 text-amber-700 hover:bg-amber-100'
            }`}
          >
            Cash Refunds ({refundItems.length})
          </button>
          <button
            onClick={() => setActiveTab('REVERSAL')}
            className={`px-3 py-1 rounded-full font-medium transition-colors ${
              activeTab === 'REVERSAL' ? 'bg-rose-600 text-white' : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
            }`}
          >
            Payment Reversals ({reversalItems.length})
          </button>
        </div>
      </div>

      {/* Unified Adjustments Ledger Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="responsive-table-container">
          <table className="platform-records">
            <thead>
              <tr>
                <th className="w-12 text-center">#</th>
                <th>Date</th>
                <th>Reference #</th>
                <th>Type</th>
                <th>Salon Client</th>
                <th>Target Reference</th>
                <th>Authorized Approver</th>
                <th>Reason / Justification</th>
                <th className="text-right">Adjustment Amount</th>
                <th className="text-center w-24">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredAdjustments.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center">
                      <Scale className="w-8 h-8 text-slate-300 mb-2" />
                      <p className="font-medium text-slate-600">No financial adjustments found matching the criteria.</p>
                      <p className="text-xs text-slate-400 mt-1">Use the action buttons above to record a credit note, refund, or reversal.</p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredAdjustments.map((item, idx) => (
                  <tr key={item.id}>
                    <td className="text-center text-xs text-slate-400 tabular-nums">{idx + 1}</td>
                    <td className="text-xs text-slate-700 tabular-nums whitespace-nowrap">
                      {formatDisplayDate(item.date)}
                    </td>
                    <td>
                      <span className="font-semibold text-xs text-slate-900 font-mono">
                        {item.referenceNumber}
                      </span>
                    </td>
                    <td>
                      {item.type === 'CREDIT_NOTE' ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-pink-100 text-[#B82E69]">
                          Credit Note
                        </span>
                      ) : item.type === 'REFUND' ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800">
                          Cash Refund
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-100 text-rose-800">
                          Reversal
                        </span>
                      )}
                    </td>
                    <td>
                      <div className="font-semibold text-xs text-slate-900">{item.tenantName}</div>
                    </td>
                    <td>
                      <span className="text-xs text-slate-600 font-medium">{item.targetReference}</span>
                    </td>
                    <td>
                      <span className="text-xs text-slate-700">{item.actor}</span>
                    </td>
                    <td>
                      <div className="text-xs text-slate-600 max-w-xs truncate" title={item.reason}>
                        {item.reason}
                      </div>
                    </td>
                    <td className="text-right">
                      <div className="text-xs font-bold text-slate-900 tabular-nums">
                        {formatPKR(item.amountPaisa)}
                      </div>
                    </td>
                    <td>
                      <div className="flex items-center justify-center gap-1">
                        <button
                          onClick={() => setDetailItem(item)}
                          className="p-1.5 rounded-md hover:bg-pink-50 text-slate-600 hover:text-[#B82E69] transition-colors"
                          title="View Full Adjustment Details"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Table Footer */}
        <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500 gap-2">
          <div>
            Showing <span className="font-semibold text-slate-700 tabular-nums">{filteredAdjustments.length}</span> of{' '}
            <span className="font-semibold text-slate-700 tabular-nums">{allAdjustments.length}</span> total adjustments
          </div>
          <div className="text-xs text-slate-700 font-medium">
            Sum: <strong className="text-slate-900 tabular-nums">{formatPKR(filteredAdjustments.reduce((s, i) => s + i.amountPaisa, 0))}</strong>
          </div>
        </div>
      </div>

      {/* Adjustment Detail Drawer / Modal */}
      {detailItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <Scale className="w-5 h-5 text-[#B82E69]" />
                <h3 className="text-base font-bold text-slate-900">
                  Adjustment Details — {detailItem.referenceNumber}
                </h3>
              </div>
              <button onClick={() => setDetailItem(null)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <span className="text-slate-400 font-medium">Transaction Date:</span>
                  <div className="font-semibold text-slate-800 mt-0.5 tabular-nums">
                    {formatDisplayDate(detailItem.date)}
                  </div>
                </div>
                <div>
                  <span className="text-slate-400 font-medium">Adjustment Type:</span>
                  <div className="font-semibold text-slate-800 mt-0.5">{detailItem.type}</div>
                </div>
                <div>
                  <span className="text-slate-400 font-medium">Client / Salon:</span>
                  <div className="font-semibold text-slate-800 mt-0.5">{detailItem.tenantName}</div>
                </div>
                <div>
                  <span className="text-slate-400 font-medium">Target Reference:</span>
                  <div className="font-semibold text-slate-800 mt-0.5">{detailItem.targetReference}</div>
                </div>
                <div>
                  <span className="text-slate-400 font-medium">Authorized Approver:</span>
                  <div className="font-semibold text-slate-800 mt-0.5">{detailItem.actor}</div>
                </div>
                <div>
                  <span className="text-slate-400 font-medium">Adjustment Amount:</span>
                  <div className="font-bold text-[#B82E69] text-sm mt-0.5 tabular-nums">
                    {formatPKR(detailItem.amountPaisa)}
                  </div>
                </div>
              </div>

              <div>
                <span className="text-slate-400 font-medium">Opposing Ledger Account / Impact:</span>
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 font-mono text-[11px] text-slate-700 mt-1">
                  {detailItem.opposingAccount}
                </div>
              </div>

              <div>
                <span className="text-slate-400 font-medium">Business Justification / Reason:</span>
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-800 mt-1 font-normal">
                  {detailItem.reason}
                </div>
              </div>
            </div>

            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                onClick={() => setDetailItem(null)}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-colors"
              >
                Close Details
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Picker Modal when user clicks an action without a selected item */}
      {pickerModalType && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <h3 className="text-base font-bold text-slate-900">
                {pickerModalType === 'CREDIT_NOTE' ? 'Select Invoice to Apply Credit' : 'Select Payment to Reverse'}
              </h3>
              <button onClick={() => setPickerModalType(null)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 max-h-[60vh] overflow-y-auto space-y-2">
              {pickerModalType === 'CREDIT_NOTE' ? (
                creditableInvoices.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center">No outstanding invoices eligible for credit notes.</p>
                ) : (
                  creditableInvoices.map((inv) => (
                    <div
                      key={inv.id}
                      onClick={() => handleOpenAdjustmentForInvoice(inv)}
                      className="p-3 rounded-lg border border-slate-200 hover:border-pink-300 hover:bg-pink-50/40 cursor-pointer transition-all flex items-center justify-between"
                    >
                      <div>
                        <div className="font-semibold text-xs text-slate-900">{inv.invoiceNumber}</div>
                        <div className="text-[11px] text-slate-500">
                          Due: {formatDisplayDate(inv.dueDate)} • {inv.status}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold text-xs text-rose-600 tabular-nums">
                          {formatPKR(inv.outstandingPaisa)}
                        </div>
                        <span className="text-[10px] text-slate-400">Outstanding</span>
                      </div>
                    </div>
                  ))
                )
              ) : reversiblePayments.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">No cleared payments available to reverse.</p>
              ) : (
                reversiblePayments.map((pay) => (
                  <div
                    key={pay.id}
                    onClick={() => handleOpenReversalForPayment(pay)}
                    className="p-3 rounded-lg border border-slate-200 hover:border-rose-300 hover:bg-rose-50/40 cursor-pointer transition-all flex items-center justify-between"
                  >
                    <div>
                      <div className="font-semibold text-xs text-slate-900">{pay.referenceNumber}</div>
                      <div className="text-[11px] text-slate-500">
                        {formatDisplayDate(pay.paymentDate)} • {pay.method}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-xs text-slate-900 tabular-nums">
                        {formatPKR(pay.amountPaisa)}
                      </div>
                      <span className="text-[10px] text-emerald-600 font-medium">Cleared</span>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                onClick={() => setPickerModalType(null)}
                className="px-3.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Credit Note Modal */}
      {creditNoteModalOpen && selectedCreditInvoice && (
        <ApplyCreditNoteModal
          invoice={selectedCreditInvoice}
          isOpen={creditNoteModalOpen}
          onClose={() => {
            setCreditNoteModalOpen(false);
            setSelectedCreditInvoice(null);
          }}
          onSuccess={() => {
            setCreditNoteModalOpen(false);
            setSelectedCreditInvoice(null);
          }}
        />
      )}

      {/* Refund Modal */}
      {refundModalOpen && (
        <IssueRefundModal
          isOpen={refundModalOpen}
          invoice={selectedRefundInvoice}
          payment={selectedRefundPayment}
          onClose={() => {
            setRefundModalOpen(false);
            setSelectedRefundPayment(null);
            setSelectedRefundInvoice(null);
          }}
          onSuccess={() => {
            setRefundModalOpen(false);
            setSelectedRefundPayment(null);
            setSelectedRefundInvoice(null);
          }}
        />
      )}

      {/* Reversal Modal */}
      {reversalModalOpen && selectedReversalPayment && (
        <ReversePaymentModal
          payment={selectedReversalPayment}
          isOpen={reversalModalOpen}
          onClose={() => {
            setReversalModalOpen(false);
            setSelectedReversalPayment(null);
          }}
          onSuccess={() => {
            setReversalModalOpen(false);
            setSelectedReversalPayment(null);
          }}
        />
      )}
    </div>
  );
};
