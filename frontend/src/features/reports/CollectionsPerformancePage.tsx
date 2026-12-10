/**
 * SalonSys SaaS Platform Portal — Report 12: Collections & Payment Performance (Batch 9B)
 *
 * Implements cash collection efficiency, method channels, and realization analytics:
 * - Total cleared collections, customer advances received, and uncleared pending float
 * - Strict Invariant: Cash Collection Rate % vs Invoice Settlement Rate % (never conflated)
 * - Channel distribution: Online Bank Transfers, Cash, JazzCash, EasyPaisa
 * - Deposit account breakdown: Meezan Bank, HBL, Head Office Cash Drawer, Wallets
 * - Full CSV and Print/PDF export integration
 */

import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  DollarSign,
  Landmark,
  Wallet,
  Clock,
  CheckCircle2,
  AlertCircle,
  ChevronLeft,
  Calendar,
  Building2,
  Search,
  Filter,
  ArrowRight,
  TrendingUp,
  Percent,
  Layers,
  Sparkles,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import { usePlatformStore } from '../../store/PlatformStore';
import { ReportDateFilter } from '../../domain/types';
import { calculateCollectionsPerformanceReport } from '../../domain/calculations/reports';
import { formatPKR } from '../../domain/calculations/money';
import { ReportFilterToolbar } from './components/ReportFilterToolbar';
import { ReportExportModal } from './components/ReportExportModal';
import { exportToCSV, exportToExcel, exportToPDF, ReportExportMetadata } from './utils/exportUtils';

export function CollectionsPerformancePage() {
  const { state } = usePlatformStore();

  const [filter, setFilter] = useState<ReportDateFilter>({
    preset: 'ALL_TIME',
  });
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedMethod, setSelectedMethod] = useState<string>('ALL');
  const [selectedAccountId, setSelectedAccountId] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);

  // Compute report data
  const report = useMemo(() => {
    return calculateCollectionsPerformanceReport(state, filter, {
      method: selectedMethod !== 'ALL' ? selectedMethod : undefined,
      accountId: selectedAccountId !== 'ALL' ? selectedAccountId : undefined,
      status: selectedStatus !== 'ALL' ? selectedStatus : undefined,
    });
  }, [state, filter, selectedMethod, selectedAccountId, selectedStatus]);

  // Apply client-side search
  const filteredItems = useMemo(() => {
    if (!searchTerm.trim()) return report.items;
    const term = searchTerm.toLowerCase();
    return report.items.filter(
      (item) =>
        item.receiptNumber.toLowerCase().includes(term) ||
        item.tenantName.toLowerCase().includes(term) ||
        item.referenceNumber.toLowerCase().includes(term) ||
        item.accountName.toLowerCase().includes(term)
    );
  }, [report.items, searchTerm]);

  const exportMetadata: ReportExportMetadata = {
    title: 'Collections & Payment Channel Performance',
    dateRange: `As of ${report.asOfDate} (${report.periodLabel})`,
    asOfDate: report.asOfDate,
    accountContext: selectedAccountId !== 'ALL' ? (state.accounts.find((a) => a.id === selectedAccountId)?.name || selectedAccountId) : 'All Accounts',
    generatedBy: 'Super Administrator',
  };

  // Printable modal rows
  const printHeaders = [
    'Receipt #',
    'Date',
    'Salon Name',
    'Method',
    'Account',
    'Amount (PKR)',
    'Settled Invoices',
    'Advance Khata',
    'Status',
  ];

  const printRows = filteredItems.map((i) => [
    i.receiptNumber,
    i.paymentDate,
    i.tenantName,
    i.method,
    i.accountName,
    formatPKR(i.amountPaisa),
    formatPKR(i.invoiceSettledPaisa),
    formatPKR(i.advanceDepositedPaisa),
    i.status,
  ]);

  const grandTotals = [
    'Total Collections',
    '-',
    `${filteredItems.length} Receipts`,
    '-',
    '-',
    formatPKR(filteredItems.reduce((s, i) => s + (i.status === 'CLEARED' ? i.amountPaisa : 0), 0)),
    formatPKR(filteredItems.reduce((s, i) => s + (i.status === 'CLEARED' ? i.invoiceSettledPaisa : 0), 0)),
    formatPKR(filteredItems.reduce((s, i) => s + (i.status === 'CLEARED' ? i.advanceDepositedPaisa : 0), 0)),
    '-',
  ];

  // CSV Export Handler
  const handleExportCSV = () => {
    const headers = [
      'Receipt #',
      'Payment Date',
      'Salon Name',
      'Plan Code',
      'Method',
      'Receiving Account',
      'Reference #',
      'Amount (PKR)',
      'Invoice Settled (PKR)',
      'Advance Deposited (PKR)',
      'Refunded (PKR)',
      'Status',
    ];

    const rows = filteredItems.map((i) => [
      i.receiptNumber,
      i.paymentDate,
      i.tenantName,
      i.planCode,
      i.method,
      i.accountName,
      i.referenceNumber,
      (i.amountPaisa / 100).toFixed(2),
      (i.invoiceSettledPaisa / 100).toFixed(2),
      (i.advanceDepositedPaisa / 100).toFixed(2),
      (i.refundedPaisa / 100).toFixed(2),
      i.status,
    ]);

    exportToCSV('Collections_Performance_Report', headers, rows, exportMetadata);
  };

  // Export Excel Handler
  const handleExportExcel = () => {
    exportToExcel('Collections_Performance_Report', printHeaders, printRows, exportMetadata, grandTotals);
  };

  // Export PDF Handler
  const handleExportPDF = () => {
    exportToPDF('Collections_Performance_Report', printHeaders, printRows, exportMetadata, grandTotals, [
      { label: 'Cleared Collections', value: formatPKR(report.totalClearedCollectionsPaisa) },
      { label: 'Advances in Trust', value: formatPKR(report.customerAdvancesReceivedPaisa) },
      { label: 'Cash Collection Efficiency', value: `${report.cashCollectionRatePercent}%` },
      { label: 'Pending Float', value: formatPKR(report.pendingFloatPaisa) },
    ]);
  };

  return (
    <div className="w-full min-w-0 space-y-6 pb-12 font-sans">
      {/* 1. Header Navigation & Title */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <Link
              to="/reports"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#9D2558] hover:text-[#801D48] hover:underline"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Reports Center
            </Link>
            <span className="text-slate-300">/</span>
            <span className="text-xs font-medium text-slate-500">Collections Performance</span>
          </div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Collections &amp; Payment Performance Report
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#9D2558]/10 text-[#9D2558] border border-[#9D2558]/20">
              Report 12
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Cash collection rate vs invoice settlement rate, uncleared float, payment channels, and deposit accounts.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-600 bg-white px-3.5 py-2 rounded-2xl border border-slate-200 shadow-xs shrink-0">
          <Calendar className="w-4 h-4 text-[#9D2558]" />
          <span>Cutoff As-Of Date: <strong className="font-mono text-slate-900">{report.asOfDate}</strong></span>
        </div>
      </div>

      {/* 2. Consolidated Filter Toolbar */}
      <ReportFilterToolbar
        filter={filter}
        onFilterChange={setFilter}
        searchTerm={searchTerm}
        onSearchChange={setSearchTerm}
        searchPlaceholder="Search receipt #, salon, or ref #..."
        onExportExcel={handleExportExcel}
        onExportPDF={handleExportPDF}
        onExportCSV={handleExportCSV}
        onPrint={() => setIsPrintModalOpen(true)}
      >
        <select
          value={selectedMethod}
          onChange={(e) => setSelectedMethod(e.target.value)}
          aria-label="Filter by payment method"
          className="px-3 py-2 rounded-xl text-xs font-bold border border-slate-200 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20"
        >
          <option value="ALL">All Methods</option>
          <option value="BANK_TRANSFER">Bank Transfer</option>
          <option value="CASH">Cash in Hand</option>
          <option value="JAZZCASH">JazzCash</option>
          <option value="EASYPAISA">EasyPaisa</option>
        </select>

        <select
          value={selectedAccountId}
          onChange={(e) => setSelectedAccountId(e.target.value)}
          aria-label="Filter by account"
          className="px-3 py-2 rounded-xl text-xs font-bold border border-slate-200 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20"
        >
          <option value="ALL">All Accounts</option>
          {state.accounts.map((acc) => (
            <option key={acc.id} value={acc.id}>
              {acc.name}
            </option>
          ))}
        </select>

        <select
          value={selectedStatus}
          onChange={(e) => setSelectedStatus(e.target.value)}
          aria-label="Filter by status"
          className="px-3 py-2 rounded-xl text-xs font-bold border border-slate-200 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20"
        >
          <option value="ALL">All Statuses</option>
          <option value="CLEARED">Cleared</option>
          <option value="PENDING_CLEARANCE">Pending Float</option>
          <option value="REVERSED">Reversed</option>
        </select>
      </ReportFilterToolbar>

      {/* 3. Compact Metric Summary Strip & Method Channels */}
      <div className="space-y-3">
        <div className="px-5 py-3.5 rounded-2xl bg-white border border-slate-200/80 shadow-xs flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-6 divide-x divide-slate-100 text-xs">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold shrink-0">
                <DollarSign className="w-4 h-4 text-emerald-600" />
              </div>
              <div>
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Total Cleared Cash</div>
                <div className="text-sm font-bold text-emerald-700 font-sans tabular-nums">
                  {formatPKR(report.totalClearedCollectionsPaisa)}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 pl-6">
              <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center font-bold shrink-0">
                <TrendingUp className="w-4 h-4" />
              </div>
              <div>
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Cash Collection Rate</div>
                <div className="text-sm font-bold text-blue-900 font-sans tabular-nums">
                  {report.cashCollectionRatePercent}%
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 pl-6">
              <div className="w-8 h-8 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold shrink-0">
                <Percent className="w-4 h-4" />
              </div>
              <div>
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Invoice Settlement Rate</div>
                <div className="text-sm font-bold text-indigo-900 font-sans tabular-nums">
                  {report.invoiceSettlementRatePercent}%
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 pl-6">
              <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center font-bold shrink-0">
                <Clock className="w-4 h-4" />
              </div>
              <div>
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Uncleared Float / Proofs</div>
                <div className="text-sm font-bold text-amber-900 font-sans tabular-nums">
                  {formatPKR(report.pendingFloatPaisa)}
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
            <span className="text-xs font-bold text-slate-600 bg-slate-50 px-2.5 py-1 rounded-xl border border-slate-200">
              {filteredItems.length} Receipts
            </span>
          </div>
        </div>

        {/* Quick Channel Filter Buttons */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {report.byMethod.map((m) => (
            <button
              key={m.method}
              type="button"
              onClick={() => setSelectedMethod(selectedMethod === m.method ? 'ALL' : m.method)}
              className={`px-3 py-2 rounded-xl text-left border transition-all cursor-pointer ${
                selectedMethod === m.method
                  ? 'bg-[#9D2558]/5 border-[#9D2558] ring-2 ring-[#9D2558]/20'
                  : 'bg-white hover:bg-slate-50 border-slate-200/80 shadow-2xs'
              }`}
            >
              <div className="text-[10px] font-bold uppercase text-slate-500 truncate">{m.label}</div>
              <div className="text-xs font-bold tabular-nums text-slate-900 mt-0.5">{formatPKR(m.amountPaisa)}</div>
            </button>
          ))}
        </div>
      </div>

      {/* 6. Detailed Collections Table */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <h2 className="text-sm font-bold text-slate-900 tracking-tight">
              Payment & Collections Audit Register
            </h2>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600">
              {filteredItems.length} Receipts
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/75 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                <th className="py-3.5 px-4">Receipt # & Date</th>
                <th className="py-3.5 px-4">Salon Name</th>
                <th className="py-3.5 px-4">Payment Channel & Account</th>
                <th className="py-3.5 px-4">Reference #</th>
                <th className="py-3.5 px-4 text-right">Total Amount (PKR)</th>
                <th className="py-3.5 px-4 text-right">Settled Invoices</th>
                <th className="py-3.5 px-4 text-right">Advance Khata</th>
                <th className="py-3.5 px-4 text-center">Status</th>
                <th className="py-3.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-12 text-slate-400">
                    No payment records match the specified filters.
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => {
                  let statusBadge = (
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-600">
                      {item.status}
                    </span>
                  );
                  if (item.status === 'CLEARED') {
                    statusBadge = (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        Cleared
                      </span>
                    );
                  } else if (item.status === 'PENDING_CLEARANCE') {
                    statusBadge = (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                        Pending Float
                      </span>
                    );
                  } else if (item.status === 'REVERSED') {
                    statusBadge = (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                        Reversed
                      </span>
                    );
                  }

                  return (
                    <tr key={item.paymentId} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-900 text-[11px]">
                          {item.receiptNumber}
                        </div>
                        <div className="text-[11px] tabular-nums text-slate-400 mt-0.5">
                          {item.paymentDate}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-900">{item.tenantName}</div>
                        <span className="text-[10px] text-[#9D2558] font-semibold">{item.planCode}</span>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-800">{item.method}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{item.accountName}</div>
                      </td>

                      <td className="py-3.5 px-4 tabular-nums text-slate-600 text-[11px]">
                        {item.referenceNumber}
                      </td>

                      <td className="py-3.5 px-4 text-right font-bold text-slate-900 tabular-nums">
                        {formatPKR(item.amountPaisa)}
                      </td>

                      <td className="py-3.5 px-4 text-right text-emerald-700 tabular-nums font-semibold">
                        {formatPKR(item.invoiceSettledPaisa)}
                      </td>

                      <td className="py-3.5 px-4 text-right text-indigo-700 tabular-nums font-semibold">
                        {formatPKR(item.advanceDepositedPaisa)}
                      </td>

                      <td className="py-3.5 px-4 text-center">
                        {statusBadge}
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <Link
                          to="/billing/payments"
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#9D2558] hover:text-[#801D48] hover:underline"
                        >
                          Details
                          <ArrowRight className="w-3 h-3" />
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 7. Export / Print Modal */}
      <ReportExportModal
        isOpen={isPrintModalOpen}
        onClose={() => setIsPrintModalOpen(false)}
        title="Collections & Payment Performance Report"
        periodLabel={`Cutoff: ${report.asOfDate} (${report.periodLabel})`}
        asOfDate={report.asOfDate}
        summaryKPIs={[
          { label: 'Cleared Collections', value: formatPKR(report.totalClearedCollectionsPaisa) },
          { label: 'Advances in Trust', value: formatPKR(report.customerAdvancesReceivedPaisa) },
          { label: 'Cash Collection Efficiency', value: `${report.cashCollectionRatePercent}%` },
          { label: 'Pending Float', value: formatPKR(report.pendingFloatPaisa) },
        ]}
        headers={printHeaders}
        rows={printRows}
        grandTotals={grandTotals}
        onDownloadExcel={handleExportExcel}
        onDownloadPDF={handleExportPDF}
        onDownloadCSV={handleExportCSV}
      />
    </div>
  );
}
