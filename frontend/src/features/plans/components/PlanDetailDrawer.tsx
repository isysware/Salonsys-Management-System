/**
 * SalonSys SaaS Platform Portal — Plan Detail & Versioning Drawer
 * 
 * Provides deep plan inspection, version history audit, module entitlement breakdown,
 * and immutable commercial version publishing with draft validation.
 */

import React, { useState, useEffect, useMemo } from 'react';
import { Plan, PlanVersion, Tenant, FeatureKey } from '../../../domain/types';
import { formatPKR, pkrToPaisaExact, paisaToRupees } from '../../../domain/calculations/money';
import { usePlatformStore } from '../../../store/PlatformStore';
import { plansApi } from '../../../api/domain';
import type { PageEntitlementRegistryEntry } from '../../../api/domain';
import { ApiError } from '../../../api/client';
import { PlanFirstInvoicePreview } from './PlanFirstInvoicePreview';
import { BulkPriceMigrationModal } from '../../subscriptions/components/BulkPriceMigrationModal';
import { PageEntitlementSelector } from './PageEntitlementSelector';
import {
  ALL_FEATURE_MODULES,
  FEATURE_DEPENDENCIES,
  FeatureDependency,
  FeatureModuleInfo,
} from '../../../domain/constants/featureModules';
import {
  X,
  Layers,
  History,
  Building,
  DollarSign,
  AlertCircle,
  CheckCircle2,
  Save,
  Trash2,
  Send,
  Sparkles,
  Lock,
  ArrowRight,
  ShieldCheck,
  Calendar,
  Info,
  Clock,
  Search,
  ChevronDown,
  ChevronRight,
  RotateCcw,
  AlertTriangle,
  Check,
  Plus,
  Gauge,
} from 'lucide-react';
import { isDateAfter } from '../../../domain/calculations/dates';
import { resolveEffectivePageKeys } from '../../../domain/constants/legacyPageExpansion';

interface PlanDetailDrawerProps {
  plan: Plan | null;
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'editor' | 'quotas' | 'history' | 'modules' | 'salons';
  tenants: Tenant[];
  featureModules?: FeatureModuleInfo[];
  pageRegistry?: PageEntitlementRegistryEntry[];
}

export const PlanDetailDrawer: React.FC<PlanDetailDrawerProps> = ({
  plan,
  isOpen,
  onClose,
  initialTab = 'editor',
  tenants,
  featureModules = ALL_FEATURE_MODULES,
  pageRegistry = [],
}) => {
  const { executeCommand, state, refreshFromBackend } = usePlatformStore();
  const [activeTab, setActiveTab] = useState<'editor' | 'quotas' | 'history' | 'modules' | 'salons'>(initialTab);
  const [isEditingDraft, setIsEditingDraft] = useState<boolean>(false);
  const [confirmPublishOpen, setConfirmPublishOpen] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [isBulkMigrationModalOpen, setIsBulkMigrationModalOpen] = useState<boolean>(false);
  const [migrateTargetVersionId, setMigrateTargetVersionId] = useState<string>('');

  // Draft form local states (in Rupees for readable input)
  const [monthlyRupees, setMonthlyRupees] = useState<string>('');
  const [annualRupees, setAnnualRupees] = useState<string>('');
  const [setupFeeRupees, setSetupFeeRupees] = useState<string>('');
  const [extraBranchRupees, setExtraBranchRupees] = useState<string>('');
  const [includedBranches, setIncludedBranches] = useState<number>(1);
  const [effectiveFrom, setEffectiveFrom] = useState<string>('');
  const [changeReason, setChangeReason] = useState<string>('');

  // Quotas local draft state
  const [draftMaxBranches, setDraftMaxBranches] = useState<number>(1);
  const [draftMaxStaff, setDraftMaxStaff] = useState<number>(8);
  const [draftMaxDevices, setDraftMaxDevices] = useState<number>(1);

  // Feature Entitlements local draft state
  const [draftModules, setDraftModules] = useState<FeatureKey[]>(
    plan?.draftVersion?.allowedModules ?? plan?.currentVersion?.allowedModules ?? []
  );
  const [draftPageKeys, setDraftPageKeys] = useState<string[]>(plan?.draftVersion?.pageEntitlementKeys ?? []);
  const [moduleSearchTerm, setModuleSearchTerm] = useState<string>('');
  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>({});

  useEffect(() => {
    // Reset to the requested tab every time the drawer opens (previously the
    // effect deps [initialTab, plan?.id] did not change on reopen, so the
    // drawer stayed on whatever tab was last active).
    if (isOpen) setActiveTab(initialTab);
  }, [isOpen, initialTab, plan?.id]);

  useEffect(() => {
    if (plan) {
      setDraftModules(plan.draftVersion?.allowedModules ?? plan.currentVersion?.allowedModules ?? []);
      setDraftPageKeys(plan.draftVersion?.pageEntitlementKeys ?? []);
    }
  }, [plan?.id, plan?.draftVersion?.versionNumber, plan?.draftVersion?.allowedModules, plan?.draftVersion?.pageEntitlementKeys]);

  useEffect(() => {
    if (!plan) return;

    if (plan.draftVersion) {
      setIsEditingDraft(true);
      setMonthlyRupees(paisaToRupees(plan.draftVersion.monthlyPricePaisa).toString());
      setAnnualRupees(paisaToRupees(plan.draftVersion.annualPricePaisa).toString());
      setSetupFeeRupees(paisaToRupees(plan.draftVersion.setupFeePaisa).toString());
      setExtraBranchRupees(paisaToRupees(plan.draftVersion.extraBranchMonthlyPricePaisa).toString());
      setIncludedBranches(plan.draftVersion.includedBranches);
      setEffectiveFrom(plan.draftVersion.effectiveFrom || state.simulationSettings.currentDate);
      setChangeReason(plan.draftVersion.changeReason || '');
      setDraftMaxBranches(plan.code === 'BASIC' ? 1 : (plan.draftVersion.maxBranches ?? (plan.currentVersion.maxBranches ?? 5)));
      setDraftMaxStaff(plan.draftVersion.maxStaff ?? (plan.currentVersion.maxStaff ?? 25));
      setDraftMaxDevices(plan.draftVersion.maxDevices ?? (plan.currentVersion.maxDevices ?? 3));
    } else if (plan.currentVersion) {
      setIsEditingDraft(false);
      const curr = plan.currentVersion;
      setMonthlyRupees(paisaToRupees(curr.monthlyPricePaisa).toString());
      setAnnualRupees(paisaToRupees(curr.annualPricePaisa).toString());
      setSetupFeeRupees(paisaToRupees(curr.setupFeePaisa).toString());
      setExtraBranchRupees(paisaToRupees(curr.extraBranchMonthlyPricePaisa).toString());
      setIncludedBranches(curr.includedBranches);
      setEffectiveFrom(state.simulationSettings.currentDate);
      setChangeReason('');
      setDraftMaxBranches(plan.code === 'BASIC' ? 1 : (curr.maxBranches ?? (plan.code === 'PRO' ? 20 : 5)));
      setDraftMaxStaff(curr.maxStaff ?? (plan.code === 'BASIC' ? 8 : (plan.code === 'PRO' ? 100 : 25)));
      setDraftMaxDevices(curr.maxDevices ?? (plan.code === 'BASIC' ? 1 : (plan.code === 'PRO' ? 10 : 3)));
    }
  }, [plan, state.simulationSettings.currentDate]);

  // IMPORTANT: All hooks must execute before any conditional early return.
  // filteredModulesByCategory is computed here (before the `!isOpen || !plan`
  // guard) so the hook count stays identical across open/closed renders.
  // Violating this previously caused "Rendered more hooks than during the
  // previous render" and a full blank-screen React crash when the drawer
  // was opened.
  const filteredModulesByCategory = useMemo(() => {
    const query = moduleSearchTerm.trim().toLowerCase();
    const result: { category: string; modules: FeatureModuleInfo[] }[] = [];

    const categories = [...new Set(featureModules.map((module) => module.category))];
    for (const cat of categories) {
      const mods = featureModules.filter((m) => {
        if (m.category !== cat) return false;
        if (!query) return true;
        return (
          m.name.toLowerCase().includes(query) ||
          m.description.toLowerCase().includes(query) ||
          m.key.toLowerCase().includes(query)
        );
      });
      if (mods.length > 0) {
        result.push({ category: cat, modules: mods });
      }
    }
    return result;
  }, [featureModules, moduleSearchTerm]);

  const effectivePageKeys = useMemo(() => {
    const version = plan?.draftVersion ?? plan?.currentVersion;
    return resolveEffectivePageKeys(version?.entitlementMode ?? 'PAGE_LEVEL', version?.pageEntitlementKeys, version?.allowedModules ?? [], pageRegistry);
  }, [pageRegistry, plan?.draftVersion?.pageEntitlementKeys, plan?.draftVersion?.allowedModules, plan?.currentVersion?.pageEntitlementKeys, plan?.currentVersion?.allowedModules]);

  if (!isOpen || !plan) return null;

  const currentVersion = plan.currentVersion;
  const isBasic = plan.code === 'BASIC';
  const hasDraft = Boolean(plan.draftVersion);

  // Recoverable guard: a plan without a published current version must show
  // a meaningful error instead of crashing the whole React tree.
  if (!currentVersion) {
    return (
      <div className="fixed inset-0 z-50 overflow-hidden bg-slate-900/40 backdrop-blur-sm flex justify-end">
        <div className="w-full max-w-3xl bg-white dark:bg-slate-900 h-full shadow-2xl flex flex-col border-l border-slate-200 dark:border-slate-800">
          <div className="p-6 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {plan.name} ({plan.code})
            </h2>
            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="p-6">
            <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 text-rose-800 dark:text-rose-300 text-xs flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <strong className="block">Plan version data unavailable.</strong>
                The published commercial version for this plan could not be loaded from the backend.
                Close this drawer and retry; if the problem persists, verify the plan records in PostgreSQL.
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Strict PKR currency parser helper
  const parseStrictPKRInput = (input: string, fieldName: string): { valid: boolean; paisa?: number; error?: string } => {
    const trimmed = input.trim();
    if (!trimmed) {
      return { valid: false, error: `${fieldName} is required.` };
    }
    if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
      return { valid: false, error: `${fieldName} must be a valid non-negative number with at most 2 decimal places. Non-numeric suffixes or negative values are not permitted.` };
    }
    try {
      return { valid: true, paisa: pkrToPaisaExact(trimmed) };
    } catch (error) {
      return { valid: false, error: error instanceof Error ? `${fieldName}: ${error.message}` : `${fieldName} is invalid.` };
    }
  };

  // Parse draft prices with strict validation
  const parsedMonthly = parseStrictPKRInput(monthlyRupees, 'Monthly subscription price');
  const parsedAnnual = parseStrictPKRInput(annualRupees, 'Annual subscription price');
  const parsedSetup = parseStrictPKRInput(setupFeeRupees, 'One-time setup fee');
  const parsedExtraBranch = isBasic
    ? { valid: true, paisa: 0 }
    : parseStrictPKRInput(extraBranchRupees, 'Additional branch monthly fee');

  const draftMonthlyPaisa = parsedMonthly.valid ? parsedMonthly.paisa! : 0;
  const draftAnnualPaisa = parsedAnnual.valid ? parsedAnnual.paisa! : 0;
  const draftSetupPaisa = parsedSetup.valid ? parsedSetup.paisa! : 0;
  const draftExtraBranchPaisa = parsedExtraBranch.valid ? parsedExtraBranch.paisa! : 0;

  // Suggested annual price helper
  const suggestedAnnualRupees = parsedMonthly.valid ? (parsedMonthly.paisa! / 100) * 12 : 0;

  // Validation errors
  const validationErrors: string[] = [];
  if (!parsedMonthly.valid) validationErrors.push(parsedMonthly.error!);
  if (!parsedAnnual.valid) validationErrors.push(parsedAnnual.error!);
  if (!parsedSetup.valid) validationErrors.push(parsedSetup.error!);
  if (!parsedExtraBranch.valid) validationErrors.push(parsedExtraBranch.error!);
  if (includedBranches < 1 || !Number.isInteger(includedBranches)) {
    validationErrors.push('Included branches must be an integer of at least 1.');
  }
  if (!effectiveFrom) {
    validationErrors.push('Effective-from date is required.');
  }

  // Filter salons assigned to this plan
  const assignedTenants = (tenants || []).filter((t) => t.contractPlanCode === plan.code);

  // Module Entitlement Derived Values & Handlers
  const publishedModules = currentVersion?.allowedModules ?? [];
  const activeModulesToDisplay = hasDraft ? draftModules : publishedModules;
  const enabledCount = activeModulesToDisplay.length;
  const disabledCount = 20 - enabledCount;

  // Comparison vs published
  const addedFromPublished = activeModulesToDisplay.filter((k) => !publishedModules.includes(k));
  const removedFromPublished = publishedModules.filter((k) => !activeModulesToDisplay.includes(k));
  const pendingChangesCount = addedFromPublished.length + removedFromPublished.length;

  // Comparison vs saved draft
  const savedDraftModules = plan?.draftVersion?.allowedModules ?? [];
  const hasUnsavedLocalEntitlementChanges =
    hasDraft &&
    (draftModules.length !== savedDraftModules.length ||
      draftModules.some((k) => !savedDraftModules.includes(k)) ||
      savedDraftModules.some((k) => !draftModules.includes(k)) ||
      draftPageKeys.some((k) => !(plan?.draftVersion?.pageEntitlementKeys ?? []).includes(k)) ||
      (plan?.draftVersion?.pageEntitlementKeys ?? []).some((k) => !draftPageKeys.includes(k)));

  const toggleModule = (key: FeatureKey) => {
    if (!hasDraft) return;
    setDraftModules((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleSaveEntitlementsDraft = async () => {
    if (!plan) return;
    try {
      const mode = plan.draftVersion?.entitlementMode ?? plan.currentVersion.entitlementMode ?? 'LEGACY_MODULES';
      await plansApi.updateDraft(plan.code, { entitlementMode: mode, allowedModules: draftModules, registryVersion: mode === 'PAGE_LEVEL' ? (plan.draftVersion?.registryVersion ?? plan.currentVersion.registryVersion ?? 1) : undefined, pageEntitlementKeys: mode === 'PAGE_LEVEL' ? draftPageKeys : [] });
      await refreshFromBackend();
      setFeedback({ type: 'success', message: 'Entitlement changes saved to plan draft.' });
    } catch (err) {
      setFeedback({ type: 'error', message: err instanceof ApiError ? err.message : 'Failed to save entitlements draft.' });
    }
  };

  const handleResetEntitlements = () => {
    if (!plan) return;
    setDraftModules(plan.draftVersion?.allowedModules ?? plan.currentVersion.allowedModules);
    setDraftPageKeys(plan.draftVersion?.pageEntitlementKeys ?? []);
    setFeedback({ type: 'success', message: 'Local toggle changes reset to last saved state.' });
  };

  // Quota Comparison & Draft Handlers
  const savedDraftMaxBranches = plan?.draftVersion?.maxBranches ?? currentVersion.maxBranches ?? (isBasic ? 1 : 5);
  const savedDraftMaxStaff = plan?.draftVersion?.maxStaff ?? currentVersion.maxStaff ?? (isBasic ? 8 : (plan?.code === 'PRO' ? 100 : 25));
  const savedDraftMaxDevices = plan?.draftVersion?.maxDevices ?? currentVersion.maxDevices ?? (isBasic ? 1 : (plan?.code === 'PRO' ? 10 : 3));

  const hasUnsavedLocalQuotaChanges =
    hasDraft &&
    (draftMaxBranches !== savedDraftMaxBranches ||
      draftMaxStaff !== savedDraftMaxStaff ||
      draftMaxDevices !== savedDraftMaxDevices);

  const handleSaveQuotasDraft = async () => {
    if (!plan) return;
    if (isBasic && draftMaxBranches !== 1) {
      setFeedback({ type: 'error', message: 'Basic plan is strictly locked to 1 branch.' });
      return;
    }
    if (draftMaxBranches < 1 || !Number.isInteger(draftMaxBranches)) {
      setFeedback({ type: 'error', message: 'Maximum branches must be a positive integer.' });
      return;
    }
    if (draftMaxStaff < 1 || !Number.isInteger(draftMaxStaff)) {
      setFeedback({ type: 'error', message: 'Maximum staff must be a positive integer.' });
      return;
    }
    if (draftMaxDevices < 1 || !Number.isInteger(draftMaxDevices)) {
      setFeedback({ type: 'error', message: 'Maximum devices must be a positive integer.' });
      return;
    }

    try {
      await plansApi.updateDraft(plan.code, {
        entitlementMode: plan.draftVersion?.entitlementMode ?? plan.currentVersion.entitlementMode ?? 'LEGACY_MODULES',
        maxBranches: draftMaxBranches,
        maxStaff: draftMaxStaff,
        maxDevices: draftMaxDevices,
      });
      setFeedback({ type: 'success', message: 'Resource quota limits saved to plan draft.' });
    } catch (err) {
      setFeedback({ type: 'error', message: err instanceof ApiError ? err.message : 'Failed to save quotas draft.' });
    }
  };

  const handleResetQuotas = () => {
    if (!plan) return;
    setDraftMaxBranches(plan.code === 'BASIC' ? 1 : savedDraftMaxBranches);
    setDraftMaxStaff(savedDraftMaxStaff);
    setDraftMaxDevices(savedDraftMaxDevices);
    setFeedback({ type: 'success', message: 'Local quota inputs reset to last saved draft state.' });
  };

  const handleCloseAttempt = () => {
    if (hasUnsavedLocalEntitlementChanges || hasUnsavedLocalQuotaChanges) {
      if (
        !window.confirm(
          'You have unsaved local draft changes (feature toggles or resource quotas). Discard changes and close?'
        )
      ) {
        return;
      }
    }
    onClose();
  };

  const toggleCategoryCollapse = (category: string) => {
    setCollapsedCategories((prev) => ({
      ...prev,
      [category]: !prev[category],
    }));
  };

  const getMissingDependencies = (key: FeatureKey, currentActiveKeys: FeatureKey[]): FeatureDependency[] => {
    const deps = FEATURE_DEPENDENCIES[key] || [];
    return deps.filter((d) => !currentActiveKeys.includes(d.requiredFeature));
  };

  const handleStartDraft = async () => {
    try {
      await plansApi.createDraft(plan.code);
      await refreshFromBackend();
      setIsEditingDraft(true);
      setFeedback({ type: 'success', message: 'New plan version draft initiated.' });
    } catch (err) {
      setFeedback({ type: 'error', message: err instanceof ApiError ? err.message : 'Failed to create draft.' });
    }
  };

  const handleSaveDraft = async () => {
    if (validationErrors.length > 0) {
      setFeedback({ type: 'error', message: validationErrors[0] });
      return;
    }
    try {
      await plansApi.updateDraft(plan.code, {
        monthlyPricePaisa: draftMonthlyPaisa,
        annualPricePaisa: draftAnnualPaisa,
        setupFeePaisa: draftSetupPaisa,
        extraBranchMonthlyPricePaisa: draftExtraBranchPaisa,
        includedBranches,
        effectiveFrom,
        changeReason,
        allowedModules: draftModules,
        registryVersion: (plan.draftVersion?.entitlementMode ?? plan.currentVersion.entitlementMode) === 'PAGE_LEVEL' ? (plan.draftVersion?.registryVersion ?? plan.currentVersion.registryVersion ?? 1) : undefined,
        pageEntitlementKeys: (plan.draftVersion?.entitlementMode ?? plan.currentVersion.entitlementMode) === 'PAGE_LEVEL' ? draftPageKeys : [],
        maxBranches: draftMaxBranches,
        maxStaff: draftMaxStaff,
        maxDevices: draftMaxDevices,
      });
      await refreshFromBackend();
      setFeedback({ type: 'success', message: 'Draft changes saved to PostgreSQL.' });
    } catch (err) {
      setFeedback({ type: 'error', message: err instanceof ApiError ? err.message : 'Failed to save draft.' });
    }
  };

  const handleDiscardDraft = async () => {
    if (!window.confirm('Are you sure you want to discard this draft? Unsaved changes will be lost.')) {
      return;
    }
    try {
      await plansApi.discardDraft(plan.code);
      setIsEditingDraft(false);
      setFeedback({ type: 'success', message: 'Draft discarded.' });
    } catch (err) {
      setFeedback({ type: 'error', message: err instanceof ApiError ? err.message : 'Failed to discard draft.' });
    }
  };

  const handlePublishConfirm = async () => {
    if (validationErrors.length > 0) {
      setFeedback({ type: 'error', message: validationErrors[0] });
      setConfirmPublishOpen(false);
      return;
    }

    if (!changeReason || changeReason.trim().length === 0) {
      setFeedback({ type: 'error', message: 'A mandatory change reason is required to publish.' });
      setConfirmPublishOpen(false);
      return;
    }

    try {
      await plansApi.updateDraft(plan.code, {
        monthlyPricePaisa: draftMonthlyPaisa,
        annualPricePaisa: draftAnnualPaisa,
        setupFeePaisa: draftSetupPaisa,
        extraBranchMonthlyPricePaisa: draftExtraBranchPaisa,
        includedBranches,
        effectiveFrom,
        changeReason: changeReason.trim(),
        allowedModules: draftModules,
        registryVersion: 1,
        pageEntitlementKeys: draftPageKeys,
        maxBranches: draftMaxBranches,
        maxStaff: draftMaxStaff,
        maxDevices: draftMaxDevices,
      });
      await plansApi.publishDraft(plan.code, {
        effectiveFrom,
        changeReason: changeReason.trim(),
      });
      setConfirmPublishOpen(false);
      setIsEditingDraft(false);
      setFeedback({ type: 'success', message: 'Plan version published to PostgreSQL.' });
    } catch (err) {
      setConfirmPublishOpen(false);
      setFeedback({ type: 'error', message: err instanceof ApiError ? err.message : 'Failed to publish plan version.' });
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-slate-900/40 backdrop-blur-sm flex justify-end animate-in fade-in duration-200">
      <div className="w-full max-w-3xl bg-white dark:bg-slate-900 h-full shadow-2xl flex flex-col border-l border-slate-200 dark:border-slate-800">
        {/* Drawer Header */}
        <div className="p-6 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-900/50">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold px-2 py-0.5 rounded bg-[#9D2558]/10 text-[#9D2558] border border-[#9D2558]/20 font-mono">
                {plan.code}
              </span>
              <span className="text-xs text-slate-500 font-mono">
                Current: v{currentVersion.versionNumber}.0
              </span>
              {hasDraft && (
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300">
                  Draft v{(plan.draftVersion?.versionNumber || currentVersion.versionNumber + 1)}.0
                </span>
              )}
            </div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 mt-1">
              {plan.name}
            </h2>
          </div>

          <button
            onClick={handleCloseAttempt}
            className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-200 dark:border-slate-800 px-6 gap-2 bg-slate-50/20 dark:bg-slate-900/20 overflow-x-auto">
          <button
            onClick={() => setActiveTab('editor')}
            className={`py-3 px-3 text-xs font-semibold border-b-2 transition-all flex items-center gap-1.5 shrink-0 ${activeTab === 'editor'
                ? 'border-[#9D2558] text-[#9D2558]'
                : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
          >
            <DollarSign className="w-4 h-4" />
            <span>Commercial Pricing & Editor</span>
          </button>

          <button
            onClick={() => setActiveTab('quotas')}
            className={`py-3 px-3 text-xs font-semibold border-b-2 transition-all flex items-center gap-1.5 shrink-0 ${activeTab === 'quotas'
                ? 'border-[#9D2558] text-[#9D2558]'
                : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
          >
            <Gauge className="w-4 h-4" />
            <span>Usage & Limits</span>
          </button>

          <button
            onClick={() => setActiveTab('modules')}
            className={`py-3 px-3 text-xs font-semibold border-b-2 transition-all flex items-center gap-1.5 shrink-0 ${activeTab === 'modules'
                ? 'border-[#9D2558] text-[#9D2558]'
                : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
          >
            <Layers className="w-4 h-4" />
          <span>Module Entitlements · Page Access ({effectivePageKeys.length}/{pageRegistry.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('history')}
            className={`py-3 px-3 text-xs font-semibold border-b-2 transition-all flex items-center gap-1.5 shrink-0 ${activeTab === 'history'
                ? 'border-[#9D2558] text-[#9D2558]'
                : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
          >
            <History className="w-4 h-4" />
            <span>Version History ({(plan.versions || []).length})</span>
          </button>

          <button
            onClick={() => setActiveTab('salons')}
            className={`py-3 px-3 text-xs font-semibold border-b-2 transition-all flex items-center gap-1.5 shrink-0 ${activeTab === 'salons'
                ? 'border-[#9D2558] text-[#9D2558]'
                : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
          >
            <Building className="w-4 h-4" />
            <span>Subscribed Salons ({assignedTenants.length})</span>
          </button>
        </div>

        {/* Feedback alert */}
        {feedback && (
          <div
            className={`mx-6 mt-4 p-3 rounded-lg text-xs flex items-center justify-between ${feedback.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : 'bg-rose-50 text-rose-800 border border-rose-200'
              }`}
          >
            <div className="flex items-center gap-2">
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{feedback.message}</span>
            </div>
            <button
              onClick={() => setFeedback(null)}
              className="text-slate-400 hover:text-slate-600 ml-2"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Drawer Body (Scrollable) */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* TAB 1: COMMERCIAL PRICING & EDITOR */}
          {activeTab === 'editor' && (
            <div className="space-y-6">
              {/* Draft Status Banner */}
              {isEditingDraft ? (
                <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                      <strong className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                        Draft Mode Active — Version {(plan.draftVersion?.versionNumber || currentVersion.versionNumber + 1)}.0
                      </strong>
                    </div>
                    <span className="text-[11px] font-mono text-amber-700 dark:text-amber-400 bg-amber-100 dark:bg-amber-900/50 px-2 py-0.5 rounded">
                      Unpublished Staging
                    </span>
                  </div>
                  <p className="text-xs text-amber-800/90 dark:text-amber-300/90 leading-relaxed">
                    You are editing an isolated draft version. Any pricing changes will only take effect for future salon onboardings once you publish. Existing salon clients will continue using their historical agreed contract rate.
                  </p>
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60 flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Viewing Published Catalogue Version v{currentVersion.versionNumber}.0
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      Published on {currentVersion.effectiveFrom}. To change commercial pricing, create an immutable draft version.
                    </div>
                  </div>
                  <button
                    onClick={handleStartDraft}
                    className="py-2 px-3 text-xs font-semibold text-white bg-[#9D2558] hover:bg-[#851C47] rounded-lg shadow-sm transition-colors flex items-center gap-1.5 shrink-0"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Create New Version Draft</span>
                  </button>
                </div>
              )}

              {/* Form Controls */}
              <div className="space-y-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  {isEditingDraft ? 'Commercial Terms Configuration' : 'Current Published Commercial Terms'}
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Monthly Subscription Price */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Monthly Recurring Price (PKR)
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-2.5 text-xs text-slate-400 font-mono">
                        PKR
                      </span>
                      <input
                        type="number"
                        min="0"
                        step="100"
                        disabled={!isEditingDraft}
                        value={monthlyRupees}
                        onChange={(e) => setMonthlyRupees(e.target.value)}
                        className="w-full pl-12 pr-3 py-2 text-xs font-mono font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-[#9D2558] disabled:bg-slate-100 disabled:text-slate-500"
                      />
                    </div>
                    <span className="text-[10px] text-slate-400 mt-1 block">
                      Contracted monthly subscription rate for 1 salon.
                    </span>
                  </div>

                  {/* Annual Subscription Price */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Annual Price (PKR)
                      </label>
                      {isEditingDraft && (
                        <button
                          type="button"
                          onClick={() => setAnnualRupees(suggestedAnnualRupees.toString())}
                          className="text-[10px] text-[#9D2558] hover:underline"
                        >
                          Use 12x Monthly (PKR {suggestedAnnualRupees.toLocaleString()})
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <span className="absolute left-3 top-2.5 text-xs text-slate-400 font-mono">
                        PKR
                      </span>
                      <input
                        type="number"
                        min="0"
                        step="1000"
                        disabled={!isEditingDraft}
                        value={annualRupees}
                        onChange={(e) => setAnnualRupees(e.target.value)}
                        className="w-full pl-12 pr-3 py-2 text-xs font-mono font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-[#9D2558] disabled:bg-slate-100 disabled:text-slate-500"
                      />
                    </div>
                    <span className="text-[10px] text-slate-400 mt-1 block">
                      Standard undiscounted 12-month contract billing.
                    </span>
                  </div>

                  {/* One-Time Setup Fee */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      One-Time Onboarding / Setup Fee (PKR)
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-2.5 text-xs text-slate-400 font-mono">
                        PKR
                      </span>
                      <input
                        type="number"
                        min="0"
                        step="500"
                        disabled={!isEditingDraft}
                        value={setupFeeRupees}
                        onChange={(e) => setSetupFeeRupees(e.target.value)}
                        className="w-full pl-12 pr-3 py-2 text-xs font-mono font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-[#9D2558] disabled:bg-slate-100 disabled:text-slate-500"
                      />
                    </div>
                    <span className="text-[10px] text-slate-400 mt-1 block">
                      Billed on first invoice only; strictly excluded from MRR/ARR.
                    </span>
                  </div>

                  {/* Additional Branch Monthly Price */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Additional Branch Monthly Rate (PKR)
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-2.5 text-xs text-slate-400 font-mono">
                        PKR
                      </span>
                      <input
                        type="number"
                        min="0"
                        step="500"
                        disabled={!isEditingDraft || isBasic}
                        value={isBasic ? '0' : extraBranchRupees}
                        onChange={(e) => setExtraBranchRupees(e.target.value)}
                        className="w-full pl-12 pr-3 py-2 text-xs font-mono font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-[#9D2558] disabled:bg-slate-100 disabled:text-slate-500"
                      />
                    </div>
                    <span className="text-[10px] text-slate-400 mt-1 block">
                      {isBasic
                        ? 'Additional branches are strictly disallowed on Basic.'
                        : 'Charged per additional branch per month.'}
                    </span>
                  </div>

                  {/* Included Branches */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Included Branches
                    </label>
                    <input
                      type="number"
                      min="1"
                      disabled={!isEditingDraft}
                      value={includedBranches}
                      onChange={(e) => setIncludedBranches(parseInt(e.target.value) || 1)}
                      className="w-full px-3 py-2 text-xs font-mono font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-[#9D2558] disabled:bg-slate-100 disabled:text-slate-500"
                    />
                    <span className="text-[10px] text-slate-400 mt-1 block">
                      Number of branches covered by base monthly subscription.
                    </span>
                  </div>

                  {/* Effective From Date */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Effective-From Date
                    </label>
                    <input
                      type="date"
                      disabled={!isEditingDraft}
                      value={effectiveFrom}
                      onChange={(e) => setEffectiveFrom(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-[#9D2558] disabled:bg-slate-100 disabled:text-slate-500"
                    />
                    <span className="text-[10px] text-slate-400 mt-1 block">
                      Date this catalogue version takes effect for new signups.
                    </span>
                  </div>

                  {/* Change Reason (Required when publishing) */}
                  {isEditingDraft && (
                    <div className="col-span-1 sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Revision Reason <span className="text-rose-500">*</span>
                      </label>
                      <textarea
                        rows={2}
                        placeholder="State the business rationale for this price adjustment (e.g., Annual inflation adjustment, upgraded feature capacity, corporate pricing review)..."
                        value={changeReason}
                        onChange={(e) => setChangeReason(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-[#9D2558]"
                      />
                      <span className="text-[10px] text-slate-400 mt-0.5 block">
                        Mandatory audit requirement for immutable version publishing.
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Price Diff Comparison (if draft exists) */}
              {isEditingDraft && (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/80 space-y-3">
                  <h5 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                    <ArrowRight className="w-3.5 h-3.5 text-[#9D2558]" />
                    <span>Commercial Comparison: Published vs Proposed Draft</span>
                  </h5>

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500 text-[11px]">
                          <th className="py-2">Price Component</th>
                          <th className="py-2">Current v{currentVersion.versionNumber}.0</th>
                          <th className="py-2">Draft v{(plan.draftVersion?.versionNumber || currentVersion.versionNumber + 1)}.0</th>
                          <th className="py-2">Variance</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                        <tr>
                          <td className="py-2 text-slate-600 dark:text-slate-400 font-sans">Monthly Fee</td>
                          <td className="py-2">{formatPKR(currentVersion.monthlyPricePaisa)}</td>
                          <td className="py-2 font-bold text-slate-900 dark:text-slate-100">{formatPKR(draftMonthlyPaisa)}</td>
                          <td className="py-2">
                            {draftMonthlyPaisa === currentVersion.monthlyPricePaisa ? (
                              <span className="text-slate-400">No change</span>
                            ) : draftMonthlyPaisa > currentVersion.monthlyPricePaisa ? (
                              <span className="text-rose-600">+{formatPKR(draftMonthlyPaisa - currentVersion.monthlyPricePaisa)}</span>
                            ) : (
                              <span className="text-emerald-600">-{formatPKR(currentVersion.monthlyPricePaisa - draftMonthlyPaisa)}</span>
                            )}
                          </td>
                        </tr>
                        <tr>
                          <td className="py-2 text-slate-600 dark:text-slate-400 font-sans">Annual Fee</td>
                          <td className="py-2">{formatPKR(currentVersion.annualPricePaisa)}</td>
                          <td className="py-2 font-bold text-slate-900 dark:text-slate-100">{formatPKR(draftAnnualPaisa)}</td>
                          <td className="py-2">
                            {draftAnnualPaisa === currentVersion.annualPricePaisa ? (
                              <span className="text-slate-400">No change</span>
                            ) : (
                              <span className="text-slate-600">{formatPKR(draftAnnualPaisa - currentVersion.annualPricePaisa)}</span>
                            )}
                          </td>
                        </tr>
                        <tr>
                          <td className="py-2 text-slate-600 dark:text-slate-400 font-sans">Setup Fee</td>
                          <td className="py-2">{formatPKR(currentVersion.setupFeePaisa)}</td>
                          <td className="py-2 font-bold text-slate-900 dark:text-slate-100">{formatPKR(draftSetupPaisa)}</td>
                          <td className="py-2">
                            {draftSetupPaisa === currentVersion.setupFeePaisa ? (
                              <span className="text-slate-400">No change</span>
                            ) : (
                              <span className="text-slate-600">{formatPKR(draftSetupPaisa - currentVersion.setupFeePaisa)}</span>
                            )}
                          </td>
                        </tr>
                        {!isBasic && (
                          <tr>
                            <td className="py-2 text-slate-600 dark:text-slate-400 font-sans">Extra Branch / mo</td>
                            <td className="py-2">{formatPKR(currentVersion.extraBranchMonthlyPricePaisa)}</td>
                            <td className="py-2 font-bold text-slate-900 dark:text-slate-100">{formatPKR(draftExtraBranchPaisa)}</td>
                            <td className="py-2">
                              {draftExtraBranchPaisa === currentVersion.extraBranchMonthlyPricePaisa ? (
                                <span className="text-slate-400">No change</span>
                              ) : (
                                <span className="text-slate-600">{formatPKR(draftExtraBranchPaisa - currentVersion.extraBranchMonthlyPricePaisa)}</span>
                              )}
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* First Invoice Preview Box */}
              <PlanFirstInvoicePreview
                planCode={plan.code}
                monthlyPricePaisa={isEditingDraft ? draftMonthlyPaisa : currentVersion.monthlyPricePaisa}
                annualPricePaisa={isEditingDraft ? draftAnnualPaisa : currentVersion.annualPricePaisa}
                setupFeePaisa={isEditingDraft ? draftSetupPaisa : currentVersion.setupFeePaisa}
                extraBranchPricePaisa={isEditingDraft ? draftExtraBranchPaisa : currentVersion.extraBranchMonthlyPricePaisa}
                includedBranches={isEditingDraft ? includedBranches : currentVersion.includedBranches}
                planName={plan.name}
                isBasic={isBasic}
              />

              {/* Action Buttons in Editor Tab */}
              {isEditingDraft ? (
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                  <button
                    onClick={handleDiscardDraft}
                    className="py-2 px-3 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/30 dark:text-rose-300 rounded-lg transition-colors flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Discard Draft</span>
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleSaveDraft}
                      className="py-2 px-4 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 rounded-lg transition-colors flex items-center gap-1.5"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Save Draft</span>
                    </button>

                    <button
                      onClick={() => setConfirmPublishOpen(true)}
                      className="py-2 px-4 text-xs font-semibold text-white bg-gradient-to-r from-[#9D2558] to-[#851C47] hover:from-[#851C47] hover:to-[#550C2C] rounded-lg shadow-sm transition-all flex items-center gap-1.5"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Publish New Version</span>
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          )}

          {/* TAB: USAGE & LIMITS (QUOTAS) */}
          {activeTab === 'quotas' && (
            <div className="space-y-6">
              {/* Demo Policy Callout Banner */}
              <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    <strong className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                      Provisional Resource Limits
                    </strong>
                  </div>
                  <span className="text-[10px] font-semibold font-mono text-amber-800 bg-amber-100 dark:bg-amber-900/60 dark:text-amber-300 px-2.5 py-0.5 rounded-full border border-amber-200 dark:border-amber-800">
                    Demo Policy — Pending Commercial Approval
                  </span>
                </div>
                <p className="text-xs text-amber-800/90 dark:text-amber-300/90 leading-relaxed">
                  Resource quotas (maximum branches, staff headcount, and active POS/terminal devices) are provisionally established for demonstration, capacity planning, and platform elasticity modelling. Formal commercial SLA caps will be confirmed in a subsequent release.
                </p>
              </div>

              {/* Branch Rules Baseline */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Approved Branch Commercial Model
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-3 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
                    <span className="text-[11px] text-slate-400 block">Base Subscription Included Branches</span>
                    <strong className="text-sm font-mono text-slate-900 dark:text-slate-100">
                      {isEditingDraft ? includedBranches : currentVersion.includedBranches} {includedBranches === 1 ? 'Branch' : 'Branches'} Included
                    </strong>
                    <span className="text-[10px] text-slate-400 block mt-0.5">
                      Fixed by commercial contract baseline.
                    </span>
                  </div>

                  <div className="p-3 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
                    <span className="text-[11px] text-slate-400 block">Additional Branch Monthly Fee</span>
                    <strong className="text-sm font-mono text-slate-900 dark:text-slate-100">
                      {isBasic ? 'PKR 0 (Not permitted on Basic)' : `${formatPKR(isEditingDraft ? draftExtraBranchPaisa : currentVersion.extraBranchMonthlyPricePaisa)} / mo`}
                    </strong>
                    <span className="text-[10px] text-slate-400 block mt-0.5">
                      {isBasic ? 'Basic tier does not support multi-branch expansion.' : 'Billed monthly per active branch added.'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Resource Quota Inputs */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    {hasDraft ? 'Draft Quota Configuration' : 'Published Quota Thresholds'}
                  </h4>
                  {hasDraft && (
                    <span className="text-xs text-amber-700 dark:text-amber-400 font-medium">
                      Editable in current draft
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {/* Maximum Branches */}
                  <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Maximum Branches
                      </label>
                      <Building className="w-4 h-4 text-slate-400" />
                    </div>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      disabled={!hasDraft || isBasic}
                      value={draftMaxBranches}
                      onChange={(e) => setDraftMaxBranches(parseInt(e.target.value, 10) || 1)}
                      className="w-full px-3 py-2 text-sm font-mono font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-[#9D2558] disabled:bg-slate-100 disabled:text-slate-500"
                    />
                    <span className="text-[10px] text-slate-400 block leading-tight">
                      {isBasic ? 'Basic tier strictly locked to 1 branch.' : 'Ceiling on physical locations.'}
                    </span>
                  </div>

                  {/* Maximum Staff */}
                  <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Max Staff Headcount
                      </label>
                      <Layers className="w-4 h-4 text-slate-400" />
                    </div>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      disabled={!hasDraft}
                      value={draftMaxStaff}
                      onChange={(e) => setDraftMaxStaff(parseInt(e.target.value, 10) || 1)}
                      className="w-full px-3 py-2 text-sm font-mono font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-[#9D2558] disabled:bg-slate-100 disabled:text-slate-500"
                    />
                    <span className="text-[10px] text-slate-400 block leading-tight">
                      Stylists, managers and assistants.
                    </span>
                  </div>

                  {/* Maximum Devices */}
                  <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Max Active Devices
                      </label>
                      <Gauge className="w-4 h-4 text-slate-400" />
                    </div>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      disabled={!hasDraft}
                      value={draftMaxDevices}
                      onChange={(e) => setDraftMaxDevices(parseInt(e.target.value, 10) || 1)}
                      className="w-full px-3 py-2 text-sm font-mono font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-[#9D2558] disabled:bg-slate-100 disabled:text-slate-500"
                    />
                    <span className="text-[10px] text-slate-400 block leading-tight">
                      Concurrent POS registers and tablets.
                    </span>
                  </div>
                </div>
              </div>

              {/* Quotas Variance Comparison (if draft exists) */}
              {hasDraft && (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/80 space-y-3">
                  <h5 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                    <ArrowRight className="w-3.5 h-3.5 text-[#9D2558]" />
                    <span>Resource Quota Variance: Published vs Proposed</span>
                  </h5>

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500 text-[11px]">
                          <th className="py-2">Resource Dimension</th>
                          <th className="py-2">Published v{currentVersion.versionNumber}.0</th>
                          <th className="py-2">Draft v{(plan.draftVersion?.versionNumber || currentVersion.versionNumber + 1)}.0</th>
                          <th className="py-2">Variance</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                        <tr>
                          <td className="py-2 text-slate-600 dark:text-slate-400 font-sans">Max Branches</td>
                          <td className="py-2">{currentVersion.maxBranches ?? (isBasic ? 1 : 5)}</td>
                          <td className="py-2 font-bold text-slate-900 dark:text-slate-100">{draftMaxBranches}</td>
                          <td className="py-2">
                            {draftMaxBranches === (currentVersion.maxBranches ?? (isBasic ? 1 : 5)) ? (
                              <span className="text-slate-400">No change</span>
                            ) : draftMaxBranches > (currentVersion.maxBranches ?? (isBasic ? 1 : 5)) ? (
                              <span className="text-emerald-600">+{draftMaxBranches - (currentVersion.maxBranches ?? (isBasic ? 1 : 5))} branches</span>
                            ) : (
                              <span className="text-rose-600">-{(currentVersion.maxBranches ?? (isBasic ? 1 : 5)) - draftMaxBranches} branches</span>
                            )}
                          </td>
                        </tr>
                        <tr>
                          <td className="py-2 text-slate-600 dark:text-slate-400 font-sans">Max Staff Headcount</td>
                          <td className="py-2">{currentVersion.maxStaff ?? (isBasic ? 8 : (plan.code === 'PRO' ? 100 : 25))}</td>
                          <td className="py-2 font-bold text-slate-900 dark:text-slate-100">{draftMaxStaff}</td>
                          <td className="py-2">
                            {draftMaxStaff === (currentVersion.maxStaff ?? (isBasic ? 8 : (plan.code === 'PRO' ? 100 : 25))) ? (
                              <span className="text-slate-400">No change</span>
                            ) : draftMaxStaff > (currentVersion.maxStaff ?? (isBasic ? 8 : (plan.code === 'PRO' ? 100 : 25))) ? (
                              <span className="text-emerald-600">+{draftMaxStaff - (currentVersion.maxStaff ?? (isBasic ? 8 : (plan.code === 'PRO' ? 100 : 25)))} staff</span>
                            ) : (
                              <span className="text-rose-600">-{(currentVersion.maxStaff ?? (isBasic ? 8 : (plan.code === 'PRO' ? 100 : 25))) - draftMaxStaff} staff</span>
                            )}
                          </td>
                        </tr>
                        <tr>
                          <td className="py-2 text-slate-600 dark:text-slate-400 font-sans">Max Active Devices</td>
                          <td className="py-2">{currentVersion.maxDevices ?? (isBasic ? 1 : (plan.code === 'PRO' ? 10 : 3))}</td>
                          <td className="py-2 font-bold text-slate-900 dark:text-slate-100">{draftMaxDevices}</td>
                          <td className="py-2">
                            {draftMaxDevices === (currentVersion.maxDevices ?? (isBasic ? 1 : (plan.code === 'PRO' ? 10 : 3))) ? (
                              <span className="text-slate-400">No change</span>
                            ) : draftMaxDevices > (currentVersion.maxDevices ?? (isBasic ? 1 : (plan.code === 'PRO' ? 10 : 3))) ? (
                              <span className="text-emerald-600">+{draftMaxDevices - (currentVersion.maxDevices ?? (isBasic ? 1 : (plan.code === 'PRO' ? 10 : 3)))} devices</span>
                            ) : (
                              <span className="text-rose-600">-{(currentVersion.maxDevices ?? (isBasic ? 1 : (plan.code === 'PRO' ? 10 : 3))) - draftMaxDevices} devices</span>
                            )}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Action Buttons in Quotas Tab */}
              {hasDraft ? (
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    {hasUnsavedLocalQuotaChanges && (
                      <button
                        onClick={handleResetQuotas}
                        className="py-2 px-3 text-xs font-semibold text-slate-700 dark:text-slate-300 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 rounded-lg transition-colors flex items-center gap-1.5"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reset Quotas</span>
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleSaveQuotasDraft}
                      disabled={!hasUnsavedLocalQuotaChanges}
                      className="py-2 px-4 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors flex items-center gap-1.5"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Save Quota Adjustments</span>
                    </button>

                    <button
                      onClick={() => setConfirmPublishOpen(true)}
                      className="py-2 px-4 text-xs font-semibold text-white bg-gradient-to-r from-[#9D2558] to-[#851C47] hover:from-[#851C47] hover:to-[#550C2C] rounded-lg shadow-sm transition-all flex items-center gap-1.5"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Publish New Version</span>
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          )}

          {/* TAB 2: VERSION HISTORY */}
          {activeTab === 'history' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Immutable Published Version Register
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Published plan versions cannot be altered or hard deleted. Historical records remain permanently auditable.
                  </p>
                </div>
                <span className="text-xs font-mono font-semibold text-slate-700 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded">
                  {(plan.versions || []).length} {(plan.versions || []).length === 1 ? 'Version' : 'Versions'}
                </span>
              </div>

              <div className="space-y-3">
                {[...(plan.versions || [])]
                  .sort((a, b) => b.versionNumber - a.versionNumber)
                  .map((ver) => {
                    const isCurrent = ver.id === currentVersion.id;
                    return (
                      <div
                        key={ver.id}
                        className={`p-4 rounded-xl border transition-all ${isCurrent
                            ? 'bg-slate-50/90 dark:bg-slate-800/60 border-[#9D2558]/40 shadow-sm'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                          }`}
                      >
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                              Version {ver.versionNumber}.0
                            </span>
                            {isCurrent && (
                              <span className="text-[10px] font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300 px-2 py-0.5 rounded-full flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Current Catalogue Version</span>
                              </span>
                            )}
                            {!isCurrent && isDateAfter(ver.effectiveFrom, state.simulationSettings.currentDate) && (
                              <span className="text-[10px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 px-2 py-0.5 rounded-full flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                <span>Scheduled</span>
                              </span>
                            )}
                          </div>
                          <span className="text-xs text-slate-500 font-mono">
                            Effective from {ver.effectiveFrom}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-2 text-xs border-y border-slate-100 dark:border-slate-800 font-mono tabular-nums">
                          <div>
                            <span className="text-[11px] text-slate-600 dark:text-slate-300 block font-sans">Monthly:</span>
                            <span className="font-bold text-slate-800 dark:text-slate-200">{formatPKR(ver.monthlyPricePaisa)}</span>
                          </div>
                          <div>
                            <span className="text-[11px] text-slate-600 dark:text-slate-300 block font-sans">Annual:</span>
                            <span className="font-bold text-slate-800 dark:text-slate-200">{formatPKR(ver.annualPricePaisa)}</span>
                          </div>
                          <div>
                            <span className="text-[11px] text-slate-600 dark:text-slate-300 block font-sans">Setup Fee:</span>
                            <span className="font-bold text-slate-800 dark:text-slate-200">{formatPKR(ver.setupFeePaisa)}</span>
                          </div>
                          <div>
                            <span className="text-[11px] text-slate-600 dark:text-slate-300 block font-sans">Extra Branch:</span>
                            <span className="font-bold text-slate-800 dark:text-slate-200">
                              {ver.extraBranchMonthlyPricePaisa === 0 ? 'Not Allowed' : formatPKR(ver.extraBranchMonthlyPricePaisa)}
                            </span>
                          </div>
                        </div>

                        {ver.changeReason && (
                          <div className="mt-2 text-xs text-slate-600 dark:text-slate-400 bg-slate-100/60 dark:bg-slate-800/40 p-2 rounded">
                            <strong className="text-slate-700 dark:text-slate-300">Change Rationale: </strong>
                            {ver.changeReason}
                          </div>
                        )}

                        <div className="mt-2 text-[10px] text-slate-600 dark:text-slate-300 flex items-center justify-between font-mono">
                          <span>Version ID: {ver.id}</span>
                          <span>Published By: {ver.publishedBy || 'System Baseline'}</span>
                        </div>

                        <div className="mt-3 pt-2 border-t border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between">
                          <span className="text-[11px] text-slate-500">
                            Grandfathered contracts: Safe authorized migration
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setMigrateTargetVersionId(ver.id);
                              setIsBulkMigrationModalOpen(true);
                            }}
                            className="px-2.5 py-1 text-xs font-semibold text-[#9D2558] hover:text-[#801D48] hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg border border-rose-200 dark:border-rose-800 transition-colors cursor-pointer flex items-center gap-1.5"
                          >
                            <Layers className="w-3.5 h-3.5" />
                            <span>Migrate Salons to v{ver.versionNumber}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* TAB 3: INTERACTIVE MODULE ENTITLEMENT BUILDER */}
          {activeTab === 'modules' && false && (
            <div className="space-y-4">
              <PageEntitlementSelector
                entries={pageRegistry}
                selectedKeys={draftPageKeys}
                onChange={setDraftPageKeys}
                disabled={!hasDraft}
              />
              {/* Draft Status & Mode Banner */}
              {!hasDraft ? (
                <div className="p-3.5 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <Info className="w-4 h-4 text-blue-600 mt-0.5 shrink-0" />
                    <div className="text-xs text-blue-900 dark:text-blue-200 leading-relaxed">
                      <strong>Published Entitlements (v{currentVersion.versionNumber}.0):</strong> Read-only view. Initiate a draft to toggle feature modules, customize entitlements, or stage permission changes.
                    </div>
                  </div>
                  <button
                    onClick={handleStartDraft}
                    className="py-1.5 px-3 text-xs font-semibold text-white bg-gradient-to-r from-[#9D2558] to-[#851C47] hover:from-[#851C47] hover:to-[#550C2C] rounded-lg shadow-sm transition-all flex items-center justify-center gap-1.5 shrink-0"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>Start Draft to Edit Entitlements</span>
                  </button>
                </div>
              ) : (
                <div className="p-3.5 rounded-xl bg-[#FAF8F9] dark:bg-slate-800/60 border border-[#9D2558]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <Sparkles className="w-4 h-4 text-[#9D2558] mt-0.5 shrink-0" />
                    <div className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed">
                      <strong>Draft v{(plan?.draftVersion?.versionNumber || currentVersion.versionNumber + 1)}.0 Entitlement Staging:</strong> Click any module toggle to enable or disable it for this plan version. Existing salon tenants retain their original contracted feature set indefinitely.
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {hasUnsavedLocalEntitlementChanges && (
                      <span className="text-[10px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300 px-2 py-0.5 rounded-full flex items-center gap-1">
                        <AlertCircle className="w-3 h-3" />
                        <span>Unsaved Toggles</span>
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Search & Metrics Summary Strip */}
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                {/* Search Bar */}
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Filter modules by name or description..."
                    value={moduleSearchTerm}
                    onChange={(e) => setModuleSearchTerm(e.target.value)}
                    className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#9D2558]"
                  />
                  {moduleSearchTerm && (
                    <button
                      onClick={() => setModuleSearchTerm('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      Clear
                    </button>
                  )}
                </div>

                {/* Counters */}
                <div className="flex items-center gap-2 text-xs flex-wrap">
                  <span className="font-mono font-semibold px-2.5 py-1 rounded-lg bg-emerald-100/80 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 flex items-center gap-1">
                    <Check className="w-3 h-3" />
                    <span>{enabledCount} / 20 Included</span>
                  </span>
                  <span className="font-mono font-medium px-2.5 py-1 rounded-lg bg-slate-200/80 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    {disabledCount} Disabled
                  </span>
                  {hasDraft && pendingChangesCount > 0 && (
                    <span className="font-mono text-[11px] font-semibold px-2 py-1 rounded-lg bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300">
                      {pendingChangesCount} vs Published ({addedFromPublished.length > 0 ? `+${addedFromPublished.length}` : ''}{removedFromPublished.length > 0 ? ` -${removedFromPublished.length}` : ''})
                    </span>
                  )}
                </div>
              </div>

              {/* Categories & Feature Modules */}
              <div className="space-y-3 pb-8">
                {filteredModulesByCategory.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                    No feature modules match '{moduleSearchTerm}'.
                  </div>
                ) : (
                  filteredModulesByCategory.map(({ category, modules }) => {
                    const isCollapsed = Boolean(collapsedCategories[category]);
                    const categoryActiveCount = modules.filter((m) => activeModulesToDisplay.includes(m.key)).length;

                    return (
                      <div
                        key={category}
                        className="rounded-xl bg-slate-50/90 dark:bg-slate-800/30 border border-slate-200/80 dark:border-slate-800 overflow-hidden transition-all"
                      >
                        {/* Category Header */}
                        <button
                          type="button"
                          onClick={() => toggleCategoryCollapse(category)}
                          className="w-full px-3.5 py-2.5 bg-slate-100/70 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between text-left transition-colors"
                        >
                          <div className="flex items-center gap-2">
                            {isCollapsed ? (
                              <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                            )}
                            <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                              {category}
                            </span>
                          </div>
                          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                            {categoryActiveCount} / {modules.length} active
                          </span>
                        </button>

                        {/* Category Content */}
                        {!isCollapsed && (
                          <div className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {modules.map((mod) => {
                              const isAllowed = activeModulesToDisplay.includes(mod.key);
                              const wasPublishedAllowed = publishedModules.includes(mod.key);
                              const isDraftAdded = hasDraft && isAllowed && !wasPublishedAllowed;
                              const isDraftRemoved = hasDraft && !isAllowed && wasPublishedAllowed;
                              const missingDeps = isAllowed ? getMissingDependencies(mod.key, activeModulesToDisplay) : [];

                              return (
                                <div
                                  key={mod.key}
                                  className={`p-3 rounded-lg border text-xs flex flex-col justify-between gap-2.5 transition-all ${isAllowed
                                      ? 'bg-white dark:bg-slate-900 border-emerald-300/80 dark:border-emerald-800/60 shadow-xs'
                                      : 'bg-slate-100/50 dark:bg-slate-900/40 border-slate-200/60 dark:border-slate-800/80 opacity-70'
                                    }`}
                                >
                                  <div className="space-y-1">
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                                          {mod.name}
                                        </span>
                                        {mod.isCore ? (
                                          <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300">
                                            Core
                                          </span>
                                        ) : (
                                          <span className="text-[9px] font-medium uppercase tracking-wider px-1.5 py-0.5 rounded bg-slate-200/70 text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                                            Optional
                                          </span>
                                        )}
                                        {isDraftAdded && (
                                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                                            + Draft Added
                                          </span>
                                        )}
                                        {isDraftRemoved && (
                                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300">
                                            - Draft Removed
                                          </span>
                                        )}
                                      </div>

                                      {/* Interactive Toggle Switch */}
                                      {hasDraft ? (
                                        <button
                                          type="button"
                                          onClick={() => toggleModule(mod.key)}
                                          title={`Toggle ${mod.name}`}
                                          className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${isAllowed ? 'bg-[#9D2558]' : 'bg-slate-300 dark:bg-slate-700'
                                            }`}
                                        >
                                          <span
                                            className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${isAllowed ? 'translate-x-4' : 'translate-x-0'
                                              }`}
                                          />
                                        </button>
                                      ) : (
                                        <span
                                          className={`text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded shrink-0 ${isAllowed
                                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                              : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                                            }`}
                                        >
                                          {isAllowed ? 'Included' : 'Locked'}
                                        </span>
                                      )}
                                    </div>

                                    <p className="text-[11px] text-slate-500 leading-snug">
                                      {mod.description}
                                    </p>
                                  </div>

                                  {/* Technical Dependency Warning Advisory */}
                                  {isAllowed && missingDeps.length > 0 && (
                                    <div className="p-2 rounded bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/50 flex items-start gap-1.5 text-[10px] text-amber-800 dark:text-amber-300">
                                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-600 mt-0.5" />
                                      <div>
                                        <span className="font-semibold">Dependency Advisory:</span> Requires{' '}
                                        <strong>{missingDeps.map((d) => d.requiredFeatureName).join(', ')}</strong> to be fully utilized.
                                      </div>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Sticky Action Footer for Draft Entitlements */}
              {hasDraft && (
                <div className="p-3.5 rounded-xl bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 sticky bottom-0 backdrop-blur-md z-20 shadow-xl flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-slate-500">Draft Feature Count:</span>
                    <span className="font-mono font-bold text-[#9D2558]">
                      {draftModules.length} / 20 Included
                    </span>
                    {hasUnsavedLocalEntitlementChanges && (
                      <span className="text-[10px] font-semibold text-amber-700 bg-amber-100 px-2 py-0.5 rounded">
                        Unsaved Local Toggles
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {hasUnsavedLocalEntitlementChanges && (
                      <button
                        onClick={handleResetEntitlements}
                        className="py-1.5 px-3 text-xs font-semibold text-slate-700 dark:text-slate-300 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 rounded-lg transition-colors flex items-center justify-center gap-1.5"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reset Toggles</span>
                      </button>
                    )}

                    <button
                      onClick={handleSaveEntitlementsDraft}
                      disabled={!hasUnsavedLocalEntitlementChanges}
                      className="py-1.5 px-4 text-xs font-semibold text-white bg-gradient-to-r from-[#9D2558] to-[#851C47] hover:from-[#851C47] hover:to-[#550C2C] disabled:opacity-50 disabled:cursor-not-allowed rounded-lg shadow-sm transition-all flex items-center justify-center gap-1.5"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Save Draft Entitlements</span>
                    </button>

                    <button
                      onClick={() => setConfirmPublishOpen(true)}
                      className="py-1.5 px-3 text-xs font-semibold text-emerald-800 bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 rounded-lg transition-colors flex items-center justify-center gap-1.5"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Publish Version</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Unified page entitlement editor */}
          {activeTab === 'modules' && (
            <div className="space-y-4">
              <PageEntitlementSelector
                entries={pageRegistry}
                selectedKeys={hasDraft ? (draftPageKeys.length ? draftPageKeys : effectivePageKeys) : effectivePageKeys}
                onChange={setDraftPageKeys}
                disabled={!hasDraft}
              />
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-3 text-xs text-slate-600">
                <strong>Access source:</strong>{' '}
                {hasDraft && draftPageKeys.length > 0
                  ? 'Explicit page-level selections in this draft.'
                  : 'Effective access derived from the legacy 20-feature compatibility adapter.'}{' '}
                Universal essentials are always available and cannot be disabled.
              </div>
              {!hasDraft && (
                <button onClick={handleStartDraft} className="py-2 px-3 text-xs font-semibold text-white bg-[#9D2558] rounded-lg">
                  Start Draft to Edit Page Entitlements
                </button>
              )}
            </div>
          )}

          {/* TAB 4: SUBSCRIBED SALONS & CONTRACT LOCK */}
          {activeTab === 'salons' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 flex items-start gap-3">
                <ShieldCheck className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                <div className="text-xs text-emerald-900 dark:text-emerald-200 leading-relaxed">
                  <strong>Contract Price Immutability Guarantee:</strong> All salons below are bound to their original contracted rates. Even when you publish higher commercial rates in the catalogue, their monthly recurring fee, setup fee, and extra branch rates will <strong>never change automatically</strong>.
                </div>
              </div>

              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Salons Currently Subscribed to {plan.name} ({assignedTenants.length})
                </h4>
              </div>

              {assignedTenants.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                  No active salons are currently assigned to this tier.
                </div>
              ) : (
                <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 text-[11px] border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="py-2.5 px-3">Salon Tenant</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3">Agreed Monthly Rate</th>
                        <th className="py-2.5 px-3">Agreed Setup Fee</th>
                        <th className="py-2.5 px-3">Contract Version ID</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                      {assignedTenants.map((t) => (
                        <tr key={t.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                          <td className="py-2.5 px-3 font-sans font-semibold text-slate-900 dark:text-slate-100">
                            {t.name}
                            <span className="block text-[10px] text-slate-400 font-mono font-normal">
                              {t.slug} · {t.branchesCount} {t.branchesCount === 1 ? 'branch' : 'branches'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-sans">
                              {t.status}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-slate-100">
                            {formatPKR(t.contractMonthlyPaisa)}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400">
                            {formatPKR(t.agreedSetupFeePaisa)}
                          </td>
                          <td className="py-2.5 px-3 text-slate-400 text-[11px]">
                            {t.contractPlanVersionId}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Confirmation Modal for Publishing */}
      {confirmPublishOpen && (
        <div className="fixed inset-0 z-60 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4 animate-in zoom-in-95 duration-150 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-[#9D2558]/10 text-[#9D2558] flex items-center justify-center shrink-0">
                <Send className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Publish Plan Version {(plan.draftVersion?.versionNumber || currentVersion.versionNumber + 1)}.0?
                </h3>
                <p className="text-xs text-slate-500">
                  Permanent immutable release. Existing salon contracts remain strictly safeguarded.
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 text-xs space-y-3">
              {/* Commercial Pricing Summary */}
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                  Commercial Pricing Variance
                </span>
                <div className="grid grid-cols-2 gap-2 text-slate-700 dark:text-slate-300">
                  <div>
                    <span className="text-slate-500 block text-[11px]">Monthly:</span>
                    <strong className="font-mono text-slate-900 dark:text-slate-100">
                      {formatPKR(currentVersion.monthlyPricePaisa)} → {formatPKR(draftMonthlyPaisa)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">Annual:</span>
                    <strong className="font-mono text-slate-900 dark:text-slate-100">
                      {formatPKR(currentVersion.annualPricePaisa)} → {formatPKR(draftAnnualPaisa)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">Setup Fee:</span>
                    <strong className="font-mono text-slate-900 dark:text-slate-100">
                      {formatPKR(currentVersion.setupFeePaisa)} → {formatPKR(draftSetupPaisa)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">Extra Branch / mo:</span>
                    <strong className="font-mono text-slate-900 dark:text-slate-100">
                      {isBasic ? 'PKR 0' : `${formatPKR(currentVersion.extraBranchMonthlyPricePaisa)} → ${formatPKR(draftExtraBranchPaisa)}`}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Feature Entitlements Summary */}
              <div className="pt-2 border-t border-slate-200 dark:border-slate-700">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                  Feature Entitlements Variance
                </span>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-slate-500">Allowed Feature Modules:</span>
                  <strong className="font-mono text-[#9D2558]">
                    {plan?.currentVersion?.entitlementMode === 'PAGE_LEVEL'
                      ? `${plan.currentVersion.pageEntitlementKeys?.length ?? 0} → ${draftPageKeys.length} of 46 Pages & Capabilities`
                      : `${publishedModules.length} → ${draftModules.length} of 20 Modules`}
                  </strong>
                </div>
                {addedFromPublished.length > 0 && (
                  <div className="text-[11px] text-emerald-700 dark:text-emerald-400">
                    <span className="font-semibold">+ Added Features:</span> {addedFromPublished.join(', ')}
                  </div>
                )}
                {removedFromPublished.length > 0 && (
                  <div className="text-[11px] text-rose-700 dark:text-rose-400">
                    <span className="font-semibold">- Removed Features:</span> {removedFromPublished.join(', ')}
                  </div>
                )}
                {addedFromPublished.length === 0 && removedFromPublished.length === 0 && (
                  <div className="text-[11px] text-slate-500">No feature entitlement changes staged.</div>
                )}
              </div>

              {/* Resource Quotas Summary */}
              <div className="pt-2 border-t border-slate-200 dark:border-slate-700">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                  Resource Limits Variance
                </span>
                <div className="grid grid-cols-3 gap-2 font-mono text-[11px]">
                  <div>
                    <span className="text-slate-400 block font-sans">Max Branches:</span>
                    <strong>{currentVersion.maxBranches ?? (isBasic ? 1 : 5)} → {draftMaxBranches}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block font-sans">Max Staff:</span>
                    <strong>{currentVersion.maxStaff ?? (isBasic ? 8 : (plan.code === 'PRO' ? 100 : 25))} → {draftMaxStaff}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block font-sans">Max Devices:</span>
                    <strong>{currentVersion.maxDevices ?? (isBasic ? 1 : (plan.code === 'PRO' ? 10 : 3))} → {draftMaxDevices}</strong>
                  </div>
                </div>
              </div>

              {/* Publication Schedule & Mandatory Reason */}
              <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-500">Effective Date:</span>
                  <strong className="font-mono text-slate-900 dark:text-slate-100">{effectiveFrom}</strong>
                </div>
                <div className="text-slate-600 dark:text-slate-300">
                  <strong>Mandatory Reason:</strong> {changeReason || 'No reason provided'}
                </div>
              </div>
            </div>

            <p className="text-[11px] text-slate-500 leading-relaxed">
              * Note: Existing contracted salons will NOT be altered. Future new salon signups on this tier will automatically adopt this new version.
            </p>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmPublishOpen(false)}
                className="py-2 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handlePublishConfirm}
                className="py-2 px-4 text-xs font-semibold text-white bg-[#9D2558] hover:bg-[#851C47] rounded-lg shadow transition-colors flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Confirm & Publish Version</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Plan Price Migration Modal */}
      {plan && (
        <BulkPriceMigrationModal
          isOpen={isBulkMigrationModalOpen}
          initialPlanCode={plan.code}
          initialTargetVersionId={migrateTargetVersionId}
          onClose={() => setIsBulkMigrationModalOpen(false)}
        />
      )}
    </div>
  );
};
