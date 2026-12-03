/**
 * SalonSys SaaS Platform Portal — All Salons & Tenants Directory
 * 
 * Master directory of all salon clients, contracted SaaS plans, branch quotas,
 * subscription statuses, renewal timelines, and outstanding accounts receivable.
 */

import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePlatformStore } from '../../store/PlatformStore';
import {
  selectTotalSalons,
  selectActiveSalons,
  selectGraceSalons,
  selectSuspendedSalons,
  selectCancelledSalons,
  selectTrialSalons,
  selectActiveBranchesCount,
  selectOutstandingReceivablesPaisa,
  selectTenantOutstandingReceivablesPaisa,
  selectTenantOverdueReceivablesPaisa,
  getEffectiveSubscriptionForTenant,
  selectTenantContractedPlanVersion,
  getTenantEffectiveLifecycleStatus,
  TenantEffectiveLifecycleStatus,
} from '../../domain/selectors';
import { formatPKR } from '../../domain/calculations/money';
import { formatDisplayDate, calculateDaysRemaining } from '../../domain/calculations/dates';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { PlanCode, SubscriptionStatus, Tenant } from '../../domain/types';
import {
  Building2,
  Search,
  Filter,
  UserPlus,
  Calendar,
  ExternalLink,
  ChevronRight,
  TrendingUp,
  AlertTriangle,
  RotateCcw,
  Store,
  Layers,
  ArrowUpDown,
  CreditCard,
  ShieldCheck,
  MapPin,
  Phone,
  Mail,
} from 'lucide-react';

export const TenantsDirectoryPage: React.FC = () => {
  const navigate = useNavigate();
  const { state, dispatch, evaluateLifecycle } = usePlatformStore();
  const currentDate = state.simulationSettings?.currentDate || '2026-11-02';
  const [lifecycleFeedback, setLifecycleFeedback] = useState<string | null>(null);

  // Global KPIs
  const totalSalons = selectTotalSalons(state);
  const activeSalons = selectActiveSalons(state);
  const graceSalons = selectGraceSalons(state);
  const suspendedSalons = selectSuspendedSalons(state);
  const cancelledSalons = selectCancelledSalons(state);
  const trialSalons = selectTrialSalons(state);
  const activeBranches = selectActiveBranchesCount(state);
  const totalOutstandingReceivablesPaisa = selectOutstandingReceivablesPaisa(state);

  // Filters & State
  const [searchTerm, setSearchTerm] = useState('');
  const [planFilter, setPlanFilter] = useState<'ALL' | PlanCode>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | TenantEffectiveLifecycleStatus | SubscriptionStatus>('ALL');
  const [billingCycleFilter, setBillingCycleFilter] = useState<'ALL' | 'MONTHLY' | 'ANNUAL'>('ALL');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'name' | 'amount' | 'renewal'>('newest');

  const hasActiveFilters =
    searchTerm.trim() !== '' ||
    planFilter !== 'ALL' ||
    statusFilter !== 'ALL' ||
    billingCycleFilter !== 'ALL' ||
    sortBy !== 'newest';

  const handleResetFilters = () => {
    setSearchTerm('');
    setPlanFilter('ALL');
    setStatusFilter('ALL');
    setBillingCycleFilter('ALL');
    setSortBy('newest');
  };

  // Filtered & Sorted Tenants
  const filteredTenants = useMemo(() => {
    const list = (state.tenants || []).filter((tenant) => {
      // Search matching (name, slug, owner name, owner email, owner phone)
      if (searchTerm.trim()) {
        const query = searchTerm.toLowerCase().trim().replace(/^\//, '');
        const nameMatch = tenant.name.toLowerCase().includes(query);
        const slugMatch = tenant.slug.toLowerCase().includes(query);
        const ownerNameMatch = tenant.owner?.name?.toLowerCase().includes(query);
        const ownerEmailMatch = tenant.owner?.email?.toLowerCase().includes(query);
        const ownerPhoneMatch = tenant.owner?.phone?.toLowerCase().includes(query);
        if (!nameMatch && !slugMatch && !ownerNameMatch && !ownerEmailMatch && !ownerPhoneMatch) {
          return false;
        }
      }

      // Plan filter
      if (planFilter !== 'ALL') {
        if (tenant.contractPlanCode !== planFilter) {
          return false;
        }
      }

      // Subscription / Tenant status filter using canonical lifecycle evaluation
      const effectiveSub = getEffectiveSubscriptionForTenant(state, tenant.id, currentDate);
      const effectiveStatus = getTenantEffectiveLifecycleStatus(state, tenant.id, currentDate);

      if (statusFilter !== 'ALL') {
        if (effectiveStatus !== statusFilter) return false;
      }

      // Billing cycle filter
      if (billingCycleFilter !== 'ALL') {
        if (effectiveSub) {
          if (effectiveSub.billingCycle !== billingCycleFilter) return false;
        } else {
          if (billingCycleFilter !== 'MONTHLY') return false;
        }
      }

      return true;
    });

    // Sorting
    return list.sort((a, b) => {
      if (sortBy === 'newest') {
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      }
      if (sortBy === 'oldest') {
        return (a.createdAt || '').localeCompare(b.createdAt || '');
      }
      if (sortBy === 'name') {
        return a.name.localeCompare(b.name);
      }
      if (sortBy === 'amount') {
        const subA = getEffectiveSubscriptionForTenant(state, a.id, currentDate);
        const subB = getEffectiveSubscriptionForTenant(state, b.id, currentDate);
        const rateA = subA ? subA.contractMonthlyPaisa : a.contractMonthlyPaisa;
        const rateB = subB ? subB.contractMonthlyPaisa : b.contractMonthlyPaisa;
        return rateB - rateA;
      }
      if (sortBy === 'renewal') {
        const subA = getEffectiveSubscriptionForTenant(state, a.id, currentDate);
        const subB = getEffectiveSubscriptionForTenant(state, b.id, currentDate);
        const dateA = subA?.currentPeriodEnd || '9999-99-99';
        const dateB = subB?.currentPeriodEnd || '9999-99-99';
        return dateA.localeCompare(dateB);
      }
      return 0;
    });
  }, [state, searchTerm, planFilter, statusFilter, billingCycleFilter, sortBy, currentDate]);

  return (
    <div className="w-full min-w-0 space-y-6 pb-12">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-[#9D2558]/10 text-[#9D2558] flex items-center justify-center">
              <Building2 className="w-4 h-4" />
            </div>
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Client Roster &amp; Fleets
            </span>
          </div>
          <h1 className="text-2xl sm:text-[28px] font-bold text-slate-900 tracking-tight mt-1">
            All Salons &amp; Tenants
          </h1>
          <p className="text-xs text-slate-500 max-w-2xl mt-1 leading-relaxed">
            Comprehensive multi-tenant client roster, contracted SaaS plan tiers, branch quotas, and operational billing health across all salon accounts.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <div className="px-3 py-1.5 rounded-xl bg-white/80 border border-slate-200/80 shadow-2xs text-xs font-medium text-slate-700 flex items-center gap-2">
            <Calendar className="w-3.5 h-3.5 text-[#9D2558]" />
            <span className="text-slate-400">Simulation Date:</span>
            <span className="font-semibold text-slate-900 tabular-nums">{currentDate}</span>
          </div>

          <button
            type="button"
            onClick={() => {
              if (evaluateLifecycle) {
                evaluateLifecycle({ asOfDate: currentDate });
              } else {
                dispatch({ type: 'EVALUATE_SUBSCRIPTION_LIFECYCLE', payload: { asOfDate: currentDate } });
              }
              setLifecycleFeedback(`Lifecycle evaluated as of ${currentDate}`);
              setTimeout(() => setLifecycleFeedback(null), 3000);
            }}
            className="px-3 py-1.5 rounded-xl bg-white/80 hover:bg-white border border-slate-200/90 text-xs font-semibold text-slate-700 hover:text-[#9D2558] shadow-2xs flex items-center gap-1.5 transition-all cursor-pointer"
            title="Evaluate grace, past due, and expiration rules against simulation date"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#9D2558]" />
            <span>Evaluate Lifecycle</span>
          </button>

          <button
            onClick={() => navigate('/tenants/new')}
            className="px-4 py-2 rounded-xl bg-linear-to-r from-[#9D2558] to-[#750D35] hover:from-[#851C47] hover:to-[#550C2C] text-white font-semibold text-xs shadow-md shadow-[#9D2558]/20 flex items-center gap-2 transition-all cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>Onboard New Salon</span>
          </button>
        </div>
      </div>

      {lifecycleFeedback && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-2 animate-in fade-in duration-200">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{lifecycleFeedback}</span>
        </div>
      )}

      {/* Compact Horizontal Metric Summary Strip */}
      <div className="p-4 rounded-2xl bg-white/80 backdrop-blur-xl border border-white/90 shadow-sm space-y-3">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {/* Metric 1 */}
          <div className="p-3 rounded-xl bg-slate-50/80 border border-slate-100 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Total Salons</span>
              <div className="text-lg sm:text-xl font-bold text-slate-900 tabular-nums mt-0.5">{totalSalons} <span className="text-xs font-normal text-slate-400">({activeBranches} branches)</span></div>
            </div>
            <div className="w-8 h-8 rounded-lg bg-[#9D2558]/10 text-[#9D2558] flex items-center justify-center shrink-0">
              <Building2 className="w-4 h-4" />
            </div>
          </div>

          {/* Metric 2 */}
          <div className="p-3 rounded-xl bg-slate-50/80 border border-slate-100 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Active Fleet</span>
              <div className="text-lg sm:text-xl font-bold text-emerald-700 tabular-nums mt-0.5">{activeSalons} <span className="text-xs font-normal text-emerald-600">({((activeSalons / (totalSalons || 1)) * 100).toFixed(0)}%)</span></div>
            </div>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
          </div>

          {/* Metric 3 */}
          <div className="p-3 rounded-xl bg-slate-50/80 border border-slate-100 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Grace &amp; Risk</span>
              <div className="text-lg sm:text-xl font-bold text-amber-700 tabular-nums mt-0.5">{graceSalons} <span className="text-xs font-normal text-amber-600">salons</span></div>
            </div>
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>

          {/* Metric 4 */}
          <div className="p-3 rounded-xl bg-slate-50/80 border border-slate-100 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Open Receivables</span>
              <div className="text-lg sm:text-xl font-bold text-[#9D2558] tabular-nums mt-0.5">{formatPKR(totalOutstandingReceivablesPaisa)}</div>
            </div>
            <div className="w-8 h-8 rounded-lg bg-rose-50 text-[#9D2558] flex items-center justify-center shrink-0">
              <CreditCard className="w-4 h-4" />
            </div>
          </div>
        </div>

        {/* Fleet Status Breakdown Sub-strip */}
        <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Fleet Status Breakdown:</span>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
              Active: <strong className="tabular-nums font-semibold">{activeSalons}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-xs font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
              Grace: <strong className="tabular-nums font-semibold">{graceSalons}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-800 border border-rose-200 text-xs font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
              Suspended: <strong className="tabular-nums font-semibold">{suspendedSalons}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-xs font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
              Cancelled: <strong className="tabular-nums font-semibold">{cancelledSalons}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-800 border border-sky-200 text-xs font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-sky-500"></span>
              Trial: <strong className="tabular-nums font-semibold">{trialSalons}</strong>
            </span>
          </div>
        </div>
      </div>

      {/* Search & Multi-Filter Control Bar */}
      <div className="p-4 rounded-2xl bg-white/75 backdrop-blur-2xl backdrop-saturate-150 border border-white/90 shadow-2xs space-y-3">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          {/* Search Input */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Search by salon name, slug, owner, email, or phone..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 rounded-xl bg-slate-50/80 border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-[#9D2558]/30 focus:border-[#9D2558]"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600 font-bold"
              >
                ✕
              </button>
            )}
          </div>

          {/* Filter Dropdowns */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Plan Filter */}
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-slate-400 font-medium hidden sm:inline">Plan:</span>
              <select
                value={planFilter}
                onChange={(e) => setPlanFilter(e.target.value as any)}
                className="px-2.5 py-2 rounded-xl bg-slate-50/80 border border-slate-200 text-xs text-slate-700 font-medium focus:outline-hidden focus:ring-2 focus:ring-[#9D2558]/30 focus:border-[#9D2558] cursor-pointer"
              >
                <option value="ALL">All Plans</option>
                <option value="BASIC">Basic Tier</option>
                <option value="STANDARD">Standard Tier</option>
                <option value="PRO">Pro Tier</option>
              </select>
            </div>

            {/* Status Filter */}
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-slate-400 font-medium hidden sm:inline">Status:</span>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="px-2.5 py-2 rounded-xl bg-slate-50/80 border border-slate-200 text-xs text-slate-700 font-medium focus:outline-hidden focus:ring-2 focus:ring-[#9D2558]/30 focus:border-[#9D2558] cursor-pointer"
              >
                <option value="ALL">All Statuses</option>
                <option value="ACTIVE">Active</option>
                <option value="PENDING_ACTIVATION">Pending Activation</option>
                <option value="GRACE">In Grace</option>
                <option value="PAST_DUE">Past Due</option>
                <option value="SUSPENDED">Suspended</option>
                <option value="CANCELLED">Cancelled</option>
                <option value="TRIAL">Trial</option>
              </select>
            </div>

            {/* Billing Cycle Filter */}
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-slate-400 font-medium hidden sm:inline">Cycle:</span>
              <select
                value={billingCycleFilter}
                onChange={(e) => setBillingCycleFilter(e.target.value as any)}
                className="px-2.5 py-2 rounded-xl bg-slate-50/80 border border-slate-200 text-xs text-slate-700 font-medium focus:outline-hidden focus:ring-2 focus:ring-[#9D2558]/30 focus:border-[#9D2558] cursor-pointer"
              >
                <option value="ALL">All Cycles</option>
                <option value="MONTHLY">Monthly</option>
                <option value="ANNUAL">Annual</option>
              </select>
            </div>

            {/* Sort Dropdown */}
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-slate-400 font-medium hidden sm:inline">Sort:</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="px-2.5 py-2 rounded-xl bg-slate-50/80 border border-slate-200 text-xs text-slate-700 font-medium focus:outline-hidden focus:ring-2 focus:ring-[#9D2558]/30 focus:border-[#9D2558] cursor-pointer"
              >
                <option value="newest">Newest First</option>
                <option value="oldest">Oldest First</option>
                <option value="name">Salon Name (A-Z)</option>
                <option value="amount">Contracted Fee (High-Low)</option>
                <option value="renewal">Renewal (Soonest)</option>
              </select>
            </div>

            {/* Reset Filters */}
            {hasActiveFilters && (
              <button
                onClick={handleResetFilters}
                className="px-2.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                title="Reset all search filters"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

        {/* Results Counter */}
        <div className="text-[11px] text-slate-500 font-medium flex items-center justify-between pt-1">
          <span>
            Showing <strong className="text-slate-900 tabular-nums">{filteredTenants.length}</strong> of{' '}
            <strong className="text-slate-900 tabular-nums">{totalSalons}</strong> salons
          </span>
          {hasActiveFilters && (
            <span className="text-[#9D2558] font-semibold">Active search filters applied</span>
          )}
        </div>
      </div>

      {/* Main Table: Desktop High-Density View (>= 768px) */}
      <div className="hidden md:block rounded-2xl bg-white/75 backdrop-blur-2xl backdrop-saturate-150 border border-white/90 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs platform-records">
            <thead>
              <tr className="border-b border-slate-200/80 bg-slate-50/60 text-slate-600 uppercase text-[10px] font-bold tracking-wider">
                <th className="py-3 px-4">Salon Client</th>
                <th className="py-3 px-4">Owner & Contact</th>
                <th className="py-3 px-4">Plan & Version</th>
                <th className="py-3 px-4">Agreed Rate</th>
                <th className="py-3 px-4 text-center">Branches</th>
                <th className="py-3 px-4">Subscription Status</th>
                <th className="py-3 px-4">Next Renewal</th>
                <th className="py-3 px-4 text-right">Outstanding</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredTenants.map((tenant) => {
                const effectiveSub = getEffectiveSubscriptionForTenant(state, tenant.id, currentDate);
                const contractedVersion = selectTenantContractedPlanVersion(state, tenant.id);
                const effectiveStatus = getTenantEffectiveLifecycleStatus(state, tenant.id, currentDate);
                const outstandingPaisa = selectTenantOutstandingReceivablesPaisa(state, tenant.id);
                const overduePaisa = selectTenantOverdueReceivablesPaisa(state, tenant.id, currentDate);
                const monthlyRatePaisa = effectiveSub ? effectiveSub.contractMonthlyPaisa : tenant.contractMonthlyPaisa;

                const daysRemaining = effectiveSub
                  ? calculateDaysRemaining(effectiveSub.currentPeriodEnd, currentDate)
                  : null;

                return (
                  <tr
                    key={tenant.id}
                    onClick={() => navigate(`/tenants/${tenant.id}`)}
                    className="hover:bg-rose-50/30 transition-colors cursor-pointer group"
                  >
                    {/* Salon Name & Slug */}
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900 text-sm group-hover:text-[#9D2558] transition-colors">
                        {tenant.name}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500">/{tenant.slug}</div>
                    </td>

                    {/* Owner & Contact */}
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-800">{tenant.owner?.name || '—'}</div>
                      <div className="text-[11px] text-slate-500">
                        {tenant.owner?.phone || tenant.owner?.email || '—'}
                      </div>
                    </td>

                    {/* Plan & Version */}
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                            tenant.contractPlanCode === 'PRO'
                              ? 'bg-[#9D2558]/10 text-[#9D2558] border border-[#9D2558]/20'
                              : tenant.contractPlanCode === 'STANDARD'
                              ? 'bg-purple-100 text-purple-800 border border-purple-200'
                              : 'bg-slate-100 text-slate-700 border border-slate-200'
                          }`}
                        >
                          {tenant.contractPlanCode}
                        </span>
                        <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-mono font-semibold">
                          v{contractedVersion?.versionNumber || 1}.0
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400 uppercase font-semibold mt-0.5">
                        {effectiveSub?.billingCycle || 'MONTHLY'}
                      </div>
                    </td>

                    {/* Agreed Rate */}
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900 tabular-nums">
                        {formatPKR(monthlyRatePaisa)}
                      </div>
                      <div className="text-[10px] text-slate-400">per month</div>
                    </td>

                    {/* Branches */}
                    <td className="py-3 px-4 text-center">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 font-bold text-slate-800 tabular-nums">
                        {tenant.branchesCount || tenant.branches.length}
                      </span>
                    </td>

                    {/* Subscription Status */}
                    <td className="py-3 px-4">
                      <StatusBadge status={effectiveStatus} size="sm" />
                    </td>

                    {/* Next Renewal */}
                    <td className="py-3 px-4">
                      {effectiveSub ? (
                        <div>
                          <div className="font-medium text-slate-800 tabular-nums">
                            {formatDisplayDate(effectiveSub.currentPeriodEnd)}
                          </div>
                          <div
                            className={`text-[10px] font-semibold tabular-nums ${
                              daysRemaining !== null && daysRemaining < 0
                                ? 'text-rose-600'
                                : daysRemaining !== null && daysRemaining <= 7
                                ? 'text-amber-600'
                                : 'text-slate-400'
                            }`}
                          >
                            {daysRemaining !== null && daysRemaining < 0
                              ? `Overdue by ${Math.abs(daysRemaining)}d`
                              : daysRemaining === 0
                              ? 'Renews today'
                              : `In ${daysRemaining} days`}
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>

                    {/* Outstanding Balance */}
                    <td className="py-3 px-4 text-right">
                      <div
                        className={`font-bold tabular-nums ${
                          outstandingPaisa > 0 ? 'text-rose-600' : 'text-emerald-700'
                        }`}
                      >
                        {formatPKR(outstandingPaisa)}
                      </div>
                      {overduePaisa > 0 && (
                        <div className="text-[10px] font-semibold text-rose-500">
                          Overdue: {formatPKR(overduePaisa)}
                        </div>
                      )}
                    </td>

                    {/* Action Button */}
                    <td className="py-3 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => navigate(`/tenants/${tenant.id}`)}
                        className="px-3 py-1.5 rounded-xl bg-slate-100 group-hover:bg-[#9D2558] group-hover:text-white text-slate-700 font-semibold text-xs flex items-center gap-1 ml-auto transition-all cursor-pointer"
                      >
                        <span>View</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile Card Tiles View (< 768px) */}
      <div className="md:hidden space-y-3">
        {filteredTenants.map((tenant) => {
          const effectiveSub = getEffectiveSubscriptionForTenant(state, tenant.id, currentDate);
          const contractedVersion = selectTenantContractedPlanVersion(state, tenant.id);
          const effectiveStatus = getTenantEffectiveLifecycleStatus(state, tenant.id, currentDate);
          const outstandingPaisa = selectTenantOutstandingReceivablesPaisa(state, tenant.id);
          const monthlyRatePaisa = effectiveSub ? effectiveSub.contractMonthlyPaisa : tenant.contractMonthlyPaisa;

          return (
            <div
              key={tenant.id}
              onClick={() => navigate(`/tenants/${tenant.id}`)}
              className="p-4 rounded-2xl bg-white/75 backdrop-blur-2xl backdrop-saturate-150 border border-white/90 shadow-2xs space-y-3 cursor-pointer hover:border-[#9D2558]/40 transition-colors"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">{tenant.name}</h3>
                  <div className="text-xs font-mono text-slate-500">/{tenant.slug}</div>
                </div>
                <StatusBadge status={effectiveStatus} size="sm" />
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-slate-100">
                <div>
                  <span className="text-[10px] text-slate-400 uppercase font-semibold block">Owner</span>
                  <span className="font-medium text-slate-800">{tenant.owner?.name || '—'}</span>
                  <div className="text-[11px] text-slate-500">{tenant.owner?.phone || '—'}</div>
                </div>

                <div>
                  <span className="text-[10px] text-slate-400 uppercase font-semibold block">Plan & Rate</span>
                  <div className="flex items-center gap-1 font-bold text-slate-900">
                    <span>{tenant.contractPlanCode}</span>
                    <span className="text-[10px] font-mono font-medium text-slate-500">
                      v{contractedVersion?.versionNumber || 1}.0
                    </span>
                  </div>
                  <div className="text-[11px] font-semibold text-[#9D2558] tabular-nums">
                    {formatPKR(monthlyRatePaisa)}/mo
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100">
                <div>
                  <span className="text-[10px] text-slate-400 uppercase font-semibold block">Outstanding</span>
                  <span
                    className={`font-bold tabular-nums ${
                      outstandingPaisa > 0 ? 'text-rose-600' : 'text-emerald-700'
                    }`}
                  >
                    {formatPKR(outstandingPaisa)}
                  </span>
                </div>

                <div className="text-right">
                  <span className="text-[10px] text-slate-400 uppercase font-semibold block">Branches</span>
                  <span className="font-bold text-slate-800 tabular-nums">
                    {tenant.branchesCount || tenant.branches.length} Location(s)
                  </span>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-between">
                <span className="text-[11px] text-slate-400">
                  Renews: {effectiveSub ? formatDisplayDate(effectiveSub.currentPeriodEnd) : '—'}
                </span>
                <span className="text-xs font-semibold text-[#9D2558] flex items-center gap-1">
                  View Profile <ChevronRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Empty State */}
      {filteredTenants.length === 0 && (
        <div className="p-12 text-center rounded-2xl bg-white/75 backdrop-blur-2xl backdrop-saturate-150 border border-white/90 shadow-2xs space-y-3">
          <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <Building2 className="w-6 h-6" />
          </div>
          <h3 className="font-bold text-slate-900 text-sm">No salons match your search criteria</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Try adjusting your search terms, changing the plan or status filter, or clearing all filters to see the complete fleet.
          </p>
          <button
            onClick={handleResetFilters}
            className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
          >
            Clear All Filters
          </button>
        </div>
      )}
    </div>
  );
};
