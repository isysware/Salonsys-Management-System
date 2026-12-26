/**
 * SalonSys SaaS Platform Portal — Platform Analytics & Business Intelligence Selectors
 * 
 * Provides pure, canonical selectors and data aggregation models for:
 * - Executive SaaS KPI metrics (Fleet, Revenue, Collections, MRR/ARR velocity)
 * - Triple-series financial trajectories (Invoiced vs Collections vs Accrual Recognized)
 * - Multi-channel collection distribution (Cash, Bank, JazzCash, EasyPaisa)
 * - Subscription plan tier distribution and ARPU
 * - Receivables aging schedule and renewal pipelines
 * - Retention, cohort, and fleet velocity metrics
 * 
 * Batch 10D Feature.
 */

import type { PlatformState } from './index';
import {
  selectTotalSalons,
  selectActiveSalons,
  selectTrialSalons,
  selectGraceSalons,
  selectSuspendedSalons,
  selectCancelledSalons,
  selectTenantLifecycleCounts,
  selectActiveBranchesCount,
  selectTotalInvoicedPaisa,
  selectClearedCollectionsPaisa,
  selectTotalRefundsPaisa,
  selectOutstandingReceivablesPaisa,
  selectOverdueReceivablesPaisa,
  selectUnappliedAdvancesPaisa,
  selectContractedMRRPaisa,
  selectARRPaisa,
  selectLostMRRPaisa,
  selectRecognizedEarnedRevenuePaisa,
  selectFinancialChartSeries,
} from './index';
import {
  calculateOutstandingReceivablesReport,
  calculateRenewalsPipelineReport,
  calculateChurnRetentionReport,
  calculateSalonGrowthReport,
  resolveReportDateRange,
} from '../calculations/reports';
import { ReportDateFilter, PlanCode } from '../types';

export interface ExecutiveAnalyticsSummary {
  // 1. Fleet & Client Health
  totalSalons: number;
  activeSalons: number;
  trialSalons: number;
  graceSalons: number;
  pastDueSalons: number;
  suspendedSalons: number;
  cancelledSalons: number;
  pendingActivationSalons: number;
  totalActiveBranches: number;

  // 2. Billing & Invoicing (Gross)
  totalInvoicedPaisa: number;
  recognizedRevenuePaisa: number;
  outstandingReceivablesPaisa: number;
  overdueReceivablesPaisa: number;
  unappliedAdvancesPaisa: number;

  // 3. Collections & Realization
  grossClearedCollectionsPaisa: number;
  totalRefundsPaisa: number;
  netCollectionsPaisa: number;
  collectionEfficiencyPercent: number;

  // 4. Recurring Contract Velocity
  contractedMRRPaisa: number;
  annualRunRatePaisa: number;
  lostMRRPaisa: number;
  arpuPaisa: number;
  renewalPipeline30dPaisa: number;

  // 5. Retention & Churn Rates
  logoChurnRatePercent: number;
  netRetentionRatePercent: number;
}

export interface PaymentChannelSlice {
  method: string;
  label: string;
  amountPaisa: number;
  count: number;
  percentage: number;
  color: string;
}

export interface PlanTierDistributionSlice {
  planCode: PlanCode;
  label: string;
  salonCount: number;
  salonPercentage: number;
  mrrPaisa: number;
  mrrPercentage: number;
  color: string;
}

export interface AgingBucketSlice {
  key: string;
  label: string;
  amountPaisa: number;
  invoiceCount: number;
  percentage: number;
  color: string;
}

export interface RenewalHorizonSlice {
  horizon: string;
  label: string;
  count: number;
  amountPaisa: number;
  color: string;
}

/**
 * Computes consolidated executive analytics summary metrics.
 */
export function selectExecutiveAnalyticsSummary(
  state: PlatformState,
  filter?: ReportDateFilter
): ExecutiveAnalyticsSummary {
  const currentDate = state.simulationSettings?.currentDate || '2026-11-02';
  const resolvedRange = filter
    ? resolveReportDateRange(filter, currentDate)
    : { asOfDate: currentDate };

  // Fleet Counts
  const lifecycle = selectTenantLifecycleCounts(state);
  const totalSalons = selectTotalSalons(state);
  const activeSalons = selectActiveSalons(state);
  const trialSalons = selectTrialSalons(state);
  const graceSalons = selectGraceSalons(state);
  const suspendedSalons = selectSuspendedSalons(state);
  const cancelledSalons = selectCancelledSalons(state);
  const totalActiveBranches = selectActiveBranchesCount(state);

  // Financial Metrics
  const totalInvoicedPaisa = selectTotalInvoicedPaisa(state);
  const recognizedRevenuePaisa = selectRecognizedEarnedRevenuePaisa(state);
  const grossClearedCollectionsPaisa = selectClearedCollectionsPaisa(state);
  const totalRefundsPaisa = selectTotalRefundsPaisa(state);
  const netCollectionsPaisa = Math.max(0, grossClearedCollectionsPaisa - totalRefundsPaisa);
  const outstandingReceivablesPaisa = selectOutstandingReceivablesPaisa(state);
  const overdueReceivablesPaisa = selectOverdueReceivablesPaisa(state, resolvedRange.asOfDate);
  const unappliedAdvancesPaisa = selectUnappliedAdvancesPaisa(state);

  // Recurring Metrics
  const contractedMRRPaisa = selectContractedMRRPaisa(state);
  const annualRunRatePaisa = selectARRPaisa(state);
  const lostMRRPaisa = selectLostMRRPaisa(state);
  const arpuPaisa = activeSalons > 0 ? Math.round(contractedMRRPaisa / activeSalons) : 0;

  // Collection Efficiency
  const collectionEfficiencyPercent =
    totalInvoicedPaisa > 0
      ? Number(((netCollectionsPaisa / totalInvoicedPaisa) * 100).toFixed(1))
      : 0;

  // Renewals Pipeline (Next 30 Days)
  const renewalsReport = calculateRenewalsPipelineReport(state, {
    preset: 'THIS_MONTH',
    asOfDate: resolvedRange.asOfDate,
  });
  const renewalPipeline30dPaisa = renewalsReport.totalDuePipelinePaisa;

  // Churn & Retention
  const churnReport = calculateChurnRetentionReport(state, {
    preset: 'ALL_TIME',
    asOfDate: resolvedRange.asOfDate,
  });

  return {
    totalSalons,
    activeSalons,
    trialSalons,
    graceSalons,
    pastDueSalons: lifecycle.pastDue,
    suspendedSalons,
    cancelledSalons,
    pendingActivationSalons: lifecycle.pendingActivation,
    totalActiveBranches,

    totalInvoicedPaisa,
    recognizedRevenuePaisa,
    outstandingReceivablesPaisa,
    overdueReceivablesPaisa,
    unappliedAdvancesPaisa,

    grossClearedCollectionsPaisa,
    totalRefundsPaisa,
    netCollectionsPaisa,
    collectionEfficiencyPercent,

    contractedMRRPaisa,
    annualRunRatePaisa,
    lostMRRPaisa,
    arpuPaisa,
    renewalPipeline30dPaisa,

    logoChurnRatePercent: churnReport.logoChurnRatePercent,
    netRetentionRatePercent: churnReport.retentionRatePercent,
  };
}

/**
 * Computes multi-channel collections breakdown across verified receiving accounts.
 * Internal transfers and non-revenue balance movements are strictly excluded.
 */
export function selectPaymentChannelAnalytics(
  state: PlatformState,
  filter?: ReportDateFilter
): PaymentChannelSlice[] {
  const currentDate = state.simulationSettings?.currentDate || '2026-11-02';
  const { startDate, endDate } = filter
    ? resolveReportDateRange(filter, currentDate)
    : { startDate: undefined, endDate: undefined };

  const clearedPayments = (state.payments || []).filter((pmt) => {
    if (pmt.status !== 'CLEARED') return false;
    if (startDate && pmt.paymentDate < startDate) return false;
    if (endDate && pmt.paymentDate > endDate) return false;
    return true;
  });

  const totalsByMethod: Record<string, { count: number; amountPaisa: number }> = {
    BANK_TRANSFER: { count: 0, amountPaisa: 0 },
    CASH: { count: 0, amountPaisa: 0 },
    JAZZCASH: { count: 0, amountPaisa: 0 },
    EASYPAISA: { count: 0, amountPaisa: 0 },
  };

  let totalPaisa = 0;

  for (const pmt of clearedPayments) {
    const method = pmt.method || 'BANK_TRANSFER';
    if (!totalsByMethod[method]) {
      totalsByMethod[method] = { count: 0, amountPaisa: 0 };
    }
    totalsByMethod[method].count += 1;
    totalsByMethod[method].amountPaisa += pmt.amountPaisa;
    totalPaisa += pmt.amountPaisa;
  }

  const METHOD_META: Record<string, { label: string; color: string }> = {
    BANK_TRANSFER: { label: 'Online Bank Transfer (Meezan/HBL)', color: '#3B82F6' },
    CASH: { label: 'Cash in Hand (Head Office)', color: '#10B981' },
    JAZZCASH: { label: 'JazzCash Merchant Wallet', color: '#F59E0B' },
    EASYPAISA: { label: 'EasyPaisa Corporate Wallet', color: '#06B6D4' },
  };

  return Object.entries(totalsByMethod)
    .filter(([_, data]) => data.amountPaisa > 0 || data.count > 0)
    .map(([method, data]) => {
      const meta = METHOD_META[method] || { label: method, color: '#9D2558' };
      const percentage = totalPaisa > 0 ? Number(((data.amountPaisa / totalPaisa) * 100).toFixed(1)) : 0;
      return {
        method,
        label: meta.label,
        amountPaisa: data.amountPaisa,
        count: data.count,
        percentage,
        color: meta.color,
      };
    })
    .sort((a, b) => b.amountPaisa - a.amountPaisa);
}

/**
 * Computes plan tier distribution, customer counts, and MRR contribution.
 */
export function selectPlanTierAnalytics(state: PlatformState): PlanTierDistributionSlice[] {
  const plans = state.plans || [];
  const activeSubs = (state.subscriptions || []).filter(
    (s) => s.status === 'ACTIVE' || s.status === 'GRACE' || s.status === 'TRIALING'
  );

  const planMap: Record<string, { count: number; mrrPaisa: number }> = {
    BASIC: { count: 0, mrrPaisa: 0 },
    STANDARD: { count: 0, mrrPaisa: 0 },
    PRO: { count: 0, mrrPaisa: 0 },
    ENTERPRISE: { count: 0, mrrPaisa: 0 },
  };

  let totalSubs = 0;
  let totalMRR = 0;

  for (const sub of activeSubs) {
    const code = sub.planCode || 'BASIC';
    if (!planMap[code]) {
      planMap[code] = { count: 0, mrrPaisa: 0 };
    }
    planMap[code].count += 1;
    planMap[code].mrrPaisa += sub.contractMonthlyPaisa || 0;
    totalSubs += 1;
    totalMRR += sub.contractMonthlyPaisa || 0;
  }

  const TIER_META: Record<string, { label: string; color: string }> = {
    BASIC: { label: 'Basic Solo Suite', color: '#64748B' },
    STANDARD: { label: 'Standard Growth Suite', color: '#3B82F6' },
    PRO: { label: 'Pro Flagship Suite', color: '#9D2558' },
    ENTERPRISE: { label: 'Enterprise Fleet Edition', color: '#7C3AED' },
  };

  return Object.entries(planMap)
    .filter(([_, data]) => data.count > 0 || data.mrrPaisa > 0)
    .map(([planCode, data]) => {
      const meta = TIER_META[planCode] || { label: planCode, color: '#9D2558' };
      const salonPercentage =
        totalSubs > 0 ? Number(((data.count / totalSubs) * 100).toFixed(1)) : 0;
      const mrrPercentage =
        totalMRR > 0 ? Number(((data.mrrPaisa / totalMRR) * 100).toFixed(1)) : 0;

      return {
        planCode: planCode as PlanCode,
        label: meta.label,
        salonCount: data.count,
        salonPercentage,
        mrrPaisa: data.mrrPaisa,
        mrrPercentage,
        color: meta.color,
      };
    })
    .sort((a, b) => b.mrrPaisa - a.mrrPaisa);
}

/**
 * Computes receivables aging schedule breakdown into 5 standardized intervals.
 */
export function selectReceivablesAgingAnalytics(state: PlatformState): {
  buckets: AgingBucketSlice[];
  totalOutstandingPaisa: number;
} {
  const report = calculateOutstandingReceivablesReport(state, { preset: 'ALL_TIME' });
  const total = report.buckets.totalOutstandingPaisa;

  const BUCKET_COLORS: Record<string, string> = {
    CURRENT: '#10B981', // Emerald
    DAYS_1_30: '#F59E0B', // Amber
    DAYS_31_60: '#F97316', // Orange
    DAYS_61_90: '#E11D48', // Rose
    DAYS_90_PLUS: '#991B1B', // Dark Red
  };

  const buckets: AgingBucketSlice[] = [
    {
      key: 'CURRENT',
      label: 'Current (0–30 Days)',
      amountPaisa: report.buckets.currentPaisa,
      invoiceCount: 0,
      percentage:
        total > 0
          ? Number(((report.buckets.currentPaisa / total) * 100).toFixed(1))
          : 0,
      color: BUCKET_COLORS.CURRENT,
    },
    {
      key: 'DAYS_1_30',
      label: '1–30 Days Overdue',
      amountPaisa: report.buckets.days1To30Paisa,
      invoiceCount: 0,
      percentage:
        total > 0
          ? Number(((report.buckets.days1To30Paisa / total) * 100).toFixed(1))
          : 0,
      color: BUCKET_COLORS.DAYS_1_30,
    },
    {
      key: 'DAYS_31_60',
      label: '31–60 Days Overdue',
      amountPaisa: report.buckets.days31To60Paisa,
      invoiceCount: 0,
      percentage:
        total > 0
          ? Number(((report.buckets.days31To60Paisa / total) * 100).toFixed(1))
          : 0,
      color: BUCKET_COLORS.DAYS_31_60,
    },
    {
      key: 'DAYS_61_90',
      label: '61–90 Days Overdue',
      amountPaisa: report.buckets.days61To90Paisa,
      invoiceCount: 0,
      percentage:
        total > 0
          ? Number(((report.buckets.days61To90Paisa / total) * 100).toFixed(1))
          : 0,
      color: BUCKET_COLORS.DAYS_61_90,
    },
    {
      key: 'DAYS_90_PLUS',
      label: '90+ Days Critical',
      amountPaisa: report.buckets.days90PlusPaisa,
      invoiceCount: 0,
      percentage:
        total > 0
          ? Number(((report.buckets.days90PlusPaisa / total) * 100).toFixed(1))
          : 0,
      color: BUCKET_COLORS.DAYS_90_PLUS,
    },
  ];

  return { buckets, totalOutstandingPaisa: total };
}

/**
 * Computes renewals forecast pipeline horizons.
 */
export function selectRenewalHorizonAnalytics(state: PlatformState): {
  horizons: RenewalHorizonSlice[];
  totalPipelinePaisa: number;
  autoRenewAdoptionPercent: number;
} {
  const report = calculateRenewalsPipelineReport(state, { preset: 'ALL_TIME' });
  const totalSubscribers = report.autoRenewCount + report.manualRenewCount;
  const autoRenewAdoptionPercent =
    totalSubscribers > 0
      ? Number(((report.autoRenewCount / totalSubscribers) * 100).toFixed(1))
      : 0;

  const horizons: RenewalHorizonSlice[] = [
    {
      horizon: 'OVERDUE',
      label: 'Overdue Pending',
      count: report.overdueCount,
      amountPaisa: report.overduePaisa,
      color: '#E11D48',
    },
    {
      horizon: 'DAYS_7',
      label: 'Next 7 Days',
      count: report.dueIn7DaysCount,
      amountPaisa: report.dueIn7DaysPaisa,
      color: '#F59E0B',
    },
    {
      horizon: 'DAYS_15',
      label: 'Next 15 Days',
      count: report.dueIn15DaysCount,
      amountPaisa: report.dueIn15DaysPaisa,
      color: '#3B82F6',
    },
    {
      horizon: 'DAYS_30',
      label: 'Next 30 Days',
      count: report.dueIn30DaysCount,
      amountPaisa: report.dueIn30DaysPaisa,
      color: '#10B981',
    },
    {
      horizon: 'FUTURE',
      label: 'Future Pipeline',
      count: report.futureCount,
      amountPaisa: report.futurePaisa,
      color: '#64748B',
    },
  ];

  return {
    horizons,
    totalPipelinePaisa: report.totalDuePipelinePaisa,
    autoRenewAdoptionPercent,
  };
}
