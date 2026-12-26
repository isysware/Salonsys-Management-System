import React, { useState, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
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
  Building2,
  Calendar,
  X,
  RotateCcw,
  Layers,
  Sparkles,
  CreditCard,
  Plus,
  Wallet,
  Landmark,
  ShieldCheck,
  ExternalLink,
  Eye,
  FileText,
} from 'lucide-react';
import { usePlatformStore } from '../../store/PlatformStore';
import { paymentsApi } from '../../api/finance';
import {
  selectClearedCollectionsPaisa,
  selectClearedCollectionsInPeriodPaisa,
  selectUnappliedAdvancesPaisa,
} from '../../domain/selectors';
import { formatPKR, addPaisa } from '../../domain/calculations/money';
import { formatDisplayDate, calculateDaysBetween } from '../../domain/calculations/dates';
import { Payment, PaymentStatus, PaymentMethod, PaymentAccount } from '../../domain/types';
import { ReceivePaymentModal } from './components/ReceivePaymentModal';
import { IssueRefundModal } from './components/IssueRefundModal';
import { ReversePaymentModal } from './components/ReversePaymentModal';

type StatusTab = 'ALL' | 'CLEARED' | 'PENDING_CLEARANCE' | 'REVERSED';
type SortField = 'paymentDate' | 'receiptNumber' | 'amountPaisa' | 'tenantName';
type SortDirection = 'asc' | 'desc';

export interface PaymentsDirectoryPageProps {
  isEmbedded?: boolean;
}

export function PaymentsDirectoryPage({ isEmbedded = false }: PaymentsDirectoryPageProps = {}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const { state } = usePlatformStore();
  React.useEffect(() => {
    void paymentsApi.list().catch(() => {});
  }, []);
  const currentDate = state.simulationSettings?.currentDate || '2026-11-02';

  // Filters state
  const [searchTerm, setSearchTerm] = useState(searchParams.get('search') || '');
  const [statusTab, setStatusTab] = useState<StatusTab>('ALL');
  const [accountFilter, setAccountFilter] = useState<string>('ALL');
  const [tenantFilter, setTenantFilter] = useState<string>('ALL');
  const [dateFilter, setDateFilter] = useState<string>('ALL');

  // Sorting state
  const [sortField, setSortField] = useState<SortField>('paymentDate');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');

  // Modal states
  const [isReceivePaymentOpen, setIsReceivePaymentOpen] = useState(false);
  const [selectedPaymentDetail, setSelectedPaymentDetail] = useState<Payment | null>(null);
  const [refundModalPayment, setRefundModalPayment] = useState<Payment | null>(null);
  const [reversalModalPayment, setReversalModalPayment] = useState<Payment | null>(null);

  // Reactive payment lookup
  const currentPayment = useMemo(() => {
    if (!selectedPaymentDetail) return null;
    return state.payments.find((p) => p.id === selectedPaymentDetail.id) || selectedPaymentDetail;
  }, [selectedPaymentDetail, state.payments]);

  // Month range derivation for current month KPI
  const [year, month] = currentDate.split('-');
  const currentMonthStart = `${year}-${month}-01`;
  const daysInMonth = new Date(parseInt(year, 10), parseInt(month, 10), 0).getDate();
  const currentMonthEnd = `${year}-${month}-${String(daysInMonth).padStart(2, '0')}`;

  // 1. KPI Calculations
  const totalClearedCollectionsPaisa = selectClearedCollectionsPaisa(state);
  const collectionsThisMonthPaisa = selectClearedCollectionsInPeriodPaisa(
    state,
    currentMonthStart,
    currentMonthEnd
  );

  const pendingPayments = (state.payments || []).filter((p) => p.status === 'PENDING_CLEARANCE');
  const pendingFloatPaisa = pendingPayments.reduce((acc, p) => addPaisa(acc, p.amountPaisa), 0);
  const customerAdvanceLiabilityPaisa = selectUnappliedAdvancesPaisa(state);

  // Filtered Payments
  const filteredPayments = useMemo(() => {
    return (state.payments || []).filter((pay) => {
      const tenant = state.tenants.find((t) => t.id === pay.tenantId);
      const tenantName = tenant ? tenant.name.toLowerCase() : '';
      const tenantSlug = tenant ? tenant.slug.toLowerCase() : '';
      const receipt = (pay.receiptNumber || '').toLowerCase();
      const ref = (pay.referenceNumber || '').toLowerCase();
      const search = searchTerm.trim().toLowerCase();

      // Search matching
      if (search) {
        const matches =
          receipt.includes(search) ||
          ref.includes(search) ||
          tenantName.includes(search) ||
          tenantSlug.includes(search);
        if (!matches) return false;
      }

      // Status tab
      if (statusTab !== 'ALL' && pay.status !== statusTab) {
        return false;
      }

      // Account filter
      if (accountFilter !== 'ALL' && pay.accountId !== accountFilter) {
        return false;
      }

      // Tenant filter
      if (tenantFilter !== 'ALL' && pay.tenantId !== tenantFilter) {
        return false;
      }

      // Date range filter
      if (dateFilter === 'THIS_MONTH') {
        if (pay.paymentDate < currentMonthStart || pay.paymentDate > currentMonthEnd) return false;
      } else if (dateFilter === 'LAST_30') {
        const thirtyDaysAgo = new Date(new Date(currentDate).getTime() - 30 * 86400000)
          .toISOString()
          .slice(0, 10);
        if (pay.paymentDate < thirtyDaysAgo) return false;
      } else if (dateFilter === 'LAST_90') {
        const ninetyDaysAgo = new Date(new Date(currentDate).getTime() - 90 * 86400000)
          .toISOString()
          .slice(0, 10);
        if (pay.paymentDate < ninetyDaysAgo) return false;
      }

      return true;
    });
  }, [
    state.payments,
    state.tenants,
    searchTerm,
    statusTab,
    accountFilter,
    tenantFilter,
    dateFilter,
    currentMonthStart,
    currentMonthEnd,
    currentDate,
  ]);

  // Sorted Payments
  const sortedPayments = useMemo(() => {
    return [...filteredPayments].sort((a, b) => {
      let comparison = 0;
      if (sortField === 'paymentDate') {
        comparison = a.paymentDate.localeCompare(b.paymentDate);
      } else if (sortField === 'receiptNumber') {
        comparison = a.receiptNumber.localeCompare(b.receiptNumber);
      } else if (sortField === 'amountPaisa') {
        comparison = a.amountPaisa - b.amountPaisa;
      } else if (sortField === 'tenantName') {
        const tenantA = state.tenants.find((t) => t.id === a.tenantId)?.name || '';
        const tenantB = state.tenants.find((t) => t.id === b.tenantId)?.name || '';
        comparison = tenantA.localeCompare(tenantB);
      }
      return sortDirection === 'asc' ? comparison : -comparison;
    });
  }, [filteredPayments, sortField, sortDirection, state.tenants]);

  // Toggle sorting
  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection('desc');
    }
  };

  // Reset filters
  const resetFilters = () => {
    setSearchTerm('');
    setStatusTab('ALL');
    setAccountFilter('ALL');
    setTenantFilter('ALL');
    setDateFilter('ALL');
  };

  const isFiltered =
    searchTerm !== '' ||
    statusTab !== 'ALL' ||
    accountFilter !== 'ALL' ||
    tenantFilter !== 'ALL' ||
    dateFilter !== 'ALL';

  // Helper to find allocated target for a payment
  const getPaymentAllocationInfo = (payment: Payment) => {
    const allocatedInvoices = state.invoices.filter((inv) =>
      inv.allocations?.some((alloc) => alloc.paymentId === payment.id)
    );
    if (allocatedInvoices.length > 0) {
      return {
        type: 'INVOICE' as const,
        label: allocatedInvoices.map((i) => i.invoiceNumber).join(', '),
        invoices: allocatedInvoices,
      };
    }
    if (payment.isAdvanceDeposit) {
      return {
        type: 'ADVANCE' as const,
        label: 'Customer Advance (Khata)',
      };
    }
    if (payment.status === 'PENDING_CLEARANCE') {
      return {
        type: 'FLOAT' as const,
        label: 'Uncleared Float',
      };
    }
    return {
      type: 'UNALLOCATED' as const,
      label: 'Direct Bank Settlement',
    };
  };

  return (
    <div className="w-full min-w-0 space-y-6 pb-12">
      {!isEmbedded && (
        <>
          {/* Header Banner */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-400">
                <span>Billing &amp; Collections</span>
                <span>/</span>
                <span className="text-[#9D2558]">Payment Collection &amp; Receipts</span>
              </div>
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-1 flex items-center gap-3">
                <span>Payment Collection</span>
                <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-[#9D2558]/10 text-[#9D2558] border border-[#9D2558]/20">
                  Double-Entry Journal
                </span>
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Real-time multi-account collections, uncleared float ledger, and customer advance liabilities.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setIsReceivePaymentOpen(true)}
              className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-[#9D2558] to-[#801D48] text-white text-xs font-bold shadow-md hover:shadow-lg hover:opacity-95 transition-all flex items-center gap-2 cursor-pointer self-start sm:self-auto shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Receive Payment</span>
            </button>
          </div>

          {/* 4 Rose Velvet KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {/* KPI 1: Cleared Collections */}
            <div className="p-4 sm:p-5 rounded-2xl bg-white/80 backdrop-blur-md border border-slate-200/80 shadow-xs relative overflow-hidden min-w-0">
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider truncate">
                  Total Cleared
                </span>
                <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2 text-xl sm:text-2xl font-bold text-slate-900 tracking-tight font-sans tabular-nums truncate">
                {formatPKR(totalClearedCollectionsPaisa)}
              </div>
              <div className="text-[11px] text-slate-500 mt-1 truncate">
                Settled collections across all active accounts
              </div>
              <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-emerald-500 to-teal-500" />
            </div>

            {/* KPI 2: Collections This Month */}
            <div className="p-4 sm:p-5 rounded-2xl bg-white/80 backdrop-blur-md border border-slate-200/80 shadow-xs relative overflow-hidden min-w-0">
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider truncate">
                  This Month
                </span>
                <div className="w-8 h-8 rounded-xl bg-[#9D2558]/10 text-[#9D2558] flex items-center justify-center shrink-0">
                  <Calendar className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2 text-xl sm:text-2xl font-bold text-[#9D2558] tracking-tight font-sans tabular-nums truncate">
                {formatPKR(collectionsThisMonthPaisa)}
              </div>
              <div className="text-[11px] text-slate-500 mt-1 truncate">
                Collections from {currentMonthStart} to {currentMonthEnd}
              </div>
              <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-[#9D2558] to-[#601235]" />
            </div>

            {/* KPI 3: Uncleared Float */}
            <div className="p-4 sm:p-5 rounded-2xl bg-white/80 backdrop-blur-md border border-slate-200/80 shadow-xs relative overflow-hidden min-w-0">
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider truncate">
                  Pending Float
                </span>
                <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2 text-xl sm:text-2xl font-bold text-amber-900 tracking-tight font-sans tabular-nums truncate">
                {formatPKR(pendingFloatPaisa)}
              </div>
              <div className="text-[11px] text-slate-500 mt-1 truncate">
                {pendingPayments.length} uncleared payment(s) awaiting verification
              </div>
              <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-400 to-amber-600" />
            </div>

            {/* KPI 4: Customer Advance Liabilities */}
            <div className="p-4 sm:p-5 rounded-2xl bg-white/80 backdrop-blur-md border border-slate-200/80 shadow-xs relative overflow-hidden min-w-0">
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider truncate">
                  Customer Advances
                </span>
                <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                  <Layers className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2 text-xl sm:text-2xl font-bold text-blue-900 tracking-tight font-sans tabular-nums truncate">
                {formatPKR(customerAdvanceLiabilityPaisa)}
              </div>
              <div className="text-[11px] text-slate-500 mt-1 truncate">
                Unapplied prepayments held as customer liabilities
              </div>
              <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-blue-500 to-indigo-500" />
            </div>
          </div>
        </>
      )}

      {/* Main Filter & Content Card */}
      <div className="rounded-3xl bg-white/90 backdrop-blur-xl border border-slate-200/80 shadow-sm overflow-hidden">
        {/* Status Tabs Bar */}
        <div className="p-4 sm:px-6 border-b border-slate-200/80 bg-slate-50/50 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
            {(
              [
                { id: 'ALL', label: 'All Receipts', count: state.payments.length },
                {
                  id: 'CLEARED',
                  label: 'Cleared Collections',
                  count: state.payments.filter((p) => p.status === 'CLEARED').length,
                },
                {
                  id: 'PENDING_CLEARANCE',
                  label: 'Uncleared Float',
                  count: state.payments.filter((p) => p.status === 'PENDING_CLEARANCE').length,
                },
                {
                  id: 'REVERSED',
                  label: 'Reversed',
                  count: state.payments.filter((p) => p.status === 'REVERSED').length,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusTab(tab.id)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                  statusTab === tab.id
                    ? 'bg-gradient-to-r from-[#9D2558] to-[#801D48] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                    statusTab === tab.id ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

          {isFiltered && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-semibold text-rose-600 hover:text-rose-800 flex items-center gap-1 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Filters</span>
            </button>
          )}
        </div>

        {/* Filter Toolbar */}
        <div className="p-4 sm:px-6 border-b border-slate-100 flex flex-wrap items-center gap-3">
          {/* Search Bar */}
          <div className="relative flex-1 min-w-[240px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search receipt #, reference, client name or slug..."
              className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/30 focus:border-[#9D2558]"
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

          {/* Receiving Account Dropdown */}
          <div className="min-w-[170px]">
            <select
              value={accountFilter}
              onChange={(e) => setAccountFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/30 font-medium"
            >
              <option value="ALL">All Accounts</option>
              {state.accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name}
                </option>
              ))}
            </select>
          </div>

          {/* Salon Client Filter */}
          <div className="min-w-[160px]">
            <select
              value={tenantFilter}
              onChange={(e) => setTenantFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/30 font-medium"
            >
              <option value="ALL">All Clients</option>
              {state.tenants.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          {/* Date Filter */}
          <div className="min-w-[140px]">
            <select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/30 font-medium"
            >
              <option value="ALL">All Dates</option>
              <option value="THIS_MONTH">This Month</option>
              <option value="LAST_30">Last 30 Days</option>
              <option value="LAST_90">Last 90 Days</option>
            </select>
          </div>
        </div>

        {/* High-Density Desktop Records Table */}
        <div className="overflow-x-auto hidden md:block">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500 uppercase text-[10px] font-bold tracking-wider">
                <th
                  className="py-3 px-6 cursor-pointer hover:text-slate-900"
                  onClick={() => handleSort('receiptNumber')}
                >
                  <div className="flex items-center gap-1.5">
                    <span>Receipt / Ref</span>
                    <ArrowUpDown className="w-3 h-3 text-slate-400" />
                  </div>
                </th>
                <th
                  className="py-3 px-4 cursor-pointer hover:text-slate-900"
                  onClick={() => handleSort('paymentDate')}
                >
                  <div className="flex items-center gap-1.5">
                    <span>Date</span>
                    <ArrowUpDown className="w-3 h-3 text-slate-400" />
                  </div>
                </th>
                <th
                  className="py-3 px-4 cursor-pointer hover:text-slate-900"
                  onClick={() => handleSort('tenantName')}
                >
                  <div className="flex items-center gap-1.5">
                    <span>Salon Client</span>
                    <ArrowUpDown className="w-3 h-3 text-slate-400" />
                  </div>
                </th>
                <th className="py-3 px-4">Account & Method</th>
                <th className="py-3 px-4">Allocation Target</th>
                <th
                  className="py-3 px-4 text-right cursor-pointer hover:text-slate-900"
                  onClick={() => handleSort('amountPaisa')}
                >
                  <div className="flex items-center justify-end gap-1.5">
                    <span>Amount (PKR)</span>
                    <ArrowUpDown className="w-3 h-3 text-slate-400" />
                  </div>
                </th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-6 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-sans">
              {sortedPayments.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400 text-xs">
                    No payment records found matching the active filters.
                  </td>
                </tr>
              ) : (
                sortedPayments.map((pay) => {
                  const tenant = state.tenants.find((t) => t.id === pay.tenantId);
                  const account = state.accounts.find((a) => a.id === pay.accountId);
                  const allocInfo = getPaymentAllocationInfo(pay);

                  return (
                    <tr
                      key={pay.id}
                      className="hover:bg-slate-50/70 transition-colors group cursor-pointer"
                      onClick={() => setSelectedPaymentDetail(pay)}
                    >
                      {/* Receipt & Ref */}
                      <td className="py-3.5 px-6">
                        <div className="font-mono font-bold text-slate-900 flex items-center gap-1.5">
                          <span>{pay.receiptNumber}</span>
                          {pay.proofId && (
                            <span className="text-[9px] px-1.5 py-0.2 rounded font-sans font-bold bg-[#9D2558]/10 text-[#9D2558] border border-[#9D2558]/20">
                              Proof Verified
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          Ref: {pay.referenceNumber || 'Cash Counter'}
                        </div>
                      </td>

                      {/* Payment Date */}
                      <td className="py-3.5 px-4 font-medium text-slate-800 whitespace-nowrap">
                        {formatDisplayDate(pay.paymentDate)}
                      </td>

                      {/* Salon Client */}
                      <td className="py-3.5 px-4">
                        <Link
                          to={`/tenants/${pay.tenantId}`}
                          onClick={(e) => e.stopPropagation()}
                          className="font-bold text-slate-900 hover:text-[#9D2558] flex items-center gap-1 group-hover:underline"
                        >
                          <span>{tenant?.name || pay.tenantId}</span>
                        </Link>
                        <div className="text-[10px] text-slate-400">
                          {tenant?.owner?.city || 'Pakistan'}
                        </div>
                      </td>

                      {/* Account & Method */}
                      <td className="py-3.5 px-4">
                        <div className="text-xs font-semibold text-slate-800">
                          {account?.name || pay.accountId}
                        </div>
                        <div className="text-[10px] text-slate-500 flex items-center gap-1.5">
                          <span className="font-mono text-slate-400">
                            {account?.accountNumberMasked}
                          </span>
                          <span>•</span>
                          <span className="font-semibold text-slate-600">
                            {pay.method.replace(/_/g, ' ')}
                          </span>
                        </div>
                      </td>

                      {/* Allocation Target */}
                      <td className="py-3.5 px-4">
                        {allocInfo.type === 'INVOICE' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#9D2558]/10 text-[#9D2558] border border-[#9D2558]/20 font-mono">
                            <Receipt className="w-3 h-3" />
                            {allocInfo.label}
                          </span>
                        ) : allocInfo.type === 'ADVANCE' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                            <Wallet className="w-3 h-3" />
                            Customer Advance
                          </span>
                        ) : allocInfo.type === 'FLOAT' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                            <Clock className="w-3 h-3" />
                            Uncleared Float
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">
                            {allocInfo.label}
                          </span>
                        )}
                      </td>

                      {/* Amount */}
                      <td className="py-3.5 px-4 text-right font-semibold text-slate-900 tabular-nums">
                        {formatPKR(pay.amountPaisa)}
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4 text-center">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            pay.status === 'CLEARED'
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : pay.status === 'PENDING_CLEARANCE'
                              ? 'bg-amber-50 text-amber-800 border border-amber-200'
                              : 'bg-rose-50 text-rose-800 border border-rose-200'
                          }`}
                        >
                          {pay.status === 'CLEARED' ? (
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          ) : pay.status === 'PENDING_CLEARANCE' ? (
                            <Clock className="w-3 h-3 text-amber-600" />
                          ) : (
                            <AlertTriangle className="w-3 h-3 text-rose-600" />
                          )}
                          <span>{pay.status.replace(/_/g, ' ')}</span>
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-6 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedPaymentDetail(pay);
                            }}
                            className="px-2.5 py-1 rounded-lg text-slate-500 hover:text-[#9D2558] hover:bg-[#9D2558]/10 text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>View</span>
                          </button>
                          {pay.status === 'CLEARED' && (
                            <>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setRefundModalPayment(pay);
                                }}
                                disabled={(pay.amountPaisa - (pay.refundedAmountPaisa || 0)) <= 0}
                                className="px-2 py-1 rounded-lg text-amber-700 hover:text-amber-800 hover:bg-amber-100 disabled:opacity-30 disabled:cursor-not-allowed text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1"
                                title="Issue Cash/Bank Refund"
                              >
                                <RotateCcw className="w-3 h-3 text-amber-600" />
                                <span>Refund</span>
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setReversalModalPayment(pay);
                                }}
                                className="px-2 py-1 rounded-lg text-rose-600 hover:text-rose-700 hover:bg-rose-50 text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1"
                                title="Reverse Transaction"
                              >
                                <span>Reverse</span>
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Responsive Mobile Cards View */}
        <div className="md:hidden divide-y divide-slate-100">
          {sortedPayments.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              No payments match active filters.
            </div>
          ) : (
            sortedPayments.map((pay) => {
              const tenant = state.tenants.find((t) => t.id === pay.tenantId);
              const account = state.accounts.find((a) => a.id === pay.accountId);
              const allocInfo = getPaymentAllocationInfo(pay);

              return (
                <div
                  key={pay.id}
                  onClick={() => setSelectedPaymentDetail(pay)}
                  className="p-4 space-y-2.5 hover:bg-slate-50 active:bg-slate-100 cursor-pointer"
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <div className="font-mono font-bold text-xs text-slate-900">
                        {pay.receiptNumber}
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono">
                        Ref: {pay.referenceNumber || 'Cash'}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono font-bold text-sm text-[#9D2558]">
                        {formatPKR(pay.amountPaisa)}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {formatDisplayDate(pay.paymentDate)}
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-between items-center text-xs">
                    <span className="font-bold text-slate-800">{tenant?.name}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        pay.status === 'CLEARED'
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border border-amber-200'
                      }`}
                    >
                      {pay.status.replace(/_/g, ' ')}
                    </span>
                  </div>

                  <div className="flex justify-between items-center text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                    <span>
                      {account?.name} ({pay.method})
                    </span>
                    <span className="font-semibold text-slate-700">{allocInfo.label}</span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer Summary Bar */}
        <div className="px-6 py-3.5 border-t border-slate-200/80 bg-slate-50/50 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <div>
            Showing <strong className="text-slate-800">{sortedPayments.length}</strong> of{' '}
            <strong className="text-slate-800">{state.payments.length}</strong> recorded payment transactions
          </div>
          <div className="font-mono text-slate-700 font-semibold">
            Filtered Total:{' '}
            <span className="text-[#9D2558] font-bold">
              {formatPKR(sortedPayments.reduce((s, p) => addPaisa(s, p.amountPaisa), 0))}
            </span>
          </div>
        </div>
      </div>

      {/* Payment Receipt / Detail Modal */}
      {currentPayment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md">
          <div className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 bg-slate-50 border-b border-slate-200">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#9D2558]/10 text-[#9D2558] flex items-center justify-center">
                  <Receipt className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900">Payment Transaction Receipt</div>
                  <div className="text-[10px] text-slate-500">Official Platform Collection Voucher</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPaymentDetail(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Details */}
            <div className="p-6 space-y-4 text-xs">
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-500">Receipt Number:</span>
                  <span className="font-mono font-bold text-slate-900">
                    {currentPayment.receiptNumber}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Payment Date:</span>
                  <span className="font-semibold text-slate-800">
                    {currentPayment.paymentDate}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Amount Received:</span>
                  <span className="font-mono font-bold text-sm text-[#9D2558]">
                    {formatPKR(currentPayment.amountPaisa)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Payment Method:</span>
                  <span className="font-semibold text-slate-800">
                    {currentPayment.method.replace(/_/g, ' ')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Reference / Txn #:</span>
                  <span className="font-mono text-slate-800">
                    {currentPayment.referenceNumber || 'N/A'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Clearance Status:</span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                      currentPayment.status === 'CLEARED'
                        ? 'bg-emerald-100 text-emerald-800'
                        : currentPayment.status === 'PENDING_CLEARANCE'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {currentPayment.status.replace(/_/g, ' ')}
                  </span>
                </div>

                {/* Refund information if any */}
                {Boolean(currentPayment.refundedAmountPaisa && currentPayment.refundedAmountPaisa > 0) && (
                  <div className="pt-2 border-t border-slate-200 space-y-1.5">
                    <div className="flex justify-between text-amber-900 bg-amber-50 p-2 rounded-xl border border-amber-200">
                      <span className="font-semibold flex items-center gap-1">
                        <RotateCcw className="w-3.5 h-3.5 text-amber-700" /> Total Refunded:
                      </span>
                      <span className="font-mono font-bold">
                        -{formatPKR(currentPayment.refundedAmountPaisa || 0)}
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-600 px-1">
                      <span>Remaining Refundable Balance:</span>
                      <span className="font-mono font-bold text-slate-900">
                        {formatPKR(currentPayment.amountPaisa - (currentPayment.refundedAmountPaisa || 0))}
                      </span>
                    </div>
                  </div>
                )}

                {/* Reversal metadata if reversed */}
                {currentPayment.status === 'REVERSED' && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 space-y-1 mt-2">
                    <div className="font-bold flex items-center gap-1 text-[11px] uppercase tracking-wider text-rose-800">
                      <AlertTriangle className="w-3.5 h-3.5" /> Transaction Reversed
                    </div>
                    <div className="text-xs">
                      Reason: <span className="font-semibold">{currentPayment.reversalReason || 'Reversed by operator'}</span>
                    </div>
                    <div className="text-[11px] text-rose-700">
                      Reversed by {currentPayment.reversedBy || 'Authorized Operator'} on {currentPayment.reversedAt || 'N/A'}
                    </div>
                  </div>
                )}
              </div>

              {/* Account details */}
              <div className="text-slate-600 space-y-1">
                <div>
                  Receiving Account:{' '}
                  <strong className="text-slate-800">
                    {state.accounts.find((a) => a.id === currentPayment.accountId)?.name}
                  </strong>
                </div>
                <div>
                  Payer (Salon Client):{' '}
                  <strong className="text-slate-800">
                    {state.tenants.find((t) => t.id === currentPayment.tenantId)?.name}
                  </strong>
                </div>
                {currentPayment.idempotencyKey && (
                  <div className="text-[10px] text-slate-400 font-mono">
                    Audit Idempotency: {currentPayment.idempotencyKey}
                  </div>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
              {currentPayment.status === 'CLEARED' ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setRefundModalPayment(currentPayment);
                    }}
                    disabled={(currentPayment.amountPaisa - (currentPayment.refundedAmountPaisa || 0)) <= 0}
                    className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-amber-700" />
                    <span>Issue Refund</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReversalModalPayment(currentPayment);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                    <span>Reverse Payment</span>
                  </button>
                </div>
              ) : (
                <div />
              )}
              <button
                type="button"
                onClick={() => setSelectedPaymentDetail(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-white text-xs font-bold hover:bg-slate-900 transition-colors cursor-pointer"
              >
                Close Receipt
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Standalone Refund Modal */}
      {refundModalPayment && (
        <IssueRefundModal
          payment={refundModalPayment}
          isOpen={!!refundModalPayment}
          onClose={() => setRefundModalPayment(null)}
        />
      )}

      {/* Standalone Reversal Modal */}
      {reversalModalPayment && (
        <ReversePaymentModal
          payment={reversalModalPayment}
          isOpen={!!reversalModalPayment}
          onClose={() => setReversalModalPayment(null)}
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
