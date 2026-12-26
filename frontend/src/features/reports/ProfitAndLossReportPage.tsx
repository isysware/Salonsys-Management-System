/**
 * SalonSys SaaS Platform Portal — Report 4: Operating Profit & Loss (P&L)
 *
 * Implements formal double-entry accrual Profit & Loss statement:
 * - Operating Revenue: Subscriptions (accrual proration), setup fees, branch add-ons less contra items
 * - Operating Expenses: Itemized 5010-5090 OPEX categories
 * - Gross Operating Profit & Operating Margin %
 * - Balance Sheet & Cash Movement Segregation: Customer advances, sales tax, cash variance
 * - Date presets and custom range
 * - Full CSV and Print/PDF statement integration
 */

import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Scale,
  TrendingUp,
  TrendingDown,
  DollarSign,
  Layers,
  ChevronLeft,
  Calendar,
  Building2,
  ExternalLink,
  ShieldAlert,
  Percent,
  CheckCircle2,
  FileSpreadsheet,
  AlertCircle,
  HelpCircle,
  ShieldCheck,
} from 'lucide-react';
import { usePlatformStore } from '../../store/PlatformStore';
import { ReportDateFilter } from '../../domain/types';
import { calculateProfitAndLossReport } from '../../domain/calculations/reports';
import { formatPKR } from '../../domain/calculations/money';
import { ReportFilterToolbar } from './components/ReportFilterToolbar';
import { ReportExportModal } from './components/ReportExportModal';
import { exportToCSV, exportToExcel, exportToPDF, ReportExportMetadata } from './utils/exportUtils';

export function ProfitAndLossReportPage() {
  const { state } = usePlatformStore();

  const [filter, setFilter] = useState<ReportDateFilter>({
    preset: 'THIS_MONTH',
  });
  const [searchTerm, setSearchTerm] = useState('');
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);

  // Compute report data
  const report = useMemo(() => {
    return calculateProfitAndLossReport(state, filter);
  }, [state, filter]);

  const exportMetadata: ReportExportMetadata = {
    title: 'Operating Profit & Loss Statement (Accrual)',
    dateRange: report.periodLabel,
    asOfDate: report.asOfDate,
    generatedBy: 'Super Administrator',
  };

  // Printable modal rows
  const printHeaders = ['Line Item Description', 'GL Code', 'Debit (PKR)', 'Credit (PKR)'];
  const printRows: (string | number)[][] = [
    // Revenue
    ['Subscription Revenue (Accrual)', '4010', '—', formatPKR(report.subscriptionRevenuePaisa)],
    ['Setup & Onboarding Fees', '4020', '—', formatPKR(report.setupFeeRevenuePaisa)],
    ['Extra Branch Add-Ons', '4030', '—', formatPKR(report.extraBranchRevenuePaisa)],
    ['Less: Contractual Discounts', '4080', formatPKR(report.discountsPaisa), '—'],
    ['Less: Credit Notes Issued', '4090', formatPKR(report.creditNotesPaisa), '—'],
    ['Less: Sales Returns & Refunds', '4095', formatPKR(report.salesReturnsPaisa), '—'],
    ['Net Operating Revenue', '4000s Net', '—', formatPKR(report.netOperatingRevenuePaisa)],

    // Expenses
    ...report.expensesByCategory.map((c) => [c.label, c.code, formatPKR(c.amountPaisa), '—']),
    ['Total Operating Expenses', '5000s Total', formatPKR(report.totalOperatingExpensesPaisa), '—'],

    // Profit
    ['Gross Operating Profit / (Loss)', 'Net Profit', '—', formatPKR(report.grossOperatingProfitPaisa)],
  ];

  const grandTotals = [
    'Net Operating Profit',
    `${report.operatingProfitMarginPercent}% Margin`,
    formatPKR(report.totalOperatingExpensesPaisa),
    formatPKR(report.netOperatingRevenuePaisa),
  ];

  // Export CSV Handler
  const handleExportCSV = () => {
    const headers = ['Financial Line Item', 'Category / Code', 'Amount (PKR)'];

    const rows: (string | number)[][] = [
      ['REVENUE', '', ''],
      ['Subscription Revenue (Accrual)', '4010', (report.subscriptionRevenuePaisa / 100).toFixed(2)],
      ['Setup & Onboarding Fees', '4020', (report.setupFeeRevenuePaisa / 100).toFixed(2)],
      ['Extra Branch Add-Ons', '4030', (report.extraBranchRevenuePaisa / 100).toFixed(2)],
      ['Gross Billed Revenue', 'Subtotal', (report.grossBilledRevenuePaisa / 100).toFixed(2)],
      ['Less: Contractual Discounts', '4080 Contra', `-${(report.discountsPaisa / 100).toFixed(2)}`],
      ['Less: Credit Notes Issued', '4090 Contra', `-${(report.creditNotesPaisa / 100).toFixed(2)}`],
      ['Less: Sales Returns & Refunds', '4095 Contra', `-${(report.salesReturnsPaisa / 100).toFixed(2)}`],
      ['NET OPERATING REVENUE', 'Total Revenue', (report.netOperatingRevenuePaisa / 100).toFixed(2)],
      ['', '', ''],
      ['OPERATING EXPENSES (OPEX)', '', ''],
      ...report.expensesByCategory.map((c) => [c.label, c.code, (c.amountPaisa / 100).toFixed(2)]),
      ['TOTAL OPERATING EXPENSES', 'Total OPEX', (report.totalOperatingExpensesPaisa / 100).toFixed(2)],
      ['', '', ''],
      ['PROFITABILITY', '', ''],
      ['GROSS OPERATING PROFIT', 'EBIT', (report.grossOperatingProfitPaisa / 100).toFixed(2)],
      ['OPERATING PROFIT MARGIN (%)', 'Margin', `${report.operatingProfitMarginPercent}%`],
      ['', '', ''],
      ['BALANCE SHEET & CASH FLOW SEGREGATIONS', '', ''],
      ['Customer Advances Held in Trust (Liability)', '2020', (report.customerAdvancesHeldPaisa / 100).toFixed(2)],
      ['Sales Tax Liabilities Collected (Liability)', '2040', (report.taxLiabilitiesCollectedPaisa / 100).toFixed(2)],
      ['Actual Cash Collected (Liquid)', 'Asset Cash In', (report.cashCollectionsPaisa / 100).toFixed(2)],
      ['Actual Cash Disbursed (Liquid)', 'Asset Cash Out', (report.cashDisbursementsPaisa / 100).toFixed(2)],
      ['Net Liquid Cash Flow', 'Cash Delta', (report.netCashFlowPaisa / 100).toFixed(2)],
      ['Accrual vs Cash Collections Variance', 'Timing Delta', (report.accrualVsCashVariancePaisa / 100).toFixed(2)],
    ];

    exportToCSV('Profit_and_Loss_Statement', headers, rows, exportMetadata);
  };

  // Export Excel Handler
  const handleExportExcel = () => {
    exportToExcel('Profit_and_Loss_Statement', printHeaders, printRows, exportMetadata, grandTotals);
  };

  // Export PDF Handler
  const handleExportPDF = () => {
    exportToPDF('Profit_and_Loss_Statement', printHeaders, printRows, exportMetadata, grandTotals, [
      { label: 'Net Operating Revenue', value: formatPKR(report.netOperatingRevenuePaisa) },
      { label: 'Total Operating Expenses', value: formatPKR(report.totalOperatingExpensesPaisa) },
      { label: 'Gross Operating Profit', value: formatPKR(report.grossOperatingProfitPaisa) },
      { label: 'Operating Margin', value: `${report.operatingProfitMarginPercent}%` },
    ]);
  };

  const isProfitable = report.grossOperatingProfitPaisa >= 0;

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
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-200">
                Report 4 • Audited Statement
              </span>
              <span className="text-xs text-slate-500 font-medium">
                Period: {report.periodLabel}
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 mt-0.5">
              Operating Profit &amp; Loss (P&amp;L)
            </h1>
          </div>
        </div>
      </div>

      {/* 2. Executive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Card 1: Net Operating Revenue */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm relative overflow-hidden group hover:border-[#9D2558]/30 transition-all min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider truncate">
              Net Operating Revenue
            </span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <p className="text-xl sm:text-2xl font-bold text-slate-900 mt-2 font-mono tracking-tight tabular-nums truncate">
            {formatPKR(report.netOperatingRevenuePaisa)}
          </p>
          <div className="flex items-center justify-between text-xs text-slate-500 mt-2 pt-2 border-t border-slate-100 gap-1 truncate">
            <span className="truncate">Gross: {formatPKR(report.grossBilledRevenuePaisa)}</span>
            <span className="font-semibold text-emerald-700 shrink-0">Accrual Earned</span>
          </div>
        </div>

        {/* Card 2: Total Operating Expenses */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm relative overflow-hidden group hover:border-[#9D2558]/30 transition-all min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider truncate">
              Total Operating Expenses
            </span>
            <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
              <TrendingDown className="w-4 h-4" />
            </div>
          </div>
          <p className="text-xl sm:text-2xl font-bold text-rose-600 mt-2 font-mono tracking-tight tabular-nums truncate">
            {formatPKR(report.totalOperatingExpensesPaisa)}
          </p>
          <div className="flex items-center justify-between text-xs text-slate-500 mt-2 pt-2 border-t border-slate-100 gap-1 truncate">
            <span className="truncate">9 OPEX Categories</span>
            <span className="font-semibold text-rose-700 shrink-0">Incurred Cost</span>
          </div>
        </div>

        {/* Card 3: Gross Operating Profit */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm relative overflow-hidden group hover:border-[#9D2558]/30 transition-all min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider truncate">
              Gross Operating Profit
            </span>
            <div
              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                isProfitable
                  ? 'bg-emerald-50 text-emerald-600'
                  : 'bg-rose-50 text-rose-600'
              }`}
            >
              <Scale className="w-4 h-4" />
            </div>
          </div>
          <p
            className={`text-xl sm:text-2xl font-bold mt-2 font-mono tracking-tight tabular-nums truncate ${
              isProfitable ? 'text-emerald-700' : 'text-rose-600'
            }`}
          >
            {formatPKR(report.grossOperatingProfitPaisa)}
          </p>
          <div className="flex items-center justify-between text-xs text-slate-500 mt-2 pt-2 border-t border-slate-100 gap-1 truncate">
            <span className="truncate">Revenue minus OPEX</span>
            <span className="font-semibold shrink-0">
              {isProfitable ? 'Net Surplus' : 'Operating Deficit'}
            </span>
          </div>
        </div>

        {/* Card 4: Operating Profit Margin */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm relative overflow-hidden group hover:border-[#9D2558]/30 transition-all min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider truncate">
              Operating Margin
            </span>
            <div className="w-8 h-8 rounded-xl bg-[#9D2558]/10 text-[#9D2558] flex items-center justify-center shrink-0">
              <Percent className="w-4 h-4" />
            </div>
          </div>
          <p className="text-xl sm:text-2xl font-bold text-[#9D2558] mt-2 font-mono tracking-tight tabular-nums truncate">
            {report.operatingProfitMarginPercent}%
          </p>
          <div className="flex items-center justify-between text-xs text-slate-500 mt-2 pt-2 border-t border-slate-100 gap-1 truncate">
            <span className="truncate">Operating Efficiency</span>
            <span className="font-semibold text-slate-700 shrink-0">Healthy Margin</span>
          </div>
        </div>
      </div>

      {/* 3. Filter Toolbar */}
      <ReportFilterToolbar
        filter={filter}
        onFilterChange={setFilter}
        onExportExcel={handleExportExcel}
        onExportPDF={handleExportPDF}
        onExportCSV={handleExportCSV}
        onPrint={() => setIsPrintModalOpen(true)}
      />

      {/* 4. Formal Financial Statement Sheet */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden p-6 sm:p-8 space-y-8 font-sans">
        {/* Statement Title Header */}
        <div className="text-center border-b border-slate-200 pb-6 space-y-1">
          <span className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-slate-100 text-slate-700 border border-slate-200">
            Audited Financial Statement
          </span>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight mt-2">
            STATEMENT OF OPERATING PROFIT & LOSS
          </h2>
          <p className="text-xs text-slate-500 font-medium">
            Reporting Period: {report.periodLabel} • Currency: PKR (Rs.) • Accrual Accounting
          </p>
        </div>

        {/* Section 1: Operating Revenue */}
        <div className="space-y-3">
          <div className="flex items-center justify-between border-b-2 border-slate-800 pb-2">
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
              1. Operating Revenue
            </h3>
            <span className="text-xs font-bold text-slate-500 uppercase font-mono">Amount (PKR)</span>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between py-1.5 px-3 rounded-lg hover:bg-slate-50 transition-colors">
              <div className="flex items-center gap-2">
                <span className="font-mono text-slate-400 text-[11px]">4010</span>
                <span className="font-medium text-slate-800">
                  SaaS Subscription Revenue (Accrual Daily Proration)
                </span>
              </div>
              <span className="font-mono font-bold text-slate-900 tabular-nums">
                {formatPKR(report.subscriptionRevenuePaisa)}
              </span>
            </div>

            <div className="flex items-center justify-between py-1.5 px-3 rounded-lg hover:bg-slate-50 transition-colors">
              <div className="flex items-center gap-2">
                <span className="font-mono text-slate-400 text-[11px]">4020</span>
                <span className="font-medium text-slate-800">
                  Salon Onboarding & One-Time Setup Fees
                </span>
              </div>
              <span className="font-mono font-bold text-slate-900 tabular-nums">
                {formatPKR(report.setupFeeRevenuePaisa)}
              </span>
            </div>

            <div className="flex items-center justify-between py-1.5 px-3 rounded-lg hover:bg-slate-50 transition-colors">
              <div className="flex items-center gap-2">
                <span className="font-mono text-slate-400 text-[11px]">4030</span>
                <span className="font-medium text-slate-800">
                  Extra Branch Multi-Location Add-On Fees
                </span>
              </div>
              <span className="font-mono font-bold text-slate-900 tabular-nums">
                {formatPKR(report.extraBranchRevenuePaisa)}
              </span>
            </div>

            <div className="flex items-center justify-between py-2 px-3 bg-slate-50 font-bold text-slate-700 border-t border-slate-200">
              <span>Gross Billed Revenue</span>
              <span className="font-mono tabular-nums">{formatPKR(report.grossBilledRevenuePaisa)}</span>
            </div>

            {/* Contra Revenues */}
            <div className="flex items-center justify-between py-1 px-3 text-slate-500">
              <div className="flex items-center gap-2">
                <span className="font-mono text-slate-400 text-[11px]">4080</span>
                <span>Less: Contractual Client Discounts Given</span>
              </div>
              <span className="font-mono text-rose-600 tabular-nums">
                ({formatPKR(report.discountsPaisa)})
              </span>
            </div>

            <div className="flex items-center justify-between py-1 px-3 text-slate-500">
              <div className="flex items-center gap-2">
                <span className="font-mono text-slate-400 text-[11px]">4090</span>
                <span>Less: Credit Notes Issued (Service Adjustments)</span>
              </div>
              <span className="font-mono text-rose-600 tabular-nums">
                ({formatPKR(report.creditNotesPaisa)})
              </span>
            </div>

            <div className="flex items-center justify-between py-1 px-3 text-slate-500">
              <div className="flex items-center gap-2">
                <span className="font-mono text-slate-400 text-[11px]">4095</span>
                <span>Less: Sales Returns & Cash Refunds Disbursed</span>
              </div>
              <span className="font-mono text-rose-600 tabular-nums">
                ({formatPKR(report.salesReturnsPaisa)})
              </span>
            </div>

            {/* Net Operating Revenue Total */}
            <div className="flex items-center justify-between p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200 font-bold text-emerald-900 text-sm">
              <span>NET OPERATING REVENUE</span>
              <span className="font-mono text-base tabular-nums">
                {formatPKR(report.netOperatingRevenuePaisa)}
              </span>
            </div>
          </div>
        </div>

        {/* Section 2: Operating Expenses (OPEX) */}
        <div className="space-y-3">
          <div className="flex items-center justify-between border-b-2 border-slate-800 pb-2">
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
              2. Operating Expenses (OPEX)
            </h3>
            <span className="text-xs font-bold text-slate-500 uppercase font-mono">Amount (PKR)</span>
          </div>

          <div className="space-y-2 text-xs">
            {report.expensesByCategory.map((c) => (
              <div
                key={c.code}
                className="flex items-center justify-between py-1.5 px-3 rounded-lg hover:bg-slate-50 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <span className="font-mono text-slate-400 text-[11px]">{c.code}</span>
                  <span className="font-medium text-slate-800">{c.label}</span>
                </div>
                <span className="font-mono font-bold text-slate-900 tabular-nums">
                  {formatPKR(c.amountPaisa)}
                </span>
              </div>
            ))}

            {/* Total OPEX Total */}
            <div className="flex items-center justify-between p-3.5 rounded-xl bg-rose-50/60 border border-rose-200 font-bold text-rose-900 text-sm">
              <span>TOTAL OPERATING EXPENSES</span>
              <span className="font-mono text-base tabular-nums">
                {formatPKR(report.totalOperatingExpensesPaisa)}
              </span>
            </div>
          </div>
        </div>

        {/* Section 3: Operating Profitability */}
        <div className="p-6 rounded-3xl bg-slate-900 text-white space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
            <div>
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
                Operating Profitability
              </span>
              <h3 className="text-xl font-bold tracking-tight text-white mt-0.5">
                GROSS OPERATING PROFIT / (LOSS)
              </h3>
            </div>
            <div className="text-right">
              <span className="text-xs text-slate-400 block font-medium">Margin Ratio</span>
              <span className="text-lg font-bold text-[#9D2558] font-mono">
                {report.operatingProfitMarginPercent}%
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            <span className="text-sm font-bold text-slate-300">
              Product Operating Profit (Recognized Net Revenue − OPEX)
            </span>
            <span
              className={`text-2xl sm:text-3xl font-bold font-mono tabular-nums underline decoration-double ${
                isProfitable ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {formatPKR(report.grossOperatingProfitPaisa)}
            </span>
          </div>
        </div>

        {/* Section 4: Balance Sheet & Cash Movements Segregation (Strict Accounting Callout) */}
        <div className="p-6 rounded-3xl bg-slate-50 border border-slate-200/80 space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-indigo-600" />
            <h4 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
              4. Balance Sheet & Cash Segregations (Excluded from P&L Revenue)
            </h4>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            In strict compliance with GAAP/IFRS principles, customer advances and government sales taxes
            are recorded as Balance Sheet liabilities upon receipt and are not recognized as earned revenue.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            <div className="p-3.5 rounded-2xl bg-white border border-slate-200 space-y-1">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                Customer Advances Held (Liab 2020)
              </span>
              <span className="font-mono font-bold text-slate-900 text-sm">
                {formatPKR(report.customerAdvancesHeldPaisa)}
              </span>
              <span className="text-[10px] text-slate-400 block">Not earned until invoice allocation</span>
            </div>

            <div className="p-3.5 rounded-2xl bg-white border border-slate-200 space-y-1">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                Sales Tax Liabilities (Liab 2040)
              </span>
              <span className="font-mono font-bold text-slate-900 text-sm">
                {formatPKR(report.taxLiabilitiesCollectedPaisa)}
              </span>
              <span className="text-[10px] text-slate-400 block">FBR / PRA government remittance dues</span>
            </div>

            <div className="p-3.5 rounded-2xl bg-white border border-slate-200 space-y-1">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                Liquid Net Cash Flow
              </span>
              <span className="font-mono font-bold text-[#9D2558] text-sm">
                {formatPKR(report.netCashFlowPaisa)}
              </span>
              <span className="text-[10px] text-slate-400 block">Collections less disbursements</span>
            </div>
          </div>
        </div>
      </div>

      {/* 5. Printable Official Document Modal */}
      <ReportExportModal
        isOpen={isPrintModalOpen}
        onClose={() => setIsPrintModalOpen(false)}
        title="Official Operating Profit & Loss Statement"
        periodLabel={report.periodLabel}
        summaryKPIs={[
          { label: 'Net Operating Revenue', value: formatPKR(report.netOperatingRevenuePaisa) },
          { label: 'Total Operating Expenses', value: formatPKR(report.totalOperatingExpensesPaisa) },
          { label: 'Gross Operating Profit', value: formatPKR(report.grossOperatingProfitPaisa) },
          { label: 'Operating Margin', value: `${report.operatingProfitMarginPercent}%` },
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
