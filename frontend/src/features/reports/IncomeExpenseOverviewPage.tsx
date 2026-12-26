/**
 * SalonSys SaaS Platform Portal — Report 1: Income & Expense Overview
 *
 * Implements dedicated executive overview:
 * - Recognized accrual income vs operating expenses vs operating profit
 * - Actual cash collected vs cash disbursed vs net cash flow
 * - Monthly trend and period comparisons (clearly distinguishes accrual from cash)
 * - Filtering: Today, Yesterday, This Month, Last Month, This Year, Custom Range
 * - CSV export and Print/PDF statement integration
 */

import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  TrendingUp,
  TrendingDown,
  Scale,
  DollarSign,
  ArrowDownLeft,
  ArrowUpRight,
  Clock,
  Layers,
  ChevronLeft,
  Calendar,
  CheckCircle2,
} from 'lucide-react';
import { usePlatformStore } from '../../store/PlatformStore';
import { ReportDateFilter } from '../../domain/types';
import { calculateIncomeExpenseOverviewReport } from '../../domain/calculations/reports';
import { formatPKR } from '../../domain/calculations/money';
import { ReportFilterToolbar } from './components/ReportFilterToolbar';
import { ReportExportModal } from './components/ReportExportModal';
import { exportToCSV, exportToExcel, exportToPDF, ReportExportMetadata } from './utils/exportUtils';

export function IncomeExpenseOverviewPage() {
  const { state } = usePlatformStore();

  const [filter, setFilter] = useState<ReportDateFilter>({
    preset: 'THIS_MONTH',
  });
  const [searchTerm, setSearchTerm] = useState('');
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);

  const report = useMemo(() => {
    return calculateIncomeExpenseOverviewReport(state, filter);
  }, [state, filter]);

  const exportMetadata: ReportExportMetadata = {
    title: 'Income & Expense Overview',
    dateRange: report.periodLabel,
    asOfDate: report.endDate || state.simulationSettings.currentDate,
    generatedBy: 'Super Administrator',
  };

  const handleExportCSV = () => {
    const headers = [
      'Month / Period',
      'Recognized Income (PKR)',
      'Operating Expenses (PKR)',
      'Operating Profit (PKR)',
      'Cash Collected (PKR)',
      'Cash Disbursed (PKR)',
      'Net Cash Flow (PKR)',
    ];

    const rows = report.monthlyBreakdown.map((m) => [
      m.monthLabel,
      (m.recognizedIncomePaisa / 100).toFixed(2),
      (m.operatingExpensesPaisa / 100).toFixed(2),
      (m.operatingProfitPaisa / 100).toFixed(2),
      (m.cashCollectedPaisa / 100).toFixed(2),
      (m.cashDisbursedPaisa / 100).toFixed(2),
      (m.netCashFlowPaisa / 100).toFixed(2),
    ]);

    exportToCSV('Income_Expense_Overview_Report', headers, rows, exportMetadata, [
      'Total',
      (report.recognizedIncomePaisa / 100).toFixed(2),
      (report.operatingExpensesPaisa / 100).toFixed(2),
      (report.operatingProfitPaisa / 100).toFixed(2),
      (report.cashCollectedPaisa / 100).toFixed(2),
      (report.cashDisbursedPaisa / 100).toFixed(2),
      (report.netCashFlowPaisa / 100).toFixed(2),
    ]);
  };

  const handleExportExcel = () => {
    exportToExcel('Income_Expense_Overview_Report', printHeaders, printRows, exportMetadata, grandTotals);
  };

  const handleExportPDF = () => {
    exportToPDF('Income_Expense_Overview_Report', printHeaders, printRows, exportMetadata, grandTotals, [
      { label: 'Recognized Income', value: formatPKR(report.recognizedIncomePaisa) },
      { label: 'Operating Expenses', value: formatPKR(report.operatingExpensesPaisa) },
      { label: 'Operating Profit', value: formatPKR(report.operatingProfitPaisa) },
      { label: 'Net Cash Flow', value: formatPKR(report.netCashFlowPaisa) },
    ]);
  };

  // Printable modal rows
  const printRows = report.monthlyBreakdown.map((m) => [
    m.monthLabel,
    formatPKR(m.recognizedIncomePaisa),
    formatPKR(m.operatingExpensesPaisa),
    formatPKR(m.operatingProfitPaisa),
    formatPKR(m.cashCollectedPaisa),
    formatPKR(m.cashDisbursedPaisa),
    formatPKR(m.netCashFlowPaisa),
  ]);

  const printHeaders = [
    'Period',
    'Recognized Income',
    'Operating Expenses',
    'Operating Profit',
    'Cash Collected',
    'Cash Disbursed',
    'Net Cash Flow',
  ];

  const grandTotals = [
    'Total / Period',
    formatPKR(report.recognizedIncomePaisa),
    formatPKR(report.operatingExpensesPaisa),
    formatPKR(report.operatingProfitPaisa),
    formatPKR(report.cashCollectedPaisa),
    formatPKR(report.cashDisbursedPaisa),
    formatPKR(report.netCashFlowPaisa),
  ];

  return (
    <div className="w-full min-w-0 space-y-6 pb-12 font-sans">
      {/* 1. Header & Navigation */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Link
              to="/reports"
              className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-[#9D2558] transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Back to Reports Center</span>
            </Link>
          </div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Income & Expense Overview
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
              Accrual vs Cash
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Comparative analysis of recognized SaaS revenue, company operational expenditures, and actual bank cash movements.
          </p>
        </div>
      </div>

      {/* 2. Standard Filter Toolbar */}
      <ReportFilterToolbar
        filter={filter}
        onFilterChange={setFilter}
        onExportExcel={handleExportExcel}
        onExportPDF={handleExportPDF}
        onExportCSV={handleExportCSV}
        onPrint={() => setIsPrintModalOpen(true)}
      />

      {/* 3. Rose Velvet KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Card 1: Recognized Income */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm relative overflow-hidden group hover:border-[#9D2558]/30 transition-all min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 truncate">
              Recognized Income (Accrual)
            </span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold shrink-0">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 min-w-0">
            <div className="text-xl sm:text-2xl font-bold font-mono tracking-tight text-emerald-700 tabular-nums truncate">
              {formatPKR(report.recognizedIncomePaisa)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1 truncate">
              Earned subscription &amp; setup fee revenue
            </div>
          </div>
        </div>

        {/* Card 2: Operating Expenses */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm relative overflow-hidden group hover:border-[#9D2558]/30 transition-all min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 truncate">
              Operating Expenses (OPEX)
            </span>
            <div className="w-8 h-8 rounded-xl bg-rose-50 text-[#9D2558] flex items-center justify-center font-bold shrink-0">
              <TrendingDown className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 min-w-0">
            <div className="text-xl sm:text-2xl font-bold font-mono tracking-tight text-rose-700 tabular-nums truncate">
              {formatPKR(report.operatingExpensesPaisa)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1 truncate">
              Hosting, SMS, marketing, payroll &amp; rent
            </div>
          </div>
        </div>

        {/* Card 3: Net Operating Profit */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm relative overflow-hidden group hover:border-[#9D2558]/30 transition-all min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 truncate">
              Net Operating Profit
            </span>
            <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center font-bold shrink-0">
              <Scale className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 min-w-0">
            <div className="text-xl sm:text-2xl font-bold font-mono tracking-tight text-slate-900 tabular-nums truncate">
              {formatPKR(report.operatingProfitPaisa)}
            </div>
            <div className="text-[11px] text-emerald-700 font-bold mt-1 truncate">
              {report.operatingMarginPercent}% Operating Margin
            </div>
          </div>
        </div>

        {/* Card 4: Net Cash Flow */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm relative overflow-hidden group hover:border-[#9D2558]/30 transition-all min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 truncate">
              Actual Net Cash Flow
            </span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center font-bold shrink-0">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 min-w-0">
            <div className="text-xl sm:text-2xl font-bold font-mono tracking-tight text-amber-700 tabular-nums truncate">
              {formatPKR(report.netCashFlowPaisa)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1 truncate">
              Cash In: {formatPKR(report.cashCollectedPaisa)} • Out: {formatPKR(report.cashDisbursedPaisa)}
            </div>
          </div>
        </div>
      </div>

      {/* 4. Accrual vs Cash Accounting Distinction Banner */}
      <div className="p-4 rounded-3xl bg-gradient-to-r from-blue-50/70 to-indigo-50/50 border border-blue-200 text-xs text-blue-900 flex items-start gap-3">
        <CheckCircle2 className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-bold">Strict Accounting Invariant: Accrual Income vs Cash Collections</p>
          <p className="text-[11px] text-blue-800 leading-relaxed">
            Recognized income tracks services delivered during the period regardless of when invoices are paid. Cash collections reflect cleared bank receipts during the window. Customer advance deposits and tax withholdings are segregated onto the balance sheet and are never counted as operating income.
          </p>
        </div>
      </div>

      {/* 5. Monthly Trajectory Table */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="px-6 py-4 bg-slate-50/80 border-b border-slate-200 flex items-center justify-between">
          <div className="font-bold text-slate-900 text-xs uppercase tracking-wider">
            Monthly Trajectory & Comparative Breakdown
          </div>
          <div className="text-xs text-slate-500 font-mono">
            {report.periodLabel}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200 uppercase tracking-wider text-[11px]">
                <th className="py-3 px-4">Period</th>
                <th className="py-3 px-4 text-right">Recognized Income</th>
                <th className="py-3 px-4 text-right">Operating Expenses</th>
                <th className="py-3 px-4 text-right">Operating Profit</th>
                <th className="py-3 px-4 text-right">Cash Collected</th>
                <th className="py-3 px-4 text-right">Cash Disbursed</th>
                <th className="py-3 px-4 text-right">Net Cash Flow</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {report.monthlyBreakdown.map((m) => (
                <tr key={m.monthKey} className="hover:bg-rose-50/30 transition-colors">
                  <td className="py-3 px-4 font-bold text-slate-900 font-mono">
                    {m.monthLabel}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-emerald-700">
                    {formatPKR(m.recognizedIncomePaisa)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-rose-700">
                    {formatPKR(m.operatingExpensesPaisa)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-slate-900">
                    {formatPKR(m.operatingProfitPaisa)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                    {formatPKR(m.cashCollectedPaisa)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                    {formatPKR(m.cashDisbursedPaisa)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-amber-700">
                    {formatPKR(m.netCashFlowPaisa)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-slate-900 text-white font-bold text-xs border-t-2 border-slate-900">
                <td className="py-3 px-4 uppercase tracking-wider">
                  Period Totals
                </td>
                <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-400">
                  {formatPKR(report.recognizedIncomePaisa)}
                </td>
                <td className="py-3 px-4 text-right font-mono tabular-nums text-rose-400">
                  {formatPKR(report.operatingExpensesPaisa)}
                </td>
                <td className="py-3 px-4 text-right font-mono tabular-nums text-white">
                  {formatPKR(report.operatingProfitPaisa)}
                </td>
                <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-200">
                  {formatPKR(report.cashCollectedPaisa)}
                </td>
                <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-200">
                  {formatPKR(report.cashDisbursedPaisa)}
                </td>
                <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-400 border-b-4 border-double border-amber-400">
                  {formatPKR(report.netCashFlowPaisa)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* 6. Printable Statement Modal */}
      <ReportExportModal
        isOpen={isPrintModalOpen}
        onClose={() => setIsPrintModalOpen(false)}
        title="Income & Expense Overview"
        periodLabel={report.periodLabel}
        asOfDate={report.endDate || state.simulationSettings.currentDate}
        headers={printHeaders}
        rows={printRows}
        grandTotals={grandTotals}
        onDownloadExcel={handleExportExcel}
        onDownloadPDF={handleExportPDF}
        onDownloadCSV={handleExportCSV}
        summaryKPIs={[
          { label: 'Recognized Income', value: formatPKR(report.recognizedIncomePaisa) },
          { label: 'Operating Expenses', value: formatPKR(report.operatingExpensesPaisa) },
          { label: 'Operating Profit', value: formatPKR(report.operatingProfitPaisa) },
          { label: 'Net Cash Flow', value: formatPKR(report.netCashFlowPaisa) },
        ]}
      />
    </div>
  );
}
