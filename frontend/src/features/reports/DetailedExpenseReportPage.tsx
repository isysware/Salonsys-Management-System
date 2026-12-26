/**
 * SalonSys SaaS Platform Portal — Report 3: Detailed Expense Report
 *
 * Implements itemized operating expenditure audit:
 * - 9 OPEX categories (Hosting, SMS, Marketing, Payroll, Rent, Tools, Legal, Hardware, Misc)
 * - Vendor payables, cash disbursements, payment accounts, and reversal audit tracking
 * - Filterable by Date Range, Category, Disbursing Account, and Status
 * - Deep drill-downs to Company Expenses and Account Ledgers
 * - Full CSV and Print/PDF export integration
 */

import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  TrendingDown,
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
  RefreshCw,
  Wallet,
} from 'lucide-react';
import { usePlatformStore } from '../../store/PlatformStore';
import { ReportDateFilter } from '../../domain/types';
import { calculateDetailedExpenseReport } from '../../domain/calculations/reports';
import { formatPKR } from '../../domain/calculations/money';
import { ReportFilterToolbar } from './components/ReportFilterToolbar';
import { ReportExportModal } from './components/ReportExportModal';
import { exportToCSV, exportToExcel, exportToPDF, ReportExportMetadata } from './utils/exportUtils';

export function DetailedExpenseReportPage() {
  const { state } = usePlatformStore();

  const [filter, setFilter] = useState<ReportDateFilter>({
    preset: 'THIS_MONTH',
  });
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedAccountId, setSelectedAccountId] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);

  // Compute report data
  const report = useMemo(() => {
    return calculateDetailedExpenseReport(state, filter, {
      category: selectedCategory !== 'ALL' ? selectedCategory : undefined,
      accountId: selectedAccountId !== 'ALL' ? selectedAccountId : undefined,
      status: selectedStatus !== 'ALL' ? selectedStatus : undefined,
    });
  }, [state, filter, selectedCategory, selectedAccountId, selectedStatus]);

  // Apply search term filtering
  const filteredItems = useMemo(() => {
    if (!searchTerm.trim()) return report.items;
    const term = searchTerm.toLowerCase();
    return report.items.filter(
      (item) =>
        item.expenseNumber.toLowerCase().includes(term) ||
        item.payee.toLowerCase().includes(term) ||
        item.categoryLabel.toLowerCase().includes(term) ||
        item.description.toLowerCase().includes(term) ||
        (item.referenceNumber && item.referenceNumber.toLowerCase().includes(term))
    );
  }, [report.items, searchTerm]);

  const exportMetadata: ReportExportMetadata = {
    title: 'Detailed Operating Expense Report',
    dateRange: report.periodLabel,
    asOfDate: report.endDate || state.simulationSettings.currentDate,
    accountContext: selectedAccountId !== 'ALL' ? (state.accounts.find((a) => a.id === selectedAccountId)?.name || selectedAccountId) : 'All Accounts',
    generatedBy: 'Super Administrator',
  };

  // Printable & Export rows
  const printHeaders = [
    'Expense #',
    'Date',
    'Payee',
    'Category',
    'Incurred',
    'Cash Paid',
    'Payable Balance',
    'Account',
    'Status',
  ];

  const printRows = filteredItems.map((e) => [
    e.expenseNumber,
    e.expenseDate,
    e.payee,
    e.categoryLabel,
    formatPKR(e.amountPaisa),
    formatPKR(e.paidAmountPaisa),
    formatPKR(e.payableBalancePaisa),
    e.accountName || 'N/A',
    e.status,
  ]);

  const grandTotals = [
    'Total / Summary',
    `${filteredItems.length} Expenses`,
    '-',
    '-',
    formatPKR(report.totalIncurredPaisa),
    formatPKR(report.totalCashDisbursedPaisa),
    formatPKR(report.totalPayableLiabilitiesPaisa),
    '-',
    '-',
  ];

  // Export CSV Handler
  const handleExportCSV = () => {
    const headers = [
      'Expense #',
      'Date',
      'Payee / Vendor',
      'Category',
      'Description',
      'Amount Incurred (PKR)',
      'Cash Paid (PKR)',
      'Payable Balance (PKR)',
      'Payment Account',
      'Status',
      'Reversed',
      'Recovered Amount (PKR)',
    ];

    const rows = filteredItems.map((e) => [
      e.expenseNumber,
      e.expenseDate,
      e.payee,
      e.categoryLabel,
      e.description,
      (e.amountPaisa / 100).toFixed(2),
      (e.paidAmountPaisa / 100).toFixed(2),
      (e.payableBalancePaisa / 100).toFixed(2),
      e.accountName || 'N/A',
      e.status,
      e.isReversed ? 'YES' : 'NO',
      (e.recoveredAmountPaisa / 100).toFixed(2),
    ]);

    exportToCSV('Detailed_Expense_Report', headers, rows, exportMetadata);
  };

  // Export Excel Handler
  const handleExportExcel = () => {
    exportToExcel('Detailed_Expense_Report', printHeaders, printRows, exportMetadata, grandTotals);
  };

  // Export PDF Handler
  const handleExportPDF = () => {
    exportToPDF('Detailed_Expense_Report', printHeaders, printRows, exportMetadata, grandTotals, [
      { label: 'Incurred', value: formatPKR(report.totalIncurredPaisa) },
      { label: 'Cash Disbursed', value: formatPKR(report.totalCashDisbursedPaisa) },
      { label: 'Payables (Liabilities)', value: formatPKR(report.totalPayableLiabilitiesPaisa) },
      { label: 'Net OPEX Recognized', value: formatPKR(report.netRecognizedExpensePaisa) },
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
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-rose-50 text-rose-700 border border-rose-200">
                Report 3 • Cost Management
              </span>
              <span className="text-xs text-slate-500 font-medium">
                Period: {report.periodLabel}
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 mt-0.5">
              Detailed Expense Report
            </h1>
          </div>
        </div>
      </div>

      {/* 2. Executive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Card 1: Total Incurred */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm relative overflow-hidden group hover:border-[#9D2558]/30 transition-all min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider truncate">
              Total Incurred (Gross)
            </span>
            <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4" />
            </div>
          </div>
          <p className="text-xl sm:text-2xl font-bold text-slate-900 mt-2 font-mono tabular-nums truncate">
            {formatPKR(report.totalIncurredPaisa)}
          </p>
          <div className="flex items-center justify-between text-xs text-slate-500 mt-2 pt-2 border-t border-slate-100 gap-1 truncate">
            <span className="truncate">Reversals: {formatPKR(report.totalReversedPaisa)}</span>
            <span className="font-mono shrink-0">{filteredItems.length} bills</span>
          </div>
        </div>

        {/* Card 2: Cash Disbursed */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm relative overflow-hidden group hover:border-[#9D2558]/30 transition-all min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider truncate">
              Actual Cash Disbursed
            </span>
            <div className="w-8 h-8 rounded-xl bg-[#9D2558]/10 text-[#9D2558] flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <p className="text-xl sm:text-2xl font-bold text-[#9D2558] mt-2 font-mono tabular-nums truncate">
            {formatPKR(report.totalCashDisbursedPaisa)}
          </p>
          <div className="flex items-center justify-between text-xs text-slate-500 mt-2 pt-2 border-t border-slate-100 gap-1 truncate">
            <span className="truncate">Asset Accounts Paid Out</span>
            <span className="font-semibold text-[#9D2558] shrink-0">Liquid Outflow</span>
          </div>
        </div>

        {/* Card 3: Accrued Payables */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm relative overflow-hidden group hover:border-[#9D2558]/30 transition-all min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider truncate">
              Accrued Payables (Liabilities)
            </span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <p className="text-xl sm:text-2xl font-bold text-amber-600 mt-2 font-mono tabular-nums truncate">
            {formatPKR(report.totalPayableLiabilitiesPaisa)}
          </p>
          <div className="flex items-center justify-between text-xs text-slate-500 mt-2 pt-2 border-t border-slate-100 gap-1 truncate">
            <span className="truncate">Approved Unpaid Dues</span>
            <span className="font-semibold text-amber-700 shrink-0">Vendor Debt</span>
          </div>
        </div>

        {/* Card 4: Net Recognized OPEX */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm relative overflow-hidden group hover:border-[#9D2558]/30 transition-all min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider truncate">
              Net Recognized OPEX
            </span>
            <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
              <TrendingDown className="w-4 h-4" />
            </div>
          </div>
          <p className="text-xl sm:text-2xl font-bold text-rose-600 mt-2 font-mono tabular-nums truncate">
            {formatPKR(report.netRecognizedExpensePaisa)}
          </p>
          <div className="flex items-center justify-between text-xs text-slate-500 mt-2 pt-2 border-t border-slate-100 gap-1 truncate">
            <span className="truncate">Excludes Reversals</span>
            <span className="font-semibold text-rose-700 shrink-0">P&L Charge</span>
          </div>
        </div>
      </div>

      {/* 3. Category Distribution Bar & Account Summary Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Category Breakdown (2 Cols) */}
        <div className="lg:col-span-2 p-5 rounded-3xl bg-white border border-slate-200/80 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 tracking-tight">
              Expense Allocation by Category
            </h3>
            <span className="text-xs text-slate-400 font-medium">9 Categories Tracked</span>
          </div>
          <div className="space-y-2">
            {report.byCategory.slice(0, 5).map((cat) => (
              <div key={cat.category} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-700">{cat.label}</span>
                  <span className="font-mono text-slate-900 font-bold">
                    {formatPKR(cat.amountPaisa)} ({cat.percent}%)
                  </span>
                </div>
                <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#9D2558] rounded-full transition-all duration-500"
                    style={{ width: `${Math.min(100, Math.max(2, cat.percent))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Disbursement by Account (1 Col) */}
        <div className="p-5 rounded-3xl bg-white border border-slate-200/80 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 tracking-tight">
              Disbursed by Account
            </h3>
            <Link
              to="/finance/accounts"
              className="text-xs text-[#9D2558] font-bold hover:underline flex items-center gap-1"
            >
              <span>Accounts</span>
              <ExternalLink className="w-3 h-3" />
            </Link>
          </div>
          <div className="space-y-2.5">
            {report.byAccount.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">No cash disbursements in this period</p>
            ) : (
              report.byAccount.map((acc) => (
                <div
                  key={acc.accountId}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <Wallet className="w-3.5 h-3.5 text-slate-500" />
                    <span className="font-bold text-slate-800">{acc.accountName}</span>
                  </div>
                  <span className="font-mono font-bold text-slate-900">
                    {formatPKR(acc.amountPaisa)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* 4. Filter Toolbar with Category, Account, Status */}
      <ReportFilterToolbar
        filter={filter}
        onFilterChange={setFilter}
        searchTerm={searchTerm}
        onSearchChange={setSearchTerm}
        searchPlaceholder="Search expense #, payee, category, description..."
        onExportExcel={handleExportExcel}
        onExportPDF={handleExportPDF}
        onExportCSV={handleExportCSV}
        onPrint={() => setIsPrintModalOpen(true)}
      >
        {/* Category Filter */}
        <select
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
          aria-label="Filter by expense category"
          className="px-3 py-2 rounded-xl text-xs font-bold border border-slate-200 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20"
        >
          <option value="ALL">All Categories</option>
          <option value="HOSTING">Cloud Hosting (5010)</option>
          <option value="SMS_GATEWAY">SMS Gateway (5020)</option>
          <option value="MARKETING">Marketing (5030)</option>
          <option value="SALARIES">Salaries & Payroll (5040)</option>
          <option value="OFFICE_RENT">Office Rent (5050)</option>
          <option value="SOFTWARE_TOOLS">Software Tools (5060)</option>
          <option value="LEGAL_COMPLIANCE">Legal & Audit (5070)</option>
          <option value="HARDWARE_EQUIPMENT">Hardware (5080)</option>
          <option value="MISC">Misc Operating (5090)</option>
        </select>

        {/* Account Filter */}
        <select
          value={selectedAccountId}
          onChange={(e) => setSelectedAccountId(e.target.value)}
          aria-label="Filter by payment account"
          className="px-3 py-2 rounded-xl text-xs font-bold border border-slate-200 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20"
        >
          <option value="ALL">All Accounts</option>
          {state.accounts.map((acc) => (
            <option key={acc.id} value={acc.id}>
              {acc.name}
            </option>
          ))}
        </select>

        {/* Status Filter */}
        <select
          value={selectedStatus}
          onChange={(e) => setSelectedStatus(e.target.value)}
          aria-label="Filter by expense status"
          className="px-3 py-2 rounded-xl text-xs font-bold border border-slate-200 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20"
        >
          <option value="ALL">All Statuses</option>
          <option value="APPROVED">Approved / Unpaid</option>
          <option value="PAID">Paid</option>
          <option value="PARTIALLY_PAID">Partially Paid</option>
          <option value="REVERSED">Reversed</option>
        </select>
      </ReportFilterToolbar>

      {/* 5. Itemized Expense Register Table */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900 tracking-tight">
              Itemized Operating Expense Register
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Showing {filteredItems.length} records matching the selected period and filters
            </p>
          </div>
          <div className="text-xs font-bold text-slate-600 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200">
            Net OPEX: {formatPKR(report.netRecognizedExpensePaisa)}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/75 border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Expense #</th>
                <th className="py-3 px-3">Date</th>
                <th className="py-3 px-4">Payee / Vendor</th>
                <th className="py-3 px-3">Category</th>
                <th className="py-3 px-4">Description</th>
                <th className="py-3 px-3 text-right">Incurred</th>
                <th className="py-3 px-3 text-right">Cash Paid</th>
                <th className="py-3 px-3 text-right">Payable</th>
                <th className="py-3 px-3">Account</th>
                <th className="py-3 px-3 text-center">Status</th>
                <th className="py-3 px-4 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-sans">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-12 text-center text-slate-400">
                    <TrendingDown className="w-10 h-10 mx-auto mb-2 opacity-30 text-slate-400" />
                    <p className="font-bold text-slate-600">No expenses match your active filters</p>
                    <p className="text-xs text-slate-400 mt-1">Try selecting a different date range or clearing filters.</p>
                  </td>
                </tr>
              ) : (
                filteredItems.map((exp) => {
                  const isPaid = exp.status === 'PAID';
                  const isReversed = exp.isReversed;
                  const isPartial = exp.status === 'PARTIALLY_PAID';

                  return (
                    <tr
                      key={exp.id}
                      className={`hover:bg-slate-50/80 transition-colors ${
                        isReversed ? 'bg-rose-50/20 opacity-75' : ''
                      }`}
                    >
                      {/* Expense # */}
                      <td className="py-3 px-4 font-mono font-bold text-slate-900">
                        <Link
                          to={`/finance/expenses`}
                          className="hover:text-[#9D2558] hover:underline"
                        >
                          {exp.expenseNumber}
                        </Link>
                      </td>

                      {/* Date */}
                      <td className="py-3 px-3 text-slate-600 font-mono text-[11px] whitespace-nowrap">
                        {exp.expenseDate}
                      </td>

                      {/* Payee / Vendor */}
                      <td className="py-3 px-4 font-bold text-slate-900">
                        {exp.payee}
                      </td>

                      {/* Category */}
                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-700 border border-slate-200 whitespace-nowrap">
                          {exp.categoryLabel}
                        </span>
                      </td>

                      {/* Description */}
                      <td className="py-3 px-4 text-slate-500 text-[11px] max-w-[200px] truncate">
                        {exp.description}
                      </td>

                      {/* Incurred */}
                      <td className="py-3 px-3 text-right font-mono font-bold tabular-nums text-slate-900">
                        {formatPKR(exp.amountPaisa)}
                      </td>

                      {/* Cash Paid */}
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-600 font-bold">
                        {exp.paidAmountPaisa > 0 ? formatPKR(exp.paidAmountPaisa) : '—'}
                      </td>

                      {/* Payable */}
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        {exp.payableBalancePaisa > 0 ? (
                          <span className="font-bold text-amber-600">
                            {formatPKR(exp.payableBalancePaisa)}
                          </span>
                        ) : (
                          <span className="text-slate-400">0.00</span>
                        )}
                      </td>

                      {/* Account */}
                      <td className="py-3 px-3 text-slate-600 text-[11px] whitespace-nowrap">
                        {exp.accountName || '—'}
                      </td>

                      {/* Status */}
                      <td className="py-3 px-3 text-center">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                            isReversed
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : isPaid
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : isPartial
                              ? 'bg-amber-50 text-amber-700 border-amber-200'
                              : 'bg-blue-50 text-blue-700 border-blue-200'
                          }`}
                        >
                          {exp.status}
                        </span>
                      </td>

                      {/* Action */}
                      <td className="py-3 px-4 text-center">
                        <Link
                          to="/finance/expenses"
                          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-[#9D2558] hover:text-white text-slate-600 text-[11px] font-bold transition-all inline-flex items-center gap-1 cursor-pointer"
                          title="View in Company Expenses"
                        >
                          <span>Manage</span>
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
        title="Detailed Operating Expense Report"
        periodLabel={report.periodLabel}
        summaryKPIs={[
          { label: 'Incurred', value: formatPKR(report.totalIncurredPaisa) },
          { label: 'Cash Disbursed', value: formatPKR(report.totalCashDisbursedPaisa) },
          { label: 'Payables (Liabilities)', value: formatPKR(report.totalPayableLiabilitiesPaisa) },
          { label: 'Net OPEX Recognized', value: formatPKR(report.netRecognizedExpensePaisa) },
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
