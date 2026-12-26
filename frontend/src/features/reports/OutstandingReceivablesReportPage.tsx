/**
 * SalonSys SaaS Platform Portal — Report 6: Outstanding & Receivables Aging Report
 *
 * Implements master accounts receivable aging schedule:
 * - 5 standardized aging buckets: Current, 1–30, 31–60, 61–90, and 90+ days overdue
 * - Strict segregation of unapplied customer advances (held in trust as liabilities, never netted)
 * - Filterable by As-Of Date, Aging Bucket, and Client / Salon
 * - Deep drill-downs to Invoice Details, Receive Payment, and Client Ledgers
 * - Full CSV and Print/PDF export integration
 */

import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Clock,
  AlertCircle,
  AlertTriangle,
  ChevronLeft,
  Calendar,
  Building2,
  ExternalLink,
  ShieldCheck,
  CheckCircle2,
  DollarSign,
  Layers,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import { usePlatformStore } from '../../store/PlatformStore';
import { ReportDateFilter } from '../../domain/types';
import { calculateOutstandingReceivablesReport } from '../../domain/calculations/reports';
import { formatPKR } from '../../domain/calculations/money';
import { ReportFilterToolbar } from './components/ReportFilterToolbar';
import { ReportExportModal } from './components/ReportExportModal';
import { exportToCSV, exportToExcel, exportToPDF, ReportExportMetadata } from './utils/exportUtils';

export function OutstandingReceivablesReportPage() {
  const { state } = usePlatformStore();

  const [filter, setFilter] = useState<ReportDateFilter>({
    preset: 'ALL_TIME',
  });
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedTenantId, setSelectedTenantId] = useState<string>('ALL');
  const [selectedBucket, setSelectedBucket] = useState<string>('ALL');
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);

  // Compute report data
  const report = useMemo(() => {
    return calculateOutstandingReceivablesReport(state, filter, {
      tenantId: selectedTenantId !== 'ALL' ? selectedTenantId : undefined,
      agingBucket: selectedBucket !== 'ALL' ? selectedBucket : undefined,
    });
  }, [state, filter, selectedTenantId, selectedBucket]);

  // Apply search filtering
  const filteredItems = useMemo(() => {
    if (!searchTerm.trim()) return report.items;
    const term = searchTerm.toLowerCase();
    return report.items.filter(
      (item) =>
        item.invoiceNumber.toLowerCase().includes(term) ||
        item.tenantName.toLowerCase().includes(term) ||
        item.planCode.toLowerCase().includes(term)
    );
  }, [report.items, searchTerm]);

  const exportMetadata: ReportExportMetadata = {
    title: 'Accounts Receivable Aging Schedule',
    dateRange: `As of ${report.asOfDate}`,
    asOfDate: report.asOfDate,
    clientContext: selectedTenantId !== 'ALL' ? (state.tenants.find((t) => t.id === selectedTenantId)?.name || selectedTenantId) : 'All Clients',
    generatedBy: 'Super Administrator',
  };

  // Printable modal rows
  const printHeaders = [
    'Invoice #',
    'Client / Salon',
    'Due Date',
    'Days Past Due',
    'Aging Bucket',
    'Total Amount',
    'Paid / Settled',
    'Outstanding',
    'Advance Held',
  ];

  const printRows = filteredItems.map((i) => [
    i.invoiceNumber,
    i.tenantName,
    i.dueDate,
    `${i.daysPastDue}d`,
    i.agingBucket.replace('DAYS_', '').replace('_', '-'),
    formatPKR(i.totalPaisa),
    formatPKR(i.paidPaisa + i.advanceAppliedPaisa + i.creditNotePaisa),
    formatPKR(i.outstandingPaisa),
    formatPKR(i.unappliedAdvancePaisa),
  ]);

  const grandTotals = [
    'Total / Fleet',
    `${filteredItems.length} Invoices`,
    '-',
    '-',
    '-',
    '-',
    '-',
    formatPKR(report.buckets.totalOutstandingPaisa),
    formatPKR(report.totalUnappliedAdvancesPaisa),
  ];

  // Export CSV Handler
  const handleExportCSV = () => {
    const headers = [
      'Invoice #',
      'Client / Salon',
      'Plan Code',
      'Issue Date',
      'Due Date',
      'Days Past Due',
      'Aging Bucket',
      'Invoice Total (PKR)',
      'Cash Paid (PKR)',
      'Credit Notes (PKR)',
      'Advance Applied (PKR)',
      'Outstanding Balance (PKR)',
      'Unapplied Advance Held (PKR)',
    ];

    const rows = filteredItems.map((i) => [
      i.invoiceNumber,
      i.tenantName,
      i.planCode,
      i.issueDate,
      i.dueDate,
      i.daysPastDue,
      i.agingBucket,
      (i.totalPaisa / 100).toFixed(2),
      (i.paidPaisa / 100).toFixed(2),
      (i.creditNotePaisa / 100).toFixed(2),
      (i.advanceAppliedPaisa / 100).toFixed(2),
      (i.outstandingPaisa / 100).toFixed(2),
      (i.unappliedAdvancePaisa / 100).toFixed(2),
    ]);

    exportToCSV('Receivables_Aging_Report', headers, rows, exportMetadata);
  };

  // Export Excel Handler
  const handleExportExcel = () => {
    exportToExcel('Receivables_Aging_Report', printHeaders, printRows, exportMetadata, grandTotals);
  };

  // Export PDF Handler
  const handleExportPDF = () => {
    exportToPDF('Receivables_Aging_Report', printHeaders, printRows, exportMetadata, grandTotals, [
      { label: 'Total Outstanding AR', value: formatPKR(report.buckets.totalOutstandingPaisa) },
      { label: 'Total Overdue (1+ Days)', value: formatPKR(report.buckets.totalOverduePaisa) },
      { label: 'Current Receivables', value: formatPKR(report.buckets.currentPaisa) },
      { label: 'Customer Advances Held', value: formatPKR(report.totalUnappliedAdvancesPaisa) },
    ]);
  };

  return (
    <div className="w-full min-w-0 space-y-6 pb-12 font-sans">
      {/* 1. Top Breadcrumb & Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            to="/reports"
            className="p-2.5 rounded-2xl bg-white border border-slate-200 text-slate-500 hover:text-[#9D2558] hover:border-[#9D2558]/30 hover:bg-[#9D2558]/5 transition-all shadow-sm cursor-pointer"
            title="Back to Reports Center"
          >
            <ChevronLeft className="w-5 h-5" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-amber-50 text-amber-700 border border-amber-200">
                Report 6 • Credit & Khata
              </span>
              <span className="text-xs text-slate-500 font-medium">
                As of Date: {report.asOfDate}
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 mt-0.5">
              Outstanding & Receivables Aging Report
            </h1>
          </div>
        </div>
      </div>

      {/* 2. Filter Toolbar */}
      <ReportFilterToolbar
        filter={filter}
        onFilterChange={setFilter}
        searchTerm={searchTerm}
        onSearchChange={setSearchTerm}
        searchPlaceholder="Search invoice #, client name, plan..."
        onExportExcel={handleExportExcel}
        onExportPDF={handleExportPDF}
        onExportCSV={handleExportCSV}
        onPrint={() => setIsPrintModalOpen(true)}
      >
        {/* Bucket Dropdown Filter */}
        <select
          value={selectedBucket}
          onChange={(e) => setSelectedBucket(e.target.value)}
          aria-label="Filter by aging bucket"
          className="px-3 py-2 rounded-xl text-xs font-bold border border-slate-200 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20"
        >
          <option value="ALL">All Aging Buckets</option>
          <option value="CURRENT">Current (Not Yet Due)</option>
          <option value="DAYS_1_30">1–30 Days Overdue</option>
          <option value="DAYS_31_60">31–60 Days Overdue</option>
          <option value="DAYS_61_90">61–90 Days Overdue</option>
          <option value="DAYS_90_PLUS">90+ Days Overdue</option>
        </select>

        {/* Client Filter */}
        <select
          value={selectedTenantId}
          onChange={(e) => setSelectedTenantId(e.target.value)}
          aria-label="Filter by client"
          className="px-3 py-2 rounded-xl text-xs font-bold border border-slate-200 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20"
        >
          <option value="ALL">All Salons / Clients</option>
          {state.tenants.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </ReportFilterToolbar>

      {/* 3. Compact Metric Summary Strip & 5-Bucket Quick Selector */}
      <div className="space-y-3">
        <div className="px-5 py-3.5 rounded-2xl bg-white border border-slate-200/80 shadow-xs flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-6 divide-x divide-slate-100 text-xs">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4" />
              </div>
              <div>
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Total Outstanding (AR)</div>
                <div className="text-sm font-bold text-slate-900 font-sans tabular-nums">
                  {formatPKR(report.buckets.totalOutstandingPaisa)}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 pl-6">
              <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <AlertCircle className="w-4 h-4" />
              </div>
              <div>
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Overdue Amount (1+ Days)</div>
                <div className="text-sm font-bold text-rose-600 font-sans tabular-nums">
                  {formatPKR(report.buckets.totalOverduePaisa)}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 pl-6">
              <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <div>
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Current (Within Term)</div>
                <div className="text-sm font-bold text-emerald-600 font-sans tabular-nums">
                  {formatPKR(report.buckets.currentPaisa)}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 pl-6">
              <div className="w-8 h-8 rounded-xl bg-[#9D2558]/10 text-[#9D2558] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div>
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Customer Advances Held</div>
                <div className="text-sm font-bold text-[#9D2558] font-sans tabular-nums">
                  {formatPKR(report.totalUnappliedAdvancesPaisa)}
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
            <span className="text-xs font-bold text-slate-600 bg-slate-50 px-2.5 py-1 rounded-xl border border-slate-200">
              {filteredItems.length} Invoices
            </span>
          </div>
        </div>

        {/* 5-Bucket Quick Selector */}
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-2.5">
          <button
            type="button"
            onClick={() => setSelectedBucket(selectedBucket === 'CURRENT' ? 'ALL' : 'CURRENT')}
            className={`px-3 py-2 rounded-xl border text-left transition-all cursor-pointer ${
              selectedBucket === 'CURRENT'
                ? 'bg-emerald-50 border-emerald-300 ring-2 ring-emerald-400/20'
                : 'bg-white hover:bg-slate-50 border-slate-200/80 shadow-2xs'
            }`}
          >
            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 block truncate">Current (0d)</span>
            <span className="text-xs font-bold tabular-nums text-slate-900 block">{formatPKR(report.buckets.currentPaisa)}</span>
          </button>

          <button
            type="button"
            onClick={() => setSelectedBucket(selectedBucket === 'DAYS_1_30' ? 'ALL' : 'DAYS_1_30')}
            className={`px-3 py-2 rounded-xl border text-left transition-all cursor-pointer ${
              selectedBucket === 'DAYS_1_30'
                ? 'bg-amber-50 border-amber-300 ring-2 ring-amber-400/20'
                : 'bg-white hover:bg-slate-50 border-slate-200/80 shadow-2xs'
            }`}
          >
            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 block truncate">1–30 Days</span>
            <span className="text-xs font-bold tabular-nums text-slate-900 block">{formatPKR(report.buckets.days1To30Paisa)}</span>
          </button>

          <button
            type="button"
            onClick={() => setSelectedBucket(selectedBucket === 'DAYS_31_60' ? 'ALL' : 'DAYS_31_60')}
            className={`px-3 py-2 rounded-xl border text-left transition-all cursor-pointer ${
              selectedBucket === 'DAYS_31_60'
                ? 'bg-orange-50 border-orange-300 ring-2 ring-orange-400/20'
                : 'bg-white hover:bg-slate-50 border-slate-200/80 shadow-2xs'
            }`}
          >
            <span className="text-[10px] font-bold uppercase tracking-wider text-orange-700 block truncate">31–60 Days</span>
            <span className="text-xs font-bold tabular-nums text-slate-900 block">{formatPKR(report.buckets.days31To60Paisa)}</span>
          </button>

          <button
            type="button"
            onClick={() => setSelectedBucket(selectedBucket === 'DAYS_61_90' ? 'ALL' : 'DAYS_61_90')}
            className={`px-3 py-2 rounded-xl border text-left transition-all cursor-pointer ${
              selectedBucket === 'DAYS_61_90'
                ? 'bg-rose-50 border-rose-300 ring-2 ring-rose-400/20'
                : 'bg-white hover:bg-slate-50 border-slate-200/80 shadow-2xs'
            }`}
          >
            <span className="text-[10px] font-bold uppercase tracking-wider text-rose-700 block truncate">61–90 Days</span>
            <span className="text-xs font-bold tabular-nums text-slate-900 block">{formatPKR(report.buckets.days61To90Paisa)}</span>
          </button>

          <button
            type="button"
            onClick={() => setSelectedBucket(selectedBucket === 'DAYS_90_PLUS' ? 'ALL' : 'DAYS_90_PLUS')}
            className={`px-3 py-2 rounded-xl border text-left transition-all cursor-pointer ${
              selectedBucket === 'DAYS_90_PLUS'
                ? 'bg-purple-50 border-purple-300 ring-2 ring-purple-400/20'
                : 'bg-white hover:bg-slate-50 border-slate-200/80 shadow-2xs'
            }`}
          >
            <span className="text-[10px] font-bold uppercase tracking-wider text-purple-700 block truncate">90+ Days</span>
            <span className="text-xs font-bold tabular-nums text-slate-900 block">{formatPKR(report.buckets.days90PlusPaisa)}</span>
          </button>
        </div>
      </div>

      {/* 6. Outstanding Receivables Table */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900 tracking-tight">
              Invoice Aging Schedule & Balances
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Showing {filteredItems.length} outstanding invoices
            </p>
          </div>
          <div className="text-xs font-bold text-slate-600 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200">
            Total Outstanding: <span className="font-sans tabular-nums">{formatPKR(report.buckets.totalOutstandingPaisa)}</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/75 border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Invoice #</th>
                <th className="py-3 px-4">Client / Salon</th>
                <th className="py-3 px-3">Plan</th>
                <th className="py-3 px-3">Due Date</th>
                <th className="py-3 px-3 text-center">Overdue</th>
                <th className="py-3 px-3 text-center">Aging Bucket</th>
                <th className="py-3 px-3 text-right">Invoice Total</th>
                <th className="py-3 px-3 text-right">Paid / Settled</th>
                <th className="py-3 px-3 text-right">Outstanding</th>
                <th className="py-3 px-3 text-right">Advance Held</th>
                <th className="py-3 px-4 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-sans">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-12 text-center text-slate-400">
                    <CheckCircle2 className="w-10 h-10 mx-auto mb-2 text-emerald-400 opacity-60" />
                    <p className="font-bold text-slate-600">No outstanding invoices match your criteria</p>
                    <p className="text-xs text-slate-400 mt-1">All receivables in this bucket are fully settled.</p>
                  </td>
                </tr>
              ) : (
                filteredItems.map((inv) => {
                  const isCurrent = inv.agingBucket === 'CURRENT';
                  const isCritical = inv.agingBucket === 'DAYS_90_PLUS' || inv.agingBucket === 'DAYS_61_90';

                  return (
                    <tr key={inv.invoiceId} className="hover:bg-slate-50/80 transition-colors">
                      {/* Invoice # */}
                      <td className="py-3 px-4 font-bold text-slate-900">
                        <Link
                          to={`/billing/invoices`}
                          className="hover:text-[#9D2558] hover:underline"
                        >
                          {inv.invoiceNumber}
                        </Link>
                      </td>

                      {/* Client / Salon */}
                      <td className="py-3 px-4 font-bold text-slate-900">
                        {inv.tenantName}
                      </td>

                      {/* Plan */}
                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-700 border border-slate-200">
                          {inv.planCode}
                        </span>
                      </td>

                      {/* Due Date */}
                      <td className="py-3 px-3 text-slate-600 tabular-nums text-[11px] whitespace-nowrap">
                        {inv.dueDate}
                      </td>

                      {/* Days Past Due */}
                      <td className="py-3 px-3 text-center tabular-nums">
                        {inv.daysPastDue > 0 ? (
                          <span className="font-bold text-rose-600">+{inv.daysPastDue}d</span>
                        ) : (
                          <span className="text-emerald-600 font-medium">Due</span>
                        )}
                      </td>

                      {/* Aging Bucket */}
                      <td className="py-3 px-3 text-center">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                            isCurrent
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : isCritical
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-amber-50 text-amber-700 border-amber-200'
                          }`}
                        >
                          {inv.agingBucket.replace('DAYS_', '').replace('_', '-')}
                        </span>
                      </td>

                      {/* Invoice Total */}
                      <td className="py-3 px-3 text-right tabular-nums text-slate-700">
                        {formatPKR(inv.totalPaisa)}
                      </td>

                      {/* Paid / Settled */}
                      <td className="py-3 px-3 text-right tabular-nums text-slate-500">
                        {inv.paidPaisa + inv.advanceAppliedPaisa + inv.creditNotePaisa > 0
                          ? formatPKR(inv.paidPaisa + inv.advanceAppliedPaisa + inv.creditNotePaisa)
                          : '—'}
                      </td>

                      {/* Outstanding */}
                      <td className="py-3 px-3 text-right font-bold tabular-nums text-rose-600">
                        {formatPKR(inv.outstandingPaisa)}
                      </td>

                      {/* Advance Held (Segregated) */}
                      <td className="py-3 px-3 text-right tabular-nums">
                        {inv.unappliedAdvancePaisa > 0 ? (
                          <span className="font-bold text-[#9D2558]">
                            {formatPKR(inv.unappliedAdvancePaisa)}
                          </span>
                        ) : (
                          <span className="text-slate-400">0.00</span>
                        )}
                      </td>

                      {/* Action */}
                      <td className="py-3 px-4 text-center">
                        <Link
                          to={`/finance/client-ledgers?tenantId=${inv.tenantId}`}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-[#9D2558] hover:text-white text-slate-600 text-[11px] font-bold transition-all inline-flex items-center gap-1 cursor-pointer"
                          title="View Client Ledger / Khata"
                        >
                          <span>Khata</span>
                          <ExternalLink className="w-3 h-3" />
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

      {/* 7. Printable Official Document Modal */}
      <ReportExportModal
        isOpen={isPrintModalOpen}
        onClose={() => setIsPrintModalOpen(false)}
        title="Official Accounts Receivable Aging Schedule"
        periodLabel={`As of ${report.asOfDate}`}
        asOfDate={report.asOfDate}
        summaryKPIs={[
          { label: 'Total Outstanding AR', value: formatPKR(report.buckets.totalOutstandingPaisa) },
          { label: 'Total Overdue (1+ Days)', value: formatPKR(report.buckets.totalOverduePaisa) },
          { label: 'Current Receivables', value: formatPKR(report.buckets.currentPaisa) },
          { label: 'Customer Advances Held', value: formatPKR(report.totalUnappliedAdvancesPaisa) },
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
