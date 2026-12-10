import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Building2,
  TrendingUp,
  Wallet,
  Receipt,
  Plus,
  ArrowRight,
  Filter,
  RefreshCw,
  CheckCircle,
  LayoutDashboard,
} from 'lucide-react';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import { VelvetStatCard } from '../../components/ui/VelvetStatCard';
import { PrimaryButton } from '../../components/ui/PrimaryButton';
import { SecondaryButton } from '../../components/ui/SecondaryButton';
import { FilterPill } from '../../components/ui/FilterPill';

// Dashboard sub-components
import { FinancialSummaryStrip } from './components/FinancialSummaryStrip';
import { SubscriptionStatusCard } from './components/SubscriptionStatusCard';
import { RevenueCollectionsChart } from './components/RevenueCollectionsChart';
import { PlatformAnalyticsPage } from '../analytics/PlatformAnalyticsPage';

// Store & domain selectors
import { usePlatformStore } from '../../store/PlatformStore';
import {
  selectContractedMRRPaisa,
  selectARRPaisa,
  selectOutstandingReceivablesPaisa,
  selectOverdueReceivablesPaisa,
  selectClearedCollectionsInPeriodPaisa,
  selectTenantLifecycleCounts,
} from '../../domain/selectors';
import { formatPKR } from '../../domain/calculations/money';
import {
  formatDisplayDate,
  calculatePeriodDateRange,
} from '../../domain/calculations/dates';

export const ExecutiveDashboard: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { state, dispatch } = usePlatformStore();
  const currentDate = state.simulationSettings.currentDate;

  const activeTab = searchParams.get('tab') === 'analytics' ? 'analytics' : 'overview';

  const handleTabChange = (tab: 'overview' | 'analytics') => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (tab === 'overview') {
        next.delete('tab');
      } else {
        next.set('tab', 'analytics');
      }
      return next;
    });
  };

  const [activePeriod, setActivePeriod] = useState<'today' | '7d' | '30d' | 'month'>('30d');
  const [recalculatedFeedback, setRecalculatedFeedback] = useState<string | null>(null);

  // Calculate current period date range for collections and flows
  const { startDate, endDate, label: periodLabel, periodName } = calculatePeriodDateRange(
    activePeriod,
    currentDate
  );

  // Real store-derived metrics
  const totalSalons = state.tenants.length;
  const lifecycleCounts = selectTenantLifecycleCounts(state);
  const mrrPaisa = selectContractedMRRPaisa(state);
  const arrPaisa = selectARRPaisa(state);
  const collectionsInPeriod = selectClearedCollectionsInPeriodPaisa(state, startDate, endDate);
  const outstandingPaisa = selectOutstandingReceivablesPaisa(state);
  const overduePaisa = selectOverdueReceivablesPaisa(state, currentDate);

  // Documented, non-fake state re-evaluation
  const handleRecalculateState = () => {
    dispatch({
      type: 'EVALUATE_SUBSCRIPTION_LIFECYCLE',
      payload: { asOfDate: currentDate },
    });
    setRecalculatedFeedback(`State re-evaluated as of ${formatDisplayDate(currentDate)}`);
    setTimeout(() => setRecalculatedFeedback(null), 3000);
  };

  return (
    <PageContainer>
      {/* 1. TOP PAGE HEADER WITH ACTIONS & CONTEXT */}
      <PageHeader
        title="Executive Overview"
        subtitle="Consolidated SaaS health, contracted recurring revenue, and operational analytics"
        actions={
          <>
            <SecondaryButton
              variant="outline"
              icon={RefreshCw}
              onClick={handleRecalculateState}
              title="Re-evaluate subscription lifecycles & financial balances against simulation clock"
            >
              Re-evaluate State
            </SecondaryButton>

            <SecondaryButton
              variant="blush"
              icon={ArrowRight}
              iconPosition="right"
              onClick={() => navigate('/billing/invoices')}
            >
              Financials
            </SecondaryButton>

            <PrimaryButton
              icon={Plus}
              onClick={() => navigate('/tenants/new')}
            >
              Onboard Salon
            </PrimaryButton>
          </>
        }
      />

      {/* Master View Switcher Tabs */}
      <div className="flex items-center gap-1.5 p-1.5 bg-white/80 backdrop-blur-md rounded-2xl w-fit border border-slate-200/80 mb-6 shadow-2xs">
        <button
          type="button"
          onClick={() => handleTabChange('overview')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'overview'
              ? 'bg-[#9D2558] text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/60'
          }`}
        >
          <LayoutDashboard className="w-4 h-4" />
          <span>Executive Overview</span>
        </button>
        <button
          type="button"
          onClick={() => handleTabChange('analytics')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'analytics'
              ? 'bg-[#9D2558] text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/60'
          }`}
        >
          <TrendingUp className="w-4 h-4" />
          <span>Growth &amp; Analytics</span>
        </button>
      </div>

      {activeTab === 'analytics' ? (
        <PlatformAnalyticsPage isEmbedded={true} />
      ) : (
        <>
          {/* Recalculation Notification Toast */}
          {recalculatedFeedback && (
            <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center justify-between gap-2 animate-in fade-in slide-in-from-top-2 duration-200">
              <div className="flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{recalculatedFeedback}</span>
              </div>
              <button
                onClick={() => setRecalculatedFeedback(null)}
                className="text-emerald-700 hover:text-emerald-900 font-bold text-xs px-2 py-0.5 cursor-pointer"
              >
                ✕
              </button>
            </div>
          )}

          {/* 2. GLOBAL FILTERS BAR */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6 p-2 rounded-2xl bg-white/70 backdrop-blur-xl border border-white/80 shadow-2xs">
            <div className="flex items-center gap-1.5 overflow-x-auto py-1">
              <span className="text-xs font-semibold text-[#78616C] px-2.5 flex items-center gap-1.5 shrink-0">
                <Filter className="w-3.5 h-3.5 text-[#B82E69]" />
                Collections Period:
              </span>
              <FilterPill
                label="Today"
                isActive={activePeriod === 'today'}
                onClick={() => setActivePeriod('today')}
              />
              <FilterPill
                label="Last 7 Days"
                isActive={activePeriod === '7d'}
                onClick={() => setActivePeriod('7d')}
              />
              <FilterPill
                label="Last 30 Days"
                isActive={activePeriod === '30d'}
                onClick={() => setActivePeriod('30d')}
              />
              <FilterPill
                label="This Month"
                isActive={activePeriod === 'month'}
                onClick={() => setActivePeriod('month')}
              />
            </div>

            <div className="flex items-center gap-2 text-xs text-[#78616C] px-2 self-end sm:self-auto shrink-0">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>
                Simulation Clock: <strong className="text-[#18191B] font-semibold">{formatDisplayDate(currentDate)}</strong>
              </span>
              <span className="text-[#A38D98]">·</span>
              <span className="text-[11px] text-[#B82E69] font-medium hidden md:inline">
                Period: {periodLabel}
              </span>
            </div>
          </div>

          {/* 3. ROW 1: FOUR SIGNATURE VELVET HERO KPI CARDS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-8 min-w-0">
            {/* Card 1: Total Registered Salons */}
            <VelvetStatCard
              title="Total Registered Salons"
              value={totalSalons}
              subtitle={`${lifecycleCounts.active} Active · ${lifecycleCounts.cancelled} Churned`}
              badge="SaaS Fleet"
              badgeVariant="subtle"
              icon={Building2}
              gradient="rose"
              onClick={() => navigate('/tenants')}
            />

            {/* Card 2: Active Monthly Recurring Revenue (MRR) */}
            <VelvetStatCard
              title="Active Monthly Recurring Revenue"
              value={formatPKR(mrrPaisa)}
              subtitle="Contracted recurring run-rate"
              badge={`ARR: ${formatPKR(arrPaisa, false)}`}
              badgeVariant="subtle"
              icon={TrendingUp}
              gradient="wine"
              onClick={() => handleTabChange('analytics')}
            />

            {/* Card 3: Cleared Collections in Period */}
            <VelvetStatCard
              title={`Collections (${periodName})`}
              value={formatPKR(collectionsInPeriod)}
              subtitle={`Cleared client deposits (${periodLabel})`}
              badge="Settled Cash"
              badgeVariant="emerald"
              icon={Wallet}
              gradient="deep"
              onClick={() => navigate('/billing/invoices?tab=payments')}
            />

            {/* Card 4: Outstanding Receivables */}
            <VelvetStatCard
              title="Outstanding Receivables"
              value={formatPKR(outstandingPaisa)}
              subtitle={`As of ${formatDisplayDate(currentDate)}`}
              badge={overduePaisa > 0 ? `${formatPKR(overduePaisa)} Overdue` : 'All Invoices Current'}
              badgeVariant={overduePaisa > 0 ? 'amber' : 'emerald'}
              icon={Receipt}
              gradient="plum"
              onClick={() => navigate('/billing/receivables')}
            />
          </div>

          {/* 4. SECONDARY FINANCIAL STRIP (Accrual & Balance Sheet Metrics) */}
          <FinancialSummaryStrip />

          {/* 5. ROW 2: OPERATIONAL CONSOLE (CHART & SUBSCRIPTION STATUS) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 mb-8">
            <div className="lg:col-span-7">
              <RevenueCollectionsChart />
            </div>
            <div className="lg:col-span-5">
              <SubscriptionStatusCard />
            </div>
          </div>
        </>
      )}
    </PageContainer>
  );
};
