/**
 * SalonSys SaaS Platform Portal — Report 9: MRR & ARR Report (Batch 9B)
 *
 * Implements pure SaaS recurring subscription revenue analytics:
 * - Contracted Monthly Recurring Revenue (MRR) & Annual Run Rate (ARR = MRR * 12)
 * - Plan distribution (Basic, Standard, Pro) with ARPU and fleet share percentages
 * - MRR Bridge: Starting MRR, New MRR, Expansion, Contraction, Churned MRR
 * - Strict Invariant: Setup fees, sales tax liabilities, and non-recurring items strictly excluded
 * - Full CSV and Print/PDF export integration
 */

import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  TrendingUp,
  Boxes,
  Users,
  DollarSign,
  ChevronLeft,
  Calendar,
  Building2,
  ExternalLink,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  BarChart3,
  Layers,
} from 'lucide-react';
import { usePlatformStore } from '../../store/PlatformStore';
import { ReportDateFilter } from '../../domain/types';
import { calculateMrrArrReport } from '../../domain/calculations/reports';
import { formatPKR } from '../../domain/calculations/money';
import { ReportFilterToolbar } from './components/ReportFilterToolbar';
import { ReportExportModal } from './components/ReportExportModal';
import { exportToCSV, exportToExcel, exportToPDF, ReportExportMetadata } from './utils/exportUtils';

export function MrrArrReportPage() {
  const { state } = usePlatformStore();

  const [filter, setFilter] = useState<ReportDateFilter>({
    preset: 'ALL_TIME',
  });
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedPlanCode, setSelectedPlanCode] = useState<string>('ALL');
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);

  // Compute report data
  const report = useMemo(() => {
    return calculateMrrArrReport(state, filter);
  }, [state, filter]);

  // Apply search & plan filter
  const filteredItems = useMemo(() => {
    return report.items.filter((item) => {
      if (selectedPlanCode !== 'ALL' && item.planCode !== selectedPlanCode) return false;
      if (!searchTerm.trim()) return true;
      const term = searchTerm.toLowerCase();
      return (
        item.tenantName.toLowerCase().includes(term) ||
        item.slug.toLowerCase().includes(term) ||
        item.planCode.toLowerCase().includes(term)
      );
    });
  }, [report.items, selectedPlanCode, searchTerm]);

  const exportMetadata: ReportExportMetadata = {
    title: 'Monthly & Annual Recurring Revenue (MRR / ARR)',
    dateRange: `As of ${report.asOfDate}`,
    asOfDate: report.asOfDate,
    generatedBy: 'Super Administrator',
  };

  // Printable modal rows
  const printHeaders = ['Salon Name', 'Plan', 'Branches', 'Monthly Fee (MRR)', 'Annual Run Rate (ARR)', 'Join Date', 'Anchor'];
  const printRows = filteredItems.map((i) => [
    i.tenantName,
    i.planCode,
    i.branchesCount,
    formatPKR(i.contractMonthlyPaisa),
    formatPKR(i.annualRunRatePaisa),
    i.joinDate,
    i.billingAnchorType,
  ]);

  const grandTotals = [
    'Total / Fleet',
    `${filteredItems.length} Salons`,
    '-',
    formatPKR(report.contractedMrrPaisa),
    formatPKR(report.annualRunRatePaisa),
    '-',
    '-',
  ];

  // Export CSV Handler
  const handleExportCSV = () => {
    const headers = [
      'Salon Name',
      'Slug',
      'Plan Code',
      'Status',
      'Branches Count',
      'Extra Branches',
      'Contracted Monthly MRR (PKR)',
      'Annual Run Rate ARR (PKR)',
      'Join Date',
      'Billing Anchor',
    ];

    const rows = filteredItems.map((i) => [
      i.tenantName,
      i.slug,
      i.planCode,
      i.status,
      i.branchesCount,
      i.extraBranches,
      (i.contractMonthlyPaisa / 100).toFixed(2),
      (i.annualRunRatePaisa / 100).toFixed(2),
      i.joinDate,
      i.billingAnchorType,
    ]);

    exportToCSV('MRR_ARR_Report', headers, rows, exportMetadata);
  };

  // Export Excel Handler
  const handleExportExcel = () => {
    exportToExcel('MRR_ARR_Report', printHeaders, printRows, exportMetadata, grandTotals);
  };

  // Export PDF Handler
  const handleExportPDF = () => {
    exportToPDF('MRR_ARR_Report', printHeaders, printRows, exportMetadata, grandTotals, [
      { label: 'Contracted MRR', value: formatPKR(report.contractedMrrPaisa) },
      { label: 'Annual Run Rate (ARR)', value: formatPKR(report.annualRunRatePaisa) },
      { label: 'Active Fleet', value: `${report.activeRecurringSalons} Salons` },
      { label: 'Average ARPU', value: formatPKR(report.averageRevenuePerUserPaisa) },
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
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-rose-50 text-[#9D2558] border border-rose-200">
                Report 9 • SaaS Recurring Valuation
              </span>
              <span className="text-xs text-slate-500 font-medium">
                As of Date: {report.asOfDate}
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 mt-0.5">
              MRR &amp; ARR SaaS Revenue Report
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
        searchPlaceholder="Search salon name, plan, slug..."
        onExportExcel={handleExportExcel}
        onExportPDF={handleExportPDF}
        onExportCSV={handleExportCSV}
        onPrint={() => setIsPrintModalOpen(true)}
      >
        <select
          value={selectedPlanCode}
          onChange={(e) => setSelectedPlanCode(e.target.value)}
          aria-label="Filter by plan"
          className="px-3 py-2 rounded-xl text-xs font-bold border border-slate-200 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20"
        >
          <option value="ALL">All Subscription Tiers</option>
          <option value="BASIC">Basic Plan</option>
          <option value="STANDARD">Standard Growth</option>
          <option value="PRO">Pro Enterprise</option>
        </select>
      </ReportFilterToolbar>

      {/* 3. Compact Metric Summary Strip */}
      <div className="px-5 py-3.5 rounded-2xl bg-white border border-slate-200/80 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-6 divide-x divide-slate-100 text-xs">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#9D2558]/10 text-[#9D2558] flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Contracted MRR</div>
              <div className="text-sm font-bold text-[#9D2558] font-sans tabular-nums">
                {formatPKR(report.contractedMrrPaisa)}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 pl-6">
            <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <BarChart3 className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Annual Run Rate (ARR)</div>
              <div className="text-sm font-bold text-indigo-600 font-sans tabular-nums">
                {formatPKR(report.annualRunRatePaisa)}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 pl-6">
            <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Active Contract Fleet</div>
              <div className="text-sm font-bold text-slate-900 font-sans tabular-nums">
                {report.activeRecurringSalons} <span className="text-xs font-normal text-slate-500">Salons</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 pl-6">
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <DollarSign className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Avg Rev / Salon (ARPU)</div>
              <div className="text-sm font-bold text-emerald-600 font-sans tabular-nums">
                {formatPKR(report.averageRevenuePerUserPaisa)}
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
          {report.planDistribution.map((p) => (
            <span key={p.planCode} className="px-2 py-0.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px]">
              {p.planName}: <strong className="font-sans tabular-nums text-slate-800">{p.salonsCount}</strong>
            </span>
          ))}
          <span className="text-xs font-bold text-slate-600 bg-slate-50 px-2.5 py-1 rounded-xl border border-slate-200 ml-1">
            {filteredItems.length} Contracts
          </span>
        </div>
      </div>

      {/* 4. High-Density Salon Contracts Register */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900 tracking-tight">
              Active Recurring Client Register
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Showing {filteredItems.length} contracted subscriptions contributing to platform MRR
            </p>
          </div>
          <div className="text-xs font-bold text-slate-600 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200">
            ARR Run Rate: <span className="font-sans tabular-nums">{formatPKR(report.annualRunRatePaisa)}</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/75 border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Salon Name</th>
                <th className="py-3 px-3">Plan</th>
                <th className="py-3 px-3 text-center">Status</th>
                <th className="py-3 px-3 text-center">Branches</th>
                <th className="py-3 px-3 text-right">Contracted Monthly (MRR)</th>
                <th className="py-3 px-3 text-right">Annual Run Rate (ARR)</th>
                <th className="py-3 px-3 text-slate-600">Join Date</th>
                <th className="py-3 px-3">Billing Anchor</th>
                <th className="py-3 px-4 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-sans">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400">
                    <TrendingUp className="w-10 h-10 mx-auto mb-2 opacity-30 text-slate-400" />
                    <p className="font-bold text-slate-600">No subscriptions match your active filters</p>
                  </td>
                </tr>
              ) : (
                filteredItems.map((sub) => (
                  <tr key={sub.tenantId} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900">{sub.tenantName}</div>
                      <div className="text-[11px] text-slate-400">/{sub.slug}</div>
                    </td>
                    <td className="py-3 px-3">
                      <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-700 border border-slate-200">
                        {sub.planCode}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200">
                        {sub.status}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-center tabular-nums text-slate-700">
                      {sub.branchesCount}
                      {sub.extraBranches > 0 && ` (+${sub.extraBranches})`}
                    </td>
                    <td className="py-3 px-3 text-right font-bold tabular-nums text-slate-900">
                      {formatPKR(sub.contractMonthlyPaisa)}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums text-indigo-600 font-bold">
                      {formatPKR(sub.annualRunRatePaisa)}
                    </td>
                    <td className="py-3 px-3 text-slate-600 tabular-nums text-[11px] whitespace-nowrap">
                      {sub.joinDate}
                    </td>
                    <td className="py-3 px-3 text-slate-500 text-[11px]">
                      {sub.billingAnchorType}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <Link
                        to={`/subscriptions`}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-[#9D2558] hover:text-white text-slate-600 text-[11px] font-bold transition-all inline-flex items-center gap-1 cursor-pointer"
                        title="Manage Subscription"
                      >
                        <span>Manage</span>
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 7. Printable Official Document Modal */}
      <ReportExportModal
        isOpen={isPrintModalOpen}
        onClose={() => setIsPrintModalOpen(false)}
        title="Official MRR & ARR SaaS Revenue Statement"
        periodLabel={`As of ${report.asOfDate}`}
        asOfDate={report.asOfDate}
        summaryKPIs={[
          { label: 'Contracted MRR', value: formatPKR(report.contractedMrrPaisa) },
          { label: 'Annual Run Rate (ARR)', value: formatPKR(report.annualRunRatePaisa) },
          { label: 'Active Fleet', value: `${report.activeRecurringSalons} Salons` },
          { label: 'Average ARPU', value: formatPKR(report.averageRevenuePerUserPaisa) },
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
