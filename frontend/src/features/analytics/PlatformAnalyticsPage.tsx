import React, { useState, useMemo } from 'react';
import { DeferredStepBanner } from '../../components/ui/DeferredStepBanner';
import {
  TrendingUp,
  Info,
  CheckCircle2,
  AlertTriangle,
  FileSpreadsheet,
  Download,
  FileText,
  Printer,
  Sparkles,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { usePlatformStore } from '../../store/PlatformStore';
import {
  selectExecutiveAnalyticsSummary,
  selectPaymentChannelAnalytics,
  selectPlanTierAnalytics,
  selectReceivablesAgingAnalytics,
  selectRenewalHorizonAnalytics,
} from '../../domain/selectors/analytics';
import {
  selectCurrentPortalUser,
  selectPortalUsers,
  selectHasPermission,
} from '../../domain/selectors';
import { ROLE_META } from '../../domain/constants/portalUsers';
import { AnalyticsKPIGrid } from './components/AnalyticsKPIGrid';
import {
  AnalyticsFilterToolbar,
  AnalyticsFilterState,
} from './components/AnalyticsFilterToolbar';
import { RevenueTrajectoryChart } from './components/RevenueTrajectoryChart';
import { PaymentChannelsDonutChart } from './components/PaymentChannelsDonutChart';
import { PlanDistributionChart } from './components/PlanDistributionChart';
import { ReceivablesAgingChart } from './components/ReceivablesAgingChart';
import { RenewalsPipelineChart } from './components/RenewalsPipelineChart';
import { FleetRetentionCard } from './components/FleetRetentionCard';
import { AnalyticsDrilldownSection } from './components/AnalyticsDrilldownSection';
import { exportToCSV, exportToExcel, exportToPDF } from '../reports/utils/exportUtils';
import { formatPKR } from '../../domain/calculations/money';

export interface PlatformAnalyticsPageProps {
  isEmbedded?: boolean;
}

export const PlatformAnalyticsPage: React.FC<PlatformAnalyticsPageProps> = ({ isEmbedded = false }) => {
  const { state, dispatch } = usePlatformStore();
  const navigate = useNavigate();
  const currentActor = selectCurrentPortalUser(state);
  const portalUsers = selectPortalUsers(state);

  // RBAC Permission checks
  const canExport =
    selectHasPermission(state, 'PLATFORM_OVERVIEW', 'export') ||
    selectHasPermission(state, 'BUSINESS_REPORTS', 'export');

  // Filter State
  const [filters, setFilters] = useState<AnalyticsFilterState>({
    preset: 'ALL_TIME',
    planCode: 'ALL',
  });

  // Toast feedback
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(
    null
  );

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMessage({ text, type });
    setTimeout(() => setToastMessage(null), 3500);
  };

  // 1. Executive Summary KPIs
  const summary = useMemo(() => {
    return selectExecutiveAnalyticsSummary(state, {
      preset: filters.preset,
      startDate: filters.startDate,
      endDate: filters.endDate,
    });
  }, [state, filters]);

  // 2. Channel Distribution Slices
  const channelSlices = useMemo(() => {
    return selectPaymentChannelAnalytics(state, {
      preset: filters.preset,
      startDate: filters.startDate,
      endDate: filters.endDate,
    });
  }, [state, filters]);

  // 3. Plan Tier Slices
  const planTierSlices = useMemo(() => {
    return selectPlanTierAnalytics(state);
  }, [state]);

  // 4. Receivables Aging Buckets
  const agingData = useMemo(() => {
    return selectReceivablesAgingAnalytics(state);
  }, [state]);

  // 5. Renewal Horizons
  const renewalData = useMemo(() => {
    return selectRenewalHorizonAnalytics(state);
  }, [state]);

  // Reset Filters Handler
  const handleResetFilters = () => {
    setFilters({
      preset: 'ALL_TIME',
      planCode: 'ALL',
    });
    showToast('Analytics filters reset to default overview.');
  };

  // Export CSV Handler
  const handleExportCSV = () => {
    if (!canExport) {
      showToast('Export capability restricted for your active portal role.', 'error');
      return;
    }

    try {
      const headers = ['Executive Metric Dimension', 'Metric Value', 'Notes & Classification'];
      const rows = [
        ['Total Registered Salon Clients', String(summary.totalSalons), 'Registered Fleets'],
        ['Active Paying Salons', String(summary.activeSalons), 'Recurring Contracts'],
        ['Grace Period Salons', String(summary.graceSalons), 'Soft-locked'],
        ['Suspended Salons', String(summary.suspendedSalons), 'Delinquent'],
        ['Cancelled / Churned Salons', String(summary.cancelledSalons), 'Lost Fleets'],
        ['Total Invoiced Amount (Billed)', (summary.totalInvoicedPaisa / 100).toFixed(2), 'PKR'],
        ['Recognized SaaS Revenue', (summary.recognizedRevenuePaisa / 100).toFixed(2), 'PKR Accrual'],
        ['Cleared Collections (Gross)', (summary.grossClearedCollectionsPaisa / 100).toFixed(2), 'PKR Cleared'],
        ['Total Processed Refunds', (summary.totalRefundsPaisa / 100).toFixed(2), 'PKR Disbursed'],
        ['Net Cleared Collections', (summary.netCollectionsPaisa / 100).toFixed(2), 'PKR Net Cash'],
        ['Outstanding Receivables', (summary.outstandingReceivablesPaisa / 100).toFixed(2), 'PKR Unsettled'],
        ['Unapplied Customer Advances', (summary.unappliedAdvancesPaisa / 100).toFixed(2), 'PKR Khata Liability'],
        ['Contracted MRR Baseline', (summary.contractedMRRPaisa / 100).toFixed(2), 'PKR/month'],
        ['Annual Run Rate (ARR)', (summary.annualRunRatePaisa / 100).toFixed(2), 'PKR/year'],
        ['Fleet ARPU', (summary.arpuPaisa / 100).toFixed(2), 'PKR/salon/mo'],
        ['Collection Efficiency Rate', `${summary.collectionEfficiencyPercent.toFixed(1)}%`, 'Realization Ratio'],
        ['Logo Churn Rate', `${summary.logoChurnRatePercent.toFixed(1)}%`, 'Cohort Loss'],
        ['Net Revenue Retention (NRR)', `${summary.netRetentionRatePercent.toFixed(1)}%`, 'Expansion Metric'],
      ];

      const todayStr = state.simulationSettings?.currentDate || '2026-11-02';
      exportToCSV(`salonsys-saas-analytics-${todayStr}`, headers, rows, {
        title: 'Platform Analytics & SaaS Business Intelligence',
        dateRange: filters.preset,
        asOfDate: todayStr,
        generatedBy: `${currentActor.name} (${ROLE_META[currentActor.role].label})`,
      });

      showToast('Exported SaaS analytics summary to CSV.');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    }
  };

  // Export Excel Handler
  const handleExportExcel = () => {
    if (!canExport) {
      showToast('Export capability restricted for your active portal role.', 'error');
      return;
    }

    try {
      const headers = ['Metric Dimension', 'Metric Value (PKR / Count)', 'Classification'];
      const rows = [
        ['Total Registered Salon Clients', summary.totalSalons, 'Registered Fleets'],
        ['Active Paying Salons', summary.activeSalons, 'Recurring Contracts'],
        ['Grace & Past Due Salons', summary.graceSalons + summary.pastDueSalons, 'Soft-locked'],
        ['Suspended & Churned Salons', summary.suspendedSalons + summary.cancelledSalons, 'Lost Fleets'],
        ['Gross Billed Amount (Invoiced)', summary.totalInvoicedPaisa / 100, 'PKR Invoiced'],
        ['Recognized SaaS Revenue', summary.recognizedRevenuePaisa / 100, 'PKR Accrual'],
        ['Cleared Collections (Gross)', summary.grossClearedCollectionsPaisa / 100, 'PKR Cleared'],
        ['Total Processed Refunds', summary.totalRefundsPaisa / 100, 'PKR Disbursed'],
        ['Net Cleared Collections', summary.netCollectionsPaisa / 100, 'PKR Net Cash'],
        ['Outstanding Receivables', summary.outstandingReceivablesPaisa / 100, 'PKR Open Dues'],
        ['Unapplied Customer Advances', summary.unappliedAdvancesPaisa / 100, 'PKR Khata Liability'],
        ['Contracted MRR Baseline', summary.contractedMRRPaisa / 100, 'PKR/mo'],
        ['Annual Run Rate (ARR)', summary.annualRunRatePaisa / 100, 'PKR/yr'],
      ];

      const todayStr = state.simulationSettings?.currentDate || '2026-11-02';
      exportToExcel(`salonsys-saas-analytics-${todayStr}`, headers, rows, {
        title: 'Platform Analytics Executive Statement',
        dateRange: filters.preset,
        asOfDate: todayStr,
        generatedBy: `${currentActor.name} (${ROLE_META[currentActor.role].label})`,
      });

      showToast('Generated high-fidelity Excel workbook.');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    }
  };

  // Export PDF Handler
  const handleExportPDF = () => {
    if (!canExport) {
      showToast('Export capability restricted for your active portal role.', 'error');
      return;
    }

    try {
      const headers = ['Metric Classification', 'Metric Dimension', 'Current Value (PKR / Count)'];
      const rows = [
        ['Fleet Health', 'Total Registered Salon Clients', `${summary.totalSalons} Salons (${summary.totalActiveBranches} Branches)`],
        ['Fleet Health', 'Active Paying Subscribers', `${summary.activeSalons} Salons`],
        ['Fleet Health', 'Grace & At-Risk Tenants', `${summary.graceSalons + summary.pastDueSalons} Salons`],
        ['Fleet Health', 'Suspended & Churned Tenants', `${summary.suspendedSalons + summary.cancelledSalons} Salons`],
        ['Revenue Accrual', 'Total Invoiced (Billed)', formatPKR(summary.totalInvoicedPaisa)],
        ['Revenue Accrual', 'Recognized SaaS Revenue', formatPKR(summary.recognizedRevenuePaisa)],
        ['Revenue Accrual', 'Total Outstanding Receivables', formatPKR(summary.outstandingReceivablesPaisa)],
        ['Revenue Accrual', 'Customer Advance Liabilities', formatPKR(summary.unappliedAdvancesPaisa)],
        ['Cash Realization', 'Gross Cleared Receipts', formatPKR(summary.grossClearedCollectionsPaisa)],
        ['Cash Realization', 'Processed Refunds & Reversals', formatPKR(summary.totalRefundsPaisa)],
        ['Cash Realization', 'Net Realized Collections', formatPKR(summary.netCollectionsPaisa)],
        ['Recurring Run Rate', 'Contracted Monthly MRR', formatPKR(summary.contractedMRRPaisa)],
        ['Recurring Run Rate', 'Annualized Run Rate (ARR)', formatPKR(summary.annualRunRatePaisa)],
        ['Recurring Run Rate', 'Fleet Unit ARPU', formatPKR(summary.arpuPaisa)],
      ];

      const todayStr = state.simulationSettings?.currentDate || '2026-11-02';
      exportToPDF(
        `salonsys-saas-analytics-${todayStr}`,
        headers,
        rows,
        {
          title: 'Platform Analytics & SaaS Business Intelligence Statement',
          dateRange: filters.preset,
          asOfDate: todayStr,
          generatedBy: `${currentActor.name} (${ROLE_META[currentActor.role].label})`,
        },
        undefined,
        [
          { label: 'Contracted MRR', value: formatPKR(summary.contractedMRRPaisa) },
          { label: 'Gross Invoiced', value: formatPKR(summary.totalInvoicedPaisa) },
          { label: 'Net Collections', value: formatPKR(summary.netCollectionsPaisa) },
          { label: 'Active Salons', value: `${summary.activeSalons} Salons` },
        ]
      );

      showToast('Generated executive PDF analytics statement.');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    }
  };

  // Print Handler
  const handlePrint = () => {
    window.print();
  };

  // Persona Switcher
  const PersonaSwitcher = (
    <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-sans">
      <span className="text-slate-400 font-medium text-[11px]">Active Persona:</span>
      <select
        value={currentActor.id}
        onChange={(e) => {
          dispatch({
            type: 'SWITCH_ACTIVE_DEMO_USER',
            payload: { userId: e.target.value },
          });
          const target = portalUsers.find((u) => u.id === e.target.value);
          showToast(`Switched active session to ${target?.name} (${ROLE_META[target?.role || 'SUPER_ADMIN'].label})`);
        }}
        className="bg-transparent font-bold text-slate-900 focus:outline-none cursor-pointer"
      >
        {portalUsers.map((u) => (
          <option key={u.id} value={u.id}>
            {u.name} ({ROLE_META[u.role].label})
          </option>
        ))}
      </select>
    </div>
  );

  return (
    <div className={`space-y-6 max-w-7xl mx-auto ${isEmbedded ? '' : 'pb-12'} font-sans`}>
      <DeferredStepBanner
        title="Platform Analytics Backend Pending (Step 5A)"
        description="Reporting & Analytics backend endpoints (/api/v1/reports/*) are deferred to Step 5A. No fabricated live analytics are fetched from the server."
      />
      {/* 1. Page Header & Persona Switcher */}
      {!isEmbedded && (
        <>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2.5">
                <span>Platform Analytics &amp; SaaS Growth</span>
                <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-[#9D2558]/10 text-[#9D2558] border border-[#9D2558]/20">
                  Batch 10D
                </span>
              </h1>
              <p className="text-xs text-slate-500 mt-1">
                Holistic SaaS performance, recurring contract velocity, multi-channel collections, and subscriber fleet analytics.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {PersonaSwitcher}
            </div>
          </div>

          {/* 2. Simulated Analytics Scope & Accuracy Disclaimer */}
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 text-xs text-slate-600 flex items-start gap-3">
            <Info className="w-4 h-4 text-[#9D2558] flex-shrink-0 mt-0.5" />
            <div className="leading-relaxed">
              <strong className="text-slate-900 font-bold">Canonical SaaS Performance Scope:</strong> Analytics metrics reconcile 100% with double-entry subscription invoices and cleared collections. Corporate overheads, company expenses, partner profit distributions, and owner equity are strictly segregated into the future Central Accounting Platform. Internal account transfers are non-income and excluded from collections.
            </div>
          </div>
        </>
      )}

      {/* Toast Feedback */}
      {toastMessage && (
        <div
          className={`flex items-center gap-2 px-4 py-3 rounded-2xl text-xs shadow-sm border ${toastMessage.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
              : 'bg-rose-50 text-rose-900 border-rose-200'
            }`}
        >
          {toastMessage.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0" />
          )}
          <span>{toastMessage.text}</span>
        </div>
      )}

      {/* 3. Filter Toolbar */}
      <AnalyticsFilterToolbar
        filters={filters}
        onFilterChange={setFilters}
        onResetFilters={handleResetFilters}
        onExportCSV={handleExportCSV}
        onExportExcel={handleExportExcel}
        onExportPDF={handleExportPDF}
        onPrint={handlePrint}
        canExport={canExport}
      />

      {/* 4. Executive KPI Dashboard Grid */}
      <AnalyticsKPIGrid
        summary={summary}
        onDrilldown={(path) => navigate(path)}
      />

      {/* 5. Visual Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Triple-Series Revenue Trajectory Chart (8-col) */}
        <div className="lg:col-span-8">
          <RevenueTrajectoryChart />
        </div>

        {/* Multi-Channel Collections Donut (4-col) */}
        <div className="lg:col-span-4">
          <PaymentChannelsDonutChart slices={channelSlices} />
        </div>

        {/* Plan Tier Distribution (6-col) */}
        <div className="lg:col-span-6">
          <PlanDistributionChart
            slices={planTierSlices}
            totalMRRPaisa={summary.contractedMRRPaisa}
            arpuPaisa={summary.arpuPaisa}
          />
        </div>

        {/* Fleet Expansion & Retention Card (6-col) */}
        <div className="lg:col-span-6">
          <FleetRetentionCard
            logoChurnRatePercent={summary.logoChurnRatePercent}
            netRetentionRatePercent={summary.netRetentionRatePercent}
            totalActiveBranches={summary.totalActiveBranches}
            activeSalons={summary.activeSalons}
            onDrilldown={() => navigate('/reports/churn-retention')}
          />
        </div>

        {/* Receivables Aging Schedule (6-col) */}
        <div className="lg:col-span-6">
          <ReceivablesAgingChart
            buckets={agingData.buckets}
            totalOutstandingPaisa={agingData.totalOutstandingPaisa}
            onDrilldown={() => navigate('/reports/receivables-aging')}
          />
        </div>

        {/* Renewals Pipeline Forecast (6-col) */}
        <div className="lg:col-span-6">
          <RenewalsPipelineChart
            horizons={renewalData.horizons}
            totalPipelinePaisa={renewalData.totalPipelinePaisa}
            autoRenewPercent={renewalData.autoRenewAdoptionPercent}
            onDrilldown={() => navigate('/reports/renewals-forecast')}
          />
        </div>
      </div>

      {/* 6. Canonical SaaS Reporting Drilldowns Section */}
      {!isEmbedded && <AnalyticsDrilldownSection />}
    </div>
  );
};

export default PlatformAnalyticsPage;
