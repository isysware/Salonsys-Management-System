/**
 * SalonSys SaaS Platform Portal — Plan Access & Entitlement Simulation Preview Modal
 * 
 * Provides a read-only simulated experience showing what a salon receives under any
 * selected plan tier, version (new signup, draft, scheduled, or contracted historical),
 * or specific tenant contract snapshot.
 */

import React, { useState, useMemo, useEffect } from 'react';
import { Plan, PlanCode, PlanVersion, Tenant, FeatureKey } from '../../../domain/types';
import { formatPKR } from '../../../domain/calculations/money';
import {
  ALL_FEATURE_MODULES,
  FEATURE_CATEGORIES,
  FEATURE_DEPENDENCIES,
  FeatureDependency,
} from '../../../domain/constants/featureModules';
import {
  getEffectivePlanVersion,
  selectTenantContractedPlanVersion,
  selectTenantContractedFeatures,
  getTenantContractVersionDiagnostic,
} from '../../../domain/selectors';
import { usePlatformStore } from '../../../store/PlatformStore';
import {
  X,
  Eye,
  Check,
  Lock,
  Layers,
  Building,
  Gauge,
  DollarSign,
  AlertTriangle,
  ShieldCheck,
  Calendar,
  Sparkles,
  Info,
} from 'lucide-react';

interface PlanAccessPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialPlan?: Plan | null;
}

export const PlanAccessPreviewModal: React.FC<PlanAccessPreviewModalProps> = ({
  isOpen,
  onClose,
  initialPlan,
}) => {
  const { state } = usePlatformStore();
  const plans = state.plans || [];
  const currentDate = state.simulationSettings?.currentDate || '2026-11-02';

  const [selectedPlanCode, setSelectedPlanCode] = useState<PlanCode>(
    initialPlan?.code || 'STANDARD'
  );
  const [selectedMode, setSelectedMode] = useState<'effective' | 'draft' | 'version' | 'tenant'>(
    'effective'
  );
  const [selectedVersionId, setSelectedVersionId] = useState<string>('');
  const [selectedTenantId, setSelectedTenantId] = useState<string>('');

  // Synchronize selection whenever initialPlan changes or modal opens
  useEffect(() => {
    if (isOpen) {
      if (initialPlan?.code) {
        setSelectedPlanCode(initialPlan.code);
      }
      setSelectedMode('effective');
      setSelectedVersionId('');
      setSelectedTenantId('');
    }
  }, [isOpen, initialPlan?.id, initialPlan?.code]);

  // Selected plan
  const selectedPlan = useMemo(() => {
    return plans.find((p) => p.code === selectedPlanCode) || plans[0];
  }, [plans, selectedPlanCode]);

  // Subscribed tenants for this plan
  const planTenants = useMemo(() => {
    return (state.tenants || []).filter((t) => t.contractPlanCode === selectedPlanCode);
  }, [state.tenants, selectedPlanCode]);

  // Resolve target version and features
  const { targetVersion, targetFeatures, sourceLabel, diagnostic } = useMemo(() => {
    if (!selectedPlan) {
      return { targetVersion: undefined, targetFeatures: [] as FeatureKey[], sourceLabel: 'None' };
    }

    if (selectedMode === 'effective') {
      const ver = getEffectivePlanVersion(selectedPlan, currentDate);
      return {
        targetVersion: ver,
        targetFeatures: ver.allowedModules,
        sourceLabel: `Catalogue Effective v${ver.versionNumber}.0 (For New Signups)`,
      };
    }

    if (selectedMode === 'draft') {
      if (selectedPlan.draftVersion) {
        return {
          targetVersion: selectedPlan.draftVersion,
          targetFeatures: selectedPlan.draftVersion.allowedModules,
          sourceLabel: `Unpublished Draft v${selectedPlan.draftVersion.versionNumber}.0`,
        };
      }
      const ver = getEffectivePlanVersion(selectedPlan, currentDate);
      return {
        targetVersion: ver,
        targetFeatures: ver.allowedModules,
        sourceLabel: `Catalogue Effective v${ver.versionNumber}.0 (No draft active)`,
      };
    }

    if (selectedMode === 'version') {
      const ver = selectedPlan.versions.find((v) => v.id === selectedVersionId) || selectedPlan.currentVersion;
      return {
        targetVersion: ver,
        targetFeatures: ver.allowedModules,
        sourceLabel: `Historical Release v${ver.versionNumber}.0 (${ver.effectiveFrom})`,
      };
    }

    if (selectedMode === 'tenant') {
      const tenant = state.tenants.find((t) => t.id === selectedTenantId);
      const diag = selectedTenantId ? getTenantContractVersionDiagnostic(state, selectedTenantId) : undefined;
      const ver = selectedTenantId ? selectTenantContractedPlanVersion(state, selectedTenantId) : undefined;
      const feats = selectedTenantId ? selectTenantContractedFeatures(state, selectedTenantId) : [];

      return {
        targetVersion: ver,
        targetFeatures: feats,
        sourceLabel: tenant ? `Contracted Snapshot: ${tenant.name} (${tenant.contractPlanVersionId})` : 'Select a tenant',
        diagnostic: diag,
      };
    }

    const fallbackVer = getEffectivePlanVersion(selectedPlan, currentDate);
    return {
      targetVersion: fallbackVer,
      targetFeatures: fallbackVer.allowedModules,
      sourceLabel: `Effective v${fallbackVer.versionNumber}.0`,
    };
  }, [selectedPlan, selectedMode, selectedVersionId, selectedTenantId, state, currentDate]);

  // Compute missing dependencies for active features
  const dependencyWarnings = useMemo(() => {
    const warnings: { featureKey: FeatureKey; featureName: string; missing: FeatureDependency[] }[] = [];
    for (const key of targetFeatures) {
      const deps = FEATURE_DEPENDENCIES[key] || [];
      const missing = deps.filter((d) => !targetFeatures.includes(d.requiredFeature));
      if (missing.length > 0) {
        const mod = ALL_FEATURE_MODULES.find((m) => m.key === key);
        warnings.push({
          featureKey: key,
          featureName: mod ? mod.name : key,
          missing,
        });
      }
    }
    return warnings;
  }, [targetFeatures]);

  if (!isOpen || !selectedPlan) return null;

  const isBasic = selectedPlan.code === 'BASIC';

  return (
    <div className="fixed inset-0 z-60 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-4xl bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col max-h-[92vh] overflow-hidden animate-in zoom-in-95 duration-150">
        {/* Modal Header */}
        <div className="p-6 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/60 dark:bg-slate-900/60">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#9D2558]/10 text-[#9D2558] flex items-center justify-center shrink-0">
              <Eye className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#9D2558]/10 text-[#9D2558] font-mono">
                  Access Simulation
                </span>
                <span className="text-xs text-slate-400">Interactive Sandbox</span>
              </div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                Salon Experience & Entitlement Preview
              </h2>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Controls Toolbar */}
        <div className="p-4 bg-slate-100/70 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-3">
          {/* Plan Selector */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Commercial Tier
            </label>
            <select
              value={selectedPlanCode}
              onChange={(e) => {
                setSelectedPlanCode(e.target.value as PlanCode);
                setSelectedVersionId('');
                setSelectedTenantId('');
              }}
              className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-[#9D2558]"
            >
              {plans.map((p) => (
                <option key={p.code} value={p.code}>
                  {p.name} ({p.code})
                </option>
              ))}
            </select>
          </div>

          {/* Perspective Mode */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Simulation Perspective
            </label>
            <select
              value={selectedMode}
              onChange={(e) => setSelectedMode(e.target.value as any)}
              className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-[#9D2558]"
            >
              <option value="effective">Effective Published Version (New Signups)</option>
              {selectedPlan.draftVersion && (
                <option value="draft">Unpublished Draft v{selectedPlan.draftVersion.versionNumber}.0</option>
              )}
              <option value="version">Historical Version Selector</option>
              <option value="tenant">Subscribed Salon Tenant Contract</option>
            </select>
          </div>

          {/* Sub-selector depending on mode */}
          <div>
            {selectedMode === 'version' ? (
              <>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Specific Version
                </label>
                <select
                  value={selectedVersionId || selectedPlan.currentVersion.id}
                  onChange={(e) => setSelectedVersionId(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-[#9D2558]"
                >
                  {selectedPlan.versions.map((v) => (
                    <option key={v.id} value={v.id}>
                      v{v.versionNumber}.0 ({v.effectiveFrom}) {v.id === selectedPlan.currentVersion.id ? '— Current' : ''}
                    </option>
                  ))}
                </select>
              </>
            ) : selectedMode === 'tenant' ? (
              <>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Subscribed Salon
                </label>
                <select
                  value={selectedTenantId}
                  onChange={(e) => setSelectedTenantId(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-[#9D2558]"
                >
                  <option value="">Select a subscribed salon...</option>
                  {planTenants.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.contractPlanVersionId})
                    </option>
                  ))}
                </select>
              </>
            ) : (
              <div className="flex items-end h-full pb-1">
                <span className="text-[11px] text-slate-400 font-mono">
                  As of date: {currentDate}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Modal Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Diagnostic alert if tenant contract resolution failed */}
          {selectedMode === 'tenant' && diagnostic && diagnostic.status !== 'RESOLVED' && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-300 space-y-1">
              <div className="flex items-center gap-2 font-bold">
                <AlertTriangle className="w-4 h-4 text-rose-600" />
                <span>Contract Version Unresolvable: {diagnostic.status}</span>
              </div>
              <p className="leading-relaxed">
                {diagnostic.error}
              </p>
              <div className="text-[11px] text-rose-600 dark:text-rose-400 pt-1">
                * Note: Under strict contract isolation rules, no arbitrary features or fallback version are granted. Feature access evaluates to empty.
              </div>
            </div>
          )}

          {/* Target Version Summary Strip */}
          {targetVersion ? (
            <div className="p-4 rounded-xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 shadow-sm space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-700/60 pb-3">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Active Target Snapshot
                  </span>
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2 mt-0.5">
                    <span>{sourceLabel}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs px-2.5 py-1 rounded-full bg-[#9D2558]/10 text-[#9D2558] font-mono font-bold">
                    {targetFeatures.length} / 20 Modules Active
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <span className="text-slate-400 block text-[11px]">Monthly License:</span>
                  <strong className="font-mono text-slate-900 dark:text-slate-100 text-sm">
                    {formatPKR(targetVersion.monthlyPricePaisa)}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px]">Setup Fee:</span>
                  <strong className="font-mono text-slate-900 dark:text-slate-100 text-sm">
                    {formatPKR(targetVersion.setupFeePaisa)}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px]">Extra Branch / mo:</span>
                  <strong className="font-mono text-slate-900 dark:text-slate-100 text-sm">
                    {isBasic ? 'PKR 0 (Locked to 1)' : formatPKR(targetVersion.extraBranchMonthlyPricePaisa)}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px]">Included Branches:</span>
                  <strong className="font-mono text-slate-900 dark:text-slate-100 text-sm">
                    {targetVersion.includedBranches} {targetVersion.includedBranches === 1 ? 'Branch' : 'Branches'}
                  </strong>
                </div>
              </div>

              {/* Quotas */}
              <div className="pt-2 border-t border-slate-100 dark:border-slate-700/60 flex flex-wrap items-center gap-4 text-xs font-mono">
                <span className="text-slate-400 font-sans text-[11px]">Resource Quotas:</span>
                <span>Max Branches: <strong>{targetVersion.maxBranches ?? (isBasic ? 1 : 5)}</strong></span>
                <span>Max Staff: <strong>{targetVersion.maxStaff ?? (isBasic ? 8 : (selectedPlan.code === 'PRO' ? 100 : 25))}</strong></span>
                <span>Max Devices: <strong>{targetVersion.maxDevices ?? (isBasic ? 1 : (selectedPlan.code === 'PRO' ? 10 : 3))}</strong></span>
              </div>
            </div>
          ) : (
            <div className="p-6 text-center text-slate-400 text-xs border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
              No version data available for simulation.
            </div>
          )}

          {/* Dependency Advisories */}
          {dependencyWarnings.length > 0 && (
            <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-900 dark:text-amber-200">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                <span>Feature Dependency Advisories ({dependencyWarnings.length})</span>
              </div>
              <ul className="text-xs text-amber-800 dark:text-amber-300 space-y-1 list-disc pl-5">
                {dependencyWarnings.map((w) => (
                  <li key={w.featureKey}>
                    <strong>{w.featureName}</strong> requires:{' '}
                    {w.missing.map((m) => m.requiredFeatureName).join(', ')}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* 20 Features Breakdown */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Full 20-Feature Salon Access Matrix
              </h4>
              <span className="text-xs font-mono text-slate-400">
                {targetFeatures.length} Enabled · {20 - targetFeatures.length} Locked
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {ALL_FEATURE_MODULES.map((mod) => {
                const isEnabled = targetFeatures.includes(mod.key);
                return (
                  <div
                    key={mod.key}
                    className={`p-3.5 rounded-xl border transition-all flex items-start gap-3 ${
                      isEnabled
                        ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/40'
                        : 'bg-slate-50/60 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 opacity-60'
                    }`}
                  >
                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                        isEnabled
                          ? 'bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                      }`}
                    >
                      {isEnabled ? <Check className="w-4 h-4" /> : <Lock className="w-3.5 h-3.5" />}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <strong className="text-xs text-slate-900 dark:text-slate-100 truncate">
                          {mod.name}
                        </strong>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                          {mod.category}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                        {mod.description}
                      </p>
                      <div className="text-[10px] font-mono text-slate-400 mt-1">
                        key: {mod.key}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-900/50">
          <span className="text-[11px] text-slate-400">
            Read-only preview. Adjust entitlements in Plan Detail &gt; Module Entitlements.
          </span>
          <button
            onClick={onClose}
            className="py-2 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 rounded-lg transition-colors"
          >
            Close Preview
          </button>
        </div>
      </div>
    </div>
  );
};
