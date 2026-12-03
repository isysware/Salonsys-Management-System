/**
 * SalonSys SaaS Platform Portal — Report 11: Churn & Client Retention Report (Batch 9B)
 *
 * Implements client retention, cohort dynamics, and churn analysis:
 * - Fleet dynamics: Opening fleet, new onboardings, churned, reactivated, and closing active fleet
 * - Logo Churn Rate % & Revenue Churn Rate % (MRR loss)
 * - Net Client Retention Rate %
 * - Cohort tenure, cancellation reasons, and lifetime billings
 * - Full CSV and Print/PDF export integration
 */

import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  UserX,
  UserCheck,
  TrendingDown,
  TrendingUp,
  ShieldAlert,
  ChevronLeft,
  Calendar,
  Building2,
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Search,
  Filter,
  Layers,
  Sparkles,
  ArrowRight,
} from 'lucide-react';
import { usePlatformStore } from '../../store/PlatformStore';
import { ReportDateFilter } from '../../domain/types';
import { calculateChurnRetentionReport } from '../../domain/calculations/reports';
import { formatPKR } from '../../domain/calculations/money';
import { ReportFilterToolbar } from './components/ReportFilterToolbar';
import { ReportExportModal } from './components/ReportExportModal';
import { exportToCSV, exportToExcel, exportToPDF, ReportExportMetadata } from './utils/exportUtils';

export function ChurnRetentionReportPage() {
  const { state } = usePlatformStore();

  const [filter, setFilter] = useState<ReportDateFilter>({
    preset: 'ALL_TIME',
  });
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [selectedPlanCode, setSelectedPlanCode] = useState<string>('ALL');
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);

  // Compute report data
  const report = useMemo(() => {
    return calculateChurnRetentionReport(state, filter);
  }, [state, filter]);

  // Apply filters & search
  const filteredItems = useMemo(() => {
    return report.items.filter((item) => {
      if (selectedStatus !== 'ALL') {
        if (selectedStatus === 'GRACE' && item.effectiveStatus !== 'GRACE') return false;
        if (selectedStatus !== 'GRACE' && item.status !== selectedStatus) return false;
      }
      if (selectedPlanCode !== 'ALL' && item.planCode !== selectedPlanCode) return false;
      if (!searchTerm.trim()) return true;
      const term = searchTerm.toLowerCase();
      return (
        item.tenantName.toLowerCase().includes(term) ||
        item.slug.toLowerCase().includes(term) ||
        item.planCode.toLowerCase().includes(term) ||
        (item.cancellationReason && item.cancellationReason.toLowerCase().includes(term))
      );
    });
  }, [report.items, selectedStatus, selectedPlanCode, searchTerm]);

  const exportMetadata: ReportExportMetadata = {
    title: 'Salon Churn & Client Retention Analysis',
    dateRange: `As of ${report.asOfDate}`,
    asOfDate: report.asOfDate,
    generatedBy: 'Super Administrator',
  };

  // Printable modal rows
  const printHeaders = [
    'Salon Name',
    'Plan',
    'Status',
    'Join Date',
    'Tenure (Days)',
    'Monthly Fee',
    'Total Collected',
    'Outstanding',
  ];

  const printRows = filteredItems.map((i) => [
    i.tenantName,
    i.planCode,
    i.effectiveStatus,
    i.joinDate,
    `${i.tenureDays}d`,
    formatPKR(i.contractMonthlyPaisa),
    formatPKR(i.totalCollectedPaisa),
    formatPKR(i.outstandingPaisa),
  ]);

  const grandTotals = [
    'Fleet Aggregate',
    '-',
    `${filteredItems.length} Salons`,
    '-',
    '-',
    '-',
    formatPKR(filteredItems.reduce((s, i) => s + i.totalCollectedPaisa, 0)),
    formatPKR(filteredItems.reduce((s, i) => s + i.outstandingPaisa, 0)),
  ];

  // CSV Export Handler
  const handleExportCSV = () => {
    const headers = [
      'Salon Name',
      'Slug',
      'Plan Code',
      'Status',
      'Effective Status',
      'Join Date',
      'Tenure (Days)',
      'Contract Monthly MRR (PKR)',
      'Total Invoiced (PKR)',
      'Total Collected (PKR)',
      'Outstanding Dues (PKR)',
      'Cancelled Date',
      'Cancellation Reason',
    ];

    const rows = filteredItems.map((i) => [
      i.tenantName,
      i.slug,
      i.planCode,
      i.status,
      i.effectiveStatus,
      i.joinDate,
      i.tenureDays,
      (i.contractMonthlyPaisa / 100).toFixed(2),
      (i.totalInvoicedPaisa / 100).toFixed(2),
      (i.totalCollectedPaisa / 100).toFixed(2),
      (i.outstandingPaisa / 100).toFixed(2),
      i.cancelledAt || 'N/A',
      i.cancellationReason || 'N/A',
    ]);

    exportToCSV('Churn_Retention_Report', headers, rows, exportMetadata);
  };

  // Export Excel Handler
  const handleExportExcel = () => {
    exportToExcel('Churn_Retention_Report', printHeaders, printRows, exportMetadata, grandTotals);
  };

  // Export PDF Handler
  const handleExportPDF = () => {
    exportToPDF('Churn_Retention_Report', printHeaders, printRows, exportMetadata, grandTotals, [
      { label: 'Active Salons Fleet', value: `${report.closingFleetCount} Salons` },
      { label: 'Logo Churn Rate', value: `${report.logoChurnRatePercent}%` },
      { label: 'Revenue Churn Rate', value: `${report.revenueChurnRatePercent}%` },
      { label: 'Net Client Retention', value: `${report.retentionRatePercent}%` },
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
            <span className="text-xs font-medium text-slate-500">Churn &amp; Retention</span>
          </div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Churn &amp; Client Retention Report
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#9D2558]/10 text-[#9D2558] border border-[#9D2558]/20">
              Report 11
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Active fleet retention, Logo Churn %, Revenue Churn %, cohort tenure, and cancellation dynamics.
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
        searchPlaceholder="Search salon, slug, plan, or reason..."
        onExportExcel={handleExportExcel}
        onExportPDF={handleExportPDF}
        onExportCSV={handleExportCSV}
        onPrint={() => setIsPrintModalOpen(true)}
      >
        <select
          value={selectedStatus}
          onChange={(e) => setSelectedStatus(e.target.value)}
          aria-label="Filter by status"
          className="px-3 py-2 rounded-xl text-xs font-bold border border-slate-200 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/20"
        >
          <option value="ALL">All Statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="GRACE">Grace Period</option>
          <option value="SUSPENDED">Suspended</option>
          <option value="CANCELLED">Cancelled / Churned</option>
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

      {/* 3. Compact Metric Summary Strip */}
      <div className="px-5 py-3.5 rounded-2xl bg-white border border-slate-200/80 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-6 divide-x divide-slate-100 text-xs">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
              <Users className="w-4 h-4 text-[#9D2558]" />
            </div>
            <div>
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Active Client Fleet</div>
              <div className="text-sm font-bold text-slate-900 font-sans tabular-nums">
                {report.closingFleetCount} Salons
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 pl-6">
            <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center shrink-0">
              <UserX className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Logo Churn Rate</div>
              <div className="text-sm font-bold text-rose-700 font-sans tabular-nums">
                {report.logoChurnRatePercent}%
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 pl-6">
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
              <TrendingDown className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Revenue Churn (MRR)</div>
              <div className="text-sm font-bold text-amber-700 font-sans tabular-nums">
                {report.revenueChurnRatePercent}%
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 pl-6">
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <UserCheck className="w-4 h-4 text-emerald-600" />
            </div>
            <div>
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Net Client Retention</div>
              <div className="text-sm font-bold text-emerald-700 font-sans tabular-nums">
                {report.retentionRatePercent}%
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
          <span className="px-2 py-0.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px]">
            Active: <strong className="font-sans tabular-nums">{report.closingFleetCount - report.graceSalonsCount - report.suspendedSalonsCount}</strong>
          </span>
          <span className="px-2 py-0.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 text-[11px]">
            Grace: <strong className="font-sans tabular-nums">{report.graceSalonsCount}</strong>
          </span>
          <span className="px-2 py-0.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[11px]">
            Churned: <strong className="font-sans tabular-nums">{report.churnedSalonsCount}</strong>
          </span>
          <span className="text-xs font-bold text-slate-600 bg-slate-50 px-2.5 py-1 rounded-xl border border-slate-200 ml-1">
            {filteredItems.length} Salons
          </span>
        </div>
      </div>

      {/* 6. Cohort Retention Table */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <h2 className="text-sm font-bold text-slate-900 tracking-tight">
              Salon Cohort Dynamics & Tenure Records
            </h2>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600">
              {filteredItems.length} Salons
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/75 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                <th className="py-3.5 px-4">Salon Name & Slug</th>
                <th className="py-3.5 px-4">Plan</th>
                <th className="py-3.5 px-4 text-center">Status</th>
                <th className="py-3.5 px-4">Join Date & Tenure</th>
                <th className="py-3.5 px-4 text-right">Contract MRR</th>
                <th className="py-3.5 px-4 text-right">Total Invoiced</th>
                <th className="py-3.5 px-4 text-right">Total Collected</th>
                <th className="py-3.5 px-4 text-right">Outstanding</th>
                <th className="py-3.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-12 text-slate-400">
                    No salons match the selected status or search query.
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => {
                  let statusBadge = (
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-600">
                      {item.status}
                    </span>
                  );
                  if (item.status === 'ACTIVE' && item.effectiveStatus !== 'GRACE') {
                    statusBadge = (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        Active
                      </span>
                    );
                  } else if (item.effectiveStatus === 'GRACE') {
                    statusBadge = (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                        In Grace
                      </span>
                    );
                  } else if (item.status === 'SUSPENDED') {
                    statusBadge = (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-orange-100 text-orange-800 border border-orange-200">
                        Suspended
                      </span>
                    );
                  } else if (item.status === 'CANCELLED') {
                    statusBadge = (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                        Cancelled
                      </span>
                    );
                  }

                  return (
                    <tr key={item.tenantId} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-900">{item.tenantName}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">/{item.slug}</div>
                        {item.cancellationReason && (
                          <div className="text-[10px] text-rose-600 font-medium mt-1">
                            Reason: {item.cancellationReason}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        <span className="font-bold text-xs text-[#9D2558]">{item.planCode}</span>
                      </td>

                      <td className="py-3.5 px-4 text-center">
                        {statusBadge}
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="text-slate-700 text-[11px] tabular-nums">{item.joinDate}</div>
                        <div className="text-[10px] text-slate-500 font-medium">
                          Tenure: <strong className="text-slate-800 tabular-nums">{item.tenureDays} days</strong>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-right font-bold text-slate-900 tabular-nums">
                        {formatPKR(item.contractMonthlyPaisa)}
                      </td>

                      <td className="py-3.5 px-4 text-right text-slate-700 tabular-nums">
                        {formatPKR(item.totalInvoicedPaisa)}
                      </td>

                      <td className="py-3.5 px-4 text-right font-bold text-emerald-700 tabular-nums">
                        {formatPKR(item.totalCollectedPaisa)}
                      </td>

                      <td className="py-3.5 px-4 text-right font-bold text-rose-700 tabular-nums">
                        {formatPKR(item.outstandingPaisa)}
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <Link
                          to={`/finance/client-ledgers?tenantId=${item.tenantId}`}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#9D2558] hover:text-[#801D48] hover:underline"
                        >
                          Khata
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
        title="Salon Churn & Client Retention Report"
        periodLabel={`Cutoff: ${report.asOfDate}`}
        asOfDate={report.asOfDate}
        summaryKPIs={[
          { label: 'Active Salons Fleet', value: `${report.closingFleetCount} Salons` },
          { label: 'Logo Churn Rate', value: `${report.logoChurnRatePercent}%` },
          { label: 'Revenue Churn Rate', value: `${report.revenueChurnRatePercent}%` },
          { label: 'Net Client Retention', value: `${report.retentionRatePercent}%` },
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
