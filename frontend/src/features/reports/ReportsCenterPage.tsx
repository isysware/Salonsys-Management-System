/**
 * SalonSys SaaS Platform Portal — Reports & Analytics Center Hub
 *
 * Serves as the central executive portal for all 7 dedicated SaaS revenue and collections reporting modules:
 * 1. Detailed Income Report (/reports/detailed-income)
 * 2. Salon Growth & Status Report (/reports/salon-growth)
 * 3. Outstanding & Receivables Report (/reports/receivables-aging)
 * 4. MRR & ARR Report (/reports/mrr-arr)
 * 5. Renewals & Subscription Pipeline (/reports/renewals-forecast)
 * 6. Churn & Client Retention Report (/reports/churn-retention)
 * 7. Collections & Payment Performance (/reports/collections-performance)
 */

import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  TrendingUp,
  Receipt,
  Users,
  Clock,
  ArrowRight,
  ShieldCheck,
  Calendar,
  DollarSign,
  UserX,
  CreditCard,
  Building2,
} from 'lucide-react';
import { usePlatformStore } from '../../store/PlatformStore';
import {
  calculateOutstandingReceivablesReport,
  calculateSalonGrowthReport,
  calculateMrrArrReport,
  calculateRenewalsPipelineReport,
  calculateChurnRetentionReport,
  calculateCollectionsPerformanceReport,
} from '../../domain/calculations/reports';
import {
  selectRecognizedTotalRevenuePaisa,
  selectTotalInvoicedPaisa,
  selectClearedCollectionsPaisa,
  selectOutstandingReceivablesPaisa,
} from '../../domain/selectors';
import { formatPKR } from '../../domain/calculations/money';

export function ReportsCenterPage() {
  const { state } = usePlatformStore();

  const currentDate = state.simulationSettings.currentDate;

  // Executive previews
  const recognizedRevenue = selectRecognizedTotalRevenuePaisa(state, currentDate);
  const totalInvoiced = selectTotalInvoicedPaisa(state);
  const clearedCollections = selectClearedCollectionsPaisa(state);
  const totalOutstanding = selectOutstandingReceivablesPaisa(state);

  const arSummary = useMemo(() => {
    return calculateOutstandingReceivablesReport(state, { preset: 'ALL_TIME' });
  }, [state]);

  const growthSummary = useMemo(() => {
    return calculateSalonGrowthReport(state, { preset: 'ALL_TIME' });
  }, [state]);

  const mrrSummary = useMemo(() => {
    return calculateMrrArrReport(state, { preset: 'ALL_TIME' });
  }, [state]);

  const renewalsSummary = useMemo(() => {
    return calculateRenewalsPipelineReport(state, { preset: 'ALL_TIME' });
  }, [state]);

  const churnSummary = useMemo(() => {
    return calculateChurnRetentionReport(state, { preset: 'ALL_TIME' });
  }, [state]);

  const collSummary = useMemo(() => {
    return calculateCollectionsPerformanceReport(state, { preset: 'ALL_TIME' });
  }, [state]);

  const REPORT_CARDS = [
    {
      id: 'detailed-income',
      title: '1. Detailed Income Report',
      path: '/reports/detailed-income',
      icon: Receipt,
      badge: 'Revenue Audit',
      badgeColor: 'bg-blue-50 text-blue-700 border-blue-200',
      description:
        'Client-wise and invoice-wise income breakdown, subscription coverage, setup fees, extra branch fees, discounts, and payment settlements.',
      metrics: [
        { label: 'Recognized Revenue', value: formatPKR(recognizedRevenue) },
        { label: 'Total Invoiced', value: formatPKR(totalInvoiced) },
        { label: 'Active Invoices', value: `${state.invoices.filter((i) => i.status !== 'VOIDED').length} Invoices` },
      ],
    },
    {
      id: 'salon-growth',
      title: '2. Salon Growth & Status Report',
      path: '/reports/salon-growth',
      icon: Users,
      badge: 'SaaS Intelligence',
      badgeColor: 'bg-purple-50 text-purple-700 border-purple-200',
      description:
        'Cohort tracking of new onboardings, active salons, grace, past-due, on-hold, and churned salons with plan-wise MRR contributions.',
      metrics: [
        { label: 'Active Salons', value: `${growthSummary.closingActiveSalons} Salons` },
        { label: 'New Onboarded', value: `${growthSummary.newSalonsOnboarded} Salons` },
        { label: 'Grace / Risk', value: `${growthSummary.graceSalons} At Risk` },
      ],
    },
    {
      id: 'receivables-aging',
      title: '3. Outstanding & Receivables Report',
      path: '/reports/receivables-aging',
      icon: Clock,
      badge: 'Credit & Khata',
      badgeColor: 'bg-amber-50 text-amber-700 border-amber-200',
      description:
        'Complete aging breakdown (Current, 1–30, 31–60, 61–90, 90+ days), client dues, and unapplied customer advance Khata held in trust.',
      metrics: [
        { label: 'Total Outstanding', value: formatPKR(arSummary.buckets.totalOutstandingPaisa) },
        { label: 'Overdue Amount', value: formatPKR(arSummary.buckets.totalOverduePaisa) },
        { label: 'Customer Advances', value: formatPKR(arSummary.totalUnappliedAdvancesPaisa) },
      ],
    },
    {
      id: 'mrr-arr',
      title: '4. MRR & ARR Report',
      path: '/reports/mrr-arr',
      icon: TrendingUp,
      badge: 'SaaS Metric',
      badgeColor: 'bg-pink-50 text-pink-700 border-pink-200',
      description:
        'Contracted Monthly Recurring Revenue (MRR), Annual Run Rate (ARR), tier distribution, ARPU, and MRR movement bridge (excluding setup fees & tax).',
      metrics: [
        { label: 'Contracted MRR', value: formatPKR(mrrSummary.contractedMrrPaisa) },
        { label: 'Annual Run Rate', value: formatPKR(mrrSummary.annualRunRatePaisa) },
        { label: 'Fleet ARPU', value: formatPKR(mrrSummary.averageRevenuePerUserPaisa) },
      ],
    },
    {
      id: 'renewals-forecast',
      title: '5. Renewals & Subscription Pipeline',
      path: '/reports/renewals-forecast',
      icon: Clock,
      badge: 'Renewal Forecast',
      badgeColor: 'bg-amber-50 text-amber-700 border-amber-200',
      description:
        'Horizon forecasting (Overdue, 7d, 15d, 30d, Future), auto-renewal ratios, renewal fee projections, and renewal invoice settlement status.',
      metrics: [
        { label: 'Total Pipeline', value: formatPKR(renewalsSummary.totalDuePipelinePaisa) },
        { label: 'Due in 7 Days', value: formatPKR(renewalsSummary.dueIn7DaysPaisa) },
        { label: 'Past Due / Grace', value: `${renewalsSummary.overdueCount} Salons` },
      ],
    },
    {
      id: 'churn-retention',
      title: '6. Churn & Client Retention Report',
      path: '/reports/churn-retention',
      icon: UserX,
      badge: 'Retention Dynamics',
      badgeColor: 'bg-rose-50 text-rose-700 border-rose-200',
      description:
        'Fleet retention dynamics, Logo Churn %, Revenue Churn % (MRR loss), net client retention %, cohort tenure, and cancellation reasons.',
      metrics: [
        { label: 'Active Fleet', value: `${churnSummary.closingFleetCount} Salons` },
        { label: 'Logo Churn Rate', value: `${churnSummary.logoChurnRatePercent}%` },
        { label: 'Net Retention', value: `${churnSummary.retentionRatePercent}%` },
      ],
    },
    {
      id: 'collections-performance',
      title: '7. Collections & Payment Performance',
      path: '/reports/collections-performance',
      icon: DollarSign,
      badge: 'Inflow Efficiency',
      badgeColor: 'bg-cyan-50 text-cyan-700 border-cyan-200',
      description:
        'Cash Collection Rate % vs Invoice Settlement Rate %, cleared vs uncleared float, payment channel breakdown, and receiving account distribution.',
      metrics: [
        { label: 'Cleared Cash', value: formatPKR(collSummary.totalClearedCollectionsPaisa) },
        { label: 'Cash Collect %', value: `${collSummary.cashCollectionRatePercent}%` },
        { label: 'Pending Float', value: formatPKR(collSummary.pendingFloatPaisa) },
      ],
    },
  ];

  return (
    <div className="w-full min-w-0 space-y-6 pb-12 font-sans">
      {/* 1. Header Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Reports &amp; Analytics Center
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#9D2558]/10 text-[#9D2558] border border-[#9D2558]/20">
              7 Audited SaaS Reports
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Enterprise business intelligence suite providing 7 dedicated read-only analytical and SaaS revenue, collections &amp; performance reports.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-600 bg-white px-3.5 py-2 rounded-2xl border border-slate-200 shadow-xs shrink-0">
          <Calendar className="w-4 h-4 text-[#9D2558]" />
          <span>Cutoff As-Of Date: <strong className="font-mono text-slate-900">{currentDate}</strong></span>
        </div>
      </div>

      {/* 2. Top Executive KPI Bar (Revenue, Billing, Collections, Receivables) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* KPI 1: Recognized SaaS Revenue */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm relative overflow-hidden group hover:border-[#9D2558]/30 transition-all min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 truncate">
              Recognized SaaS Revenue
            </span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold shrink-0">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 min-w-0">
            <div className="text-xl sm:text-2xl font-bold text-emerald-700 tracking-tight font-sans tabular-nums truncate">
              {formatPKR(recognizedRevenue)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1 truncate">
              Accrual earned subscription &amp; setup revenue
            </div>
          </div>
        </div>

        {/* KPI 2: Total Invoiced (Billed) */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm relative overflow-hidden group hover:border-[#9D2558]/30 transition-all min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 truncate">
              Total Invoiced (Billed)
            </span>
            <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center font-bold shrink-0">
              <Receipt className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 min-w-0">
            <div className="text-xl sm:text-2xl font-bold text-indigo-700 tracking-tight font-sans tabular-nums truncate">
              {formatPKR(totalInvoiced)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1 truncate">
              Cumulative billing commitments
            </div>
          </div>
        </div>

        {/* KPI 3: Cleared Collections (Net) */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm relative overflow-hidden group hover:border-[#9D2558]/30 transition-all min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 truncate">
              Cleared Collections (Net)
            </span>
            <div className="w-8 h-8 rounded-xl bg-cyan-50 text-cyan-700 flex items-center justify-center font-bold shrink-0">
              <CreditCard className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 min-w-0">
            <div className="text-xl sm:text-2xl font-bold text-cyan-700 tracking-tight font-sans tabular-nums truncate">
              {formatPKR(clearedCollections)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1 truncate">
              Cleared cash, bank &amp; wallet deposits
            </div>
          </div>
        </div>

        {/* KPI 4: Outstanding Receivables */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm relative overflow-hidden group hover:border-[#9D2558]/30 transition-all min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 truncate">
              Outstanding Receivables
            </span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center font-bold shrink-0">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 min-w-0">
            <div className="text-xl sm:text-2xl font-bold text-amber-700 tracking-tight font-sans tabular-nums truncate">
              {formatPKR(totalOutstanding)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1 truncate">
              {formatPKR(arSummary.buckets.totalOverduePaisa)} overdue
            </div>
          </div>
        </div>
      </div>

      {/* 3. Seven Dedicated Report Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {REPORT_CARDS.map((report) => {
          const Icon = report.icon;
          return (
            <Link
              key={report.id}
              to={report.path}
              className="p-6 rounded-3xl bg-white border border-slate-200/80 shadow-sm hover:shadow-md hover:border-[#9D2558]/30 transition-all flex flex-col justify-between group cursor-pointer"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between">
                  <div className="w-12 h-12 rounded-2xl bg-rose-50 text-[#9D2558] flex items-center justify-center group-hover:bg-[#9D2558] group-hover:text-white transition-all shadow-xs">
                    <Icon className="w-6 h-6" />
                  </div>
                  <span
                    className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${report.badgeColor}`}
                  >
                    {report.badge}
                  </span>
                </div>

                <div>
                  <h3 className="text-base font-bold text-slate-900 group-hover:text-[#9D2558] transition-colors">
                    {report.title}
                  </h3>
                  <p className="text-xs text-slate-500 mt-1.5 leading-relaxed line-clamp-3">
                    {report.description}
                  </p>
                </div>

                {/* Key Metrics Strip */}
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/70 grid grid-cols-3 gap-2 text-center text-xs">
                  {report.metrics.map((m, idx) => (
                    <div key={idx}>
                      <div className="text-[10px] font-medium text-slate-500 truncate">{m.label}</div>
                      <div className="font-sans tabular-nums font-bold text-slate-800 text-[11px] mt-0.5 truncate">
                        {m.value}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-4 mt-4 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-[#9D2558]">
                <span>Open Dedicated Report</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
