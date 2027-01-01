/**
 * SalonSys SaaS Platform Portal — SaaS Plans & Commercial Catalogue Management
 * 
 * Master screen for managing commercial SaaS plans (Basic, Standard, Pro),
 * one-time setup fees, branch add-on pricing, and immutable plan versioning.
 */

import React, { useState, useMemo, useEffect } from 'react';
import { usePlatformStore } from '../../store/PlatformStore';
import { plansApi } from '../../api/domain';
import { uuidV4 } from '../../lib/uuid';
import { useAuth } from '../../context/AuthContext';
import {
  selectPlans,
  selectPublishedPlanVersionCount,
  selectTotalSalons,
  selectContractedMRRPaisa,
  selectTotalSubscribedSalonsForPlan,
  selectContractedMRRForPlanPaisa,
} from '../../domain/selectors';
import { Plan, PlanCode } from '../../domain/types';
import { formatPKR, pkrToPaisaExact } from '../../domain/calculations/money';
import { PlanCard } from './components/PlanCard';
import { PlanDetailDrawer } from './components/PlanDetailDrawer';
import { PlanComparisonMatrix } from './components/PlanComparisonMatrix';
import { PlanAccessPreviewModal } from './components/PlanAccessPreviewModal';
import { BulkPriceMigrationModal } from '../subscriptions/components/BulkPriceMigrationModal';
import { ALL_FEATURE_MODULES, type FeatureModuleInfo } from '../../domain/constants/featureModules';
import { PageEntitlementSelector } from './components/PageEntitlementSelector';
import type { PageEntitlementRegistryEntry } from '../../api/domain';
import {
  Boxes,
  Layers,
  Search,
  Filter,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Building,
  CheckCircle2,
  FileCheck2,
  AlertTriangle,
  LayoutGrid,
  Table,
  Eye,
} from 'lucide-react';

export const PlansCataloguePage: React.FC = () => {
  const { state } = usePlatformStore();
  const { user } = useAuth();
  const plans = selectPlans(state);
  const totalPublishedVersions = selectPublishedPlanVersionCount(state);
  const totalSalons = selectTotalSalons(state);
  const totalMRRPaisa = selectContractedMRRPaisa(state);

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'ARCHIVED'>('ALL');
  const [viewMode, setViewMode] = useState<'cards' | 'matrix'>('cards');
  const [selectedPlan, setSelectedPlan] = useState<Plan | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'editor' | 'quotas' | 'history' | 'modules' | 'salons'>('editor');
  const [accessPreviewOpen, setAccessPreviewOpen] = useState(false);
  const [previewPlan, setPreviewPlan] = useState<Plan | null>(null);
  const [bulkMigrationOpen, setBulkMigrationOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [featureModules, setFeatureModules] = useState<FeatureModuleInfo[]>(ALL_FEATURE_MODULES);
  const [pageRegistry, setPageRegistry] = useState<PageEntitlementRegistryEntry[]>([]);

  useEffect(() => {
    void plansApi.getFeaturesCatalog().then(({ features }) => {
      if (features.length) setFeatureModules(features as FeatureModuleInfo[]);
    }).catch(() => {
      // Keep the verified local catalogue as a safe read-only fallback.
    });
  }, []);
  useEffect(() => {
    void plansApi.getPageEntitlementsCatalog().then(({ entries }) => setPageRegistry(entries || [])).catch(() => setPageRegistry([]));
  }, []);

  // Filtered plans
  const filteredPlans = useMemo(() => {
    return plans.filter((p) => {
      const matchesSearch =
        p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        p.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
        p.description.toLowerCase().includes(searchTerm.toLowerCase());

      if (!matchesSearch) return false;

      if (statusFilter === 'ACTIVE') {
        return !p.isArchived;
      }
      if (statusFilter === 'ARCHIVED') {
        return Boolean(p.isArchived);
      }
      return true;
    });
  }, [plans, searchTerm, statusFilter]);

  const handleViewDetails = (plan: Plan) => {
    setSelectedPlan(plan);
    setDrawerTab('history');
    setDrawerOpen(true);
  };

  const handleEditPlan = (plan: Plan) => {
    setSelectedPlan(plan);
    setDrawerTab('editor');
    setDrawerOpen(true);
  };

  const handleDeletePlan = async (plan: Plan) => {
    const confirmed = window.confirm(
      `Delete the '${plan.code}' plan and all of its development-only versions, drafts and entitlements? This cannot be undone.`,
    );
    if (!confirmed) return;
    try {
      await plansApi.deleteDevelopmentPlan(plan.code);
      window.location.reload();
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Unable to delete this plan.');
    }
  };

  // Keep selectedPlan synced with latest state
  const currentSelectedPlan = useMemo(() => {
    if (!selectedPlan) return null;
    return plans.find((p) => p.code === selectedPlan.code) || selectedPlan;
  }, [plans, selectedPlan]);

  return (
    <div className="w-full min-w-0 space-y-8 pb-12">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 min-w-0">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-[#9D2558]/10 text-[#9D2558] flex items-center justify-center shrink-0">
              <Boxes className="w-4 h-4" />
            </div>
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider font-mono truncate">
              Commercial Governance
            </span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight mt-1 truncate">
            SaaS Plans &amp; Commercial Catalogue
          </h1>
          <p className="text-xs text-slate-500 max-w-2xl mt-1 leading-relaxed truncate">
            Approved commercial pricing tiers, one-time onboarding setup fees, branch add-on rates, and immutable version governance for future salon subscriptions.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button type="button" onClick={() => setCreateOpen(true)} className="px-3 py-1.5 rounded-lg bg-[#9D2558] hover:bg-[#851C47] text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer">+ Create New Plan</button>
          <button
            type="button"
            onClick={() => setBulkMigrationOpen(true)}
            className="px-3 py-1.5 rounded-lg bg-white/80 dark:bg-slate-800 hover:bg-white text-slate-700 dark:text-slate-200 hover:text-[#9D2558] border border-slate-200/90 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
            title="Batch migrate existing salon contracts to published plan catalog rates"
          >
            <Layers className="w-3.5 h-3.5 text-[#9D2558]" />
            <span>Bulk Plan Migration</span>
          </button>

          <button
            onClick={() => {
              setPreviewPlan(plans[0] || null);
              setAccessPreviewOpen(true);
            }}
            className="px-3 py-1.5 rounded-lg bg-[#9D2558]/10 hover:bg-[#9D2558]/20 text-[#9D2558] border border-[#9D2558]/20 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Simulate Access</span>
          </button>

          <div className="px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0"></span>
            <span className="text-xs font-medium text-emerald-800 dark:text-emerald-300">
              Contract Immutability Active
            </span>
          </div>
        </div>
      </div>

      {/* 4 Top Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Total Plans */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white/75 dark:bg-slate-900/75 backdrop-blur-xl border border-white/90 dark:border-slate-800 shadow-[0_2px_12px_rgba(0,0,0,0.03)] space-y-1 min-w-0">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium truncate">Commercial Plans</span>
            <Boxes className="w-4 h-4 text-[#9D2558] shrink-0 ml-1" />
          </div>
          <div className="flex items-baseline gap-2 min-w-0">
            <span className="text-xl sm:text-2xl font-bold font-mono text-slate-900 dark:text-slate-100 tabular-nums truncate">
              {plans.length}
            </span>
            <span className="text-xs text-slate-500 shrink-0">Active Tiers</span>
          </div>
          <div className="text-[11px] text-slate-400 truncate">Basic, Standard &amp; Pro</div>
        </div>

        {/* Published Versions */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white/75 dark:bg-slate-900/75 backdrop-blur-xl border border-white/90 dark:border-slate-800 shadow-[0_2px_12px_rgba(0,0,0,0.03)] space-y-1 min-w-0">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium truncate">Published Versions</span>
            <FileCheck2 className="w-4 h-4 text-emerald-600 shrink-0 ml-1" />
          </div>
          <div className="flex items-baseline gap-2 min-w-0">
            <span className="text-xl sm:text-2xl font-bold font-mono text-slate-900 dark:text-slate-100 tabular-nums truncate">
              {totalPublishedVersions}
            </span>
            <span className="text-xs text-slate-500 shrink-0">Releases</span>
          </div>
          <div className="text-[11px] text-slate-400 truncate">Permanent audit history</div>
        </div>

        {/* Subscribed Salons */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white/75 dark:bg-slate-900/75 backdrop-blur-xl border border-white/90 dark:border-slate-800 shadow-[0_2px_12px_rgba(0,0,0,0.03)] space-y-1 min-w-0">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium truncate">Subscribed Fleet</span>
            <Building className="w-4 h-4 text-blue-600 shrink-0 ml-1" />
          </div>
          <div className="flex items-baseline gap-2 min-w-0">
            <span className="text-xl sm:text-2xl font-bold font-mono text-slate-900 dark:text-slate-100 tabular-nums truncate">
              {totalSalons}
            </span>
            <span className="text-xs text-slate-500 shrink-0">Salons</span>
          </div>
          <div className="text-[11px] text-slate-400 truncate">Across 3 approved plans</div>
        </div>

        {/* Contracted Fleet MRR */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white/75 dark:bg-slate-900/75 backdrop-blur-xl border border-white/90 dark:border-slate-800 shadow-[0_2px_12px_rgba(0,0,0,0.03)] space-y-1 min-w-0">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium truncate">Contracted MRR</span>
            <TrendingUp className="w-4 h-4 text-[#851C47] shrink-0 ml-1" />
          </div>
          <div className="flex items-baseline gap-2 min-w-0">
            <span className="text-xl sm:text-2xl font-bold font-mono text-[#851C47] dark:text-[#B82E69] tabular-nums truncate">
              {formatPKR(totalMRRPaisa)}
            </span>
          </div>
          <div className="text-[11px] text-slate-400 truncate">Monthly subscription run-rate</div>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3 bg-white/60 dark:bg-slate-900/60 backdrop-blur-lg rounded-xl border border-slate-200/70 dark:border-slate-800">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            placeholder="Search plans by name, code or description..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-[#9D2558]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Status Filter */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs">
            <button
              onClick={() => setStatusFilter('ALL')}
              className={`px-3 py-1 rounded-md font-medium transition-colors ${
                statusFilter === 'ALL'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              All Tiers ({plans.length})
            </button>
            <button
              onClick={() => setStatusFilter('ACTIVE')}
              className={`px-3 py-1 rounded-md font-medium transition-colors ${
                statusFilter === 'ACTIVE'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Active ({plans.filter((p) => !p.isArchived).length})
            </button>
            <button
              onClick={() => setStatusFilter('ARCHIVED')}
              className={`px-3 py-1 rounded-md font-medium transition-colors ${
                statusFilter === 'ARCHIVED'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Archived ({plans.filter((p) => p.isArchived).length})
            </button>
          </div>

          {/* View Mode Toggle */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs border border-slate-200/50 dark:border-slate-700/50">
            <button
              onClick={() => setViewMode('cards')}
              className={`px-3 py-1 rounded-md font-medium transition-colors flex items-center gap-1.5 ${
                viewMode === 'cards'
                  ? 'bg-white dark:bg-slate-700 text-[#9D2558] dark:text-rose-300 font-bold shadow-sm'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Cards</span>
            </button>
            <button
              onClick={() => setViewMode('matrix')}
              className={`px-3 py-1 rounded-md font-medium transition-colors flex items-center gap-1.5 ${
                viewMode === 'matrix'
                  ? 'bg-white dark:bg-slate-700 text-[#9D2558] dark:text-rose-300 font-bold shadow-sm'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <Table className="w-3.5 h-3.5" />
              <span>Comparison Matrix</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Content: Plan Cards vs Comparison Matrix */}
      {viewMode === 'cards' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
          {filteredPlans.map((plan) => {
            const subscribers = selectTotalSubscribedSalonsForPlan(state, plan.code);
            const mrr = selectContractedMRRForPlanPaisa(state, plan.code);
            return (
              <PlanCard
                key={plan.id}
                plan={plan}
                subscribedCount={subscribers}
                contractedMRRPaisa={mrr}
                onViewDetails={handleViewDetails}
                onEditPlan={handleEditPlan}
                onDeletePlan={user?.roleCode === 'SUPER_ADMIN' && import.meta.env.DEV ? handleDeletePlan : undefined}
                asOfDate={state.simulationSettings.currentDate}
                pageRegistry={pageRegistry}
              />
            );
          })}
        </div>
      ) : (
        <PlanComparisonMatrix
          plans={filteredPlans}
          onInspectPlan={(plan, tab) => {
            setSelectedPlan(plan);
            setDrawerTab(tab || 'editor');
            setDrawerOpen(true);
          }}
          onSimulateAccess={(plan) => {
            setPreviewPlan(plan);
            setAccessPreviewOpen(true);
          }}
          currentDate={state.simulationSettings.currentDate}
        />
      )}

      {/* Inviolable Contract Immutability Callout */}
      <div className="p-5 rounded-2xl bg-gradient-to-r from-slate-50 to-rose-50/40 dark:from-slate-900 dark:to-rose-950/20 border border-rose-200/60 dark:border-rose-900/30 flex items-start gap-4">
        <div className="w-10 h-10 rounded-full bg-[#9D2558]/10 text-[#9D2558] flex items-center justify-center shrink-0">
          <ShieldCheck className="w-5 h-5" />
        </div>
        <div className="space-y-1">
          <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100">
            Inviolable SaaS Contract Price Protection
          </h4>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            SalonSys enforces immutable contract pricing snapshots. If a plan tier is updated (e.g. Standard increases from PKR 5,500 to PKR 6,000/mo), the updated rate applies strictly to future new salon signups. All existing contracted salons remain on their agreed rate unless a conscious, separately authorized migration is executed in a later phase.
          </p>
        </div>
      </div>

      {/* Plan Details & Versioning Drawer */}
      <PlanDetailDrawer
        plan={currentSelectedPlan}
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        initialTab={drawerTab}
        tenants={state.tenants}
        featureModules={featureModules}
        pageRegistry={pageRegistry}
      />

      {createOpen && <CreatePlanPanel onClose={() => setCreateOpen(false)} modules={featureModules} pageRegistry={pageRegistry} />}

      {/* Plan Access Preview Modal */}
      <PlanAccessPreviewModal
        isOpen={accessPreviewOpen}
        onClose={() => setAccessPreviewOpen(false)}
        initialPlan={previewPlan}
      />

      {/* Bulk Plan Price Migration Modal */}
      <BulkPriceMigrationModal
        isOpen={bulkMigrationOpen}
        onClose={() => setBulkMigrationOpen(false)}
      />
    </div>
  );
};

const CreatePlanPanel: React.FC<{ onClose: () => void; modules: FeatureModuleInfo[]; pageRegistry: PageEntitlementRegistryEntry[] }> = ({ onClose, pageRegistry }) => {
  const [form, setForm] = useState({ name: '', description: '', monthlyPricePkr: '0', annualPricePkr: '0', setupFeePkr: '0', includedBranches: 1, extraBranchPkr: '0', maxBranches: 1, maxStaff: 10, maxDevices: 1, allowedModules: ['pos', 'services', 'clients', 'reports_basic'], entitlementMode: 'PAGE_LEVEL' as const, registryVersion: 1, pageEntitlementKeys: [] as string[] });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const submit = async (publishImmediately = false) => {
    setSaving(true); setError('');
    if (form.name.trim().length < 2) {
      setError('Plan name must contain at least 2 characters.');
      setSaving(false);
      return;
    }
    try {
      // Description is optional in the UI. Keep compatibility with older
      // running API instances by sending a harmless generated fallback.
      const payload = {
        name: form.name,
        description: form.description.trim() || `${form.name.trim()} plan`,
        monthlyPricePaisa: pkrToPaisaExact(form.monthlyPricePkr),
        annualPricePaisa: pkrToPaisaExact(form.annualPricePkr),
        setupFeePaisa: pkrToPaisaExact(form.setupFeePkr),
        includedBranches: form.includedBranches,
        extraBranchMonthlyPricePaisa: pkrToPaisaExact(form.extraBranchPkr),
        maxBranches: form.maxBranches,
        maxStaff: form.maxStaff,
        maxDevices: form.maxDevices,
        allowedModules: form.allowedModules,
        entitlementMode: form.entitlementMode,
        registryVersion: form.registryVersion,
        pageEntitlementKeys: form.pageEntitlementKeys,
      };
      if (publishImmediately) await plansApi.createAndPublish(payload, `plan-create-publish:${uuidV4()}`);
      else await plansApi.create(payload);
      window.location.reload();
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to create plan.'); setSaving(false); }
  };
  const generatedCode = form.name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_+/g, '_')
    .replace(/^[^A-Z]+/, 'PLAN_')
    .slice(0, 40) || 'PLAN';
  return <div className="fixed inset-0 z-50 bg-slate-900/40 flex justify-end" onMouseDown={onClose}>
    <div className="w-full max-w-xl h-full bg-white dark:bg-slate-900 shadow-2xl p-6 overflow-y-auto" onMouseDown={e => e.stopPropagation()}>
      <div className="flex items-center justify-between mb-6"><div><h2 className="text-lg font-bold">Create New Plan</h2><p className="text-xs text-slate-500">Saved as a draft until you publish its first version.</p></div><button onClick={onClose} className="text-slate-500">✕</button></div>
      <div className="space-y-4">
        <label className="block text-xs font-semibold text-slate-600">Plan name<input value={form.name} onChange={e => setForm({...form, name: e.target.value})} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" /></label>
        <label className="block text-xs font-semibold text-slate-600">Plan code <span className="font-normal text-slate-400">(Auto-generated)</span><input value={generatedCode} readOnly aria-readonly="true" className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600" /></label>
        <label className="block text-xs font-semibold text-slate-600">Description<textarea value={form.description} onChange={e => setForm({...form, description: e.target.value})} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" /></label>
        <div className="grid grid-cols-2 gap-3">{([['monthlyPricePkr','Monthly Price (PKR)'],['annualPricePkr','Annual Price (PKR)'],['setupFeePkr','One-Time Setup Fee (PKR)'],['extraBranchPkr','Additional Branch Fee (PKR)'],['includedBranches','Included branches'],['maxBranches','Max branches'],['maxStaff','Max staff'],['maxDevices','Max devices']] as const).map(([key,label]) => <label key={key} className="text-xs font-semibold text-slate-600">{label}<input type="number" min="0" step={['monthlyPricePkr','annualPricePkr','setupFeePkr','extraBranchPkr'].includes(key) ? '0.01' : '1'} value={form[key]} onChange={e => setForm({...form, [key]: ['monthlyPricePkr','annualPricePkr','setupFeePkr','extraBranchPkr'].includes(key) ? e.target.value : Number(e.target.value)})} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"/></label>)}</div>
        <PageEntitlementSelector entries={pageRegistry} selectedKeys={form.pageEntitlementKeys} onChange={keys => setForm({...form, pageEntitlementKeys: keys})} />
        {error && <div className="rounded-lg bg-rose-50 text-rose-700 px-3 py-2 text-xs">{error}</div>}
        <div className="grid grid-cols-2 gap-3"><button disabled={saving} onClick={() => void submit(true)} className="rounded-lg bg-[#9D2558] text-white py-2.5 text-sm font-semibold disabled:opacity-50">{saving ? 'Working...' : 'Create & Publish Plan'}</button><button disabled={saving} onClick={() => void submit(false)} className="rounded-lg border border-slate-300 text-slate-700 py-2.5 text-sm font-semibold disabled:opacity-50">Save as Draft</button></div>
      </div>
    </div>
  </div>;
};
