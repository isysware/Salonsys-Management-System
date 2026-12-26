/**
 * SalonSys SaaS Platform Portal — Report 5: Salon Growth & Status Report
 *
 * Implements SaaS intelligence and cohort analytics:
 * - Opening, onboarded, reactivated, churned, and closing active salon fleet
 * - Subscription plan distribution (Basic, Standard, Pro) and MRR contributions
 * - Client cohort table with tenure, monthly fees, collections, and dues
 * - Filterable by Date Range, Subscription Plan, and Salon Status
 * - Deep drill-downs to Client Profiles and Client Ledgers
 * - Full CSV and Print/PDF export integration
 */

import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  TrendingUp,
  UserPlus,
  UserMinus,
  Sparkles,
  ChevronLeft,
  Calendar,
  Building2,
  ExternalLink,
  ShieldAlert,
  Percent,
  CheckCircle2,
  AlertCircle,
  Clock,
  Layers,
  ArrowUpRight,
} from 'lucide-react';
import { usePlatformStore } from '../../store/PlatformStore';
import { ReportDateFilter } from '../../domain/types';
import { calculateSalonGrowthReport } from '../../domain/calculations/reports';
import { formatPKR } from '../../domain/calculations/money';
import { ReportFilterToolbar } from './components/ReportFilterToolbar';
import { ReportExportModal } from './components/ReportExportModal';
import { exportToCSV, exportToExcel, exportToPDF, ReportExportMetadata } from './utils/exportUtils';

export function SalonGrowthReportPage() {
  const { state } = usePlatformStore();

  const [filter, setFilter] = useState<ReportDateFilter>({
    preset: 'THIS_MONTH',
  });
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedPlanCode, setSelectedPlanCode] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);

  // Compute report data
  const report = useMemo(() => {
    return calculateSalonGrowthReport(state, filter);
  }, [state, filter]);

  // Apply search & optional filters
  const filteredItems = useMemo(() => {
    return report.items.filter((item) => {
      if (selectedPlanCode !== 'ALL' && item.planCode !== selectedPlanCode) return false;
      if (selectedStatus !== 'ALL' && item.effectiveStatus !== selectedStatus) return false;
      if (!searchTerm.trim()) return true;
      const term = searchTerm.toLowerCase();
      return (
        item.tenantName.toLowerCase().includes(term) ||
        item.slug.toLowerCase().includes(term) ||
        item.planCode.toLowerCase().includes(term) ||
        item.effectiveStatus.toLowerCase().includes(term)
      );
    });
  }, [report.items, selectedPlanCode, selectedStatus, searchTerm]);

  // Total MRR calculation for active salons
  const totalContractedMRRPaisa = useMemo(() => {
    return report.planDistribution.reduce((acc, p) => acc + p.mrrPaisa, 0);
  }, [report.planDistribution]);

  const exportMetadata: ReportExportMetadata = {
    title: 'Salon Growth & Fleet Status Report',
    dateRange: report.periodLabel,
    asOfDate: report.asOfDate,
    generatedBy: 'Super Administrator',
  };

  // Printable modal rows
  const printHeaders = [
    'Join Date',
    'Salon Name',
    'Plan',
    'Status',
    'Tenure (Days)',
    'Monthly Fee',
    'Total Invoiced',
    'Total Collected',
    'Outstanding',
  ];

  const printRows = filteredItems.map((s) => [
    s.joinDate,
    s.tenantName,
    s.planCode,
    s.effectiveStatus,
    s.tenureDays,
    formatPKR(s.contractMonthlyPaisa),
    formatPKR(s.totalInvoicedPaisa),
    formatPKR(s.totalCollectedPaisa),
    formatPKR(s.outstandingPaisa),
  ]);

  const grandTotals = [
    'Summary / Fleet',
    `${filteredItems.length} Salons`,
    '-',
    '-',
    '-',
    formatPKR(totalContractedMRRPaisa),
    '-',
    '-',
    '-',
  ];

  // Export CSV Handler
  const handleExportCSV = () => {
    const headers = [
      'Join Date',
      'Salon Name',
      'Slug',
      'Plan Code',
      'Effective Status',
      'Tenure (Days)',
      'Contract Monthly (PKR)',
      'Extra Branches',
      'Total Invoiced (PKR)',
      'Total Collected (PKR)',
      'Outstanding Dues (PKR)',
    ];

    const rows = filteredItems.map((s) => [
      s.joinDate,
      s.tenantName,
      s.slug,
      s.planCode,
      s.effectiveStatus,
      s.tenureDays,
      (s.contractMonthlyPaisa / 100).toFixed(2),
      s.extraBranches,
      (s.totalInvoicedPaisa / 100).toFixed(2),
      (s.totalCollectedPaisa / 100).toFixed(2),
      (s.outstandingPaisa / 100).toFixed(2),
    ]);

    exportToCSV('Salon_Growth_Status_Report', headers, rows, exportMetadata);
  };

  // Export Excel Handler
  const handleExportExcel = () => {
    exportToExcel('Salon_Growth_Status_Report', printHeaders, printRows, exportMetadata, grandTotals);
  };

  // Export PDF Handler
  const handleExportPDF = () => {
    exportToPDF('Salon_Growth_Status_Report', printHeaders, printRows, exportMetadata, grandTotals, [
      { label: 'Active Salons', value: `${report.closingActiveSalons} Salons` },
      { label: 'New Onboardings', value: `+${report.newSalonsOnboarded}` },
      { label: 'At-Risk / Grace', value: `${report.graceSalons}` },
      { label: 'Net Growth Rate', value: `${report.netGrowthPercent}%` },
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
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-purple-50 text-purple-700 border border-purple-200">
                Report 5 • SaaS Intelligence
              </span>
              <span className="text-xs text-slate-500 font-medium">
                Period: {report.periodLabel}
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 mt-0.5">
              Salon Growth &amp; Status Report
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
        searchPlaceholder="Search salon name, slug, plan..."
        onExportExcel={handleExportExcel}
        onExportPDF={handleExportPDF}
        onExportCSV={handleExportCSV}
        onPrint={() => setIsPrintModalOpen(true)}
      >
        {/* Plan Filter */}
        <select
          value={selectedPlanCode}
          onChange={(e) => setSelectedPlanCode(e.target.value)}
          aria-label="Filter by subscription plan"
          className="px-3 py-2 rounded-xl text-xs font-bold border border-slate-200 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20"
        >
          <option value="ALL">All Subscription Plans</option>
          <option value="BASIC">Basic Plan</option>
          <option value="STANDARD">Standard Growth</option>
          <option value="PRO">Pro Enterprise</option>
        </select>

        {/* Status Filter */}
        <select
          value={selectedStatus}
          onChange={(e) => setSelectedStatus(e.target.value)}
          aria-label="Filter by fleet status"
          className="px-3 py-2 rounded-xl text-xs font-bold border border-slate-200 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20"
        >
          <option value="ALL">All Fleet Statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="GRACE">Grace Period</option>
          <option value="SUSPENDED">Suspended</option>
          <option value="TRIAL">Trial</option>
          <option value="CANCELLED">Cancelled / Churned</option>
        </select>
      </ReportFilterToolbar>

      {/* 3. Compact Metric Summary Strip */}
      <div className="px-5 py-3.5 rounded-2xl bg-white border border-slate-200/80 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-6 divide-x divide-slate-100 text-xs">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Active Salon Fleet</div>
              <div className="text-sm font-bold text-slate-900 font-sans tabular-nums">
                {report.closingActiveSalons} <span className="text-xs font-normal text-slate-500">Salons</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 pl-6">
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <UserPlus className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">New Onboardings</div>
              <div className="text-sm font-bold text-emerald-600 font-sans tabular-nums">+{report.newSalonsOnboarded}</div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 pl-6">
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Grace / At-Risk Salons</div>
              <div className="text-sm font-bold text-amber-600 font-sans tabular-nums">
                {report.graceSalons} <span className="text-xs font-normal text-slate-500">Salons</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 pl-6">
            <div className="w-8 h-8 rounded-xl bg-[#9D2558]/10 text-[#9D2558] flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Net Growth Rate</div>
              <div className="text-sm font-bold text-[#9D2558] font-sans tabular-nums">{report.netGrowthPercent}%</div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
          {report.planDistribution.map((p) => (
            <span key={p.planCode} className="px-2 py-0.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px]">
              {p.planName}: <strong className="font-sans tabular-nums text-slate-800">{p.count}</strong>
            </span>
          ))}
          <span className="text-xs font-bold text-slate-600 bg-slate-50 px-2.5 py-1 rounded-xl border border-slate-200 ml-1">
            {filteredItems.length} Salons
          </span>
        </div>
      </div>

      {/* 5. Client Cohort & Fleet Table */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900 tracking-tight">
              Salon Cohort & Fleet Portfolio
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Showing {filteredItems.length} salons across active, grace, and suspended cohorts
            </p>
          </div>
          <div className="text-xs font-bold text-slate-600 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200">
            Total MRR: <span className="font-sans tabular-nums">{formatPKR(totalContractedMRRPaisa)}</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/75 border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Join Date</th>
                <th className="py-3 px-4">Salon Name</th>
                <th className="py-3 px-3">Plan</th>
                <th className="py-3 px-3 text-center">Status</th>
                <th className="py-3 px-3 text-right">Tenure</th>
                <th className="py-3 px-3 text-right">Monthly Fee</th>
                <th className="py-3 px-3 text-center">Branches</th>
                <th className="py-3 px-3 text-right">Total Invoiced</th>
                <th className="py-3 px-3 text-right">Total Collected</th>
                <th className="py-3 px-3 text-right">Outstanding</th>
                <th className="py-3 px-4 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-sans">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-12 text-center text-slate-400">
                    <Users className="w-10 h-10 mx-auto mb-2 opacity-30 text-slate-400" />
                    <p className="font-bold text-slate-600">No salons match your active filters</p>
                    <p className="text-xs text-slate-400 mt-1">Try selecting a different plan or status filter.</p>
                  </td>
                </tr>
              ) : (
                filteredItems.map((s) => {
                  const isActive = s.effectiveStatus === 'ACTIVE';
                  const isGrace = s.effectiveStatus === 'GRACE';
                  const isSuspended = s.effectiveStatus === 'SUSPENDED';

                  return (
                    <tr key={s.tenantId} className="hover:bg-slate-50/80 transition-colors">
                      {/* Join Date */}
                      <td className="py-3 px-4 text-slate-600 tabular-nums text-[11px] whitespace-nowrap">
                        {s.joinDate}
                      </td>

                      {/* Salon Name */}
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{s.tenantName}</div>
                        <div className="text-[11px] text-slate-400">
                          /{s.slug}
                        </div>
                      </td>

                      {/* Plan */}
                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-700 border border-slate-200">
                          {s.planCode}
                        </span>
                      </td>

                      {/* Status */}
                      <td className="py-3 px-3 text-center">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${isActive
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : isGrace
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : isSuspended
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : 'bg-slate-100 text-slate-600 border-slate-200'
                            }`}
                        >
                          {s.effectiveStatus}
                        </span>
                      </td>

                      {/* Tenure */}
                      <td className="py-3 px-3 text-right tabular-nums text-slate-600">
                        {s.tenureDays}d
                      </td>

                      {/* Monthly Fee */}
                      <td className="py-3 px-3 text-right font-bold tabular-nums text-slate-900">
                        {formatPKR(s.contractMonthlyPaisa)}
                      </td>

                      {/* Branches */}
                      <td className="py-3 px-3 text-center tabular-nums text-slate-600">
                        {s.extraBranches > 0 ? `+${s.extraBranches}` : '—'}
                      </td>

                      {/* Total Invoiced */}
                      <td className="py-3 px-3 text-right tabular-nums text-slate-700">
                        {formatPKR(s.totalInvoicedPaisa)}
                      </td>

                      {/* Total Collected */}
                      <td className="py-3 px-3 text-right tabular-nums text-emerald-600 font-bold">
                        {formatPKR(s.totalCollectedPaisa)}
                      </td>

                      {/* Outstanding */}
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        {s.outstandingPaisa > 0 ? (
                          <span className="font-bold text-amber-600">
                            {formatPKR(s.outstandingPaisa)}
                          </span>
                        ) : (
                          <span className="text-slate-400">0.00</span>
                        )}
                      </td>

                      {/* Action */}
                      <td className="py-3 px-4 text-center">
                        <Link
                          to={`/finance/client-ledgers?tenantId=${s.tenantId}`}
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
        title="Salon Growth & Fleet Status Statement"
        periodLabel={report.periodLabel}
        summaryKPIs={[
          { label: 'Active Salons', value: `${report.closingActiveSalons} Salons` },
          { label: 'New Onboardings', value: `+${report.newSalonsOnboarded}` },
          { label: 'At-Risk / Grace', value: `${report.graceSalons}` },
          { label: 'Net Growth Rate', value: `${report.netGrowthPercent}%` },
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
