/**
 * SalonSys SaaS Platform Portal — Accounts Receivable & Outstanding Management
 * 
 * Replaces route placeholder at /billing/receivables with full functional Receivables Center:
 * - 4 Rose Velvet KPI cards: Total Outstanding, Overdue Amount, Current Receivables, Collection Rate
 * - Interactive Aging Schedule (Current, 1–30, 31–60, 61–90, 90+ days past due) based on simulation date
 * - Dual-view modes: By Client (Salon Portfolio Dues) & By Invoice (Detailed Schedule)
 * - Multi-filters: Search, Aging Buckets, Status, Plan, and Date Range
 * - Deep Client Dues Drawer and seamless integration with Invoice Details and Receive Payment modals
 */

import React, { useState, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Building2,
  Calendar,
  X,
  RotateCcw,
  Layers,
  Sparkles,
  DollarSign,
  Download,
  ChevronRight,
  ExternalLink,
  CreditCard,
  Wallet,
  Receipt,
  Eye,
  ArrowRight,
  ShieldAlert,
  FileSpreadsheet,
} from 'lucide-react';
import { usePlatformStore } from '../../store/PlatformStore';
import {
  selectTotalInvoicedPaisa,
  selectClearedCollectionsPaisa,
  selectOutstandingReceivablesPaisa,
  selectOverdueReceivablesPaisa,
  isInvoiceOverdue,
} from '../../domain/selectors';
import { formatPKR, subtractPaisa, addPaisa } from '../../domain/calculations/money';
import { formatDisplayDate, isDateBefore } from '../../domain/calculations/dates';
import {
  calculateReceivablesAgingSummary,
  calculateClientReceivables,
  getInvoiceAgingBucket,
  getInvoiceDaysOverdue,
  AgingBucketKey,
  AGING_BUCKET_CONFIGS,
  ClientReceivablesItem,
} from '../../domain/calculations/receivablesAging';
import { Invoice } from '../../domain/types';
import { ClientDuesDetailDrawer } from './components/ClientDuesDetailDrawer';
import { InvoiceDetailDrawer } from './components/InvoiceDetailDrawer';
import { ReceivePaymentModal } from './components/ReceivePaymentModal';
import { ApplyCreditNoteModal } from './components/ApplyCreditNoteModal';

type ViewMode = 'BY_CLIENT' | 'BY_INVOICE';
type ClientSortField = 'tenantName' | 'totalOutstandingPaisa' | 'totalOverduePaisa' | 'openInvoicesCount';
type InvoiceSortField = 'dueDate' | 'outstandingPaisa' | 'totalPaisa' | 'invoiceNumber';
type SortDirection = 'asc' | 'desc';

export interface ReceivablesManagementPageProps {
  isEmbedded?: boolean;
}

export function ReceivablesManagementPage({ isEmbedded = false }: ReceivablesManagementPageProps = {}) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { state } = usePlatformStore();
  const currentDate = state.simulationSettings?.currentDate || '2026-11-02';

  // View Mode: 'BY_CLIENT' or 'BY_INVOICE'
  const [viewMode, setViewMode] = useState<ViewMode>('BY_CLIENT');

  // Search & Filters
  const [searchTerm, setSearchTerm] = useState<string>(searchParams.get('search') || '');
  const [selectedAgingBucket, setSelectedAgingBucket] = useState<AgingBucketKey | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [planFilter, setPlanFilter] = useState<string>('ALL');

  // Sorting
  const [clientSortField, setClientSortField] = useState<ClientSortField>('totalOutstandingPaisa');
  const [clientSortDir, setClientSortDir] = useState<SortDirection>('desc');
  const [invoiceSortField, setInvoiceSortField] = useState<InvoiceSortField>('dueDate');
  const [invoiceSortDir, setInvoiceSortDir] = useState<SortDirection>('asc');

  // Drawers and Modals
  const [selectedClientItem, setSelectedClientItem] = useState<ClientReceivablesItem | null>(null);
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [isReceivePaymentOpen, setIsReceivePaymentOpen] = useState<boolean>(false);
  const [paymentPreselectedTenantId, setPaymentPreselectedTenantId] = useState<string | undefined>(undefined);
  const [paymentPreselectedInvoice, setPaymentPreselectedInvoice] = useState<Invoice | null>(null);
  const [creditNotePreselectedInvoice, setCreditNotePreselectedInvoice] = useState<Invoice | null>(null);

  // Overall Financial & Aging Calculations
  const totalInvoicedPaisa = useMemo(() => selectTotalInvoicedPaisa(state), [state]);
  const clearedCollectionsPaisa = useMemo(() => selectClearedCollectionsPaisa(state), [state]);
  const agingSummary = useMemo(
    () => calculateReceivablesAgingSummary(state.invoices, currentDate, totalInvoicedPaisa, clearedCollectionsPaisa),
    [state.invoices, currentDate, totalInvoicedPaisa, clearedCollectionsPaisa]
  );

  const clientReceivables = useMemo(
    () => calculateClientReceivables(state, currentDate),
    [state, currentDate]
  );

  // All open, valid invoices (excluding VOIDED and DRAFT)
  const openInvoices = useMemo(() => {
    return (state.invoices || []).filter(
      (inv) => inv.status !== 'VOIDED' && inv.status !== 'DRAFT' && inv.outstandingPaisa > 0
    );
  }, [state.invoices]);

  // Filtered & Sorted Clients
  const filteredClients = useMemo(() => {
    return clientReceivables.filter((client) => {
      // Must have open balance if viewing receivables, or include all if searching
      if (client.totalOutstandingPaisa <= 0 && !searchTerm) return false;

      // Search match
      if (searchTerm) {
        const term = searchTerm.toLowerCase();
        const matchesName = client.tenantName.toLowerCase().includes(term);
        const matchesSlug = client.slug.toLowerCase().includes(term);
        if (!matchesName && !matchesSlug) return false;
      }

      // Aging Bucket Filter
      if (selectedAgingBucket !== 'ALL') {
        const hasInvoiceInBucket = client.invoices.some(
          (inv) => getInvoiceAgingBucket(inv, currentDate) === selectedAgingBucket
        );
        if (!hasInvoiceInBucket) return false;
      }

      // Plan Filter
      if (planFilter !== 'ALL' && client.planCode !== planFilter) {
        return false;
      }

      // Status Filter
      if (statusFilter !== 'ALL' && client.status !== statusFilter) {
        return false;
      }

      return true;
    }).sort((a, b) => {
      let comparison = 0;
      if (clientSortField === 'tenantName') {
        comparison = a.tenantName.localeCompare(b.tenantName);
      } else if (clientSortField === 'totalOutstandingPaisa') {
        comparison = a.totalOutstandingPaisa - b.totalOutstandingPaisa;
      } else if (clientSortField === 'totalOverduePaisa') {
        comparison = a.totalOverduePaisa - b.totalOverduePaisa;
      } else if (clientSortField === 'openInvoicesCount') {
        comparison = a.openInvoicesCount - b.openInvoicesCount;
      }
      return clientSortDir === 'asc' ? comparison : -comparison;
    });
  }, [
    clientReceivables,
    searchTerm,
    selectedAgingBucket,
    planFilter,
    statusFilter,
    clientSortField,
    clientSortDir,
    currentDate,
  ]);

  // Filtered & Sorted Invoices
  const filteredInvoices = useMemo(() => {
    return openInvoices.filter((inv) => {
      const tenant = state.tenants.find((t) => t.id === inv.tenantId);
      const tenantName = (tenant?.name || '').toLowerCase();
      const invoiceNumber = inv.invoiceNumber.toLowerCase();

      // Search match
      if (searchTerm) {
        const term = searchTerm.toLowerCase();
        if (!tenantName.includes(term) && !invoiceNumber.includes(term)) {
          return false;
        }
      }

      // Aging Bucket Filter
      if (selectedAgingBucket !== 'ALL') {
        if (getInvoiceAgingBucket(inv, currentDate) !== selectedAgingBucket) {
          return false;
        }
      }

      // Status Filter
      if (statusFilter !== 'ALL') {
        const isOverdue = isInvoiceOverdue(inv, currentDate);
        if (statusFilter === 'OVERDUE' && !isOverdue) return false;
        if (statusFilter === 'PARTIALLY_PAID' && inv.status !== 'PARTIALLY_PAID') return false;
        if (statusFilter === 'ISSUED' && (inv.status !== 'ISSUED' || isOverdue)) return false;
      }

      return true;
    }).sort((a, b) => {
      let comparison = 0;
      if (invoiceSortField === 'dueDate') {
        comparison = a.dueDate.localeCompare(b.dueDate);
      } else if (invoiceSortField === 'outstandingPaisa') {
        comparison = a.outstandingPaisa - b.outstandingPaisa;
      } else if (invoiceSortField === 'totalPaisa') {
        comparison = a.totalPaisa - b.totalPaisa;
      } else if (invoiceSortField === 'invoiceNumber') {
        comparison = a.invoiceNumber.localeCompare(b.invoiceNumber);
      }
      return invoiceSortDir === 'asc' ? comparison : -comparison;
    });
  }, [
    openInvoices,
    state.tenants,
    searchTerm,
    selectedAgingBucket,
    statusFilter,
    invoiceSortField,
    invoiceSortDir,
    currentDate,
  ]);

  // Reset Filters
  const handleResetFilters = () => {
    setSearchTerm('');
    setSelectedAgingBucket('ALL');
    setStatusFilter('ALL');
    setPlanFilter('ALL');
  };

  const hasActiveFilters =
    searchTerm !== '' ||
    selectedAgingBucket !== 'ALL' ||
    statusFilter !== 'ALL' ||
    planFilter !== 'ALL';

  // Quick Action Handlers
  const handleOpenReceivePayment = (tenantId: string, invoice?: Invoice) => {
    setPaymentPreselectedTenantId(tenantId);
    setPaymentPreselectedInvoice(invoice || null);
    setIsReceivePaymentOpen(true);
  };

  return (
    <div className={`w-full min-w-0 space-y-6 ${isEmbedded ? '' : 'pb-12'}`}>
      {/* 1. Header & Title Strip */}
      {!isEmbedded && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 min-w-0">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="p-2.5 rounded-2xl bg-gradient-to-br from-[#9D2558] to-[#70153B] text-white shadow-lg shadow-[#9D2558]/20 shrink-0">
                <AlertCircle className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h1 className="text-2xl font-bold tracking-tight text-slate-900 truncate">
                  Accounts Receivable &amp; Aging Schedule
                </h1>
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  Aging analysis, salon portfolio dues, outstanding invoices, and collection enforcement.
                </p>
              </div>
            </div>
          </div>

          {/* Top Action Bar & Date Indicator */}
          <div className="flex items-center gap-3 shrink-0">
            <div className="px-3.5 py-1.5 rounded-xl bg-white border border-slate-200/80 shadow-xs flex items-center gap-2 text-xs text-slate-600 font-medium">
              <Calendar className="w-3.5 h-3.5 text-[#9D2558]" />
              <span>As of:</span>
              <span className="font-mono font-bold text-slate-900">
                {formatDisplayDate(currentDate)}
              </span>
            </div>

            <button
              type="button"
              onClick={() => handleOpenReceivePayment('')}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#9D2558] to-[#801D48] text-white text-xs font-bold shadow-md shadow-[#9D2558]/20 hover:opacity-95 transition-all flex items-center gap-2 cursor-pointer"
            >
              <CreditCard className="w-4 h-4" />
              <span>Receive Payment</span>
            </button>
          </div>
        </div>
      )}

      {/* 2. Signature Rose Velvet KPI Cards Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* KPI 1: Total Outstanding */}
        <div className="relative overflow-hidden rounded-2xl p-4 sm:p-5 bg-gradient-to-br from-[#851C47] via-[#6F1339] to-[#450821] text-white shadow-lg border border-white/10 min-w-0">
          <div className="flex items-center justify-between text-xs font-medium text-pink-200">
            <span className="truncate">Total Outstanding Receivables</span>
            <AlertCircle className="w-4 h-4 text-pink-300 shrink-0" />
          </div>
          <div className="text-xl sm:text-2xl font-bold font-sans tracking-tight tabular-nums mt-1 text-white truncate">
            {formatPKR(agingSummary.totalOutstandingPaisa)}
          </div>
          <div className="text-[11px] text-pink-200/80 mt-1 flex items-center justify-between min-w-0">
            <span className="truncate">{agingSummary.totalInvoicesCount} open invoice balance(s)</span>
            <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-white/10 shrink-0 ml-1">UNPAID DUE</span>
          </div>
          <div className="absolute -right-3 -bottom-3 w-24 h-24 text-white/5 pointer-events-none">
            <DollarSign className="w-full h-full" />
          </div>
        </div>

        {/* KPI 2: Overdue Receivables */}
        <div className="relative overflow-hidden rounded-2xl p-4 sm:p-5 bg-gradient-to-br from-[#9D2558] via-[#851C47] to-[#550C2C] text-white shadow-lg border border-white/10 min-w-0">
          <div className="flex items-center justify-between text-xs font-medium text-pink-200">
            <span className="truncate">Overdue Amount (Past Due)</span>
            <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
          </div>
          <div className="text-xl sm:text-2xl font-bold font-sans tracking-tight tabular-nums mt-1 text-amber-200 truncate">
            {formatPKR(agingSummary.totalOverduePaisa)}
          </div>
          <div className="text-[11px] text-pink-200/80 mt-1 flex items-center justify-between min-w-0">
            <span className="truncate">Past due date as of {formatDisplayDate(currentDate)}</span>
            <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-amber-400/20 text-amber-200 font-bold shrink-0 ml-1">
              {agingSummary.totalInvoicesCount - agingSummary.currentCount} OVERDUE
            </span>
          </div>
          <div className="absolute -right-3 -bottom-3 w-24 h-24 text-white/5 pointer-events-none">
            <AlertTriangle className="w-full h-full" />
          </div>
        </div>

        {/* KPI 3: Current Receivables */}
        <div className="relative overflow-hidden rounded-2xl p-4 sm:p-5 bg-white/75 backdrop-blur-2xl border border-white/90 shadow-sm min-w-0">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider">
            <span className="truncate">Current (Not Yet Due)</span>
            <Clock className="w-4 h-4 text-emerald-600 shrink-0" />
          </div>
          <div className="text-xl sm:text-2xl font-bold font-sans tracking-tight tabular-nums text-emerald-700 mt-1 truncate">
            {formatPKR(agingSummary.currentPaisa)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 flex items-center justify-between min-w-0">
            <span className="truncate">{agingSummary.currentCount} invoice(s) within terms</span>
            <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-emerald-50 text-emerald-700 font-bold border border-emerald-200 shrink-0 ml-1">
              CURRENT
            </span>
          </div>
        </div>

        {/* KPI 4: Cash Collection & Invoice Settlement Rate */}
        <div className="relative overflow-hidden rounded-2xl p-4 sm:p-5 bg-white/75 backdrop-blur-2xl border border-white/90 shadow-sm min-w-0">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider">
            <span className="truncate">Cash Collection Rate</span>
            <CheckCircle2 className="w-4 h-4 text-[#9D2558] shrink-0" />
          </div>
          <div className="text-xl sm:text-2xl font-bold font-sans tracking-tight tabular-nums text-[#9D2558] mt-1 truncate">
            {agingSummary.cashCollectionRatePercent.toFixed(1)}%
          </div>
          <div className="text-[11px] text-slate-500 mt-1 flex items-center justify-between min-w-0">
            <span className="truncate" title={`Settlement Rate: ${agingSummary.invoiceSettlementRatePercent.toFixed(1)}% (Cash + Credits)`}>
              Settled: {agingSummary.invoiceSettlementRatePercent.toFixed(1)}% • Cash: {formatPKR(clearedCollectionsPaisa)}
            </span>
            <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-[#9D2558]/10 text-[#9D2558] font-bold shrink-0 ml-1">
              REVENUE
            </span>
          </div>
        </div>
      </div>

      {/* 3. Interactive Aging Schedule Visual Strip & Buckets */}
      <div className="p-6 rounded-3xl bg-white/80 backdrop-blur-xl border border-white shadow-sm space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#9D2558]" />
            <span>Receivables Aging Distribution</span>
          </h2>
          <p className="text-[11px] text-slate-500">
            Categorized by calendar days elapsed beyond invoice payment due date.
          </p>
        </div>
        <div className="text-xs font-mono font-bold text-slate-700">
          Total Pipeline: {formatPKR(agingSummary.totalOutstandingPaisa)}
        </div>
      </div>

  {/* Visual Multi-Segment Bar */ }
  <div className="h-3 w-full bg-slate-100 rounded-full overflow-hidden flex shadow-inner">
    {agingSummary.totalOutstandingPaisa > 0 ? (
      <>
        {agingSummary.currentPaisa > 0 && (
          <div
            style={{ width: `${(agingSummary.currentPaisa / agingSummary.totalOutstandingPaisa) * 100}%` }}
            className="bg-emerald-500 transition-all"
            title={`Current: ${formatPKR(agingSummary.currentPaisa)}`}
          />
        )}
        {agingSummary.days1To30Paisa > 0 && (
          <div
            style={{ width: `${(agingSummary.days1To30Paisa / agingSummary.totalOutstandingPaisa) * 100}%` }}
            className="bg-amber-500 transition-all"
            title={`1–30d: ${formatPKR(agingSummary.days1To30Paisa)}`}
          />
        )}
        {agingSummary.days31To60Paisa > 0 && (
          <div
            style={{ width: `${(agingSummary.days31To60Paisa / agingSummary.totalOutstandingPaisa) * 100}%` }}
            className="bg-orange-500 transition-all"
            title={`31–60d: ${formatPKR(agingSummary.days31To60Paisa)}`}
          />
        )}
        {agingSummary.days61To90Paisa > 0 && (
          <div
            style={{ width: `${(agingSummary.days61To90Paisa / agingSummary.totalOutstandingPaisa) * 100}%` }}
            className="bg-rose-500 transition-all"
            title={`61–90d: ${formatPKR(agingSummary.days61To90Paisa)}`}
          />
        )}
        {agingSummary.over90Paisa > 0 && (
          <div
            style={{ width: `${(agingSummary.over90Paisa / agingSummary.totalOutstandingPaisa) * 100}%` }}
            className="bg-[#550C2C] transition-all"
            title={`90d+: ${formatPKR(agingSummary.over90Paisa)}`}
          />
        )}
      </>
    ) : (
      <div className="w-full bg-emerald-500" />
    )}
  </div>

  {/* 5 Interactive Aging Bucket Filter Cards */ }
  <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-2.5 pt-1 min-w-0">
    {/* Current */}
    <button
      type="button"
      onClick={() => setSelectedAgingBucket(selectedAgingBucket === 'CURRENT' ? 'ALL' : 'CURRENT')}
      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${selectedAgingBucket === 'CURRENT'
          ? 'bg-emerald-50 border-emerald-400 ring-2 ring-emerald-500/20'
          : 'bg-white/60 hover:bg-white border-slate-200/80'
        }`}
    >
      <div className="flex items-center justify-between text-[10px] font-bold text-emerald-800 uppercase tracking-wider">
        <span>Current</span>
        <span className="w-2 h-2 rounded-full bg-emerald-500" />
      </div>
      <div className="text-sm font-bold tabular-nums text-slate-900 mt-1">
        {formatPKR(agingSummary.currentPaisa)}
      </div>
      <div className="text-[10px] text-slate-500 mt-0.5">
        {agingSummary.currentCount} invoice(s)
      </div>
    </button>

    {/* 1-30 Days */}
    <button
      type="button"
      onClick={() => setSelectedAgingBucket(selectedAgingBucket === '1_30' ? 'ALL' : '1_30')}
      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${selectedAgingBucket === '1_30'
          ? 'bg-amber-50 border-amber-400 ring-2 ring-amber-500/20'
          : 'bg-white/60 hover:bg-white border-slate-200/80'
        }`}
    >
      <div className="flex items-center justify-between text-[10px] font-bold text-amber-800 uppercase tracking-wider">
        <span>1–30 Days</span>
        <span className="w-2 h-2 rounded-full bg-amber-500" />
      </div>
      <div className="text-sm font-bold tabular-nums text-slate-900 mt-1">
        {formatPKR(agingSummary.days1To30Paisa)}
      </div>
      <div className="text-[10px] text-slate-500 mt-0.5">
        {agingSummary.days1To30Count} invoice(s)
      </div>
    </button>

    {/* 31-60 Days */}
    <button
      type="button"
      onClick={() => setSelectedAgingBucket(selectedAgingBucket === '31_60' ? 'ALL' : '31_60')}
      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${selectedAgingBucket === '31_60'
          ? 'bg-orange-50 border-orange-400 ring-2 ring-orange-500/20'
          : 'bg-white/60 hover:bg-white border-slate-200/80'
        }`}
    >
      <div className="flex items-center justify-between text-[10px] font-bold text-orange-800 uppercase tracking-wider">
        <span>31–60 Days</span>
        <span className="w-2 h-2 rounded-full bg-orange-500" />
      </div>
      <div className="text-sm font-bold tabular-nums text-slate-900 mt-1">
        {formatPKR(agingSummary.days31To60Paisa)}
      </div>
      <div className="text-[10px] text-slate-500 mt-0.5">
        {agingSummary.days31To60Count} invoice(s)
      </div>
    </button>

    {/* 61-90 Days */}
    <button
      type="button"
      onClick={() => setSelectedAgingBucket(selectedAgingBucket === '61_90' ? 'ALL' : '61_90')}
      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${selectedAgingBucket === '61_90'
          ? 'bg-rose-50 border-rose-400 ring-2 ring-rose-500/20'
          : 'bg-white/60 hover:bg-white border-slate-200/80'
        }`}
    >
      <div className="flex items-center justify-between text-[10px] font-bold text-rose-800 uppercase tracking-wider">
        <span>61–90 Days</span>
        <span className="w-2 h-2 rounded-full bg-rose-500" />
      </div>
      <div className="text-sm font-bold tabular-nums text-slate-900 mt-1">
        {formatPKR(agingSummary.days61To90Paisa)}
      </div>
      <div className="text-[10px] text-slate-500 mt-0.5">
        {agingSummary.days61To90Count} invoice(s)
      </div>
    </button>

    {/* 90+ Days */}
    <button
      type="button"
      onClick={() => setSelectedAgingBucket(selectedAgingBucket === 'OVER_90' ? 'ALL' : 'OVER_90')}
      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${selectedAgingBucket === 'OVER_90'
          ? 'bg-purple-50 border-purple-400 ring-2 ring-purple-500/20'
          : 'bg-white/60 hover:bg-white border-slate-200/80'
        }`}
    >
      <div className="flex items-center justify-between text-[10px] font-bold text-purple-900 uppercase tracking-wider">
        <span>90+ Days</span>
        <span className="w-2 h-2 rounded-full bg-[#550C2C]" />
      </div>
      <div className="text-sm font-bold tabular-nums text-slate-900 mt-1">
        {formatPKR(agingSummary.over90Paisa)}
      </div>
      <div className="text-[10px] text-slate-500 mt-0.5">
        {agingSummary.over90Count} invoice(s)
      </div>
          </button>
        </div>
      </div>

      {/* 4. Filter Toolbar & View Mode Switcher */}
      <div className="p-4 rounded-3xl bg-white/80 backdrop-blur-xl border border-white shadow-sm flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        {/* Left: View Mode Tabs */}
        <div className="flex items-center p-1 rounded-2xl bg-slate-100 border border-slate-200/80 self-start">
          <button
            type="button"
            onClick={() => setViewMode('BY_CLIENT')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
              viewMode === 'BY_CLIENT'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Building2 className="w-3.5 h-3.5 text-[#9D2558]" />
            <span>By Salon Client ({filteredClients.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode('BY_INVOICE')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
              viewMode === 'BY_INVOICE'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Receipt className="w-3.5 h-3.5 text-[#9D2558]" />
            <span>By Open Invoice ({filteredInvoices.length})</span>
          </button>
        </div>

        {/* Right: Search & Dropdowns */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Search Input */}
          <div className="relative min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={viewMode === 'BY_CLIENT' ? 'Search salon name or slug...' : 'Search invoice # or salon...'}
              className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/30 font-medium"
            />
          </div>

          {/* Aging Filter Dropdown */}
          <select
            value={selectedAgingBucket}
            onChange={(e) => setSelectedAgingBucket(e.target.value as AgingBucketKey | 'ALL')}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-[#9D2558]/30 cursor-pointer"
          >
            <option value="ALL">All Aging Buckets</option>
            <option value="CURRENT">Current (Not Due)</option>
            <option value="1_30">1–30 Days Past Due</option>
            <option value="31_60">31–60 Days Past Due</option>
            <option value="61_90">61–90 Days Past Due</option>
            <option value="OVER_90">90+ Days Past Due</option>
          </select>

          {/* Status Filter */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-[#9D2558]/30 cursor-pointer"
          >
            <option value="ALL">All Statuses</option>
            {viewMode === 'BY_CLIENT' ? (
              <>
                <option value="ACTIVE">Active</option>
                <option value="TRIAL">Trial</option>
                <option value="GRACE">Grace</option>
                <option value="SUSPENDED">Suspended</option>
                <option value="CANCELLED">Cancelled</option>
              </>
            ) : (
              <>
                <option value="OVERDUE">Overdue</option>
                <option value="PARTIALLY_PAID">Partially Paid</option>
                <option value="ISSUED">Issued (Current)</option>
              </>
            )}
          </select>

          {/* Plan Filter (Client View) */}
          {viewMode === 'BY_CLIENT' && (
            <select
              value={planFilter}
              onChange={(e) => setPlanFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-[#9D2558]/30 cursor-pointer"
            >
              <option value="ALL">All Plans</option>
              <option value="BASIC">Basic</option>
              <option value="STANDARD">Standard</option>
              <option value="PRO">Pro</option>
            </select>
          )}

          {/* Reset button */}
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              title="Reset all filters"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* 5. Main Content Area */}
{
  viewMode === 'BY_CLIENT' ? (
    /* ==================== CLIENT-WISE RECEIVABLES VIEW ==================== */
    <div className="bg-white/90 backdrop-blur-xl border border-white rounded-3xl shadow-sm overflow-hidden">
      {filteredClients.length === 0 ? (
        <div className="p-12 text-center text-xs text-slate-500 space-y-2">
          <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
          <div className="font-bold text-slate-800 text-sm">No Client Receivables Found</div>
          <p>No salon accounts match the selected criteria or have outstanding receivables.</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/75 text-slate-500 font-bold uppercase text-[10px] tracking-wider select-none">
                <th
                  className="py-3.5 px-4 cursor-pointer hover:text-slate-900 transition-colors"
                  onClick={() => {
                    if (clientSortField === 'tenantName') {
                      setClientSortDir(clientSortDir === 'asc' ? 'desc' : 'asc');
                    } else {
                      setClientSortField('tenantName');
                      setClientSortDir('asc');
                    }
                  }}
                >
                  <div className="flex items-center gap-1.5">
                    <span>Salon Client</span>
                    <ArrowUpDown className="w-3 h-3 text-slate-400" />
                  </div>
                </th>
                <th className="py-3.5 px-4">Plan &amp; Status</th>
                <th className="py-3.5 px-4 text-right">Invoiced</th>
                <th className="py-3.5 px-4 text-right">Collected</th>
                <th className="py-3.5 px-4 text-right">Khata Advance</th>
                <th
                  className="py-3.5 px-4 text-right cursor-pointer hover:text-slate-900 transition-colors"
                  onClick={() => {
                    if (clientSortField === 'totalOutstandingPaisa') {
                      setClientSortDir(clientSortDir === 'asc' ? 'desc' : 'asc');
                    } else {
                      setClientSortField('totalOutstandingPaisa');
                      setClientSortDir('desc');
                    }
                  }}
                >
                  <div className="flex items-center justify-end gap-1.5">
                    <span>Total Due</span>
                    <ArrowUpDown className="w-3 h-3 text-slate-400" />
                  </div>
                </th>
                <th
                  className="py-3.5 px-4 text-right cursor-pointer hover:text-slate-900 transition-colors"
                  onClick={() => {
                    if (clientSortField === 'totalOverduePaisa') {
                      setClientSortDir(clientSortDir === 'asc' ? 'desc' : 'asc');
                    } else {
                      setClientSortField('totalOverduePaisa');
                      setClientSortDir('desc');
                    }
                  }}
                >
                  <div className="flex items-center justify-end gap-1.5">
                    <span>Overdue</span>
                    <ArrowUpDown className="w-3 h-3 text-slate-400" />
                  </div>
                </th>
                <th className="py-3.5 px-4">Aging Schedule</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredClients.map((client) => {
                const agingConfig = AGING_BUCKET_CONFIGS[client.primaryAgingBucket];
                const hasOverdue = client.totalOverduePaisa > 0;

                return (
                  <tr
                    key={client.tenantId}
                    className="hover:bg-slate-50/60 transition-colors group"
                  >
                    {/* Salon Name */}
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900 flex items-center gap-1.5">
                        <span>{client.tenantName}</span>
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono">
                        {client.slug} • {client.openInvoicesCount} open invoice(s)
                      </div>
                    </td>

                    {/* Plan & Status */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-bold text-[10px] text-slate-700 bg-slate-100 px-1.5 py-0.2 rounded">
                          {client.planCode}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase ${client.status === 'ACTIVE'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : client.status === 'SUSPENDED'
                              ? 'bg-rose-50 text-rose-800 border border-rose-200'
                              : 'bg-amber-50 text-amber-800 border border-amber-200'
                          }`}>
                          {client.status}
                        </span>
                      </div>
                    </td>

                    {/* Invoiced */}
                    <td className="py-3.5 px-4 text-right text-slate-700 tabular-nums font-semibold">
                      {formatPKR(client.totalInvoicedPaisa)}
                    </td>

                    {/* Collected */}
                    <td className="py-3.5 px-4 text-right text-emerald-700 font-semibold tabular-nums">
                      {formatPKR(client.totalCollectedPaisa)}
                    </td>

                    {/* Khata Advance */}
                    <td className="py-3.5 px-4 text-right tabular-nums">
                      {client.unappliedAdvancePaisa > 0 ? (
                        <span className="text-teal-700 font-bold bg-teal-50 px-2 py-0.5 rounded-lg border border-teal-200">
                          {formatPKR(client.unappliedAdvancePaisa)}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>

                    {/* Outstanding Total Due */}
                    <td className="py-3.5 px-4 text-right font-bold text-slate-900 tabular-nums text-sm">
                      {formatPKR(client.totalOutstandingPaisa)}
                    </td>

                    {/* Overdue */}
                    <td className="py-3.5 px-4 text-right font-semibold tabular-nums">
                      {hasOverdue ? (
                        <span className="text-rose-700">
                          {formatPKR(client.totalOverduePaisa)}
                        </span>
                      ) : (
                        <span className="text-emerald-700 text-[11px]">Up to date</span>
                      )}
                    </td>

                    {/* Aging Schedule Badge */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1.5">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${agingConfig.badgeClass}`}>
                          {agingConfig.shortLabel}
                        </span>
                        {client.oldestDueDate && (
                          <span className="text-[10px] text-slate-400">
                            Oldest: {formatDisplayDate(client.oldestDueDate)}
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Actions */}
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedClientItem(client)}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
                        >
                          View Dues
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenReceivePayment(client.tenantId)}
                          className="p-1.5 rounded-lg bg-[#9D2558]/10 hover:bg-[#9D2558] text-[#9D2558] hover:text-white transition-colors cursor-pointer"
                          title="Receive Payment"
                        >
                          <CreditCard className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate(`/tenants/${client.tenantId}`)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                          title="Client Profile"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  ) : (
  /* ==================== INVOICE-WISE DETAILED SCHEDULE VIEW ==================== */
  <div className="bg-white/90 backdrop-blur-xl border border-white rounded-3xl shadow-sm overflow-hidden">
    {filteredInvoices.length === 0 ? (
      <div className="p-12 text-center text-xs text-slate-500 space-y-2">
        <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
        <div className="font-bold text-slate-800 text-sm">No Open Invoices Found</div>
        <p>No outstanding invoices match the selected aging bucket or filters.</p>
      </div>
    ) : (
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/75 text-slate-500 font-bold uppercase text-[10px] tracking-wider select-none">
              <th
                className="py-3.5 px-4 cursor-pointer hover:text-slate-900 transition-colors"
                onClick={() => {
                  if (invoiceSortField === 'invoiceNumber') {
                    setInvoiceSortDir(invoiceSortDir === 'asc' ? 'desc' : 'asc');
                  } else {
                    setInvoiceSortField('invoiceNumber');
                    setInvoiceSortDir('asc');
                  }
                }}
              >
                <div className="flex items-center gap-1.5">
                  <span>Invoice # &amp; Purpose</span>
                  <ArrowUpDown className="w-3 h-3 text-slate-400" />
                </div>
              </th>
              <th className="py-3.5 px-4">Salon Client</th>
              <th className="py-3.5 px-4">Issue Date</th>
              <th
                className="py-3.5 px-4 cursor-pointer hover:text-slate-900 transition-colors"
                onClick={() => {
                  if (invoiceSortField === 'dueDate') {
                    setInvoiceSortDir(invoiceSortDir === 'asc' ? 'desc' : 'asc');
                  } else {
                    setInvoiceSortField('dueDate');
                    setInvoiceSortDir('asc');
                  }
                }}
              >
                <div className="flex items-center gap-1.5">
                  <span>Due Date</span>
                  <ArrowUpDown className="w-3 h-3 text-slate-400" />
                </div>
              </th>
              <th className="py-3.5 px-4">Aging Classification</th>
              <th
                className="py-3.5 px-4 text-right cursor-pointer hover:text-slate-900 transition-colors"
                onClick={() => {
                  if (invoiceSortField === 'totalPaisa') {
                    setInvoiceSortDir(invoiceSortDir === 'asc' ? 'desc' : 'asc');
                  } else {
                    setInvoiceSortField('totalPaisa');
                    setInvoiceSortDir('desc');
                  }
                }}
              >
                <div className="flex items-center justify-end gap-1.5">
                  <span>Invoice Total</span>
                  <ArrowUpDown className="w-3 h-3 text-slate-400" />
                </div>
              </th>
              <th className="py-3.5 px-4 text-right">Paid Amount</th>
              <th
                className="py-3.5 px-4 text-right cursor-pointer hover:text-slate-900 transition-colors"
                onClick={() => {
                  if (invoiceSortField === 'outstandingPaisa') {
                    setInvoiceSortDir(invoiceSortDir === 'asc' ? 'desc' : 'asc');
                  } else {
                    setInvoiceSortField('outstandingPaisa');
                    setInvoiceSortDir('desc');
                  }
                }}
              >
                <div className="flex items-center justify-end gap-1.5">
                  <span>Balance Due</span>
                  <ArrowUpDown className="w-3 h-3 text-slate-400" />
                </div>
              </th>
              <th className="py-3.5 px-4">Status</th>
              <th className="py-3.5 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredInvoices.map((inv) => {
              const tenant = state.tenants.find((t) => t.id === inv.tenantId);
              const bucket = getInvoiceAgingBucket(inv, currentDate);
              const config = AGING_BUCKET_CONFIGS[bucket];
              const daysOverdue = getInvoiceDaysOverdue(inv, currentDate);
              const isOverdue = inv.dueDate < currentDate;

              return (
                <tr
                  key={inv.id}
                  className="hover:bg-slate-50/60 transition-colors group"
                >
                  {/* Invoice Number & Purpose */}
                  <td className="py-3.5 px-4">
                    <div className="font-mono font-bold text-slate-900 flex items-center gap-1.5">
                      <span>{inv.invoiceNumber}</span>
                    </div>
                    <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                      {inv.purpose.replace(/_/g, ' ')}
                    </div>
                  </td>

                  {/* Salon Client */}
                  <td className="py-3.5 px-4">
                    <button
                      type="button"
                      onClick={() => {
                        const client = clientReceivables.find((c) => c.tenantId === inv.tenantId);
                        if (client) setSelectedClientItem(client);
                      }}
                      className="font-bold text-slate-800 hover:text-[#9D2558] text-left transition-colors cursor-pointer"
                    >
                      {tenant?.name || inv.tenantId}
                    </button>
                    <div className="text-[10px] text-slate-400 font-mono">
                      {tenant?.slug}
                    </div>
                  </td>

                  {/* Issue Date */}
                  <td className="py-3.5 px-4 text-slate-600 font-medium">
                    {formatDisplayDate(inv.issueDate)}
                  </td>

                  {/* Due Date */}
                  <td className="py-3.5 px-4">
                    <span className={isOverdue ? 'text-rose-600 font-bold' : 'text-slate-800 font-medium'}>
                      {formatDisplayDate(inv.dueDate)}
                    </span>
                  </td>

                  {/* Aging Badge */}
                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-1.5">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${config.badgeClass}`}>
                        {config.shortLabel}
                      </span>
                      {daysOverdue > 0 && (
                        <span className="text-[10px] font-mono text-rose-700">
                          {daysOverdue}d overdue
                        </span>
                      )}
                    </div>
                  </td>

                  {/* Total Paisa */}
                  <td className="py-3.5 px-4 text-right text-slate-600 tabular-nums font-semibold">
                    {formatPKR(inv.totalPaisa)}
                  </td>

                  {/* Paid Amount */}
                  <td className="py-3.5 px-4 text-right text-emerald-700 font-semibold tabular-nums">
                    {inv.paidAmountPaisa > 0 ? `+${formatPKR(inv.paidAmountPaisa)}` : '—'}
                  </td>

                  {/* Balance Due */}
                  <td className="py-3.5 px-4 text-right font-bold text-[#9D2558] tabular-nums text-sm">
                    {formatPKR(inv.outstandingPaisa)}
                  </td>

                  {/* Status */}
                  <td className="py-3.5 px-4">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${inv.status === 'PARTIALLY_PAID'
                        ? 'bg-amber-50 text-amber-800 border border-amber-200'
                        : isOverdue
                          ? 'bg-rose-50 text-rose-800 border border-rose-200'
                          : 'bg-slate-100 text-slate-800 border border-slate-200'
                      }`}>
                      {inv.status === 'PARTIALLY_PAID' ? 'PARTIAL' : isOverdue ? 'OVERDUE' : 'ISSUED'}
                    </span>
                  </td>

                  {/* Actions */}
                  <td className="py-3.5 px-4 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSelectedInvoice(inv)}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
                      >
                        Details
                      </button>
                      <button
                        type="button"
                        onClick={() => setCreditNotePreselectedInvoice(inv)}
                        className="p-1.5 rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-700 transition-colors cursor-pointer"
                        title="Issue Credit Note / Adjust"
                      >
                        <FileSpreadsheet className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenReceivePayment(inv.tenantId, inv)}
                        className="p-1.5 rounded-lg bg-[#9D2558]/10 hover:bg-[#9D2558] text-[#9D2558] hover:text-white transition-colors cursor-pointer"
                        title="Receive Payment"
                      >
                        <CreditCard className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    )}
  </div>
)
}

{/* 6. Modals and Drawers */ }
{/* A. Client Dues Detail Drawer */ }
<ClientDuesDetailDrawer
  clientItem={selectedClientItem}
  isOpen={Boolean(selectedClientItem)}
  onClose={() => setSelectedClientItem(null)}
  onSelectInvoice={(inv) => {
    setSelectedInvoice(inv);
  }}
  onReceivePayment={(tenantId, inv) => {
    handleOpenReceivePayment(tenantId, inv);
  }}
/>

{/* B. Invoice Detail Drawer */ }
<InvoiceDetailDrawer
  invoice={selectedInvoice}
  isOpen={Boolean(selectedInvoice)}
  onClose={() => setSelectedInvoice(null)}
  onReceivePayment={(inv) => {
    handleOpenReceivePayment(inv.tenantId, inv);
  }}
/>

{/* C. Receive Payment Modal */ }
<ReceivePaymentModal
  isOpen={isReceivePaymentOpen}
  onClose={() => {
    setIsReceivePaymentOpen(false);
    setPaymentPreselectedTenantId(undefined);
    setPaymentPreselectedInvoice(null);
  }}
  preselectedTenantId={paymentPreselectedTenantId}
  preselectedInvoice={paymentPreselectedInvoice}
/>

      {/* D. Apply Credit Note Modal */}
      <ApplyCreditNoteModal
        invoice={creditNotePreselectedInvoice}
        isOpen={Boolean(creditNotePreselectedInvoice)}
        onClose={() => setCreditNotePreselectedInvoice(null)}
      />
    </div>
  );
};
