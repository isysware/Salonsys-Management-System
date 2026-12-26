import React, { useState, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Receipt,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Printer,
  Eye,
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
  Plus,
  CreditCard,
  AlertCircle,
} from 'lucide-react';
import { usePlatformStore } from '../../store/PlatformStore';
import { invoicesApi } from '../../api/finance';
import {
  selectTotalInvoicedPaisa,
  selectClearedCollectionsPaisa,
  selectOutstandingReceivablesPaisa,
  selectOverdueReceivablesPaisa,
  isInvoiceOverdue,
  selectEffectiveCompanyProfile,
} from '../../domain/selectors';
import { formatPKR } from '../../domain/calculations/money';
import { formatDisplayDate, calculateDaysBetween, isDateBefore } from '../../domain/calculations/dates';
import { Invoice, InvoicePurpose, InvoiceStatus } from '../../domain/types';
import { InvoiceDetailDrawer } from './components/InvoiceDetailDrawer';
import { PrintInvoiceModal } from './components/PrintInvoiceModal';
import { ReceivePaymentModal } from './components/ReceivePaymentModal';
import { PaymentsDirectoryPage } from './PaymentsDirectoryPage';
import { ReceivablesManagementPage } from './ReceivablesManagementPage';

type StatusFilterTab = 'ALL' | 'PAID' | 'PARTIALLY_PAID' | 'UNPAID' | 'OVERDUE' | 'VOIDED';
type SortField = 'issueDate' | 'invoiceNumber' | 'totalPaisa' | 'outstandingPaisa' | 'dueDate';
type SortDirection = 'asc' | 'desc';

export interface InvoiceCenterPageProps {
  defaultTab?: 'invoices' | 'payments' | 'receivables';
}

export function InvoiceCenterPage({ defaultTab = 'invoices' }: InvoiceCenterPageProps = {}) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { state } = usePlatformStore();
  React.useEffect(() => {
    void invoicesApi.list().catch(() => {});
  }, []);
  const currentDate = state.simulationSettings?.currentDate || '2026-11-02';

  const tabFromQuery = searchParams.get('tab') as 'invoices' | 'payments' | 'receivables' | null;
  const activeHubTab = tabFromQuery || defaultTab;

  // Search & Filter State (seeded from URL query if present)
  const [searchTerm, setSearchTerm] = useState(searchParams.get('search') || '');
  const [statusTab, setStatusTab] = useState<StatusFilterTab>('ALL');
  const [purposeFilter, setPurposeFilter] = useState<string>('ALL');
  const [dateRangeFilter, setDateRangeFilter] = useState<string>('ALL');

  // Sorting
  const [sortField, setSortField] = useState<SortField>('issueDate');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');

  // Drawer & Print Modal
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [printTargetInvoice, setPrintTargetInvoice] = useState<Invoice | null>(null);
  const [isReceivePaymentOpen, setIsReceivePaymentOpen] = useState(false);

  const openReceivablesCount = state.invoices.filter((i) => i.outstandingPaisa > 0 && i.status !== 'VOIDED').length;

  const handleHubTabChange = (tab: 'invoices' | 'payments' | 'receivables') => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (tab === 'invoices') {
        next.delete('tab');
      } else {
        next.set('tab', tab);
      }
      return next;
    });
  };

  // 1. KPI Calculations
  const totalInvoicedPaisa = selectTotalInvoicedPaisa(state);
  const clearedCollectionsPaisa = selectClearedCollectionsPaisa(state);
  const outstandingReceivablesPaisa = selectOutstandingReceivablesPaisa(state);
  const overdueReceivablesPaisa = selectOverdueReceivablesPaisa(state, currentDate);

  const nonVoidedInvoices = state.invoices.filter((i) => i.status !== 'VOIDED' && i.status !== 'DRAFT');
  const overdueCount = state.invoices.filter((i) => isInvoiceOverdue(i, currentDate)).length;
  const openReceivableCount = state.invoices.filter((i) => i.outstandingPaisa > 0 && i.status !== 'VOIDED').length;

  const collectionEfficiencyPct =
    totalInvoicedPaisa > 0
      ? Math.min(100, Math.round((clearedCollectionsPaisa / totalInvoicedPaisa) * 100))
      : 0;

  // 2. Filter & Sort Logic
  const filteredInvoices = useMemo(() => {
    return state.invoices.filter((inv) => {
      const tenant = state.tenants.find((t) => t.id === inv.tenantId);
      const tenantName = tenant ? tenant.name.toLowerCase() : '';
      const tenantSlug = tenant ? tenant.slug.toLowerCase() : '';
      const invNumber = inv.invoiceNumber.toLowerCase();
      const search = searchTerm.trim().toLowerCase();

      // Search match
      if (search) {
        const matchesInv = invNumber.includes(search);
        const matchesTenant = tenantName.includes(search) || tenantSlug.includes(search);
        if (!matchesInv && !matchesTenant) return false;
      }

      // Status Tab Filter
      if (statusTab === 'PAID') {
        if (inv.status !== 'PAID') return false;
      } else if (statusTab === 'PARTIALLY_PAID') {
        if (inv.status !== 'PARTIALLY_PAID') return false;
      } else if (statusTab === 'UNPAID') {
        if (inv.status !== 'ISSUED' || isInvoiceOverdue(inv, currentDate)) return false;
      } else if (statusTab === 'OVERDUE') {
        if (!isInvoiceOverdue(inv, currentDate)) return false;
      } else if (statusTab === 'VOIDED') {
        if (inv.status !== 'VOIDED') return false;
      }

      // Purpose Filter
      if (purposeFilter !== 'ALL') {
        if (inv.purpose !== purposeFilter) return false;
      }

      // Date Range Filter
      if (dateRangeFilter === 'CURRENT_MONTH') {
        if (!inv.issueDate.startsWith('2026-11')) return false;
      } else if (dateRangeFilter === 'LAST_30') {
        if (inv.issueDate < '2026-10-02') return false;
      } else if (dateRangeFilter === 'LAST_90') {
        if (inv.issueDate < '2026-08-02') return false;
      }

      return true;
    });
  }, [state.invoices, state.tenants, searchTerm, statusTab, purposeFilter, dateRangeFilter, currentDate]);

  // Sort
  const sortedInvoices = useMemo(() => {
    return [...filteredInvoices].sort((a, b) => {
      let comp = 0;
      if (sortField === 'issueDate') {
        comp = a.issueDate.localeCompare(b.issueDate);
      } else if (sortField === 'dueDate') {
        comp = a.dueDate.localeCompare(b.dueDate);
      } else if (sortField === 'invoiceNumber') {
        comp = a.invoiceNumber.localeCompare(b.invoiceNumber);
      } else if (sortField === 'totalPaisa') {
        comp = a.totalPaisa - b.totalPaisa;
      } else if (sortField === 'outstandingPaisa') {
        comp = a.outstandingPaisa - b.outstandingPaisa;
      }
      return sortDirection === 'asc' ? comp : -comp;
    });
  }, [filteredInvoices, sortField, sortDirection]);

  // Sort Toggle Handler
  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection('desc');
    }
  };

  // Status Tab Counts
  const tabCounts = useMemo(() => {
    const all = state.invoices.length;
    const paid = state.invoices.filter((i) => i.status === 'PAID').length;
    const partial = state.invoices.filter((i) => i.status === 'PARTIALLY_PAID').length;
    const unpaid = state.invoices.filter((i) => i.status === 'ISSUED' && !isInvoiceOverdue(i, currentDate)).length;
    const overdue = state.invoices.filter((i) => isInvoiceOverdue(i, currentDate)).length;
    const voided = state.invoices.filter((i) => i.status === 'VOIDED').length;
    return { all, paid, partial, unpaid, overdue, voided };
  }, [state.invoices, currentDate]);

  const hasActiveFilters = searchTerm !== '' || statusTab !== 'ALL' || purposeFilter !== 'ALL' || dateRangeFilter !== 'ALL';

  const resetFilters = () => {
    setSearchTerm('');
    setStatusTab('ALL');
    setPurposeFilter('ALL');
    setDateRangeFilter('ALL');
    setSearchParams({});
  };

  // Open Drawer Helper
  const openInvoiceDrawer = (invoice: Invoice) => {
    setSelectedInvoice(invoice);
    setIsDrawerOpen(true);
  };

  // Open Print Modal Helper
  const openPrintModal = (invoice: Invoice) => {
    setPrintTargetInvoice(invoice);
    setIsPrintModalOpen(true);
  };

  // Helper for status badge
  const renderStatusBadge = (inv: Invoice) => {
    const overdue = isInvoiceOverdue(inv, currentDate);
    if (inv.status === 'PAID') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          Paid
        </span>
      );
    }
    if (inv.status === 'VOIDED') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-300">
          <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
          Voided
        </span>
      );
    }
    if (overdue) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-800 border border-rose-200">
          <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
          Overdue
        </span>
      );
    }
    if (inv.status === 'PARTIALLY_PAID') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
          Partial
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-800 border border-blue-200">
        <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
        Unpaid
      </span>
    );
  };

  // Helper for purpose badge
  const renderPurposeBadge = (purpose: InvoicePurpose) => {
    switch (purpose) {
      case 'FIRST_INVOICE':
        return (
          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#9D2558]/10 text-[#9D2558] border border-[#9D2558]/20">
            First Invoice
          </span>
        );
      case 'MONTHLY_RENEWAL':
        return (
          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
            Renewal
          </span>
        );
      case 'ANNUAL_SUBSCRIPTION':
        return (
          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
            Annual
          </span>
        );
      case 'ADJUSTMENT':
        return (
          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-cyan-50 text-cyan-700 border border-cyan-200">
            Adjustment
          </span>
        );
      case 'SETUP_FEE':
        return (
          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
            Setup Fee
          </span>
        );
      default:
        return (
          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
            {purpose}
          </span>
        );
    }
  };

  return (
    <div className="w-full min-w-0 space-y-6 pb-12">
      {/* 1. Header & Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-400 mb-1">
            <span>Billing &amp; Collections</span>
            <span>/</span>
            <span className="text-[#9D2558]">Invoice Center</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5">
            <span>Invoice Center &amp; Payments</span>
            <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#9D2558]/10 text-[#9D2558] border border-[#9D2558]/20">
              Commercial Hub
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-1 max-w-2xl">
            Unified commercial billing register, multi-channel payment collections, settlement ledger,
            and professional printable client receipts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="px-3 py-2 rounded-2xl bg-white border border-slate-200/90 text-xs text-slate-600 shadow-2xs flex items-center gap-2">
            <Calendar className="w-3.5 h-3.5 text-[#9D2558]" />
            <span>Simulation Date:</span>
            <span className="font-mono font-bold text-slate-900">{currentDate}</span>
          </div>
          <button
            type="button"
            onClick={() => setIsReceivePaymentOpen(true)}
            className="px-3.5 py-2 rounded-2xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-200/90 text-xs font-bold shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4 text-[#9D2558]" />
            <span>Receive Payment</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/billing/generate')}
            className="px-3.5 py-2 rounded-2xl bg-gradient-to-r from-[#9D2558] to-[#801D48] text-white text-xs font-bold shadow-md hover:shadow-lg hover:opacity-95 transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Generate Invoice</span>
          </button>
        </div>
      </div>

      {/* Hub Master Switcher Tabs */}
      <div className="flex items-center gap-1.5 p-1.5 bg-slate-100/90 backdrop-blur-md rounded-2xl w-fit border border-slate-200/80">
        <button
          type="button"
          onClick={() => handleHubTabChange('invoices')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
            activeHubTab === 'invoices'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          <Receipt className="w-4 h-4 text-[#9D2558]" />
          <span>Invoices Registry</span>
          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
            activeHubTab === 'invoices' ? 'bg-[#9D2558]/10 text-[#9D2558]' : 'bg-slate-200 text-slate-600'
          }`}>
            {state.invoices.length}
          </span>
        </button>
        <button
          type="button"
          onClick={() => handleHubTabChange('payments')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
            activeHubTab === 'payments'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          <CreditCard className="w-4 h-4 text-[#9D2558]" />
          <span>Payments &amp; Collections</span>
          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
            activeHubTab === 'payments' ? 'bg-[#9D2558]/10 text-[#9D2558]' : 'bg-slate-200 text-slate-600'
          }`}>
            {state.payments.length}
          </span>
        </button>
        <button
          type="button"
          onClick={() => handleHubTabChange('receivables')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
            activeHubTab === 'receivables'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          <AlertCircle className="w-4 h-4 text-[#9D2558]" />
          <span>Unpaid &amp; Receivables</span>
          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
            activeHubTab === 'receivables' ? 'bg-[#9D2558]/10 text-[#9D2558]' : 'bg-slate-200 text-slate-600'
          }`}>
            {openReceivablesCount}
          </span>
        </button>
      </div>

      {activeHubTab === 'payments' ? (
        <PaymentsDirectoryPage isEmbedded={true} />
      ) : activeHubTab === 'receivables' ? (
        <ReceivablesManagementPage isEmbedded={true} />
      ) : (
        <>
          {/* 2. Velvet Hero KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Card 1: Total Invoiced */}
        <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-[#9D2558] via-[#851C47] to-[#550C2C] text-white shadow-xl relative overflow-hidden flex flex-col justify-between min-w-0">
          <div className="absolute -right-3 -bottom-3 opacity-15 pointer-events-none">
            <Receipt className="w-20 h-20 stroke-[1.2]" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center justify-between gap-1 mb-1">
              <span className="text-xs font-bold uppercase tracking-wider text-white/80 truncate">
                Total Invoiced Amount
              </span>
              <span className="p-1.5 rounded-xl bg-white/10 backdrop-blur-xs shrink-0">
                <Receipt className="w-4 h-4 text-white" />
              </span>
            </div>
            <div className="text-xl sm:text-2xl font-bold font-sans tracking-tight tabular-nums mt-2 truncate">
              {formatPKR(totalInvoicedPaisa)}
            </div>
          </div>
          <div className="text-[11px] text-white/70 pt-2 border-t border-white/10 mt-2 flex items-center justify-between truncate">
            <span className="truncate">Active Invoices:</span>
            <span className="font-bold text-white shrink-0">{nonVoidedInvoices.length} Issued</span>
          </div>
        </div>

        {/* Card 2: Cleared Collections */}
        <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-[#A84B68] via-[#8F3B54] to-[#752B41] text-white shadow-xl relative overflow-hidden flex flex-col justify-between min-w-0">
          <div className="absolute -right-3 -bottom-3 opacity-15 pointer-events-none">
            <CheckCircle2 className="w-20 h-20 stroke-[1.2]" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center justify-between gap-1 mb-1">
              <span className="text-xs font-bold uppercase tracking-wider text-white/80 truncate">
                Cleared Collections
              </span>
              <span className="p-1.5 rounded-xl bg-white/10 backdrop-blur-xs shrink-0">
                <CheckCircle2 className="w-4 h-4 text-white" />
              </span>
            </div>
            <div className="text-xl sm:text-2xl font-bold font-sans tracking-tight tabular-nums mt-2 truncate">
              {formatPKR(clearedCollectionsPaisa)}
            </div>
          </div>
          <div className="text-[11px] text-white/70 pt-2 border-t border-white/10 mt-2 flex items-center justify-between truncate">
            <span className="truncate">Settlement Efficiency:</span>
            <span className="font-bold text-white shrink-0">{collectionEfficiencyPct}% Cleared</span>
          </div>
        </div>

        {/* Card 3: Outstanding Receivables */}
        <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-[#851C47] via-[#6F1339] to-[#450821] text-white shadow-xl relative overflow-hidden flex flex-col justify-between min-w-0">
          <div className="absolute -right-3 -bottom-3 opacity-15 pointer-events-none">
            <Clock className="w-20 h-20 stroke-[1.2]" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center justify-between gap-1 mb-1">
              <span className="text-xs font-bold uppercase tracking-wider text-white/80 truncate">
                Outstanding Receivables
              </span>
              <span className="p-1.5 rounded-xl bg-white/10 backdrop-blur-xs shrink-0">
                <Clock className="w-4 h-4 text-white" />
              </span>
            </div>
            <div className="text-xl sm:text-2xl font-bold font-sans tracking-tight tabular-nums mt-2 truncate">
              {formatPKR(outstandingReceivablesPaisa)}
            </div>
          </div>
          <div className="text-[11px] text-white/70 pt-2 border-t border-white/10 mt-2 flex items-center justify-between truncate">
            <span className="truncate">Open Invoices:</span>
            <span className="font-bold text-white shrink-0">{openReceivableCount} Invoices Due</span>
          </div>
        </div>

        {/* Card 4: Overdue Receivables */}
        <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-[#731238] via-[#5C0A2A] to-[#3B0418] text-white shadow-xl relative overflow-hidden flex flex-col justify-between min-w-0">
          <div className="absolute -right-3 -bottom-3 opacity-15 pointer-events-none">
            <AlertTriangle className="w-20 h-20 stroke-[1.2]" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center justify-between gap-1 mb-1">
              <span className="text-xs font-bold uppercase tracking-wider text-white/80 truncate">
                Overdue Receivables
              </span>
              <span className="p-1.5 rounded-xl bg-white/10 backdrop-blur-xs shrink-0">
                <AlertTriangle className="w-4 h-4 text-white" />
              </span>
            </div>
            <div className="text-xl sm:text-2xl font-bold font-sans tracking-tight tabular-nums mt-2 truncate">
              {formatPKR(overdueReceivablesPaisa)}
            </div>
          </div>
          <div className="text-[11px] text-white/70 pt-2 border-t border-white/10 mt-2 flex items-center justify-between truncate">
            <span className="truncate">Critical Arrears:</span>
            <span className="font-bold text-white shrink-0">{overdueCount} Past Due</span>
          </div>
        </div>
      </div>

      {/* 3. Search & Multi-Filter Bar */}
      <div className="p-4 rounded-3xl bg-white/80 backdrop-blur-xl border border-slate-200/90 shadow-2xs space-y-3">
        {/* Top Filter Row: Search & Dropdowns */}
        <div className="flex flex-col md:flex-row items-center gap-3">
          {/* Search Input */}
          <div className="relative flex-1 w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by Invoice # (e.g. INV-2026-001) or Salon name / slug..."
              className="w-full pl-9 pr-4 py-2.5 rounded-2xl border border-slate-200 bg-white text-xs placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558]"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Purpose Filter Dropdown */}
          <div className="w-full md:w-56">
            <select
              value={purposeFilter}
              onChange={(e) => setPurposeFilter(e.target.value)}
              aria-label="Filter by billing purpose"
              className="w-full px-3 py-2.5 rounded-2xl border border-slate-200 bg-white text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558] cursor-pointer"
            >
              <option value="ALL">All Invoicing Purposes</option>
              <option value="MONTHLY_RENEWAL">Monthly Renewal</option>
              <option value="ANNUAL_SUBSCRIPTION">Annual Contract</option>
              <option value="FIRST_INVOICE">First Invoice &amp; Setup</option>
              <option value="ADJUSTMENT">Plan Adjustment</option>
              <option value="SETUP_FEE">Setup Fee</option>
            </select>
          </div>

          {/* Date Range Dropdown */}
          <div className="w-full md:w-48">
            <select
              value={dateRangeFilter}
              onChange={(e) => setDateRangeFilter(e.target.value)}
              aria-label="Filter by date range"
              className="w-full px-3 py-2.5 rounded-2xl border border-slate-200 bg-white text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20 focus:border-[#9D2558] cursor-pointer"
            >
              <option value="ALL">All Invoiced Dates</option>
              <option value="CURRENT_MONTH">This Month (Nov 2026)</option>
              <option value="LAST_30">Last 30 Days</option>
              <option value="LAST_90">Last 90 Days</option>
            </select>
          </div>

          {/* Reset Filters */}
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="px-3 py-2.5 rounded-2xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
              title="Reset all filters"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>

        {/* Status Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pt-1 pb-0.5 border-t border-slate-100 text-xs scrollbar-none">
          <button
            type="button"
            onClick={() => setStatusTab('ALL')}
            className={`px-3 py-1.5 rounded-xl font-bold transition-all shrink-0 cursor-pointer ${
              statusTab === 'ALL'
                ? 'bg-slate-900 text-white shadow-2xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            All Invoices ({tabCounts.all})
          </button>

          <button
            type="button"
            onClick={() => setStatusTab('PAID')}
            className={`px-3 py-1.5 rounded-xl font-bold transition-all shrink-0 cursor-pointer ${
              statusTab === 'PAID'
                ? 'bg-emerald-600 text-white shadow-2xs'
                : 'text-emerald-800 hover:bg-emerald-50'
            }`}
          >
            Paid ({tabCounts.paid})
          </button>

          <button
            type="button"
            onClick={() => setStatusTab('PARTIALLY_PAID')}
            className={`px-3 py-1.5 rounded-xl font-bold transition-all shrink-0 cursor-pointer ${
              statusTab === 'PARTIALLY_PAID'
                ? 'bg-amber-600 text-white shadow-2xs'
                : 'text-amber-800 hover:bg-amber-50'
            }`}
          >
            Partially Paid ({tabCounts.partial})
          </button>

          <button
            type="button"
            onClick={() => setStatusTab('UNPAID')}
            className={`px-3 py-1.5 rounded-xl font-bold transition-all shrink-0 cursor-pointer ${
              statusTab === 'UNPAID'
                ? 'bg-blue-600 text-white shadow-2xs'
                : 'text-blue-800 hover:bg-blue-50'
            }`}
          >
            Unpaid / Issued ({tabCounts.unpaid})
          </button>

          <button
            type="button"
            onClick={() => setStatusTab('OVERDUE')}
            className={`px-3 py-1.5 rounded-xl font-bold transition-all shrink-0 cursor-pointer ${
              statusTab === 'OVERDUE'
                ? 'bg-rose-600 text-white shadow-2xs'
                : 'text-rose-800 hover:bg-rose-50'
            }`}
          >
            Overdue ({tabCounts.overdue})
          </button>

          <button
            type="button"
            onClick={() => setStatusTab('VOIDED')}
            className={`px-3 py-1.5 rounded-xl font-bold transition-all shrink-0 cursor-pointer ${
              statusTab === 'VOIDED'
                ? 'bg-slate-600 text-white shadow-2xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Voided ({tabCounts.voided})
          </button>
        </div>
      </div>

      {/* 4. Invoices Table & Data View */}
      <div className="rounded-3xl bg-white/80 backdrop-blur-xl border border-slate-200/90 shadow-2xs overflow-hidden">
        {/* Table Header Summary */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <div className="font-semibold text-slate-700">
            Showing <span className="font-bold text-slate-900">{sortedInvoices.length}</span> of{' '}
            <span className="font-bold text-slate-900">{state.invoices.length}</span> invoices
          </div>

          <div className="flex items-center gap-2 text-[11px]">
            <span>Sort by:</span>
            <span className="font-bold text-slate-900 capitalize">
              {sortField.replace('Paisa', '')} ({sortDirection.toUpperCase()})
            </span>
          </div>
        </div>

        {/* Desktop Table View */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50/80 text-slate-500 font-bold text-[10px] uppercase tracking-wider border-b border-slate-200/80">
              <tr>
                <th
                  onClick={() => handleSort('invoiceNumber')}
                  className="py-3 px-4 cursor-pointer hover:text-slate-900 select-none"
                >
                  <div className="flex items-center gap-1">
                    <span>Invoice #</span>
                    {sortField === 'invoiceNumber' ? (
                      sortDirection === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
                    ) : (
                      <ArrowUpDown className="w-3 h-3 opacity-40" />
                    )}
                  </div>
                </th>

                <th className="py-3 px-4">Salon Client</th>
                <th className="py-3 px-4">Purpose</th>

                <th
                  onClick={() => handleSort('issueDate')}
                  className="py-3 px-4 cursor-pointer hover:text-slate-900 select-none"
                >
                  <div className="flex items-center gap-1">
                    <span>Issue Date</span>
                    {sortField === 'issueDate' ? (
                      sortDirection === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
                    ) : (
                      <ArrowUpDown className="w-3 h-3 opacity-40" />
                    )}
                  </div>
                </th>

                <th
                  onClick={() => handleSort('dueDate')}
                  className="py-3 px-4 cursor-pointer hover:text-slate-900 select-none"
                >
                  <div className="flex items-center gap-1">
                    <span>Due Date</span>
                    {sortField === 'dueDate' ? (
                      sortDirection === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
                    ) : (
                      <ArrowUpDown className="w-3 h-3 opacity-40" />
                    )}
                  </div>
                </th>

                <th className="py-3 px-4">Coverage Period</th>

                <th
                  onClick={() => handleSort('totalPaisa')}
                  className="py-3 px-4 text-right cursor-pointer hover:text-slate-900 select-none"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span>Total (PKR)</span>
                    {sortField === 'totalPaisa' ? (
                      sortDirection === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
                    ) : (
                      <ArrowUpDown className="w-3 h-3 opacity-40" />
                    )}
                  </div>
                </th>

                <th
                  onClick={() => handleSort('outstandingPaisa')}
                  className="py-3 px-4 text-right cursor-pointer hover:text-slate-900 select-none"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span>Outstanding</span>
                    {sortField === 'outstandingPaisa' ? (
                      sortDirection === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
                    ) : (
                      <ArrowUpDown className="w-3 h-3 opacity-40" />
                    )}
                  </div>
                </th>

                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {sortedInvoices.map((inv) => {
                const tenant = state.tenants.find((t) => t.id === inv.tenantId);
                const isOverdueFlag = isInvoiceOverdue(inv, currentDate);
                const coverageDays = calculateDaysBetween(inv.periodStart, inv.periodEnd);

                return (
                  <tr
                    key={inv.id}
                    onClick={() => openInvoiceDrawer(inv)}
                    className="hover:bg-slate-50/70 transition-colors cursor-pointer group"
                  >
                    {/* Invoice # */}
                    <td className="py-3 px-4">
                      <span className="font-mono font-bold text-slate-900 group-hover:text-[#9D2558] transition-colors">
                        {inv.invoiceNumber}
                      </span>
                    </td>

                    {/* Salon Client */}
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{tenant?.name || 'Unknown Salon'}</div>
                      <div className="text-[11px] text-slate-400 font-mono">
                        /{tenant?.slug || 'unknown'}
                      </div>
                    </td>

                    {/* Purpose */}
                    <td className="py-3 px-4">
                      {renderPurposeBadge(inv.purpose)}
                    </td>

                    {/* Issue Date */}
                    <td className="py-3 px-4 font-mono text-slate-600">
                      {inv.issueDate}
                    </td>

                    {/* Due Date */}
                    <td className="py-3 px-4 font-mono">
                      <span className={isOverdueFlag ? 'text-rose-600 font-bold' : 'text-slate-600'}>
                        {inv.dueDate}
                      </span>
                    </td>

                    {/* Coverage */}
                    <td className="py-3 px-4 text-slate-600 text-[11px]">
                      <div>{inv.periodStart} to {inv.periodEnd}</div>
                      <div className="text-slate-400 font-normal">{coverageDays} days</div>
                    </td>

                    {/* Total Amount */}
                    <td className="py-3 px-4 text-right font-semibold text-slate-900 tabular-nums">
                      {formatPKR(inv.totalPaisa)}
                    </td>

                    {/* Outstanding Balance */}
                    <td className="py-3 px-4 text-right">
                      <div
                        className={`font-semibold tabular-nums ${
                          inv.outstandingPaisa > 0 ? 'text-rose-600' : 'text-slate-400'
                        }`}
                      >
                        {formatPKR(inv.outstandingPaisa)}
                      </div>
                      <div className="text-[10px] text-slate-400 tabular-nums">
                        Paid: {formatPKR(inv.paidAmountPaisa)}
                      </div>
                    </td>

                    {/* Status */}
                    <td className="py-3 px-4 text-center">
                      {renderStatusBadge(inv)}
                    </td>

                    {/* Actions */}
                    <td
                      className="py-3 px-4 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => openPrintModal(inv)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-200/60 transition-colors cursor-pointer"
                          title="Print Invoice"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openInvoiceDrawer(inv)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-[#9D2558] hover:bg-[#9D2558]/10 transition-colors cursor-pointer"
                          title="View Invoice Details"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards View (< 768px) */}
        <div className="block md:hidden divide-y divide-slate-100">
          {sortedInvoices.map((inv) => {
            const tenant = state.tenants.find((t) => t.id === inv.tenantId);
            const isOverdueFlag = isInvoiceOverdue(inv, currentDate);

            return (
              <div
                key={inv.id}
                onClick={() => openInvoiceDrawer(inv)}
                className="p-4 space-y-3 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-sm text-slate-900">
                    {inv.invoiceNumber}
                  </span>
                  {renderStatusBadge(inv)}
                </div>

                <div className="flex items-center justify-between text-xs">
                  <div>
                    <div className="font-semibold text-slate-900">{tenant?.name}</div>
                    <div className="text-[11px] text-slate-400 font-mono">/{tenant?.slug}</div>
                  </div>
                  <div>{renderPurposeBadge(inv.purpose)}</div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs pt-1 border-t border-slate-100">
                  <div>
                    <span className="text-slate-400 text-[10px] uppercase block">Due Date:</span>
                    <span className={isOverdueFlag ? 'text-rose-600 font-bold' : 'text-slate-700'}>
                      {inv.dueDate}
                    </span>
                  </div>

                  <div className="text-right">
                    <span className="text-slate-400 text-[10px] uppercase block">Total Amount:</span>
                    <span className="font-mono font-bold text-slate-900">
                      {formatPKR(inv.totalPaisa)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                  <div className="text-[11px]">
                    <span className="text-slate-400">Balance: </span>
                    <span
                      className={`font-mono font-bold ${
                        inv.outstandingPaisa > 0 ? 'text-rose-600' : 'text-emerald-700'
                      }`}
                    >
                      {formatPKR(inv.outstandingPaisa)}
                    </span>
                  </div>

                  <div
                    className="flex items-center gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => openPrintModal(inv)}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-600 text-xs font-semibold flex items-center gap-1"
                    >
                      <Printer className="w-3 h-3" />
                      <span>Print</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openInvoiceDrawer(inv)}
                      className="px-2.5 py-1 rounded-lg bg-[#9D2558] text-white text-xs font-semibold flex items-center gap-1"
                    >
                      <Eye className="w-3 h-3" />
                      <span>Details</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Empty State */}
        {sortedInvoices.length === 0 && (
          <div className="py-16 text-center text-slate-400 text-xs space-y-3">
            <Receipt className="w-10 h-10 mx-auto text-slate-300" />
            <div className="font-bold text-slate-700 text-sm">No matching invoices found</div>
            <p className="text-slate-400 max-w-sm mx-auto">
              No commercial invoices match the active filter criteria. Try adjusting the search term,
              clearing status tabs, or resetting filters.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
              >
                Reset All Filters
              </button>
            )}
          </div>
        )}
      </div>
        </>
      )}

      {/* Floating Detail Drawer */}
      <InvoiceDetailDrawer
        invoice={selectedInvoice}
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        onPrint={(inv) => openPrintModal(inv)}
      />

      {/* Floating Print Invoice Modal */}
      {printTargetInvoice && (
        <PrintInvoiceModal
          invoice={printTargetInvoice}
          tenant={state.tenants.find((t) => t.id === printTargetInvoice.tenantId)}
          isOpen={isPrintModalOpen}
          onClose={() => {
            setIsPrintModalOpen(false);
            setPrintTargetInvoice(null);
          }}
          accounts={state.accounts}
          payments={state.payments}
          simulationDate={currentDate}
          companyProfile={selectEffectiveCompanyProfile(state)}
          systemSettings={state.systemSettings}
        />
      )}

      {/* Receive Payment Modal */}
      <ReceivePaymentModal
        isOpen={isReceivePaymentOpen}
        onClose={() => setIsReceivePaymentOpen(false)}
      />
    </div>
  );
}
