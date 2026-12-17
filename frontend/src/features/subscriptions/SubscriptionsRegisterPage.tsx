/**
 * SalonSys SaaS Platform Portal — Subscription Register
 * 
 * Master contract registry tracking all active salon subscriptions, anniversary
 * vs calendar billing cycles, contracted pricing snapshots, extra branch quotas,
 * and service coverage timelines.
 */

import React, { useState, useMemo } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { usePlatformStore } from '../../store/PlatformStore';
import { subscriptionsApi } from '../../api/domain';
import { cn } from '../../lib/utils';
import { RenewalsCalendarPage } from './RenewalsCalendarPage';
import {
  selectTotalSalons,
  selectActiveSalons,
  selectGraceSalons,
  selectSuspendedSalons,
  selectContractedMRRPaisa,
  getEffectiveSubscriptionForTenant,
  getTenantEffectiveLifecycleStatus,
  TenantEffectiveLifecycleStatus,
  selectTenantInvoices,
} from '../../domain/selectors';
import { formatPKR } from '../../domain/calculations/money';
import { formatDisplayDate, calculateDaysRemaining } from '../../domain/calculations/dates';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { SubscriptionDetailDrawer } from './components/SubscriptionDetailDrawer';
import { GenerateRenewalInvoiceModal } from './components/GenerateRenewalInvoiceModal';
import { SubscriptionLifecycleModal } from './components/SubscriptionLifecycleModal';
import { PlanChangeModal } from './components/PlanChangeModal';
import { ChangeSubscriptionPriceModal } from './components/ChangeSubscriptionPriceModal';
import { BulkPriceMigrationModal } from './components/BulkPriceMigrationModal';
import { Subscription, PlanCode, SubscriptionStatus, BillingCycle, BillingAnchorType } from '../../domain/types';
import {
  FileCheck2,
  Search,
  Filter,
  Calendar,
  Layers,
  TrendingUp,
  AlertTriangle,
  RotateCcw,
  ArrowUpDown,
  ExternalLink,
  ChevronRight,
  CalendarClock,
  Sparkles,
  ShieldAlert,
  Building2,
  Clock,
  CheckCircle2,
  X,
  CreditCard,
  Receipt,
  RefreshCw,
  Tag,
} from 'lucide-react';

export const SubscriptionsRegisterPage: React.FC = () => {
  const navigate = useNavigate();
  const { state } = usePlatformStore();
  const [backendSubs, setBackendSubs] = useState<unknown[] | null>(null);
  React.useEffect(() => {
    subscriptionsApi
      .list()
      .then((res) => {
        if (Array.isArray(res)) setBackendSubs(res);
      })
      .catch(() => {});
  }, []);
  void backendSubs;
  const [searchParams, setSearchParams] = useSearchParams();
  const currentTab = searchParams.get('tab') === 'renewals' ? 'renewals' : 'contracts';
  const currentDate = state.simulationSettings?.currentDate || '2026-11-02';

  // Global KPIs
  const contractedMRRPaisa = selectContractedMRRPaisa(state);
  const activeSalonsCount = selectActiveSalons(state);
  const graceSalonsCount = selectGraceSalons(state);
  const suspendedSalonsCount = selectSuspendedSalons(state);
  const totalSalonsCount = selectTotalSalons(state);

  // Annual contracts count & gross forecast
  const annualSubscriptions = (state.subscriptions || []).filter(
    (s) => s.billingCycle === 'ANNUAL' && (s.status === 'ACTIVE' || s.status === 'GRACE')
  );
  const annualContractsCount = annualSubscriptions.length;

  // Drawer state
  const [selectedSubscription, setSelectedSubscription] = useState<Subscription | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  // Invoice modal state
  const [invoiceModalSub, setInvoiceModalSub] = useState<Subscription | null>(null);
  const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);

  const handleOpenInvoiceModal = (sub: Subscription) => {
    setInvoiceModalSub(sub);
    setIsInvoiceModalOpen(true);
  };

  // Lifecycle modal state
  const [lifecycleModalSub, setLifecycleModalSub] = useState<Subscription | null>(null);
  const [isLifecycleModalOpen, setIsLifecycleModalOpen] = useState(false);

  const handleOpenLifecycleModal = (sub: Subscription) => {
    setLifecycleModalSub(sub);
    setIsLifecycleModalOpen(true);
  };

  // Plan Change modal state
  const [planChangeModalSub, setPlanChangeModalSub] = useState<Subscription | null>(null);
  const [isPlanChangeModalOpen, setIsPlanChangeModalOpen] = useState(false);

  const handleOpenPlanChangeModal = (sub: Subscription) => {
    setPlanChangeModalSub(sub);
    setIsPlanChangeModalOpen(true);
  };

  // Price Adjustment modal state
  const [priceModalSub, setPriceModalSub] = useState<Subscription | null>(null);
  const [isPriceModalOpen, setIsPriceModalOpen] = useState(false);

  const handleOpenPriceModal = (sub: Subscription) => {
    setPriceModalSub(sub);
    setIsPriceModalOpen(true);
  };

  // Bulk Migration modal state
  const [isBulkMigrationModalOpen, setIsBulkMigrationModalOpen] = useState(false);

  // Filters & Controls
  const [searchTerm, setSearchTerm] = useState('');
  const [scopeMode, setScopeMode] = useState<'CURRENT_FLEET' | 'ALL_RECORDS'>('CURRENT_FLEET');
  const [planFilter, setPlanFilter] = useState<'ALL' | PlanCode>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | TenantEffectiveLifecycleStatus | SubscriptionStatus>('ALL');
  const [billingCycleFilter, setBillingCycleFilter] = useState<'ALL' | BillingCycle>('ALL');
  const [anchorFilter, setAnchorFilter] = useState<'ALL' | BillingAnchorType>('ALL');
  const [sortBy, setSortBy] = useState<'renewal_asc' | 'renewal_desc' | 'mrr_desc' | 'name_asc' | 'id_asc'>('renewal_asc');

  const hasActiveFilters =
    searchTerm.trim() !== '' ||
    scopeMode !== 'CURRENT_FLEET' ||
    planFilter !== 'ALL' ||
    statusFilter !== 'ALL' ||
    billingCycleFilter !== 'ALL' ||
    anchorFilter !== 'ALL' ||
    sortBy !== 'renewal_asc';

  const handleResetFilters = () => {
    setSearchTerm('');
    setScopeMode('CURRENT_FLEET');
    setPlanFilter('ALL');
    setStatusFilter('ALL');
    setBillingCycleFilter('ALL');
    setAnchorFilter('ALL');
    setSortBy('renewal_asc');
  };

  // Compile candidate subscriptions based on scopeMode
  const candidateSubscriptions = useMemo(() => {
    if (scopeMode === 'CURRENT_FLEET') {
      // Resolve single authoritative effective subscription per registered salon
      return (state.tenants || [])
        .map((tenant) => {
          const sub = getEffectiveSubscriptionForTenant(state, tenant.id, currentDate);
          return sub;
        })
        .filter((sub): sub is Subscription => sub !== undefined);
    } else {
      // All historical and current subscriptions
      return state.subscriptions || [];
    }
  }, [state, scopeMode, currentDate]);

  // Filtered & Sorted Subscriptions
  const filteredSubscriptions = useMemo(() => {
    const list = candidateSubscriptions.filter((sub) => {
      const tenant = (state.tenants || []).find((t) => t.id === sub.tenantId);
      const effectiveStatus = tenant
        ? getTenantEffectiveLifecycleStatus(state, tenant.id, currentDate)
        : sub.status;

      // 1. Search Query (matches salon name, slug, owner name/phone, sub ID)
      if (searchTerm.trim()) {
        const query = searchTerm.toLowerCase().trim();
        const idMatch = sub.id.toLowerCase().includes(query);
        const nameMatch = tenant ? tenant.name.toLowerCase().includes(query) : false;
        const slugMatch = tenant ? tenant.slug.toLowerCase().includes(query) : false;
        const ownerMatch = tenant?.owner?.name ? tenant.owner.name.toLowerCase().includes(query) : false;
        const phoneMatch = tenant?.owner?.phone ? tenant.owner.phone.includes(query) : false;

        if (!idMatch && !nameMatch && !slugMatch && !ownerMatch && !phoneMatch) {
          return false;
        }
      }

      // 2. Plan Filter
      if (planFilter !== 'ALL' && sub.planCode !== planFilter) {
        return false;
      }

      // 3. Status Filter (matches effective lifecycle status)
      if (statusFilter !== 'ALL') {
        if (effectiveStatus !== statusFilter && sub.status !== statusFilter) {
          return false;
        }
      }

      // 4. Billing Cycle Filter
      if (billingCycleFilter !== 'ALL' && sub.billingCycle !== billingCycleFilter) {
        return false;
      }

      // 5. Billing Anchor Filter
      if (anchorFilter !== 'ALL' && sub.billingAnchorType !== anchorFilter) {
        return false;
      }

      return true;
    });

    // Sort
    return list.sort((a, b) => {
      const tenantA = (state.tenants || []).find((t) => t.id === a.tenantId);
      const tenantB = (state.tenants || []).find((t) => t.id === b.tenantId);

      switch (sortBy) {
        case 'renewal_asc':
          return a.currentPeriodEnd.localeCompare(b.currentPeriodEnd) || a.id.localeCompare(b.id);
        case 'renewal_desc':
          return b.currentPeriodEnd.localeCompare(a.currentPeriodEnd) || b.id.localeCompare(a.id);
        case 'mrr_desc':
          return b.contractMonthlyPaisa - a.contractMonthlyPaisa;
        case 'name_asc':
          return (tenantA?.name || '').localeCompare(tenantB?.name || '');
        case 'id_asc':
          return a.id.localeCompare(b.id);
        default:
          return 0;
      }
    });
  }, [candidateSubscriptions, state, currentDate, searchTerm, planFilter, statusFilter, billingCycleFilter, anchorFilter, sortBy]);

  const handleRowClick = (sub: Subscription) => {
    setSelectedSubscription(sub);
    setIsDrawerOpen(true);
  };

  return (
    <div className="w-full min-w-0 space-y-6 pb-12">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#9D2558] bg-[#FDF2F5] px-2.5 py-0.5 rounded-full border border-[#9D2558]/20">
              Contract Operations
            </span>
            <span className="text-xs text-slate-400">•</span>
            <span className="text-xs text-slate-500 font-mono">
              Simulation Date: <strong className="text-slate-900">{formatDisplayDate(currentDate)}</strong>
            </span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Subscriptions &amp; Renewals
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Subscription Register: Master registry of contracted recurring SaaS agreements, billing anchors, anniversary renewals, and service coverage terms.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto shrink-0 flex-wrap">
          <button
            type="button"
            onClick={() => setIsBulkMigrationModalOpen(true)}
            className="px-4 py-2.5 rounded-xl bg-white/80 hover:bg-white text-slate-700 hover:text-[#9D2558] border border-slate-200/90 text-xs font-bold inline-flex items-center gap-2 shadow-2xs hover:shadow-sm transition-all cursor-pointer"
            title="Batch migrate grandfathered client contracts to published plan pricing"
          >
            <Layers className="w-4 h-4 text-[#9D2558]" />
            <span>Bulk Price Migration</span>
          </button>
          <Link
            to="/tenants/new"
            className="px-4 py-2.5 rounded-xl bg-linear-to-r from-[#9D2558] to-[#750D35] hover:from-[#851C47] text-white text-xs font-bold inline-flex items-center gap-2 shadow-md hover:shadow-lg transition-all"
          >
            <Building2 className="w-4 h-4" />
            <span>Onboard Salon</span>
          </Link>
        </div>
      </div>

      {/* Primary Workspace View Switcher */}
      <div className="flex items-center gap-1.5 p-1 bg-slate-100/80 rounded-2xl border border-slate-200/70 w-fit">
        <button
          type="button"
          onClick={() => setSearchParams({ tab: 'contracts' })}
          className={cn(
            'px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer',
            currentTab === 'contracts'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          )}
        >
          <FileCheck2 className="w-4 h-4 text-[#9D2558]" />
          <span>Active Contracts ({candidateSubscriptions.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSearchParams({ tab: 'renewals' })}
          className={cn(
            'px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer',
            currentTab === 'renewals'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          )}
        >
          <CalendarClock className="w-4 h-4 text-[#9D2558]" />
          <span>Renewals &amp; Forecast Pipeline</span>
        </button>
      </div>

      {currentTab === 'renewals' ? (
        <RenewalsCalendarPage isEmbedded />
      ) : (
        <>
      {/* KPI Ribbon (4 Signature Velvet Glass Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* KPI 1: Contracted Run-Rate (MRR) */}
        <div className="relative overflow-hidden rounded-2xl bg-linear-to-br from-[#9D2558] via-[#851C47] to-[#550C2C] text-white p-4 sm:p-5 shadow-lg shadow-[#9D2558]/15 border border-[#9D2558]/30 min-w-0">
          <TrendingUp className="w-20 h-20 sm:w-24 sm:h-24 absolute -right-3 -bottom-3 text-white/10 pointer-events-none" />
          <div className="relative z-10 flex flex-col justify-between h-full space-y-2 min-w-0">
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs font-bold uppercase tracking-wider text-rose-200/90 truncate">
                Contracted MRR
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/15 text-white backdrop-blur-xs shrink-0">
                Active Run-Rate
              </span>
            </div>
            <div className="text-xl sm:text-2xl font-bold font-sans tracking-tight tabular-nums truncate">
              {formatPKR(contractedMRRPaisa)}
            </div>
            <p className="text-[11px] text-rose-100/70 truncate">
              Contracted recurring run-rate (excl. setup fees &amp; cancelled)
            </p>
          </div>
        </div>

        {/* KPI 2: Active Subscriptions */}
        <div className="relative overflow-hidden rounded-2xl bg-white/75 backdrop-blur-2xl backdrop-saturate-150 border border-white/90 p-4 sm:p-5 shadow-2xs space-y-2 min-w-0">
          <div className="flex items-center justify-between text-slate-500 gap-1">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-600 truncate">
              Active Client Fleet
            </span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl sm:text-2xl font-bold text-slate-900 font-sans tracking-tight tabular-nums truncate">
            {activeSalonsCount}
            <span className="text-xs font-sans text-slate-400 font-normal ml-2">
              of {totalSalonsCount} salons
            </span>
          </div>
          <p className="text-[11px] text-slate-500 truncate">
            Salons currently in active recurring service delivery
          </p>
        </div>

        {/* KPI 3: Grace & At-Risk */}
        <div className="relative overflow-hidden rounded-2xl bg-white/75 backdrop-blur-2xl backdrop-saturate-150 border border-white/90 p-4 sm:p-5 shadow-2xs space-y-2 min-w-0">
          <div className="flex items-center justify-between text-slate-500 gap-1">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-600 truncate">
              Grace &amp; Risk Pipeline
            </span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl sm:text-2xl font-bold text-amber-700 font-sans tracking-tight tabular-nums truncate">
            {graceSalonsCount}
            <span className="text-xs font-sans text-slate-400 font-normal ml-2">
              +{suspendedSalonsCount} suspended
            </span>
          </div>
          <p className="text-[11px] text-slate-500 truncate">
            Under 3-day grace policy pending payment settlement
          </p>
        </div>

        {/* KPI 4: Annual Agreements */}
        <div className="relative overflow-hidden rounded-2xl bg-white/75 backdrop-blur-2xl backdrop-saturate-150 border border-white/90 p-4 sm:p-5 shadow-2xs space-y-2 min-w-0">
          <div className="flex items-center justify-between text-slate-500 gap-1">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-600 truncate">
              Annual Contracts
            </span>
            <div className="w-8 h-8 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center shrink-0">
              <CreditCard className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl sm:text-2xl font-bold text-slate-900 font-sans tracking-tight tabular-nums truncate">
            {annualContractsCount}
            <span className="text-xs font-sans text-slate-400 font-normal ml-2">
              prepaid contracts
            </span>
          </div>
          <p className="text-[11px] text-slate-500 truncate">
            Long-term advance subscription agreements
          </p>
        </div>
      </div>

      {/* Scope Switcher, Search & Filters Bar */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white/75 backdrop-blur-2xl backdrop-saturate-150 border border-white/90 shadow-2xs space-y-4 min-w-0">
        {/* Row 1: Scope toggle & Search */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 min-w-0">
          {/* Scope Segment Control */}
          <div className="inline-flex p-1 rounded-xl bg-slate-100/80 border border-slate-200/80 self-start flex-wrap gap-1">
            <button
              type="button"
              onClick={() => setScopeMode('CURRENT_FLEET')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                scopeMode === 'CURRENT_FLEET'
                  ? 'bg-white text-[#9D2558] shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Current Active Fleet ({state.tenants?.length || 0})
            </button>
            <button
              type="button"
              onClick={() => setScopeMode('ALL_RECORDS')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                scopeMode === 'ALL_RECORDS'
                  ? 'bg-white text-[#9D2558] shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Subscription Records ({state.subscriptions?.length || 0})
            </button>
          </div>

          {/* Search Box */}
          <div className="relative w-full xl:max-w-md shrink-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search salon name, slug, subscription ID, or owner..."
              className="w-full pl-10 pr-4 py-2 rounded-xl bg-slate-50/80 border border-slate-200 text-xs text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-[#9D2558]/30 focus:border-[#9D2558] transition-all"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Row 2: Filters Strip */}
        <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-100 text-xs min-w-0">
          {/* Plan Filter */}
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-500 uppercase">Plan:</span>
            <select
              value={planFilter}
              onChange={(e) => setPlanFilter(e.target.value as 'ALL' | PlanCode)}
              className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-800 font-semibold focus:outline-hidden focus:ring-2 focus:ring-[#9D2558]/30"
            >
              <option value="ALL">All Plans</option>
              <option value="BASIC">Basic</option>
              <option value="STANDARD">Standard</option>
              <option value="PRO">Pro</option>
            </select>
          </div>

          {/* Status Filter */}
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-500 uppercase">Status:</span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | TenantEffectiveLifecycleStatus)}
              className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-800 font-semibold focus:outline-hidden focus:ring-2 focus:ring-[#9D2558]/30"
            >
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="PENDING_ACTIVATION">Pending Activation</option>
              <option value="GRACE">In Grace</option>
              <option value="PAST_DUE">Past Due</option>
              <option value="SUSPENDED">Suspended</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </div>

          {/* Billing Cycle */}
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-500 uppercase">Cycle:</span>
            <select
              value={billingCycleFilter}
              onChange={(e) => setBillingCycleFilter(e.target.value as 'ALL' | BillingCycle)}
              className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-800 font-semibold focus:outline-hidden focus:ring-2 focus:ring-[#9D2558]/30"
            >
              <option value="ALL">All Cycles</option>
              <option value="MONTHLY">Monthly</option>
              <option value="ANNUAL">Annual</option>
            </select>
          </div>

          {/* Billing Anchor */}
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-500 uppercase">Anchor:</span>
            <select
              value={anchorFilter}
              onChange={(e) => setAnchorFilter(e.target.value as 'ALL' | BillingAnchorType)}
              className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-800 font-semibold focus:outline-hidden focus:ring-2 focus:ring-[#9D2558]/30"
            >
              <option value="ALL">All Anchors</option>
              <option value="ANNIVERSARY">Anniversary</option>
              <option value="FIRST_OF_MONTH">1st of Month</option>
              <option value="CUSTOM">Custom</option>
              <option value="CUSTOM_FIRST_PERIOD">Custom First Period</option>
            </select>
          </div>

          {/* Sort By */}
          <div className="flex items-center gap-1.5 ml-0 sm:ml-auto">
            <span className="text-[11px] font-bold text-slate-500 uppercase flex items-center gap-1">
              <ArrowUpDown className="w-3 h-3 text-slate-400" />
              Sort:
            </span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-800 font-semibold focus:outline-hidden focus:ring-2 focus:ring-[#9D2558]/30"
            >
              <option value="renewal_asc">Renewal Due (Earliest)</option>
              <option value="renewal_desc">Renewal Due (Latest)</option>
              <option value="mrr_desc">Contract MRR (Highest)</option>
              <option value="name_asc">Salon Name (A–Z)</option>
              <option value="id_asc">Subscription ID</option>
            </select>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="px-2.5 py-1 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Subscriptions Table Card */}
      <div className="rounded-2xl bg-white/75 backdrop-blur-2xl backdrop-saturate-150 border border-white/90 shadow-2xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileCheck2 className="w-4 h-4 text-[#9D2558]" />
            <span className="text-xs font-bold text-slate-900">
              Contract Agreement Records
            </span>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-semibold">
              Showing {filteredSubscriptions.length} of {candidateSubscriptions.length}
            </span>
          </div>
        </div>

        {filteredSubscriptions.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 mx-auto flex items-center justify-center">
              <FileCheck2 className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-slate-900">No subscriptions matched your filters</h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Try clearing your search query or adjusting the plan, status or billing cycle filters above.
              </p>
            </div>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 transition-colors cursor-pointer"
              >
                Clear All Filters
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/60 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3.5 px-4">Salon Client</th>
                  <th className="py-3.5 px-4">Plan &amp; Cycle</th>
                  <th className="py-3.5 px-4">Branches</th>
                  <th className="py-3.5 px-4 text-right">Contracted Rate</th>
                  <th className="py-3.5 px-4">Billing Anchor &amp; Coverage</th>
                  <th className="py-3.5 px-4">Renewal / Status</th>
                  <th className="py-3.5 px-4 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100/80">
                {filteredSubscriptions.map((sub) => {
                  const tenant = (state.tenants || []).find((t) => t.id === sub.tenantId);
                  const effectiveStatus = tenant
                    ? getTenantEffectiveLifecycleStatus(state, tenant.id, currentDate)
                    : sub.status;
                  const daysRemaining = calculateDaysRemaining(sub.currentPeriodEnd, currentDate);
                  const isOverdue = daysRemaining < 0;

                  return (
                    <tr
                      key={sub.id}
                      onClick={() => handleRowClick(sub)}
                      className="hover:bg-slate-50/70 transition-colors cursor-pointer group"
                    >
                      {/* 1. Salon Client */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg bg-linear-to-br from-[#9D2558]/10 to-[#851C47]/20 text-[#9D2558] flex items-center justify-center font-bold text-xs shrink-0 group-hover:scale-105 transition-transform">
                            {tenant ? tenant.name.slice(0, 2).toUpperCase() : 'SN'}
                          </div>
                          <div>
                            <div className="font-bold text-slate-900 group-hover:text-[#9D2558] transition-colors flex items-center gap-1.5">
                              <span>{tenant ? tenant.name : sub.tenantId}</span>
                              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-slate-100 text-slate-500 font-normal">
                                {sub.publicId ? `SUB-${sub.publicId}` : 'SUB-PENDING'}
                              </span>
                            </div>
                            <div className="text-[11px] font-mono text-slate-400">
                              {tenant ? `salonsys.pk/${tenant.slug}` : '—'}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* 2. Plan & Cycle */}
                      <td className="py-3.5 px-4">
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-slate-900">{sub.planCode}</span>
                            <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-slate-100 text-slate-600">
                              {sub.planVersionId ? 'v1.0' : 'curr'}
                            </span>
                          </div>
                          <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                            sub.billingCycle === 'ANNUAL'
                              ? 'bg-violet-50 text-violet-700 border border-violet-200/60'
                              : 'bg-slate-100 text-slate-600'
                          }`}>
                            {sub.billingCycle}
                          </span>
                        </div>
                      </td>

                      {/* 3. Branches */}
                      <td className="py-3.5 px-4">
                        <div className="space-y-0.5">
                          <span className="font-semibold text-slate-900">
                            {tenant ? `${tenant.branchesCount || tenant.branches?.length || 1} Loc.` : '1'}
                          </span>
                          {sub.extraBranches > 0 ? (
                            <div className="text-[10px] font-semibold text-[#9D2558]">
                              +{sub.extraBranches} Extra Branch
                            </div>
                          ) : (
                            <div className="text-[10px] text-slate-400">1 Included</div>
                          )}
                        </div>
                      </td>

                      {/* 4. Contract Rate */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="space-y-0.5">
                          <span className="font-semibold text-slate-900 text-xs tabular-nums">
                            {formatPKR(sub.contractMonthlyPaisa)}
                          </span>
                          <span className="text-[10px] text-slate-400 block">
                            {sub.billingCycle === 'ANNUAL' ? 'Monthly run-rate' : '/ month'}
                          </span>
                        </div>
                      </td>

                      {/* 5. Anchor & Coverage */}
                      <td className="py-3.5 px-4">
                        <div className="space-y-1">
                          <div className="text-[11px] font-semibold text-slate-700">
                            {sub.billingAnchorType === 'ANNIVERSARY'
                              ? `Anniversary (${sub.currentPeriodStart.slice(-2)}th)`
                              : sub.billingAnchorType === 'FIRST_OF_MONTH'
                              ? '1st of Month'
                              : sub.billingAnchorType.replace(/_/g, ' ')}
                          </div>
                          <div className="text-[11px] font-mono text-slate-400">
                            {sub.currentPeriodStart} → {sub.currentPeriodEnd}
                          </div>
                        </div>
                      </td>

                      {/* 6. Renewal / Status */}
                      <td className="py-3.5 px-4">
                        <div className="space-y-1">
                          <StatusBadge status={effectiveStatus} size="sm" />
                          <div className="text-[10px] font-mono">
                            {sub.status === 'CANCELLED' ? (
                              <span className="text-slate-400">Cancelled {sub.cancelledAt}</span>
                            ) : sub.status === 'SUSPENDED' ? (
                              <span className="text-rose-600 font-semibold">Service Suspended</span>
                            ) : isOverdue ? (
                              <span className="text-rose-600 font-semibold">{Math.abs(daysRemaining)}d overdue</span>
                            ) : daysRemaining === 0 ? (
                              <span className="text-amber-600 font-semibold">Renews Today</span>
                            ) : (
                              <span className="text-slate-500">In {daysRemaining} days</span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* 7. Actions */}
                      <td className="py-3.5 px-4 text-center whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-center gap-1.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleRowClick(sub)}
                            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold transition-colors cursor-pointer"
                          >
                            Details
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenLifecycleModal(sub)}
                            className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold transition-colors cursor-pointer inline-flex items-center gap-1"
                            title="Manage Subscription Lifecycle & Access"
                          >
                            <RefreshCw className="w-3 h-3 text-[#9D2558]" />
                            <span>Lifecycle</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenPlanChangeModal(sub)}
                            disabled={sub.status === 'CANCELLED'}
                            className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold transition-colors cursor-pointer inline-flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
                            title="Upgrade / Downgrade Plan"
                          >
                            <Layers className="w-3 h-3 text-[#9D2558]" />
                            <span>Plan</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenPriceModal(sub)}
                            disabled={sub.status === 'CANCELLED'}
                            className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-rose-50 hover:text-[#9D2558] text-slate-700 text-[11px] font-bold transition-colors cursor-pointer inline-flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
                            title="Adjust Subscription Contract Price & Discounts"
                          >
                            <Tag className="w-3 h-3 text-[#9D2558]" />
                            <span>Price</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenInvoiceModal(sub)}
                            className="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-[#9D2558] text-[11px] font-bold transition-colors cursor-pointer inline-flex items-center gap-1"
                            title="Preview & Generate Renewal Invoice"
                          >
                            <Receipt className="w-3 h-3" />
                            <span>Invoice</span>
                          </button>
                          {tenant && (
                            <Link
                              to={`/tenants/${tenant.id}`}
                              className="p-1 rounded-lg text-slate-400 hover:text-[#9D2558] hover:bg-rose-50 transition-colors cursor-pointer"
                              title="View Salon Client Profile"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </Link>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
        </>
      )}

      {/* Subscription Detail Slide-Over Drawer */}
      <SubscriptionDetailDrawer
        subscription={selectedSubscription}
        isOpen={isDrawerOpen}
        onClose={() => {
          setIsDrawerOpen(false);
          setSelectedSubscription(null);
        }}
      />

      {/* Preview & Generate Renewal Invoice Modal */}
      <GenerateRenewalInvoiceModal
        subscription={invoiceModalSub}
        isOpen={isInvoiceModalOpen}
        onClose={() => {
          setIsInvoiceModalOpen(false);
          setInvoiceModalSub(null);
        }}
      />

      {/* Subscription Lifecycle Modal */}
      <SubscriptionLifecycleModal
        subscription={lifecycleModalSub}
        isOpen={isLifecycleModalOpen}
        onClose={() => {
          setIsLifecycleModalOpen(false);
          setLifecycleModalSub(null);
        }}
      />

      {/* Plan Upgrade / Downgrade Modal */}
      <PlanChangeModal
        subscription={planChangeModalSub}
        isOpen={isPlanChangeModalOpen}
        onClose={() => {
          setIsPlanChangeModalOpen(false);
          setPlanChangeModalSub(null);
        }}
      />

      {/* Subscription Price Adjustment Modal */}
      <ChangeSubscriptionPriceModal
        subscription={priceModalSub}
        isOpen={isPriceModalOpen}
        onClose={() => {
          setIsPriceModalOpen(false);
          setPriceModalSub(null);
        }}
      />

      {/* Bulk Plan Price Migration Modal */}
      <BulkPriceMigrationModal
        isOpen={isBulkMigrationModalOpen}
        onClose={() => setIsBulkMigrationModalOpen(false)}
      />
    </div>
  );
};
