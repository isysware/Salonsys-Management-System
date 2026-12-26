/**
 * SalonSys SaaS Platform Portal — Client Lifecycle & Access Controls Page
 * 
 * Central command center for monitoring client subscriptions, grace periods,
 * expiring contracts, automated suspension triggers, protection holds, and reactivation workflows.
 * 
 * Invariants:
 * 1. Strict auditability: All lifecycle state changes record actor and business justification.
 * 2. Protection Holds: Accounts on manual hold are immune to automated lifecycle expiration.
 * 3. Double-entry integrity: Re-activations and cancellations preserve financial ledgers without destructive updates.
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
  selectTenantOutstandingReceivablesPaisa,
  selectTenantContractedPlanVersion,
} from '../../domain/selectors';
import { formatPKR } from '../../domain/calculations/money';
import {
  formatDisplayDate,
  calculateDaysRemaining,
} from '../../domain/calculations/dates';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { SubscriptionLifecycleModal } from '../subscriptions/components/SubscriptionLifecycleModal';
import {
  Subscription,
  Tenant,
  SubscriptionStatus,
  SubscriptionLifecycleActionType,
  PlatformAuditEvent,
} from '../../domain/types';
import {
  GitPullRequest,
  Search,
  ShieldCheck,
  ShieldAlert,
  Clock,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  Lock,
  Unlock,
  History,
  Building2,
  ExternalLink,
  Sliders,
  CheckCircle2,
  X,
  FileText,
} from 'lucide-react';

export const ClientLifecyclePage: React.FC = () => {
  const navigate = useNavigate();
  const { state, evaluateLifecycle } = usePlatformStore();
  const currentDate = state.simulationSettings?.currentDate || '2026-11-02';

  // Global KPIs
  const totalSalons = selectTotalSalons(state);
  const activeSalons = selectActiveSalons(state);
  const graceSalons = selectGraceSalons(state);
  const suspendedSalons = selectSuspendedSalons(state);
  const cancelledSalons = selectCancelledSalons(state);

  // Filters & Search
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | SubscriptionStatus>('ALL');
  const [holdFilter, setHoldFilter] = useState<'ALL' | 'HOLD_ONLY' | 'NO_HOLD'>('ALL');
  const [urgencyOnly, setUrgencyOnly] = useState(false);

  // Modal & Detail Drawer State
  const [selectedSubscription, setSelectedSubscription] = useState<Subscription | null>(null);
  const [lifecycleModalOpen, setLifecycleModalOpen] = useState(false);
  const [initialLifecycleAction, setInitialLifecycleAction] = useState<SubscriptionLifecycleActionType>('GRANT_GRACE');
  const [auditDrawerTenant, setAuditDrawerTenant] = useState<Tenant | null>(null);
  const [evaluationFeedback, setEvaluationFeedback] = useState<string | null>(null);

  // Subscriptions with tenant & calculated lifecycle metadata
  const rows = useMemo(() => {
    return state.subscriptions.map((sub) => {
      const tenant = state.tenants.find((t) => t.id === sub.tenantId);
      const planVersion = tenant ? selectTenantContractedPlanVersion(state, tenant.id) : null;
      const outstandingPaisa = tenant ? selectTenantOutstandingReceivablesPaisa(state, tenant.id) : 0;
      const daysUntilPeriodEnd = calculateDaysRemaining(currentDate, sub.currentPeriodEnd);
      const daysUntilGraceEnd = sub.graceUntil ? calculateDaysRemaining(currentDate, sub.graceUntil) : null;

      // Urgency assessment
      const isUrgent =
        sub.status === 'GRACE' ||
        sub.status === 'PAST_DUE' ||
        (sub.status === 'ACTIVE' && daysUntilPeriodEnd <= 3) ||
        (daysUntilGraceEnd !== null && daysUntilGraceEnd <= 1);

      return {
        subscription: sub,
        tenant,
        planVersion,
        outstandingPaisa,
        daysUntilPeriodEnd,
        daysUntilGraceEnd,
        isUrgent,
      };
    });
  }, [state, currentDate]);

  // Filtered rows
  const filteredRows = useMemo(() => {
    return rows.filter(({ subscription, tenant, isUrgent }) => {
      if (!tenant) return false;

      // Status filter
      if (statusFilter !== 'ALL' && subscription.status !== statusFilter) {
        return false;
      }

      // Hold filter
      if (holdFilter === 'HOLD_ONLY' && !subscription.manualHold) return false;
      if (holdFilter === 'NO_HOLD' && subscription.manualHold) return false;

      // Urgency filter
      if (urgencyOnly && !isUrgent) return false;

      // Text search
      if (searchTerm.trim()) {
        const query = searchTerm.toLowerCase();
        const matchName = tenant.name.toLowerCase().includes(query);
        const matchSlug = tenant.slug.toLowerCase().includes(query);
        const matchOwner = (tenant.owner?.name || '').toLowerCase().includes(query);
        const matchPhone = (tenant.owner?.phone || '').toLowerCase().includes(query);
        const matchSubId = subscription.id.toLowerCase().includes(query);
        if (!matchName && !matchSlug && !matchOwner && !matchPhone && !matchSubId) {
          return false;
        }
      }

      return true;
    });
  }, [rows, statusFilter, holdFilter, urgencyOnly, searchTerm]);

  // Risk Pipeline calculation
  const totalRiskOutstandingPaisa = useMemo(() => {
    return rows
      .filter((r) => r.subscription.status === 'GRACE' || r.subscription.status === 'PAST_DUE' || r.subscription.status === 'SUSPENDED')
      .reduce((sum, r) => sum + r.outstandingPaisa, 0);
  }, [rows]);

  const handleOpenLifecycleModal = (sub: Subscription, action: SubscriptionLifecycleActionType) => {
    setSelectedSubscription(sub);
    setInitialLifecycleAction(action);
    setLifecycleModalOpen(true);
  };

  const handleRunEvaluation = () => {
    const res = evaluateLifecycle();
    if (res.success) {
      setEvaluationFeedback('Lifecycle policies successfully re-evaluated against current simulation date.');
      setTimeout(() => setEvaluationFeedback(null), 4000);
    } else {
      setEvaluationFeedback(`Lifecycle evaluation notice: ${res.error || res.message}`);
      setTimeout(() => setEvaluationFeedback(null), 5000);
    }
  };

  // Audit events for selected tenant
  const tenantAuditEvents = useMemo(() => {
    if (!auditDrawerTenant) return [];
    return (state.auditEvents || [])
      .filter((ev: PlatformAuditEvent) => ev.entityId === auditDrawerTenant.id || ev.details?.tenantId === auditDrawerTenant.id)
      .sort((a: PlatformAuditEvent, b: PlatformAuditEvent) => (a.timestamp > b.timestamp ? -1 : 1));
  }, [state.auditEvents, auditDrawerTenant]);

  return (
    <div className="space-y-6 max-w-full">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Client Lifecycle & Access Controls</h1>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-pink-100 text-[#B82E69]">
              Policy Engine Active
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Monitor contract renewal horizons, 3-day grace period enforcement, protection holds, automated suspensions, and reactivation overrides.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={handleRunEvaluation}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 shadow-sm transition-colors"
            title="Evaluate automated grace and suspension rules for all subscriptions as of current date"
          >
            <RefreshCw className="w-4 h-4 text-[#B82E69]" />
            <span>Evaluate Policies</span>
          </button>
          <button
            onClick={() => navigate('/tenants')}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg bg-[#B82E69] hover:bg-[#851C47] text-white shadow-sm transition-colors"
          >
            <Building2 className="w-4 h-4" />
            <span>All Salons</span>
          </button>
        </div>
      </div>

      {/* Evaluation Banner Feedback */}
      {evaluationFeedback && (
        <div className="p-3.5 rounded-lg bg-pink-50 border border-pink-200 text-pink-900 text-sm flex items-center justify-between animate-fadeIn">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#B82E69] flex-shrink-0" />
            <span>{evaluationFeedback}</span>
          </div>
          <button onClick={() => setEvaluationFeedback(null)} className="text-pink-600 hover:text-pink-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 4 Rose Velvet KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-sm hover:border-pink-200 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Total Monitored Fleet</span>
            <div className="w-8 h-8 rounded-lg bg-pink-50 flex items-center justify-center text-[#B82E69]">
              <GitPullRequest className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900 tabular-nums">{totalSalons}</span>
            <span className="text-xs text-slate-500">contracts active</span>
          </div>
          <p className="text-xs text-slate-400 mt-1">100% tenant coverage tracked</p>
        </div>

        <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-sm hover:border-pink-200 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Active & Healthy</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 flex items-center justify-center text-emerald-600">
              <ShieldCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-emerald-700 tabular-nums">{activeSalons}</span>
            <span className="text-xs font-medium text-emerald-600">
              ({totalSalons > 0 ? Math.round((activeSalons / totalSalons) * 100) : 0}%)
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">Full SaaS entitlements active</p>
        </div>

        <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-sm hover:border-pink-200 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Grace & Due Risk</span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 flex items-center justify-center text-amber-600">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-amber-700 tabular-nums">{graceSalons}</span>
            <span className="text-xs font-medium text-amber-600 tabular-nums">
              ({formatPKR(totalRiskOutstandingPaisa)} at risk)
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">3-day grace period countdown</p>
        </div>

        <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-sm hover:border-pink-200 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Suspended / Holds</span>
            <div className="w-8 h-8 rounded-lg bg-rose-50 flex items-center justify-center text-rose-600">
              <PauseCircle className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-rose-700 tabular-nums">
              {suspendedSalons + cancelledSalons}
            </span>
            <span className="text-xs text-slate-500">
              ({suspendedSalons} suspended, {cancelledSalons} cancelled)
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">Access revoked / termination</p>
        </div>
      </div>

      {/* Policy Engine Rules Banner */}
      <div className="p-4 rounded-xl bg-gradient-to-r from-pink-50/70 via-purple-50/40 to-slate-50 border border-pink-100 flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-8 h-8 rounded-lg bg-[#B82E69]/10 text-[#B82E69] flex items-center justify-center flex-shrink-0 mt-0.5">
            <ShieldAlert className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-sm font-semibold text-slate-900">Standard Access Policy & Hold Rules</h4>
            <p className="text-xs text-slate-600 mt-0.5">
              Subscriptions enter <strong>Grace Period (3 days)</strong> upon unpaid period renewal. Automated job suspends tenant branch access when grace expires.
              Enabling <strong>Manual Protection Hold</strong> overrides automated suspension indefinitely for authorized enterprise accounts.
            </p>
          </div>
        </div>
        <div className="text-xs font-semibold text-[#B82E69] bg-white px-3 py-1.5 rounded-lg border border-pink-200 shadow-xs whitespace-nowrap self-end md:self-auto">
          Simulation Date: {formatDisplayDate(currentDate)}
        </div>
      </div>

      {/* Filters & Search Bar */}
      <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-sm space-y-3">
        <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          {/* Search */}
          <div className="relative flex-1 min-w-[240px]">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search salon name, slug, owner, phone, or subscription ID..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-sm rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#B82E69]/20 focus:border-[#B82E69] transition-all bg-slate-50/50"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs"
              >
                Clear
              </button>
            )}
          </div>

          {/* Quick Filters */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#B82E69]/20 focus:border-[#B82E69]"
            >
              <option value="ALL">All Lifecycle Statuses</option>
              <option value="ACTIVE">Active (Entitled)</option>
              <option value="GRACE">Grace Period</option>
              <option value="PAST_DUE">Past Due</option>
              <option value="SUSPENDED">Suspended (Access Revoked)</option>
              <option value="CANCELLED">Cancelled</option>
              <option value="TRIALING">Trialing</option>
              <option value="PENDING">Pending</option>
            </select>

            <select
              value={holdFilter}
              onChange={(e) => setHoldFilter(e.target.value as any)}
              className="px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#B82E69]/20 focus:border-[#B82E69]"
            >
              <option value="ALL">All Hold States</option>
              <option value="HOLD_ONLY">Manual Hold Only</option>
              <option value="NO_HOLD">Standard (No Hold)</option>
            </select>

            <label className="flex items-center gap-1.5 px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white text-slate-700 cursor-pointer select-none hover:bg-slate-50">
              <input
                type="checkbox"
                checked={urgencyOnly}
                onChange={(e) => setUrgencyOnly(e.target.checked)}
                className="w-4 h-4 text-[#B82E69] rounded focus:ring-[#B82E69]"
              />
              <span className="text-xs font-semibold text-rose-700">Needs Attention</span>
            </label>
          </div>
        </div>

        {/* Status count pills */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 text-xs">
          <span className="text-slate-400 font-medium">Quick Views:</span>
          <button
            onClick={() => { setStatusFilter('ALL'); setHoldFilter('ALL'); setUrgencyOnly(false); }}
            className={`px-2.5 py-1 rounded-full font-medium transition-colors ${
              statusFilter === 'ALL' && !urgencyOnly ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            All ({rows.length})
          </button>
          <button
            onClick={() => { setStatusFilter('ACTIVE'); setUrgencyOnly(false); }}
            className={`px-2.5 py-1 rounded-full font-medium transition-colors ${
              statusFilter === 'ACTIVE' ? 'bg-emerald-600 text-white' : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
            }`}
          >
            Active ({activeSalons})
          </button>
          <button
            onClick={() => { setStatusFilter('GRACE'); setUrgencyOnly(false); }}
            className={`px-2.5 py-1 rounded-full font-medium transition-colors ${
              statusFilter === 'GRACE' ? 'bg-amber-600 text-white' : 'bg-amber-50 text-amber-700 hover:bg-amber-100'
            }`}
          >
            In Grace ({graceSalons})
          </button>
          <button
            onClick={() => { setStatusFilter('SUSPENDED'); setUrgencyOnly(false); }}
            className={`px-2.5 py-1 rounded-full font-medium transition-colors ${
              statusFilter === 'SUSPENDED' ? 'bg-rose-600 text-white' : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
            }`}
          >
            Suspended ({suspendedSalons})
          </button>
          <button
            onClick={() => { setHoldFilter('HOLD_ONLY'); }}
            className={`px-2.5 py-1 rounded-full font-medium transition-colors ${
              holdFilter === 'HOLD_ONLY' ? 'bg-purple-600 text-white' : 'bg-purple-50 text-purple-700 hover:bg-purple-100'
            }`}
          >
            On Hold ({rows.filter((r) => r.subscription.manualHold).length})
          </button>
        </div>
      </div>

      {/* Main Table Container */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="responsive-table-container">
          <table className="platform-records">
            <thead>
              <tr>
                <th className="w-12 text-center">#</th>
                <th>Salon Client</th>
                <th>Contract Plan</th>
                <th>Billing Cycle</th>
                <th>Period End</th>
                <th>Lifecycle Status</th>
                <th>Grace / Countdown</th>
                <th>Protection Hold</th>
                <th className="text-right">Receivables</th>
                <th className="text-center w-36">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center">
                      <GitPullRequest className="w-8 h-8 text-slate-300 mb-2" />
                      <p className="font-medium text-slate-600">No client subscriptions match the selected criteria.</p>
                      <p className="text-xs text-slate-400 mt-1">Try resetting the search keywords or status filters.</p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredRows.map(({ subscription, tenant, planVersion, outstandingPaisa, daysUntilPeriodEnd, daysUntilGraceEnd, isUrgent }, idx) => {
                  if (!tenant) return null;

                  return (
                    <tr key={subscription.id} className={isUrgent ? 'bg-amber-50/20' : undefined}>
                      <td className="text-center text-xs text-slate-400 tabular-nums">{idx + 1}</td>
                      <td>
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-pink-50 text-[#B82E69] font-bold text-xs flex items-center justify-center flex-shrink-0">
                            {tenant.name.slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <div className="font-semibold text-slate-900 hover:text-[#B82E69] cursor-pointer flex items-center gap-1.5"
                                 onClick={() => navigate(`/tenants/${tenant.id}`)}>
                              <span>{tenant.name}</span>
                              <ExternalLink className="w-3 h-3 text-slate-400" />
                            </div>
                            <div className="text-xs text-slate-500 flex items-center gap-2">
                              <span>{tenant.owner?.city || 'Pakistan'}</span>
                              <span>•</span>
                              <span className="tabular-nums">{tenant.owner?.phone || 'No phone'}</span>
                            </div>
                          </div>
                        </div>
                      </td>

                      <td>
                        <div className="font-medium text-slate-800">
                          {subscription.planCode}
                          {planVersion && (
                            <span className="text-xs text-slate-500 ml-1">v{planVersion.versionNumber}</span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500">
                          {tenant.branches?.length || 1} branch{(tenant.branches?.length || 1) > 1 ? 'es' : ''}
                        </div>
                      </td>

                      <td>
                        <div className="text-xs font-semibold text-slate-700">
                          {subscription.billingCycle}
                        </div>
                        <div className="text-xs text-slate-500">
                          Anchor: {subscription.billingAnchorType}
                        </div>
                      </td>

                      <td>
                        <div className="text-xs font-medium text-slate-800 tabular-nums">
                          {formatDisplayDate(subscription.currentPeriodEnd)}
                        </div>
                        <div className={`text-xs tabular-nums ${daysUntilPeriodEnd < 0 ? 'text-rose-600 font-semibold' : daysUntilPeriodEnd <= 3 ? 'text-amber-600 font-semibold' : 'text-slate-500'}`}>
                          {daysUntilPeriodEnd < 0
                            ? `${Math.abs(daysUntilPeriodEnd)}d overdue`
                            : daysUntilPeriodEnd === 0
                            ? 'Expires today'
                            : `${daysUntilPeriodEnd}d remaining`}
                        </div>
                      </td>

                      <td>
                        <StatusBadge status={subscription.status} />
                      </td>

                      <td>
                        {subscription.status === 'GRACE' && subscription.graceUntil ? (
                          <div>
                            <div className="text-xs font-semibold text-amber-700 tabular-nums flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              <span>Until {formatDisplayDate(subscription.graceUntil)}</span>
                            </div>
                            <div className="text-xs text-amber-600 tabular-nums font-medium">
                              {daysUntilGraceEnd !== null
                                ? daysUntilGraceEnd < 0
                                  ? `${Math.abs(daysUntilGraceEnd)}d past grace`
                                  : daysUntilGraceEnd === 0
                                  ? 'Grace expires today'
                                  : `${daysUntilGraceEnd} day${daysUntilGraceEnd > 1 ? 's' : ''} left`
                                : 'Active Grace'}
                            </div>
                          </div>
                        ) : subscription.status === 'SUSPENDED' ? (
                          <span className="text-xs font-semibold text-rose-600 flex items-center gap-1">
                            <Lock className="w-3 h-3" /> Suspended
                          </span>
                        ) : subscription.status === 'CANCELLED' ? (
                          <span className="text-xs text-slate-400">Terminated</span>
                        ) : (
                          <span className="text-xs text-emerald-600 font-medium">Normal Standing</span>
                        )}
                      </td>

                      <td>
                        {subscription.manualHold ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-purple-100 text-purple-800">
                            <ShieldAlert className="w-3 h-3" />
                            <span>Hold Active</span>
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">None</span>
                        )}
                      </td>

                      <td className="text-right">
                        <div className={`text-xs font-semibold tabular-nums ${outstandingPaisa > 0 ? 'text-rose-600' : 'text-slate-700'}`}>
                          {formatPKR(outstandingPaisa)}
                        </div>
                        {outstandingPaisa > 0 && (
                          <span className="text-[10px] text-rose-500 font-medium">Unpaid Dues</span>
                        )}
                      </td>

                      <td>
                        <div className="flex items-center justify-center gap-1">
                          <button
                            onClick={() => handleOpenLifecycleModal(subscription, 'GRANT_GRACE')}
                            className="p-1.5 rounded-md hover:bg-pink-50 text-slate-600 hover:text-[#B82E69] transition-colors"
                            title="Manage Lifecycle / Grant Grace"
                          >
                            <Sliders className="w-4 h-4" />
                          </button>
                          {subscription.status === 'SUSPENDED' ? (
                            <button
                              onClick={() => handleOpenLifecycleModal(subscription, 'REACTIVATE')}
                              className="p-1.5 rounded-md hover:bg-emerald-50 text-slate-600 hover:text-emerald-600 transition-colors"
                              title="Reactivate Subscription"
                            >
                              <PlayCircle className="w-4 h-4" />
                            </button>
                          ) : (
                            <button
                              onClick={() => handleOpenLifecycleModal(subscription, 'SUSPEND')}
                              className="p-1.5 rounded-md hover:bg-rose-50 text-slate-600 hover:text-rose-600 transition-colors"
                              title="Suspend Subscription"
                            >
                              <PauseCircle className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            onClick={() => handleOpenLifecycleModal(subscription, 'TOGGLE_HOLD')}
                            className="p-1.5 rounded-md hover:bg-purple-50 text-slate-600 hover:text-purple-600 transition-colors"
                            title="Toggle Protection Hold"
                          >
                            {subscription.manualHold ? (
                              <Unlock className="w-4 h-4 text-purple-600" />
                            ) : (
                              <Lock className="w-4 h-4 text-slate-400" />
                            )}
                          </button>
                          <button
                            onClick={() => setAuditDrawerTenant(tenant)}
                            className="p-1.5 rounded-md hover:bg-slate-100 text-slate-600 hover:text-slate-900 transition-colors"
                            title="View Forensic Audit Trail"
                          >
                            <History className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Table Footer */}
        <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500 gap-2">
          <div>
            Showing <span className="font-semibold text-slate-700 tabular-nums">{filteredRows.length}</span> of{' '}
            <span className="font-semibold text-slate-700 tabular-nums">{rows.length}</span> total monitored contracts
          </div>
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-emerald-500"></span> Active
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-amber-500"></span> Grace
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-rose-500"></span> Suspended
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-purple-500"></span> Protection Hold
            </span>
          </div>
        </div>
      </div>

      {/* Forensic Audit History Modal / Drawer */}
      {auditDrawerTenant && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-pink-100 text-[#B82E69] flex items-center justify-center font-bold text-sm">
                  <History className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Forensic Audit Trail — {auditDrawerTenant.name}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Immutable event log of status updates, grace period extensions, and access transitions.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setAuditDrawerTenant(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-4 flex-1">
              {tenantAuditEvents.length === 0 ? (
                <div className="py-12 text-center text-slate-400">
                  <FileText className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="font-medium text-slate-600">No recorded audit events for this salon.</p>
                  <p className="text-xs text-slate-400 mt-1">Actions performed on this tenant will be recorded here.</p>
                </div>
              ) : (
                <div className="relative pl-6 space-y-6 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
                  {tenantAuditEvents.map((ev: PlatformAuditEvent) => (
                    <div key={ev.id} className="relative group">
                      <div className="absolute -left-[27px] top-1 w-3 h-3 rounded-full bg-[#B82E69] border-2 border-white shadow-xs"></div>
                      <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-white hover:border-pink-200 transition-all space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-900">{ev.action}</span>
                          <span className="text-slate-400 tabular-nums">{formatDisplayDate(ev.timestamp.split('T')[0])}</span>
                        </div>
                        <div className="text-xs text-slate-600">
                          Actor: <span className="font-medium text-slate-800">{ev.actorName}</span> ({ev.actorRole})
                        </div>
                        {ev.details?.reason ? (
                          <div className="text-xs text-slate-700 bg-white p-2 rounded border border-slate-100 font-normal">
                            Reason: &quot;{String(ev.details.reason)}&quot;
                          </div>
                        ) : null}
                        {ev.details && Object.keys(ev.details).length > 0 && (
                          <div className="text-[11px] text-slate-500 font-mono bg-slate-100/70 p-2 rounded overflow-x-auto">
                            {JSON.stringify(ev.details, null, 2)}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                onClick={() => setAuditDrawerTenant(null)}
                className="px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-colors"
              >
                Close Audit View
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Subscription Lifecycle Modal */}
      <SubscriptionLifecycleModal
        subscription={selectedSubscription}
        initialAction={initialLifecycleAction}
        isOpen={lifecycleModalOpen}
        onClose={() => {
          setLifecycleModalOpen(false);
          setSelectedSubscription(null);
        }}
        onSuccess={() => {
          setLifecycleModalOpen(false);
          setSelectedSubscription(null);
        }}
      />
    </div>
  );
};
