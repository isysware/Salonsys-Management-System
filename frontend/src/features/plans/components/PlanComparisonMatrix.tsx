/**
 * SalonSys SaaS Platform Portal — Plan Commercial & Capability Comparison Matrix
 * 
 * Provides a side-by-side comparative analysis of Basic, Standard, and Pro commercial tiers,
 * including approved pricing, one-time setup fees, branch add-ons, resource quotas,
 * and the complete 20-feature entitlement matrix across 11 functional categories.
 */

import React, { useState, useMemo } from 'react';
import { Plan, PlanCode, PlanVersion, FeatureKey } from '../../../domain/types';
import { formatPKR } from '../../../domain/calculations/money';
import {
  ALL_FEATURE_MODULES,
  FEATURE_CATEGORIES,
} from '../../../domain/constants/featureModules';
import {
  getEffectivePlanVersion,
  selectTotalSubscribedSalonsForPlan,
} from '../../../domain/selectors';
import { usePlatformStore } from '../../../store/PlatformStore';
import {
  Check,
  Lock,
  Layers,
  Building,
  Sparkles,
  ChevronDown,
  ChevronRight,
  ShieldCheck,
  Sliders,
  DollarSign,
  Gauge,
  HelpCircle,
  Clock,
  Eye,
  ExternalLink,
} from 'lucide-react';
import { isDateAfter } from '../../../domain/calculations/dates';

interface PlanComparisonMatrixProps {
  plans: Plan[];
  onInspectPlan: (plan: Plan, tab?: 'editor' | 'quotas' | 'history' | 'modules') => void;
  onSimulateAccess: (plan: Plan) => void;
  currentDate: string;
}

export const PlanComparisonMatrix: React.FC<PlanComparisonMatrixProps> = ({
  plans,
  onInspectPlan,
  onSimulateAccess,
  currentDate,
}) => {
  const { state } = usePlatformStore();
  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>({});
  const [filterQuery, setFilterQuery] = useState('');

  // Sort plans in canonical order: BASIC, STANDARD, PRO
  const orderedPlans = useMemo(() => {
    const order: Record<PlanCode, number> = { BASIC: 0, STANDARD: 1, PRO: 2 };
    return [...plans].sort((a, b) => (order[a.code] ?? 99) - (order[b.code] ?? 99));
  }, [plans]);

  // Resolve effective published versions
  const planEffectiveVersions = useMemo(() => {
    const map = new Map<PlanCode, PlanVersion>();
    for (const plan of orderedPlans) {
      map.set(plan.code, getEffectivePlanVersion(plan, currentDate));
    }
    return map;
  }, [orderedPlans, currentDate]);

  // Find any scheduled future versions
  const scheduledVersions = useMemo(() => {
    const map = new Map<PlanCode, PlanVersion | undefined>();
    for (const plan of orderedPlans) {
      const scheduled = plan.versions.find(
        (v) => v.isActive && isDateAfter(v.effectiveFrom, currentDate)
      );
      map.set(plan.code, scheduled);
    }
    return map;
  }, [orderedPlans, currentDate]);

  const toggleCategory = (category: string) => {
    setCollapsedCategories((prev) => ({
      ...prev,
      [category]: !prev[category],
    }));
  };

  // Filter features if search term provided
  const filteredCategories = useMemo(() => {
    const query = filterQuery.trim().toLowerCase();
    const result: { category: string; modules: typeof ALL_FEATURE_MODULES }[] = [];

    for (const cat of FEATURE_CATEGORIES) {
      const mods = ALL_FEATURE_MODULES.filter((m) => {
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
  }, [filterQuery]);

  return (
    <div className="space-y-6">
      {/* Matrix Controls & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 rounded-xl bg-white/75 dark:bg-slate-900/75 backdrop-blur-xl border border-white/90 dark:border-slate-800 shadow-sm">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#9D2558]" />
            <span>Commercial Tiers & 20-Feature Capability Matrix</span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Active catalogue rates as of <span className="font-mono font-medium text-slate-700 dark:text-slate-300">{currentDate}</span>. Evaluated using effective published versions.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            placeholder="Filter features by name or key..."
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            className="w-full sm:w-64 px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-[#9D2558]"
          />
        </div>
      </div>

      {/* Comparison Grid Container */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl shadow-lg">
        <table className="w-full text-xs text-left border-collapse">
          {/* Header: Plan Tiers */}
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/80 backdrop-blur-md sticky top-0 z-10">
              <th className="py-4 px-4 w-72 text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
                Tier Specifications
              </th>
              {orderedPlans.map((plan) => {
                const effectiveVer = planEffectiveVersions.get(plan.code) || plan.currentVersion;
                const scheduledVer = scheduledVersions.get(plan.code);
                const subscribers = selectTotalSubscribedSalonsForPlan(state, plan.code);
                const isPro = plan.code === 'PRO';

                return (
                  <th
                    key={plan.id}
                    className={`py-4 px-4 min-w-[220px] align-top ${
                      isPro
                        ? 'bg-rose-50/40 dark:bg-rose-950/20 border-l border-r border-[#9D2558]/20'
                        : ''
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#9D2558]/10 text-[#9D2558] border border-[#9D2558]/20 font-mono">
                          {plan.code}
                        </span>
                        {plan.isArchived ? (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            Archived
                          </span>
                        ) : (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
                            Active Release
                          </span>
                        )}
                      </div>

                      <div className="text-base font-bold text-slate-900 dark:text-slate-100">
                        {plan.name}
                      </div>

                      <div className="flex items-baseline gap-1">
                        <span className="text-xl font-bold font-mono text-[#9D2558] dark:text-rose-400">
                          {formatPKR(effectiveVer.monthlyPricePaisa)}
                        </span>
                        <span className="text-[11px] text-slate-500 font-normal">/ month</span>
                      </div>

                      <div className="text-[11px] text-slate-500 font-mono">
                        v{effectiveVer.versionNumber}.0 · {subscribers} {subscribers === 1 ? 'salon' : 'salons'}
                      </div>

                      {scheduledVer && (
                        <div className="text-[10px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 p-1 rounded border border-amber-200 dark:border-amber-900/60 flex items-center gap-1">
                          <Clock className="w-3 h-3 shrink-0" />
                          <span>Scheduled v{scheduledVer.versionNumber}.0 on {scheduledVer.effectiveFrom}</span>
                        </div>
                      )}

                      {/* Action buttons */}
                      <div className="pt-2 flex items-center gap-1.5">
                        <button
                          onClick={() => onInspectPlan(plan, 'editor')}
                          className="flex-1 py-1.5 px-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-lg transition-colors flex items-center justify-center gap-1"
                        >
                          <Sliders className="w-3 h-3" />
                          <span>Inspect</span>
                        </button>
                        <button
                          onClick={() => onSimulateAccess(plan)}
                          className="py-1.5 px-2 text-[11px] font-semibold text-[#9D2558] bg-[#9D2558]/10 hover:bg-[#9D2558]/20 rounded-lg transition-colors flex items-center justify-center gap-1"
                          title="Simulate Salon Experience"
                        >
                          <Eye className="w-3 h-3" />
                          <span>Access</span>
                        </button>
                      </div>
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {/* SECTION 1: COMMERCIAL PRICING */}
            <tr className="bg-slate-100/70 dark:bg-slate-800/50">
              <td
                colSpan={orderedPlans.length + 1}
                className="py-2.5 px-4 font-bold text-xs uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5"
              >
                <DollarSign className="w-3.5 h-3.5 text-[#9D2558]" />
                <span>Commercial Pricing & Subscription Terms</span>
              </td>
            </tr>

            {/* Monthly Subscription */}
            <tr className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
              <td className="py-2.5 px-4 font-medium text-slate-700 dark:text-slate-300">
                Monthly Subscription Fee
                <span className="block text-[10px] text-slate-400 font-normal">Base monthly license</span>
              </td>
              {orderedPlans.map((plan) => {
                const ver = planEffectiveVersions.get(plan.code) || plan.currentVersion;
                return (
                  <td key={plan.id} className="py-2.5 px-4 font-mono font-bold text-slate-900 dark:text-slate-100">
                    {formatPKR(ver.monthlyPricePaisa)}
                  </td>
                );
              })}
            </tr>

            {/* Annual Subscription */}
            <tr className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
              <td className="py-2.5 px-4 font-medium text-slate-700 dark:text-slate-300">
                Annual Subscription Fee
                <span className="block text-[10px] text-slate-400 font-normal">12 months baseline</span>
              </td>
              {orderedPlans.map((plan) => {
                const ver = planEffectiveVersions.get(plan.code) || plan.currentVersion;
                return (
                  <td key={plan.id} className="py-2.5 px-4 font-mono text-slate-800 dark:text-slate-200">
                    {formatPKR(ver.annualPricePaisa)}
                  </td>
                );
              })}
            </tr>

            {/* One-Time Setup Fee */}
            <tr className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
              <td className="py-2.5 px-4 font-medium text-slate-700 dark:text-slate-300">
                One-Time Onboarding Setup Fee
                <span className="block text-[10px] text-slate-400 font-normal">Hardware & catalogue configuration</span>
              </td>
              {orderedPlans.map((plan) => {
                const ver = planEffectiveVersions.get(plan.code) || plan.currentVersion;
                return (
                  <td key={plan.id} className="py-2.5 px-4 font-mono text-slate-800 dark:text-slate-200">
                    {formatPKR(ver.setupFeePaisa)}
                  </td>
                );
              })}
            </tr>

            {/* Included Branches */}
            <tr className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
              <td className="py-2.5 px-4 font-medium text-slate-700 dark:text-slate-300">
                Base Included Branches
                <span className="block text-[10px] text-slate-400 font-normal">Included in base fee</span>
              </td>
              {orderedPlans.map((plan) => {
                const ver = planEffectiveVersions.get(plan.code) || plan.currentVersion;
                return (
                  <td key={plan.id} className="py-2.5 px-4 font-mono text-slate-800 dark:text-slate-200">
                    {ver.includedBranches} {ver.includedBranches === 1 ? 'Branch' : 'Branches'}
                  </td>
                );
              })}
            </tr>

            {/* Additional Branch Monthly Fee */}
            <tr className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
              <td className="py-2.5 px-4 font-medium text-slate-700 dark:text-slate-300">
                Additional Branch Add-on Rate
                <span className="block text-[10px] text-slate-400 font-normal">Per extra branch / month</span>
              </td>
              {orderedPlans.map((plan) => {
                const ver = planEffectiveVersions.get(plan.code) || plan.currentVersion;
                return (
                  <td key={plan.id} className="py-2.5 px-4 font-mono text-slate-800 dark:text-slate-200">
                    {plan.code === 'BASIC' ? (
                      <span className="text-slate-400 text-[11px] font-sans">Not permitted</span>
                    ) : (
                      `${formatPKR(ver.extraBranchMonthlyPricePaisa)} / mo`
                    )}
                  </td>
                );
              })}
            </tr>

            {/* SECTION 2: RESOURCE QUOTAS & OPERATIONAL LIMITS */}
            <tr className="bg-slate-100/70 dark:bg-slate-800/50">
              <td
                colSpan={orderedPlans.length + 1}
                className="py-2.5 px-4 font-bold text-xs uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center justify-between"
              >
                <div className="flex items-center gap-1.5">
                  <Gauge className="w-3.5 h-3.5 text-[#9D2558]" />
                  <span>Provisional Resource Quotas & Operational Limits</span>
                </div>
                <span className="text-[10px] font-mono text-amber-700 dark:text-amber-400 bg-amber-100 dark:bg-amber-900/50 px-2 py-0.5 rounded">
                  Demo Policy
                </span>
              </td>
            </tr>

            {/* Max Branches */}
            <tr className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
              <td className="py-2.5 px-4 font-medium text-slate-700 dark:text-slate-300">
                Max Allowed Branches
                <span className="block text-[10px] text-slate-400 font-normal">Physical premises ceiling</span>
              </td>
              {orderedPlans.map((plan) => {
                const ver = planEffectiveVersions.get(plan.code) || plan.currentVersion;
                const limit = ver.maxBranches ?? (plan.code === 'BASIC' ? 1 : (plan.code === 'PRO' ? 20 : 5));
                return (
                  <td key={plan.id} className="py-2.5 px-4 font-mono font-semibold text-slate-900 dark:text-slate-100">
                    {limit} {limit === 1 ? 'Location' : 'Locations'}
                  </td>
                );
              })}
            </tr>

            {/* Max Staff Headcount */}
            <tr className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
              <td className="py-2.5 px-4 font-medium text-slate-700 dark:text-slate-300">
                Max Staff Headcount
                <span className="block text-[10px] text-slate-400 font-normal">Stylists, assistants & managers</span>
              </td>
              {orderedPlans.map((plan) => {
                const ver = planEffectiveVersions.get(plan.code) || plan.currentVersion;
                const limit = ver.maxStaff ?? (plan.code === 'BASIC' ? 8 : (plan.code === 'PRO' ? 100 : 25));
                return (
                  <td key={plan.id} className="py-2.5 px-4 font-mono font-semibold text-slate-900 dark:text-slate-100">
                    Up to {limit} Staff
                  </td>
                );
              })}
            </tr>

            {/* Max Active Devices */}
            <tr className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
              <td className="py-2.5 px-4 font-medium text-slate-700 dark:text-slate-300">
                Max Active Devices
                <span className="block text-[10px] text-slate-400 font-normal">Concurrent POS registers & tablets</span>
              </td>
              {orderedPlans.map((plan) => {
                const ver = planEffectiveVersions.get(plan.code) || plan.currentVersion;
                const limit = ver.maxDevices ?? (plan.code === 'BASIC' ? 1 : (plan.code === 'PRO' ? 10 : 3));
                return (
                  <td key={plan.id} className="py-2.5 px-4 font-mono font-semibold text-slate-900 dark:text-slate-100">
                    Up to {limit} {limit === 1 ? 'Device' : 'Devices'}
                  </td>
                );
              })}
            </tr>

            {/* SECTION 3: 20-FEATURE CAPABILITY MATRIX */}
            <tr className="bg-slate-100/70 dark:bg-slate-800/50">
              <td
                colSpan={orderedPlans.length + 1}
                className="py-2.5 px-4 font-bold text-xs uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center justify-between"
              >
                <div className="flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#9D2558]" />
                  <span>20-Feature Capability Matrix (11 Operational Domains)</span>
                </div>
                <span className="text-[10px] font-mono text-slate-500">
                  Total 20 Enterprise Modules
                </span>
              </td>
            </tr>

            {/* Grouped by Categories */}
            {filteredCategories.map(({ category, modules }) => {
              const isCollapsed = Boolean(collapsedCategories[category]);
              return (
                <React.Fragment key={category}>
                  {/* Category Header Row */}
                  <tr
                    onClick={() => toggleCategory(category)}
                    className="cursor-pointer bg-slate-50/80 dark:bg-slate-800/40 hover:bg-slate-100/80 transition-colors"
                  >
                    <td
                      colSpan={orderedPlans.length + 1}
                      className="py-2 px-4 text-xs font-semibold text-slate-800 dark:text-slate-200"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          {isCollapsed ? (
                            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                          )}
                          <span>{category}</span>
                          <span className="text-[10px] font-normal text-slate-400">
                            ({modules.length} {modules.length === 1 ? 'module' : 'modules'})
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-400">
                          {isCollapsed ? 'Click to expand' : 'Click to collapse'}
                        </span>
                      </div>
                    </td>
                  </tr>

                  {/* Feature Rows */}
                  {!isCollapsed &&
                    modules.map((mod) => (
                      <tr
                        key={mod.key}
                        className="hover:bg-slate-50/40 dark:hover:bg-slate-800/20 transition-colors"
                      >
                        <td className="py-2.5 px-4">
                          <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                            <span>{mod.name}</span>
                            <span className="text-[10px] font-mono text-slate-400 font-normal">
                              ({mod.key})
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-500 mt-0.5 line-clamp-1">
                            {mod.description}
                          </div>
                        </td>

                        {orderedPlans.map((plan) => {
                          const ver = planEffectiveVersions.get(plan.code) || plan.currentVersion;
                          const isEnabled = ver.allowedModules.includes(mod.key);

                          return (
                            <td key={plan.id} className="py-2.5 px-4">
                              {isEnabled ? (
                                <div className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-semibold text-xs">
                                  <div className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 flex items-center justify-center shrink-0">
                                    <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                  </div>
                                  <span>Included</span>
                                </div>
                              ) : (
                                <div className="flex items-center gap-1.5 text-slate-400 dark:text-slate-500 text-xs">
                                  <div className="w-5 h-5 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                                    <Lock className="w-2.5 h-2.5 text-slate-400" />
                                  </div>
                                  <span className="text-[11px]">Locked</span>
                                </div>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Footer Callout */}
      <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 flex items-start gap-3 text-xs text-slate-500">
        <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
        <div className="leading-relaxed">
          <strong>Immutable Feature Snapshots:</strong> Salons subscribed to a plan retain their contracted feature set even if future catalogue releases add or remove modules. Contract versions are resolved dynamically via each salon's recorded <span className="font-mono text-slate-700 dark:text-slate-300">contractPlanVersionId</span>.
        </div>
      </div>
    </div>
  );
};
