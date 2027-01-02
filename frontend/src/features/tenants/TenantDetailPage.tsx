/**
 * SalonSys SaaS Platform Portal — Salon Client Profile & Financial Overview
 * 
 * Deep client profile route (/tenants/:tenantId) providing complete tenant
 * visibility across commercial terms, 20-feature contract entitlements, branches,
 * scoped invoices, payments, and forensic audit trail.
 */

import React, { useState, useMemo } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { usePlatformStore } from '../../store/PlatformStore';
import { tenantsApi, plansApi, type PageEntitlementRegistryEntry } from '../../api/domain';
import {
  selectTenantFinancialSummary,
  selectTenantInvoices,
  selectTenantPayments,
  selectTenantContractedPlanVersion,
  selectTenantContractedFeatures,
  getTenantContractVersionDiagnostic,
  getEffectiveSubscriptionForTenant,
  getTenantEffectiveLifecycleStatus,
} from '../../domain/selectors';
import { formatPKR } from '../../domain/calculations/money';
import { formatDisplayDate, calculateDaysRemaining } from '../../domain/calculations/dates';
import { ALL_FEATURE_MODULES, FEATURE_CATEGORIES } from '../../domain/constants/featureModules';
import { resolveEffectivePageKeys } from '../../domain/constants/legacyPageExpansion';
import { SubscriptionLifecycleActionType, Invoice } from '../../domain/types';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { SubscriptionLifecycleModal } from '../subscriptions/components/SubscriptionLifecycleModal';
import { PlanChangeModal } from '../subscriptions/components/PlanChangeModal';
import { ChangeSubscriptionPriceModal } from '../subscriptions/components/ChangeSubscriptionPriceModal';
import { SubscriptionPriceHistoryCard } from '../subscriptions/components/SubscriptionPriceHistoryCard';
import { ReceivePaymentModal } from '../billing/components/ReceivePaymentModal';
import { InvoiceDetailDrawer } from '../billing/components/InvoiceDetailDrawer';
import {
  ArrowLeft,
  Building2,
  Calendar,
  CreditCard,
  Layers,
  MapPin,
  Phone,
  Mail,
  User,
  ShieldCheck,
  CheckCircle2,
  Lock,
  Unlock,
  AlertTriangle,
  Receipt,
  History,
  Store,
  DollarSign,
  TrendingUp,
  FileText,
  Clock,
  Sparkles,
  ExternalLink,
  PauseCircle,
  PlayCircle,
  XCircle,
  RefreshCw,
  Sliders,
  Plus,
  BookOpen,
  ChevronRight,
  Tag,
  Copy,
} from 'lucide-react';

export const TenantDetailPage: React.FC = () => {
  const { tenantId } = useParams<{ tenantId: string }>();
  const navigate = useNavigate();
  const { state } = usePlatformStore();
  const [backendTenant, setBackendTenant] = useState<unknown>(null);
  const [pageRegistry, setPageRegistry] = useState<PageEntitlementRegistryEntry[]>([]);
  React.useEffect(() => {
    if (!tenantId) return;
    tenantsApi.get(tenantId).then(setBackendTenant).catch(() => {});
  }, [tenantId]);
  React.useEffect(() => {
    plansApi.getPageEntitlementsCatalog().then(({ entries }) => setPageRegistry(entries || [])).catch(() => setPageRegistry([]));
  }, []);
  void backendTenant;
  const currentDate = state.simulationSettings?.currentDate || '2026-11-02';

  // Active Tab State
  const [activeTab, setActiveTab] = useState<
    'overview' | 'contract' | 'branches' | 'invoices' | 'payments' | 'activity'
  >('overview');

  // Subscription Lifecycle Modal State
  const [isLifecycleModalOpen, setIsLifecycleModalOpen] = useState(false);
  const [lifecycleAction, setLifecycleAction] = useState<SubscriptionLifecycleActionType>('GRANT_GRACE');
  const [isPlanChangeModalOpen, setIsPlanChangeModalOpen] = useState(false);
  const [isPriceModalOpen, setIsPriceModalOpen] = useState(false);
  const [isReceivePaymentModalOpen, setIsReceivePaymentModalOpen] = useState(false);
  const [selectedInvoiceForDetail, setSelectedInvoiceForDetail] = useState<Invoice | null>(null);
  const [activation, setActivation] = useState<{ url: string; expiresAt: string } | null>(null);
  const [activationBusy, setActivationBusy] = useState(false);
  const [activationError, setActivationError] = useState<string | null>(null);
  const canIssueActivation = ['SUPER_ADMIN', 'ADMIN'].includes(String((state.currentPortalUser as any)?.role || ''));
  const canChangePlan = String((state.currentPortalUser as any)?.role || '') === 'SUPER_ADMIN';
  const generateActivation = async () => {
    if (!tenantId) return;
    setActivationBusy(true); setActivationError(null);
    try {
      const result = await tenantsApi.generateOwnerActivation(tenantId);
      const slug = tenant?.slug?.trim().toLowerCase();
      if (!slug || !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(slug)) throw new Error('Tenant has no valid canonical slug.');
      const baseDomain = (import.meta.env.VITE_TENANT_BASE_DOMAIN || 'isywarecloud.com').trim().toLowerCase().replace(/\.$/, '');
      if (!/^[a-z0-9.-]+$/.test(baseDomain) || baseDomain.includes('..')) throw new Error('Operational tenant base domain is invalid.');
      const operationalAppUrl = (import.meta.env.VITE_OPERATIONAL_APP_URL || `https://${baseDomain}`).replace(/\/$/, '');
      const parsedBase = new URL(operationalAppUrl);
      if (parsedBase.protocol !== 'https:' && import.meta.env.PROD) throw new Error('Operational activation URLs must use HTTPS in production.');
      if (parsedBase.username || parsedBase.password || parsedBase.search || parsedBase.hash) throw new Error('Operational activation base URL is invalid.');
      const activationUrl = new URL(result.activationPath, `${parsedBase.origin}/`);
      activationUrl.hostname = `${slug}.${baseDomain}`;
      setActivation({ url: activationUrl.toString(), expiresAt: result.expiresAt });
    } catch (error) { setActivationError(error instanceof Error ? error.message : 'Activation link could not be generated.'); }
    finally { setActivationBusy(false); }
  };

  const handleOpenLifecycle = (action: SubscriptionLifecycleActionType) => {
    setLifecycleAction(action);
    setIsLifecycleModalOpen(true);
  };

  // Find Tenant
  const tenant = useMemo(() => {
    return (state.tenants || []).find((t) => t.id === tenantId);
  }, [state.tenants, tenantId]);

  // If Tenant Not Found
  if (!tenant) {
    return (
      <div className="space-y-6 pb-12">
        <button
          onClick={() => navigate('/tenants')}
          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 hover:text-[#9D2558] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to All Salons Directory</span>
        </button>

        <div className="p-12 text-center rounded-2xl bg-white/75 backdrop-blur-2xl backdrop-saturate-150 border border-white/90 shadow-2xs space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto border border-rose-100">
            <AlertTriangle className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-slate-900">Salon Client Record Not Found</h2>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              No salon account exists with identifier <code className="font-mono text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded">{tenantId}</code>. It may have been removed or the link is invalid.
            </p>
          </div>
          <button
            onClick={() => navigate('/tenants')}
            className="px-4 py-2 rounded-xl bg-linear-to-r from-[#9D2558] to-[#750D35] hover:from-[#851C47] text-white font-semibold text-xs shadow-md transition-all cursor-pointer"
          >
            Return to Directory
          </button>
        </div>
      </div>
    );
  }

  // Tenant Financial & Contract Selectors
  const financialSummary = selectTenantFinancialSummary(state, tenant.id, currentDate);
  const tenantInvoices = selectTenantInvoices(state, tenant.id);
  const tenantPayments = selectTenantPayments(state, tenant.id);
  const contractedVersion = selectTenantContractedPlanVersion(state, tenant.id);
  const contractedFeatures = selectTenantContractedFeatures(state, tenant.id);
  const contractedPageKeys = useMemo(() => resolveEffectivePageKeys(
    contractedVersion?.entitlementMode ?? 'LEGACY_MODULES',
    contractedVersion?.pageEntitlementKeys,
    contractedFeatures,
    pageRegistry,
  ), [contractedVersion?.entitlementMode, contractedVersion?.pageEntitlementKeys, contractedFeatures, pageRegistry]);
  const contractedPageKeySet = useMemo(() => new Set(contractedPageKeys), [contractedPageKeys]);
  const includedPageCount = pageRegistry.filter((entry) => contractedPageKeySet.has(entry.key)).length;
  const contractDiagnostic = getTenantContractVersionDiagnostic(state, tenant.id);
  const effectiveSub = getEffectiveSubscriptionForTenant(state, tenant.id, currentDate);
  const effectiveStatus = getTenantEffectiveLifecycleStatus(state, tenant.id, currentDate);

  const daysRemaining = effectiveSub
    ? calculateDaysRemaining(effectiveSub.currentPeriodEnd, currentDate)
    : null;

  // Filtered Audit Events strictly through relational entity identifiers (no loose name matching)
  const tenantAuditEvents = useMemo(() => {
    const tenantInvoiceIds = new Set(tenantInvoices.map((i) => i.id));
    const tenantPaymentIds = new Set(tenantPayments.map((p) => p.id));
    const tenantSubIds = new Set((state.subscriptions || []).filter((s) => s.tenantId === tenant.id).map((s) => s.id));
    const tenantBranchIds = new Set((tenant.branches || []).map((b) => b.id));
    const tenantProofIds = new Set((state.paymentProofs || []).filter((p) => p.tenantId === tenant.id).map((p) => p.id));

    return (state.auditEvents || []).filter((e) => {
      if (e.entityId === tenant.id) return true;
      if (e.details && (e.details as any).tenantId === tenant.id) return true;
      if (tenantInvoiceIds.has(e.entityId)) return true;
      if (tenantPaymentIds.has(e.entityId)) return true;
      if (tenantSubIds.has(e.entityId)) return true;
      if (tenantBranchIds.has(e.entityId)) return true;
      if (tenantProofIds.has(e.entityId)) return true;
      return false;
    });
  }, [state.auditEvents, state.subscriptions, state.paymentProofs, tenant, tenantInvoices, tenantPayments]);

  // Customer Advance Record
  const customerAdvance = state.customerAdvances?.[tenant.id];

  return (
    <div className="w-full min-w-0 space-y-6 pb-12">
      {/* Navigation Breadcrumb */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 min-w-0">
        <button
          onClick={() => navigate('/tenants')}
          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 hover:text-[#9D2558] transition-colors cursor-pointer group shrink-0"
        >
          <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" />
          <span>Back to All Salons Directory</span>
        </button>

        <div className="flex items-center gap-2 text-xs text-slate-500 shrink-0">
          <Calendar className="w-3.5 h-3.5 text-[#9D2558]" />
          <span>Simulation Date: <strong className="font-mono text-slate-900">{currentDate}</strong></span>
        </div>
      </div>

      {/* Profile Header Banner */}
      <div className="p-6 rounded-2xl bg-white/75 backdrop-blur-2xl backdrop-saturate-150 border border-white/90 shadow-2xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 rounded-2xl bg-linear-to-br from-[#9D2558] to-[#550C2C] text-white flex items-center justify-center font-bold text-xl shadow-md shrink-0">
              {tenant.name.slice(0, 2).toUpperCase()}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                  {tenant.name}
                </h1>
                <span className="text-xs font-mono text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                  /{tenant.slug}
                </span>
                <StatusBadge status={effectiveStatus} size="sm" />
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 mt-2">
                <div className="flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-slate-400" />
                  <span className="font-semibold text-slate-700">{tenant.owner?.name || 'Owner'}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-slate-400" />
                  <span>{tenant.owner?.phone || '—'}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-slate-400" />
                  <span>{tenant.owner?.email || '—'}</span>
                </div>
                {tenant.owner?.city && (
                  <div className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    <span>{tenant.owner.city}</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Quick Plan & Version Pill */}
          <div className="flex flex-wrap items-center gap-2 md:self-start">
            <div className="px-3 py-1.5 rounded-xl bg-slate-100/90 border border-slate-200/80 text-xs">
              <span className="text-[10px] text-slate-400 uppercase font-semibold block">Plan Tier</span>
              <span className="font-bold text-slate-900">{tenant.contractPlanCode}</span>
              <span className="text-slate-500 ml-1 font-mono text-[11px]">
                v{contractedVersion?.versionNumber || 1}.0
              </span>
            </div>

            <div className="px-3 py-1.5 rounded-xl bg-slate-100/90 border border-slate-200/80 text-xs">
              <span className="text-[10px] text-slate-400 uppercase font-semibold block">Monthly Fee</span>
              <span className="font-bold text-[#9D2558] tabular-nums">
                {formatPKR(effectiveSub?.contractMonthlyPaisa || tenant.contractMonthlyPaisa)}
              </span>
            </div>

            <div className="px-3 py-1.5 rounded-xl bg-slate-100/90 border border-slate-200/80 text-xs">
              <span className="text-[10px] text-slate-400 uppercase font-semibold block">Locations</span>
              <span className="font-bold text-slate-900 tabular-nums">
                {tenant.branchesCount || tenant.branches.length} Branches
              </span>
            </div>

            {effectiveSub && (
              <>
                <button
                  onClick={() => handleOpenLifecycle('GRANT_GRACE')}
                  className="px-3 py-1.5 rounded-xl bg-linear-to-r from-[#9D2558] to-[#750D35] hover:from-[#851C47] hover:to-[#600A2B] text-white text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-all cursor-pointer"
                  title="Manage subscription lifecycle and access controls"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Lifecycle</span>
                </button>
                {canChangePlan && <button
                  onClick={() => setIsPlanChangeModalOpen(true)}
                  disabled={effectiveSub.status === 'CANCELLED'}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  title="Upgrade or Downgrade Subscription Plan"
                >
                  <Layers className="w-3.5 h-3.5 text-[#9D2558]" />
                  <span>Change Plan</span>
                </button>}
              </>
            )}
          </div>
        </div>
      </div>

      {/* 4 Financial KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Total Invoiced */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white/75 backdrop-blur-2xl backdrop-saturate-150 border border-white/90 shadow-2xs space-y-1 min-w-0">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase tracking-wider">
            <span className="truncate">Total Invoiced</span>
            <Receipt className="w-4 h-4 text-slate-400 shrink-0 ml-1" />
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono text-slate-900 tabular-nums tracking-tight truncate">
            {formatPKR(financialSummary.totalInvoicedPaisa)}
          </div>
          <div className="text-[11px] text-slate-500 truncate">
            {financialSummary.totalInvoicesCount} invoices issued to date
          </div>
        </div>

        {/* Cleared Collections */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white/75 backdrop-blur-2xl backdrop-saturate-150 border border-white/90 shadow-2xs space-y-1 min-w-0">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase tracking-wider">
            <span className="truncate">Settled Collections</span>
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 ml-1" />
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono text-emerald-700 tabular-nums tracking-tight truncate">
            {formatPKR(financialSummary.totalCollectedPaisa)}
          </div>
          <div className="text-[11px] text-slate-500 truncate">
            Cash &amp; bank cleared payments
          </div>
        </div>

        {/* Outstanding Receivables */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white/75 backdrop-blur-2xl backdrop-saturate-150 border border-white/90 shadow-2xs space-y-1 min-w-0">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase tracking-wider">
            <span className="truncate">Outstanding Balance</span>
            <CreditCard className="w-4 h-4 text-rose-500 shrink-0 ml-1" />
          </div>
          <div
            className={`text-xl sm:text-2xl font-bold font-mono tabular-nums tracking-tight truncate ${
              financialSummary.outstandingReceivablesPaisa > 0 ? 'text-rose-600' : 'text-slate-900'
            }`}
          >
            {formatPKR(financialSummary.outstandingReceivablesPaisa)}
          </div>
          <div className="text-[11px] text-slate-500 truncate">
            {financialSummary.overdueReceivablesPaisa > 0 ? (
              <span className="text-rose-600 font-semibold truncate">
                Overdue: {formatPKR(financialSummary.overdueReceivablesPaisa)}
              </span>
            ) : (
              <span>All invoices up to date</span>
            )}
          </div>
        </div>

        {/* Customer Advance Khata */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white/75 backdrop-blur-2xl backdrop-saturate-150 border border-white/90 shadow-2xs space-y-1 min-w-0">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase tracking-wider">
            <span className="truncate">Customer Advance (Khata)</span>
            <DollarSign className="w-4 h-4 text-[#9D2558] shrink-0 ml-1" />
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono text-slate-900 tabular-nums tracking-tight truncate">
            {formatPKR(financialSummary.unappliedAdvancePaisa)}
          </div>
          <div className="text-[11px] text-slate-500 truncate">
            Unapplied liability balance
          </div>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200/80 pb-2">
        <button
          onClick={() => setActiveTab('overview')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${activeTab === 'overview'
              ? 'bg-[#9D2558] text-white shadow-sm'
              : 'bg-white/60 hover:bg-white text-slate-600 border border-slate-200/80'
            }`}
        >
          <Building2 className="w-3.5 h-3.5" />
          <span>Overview</span>
        </button>

        <button
          onClick={() => setActiveTab('contract')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${activeTab === 'contract'
              ? 'bg-[#9D2558] text-white shadow-sm'
              : 'bg-white/60 hover:bg-white text-slate-600 border border-slate-200/80'
            }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Subscription & Contract</span>
          <span className="px-1.5 py-0.2 rounded-md bg-white/20 text-[10px] font-mono">
            {pageRegistry.length ? `${includedPageCount}/${pageRegistry.length}` : '—'}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('branches')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${activeTab === 'branches'
              ? 'bg-[#9D2558] text-white shadow-sm'
              : 'bg-white/60 hover:bg-white text-slate-600 border border-slate-200/80'
            }`}
        >
          <Store className="w-3.5 h-3.5" />
          <span>Branches ({tenant.branchesCount || tenant.branches.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('invoices')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${activeTab === 'invoices'
              ? 'bg-[#9D2558] text-white shadow-sm'
              : 'bg-white/60 hover:bg-white text-slate-600 border border-slate-200/80'
            }`}
        >
          <Receipt className="w-3.5 h-3.5" />
          <span>Invoices ({tenantInvoices.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('payments')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${activeTab === 'payments'
              ? 'bg-[#9D2558] text-white shadow-sm'
              : 'bg-white/60 hover:bg-white text-slate-600 border border-slate-200/80'
            }`}
        >
          <CreditCard className="w-3.5 h-3.5" />
          <span>Payments & Advances</span>
        </button>

        <button
          onClick={() => setActiveTab('activity')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${activeTab === 'activity'
              ? 'bg-[#9D2558] text-white shadow-sm'
              : 'bg-white/60 hover:bg-white text-slate-600 border border-slate-200/80'
            }`}
        >
          <History className="w-3.5 h-3.5" />
          <span>Activity & Audit ({tenantAuditEvents.length})</span>
        </button>
      </div>

      {/* ==================================================================== */}
      {/* TAB 1: OVERVIEW */}
      {/* ==================================================================== */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Company Details */}
          <div className="p-5 rounded-2xl bg-white/75 backdrop-blur-2xl backdrop-saturate-150 border border-white/90 shadow-2xs space-y-4">
            <div className="flex items-center gap-2 text-slate-900 font-bold text-sm border-b border-slate-100 pb-3">
              <Building2 className="w-4 h-4 text-[#9D2558]" />
              <span>Salon Entity & Profile</span>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs">
              <div>
                <span className="text-slate-400 block font-medium">Salon Legal Name</span>
                <span className="font-semibold text-slate-900">{tenant.name}</span>
              </div>
              <div>
                <span className="text-slate-400 block font-medium">Domain Slug</span>
                <span className="font-mono font-semibold text-slate-900">/{tenant.slug}</span>
              </div>
              <div>
                <span className="text-slate-400 block font-medium">Registration Date</span>
                <span className="font-medium text-slate-800">
                  {formatDisplayDate(tenant.createdAt)}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block font-medium">Operating Status</span>
                <div className="mt-1">
                  <StatusBadge status={effectiveStatus} size="sm" />
                </div>
              </div>
              <div>
                <span className="text-slate-400 block font-medium">Total Branches</span>
                <span className="font-bold text-slate-900">
                  {tenant.branchesCount || tenant.branches.length} Location(s)
                </span>
              </div>
              <div>
                <span className="text-slate-400 block font-medium">Primary Currency</span>
                <span className="font-mono font-semibold text-slate-900">PKR (Rs)</span>
              </div>
            </div>
            {canIssueActivation && <div className="pt-2 border-t border-slate-100"><button type="button" onClick={generateActivation} disabled={activationBusy} className="inline-flex items-center gap-2 rounded-lg bg-[#9D2558] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{activationBusy ? 'Generating…' : 'Generate Activation Link'}</button>{activationError && <p className="mt-2 text-xs text-rose-600">{activationError}</p>}</div>}
          </div>

          {activation && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"><div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl space-y-4"><h2 className="text-lg font-bold text-slate-900">Owner Activation Link</h2><p className="text-sm text-slate-600">Manual local handoff only. This link expires {new Date(activation.expiresAt).toLocaleString()} and can be used once.</p><div className="rounded-lg bg-slate-50 border p-3 text-xs break-all select-all">{activation.url}</div><div className="flex justify-end gap-2"><button type="button" onClick={() => navigator.clipboard.writeText(activation.url)} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold"><Copy className="w-4 h-4"/>Copy Activation Link</button><button type="button" onClick={() => setActivation(null)} className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white">Close</button></div></div></div>}

          {/* Primary Owner Information */}
          <div className="p-5 rounded-2xl bg-white/75 backdrop-blur-2xl backdrop-saturate-150 border border-white/90 shadow-2xs space-y-4">
            <div className="flex items-center gap-2 text-slate-900 font-bold text-sm border-b border-slate-100 pb-3">
              <User className="w-4 h-4 text-[#9D2558]" />
              <span>Owner & Master Administrator</span>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs">
              <div>
                <span className="text-slate-400 block font-medium">Owner Full Name</span>
                <span className="font-semibold text-slate-900">{tenant.owner?.name || '—'}</span>
              </div>
              <div>
                <span className="text-slate-400 block font-medium">Phone Number</span>
                <span className="font-mono font-semibold text-slate-900">{tenant.owner?.phone || '—'}</span>
              </div>
              <div>
                <span className="text-slate-400 block font-medium">Email Address</span>
                <span className="font-medium text-slate-800">{tenant.owner?.email || '—'}</span>
              </div>
              <div>
                <span className="text-slate-400 block font-medium">City & Region</span>
                <span className="font-medium text-slate-800">{tenant.owner?.city || 'Pakistan'}</span>
              </div>
              {(tenant.owner as any)?.cnic && (
                <div>
                  <span className="text-slate-400 block font-medium">National CNIC</span>
                  <span className="font-mono font-semibold text-slate-900">{(tenant.owner as any).cnic}</span>
                </div>
              )}
            </div>
          </div>

          {/* Current Subscription Snapshot */}
          <div className="p-5 rounded-2xl bg-white/75 backdrop-blur-2xl backdrop-saturate-150 border border-white/90 shadow-2xs space-y-4">
            <div className="flex items-center gap-2 text-slate-900 font-bold text-sm border-b border-slate-100 pb-3">
              <Sparkles className="w-4 h-4 text-[#9D2558]" />
              <span>Subscription Health Snapshot</span>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs">
              <div>
                <span className="text-slate-400 block font-medium">Contracted Tier</span>
                <div className="font-bold text-slate-900 flex items-center gap-1.5 mt-0.5">
                  <span>{tenant.contractPlanCode}</span>
                  <span className="text-[10px] font-mono text-slate-500 bg-slate-100 px-1 rounded">
                    v{contractedVersion?.versionNumber || 1}.0
                  </span>
                </div>
              </div>
              <div>
                <span className="text-slate-400 block font-medium">Agreed Monthly Fee</span>
                <span className="font-bold text-[#9D2558] tabular-nums text-sm">
                  {formatPKR(effectiveSub?.contractMonthlyPaisa || tenant.contractMonthlyPaisa)}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block font-medium">Billing Cycle</span>
                <span className="font-semibold text-slate-800 uppercase">
                  {effectiveSub?.billingCycle || 'MONTHLY'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block font-medium">Next Renewal Date</span>
                <span className="font-medium text-slate-900 tabular-nums">
                  {effectiveSub ? formatDisplayDate(effectiveSub.currentPeriodEnd) : '—'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block font-medium">Days to Renewal</span>
                <span
                  className={`font-bold tabular-nums ${daysRemaining !== null && daysRemaining < 0
                      ? 'text-rose-600'
                      : daysRemaining !== null && daysRemaining <= 7
                        ? 'text-amber-600'
                        : 'text-slate-700'
                    }`}
                >
                  {daysRemaining !== null ? `${daysRemaining} days` : '—'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block font-medium">Grace Policy</span>
                <span className="text-slate-700 font-medium">3-Day Standard Grace</span>
              </div>
            </div>
          </div>

          {/* Quick Ledger Summary */}
          <div className="p-5 rounded-2xl bg-white/75 backdrop-blur-2xl backdrop-saturate-150 border border-white/90 shadow-2xs space-y-4">
            <div className="flex items-center gap-2 text-slate-900 font-bold text-sm border-b border-slate-100 pb-3">
              <CreditCard className="w-4 h-4 text-[#9D2558]" />
              <span>Accounts Receivable & Ledger</span>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs">
              <div>
                <span className="text-slate-400 block font-medium">Total Billed</span>
                <span className="font-bold text-slate-900 tabular-nums">
                  {formatPKR(financialSummary.totalInvoicedPaisa)}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block font-medium">Settled Collections</span>
                <span className="font-bold text-emerald-700 tabular-nums">
                  {formatPKR(financialSummary.totalCollectedPaisa)}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block font-medium">Open Receivables</span>
                <span
                  className={`font-bold tabular-nums ${financialSummary.outstandingReceivablesPaisa > 0 ? 'text-rose-600' : 'text-slate-900'
                    }`}
                >
                  {formatPKR(financialSummary.outstandingReceivablesPaisa)}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block font-medium">Available Advance</span>
                <span className="font-bold text-slate-900 tabular-nums">
                  {formatPKR(financialSummary.unappliedAdvancePaisa)}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block font-medium">Invoices Settled</span>
                <span className="font-semibold text-slate-800 tabular-nums">
                  {financialSummary.paidInvoicesCount} of {financialSummary.totalInvoicesCount} Paid
                </span>
              </div>
              <div>
                <span className="text-slate-400 block font-medium">Open Invoices</span>
                <span className="font-semibold text-slate-800 tabular-nums">
                  {financialSummary.openInvoicesCount} Pending / Overdue
                </span>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
              <Link
                to={`/finance/client-ledgers?tenantId=${tenant.id}`}
                className="text-xs font-bold text-[#9D2558] hover:text-[#801D48] flex items-center gap-1.5 transition-colors"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Open Full Client Ledger (Khata)</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 2: SUBSCRIPTION & CONTRACT (20 FEATURES) */}
      {/* ==================================================================== */}
      {activeTab === 'contract' && (
        <div className="space-y-6">
          {/* Contract Version Diagnostic Banner */}
          {contractDiagnostic.status === 'RESOLVED' ? (
            <div className="p-4 rounded-2xl bg-emerald-50/90 border border-emerald-200/90 shadow-2xs flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-bold text-emerald-900">
                    Contract Version Snapshot Resolved (v{contractedVersion?.versionNumber || 1}.0)
                  </h4>
                  <p className="text-emerald-700 text-[11px]">
                    This salon is locked to historical version snapshot ID{' '}
                    <code className="font-mono text-emerald-900 font-semibold">
                      {tenant.contractPlanVersionId || 'default'}
                    </code>
                    . Commercial pricing and feature access are protected from catalogue changes.
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-md bg-emerald-100 text-emerald-800 font-bold uppercase text-[10px] tracking-wider shrink-0">
                Inviolable Terms
              </span>
            </div>
          ) : (
            <div className="p-4 rounded-2xl bg-rose-50/90 border border-rose-200/90 shadow-2xs flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-rose-600 text-white flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-bold text-rose-900">
                    Unresolvable Contract Version Detected
                  </h4>
                  <p className="text-rose-700 text-[11px]">
                    {contractDiagnostic.error || 'The contracted plan version ID could not be matched.'}
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-md bg-rose-100 text-rose-800 font-bold uppercase text-[10px] tracking-wider shrink-0">
                Action Required
              </span>
            </div>
          )}

          {/* Scheduled Plan Change Banner */}
          {effectiveSub?.scheduledPlanCode && (
            <div className="p-4 rounded-2xl bg-amber-50/90 border border-amber-200/90 shadow-2xs flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-amber-500 text-white flex items-center justify-center shrink-0">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-bold text-amber-900">
                    Scheduled Plan Change Pending: {effectiveSub.scheduledPlanCode}
                  </h4>
                  <p className="text-amber-700 text-[11px]">
                    This salon is scheduled to transition to the {effectiveSub.scheduledPlanCode} plan on the upcoming renewal date ({formatDisplayDate(effectiveSub.scheduledEffectiveDate || effectiveSub.currentPeriodEnd)}).
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsPlanChangeModalOpen(true)}
                className="px-3 py-1.5 rounded-xl bg-white border border-amber-300 text-amber-800 font-bold text-xs hover:bg-amber-100 transition-all cursor-pointer shrink-0"
              >
                Manage Change
              </button>
            </div>
          )}

          {/* Subscription Lifecycle & Access Controls Card */}
          {effectiveSub && (
            <div className="p-5 rounded-2xl bg-white/75 backdrop-blur-2xl backdrop-saturate-150 border border-white/90 shadow-2xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-[#9D2558]/10 text-[#9D2558] flex items-center justify-center shrink-0">
                    <RefreshCw className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Subscription Lifecycle & Access Controls
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Manage tenant status, grace windows, manual protection holds, and service access.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <StatusBadge status={effectiveStatus} size="sm" />
                  {effectiveSub.manualHold && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                      Hold Active
                    </span>
                  )}
                </div>
              </div>

              {/* Status details grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                <div>
                  <span className="text-slate-400 block font-medium">Coverage Period</span>
                  <span className="font-semibold text-slate-800 tabular-nums">
                    {formatDisplayDate(effectiveSub.currentPeriodStart)} – {formatDisplayDate(effectiveSub.currentPeriodEnd)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block font-medium">Renewal Deadline</span>
                  <span className="font-bold text-slate-900 tabular-nums">
                    {formatDisplayDate(effectiveSub.currentPeriodEnd)} ({daysRemaining !== null ? `${daysRemaining}d` : '—'})
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block font-medium">Grace Until</span>
                  <span className="font-semibold text-slate-800 tabular-nums">
                    {effectiveSub.graceUntil ? formatDisplayDate(effectiveSub.graceUntil) : 'None'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block font-medium">Auto-Suspend Protection</span>
                  <span className={`font-semibold ${effectiveSub.manualHold ? 'text-amber-700' : 'text-slate-600'}`}>
                    {effectiveSub.manualHold ? 'Manual Hold Active' : 'Standard Rules'}
                  </span>
                </div>
              </div>

              {/* Suspension / Cancellation Reasons if present */}
              {(effectiveSub.suspensionReason || effectiveSub.cancellationReason || effectiveSub.manualOverrideReason) && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-xs space-y-1">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                    Recorded Lifecycle Reason / Audit Note
                  </span>
                  <p className="text-slate-800 italic">
                    "{effectiveSub.suspensionReason || effectiveSub.cancellationReason || effectiveSub.manualOverrideReason}"
                  </p>
                  {effectiveSub.suspendedAt && (
                    <span className="text-[10px] text-slate-400 block">
                      Suspended on: {formatDisplayDate(effectiveSub.suspendedAt)}
                    </span>
                  )}
                  {effectiveSub.cancelledAt && (
                    <span className="text-[10px] text-slate-400 block">
                      Cancelled on: {formatDisplayDate(effectiveSub.cancelledAt)}
                    </span>
                  )}
                </div>
              )}

              {/* Action Buttons Toolbar */}
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                <button
                  onClick={() => handleOpenLifecycle('GRANT_GRACE')}
                  disabled={effectiveSub.status === 'CANCELLED'}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Clock className="w-3.5 h-3.5 text-amber-600" />
                  <span>Grant / Extend Grace</span>
                </button>

                <button
                  onClick={() => handleOpenLifecycle('TOGGLE_HOLD')}
                  disabled={effectiveSub.status === 'CANCELLED'}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {effectiveSub.manualHold ? (
                    <>
                      <Unlock className="w-3.5 h-3.5 text-slate-600" />
                      <span>Release Hold</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-3.5 h-3.5 text-amber-600" />
                      <span>Set Manual Hold</span>
                    </>
                  )}
                </button>

                <button
                  onClick={() => handleOpenLifecycle('SET_PAST_DUE')}
                  disabled={effectiveSub.status === 'CANCELLED' || effectiveSub.status === 'PAST_DUE'}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <AlertTriangle className="w-3.5 h-3.5 text-orange-600" />
                  <span>Mark Past Due</span>
                </button>

                {effectiveSub.status === 'SUSPENDED' ? (
                  <button
                    onClick={() => handleOpenLifecycle('REACTIVATE')}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <PlayCircle className="w-3.5 h-3.5" />
                    <span>Reactivate Service</span>
                  </button>
                ) : (
                  <button
                    onClick={() => handleOpenLifecycle('SUSPEND')}
                    disabled={effectiveSub.status === 'CANCELLED'}
                    className="px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50/60 hover:bg-rose-100 text-rose-700 font-semibold text-xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <PauseCircle className="w-3.5 h-3.5 text-rose-600" />
                    <span>Suspend Access</span>
                  </button>
                )}

                <button
                  onClick={() => handleOpenLifecycle('CHANGE_BILLING_CYCLE')}
                  disabled={effectiveSub.status === 'CANCELLED'}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Switch Cycle ({effectiveSub.billingCycle === 'MONTHLY' ? 'Annual' : 'Monthly'})</span>
                </button>

                <button
                  onClick={() => setIsPlanChangeModalOpen(true)}
                  disabled={effectiveSub.status === 'CANCELLED'}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Layers className="w-3.5 h-3.5 text-[#9D2558]" />
                  <span>Upgrade / Downgrade Plan</span>
                </button>

                <button
                  onClick={() => setIsPriceModalOpen(true)}
                  disabled={effectiveSub.status === 'CANCELLED'}
                  className="px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50/70 hover:bg-rose-100 text-[#9D2558] font-semibold text-xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  title="Adjust Subscription Contract Price & Discounts"
                >
                  <Tag className="w-3.5 h-3.5 text-[#9D2558]" />
                  <span>Adjust Price &amp; Discounts</span>
                </button>

                {effectiveSub.status !== 'CANCELLED' && (
                  <button
                    onClick={() => handleOpenLifecycle('CANCEL')}
                    className="px-3 py-1.5 rounded-xl border border-red-200 bg-white hover:bg-red-50 text-red-600 font-semibold text-xs transition-all flex items-center gap-1.5 cursor-pointer ml-auto"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Cancel Agreement</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Subscription Pricing, Scheduled Adjustments & Price History */}
          {effectiveSub && (
            <SubscriptionPriceHistoryCard
              subscription={effectiveSub}
              currentDate={currentDate}
              onOpenAdjustModal={() => setIsPriceModalOpen(true)}
            />
          )}

          {/* Contract Terms Grid */}
          <div className="p-5 rounded-2xl bg-white/75 backdrop-blur-2xl backdrop-saturate-150 border border-white/90 shadow-2xs space-y-4">
            <h3 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-3 flex items-center justify-between">
              <span>Contractual Terms & Pricing Baseline</span>
              <span className="text-xs text-slate-400 font-normal">
                Version effective since {contractedVersion?.effectiveFrom || 'baseline'}
              </span>
            </h3>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
              <div>
                <span className="text-slate-400 block font-medium">Agreed Monthly Fee</span>
                <span className="text-base font-bold text-[#9D2558] tabular-nums">
                  {formatPKR(effectiveSub?.contractMonthlyPaisa || tenant.contractMonthlyPaisa)}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block font-medium">Billing Cycle</span>
                <span className="text-sm font-bold text-slate-800 uppercase">
                  {effectiveSub?.billingCycle || 'MONTHLY'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block font-medium">Included Branches</span>
                <span className="text-sm font-bold text-slate-800 tabular-nums">
                  {contractedVersion?.includedBranches ?? 1} Branch(es)
                </span>
              </div>
              <div>
                <span className="text-slate-400 block font-medium">Extra Branch Rate</span>
                <span className="text-sm font-bold text-slate-800 tabular-nums">
                  {contractedVersion ? formatPKR(contractedVersion.extraBranchMonthlyPricePaisa) : '—'}
                  /mo
                </span>
              </div>
            </div>
          </div>

          {/* Canonical Page & Feature Entitlements Matrix */}
          <div className="p-5 rounded-2xl bg-white/75 backdrop-blur-2xl backdrop-saturate-150 border border-white/90 shadow-2xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Page &amp; Feature Entitlements
                </h3>
                <p className="text-[11px] text-slate-500">
                  Effective canonical access from this tenant's contracted published plan/version snapshot.
                </p>
              </div>
              <div className="px-3 py-1 rounded-xl bg-[#9D2558]/10 text-[#9D2558] text-xs font-bold shrink-0 self-start sm:self-center">
                {pageRegistry.length ? `${includedPageCount} / ${pageRegistry.length} Effective` : 'Loading registry…'}
              </div>
            </div>

            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500">
              <span>Selected plan keys: {contractedVersion?.entitlementMode === 'PAGE_LEVEL' ? (contractedVersion.pageEntitlementKeys?.length ?? 0) : contractedFeatures.length}</span>
              <span>Effective pages: {pageRegistry.length ? includedPageCount : '—'}</span>
              <span>Locked pages: {pageRegistry.length ? pageRegistry.length - includedPageCount : '—'}</span>
              <span>Source: {contractedVersion?.entitlementMode ?? 'UNKNOWN'} contract snapshot</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {pageRegistry.map((entry) => {
                const isIncluded = contractedPageKeySet.has(entry.key);

                return (
                  <div
                    key={entry.key}
                    className={`p-3 rounded-xl border text-xs space-y-1.5 transition-colors ${isIncluded
                        ? 'bg-emerald-50/40 border-emerald-200/80 text-slate-900'
                        : 'bg-slate-50/60 border-slate-200/60 text-slate-400 opacity-70'
                      }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-xs truncate">{entry.label}</span>
                      {isIncluded ? (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px] flex items-center gap-1 shrink-0">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          <span>Active</span>
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-600 font-semibold text-[10px] flex items-center gap-1 shrink-0">
                          <Lock className="w-3 h-3 text-slate-400" />
                          <span>Locked</span>
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-500 line-clamp-2">
                      {entry.description || entry.key}
                    </div>
                    <div className="text-[9px] font-mono text-slate-400 pt-1 border-t border-slate-100">
                      key: {entry.key} • {entry.department || entry.kind || 'Feature'}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 3: BRANCHES */}
      {/* ==================================================================== */}
      {activeTab === 'branches' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">
              Registered Physical Branches ({tenant.branchesCount || tenant.branches.length})
            </h3>
            <span className="text-xs text-slate-500">
              Contract includes {contractedVersion?.includedBranches ?? 1} base branch
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(tenant.branches || []).map((branch) => (
              <div
                key={branch.id}
                className="p-5 rounded-2xl bg-white/75 backdrop-blur-2xl backdrop-saturate-150 border border-white/90 shadow-2xs space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center font-bold text-sm shrink-0">
                      <Store className="w-4 h-4 text-[#9D2558]" />
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-900 text-sm">{branch.name}</h4>
                      <div className="text-[11px] font-mono text-slate-400">Code: {(branch as any).branchCode || branch.id}</div>
                    </div>
                  </div>

                  {branch.isPrimary && (
                    <span className="px-2.5 py-0.5 rounded-full bg-[#9D2558]/10 text-[#9D2558] font-bold text-[10px] border border-[#9D2558]/20">
                      Head Office / Primary
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-slate-100">
                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase font-semibold">City</span>
                    <span className="font-semibold text-slate-800">{branch.city || '—'}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase font-semibold">Phone</span>
                    <span className="font-semibold text-slate-800 font-mono">{branch.phone || '—'}</span>
                  </div>
                  <div className="col-span-2">
                    <span className="text-slate-400 block text-[10px] uppercase font-semibold">Address</span>
                    <span className="text-slate-700">{branch.address || '—'}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-400 pt-2 border-t border-slate-100">
                  <span>Branch Manager: <strong className="text-slate-700">{(branch as any).managerName || 'Owner'}</strong></span>
                  <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold text-[10px]">
                    Active
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 4: INVOICES & RECEIVABLES */}
      {/* ==================================================================== */}
      {activeTab === 'invoices' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Invoices & Receivables Ledger ({tenantInvoices.length})
              </h3>
              <p className="text-[11px] text-slate-500">
                All historical setup fees, recurring renewals, and add-on branch charges issued to this tenant.
              </p>
            </div>
            <div className="text-right text-xs">
              <span className="text-slate-400 block">Total Outstanding</span>
              <span
                className={`font-bold text-sm tabular-nums ${financialSummary.outstandingReceivablesPaisa > 0 ? 'text-rose-600' : 'text-emerald-700'
                  }`}
              >
                {formatPKR(financialSummary.outstandingReceivablesPaisa)}
              </span>
            </div>
          </div>

          <div className="rounded-2xl bg-white/75 backdrop-blur-2xl backdrop-saturate-150 border border-white/90 shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs platform-records">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-50/60 text-slate-600 uppercase text-[10px] font-bold tracking-wider">
                    <th className="py-3 px-4">Invoice #</th>
                    <th className="py-3 px-4">Dates</th>
                    <th className="py-3 px-4">Purpose</th>
                    <th className="py-3 px-4 text-right">Total</th>
                    <th className="py-3 px-4 text-right">Cleared</th>
                    <th className="py-3 px-4 text-right">Outstanding</th>
                    <th className="py-3 px-4 text-right">Status / Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {tenantInvoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-slate-50/50">
                      <td className="py-3 px-4">
                        <div className="font-mono font-bold text-slate-900">{inv.invoiceNumber}</div>
                        <div className="text-[10px] text-slate-400 font-mono">Business ID: {inv.publicId ? `INV-${inv.publicId}` : inv.invoiceNumber}</div>
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-800">
                          Issued: {formatDisplayDate(inv.issueDate)}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          Due: {formatDisplayDate(inv.dueDate)}
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold text-[10px]">
                          {inv.purpose}
                        </span>
                        {inv.lines && inv.lines.length > 0 && (
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            {inv.lines.map((l) => l.description).join(', ')}
                          </div>
                        )}
                        {inv.creditNotes && inv.creditNotes.length > 0 && (
                          <div className="mt-1 flex items-center gap-1 text-[10px] font-mono font-bold text-purple-700 bg-purple-50 px-2 py-0.5 rounded border border-purple-200 w-fit">
                            <span>CN: {inv.creditNotes.map((cn) => cn.creditNoteNumber).join(', ')}</span>
                            <span>(-{formatPKR(inv.creditNotes.reduce((s, cn) => s + cn.amountPaisa, 0))})</span>
                          </div>
                        )}
                        {inv.refunds && inv.refunds.length > 0 && (
                          <div className="mt-1 flex items-center gap-1 text-[10px] font-mono font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200 w-fit">
                            <span>REF: {inv.refunds.map((rf) => rf.refundNumber).join(', ')}</span>
                            <span>(-{formatPKR(inv.refunds.reduce((s, rf) => s + rf.amountPaisa, 0))})</span>
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right font-bold text-slate-900 tabular-nums">
                        <div>{formatPKR(inv.totalPaisa)}</div>
                        {inv.creditNotes && inv.creditNotes.length > 0 && (
                          <div className="text-[9px] font-mono font-bold text-purple-700">
                            (Credit Adjusted)
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right font-semibold text-emerald-700 tabular-nums">
                        {formatPKR(inv.paidAmountPaisa || 0)}
                      </td>

                      <td className="py-3 px-4 text-right font-bold tabular-nums">
                        <span className={inv.outstandingPaisa > 0 ? 'text-rose-600' : 'text-slate-400'}>
                          {formatPKR(inv.outstandingPaisa)}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <StatusBadge status={inv.status} size="sm" />
                          <button
                            type="button"
                            onClick={() => setSelectedInvoiceForDetail(inv)}
                            className="p-1 rounded text-slate-400 hover:text-[#9D2558] hover:bg-slate-100 transition-colors cursor-pointer"
                            title="View Invoice & Adjustments"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {tenantInvoices.length === 0 && (
              <div className="p-8 text-center text-xs text-slate-500">
                No invoices have been issued to this salon account yet.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 5: PAYMENTS & ADVANCES */}
      {/* ==================================================================== */}
      {activeTab === 'payments' && (
        <div className="space-y-6">
          {/* Customer Advance Khata Card */}
          <div className="p-5 rounded-2xl bg-white/75 backdrop-blur-2xl backdrop-saturate-150 border border-white/90 shadow-2xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <DollarSign className="w-5 h-5 text-[#9D2558]" />
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Client Advance Khata Account</h3>
                  <p className="text-[11px] text-slate-500">
                    Unapplied prepayments held as customer liabilities for automated future billing deduction.
                  </p>
                </div>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-slate-400 uppercase font-semibold block">Available Advance</span>
                <span className="text-xl font-bold text-slate-900 tabular-nums">
                  {formatPKR(financialSummary.unappliedAdvancePaisa)}
                </span>
              </div>
            </div>

            {customerAdvance?.entries && customerAdvance.entries.length > 0 ? (
              <div className="divide-y divide-slate-100 text-xs">
                {customerAdvance.entries.map((entry) => (
                  <div key={entry.id} className="py-2.5 flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-slate-800">{entry.description}</div>
                      <div className="text-[10px] text-slate-400">{formatDisplayDate(entry.date)}</div>
                    </div>
                    <div className="text-right">
                      <span
                        className={`font-bold tabular-nums ${entry.type === 'DEPOSIT' ? 'text-emerald-600' : 'text-slate-600'
                          }`}
                      >
                        {entry.type === 'DEPOSIT' ? '+' : '-'} {formatPKR(entry.amountPaisa)}
                      </span>
                      <div className="text-[10px] text-slate-400 font-mono">
                        bal: {formatPKR(entry.balanceAfterPaisa)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500 py-2">
                No customer advance prepayments on deposit for this account.
              </p>
            )}
          </div>

          {/* Payment Receipts Table */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Payment Receipts & Clearances ({tenantPayments.length})
              </h3>
              <div className="flex items-center gap-2">
                <Link
                  to={`/finance/client-ledgers?tenantId=${tenant.id}`}
                  className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-colors"
                >
                  <BookOpen className="w-3.5 h-3.5 text-[#9D2558]" />
                  <span>Full Khata Ledger</span>
                </Link>
                <button
                  type="button"
                  onClick={() => setIsReceivePaymentModalOpen(true)}
                  className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#9D2558] to-[#801D48] text-white text-xs font-bold shadow-xs hover:opacity-95 transition-opacity flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Record Payment</span>
                </button>
              </div>
            </div>

            <div className="rounded-2xl bg-white/75 backdrop-blur-2xl backdrop-saturate-150 border border-white/90 shadow-2xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs platform-records">
                  <thead>
                    <tr className="border-b border-slate-200/80 bg-slate-50/60 text-slate-600 uppercase text-[10px] font-bold tracking-wider">
                      <th className="py-3 px-4">Receipt / Ref</th>
                      <th className="py-3 px-4">Payment Date</th>
                      <th className="py-3 px-4">Method</th>
                      <th className="py-3 px-4 text-right">Amount</th>
                      <th className="py-3 px-4">Allocation Details</th>
                      <th className="py-3 px-4 text-right">Clearance Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {tenantPayments.map((pay) => (
                      <tr key={pay.id} className="hover:bg-slate-50/50">
                        <td className="py-3 px-4">
                          <div className="font-mono font-bold text-slate-900 flex items-center gap-1.5">
                            <span>{pay.receiptNumber || pay.referenceNumber || pay.id}</span>
                            {pay.proofId && (
                              <span className="text-[9px] px-1.5 py-0.2 rounded font-sans font-bold bg-[#9D2558]/10 text-[#9D2558] border border-[#9D2558]/20">
                                Proof Verified
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400 font-mono">Business ID: {pay.publicId ? `PAY-${pay.publicId}` : pay.receiptNumber}</div>
                        </td>

                        <td className="py-3 px-4 font-medium text-slate-800">
                          {formatDisplayDate(pay.paymentDate)}
                        </td>

                        <td className="py-3 px-4">
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold text-[10px]">
                            {pay.method}
                          </span>
                        </td>

                        <td className="py-3 px-4 text-right font-bold text-slate-900 tabular-nums">
                          {formatPKR(pay.amountPaisa)}
                        </td>

                        <td className="py-3 px-4 text-slate-600">
                          {pay.isAdvanceDeposit ? (
                            <span>Customer advance deposit</span>
                          ) : (
                            <span>Direct invoice allocation</span>
                          )}
                        </td>

                        <td className="py-3 px-4 text-right">
                          <div className="flex flex-col items-end gap-1">
                            <StatusBadge status={pay.status} size="sm" />
                            {Boolean(pay.refundedAmountPaisa && pay.refundedAmountPaisa > 0) && (
                              <span className="text-[9px] font-mono font-bold text-amber-700 bg-amber-50 px-1.5 py-0.2 rounded border border-amber-200">
                                Refunded {formatPKR(pay.refundedAmountPaisa || 0)}
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {tenantPayments.length === 0 && (
                <div className="p-8 text-center text-xs text-slate-500">
                  No payment transactions recorded for this salon account.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 6: ACTIVITY & AUDIT */}
      {/* ==================================================================== */}
      {activeTab === 'activity' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">
              Audit Stream & Security Trail ({tenantAuditEvents.length})
            </h3>
            <span className="text-xs text-slate-500">
              Forensic action logs strictly isolated to this tenant
            </span>
          </div>

          <div className="rounded-2xl bg-white/75 backdrop-blur-2xl backdrop-saturate-150 border border-white/90 shadow-2xs divide-y divide-slate-100 overflow-hidden">
            {tenantAuditEvents.map((event) => (
              <div key={event.id} className="p-4 hover:bg-slate-50/50 transition-colors text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded text-[11px]">
                      {event.action}
                    </span>
                    <span className="text-slate-500">•</span>
                    <span className="font-medium text-slate-700">{event.actorName || event.actorId}</span>
                  </div>
                  <span className="text-slate-400 text-[11px] font-mono">
                    {formatDisplayDate(event.timestamp)}
                  </span>
                </div>

                <div className="text-slate-600 text-[11px]">
                  Entity: <strong className="text-slate-800">{event.entity}</strong> (
                  <code className="font-mono text-slate-500">{event.entityId}</code>)
                </div>

                {event.details && Object.keys(event.details).length > 0 && (
                  <div className="p-2 rounded bg-slate-50 font-mono text-[10px] text-slate-600 mt-1 overflow-x-auto">
                    {JSON.stringify(event.details)}
                  </div>
                )}
              </div>
            ))}

            {tenantAuditEvents.length === 0 && (
              <div className="p-8 text-center text-xs text-slate-500">
                No audit events recorded specifically for this tenant.
              </div>
            )}
          </div>
        </div>
      )}
      {/* Subscription Lifecycle Modal */}
      {effectiveSub && (
        <SubscriptionLifecycleModal
          subscription={effectiveSub}
          initialAction={lifecycleAction}
          isOpen={isLifecycleModalOpen}
          onClose={() => setIsLifecycleModalOpen(false)}
        />
      )}

      {/* Plan Upgrade / Downgrade Modal */}
      {effectiveSub && (
        <PlanChangeModal
          subscription={effectiveSub}
          isOpen={isPlanChangeModalOpen}
          onClose={() => setIsPlanChangeModalOpen(false)}
        />
      )}

      {/* Subscription Price Adjustment Modal */}
      {effectiveSub && (
        <ChangeSubscriptionPriceModal
          subscription={effectiveSub}
          isOpen={isPriceModalOpen}
          onClose={() => setIsPriceModalOpen(false)}
        />
      )}

      {/* Receive / Record Payment Modal */}
      {isReceivePaymentModalOpen && (
        <ReceivePaymentModal
          isOpen={isReceivePaymentModalOpen}
          onClose={() => setIsReceivePaymentModalOpen(false)}
          preselectedTenantId={tenant.id}
        />
      )}

      {/* Invoice Detail & Credit Note Drawer */}
      {selectedInvoiceForDetail && (
        <InvoiceDetailDrawer
          invoice={selectedInvoiceForDetail}
          isOpen={Boolean(selectedInvoiceForDetail)}
          onClose={() => setSelectedInvoiceForDetail(null)}
        />
      )}
    </div>
  );
};
