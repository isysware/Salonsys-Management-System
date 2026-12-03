/**
 * SalonSys SaaS Platform Portal — Report 2: Detailed Income Report
 *
 * Implements itemized client and invoice level income audit:
 * - Subscriptions, setup fees, extra branch add-ons, discounts, and credit notes
 * - Gross amount, sales tax liability, net revenue, cash settled, advance applied, and dues
 * - Filterable by Date Range, Salon/Client, Plan, and Payment Status
 * - Deep drill-downs to Invoice Details, Receive Payment, and Client Ledger
 * - Full CSV and Print/PDF export integration
 */

import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Receipt,
  Search,
  Filter,
  DollarSign,
  Layers,
  ChevronLeft,
  Calendar,
  Building2,
  ExternalLink,
  CreditCard,
  Tag,
  CheckCircle2,
  AlertCircle,
  Clock,
  Sparkles,
} from 'lucide-react';
import { usePlatformStore } from '../../store/PlatformStore';
import { ReportDateFilter } from '../../domain/types';
import { calculateDetailedIncomeReport } from '../../domain/calculations/reports';
import { formatPKR } from '../../domain/calculations/money';
import { ReportFilterToolbar } from './components/ReportFilterToolbar';
import { ReportExportModal } from './components/ReportExportModal';
import { exportToCSV, exportToExcel, exportToPDF, ReportExportMetadata } from './utils/exportUtils';

export function DetailedIncomeReportPage() {
  const { state } = usePlatformStore();

  const [filter, setFilter] = useState<ReportDateFilter>({
    preset: 'THIS_MONTH',
  });
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedTenantId, setSelectedTenantId] = useState<string>('ALL');
  const [selectedPlanCode, setSelectedPlanCode] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);

  // Compute report data
  const report = useMemo(() => {
    return calculateDetailedIncomeReport(state, filter, {
      tenantId: selectedTenantId !== 'ALL' ? selectedTenantId : undefined,
      planCode: selectedPlanCode !== 'ALL' ? selectedPlanCode : undefined,
      status: selectedStatus !== 'ALL' ? selectedStatus : undefined,
    });
  }, [state, filter, selectedTenantId, selectedPlanCode, selectedStatus]);

  // Apply search term filtering
  const filteredItems = useMemo(() => {
    if (!searchTerm.trim()) return report.items;
    const term = searchTerm.toLowerCase();
    return report.items.filter(
      (item) =>
        item.invoiceNumber.toLowerCase().includes(term) ||
        item.tenantName.toLowerCase().includes(term) ||
        item.planCode.toLowerCase().includes(term) ||
        item.purpose.toLowerCase().includes(term)
    );
  }, [report.items, searchTerm]);

  const exportMetadata: ReportExportMetadata = {
    title: 'Detailed Income & Revenue Audit Report',
    dateRange: report.periodLabel,
    asOfDate: report.endDate || state.simulationSettings.currentDate,
    clientContext: selectedTenantId !== 'ALL' ? (state.tenants.find((t) => t.id === selectedTenantId)?.name || selectedTenantId) : 'All Clients',
    generatedBy: 'Super Administrator',
  };

  // Printable & Export Rows
  const printHeaders = [
    'Invoice #',
    'Date',
    'Client / Salon',
    'Plan',
    'Gross',
    'Tax',
    'Net Billed',
    'Cash Paid',
    'Adv Applied',
    'Credit Note',
    'Outstanding',
    'Status',
  ];

  const printRows = filteredItems.map((i) => [
    i.invoiceNumber,
    i.issueDate,
    i.tenantName,
    i.planCode,
    formatPKR(i.grossAmountPaisa),
    formatPKR(i.taxPaisa),
    formatPKR(i.netBilledRevenuePaisa),
    formatPKR(i.cashPaidPaisa),
    formatPKR(i.advanceAppliedPaisa),
    formatPKR(i.creditNotePaisa),
    formatPKR(i.outstandingPaisa),
    i.status,
  ]);

  const grandTotals = [
    'Total / Summary',
    `${filteredItems.length} Invoices`,
    '-',
    '-',
    formatPKR(report.totalInvoicedPaisa),
    formatPKR(report.totalTaxPaisa),
    formatPKR(report.netRevenuePaisa),
    formatPKR(report.cashCollectedPaisa),
    formatPKR(report.advanceAppliedPaisa),
    formatPKR(report.creditNotesPaisa),
    formatPKR(report.outstandingReceivablesPaisa),
    '-',
  ];

  // Export CSV Handler
  const handleExportCSV = () => {
    const headers = [
      'Invoice #',
      'Issue Date',
      'Due Date',
      'Salon Name',
      'Plan',
      'Purpose',
      'Gross Amount (PKR)',
      'Discount (PKR)',
      'Sales Tax (PKR)',
      'Net Billed Revenue (PKR)',
      'Subscription (PKR)',
      'Setup Fee (PKR)',
      'Cash Paid (PKR)',
      'Advance Applied (PKR)',
      'Credit Notes (PKR)',
      'Refunds (PKR)',
      'Outstanding (PKR)',
      'Status',
    ];

    const rows = filteredItems.map((i) => [
      i.invoiceNumber,
      i.issueDate,
      i.dueDate,
      i.tenantName,
      i.planCode,
      i.purpose,
      (i.grossAmountPaisa / 100).toFixed(2),
      (i.discountPaisa / 100).toFixed(2),
      (i.taxPaisa / 100).toFixed(2),
      (i.netBilledRevenuePaisa / 100).toFixed(2),
      (i.subscriptionPortionPaisa / 100).toFixed(2),
      (i.setupPortionPaisa / 100).toFixed(2),
      (i.cashPaidPaisa / 100).toFixed(2),
      (i.advanceAppliedPaisa / 100).toFixed(2),
      (i.creditNotePaisa / 100).toFixed(2),
      (i.refundedPaisa / 100).toFixed(2),
      (i.outstandingPaisa / 100).toFixed(2),
      i.status,
    ]);

    exportToCSV('Detailed_Income_Report', headers, rows, exportMetadata);
  };

  // Export Excel Handler
  const handleExportExcel = () => {
    exportToExcel('Detailed_Income_Report', printHeaders, printRows, exportMetadata, grandTotals);
  };

  // Export PDF Handler
  const handleExportPDF = () => {
    exportToPDF('Detailed_Income_Report', printHeaders, printRows, exportMetadata, grandTotals, [
      { label: 'Gross Billed', value: formatPKR(report.totalInvoicedPaisa) },
      { label: 'Net Billed Revenue', value: formatPKR(report.netRevenuePaisa) },
      { label: 'Cash Settled', value: formatPKR(report.cashCollectedPaisa) },
      { label: 'Outstanding Receivables', value: formatPKR(report.outstandingReceivablesPaisa) },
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
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-blue-50 text-blue-700 border border-blue-200">
                Report 2 • Revenue Audit
              </span>
              <span className="text-xs text-slate-500 font-medium">
                Period: {report.periodLabel}
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 mt-0.5">
              Detailed Income Report
            </h1>
          </div>
        </div>
      </div>

      {/* 2. Standard Filter Toolbar */}
      <ReportFilterToolbar
        filter={filter}
        onFilterChange={setFilter}
        searchTerm={searchTerm}
        onSearchChange={setSearchTerm}
        searchPlaceholder="Search invoice #, salon, plan, purpose..."
        onExportExcel={handleExportExcel}
        onExportPDF={handleExportPDF}
        onExportCSV={handleExportCSV}
        onPrint={() => setIsPrintModalOpen(true)}
      >
        {/* Salon / Client Filter */}
        <select
          value={selectedTenantId}
          onChange={(e) => setSelectedTenantId(e.target.value)}
          aria-label="Filter by salon"
          className="px-3 py-2 rounded-xl text-xs font-bold border border-slate-200 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20"
        >
          <option value="ALL">All Salons ({state.tenants.length})</option>
          {state.tenants.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>

        {/* Plan Filter */}
        <select
          value={selectedPlanCode}
          onChange={(e) => setSelectedPlanCode(e.target.value)}
          aria-label="Filter by subscription plan"
          className="px-3 py-2 rounded-xl text-xs font-bold border border-slate-200 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20"
        >
          <option value="ALL">All Plans</option>
          <option value="BASIC">Basic Plan</option>
          <option value="STANDARD">Standard Growth</option>
          <option value="PRO">Pro Enterprise</option>
        </select>

        {/* Status Filter */}
        <select
          value={selectedStatus}
          onChange={(e) => setSelectedStatus(e.target.value)}
          aria-label="Filter by invoice status"
          className="px-3 py-2 rounded-xl text-xs font-bold border border-slate-200 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20"
        >
          <option value="ALL">All Statuses</option>
          <option value="PAID">Paid</option>
          <option value="PARTIALLY_PAID">Partially Paid</option>
          <option value="ISSUED">Issued / Unpaid</option>
          <option value="OVERDUE">Overdue</option>
        </select>
      </ReportFilterToolbar>

      {/* 3. Compact Metric Summary Strip */}
      <div className="px-5 py-3.5 rounded-2xl bg-white border border-slate-200/80 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-6 divide-x divide-slate-100 text-xs">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <Receipt className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Total Invoiced (Gross)</div>
              <div className="text-sm font-bold text-slate-900 font-sans tabular-nums">{formatPKR(report.totalInvoicedPaisa)}</div>
            </div>
          </div>

          <div
            className="flex items-center gap-2.5 pl-6"
            title="Net Billed Revenue (Excl. Tax) — Billed on invoices net of sales tax (formerly labeled Net Recognized Revenue)"
          >
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <DollarSign className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Net Billed Revenue</div>
              <div className="text-sm font-bold text-emerald-600 font-sans tabular-nums">{formatPKR(report.netRevenuePaisa)}</div>
              <div className="text-[9px] text-slate-400 font-medium">Excl. Sales Tax • Net Invoiced</div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 pl-6">
            <div className="w-8 h-8 rounded-xl bg-[#9D2558]/10 text-[#9D2558] flex items-center justify-center shrink-0">
              <CreditCard className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Cash Collections Settled</div>
              <div className="text-sm font-bold text-[#9D2558] font-sans tabular-nums">{formatPKR(report.cashCollectedPaisa)}</div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 pl-6">
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Outstanding Receivables</div>
              <div className="text-sm font-bold text-amber-600 font-sans tabular-nums">{formatPKR(report.outstandingReceivablesPaisa)}</div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs text-slate-500 font-medium">
          <span className="hidden xl:inline text-[11px] text-slate-400">
            Tax: <strong className="text-slate-600 font-sans tabular-nums">{formatPKR(report.totalTaxPaisa)}</strong>
          </span>
          <span className="text-xs font-bold text-slate-600 bg-slate-50 px-2.5 py-1 rounded-xl border border-slate-200">
            {filteredItems.length} Invoices
          </span>
        </div>
      </div>

      {/* 5. Detailed Records Table */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900 tracking-tight">
              Itemized Invoice Register
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Showing {filteredItems.length} records matching the selected period and filters
            </p>
          </div>
          <div className="text-xs font-bold text-slate-600 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200">
            Total Net Billed: {formatPKR(report.netRevenuePaisa)}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/75 border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Invoice #</th>
                <th className="py-3 px-3">Date</th>
                <th className="py-3 px-4">Salon / Client</th>
                <th className="py-3 px-3">Plan</th>
                <th className="py-3 px-3 text-right">Gross Total</th>
                <th className="py-3 px-3 text-right">Tax</th>
                <th className="py-3 px-3 text-right">Net Billed</th>
                <th className="py-3 px-3 text-right">Cash Paid</th>
                <th className="py-3 px-3 text-right">Adv / Credit</th>
                <th className="py-3 px-3 text-right">Outstanding</th>
                <th className="py-3 px-3 text-center">Status</th>
                <th className="py-3 px-4 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-sans">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-12 text-center text-slate-400">
                    <Receipt className="w-10 h-10 mx-auto mb-2 opacity-30 text-slate-400" />
                    <p className="font-bold text-slate-600">No invoices match your active filters</p>
                    <p className="text-xs text-slate-400 mt-1">Try selecting a different date range or clearing filters.</p>
                  </td>
                </tr>
              ) : (
                filteredItems.map((inv) => {
                  const isPaid = inv.status === 'PAID';
                  const isOverdue = inv.status === 'OVERDUE';
                  const isPartial = inv.status === 'PARTIALLY_PAID';

                  return (
                    <tr key={inv.id} className="hover:bg-slate-50/80 transition-colors">
                      {/* Invoice # */}
                      <td className="py-3 px-4 font-bold text-slate-900">
                        <Link
                          to={`/billing/invoices`}
                          className="hover:text-[#9D2558] hover:underline"
                        >
                          {inv.invoiceNumber}
                        </Link>
                      </td>

                      {/* Date */}
                      <td className="py-3 px-3 text-slate-600 tabular-nums text-[11px] whitespace-nowrap">
                        {inv.issueDate}
                      </td>

                      {/* Salon / Client */}
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{inv.tenantName}</div>
                        <div className="text-[11px] text-slate-400 truncate max-w-[160px]">
                          {inv.purpose}
                        </div>
                      </td>

                      {/* Plan */}
                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-700 border border-slate-200">
                          {inv.planCode}
                        </span>
                      </td>

                      {/* Gross */}
                      <td className="py-3 px-3 text-right tabular-nums text-slate-700">
                        {formatPKR(inv.grossAmountPaisa)}
                      </td>

                      {/* Tax */}
                      <td className="py-3 px-3 text-right tabular-nums text-slate-500">
                        {inv.taxPaisa > 0 ? formatPKR(inv.taxPaisa) : '—'}
                      </td>

                      {/* Net Revenue */}
                      <td className="py-3 px-3 text-right font-bold tabular-nums text-slate-900">
                        {formatPKR(inv.netBilledRevenuePaisa)}
                      </td>

                      {/* Cash Paid */}
                      <td className="py-3 px-3 text-right tabular-nums text-emerald-600 font-bold">
                        {inv.cashPaidPaisa > 0 ? formatPKR(inv.cashPaidPaisa) : '—'}
                      </td>

                      {/* Adv / Credit */}
                      <td className="py-3 px-3 text-right tabular-nums text-slate-600">
                        {inv.advanceAppliedPaisa > 0 || inv.creditNotePaisa > 0 ? (
                          <span>
                            {inv.advanceAppliedPaisa > 0 && (
                              <span className="text-blue-600 font-medium">
                                Adv: {formatPKR(inv.advanceAppliedPaisa)}
                              </span>
                            )}
                            {inv.advanceAppliedPaisa > 0 && inv.creditNotePaisa > 0 && ' • '}
                            {inv.creditNotePaisa > 0 && (
                              <span className="text-purple-600 font-medium">
                                CN: {formatPKR(inv.creditNotePaisa)}
                              </span>
                            )}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>

                      {/* Outstanding */}
                      <td className="py-3 px-3 text-right tabular-nums">
                        {inv.outstandingPaisa > 0 ? (
                          <span className="font-bold text-amber-600">
                            {formatPKR(inv.outstandingPaisa)}
                          </span>
                        ) : (
                          <span className="text-slate-400">0.00</span>
                        )}
                      </td>

                      {/* Status */}
                      <td className="py-3 px-3 text-center">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                            isPaid
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : isOverdue
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : isPartial
                              ? 'bg-amber-50 text-amber-700 border-amber-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          {inv.status}
                        </span>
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

      {/* 6. Printable Official Document Modal */}
      <ReportExportModal
        isOpen={isPrintModalOpen}
        onClose={() => setIsPrintModalOpen(false)}
        title="Detailed Income & Revenue Audit Report"
        periodLabel={report.periodLabel}
        summaryKPIs={[
          { label: 'Gross Billed', value: formatPKR(report.totalInvoicedPaisa) },
          { label: 'Net Billed Revenue', value: formatPKR(report.netRevenuePaisa) },
          { label: 'Cash Settled', value: formatPKR(report.cashCollectedPaisa) },
          { label: 'Outstanding Receivables', value: formatPKR(report.outstandingReceivablesPaisa) },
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
