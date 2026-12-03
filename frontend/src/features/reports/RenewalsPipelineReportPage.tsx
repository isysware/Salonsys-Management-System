/**
 * SalonSys SaaS Platform Portal — Report 10: Renewals & Subscription Pipeline (Batch 9B)
 *
 * Implements renewal horizon intelligence and contract pipeline visibility:
 * - Upcoming renewal pipeline categorized by horizons: Overdue, 7-day, 15-day, 30-day, Future
 * - Auto-renew vs manual renewal status breakdown
 * - Contract renewal fees and projected pipeline cash flows
 * - Linked renewal invoices and settlement status
 * - Full CSV and Print/PDF export integration
 */

import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarClock,
  Clock,
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  Calendar,
  Building2,
  RefreshCw,
  Layers,
  ShieldCheck,
  ExternalLink,
  Search,
  Filter,
  FileSpreadsheet,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import { usePlatformStore } from '../../store/PlatformStore';
import { ReportDateFilter } from '../../domain/types';
import { calculateRenewalsPipelineReport } from '../../domain/calculations/reports';
import { formatPKR } from '../../domain/calculations/money';
import { ReportFilterToolbar } from './components/ReportFilterToolbar';
import { ReportExportModal } from './components/ReportExportModal';
import { exportToCSV, exportToExcel, exportToPDF, ReportExportMetadata } from './utils/exportUtils';

export function RenewalsPipelineReportPage() {
  const { state } = usePlatformStore();

  const [filter, setFilter] = useState<ReportDateFilter>({
    preset: 'ALL_TIME',
  });
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedHorizon, setSelectedHorizon] = useState<string>('ALL');
  const [selectedPlanCode, setSelectedPlanCode] = useState<string>('ALL');
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);

  // Compute report data
  const report = useMemo(() => {
    return calculateRenewalsPipelineReport(state, filter, {
      horizon: selectedHorizon !== 'ALL' ? selectedHorizon : undefined,
      planCode: selectedPlanCode !== 'ALL' ? selectedPlanCode : undefined,
    });
  }, [state, filter, selectedHorizon, selectedPlanCode]);

  // Apply client-side search
  const filteredItems = useMemo(() => {
    if (!searchTerm.trim()) return report.items;
    const term = searchTerm.toLowerCase();
    return report.items.filter(
      (item) =>
        item.tenantName.toLowerCase().includes(term) ||
        item.planCode.toLowerCase().includes(term) ||
        item.subscriptionId.toLowerCase().includes(term) ||
        (item.renewalInvoiceNumber && item.renewalInvoiceNumber.toLowerCase().includes(term))
    );
  }, [report.items, searchTerm]);

  const exportMetadata: ReportExportMetadata = {
    title: 'Subscription Renewals & Pipeline Forecast',
    dateRange: `As of ${report.asOfDate}`,
    asOfDate: report.asOfDate,
    generatedBy: 'Super Administrator',
  };

  // Printable modal rows
  const printHeaders = [
    'Salon Name',
    'Plan',
    'Current Expiry',
    'Days Left',
    'Renewal Fee',
    'Auto Renew',
    'Invoice #',
  ];

  const printRows = filteredItems.map((i) => [
    i.tenantName,
    i.planCode,
    i.periodEnd,
    i.daysRemaining < 0 ? `Overdue (${Math.abs(i.daysRemaining)}d)` : `${i.daysRemaining} days`,
    formatPKR(i.renewalFeePaisa),
    i.autoRenew ? 'Auto' : 'Manual',
    i.renewalInvoiceNumber || 'Pending',
  ]);

  const grandTotals = [
    'Total Pipeline',
    `${filteredItems.length} Subscriptions`,
    '-',
    '-',
    formatPKR(report.totalDuePipelinePaisa),
    `${report.autoRenewCount} Auto / ${report.manualRenewCount} Manual`,
    '-',
  ];

  // CSV Export Handler
  const handleExportCSV = () => {
    const headers = [
      'Salon Name',
      'Plan Code',
      'Status',
      'Period Start',
      'Period End',
      'Days Remaining',
      'Horizon',
      'Renewal Fee (PKR)',
      'Auto-Renew',
      'Renewal Invoice #',
      'Invoice Status',
    ];

    const rows = filteredItems.map((i) => [
      i.tenantName,
      i.planCode,
      i.status,
      i.periodStart,
      i.periodEnd,
      i.daysRemaining,
      i.horizonBucket,
      (i.renewalFeePaisa / 100).toFixed(2),
      i.autoRenew ? 'YES' : 'NO',
      i.renewalInvoiceNumber || 'NOT_GENERATED',
      i.invoiceStatus || 'N/A',
    ]);

    exportToCSV('Renewals_Pipeline_Report', headers, rows, exportMetadata);
  };

  // Export Excel Handler
  const handleExportExcel = () => {
    exportToExcel('Renewals_Pipeline_Report', printHeaders, printRows, exportMetadata, grandTotals);
  };

  // Export PDF Handler
  const handleExportPDF = () => {
    exportToPDF('Renewals_Pipeline_Report', printHeaders, printRows, exportMetadata, grandTotals, [
      { label: 'Total Due Pipeline', value: formatPKR(report.totalDuePipelinePaisa) },
      { label: 'Due in 7 Days', value: formatPKR(report.dueIn7DaysPaisa) },
      { label: 'Auto-Renew Adoption', value: `${autoRenewRate}%` },
      { label: 'Overdue Renewals', value: `${report.overdueCount} Salons` },
    ]);
  };

  const autoRenewRate =
    report.autoRenewCount + report.manualRenewCount > 0
      ? Math.round((report.autoRenewCount / (report.autoRenewCount + report.manualRenewCount)) * 100)
      : 0;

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
            <span className="text-xs font-medium text-slate-500">Pipeline Forecast</span>
          </div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Subscription Renewals &amp; Pipeline Report
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#9D2558]/10 text-[#9D2558] border border-[#9D2558]/20">
              Report 10
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Contract renewal horizons, auto-renew adoption, pipeline fees, and linked billing renewal status.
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
        searchPlaceholder="Search salon, plan, or invoice #..."
        onExportExcel={handleExportExcel}
        onExportPDF={handleExportPDF}
        onExportCSV={handleExportCSV}
        onPrint={() => setIsPrintModalOpen(true)}
      >
        <select
          value={selectedHorizon}
          onChange={(e) => setSelectedHorizon(e.target.value)}
          aria-label="Filter by renewal horizon"
          className="px-3 py-2 rounded-xl text-xs font-bold border border-slate-200 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20"
        >
          <option value="ALL">All Horizons</option>
          <option value="OVERDUE">Overdue / Past Due</option>
          <option value="DUE_7_DAYS">Within 7 Days</option>
          <option value="DUE_15_DAYS">Within 15 Days</option>
          <option value="DUE_30_DAYS">Within 30 Days</option>
          <option value="FUTURE">Future (&gt;30 Days)</option>
        </select>

        <select
          value={selectedPlanCode}
          onChange={(e) => setSelectedPlanCode(e.target.value)}
          aria-label="Filter by plan"
          className="px-3 py-2 rounded-xl text-xs font-bold border border-slate-200 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20"
        >
          <option value="ALL">All Plans</option>
          <option value="BASIC">Basic</option>
          <option value="STANDARD">Standard</option>
          <option value="PRO">Pro Enterprise</option>
        </select>
      </ReportFilterToolbar>

      {/* 3. Compact Metric Summary Strip & Horizon Quick Buttons */}
      <div className="space-y-3">
        <div className="px-5 py-3.5 rounded-2xl bg-white border border-slate-200/80 shadow-xs flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-6 divide-x divide-slate-100 text-xs">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                <CalendarClock className="w-4 h-4 text-[#9D2558]" />
              </div>
              <div>
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Total Renewal Pipeline</div>
                <div className="text-sm font-bold text-slate-900 font-sans tabular-nums">
                  {formatPKR(report.totalDuePipelinePaisa)}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 pl-6">
              <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4" />
              </div>
              <div>
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Due Within 7 Days</div>
                <div className="text-sm font-bold text-amber-900 font-sans tabular-nums">
                  {formatPKR(report.dueIn7DaysPaisa)}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 pl-6">
              <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div>
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Overdue / In Grace</div>
                <div className="text-sm font-bold text-rose-800 font-sans tabular-nums">
                  {formatPKR(report.overduePaisa)}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 pl-6">
              <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                <RefreshCw className="w-4 h-4 text-emerald-600" />
              </div>
              <div>
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Auto-Renew Adoption</div>
                <div className="text-sm font-bold text-emerald-700 font-sans tabular-nums">
                  {autoRenewRate}%
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
            <span className="text-xs font-bold text-slate-600 bg-slate-50 px-2.5 py-1 rounded-xl border border-slate-200">
              {filteredItems.length} Contracts
            </span>
          </div>
        </div>

        {/* 5 Horizon Quick Filters */}
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-2.5">
          <button
            type="button"
            onClick={() => setSelectedHorizon(selectedHorizon === 'OVERDUE' ? 'ALL' : 'OVERDUE')}
            className={`px-3 py-2 rounded-xl text-left border transition-all cursor-pointer ${
              selectedHorizon === 'OVERDUE'
                ? 'bg-rose-50 border-rose-300 ring-2 ring-rose-400/20'
                : 'bg-white hover:bg-slate-50 border-slate-200/80 shadow-2xs'
            }`}
          >
            <div className="text-[10px] font-bold uppercase text-rose-700 truncate">Past Due / Grace</div>
            <div className="text-xs font-bold text-slate-900 tabular-nums">{formatPKR(report.overduePaisa)}</div>
          </button>

          <button
            type="button"
            onClick={() => setSelectedHorizon(selectedHorizon === 'DUE_7_DAYS' ? 'ALL' : 'DUE_7_DAYS')}
            className={`px-3 py-2 rounded-xl text-left border transition-all cursor-pointer ${
              selectedHorizon === 'DUE_7_DAYS'
                ? 'bg-amber-50 border-amber-300 ring-2 ring-amber-400/20'
                : 'bg-white hover:bg-slate-50 border-slate-200/80 shadow-2xs'
            }`}
          >
            <div className="text-[10px] font-bold uppercase text-amber-700 truncate">Within 7 Days</div>
            <div className="text-xs font-bold text-slate-900 tabular-nums">{formatPKR(report.dueIn7DaysPaisa)}</div>
          </button>

          <button
            type="button"
            onClick={() => setSelectedHorizon(selectedHorizon === 'DUE_15_DAYS' ? 'ALL' : 'DUE_15_DAYS')}
            className={`px-3 py-2 rounded-xl text-left border transition-all cursor-pointer ${
              selectedHorizon === 'DUE_15_DAYS'
                ? 'bg-blue-50 border-blue-300 ring-2 ring-blue-400/20'
                : 'bg-white hover:bg-slate-50 border-slate-200/80 shadow-2xs'
            }`}
          >
            <div className="text-[10px] font-bold uppercase text-blue-700 truncate">8 to 15 Days</div>
            <div className="text-xs font-bold text-slate-900 tabular-nums">{formatPKR(report.dueIn15DaysPaisa)}</div>
          </button>

          <button
            type="button"
            onClick={() => setSelectedHorizon(selectedHorizon === 'DUE_30_DAYS' ? 'ALL' : 'DUE_30_DAYS')}
            className={`px-3 py-2 rounded-xl text-left border transition-all cursor-pointer ${
              selectedHorizon === 'DUE_30_DAYS'
                ? 'bg-purple-50 border-purple-300 ring-2 ring-purple-400/20'
                : 'bg-white hover:bg-slate-50 border-slate-200/80 shadow-2xs'
            }`}
          >
            <div className="text-[10px] font-bold uppercase text-purple-700 truncate">16 to 30 Days</div>
            <div className="text-xs font-bold text-slate-900 tabular-nums">{formatPKR(report.dueIn30DaysPaisa)}</div>
          </button>

          <button
            type="button"
            onClick={() => setSelectedHorizon(selectedHorizon === 'FUTURE' ? 'ALL' : 'FUTURE')}
            className={`px-3 py-2 rounded-xl text-left border transition-all cursor-pointer ${
              selectedHorizon === 'FUTURE'
                ? 'bg-emerald-50 border-emerald-300 ring-2 ring-emerald-400/20'
                : 'bg-white hover:bg-slate-50 border-slate-200/80 shadow-2xs'
            }`}
          >
            <div className="text-[10px] font-bold uppercase text-emerald-700 truncate">Future (&gt;30d)</div>
            <div className="text-xs font-bold text-slate-900 tabular-nums">{formatPKR(report.futurePaisa)}</div>
          </button>
        </div>
      </div>

      {/* 6. Pipeline Subscriptions Detailed Table */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <h2 className="text-sm font-bold text-slate-900 tracking-tight">
              Subscription Renewal Pipeline Records
            </h2>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600">
              {filteredItems.length} Contracts
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/75 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                <th className="py-3.5 px-4">Salon Name & Plan</th>
                <th className="py-3.5 px-4">Contract Period</th>
                <th className="py-3.5 px-4 text-center">Horizon Status</th>
                <th className="py-3.5 px-4 text-right">Renewal Fee (PKR)</th>
                <th className="py-3.5 px-4 text-center">Billing Engine</th>
                <th className="py-3.5 px-4">Renewal Invoice</th>
                <th className="py-3.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-slate-400">
                    No subscriptions match the selected criteria.
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => {
                  let horizonBadge = (
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-600">
                      Future
                    </span>
                  );
                  if (item.horizonBucket === 'OVERDUE') {
                    horizonBadge = (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-100 text-rose-700 border border-rose-200">
                        Past Due ({Math.abs(item.daysRemaining)}d)
                      </span>
                    );
                  } else if (item.horizonBucket === 'DUE_7_DAYS') {
                    horizonBadge = (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                        Due in {item.daysRemaining}d
                      </span>
                    );
                  } else if (item.horizonBucket === 'DUE_15_DAYS') {
                    horizonBadge = (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-100 text-blue-700">
                        In {item.daysRemaining}d
                      </span>
                    );
                  } else if (item.horizonBucket === 'DUE_30_DAYS') {
                    horizonBadge = (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-purple-100 text-purple-700">
                        In {item.daysRemaining}d
                      </span>
                    );
                  }

                  return (
                    <tr key={item.subscriptionId} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-900">{item.tenantName}</div>
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-0.5">
                          <span className="text-[#9D2558] font-semibold">{item.planCode}</span>
                          <span>•</span>
                          <span className="tabular-nums">{item.subscriptionId}</span>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 tabular-nums text-slate-600 text-[11px]">
                        <div>Start: {item.periodStart}</div>
                        <div className="text-slate-900 font-bold">End: {item.periodEnd}</div>
                      </td>

                      <td className="py-3.5 px-4 text-center">
                        {horizonBadge}
                      </td>

                      <td className="py-3.5 px-4 text-right font-bold text-slate-900 tabular-nums">
                        {formatPKR(item.renewalFeePaisa)}
                      </td>

                      <td className="py-3.5 px-4 text-center">
                        {item.autoRenew ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <RefreshCw className="w-2.5 h-2.5" />
                            Auto-Renew
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">
                            Manual
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        {item.hasRenewalInvoice ? (
                          <div>
                            <div className="font-mono font-bold text-[#9D2558] text-[11px]">
                              {item.renewalInvoiceNumber}
                            </div>
                            <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-slate-100 text-slate-700">
                              {item.invoiceStatus}
                            </span>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400 italic">
                            Unbilled (Pending Lead Time)
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <Link
                          to="/subscriptions/renewals"
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#9D2558] hover:text-[#801D48] hover:underline"
                        >
                          Manage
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
        title="Subscription Renewals & Pipeline Report"
        periodLabel={`Cutoff: ${report.asOfDate}`}
        asOfDate={report.asOfDate}
        summaryKPIs={[
          { label: 'Total Due Pipeline', value: formatPKR(report.totalDuePipelinePaisa) },
          { label: 'Due in 7 Days', value: formatPKR(report.dueIn7DaysPaisa) },
          { label: 'Auto-Renew Adoption', value: `${autoRenewRate}%` },
          { label: 'Overdue Renewals', value: `${report.overdueCount} Salons` },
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
