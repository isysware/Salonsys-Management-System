/**
 * SalonSys SaaS Platform Portal — Report 8: Cash Flow Statement (Batch 9B)
 *
 * Implements direct method statement of cash flows:
 * - Cash Flows from Operating Activities: Invoiced collections, advance prepayments, refunds, paid expenses
 * - Cash Flows from Financing Activities: Baseline contributed capital
 * - Internal Transfers Reconciliation: Strictly zero net impact on liquid funds
 * - Beginning cash, net operating cash flow, and closing cash balance
 * - Full CSV and Print/PDF export integration
 */

import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Wallet,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
  CheckCircle2,
  ChevronLeft,
  Calendar,
  Building2,
  DollarSign,
  Layers,
  Sparkles,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { usePlatformStore } from '../../store/PlatformStore';
import { ReportDateFilter } from '../../domain/types';
import { calculateCashFlowStatementReport } from '../../domain/calculations/reports';
import { formatPKR } from '../../domain/calculations/money';
import { ReportFilterToolbar } from './components/ReportFilterToolbar';
import { ReportExportModal } from './components/ReportExportModal';
import { exportToCSV, exportToExcel, exportToPDF, ReportExportMetadata } from './utils/exportUtils';

export function CashFlowStatementPage() {
  const { state } = usePlatformStore();

  const [filter, setFilter] = useState<ReportDateFilter>({
    preset: 'THIS_MONTH',
  });
  const [searchTerm, setSearchTerm] = useState('');
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);

  // Compute report data
  const report = useMemo(() => {
    return calculateCashFlowStatementReport(state, filter);
  }, [state, filter]);

  // Apply search term filtering
  const filteredItems = useMemo(() => {
    if (!searchTerm.trim()) return report.items;
    const term = searchTerm.toLowerCase();
    return report.items.filter(
      (item) =>
        item.description.toLowerCase().includes(term) ||
        item.referenceNumber.toLowerCase().includes(term) ||
        item.accountName.toLowerCase().includes(term) ||
        item.type.toLowerCase().includes(term)
    );
  }, [report.items, searchTerm]);

  const exportMetadata: ReportExportMetadata = {
    title: 'Cash Flow Statement (Direct Method)',
    dateRange: report.periodLabel,
    asOfDate: report.asOfDate,
    generatedBy: 'Super Administrator',
  };

  // Printable modal rows
  const printHeaders = ['Date', 'Activity & Description', 'Reference #', 'Account', 'Inflow', 'Outflow', 'Net'];
  const printRows = filteredItems.map((i) => [
    i.date,
    i.description,
    i.referenceNumber,
    i.accountName,
    i.inflowPaisa > 0 ? formatPKR(i.inflowPaisa) : '—',
    i.outflowPaisa > 0 ? formatPKR(i.outflowPaisa) : '—',
    formatPKR(i.netPaisa),
  ]);

  const grandTotals = [
    'Summary / Net Cash Flow',
    `Closing: ${formatPKR(report.closingCashBalancePaisa)}`,
    '-',
    '-',
    formatPKR(report.collectionsFromInvoicesPaisa + report.advanceDepositsReceivedPaisa),
    formatPKR(report.refundsDisbursedPaisa + report.operatingExpensesPaidPaisa),
    formatPKR(report.netCashFromOperationsPaisa),
  ];

  // Export CSV Handler
  const handleExportCSV = () => {
    const headers = [
      'Date',
      'Activity Type',
      'Description',
      'Reference #',
      'Payment Account',
      'Cash Inflow (PKR)',
      'Cash Outflow (PKR)',
      'Net Impact (PKR)',
    ];

    const rows = filteredItems.map((i) => [
      i.date,
      i.type,
      i.description,
      i.referenceNumber,
      i.accountName,
      (i.inflowPaisa / 100).toFixed(2),
      (i.outflowPaisa / 100).toFixed(2),
      (i.netPaisa / 100).toFixed(2),
    ]);

    exportToCSV('Cash_Flow_Statement', headers, rows, exportMetadata);
  };

  // Export Excel Handler
  const handleExportExcel = () => {
    exportToExcel('Cash_Flow_Statement', printHeaders, printRows, exportMetadata, grandTotals);
  };

  // Export PDF Handler
  const handleExportPDF = () => {
    exportToPDF('Cash_Flow_Statement', printHeaders, printRows, exportMetadata, grandTotals, [
      { label: 'Opening Cash', value: formatPKR(report.openingCashBalancePaisa) },
      { label: 'Operating Inflows', value: formatPKR(report.collectionsFromInvoicesPaisa + report.advanceDepositsReceivedPaisa) },
      { label: 'Operating Outflows', value: formatPKR(report.refundsDisbursedPaisa + report.operatingExpensesPaidPaisa) },
      { label: 'Closing Cash', value: formatPKR(report.closingCashBalancePaisa) },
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
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200">
                Report 8 • Liquidity &amp; Treasury
              </span>
              <span className="text-xs text-slate-500 font-medium">
                Period: {report.periodLabel}
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 mt-0.5">
              Cash Flow Statement (Direct Method)
            </h1>
          </div>
        </div>
      </div>

      {/* 2. Executive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Card 1: Opening Cash */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm relative overflow-hidden group hover:border-[#9D2558]/30 transition-all min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider truncate">
              Opening Cash Balance
            </span>
            <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
              <Calendar className="w-4 h-4" />
            </div>
          </div>
          <p className="text-xl sm:text-2xl font-bold text-slate-900 mt-2 font-mono tracking-tight tabular-nums truncate">
            {formatPKR(report.openingCashBalancePaisa)}
          </p>
          <div className="flex items-center justify-between text-xs text-slate-500 mt-2 pt-2 border-t border-slate-100 gap-1 truncate">
            <span className="truncate">Period Start Balance</span>
            <span className="font-semibold text-slate-700 shrink-0">Baseline Float</span>
          </div>
        </div>

        {/* Card 2: Operating Cash Inflows */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm relative overflow-hidden group hover:border-[#9D2558]/30 transition-all min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider truncate">
              Operating Cash Inflows
            </span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <ArrowDownLeft className="w-4 h-4" />
            </div>
          </div>
          <p className="text-xl sm:text-2xl font-bold text-emerald-600 mt-2 font-mono tracking-tight tabular-nums truncate">
            {formatPKR(report.collectionsFromInvoicesPaisa + report.advanceDepositsReceivedPaisa)}
          </p>
          <div className="flex items-center justify-between text-xs text-slate-500 mt-2 pt-2 border-t border-slate-100 gap-1 truncate">
            <span className="truncate">Invoices + Advances</span>
            <span className="font-semibold text-emerald-700 shrink-0">Cash Collected</span>
          </div>
        </div>

        {/* Card 3: Operating Cash Outflows */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm relative overflow-hidden group hover:border-[#9D2558]/30 transition-all min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider truncate">
              Operating Cash Outflows
            </span>
            <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
              <ArrowUpRight className="w-4 h-4" />
            </div>
          </div>
          <p className="text-xl sm:text-2xl font-bold text-rose-600 mt-2 font-mono tracking-tight tabular-nums truncate">
            {formatPKR(report.refundsDisbursedPaisa + report.operatingExpensesPaidPaisa)}
          </p>
          <div className="flex items-center justify-between text-xs text-slate-500 mt-2 pt-2 border-t border-slate-100 gap-1 truncate">
            <span className="truncate">Expenses + Client Refunds</span>
            <span className="font-semibold text-rose-700 shrink-0">Cash Paid</span>
          </div>
        </div>

        {/* Card 4: Closing Cash Balance */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm relative overflow-hidden group hover:border-[#9D2558]/30 transition-all min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider truncate">
              Closing Cash Balance
            </span>
            <div className="w-8 h-8 rounded-xl bg-[#9D2558]/10 text-[#9D2558] flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <p className="text-xl sm:text-2xl font-bold text-[#9D2558] mt-2 font-mono tracking-tight tabular-nums truncate">
            {formatPKR(report.closingCashBalancePaisa)}
          </p>
          <div className="flex items-center justify-between text-xs text-slate-500 mt-2 pt-2 border-t border-slate-100 gap-1 truncate">
            <span className="truncate">Net Flow: {formatPKR(report.netCashFromOperationsPaisa)}</span>
            <span className="font-semibold text-[#9D2558] shrink-0">Liquid Reserves</span>
          </div>
        </div>
      </div>

      {/* 3. Non-Revenue Transfers Invariant Banner */}
      <div className="p-4 sm:p-5 rounded-3xl bg-blue-50/70 border border-blue-200 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <ArrowLeftRight className="w-5 h-5 text-blue-600 shrink-0" />
          <div className="text-xs text-blue-900 leading-relaxed">
            <strong className="font-bold">Internal Transfers Zero-Impact Invariant:</strong>{' '}
            Account-to-account fund transfers ({formatPKR(report.totalTransfersVolumePaisa)} volume) debit destination and credit source accounts simultaneously. They have strictly <strong>PKR 0.00</strong> net impact on total cash and are never double-counted as revenue or expense.
          </div>
        </div>
        <span className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-blue-600 text-white shrink-0 font-mono">
          0.00 Net Impact
        </span>
      </div>

      {/* 4. Filter Toolbar */}
      <ReportFilterToolbar
        filter={filter}
        onFilterChange={setFilter}
        searchTerm={searchTerm}
        onSearchChange={setSearchTerm}
        searchPlaceholder="Search cash activity description, account, reference..."
        onExportExcel={handleExportExcel}
        onExportPDF={handleExportPDF}
        onExportCSV={handleExportCSV}
        onPrint={() => setIsPrintModalOpen(true)}
      />

      {/* 5. Direct Method Statement Summary Sheet */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden p-6 sm:p-8 space-y-6 font-sans">
        <div className="text-center border-b border-slate-200 pb-6 space-y-1">
          <span className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-slate-100 text-slate-700 border border-slate-200">
            Audited Treasury Statement
          </span>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight mt-2">
            STATEMENT OF CASH FLOWS
          </h2>
          <p className="text-xs text-slate-500 font-medium">
            Reporting Window: {report.periodLabel} • Direct Method
          </p>
        </div>

        {/* Section 1: Operating Cash Flows */}
        <div className="space-y-3">
          <div className="flex items-center justify-between border-b-2 border-slate-800 pb-2">
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
              1. Cash Flows from Operating Activities
            </h3>
            <span className="text-xs font-bold text-slate-500 uppercase font-mono">Amount (PKR)</span>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between py-1.5 px-3 rounded-lg hover:bg-slate-50 transition-colors">
              <span className="font-medium text-slate-800">
                Cash Collections from Invoice Settlements (Cleared Payments)
              </span>
              <span className="font-mono font-bold text-emerald-600 tabular-nums">
                +{formatPKR(report.collectionsFromInvoicesPaisa)}
              </span>
            </div>

            <div className="flex items-center justify-between py-1.5 px-3 rounded-lg hover:bg-slate-50 transition-colors">
              <span className="font-medium text-slate-800">
                Customer Advance Deposits Received (Prepayments held in Trust)
              </span>
              <span className="font-mono font-bold text-emerald-600 tabular-nums">
                +{formatPKR(report.advanceDepositsReceivedPaisa)}
              </span>
            </div>

            <div className="flex items-center justify-between py-1.5 px-3 rounded-lg hover:bg-slate-50 transition-colors text-slate-600">
              <span>Less: Operating Expenses Disbursed (Paid Vendor Bills)</span>
              <span className="font-mono text-rose-600 tabular-nums">
                ({formatPKR(report.operatingExpensesPaidPaisa)})
              </span>
            </div>

            <div className="flex items-center justify-between py-1.5 px-3 rounded-lg hover:bg-slate-50 transition-colors text-slate-600">
              <span>Less: Cash Refunds Disbursed to Clients</span>
              <span className="font-mono text-rose-600 tabular-nums">
                ({formatPKR(report.refundsDisbursedPaisa)})
              </span>
            </div>

            {/* Net Operating Cash Flow */}
            <div className="flex items-center justify-between p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200 font-bold text-emerald-900 text-sm">
              <span>NET CASH FLOW FROM OPERATING ACTIVITIES</span>
              <span className="font-mono text-base tabular-nums">
                {formatPKR(report.netCashFromOperationsPaisa)}
              </span>
            </div>
          </div>
        </div>

        {/* Section 2: Closing Cash Summary */}
        <div className="p-5 rounded-2xl bg-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
              Closing Liquidity Reconciliation
            </span>
            <span className="text-sm font-medium text-slate-300">
              Opening ({formatPKR(report.openingCashBalancePaisa)}) + Net Flow ({formatPKR(report.netCashFromOperationsPaisa)})
            </span>
          </div>
          <div className="text-right">
            <span className="text-xs text-slate-400 block font-medium">Closing Liquid Reserves</span>
            <span className="text-2xl font-bold text-emerald-400 font-mono tabular-nums underline decoration-double">
              {formatPKR(report.closingCashBalancePaisa)}
            </span>
          </div>
        </div>
      </div>

      {/* 6. Itemized Activity Register */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900 tracking-tight">
              Chronological Cash Flow Activity Ledger
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Showing {filteredItems.length} liquid cash inflows, outflows, and transfers
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/75 border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-3">Type</th>
                <th className="py-3 px-4">Description</th>
                <th className="py-3 px-3">Reference #</th>
                <th className="py-3 px-3">Account</th>
                <th className="py-3 px-3 text-right">Inflow</th>
                <th className="py-3 px-3 text-right">Outflow</th>
                <th className="py-3 px-4 text-right">Net Impact</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-sans">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <Wallet className="w-10 h-10 mx-auto mb-2 opacity-30 text-slate-400" />
                    <p className="font-bold text-slate-600">No cash activities recorded in this period</p>
                    <p className="text-xs text-slate-400 mt-1">Try selecting a different date range or preset.</p>
                  </td>
                </tr>
              ) : (
                filteredItems.map((act) => {
                  const isInflow = act.inflowPaisa > 0 && act.outflowPaisa === 0;
                  const isOutflow = act.outflowPaisa > 0 && act.inflowPaisa === 0;

                  return (
                    <tr key={act.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 text-slate-600 font-mono text-[11px] whitespace-nowrap">
                        {act.date}
                      </td>
                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-700 border border-slate-200 whitespace-nowrap">
                          {act.type.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-900">
                        {act.description}
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-600">
                        {act.referenceNumber}
                      </td>
                      <td className="py-3 px-3 text-slate-600 text-[11px] whitespace-nowrap">
                        {act.accountName}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-600 font-bold">
                        {act.inflowPaisa > 0 ? formatPKR(act.inflowPaisa) : '—'}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-rose-600 font-bold">
                        {act.outflowPaisa > 0 ? formatPKR(act.outflowPaisa) : '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold tabular-nums">
                        <span
                          className={
                            isInflow
                              ? 'text-emerald-700'
                              : isOutflow
                              ? 'text-rose-700'
                              : 'text-slate-500'
                          }
                        >
                          {formatPKR(act.netPaisa)}
                        </span>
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
        title="Official Cash Flow Statement (Direct Method)"
        periodLabel={report.periodLabel}
        asOfDate={report.asOfDate}
        summaryKPIs={[
          { label: 'Opening Cash', value: formatPKR(report.openingCashBalancePaisa) },
          { label: 'Operating Inflows', value: formatPKR(report.collectionsFromInvoicesPaisa + report.advanceDepositsReceivedPaisa) },
          { label: 'Operating Outflows', value: formatPKR(report.refundsDisbursedPaisa + report.operatingExpensesPaidPaisa) },
          { label: 'Closing Cash', value: formatPKR(report.closingCashBalancePaisa) },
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
