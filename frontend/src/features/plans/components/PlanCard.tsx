/**
 * SalonSys SaaS Platform Portal — Plan Card Component
 * 
 * Renders an approved commercial plan tier with live state values,
 * version badges, subscriber counts, and action buttons.
 */

import React from 'react';
import { Plan } from '../../../domain/types';
import { FeatureKey } from '../../../domain/types';
import { PageEntitlementRegistryEntry } from '../../../api/domain';
import { resolveEffectivePageKeys } from '../../../domain/constants/legacyPageExpansion';
import { formatPKR } from '../../../domain/calculations/money';
import { getEffectivePlanVersion } from '../../../domain/selectors';
import { isDateAfter } from '../../../domain/calculations/dates';
import {
  CheckCircle2,
  Building,
  Layers,
  ArrowRight,
  Edit3,
  Eye,
  FileCheck,
  ShieldAlert,
  Clock,
  Trash2,
} from 'lucide-react';

interface PlanCardProps {
  plan: Plan;
  subscribedCount: number;
  contractedMRRPaisa: number;
  onViewDetails: (plan: Plan) => void;
  onEditPlan: (plan: Plan) => void;
  onDeletePlan?: (plan: Plan) => void;
  asOfDate?: string;
  pageRegistry?: PageEntitlementRegistryEntry[];
}

export const PlanCard: React.FC<PlanCardProps> = ({
  plan,
  subscribedCount,
  contractedMRRPaisa,
  onViewDetails,
  onEditPlan,
  onDeletePlan,
  asOfDate = '2026-11-02',
  pageRegistry = [],
}) => {
  const current = getEffectivePlanVersion(plan, asOfDate);
  if (!current || plan.isDraftOnly) {
    return <div className="rounded-2xl bg-white/80 border border-amber-200 p-6"><div className="flex items-center justify-between"><span className="text-[11px] font-semibold uppercase tracking-wider text-amber-700">{plan.code} · DRAFT</span><button onClick={() => onEditPlan(plan)} className="text-xs font-semibold text-[#9D2558]">Edit &amp; publish</button></div><h3 className="text-xl font-bold mt-3">{plan.name}</h3><p className="text-xs text-slate-500 mt-1">{plan.description}</p><p className="text-xs text-amber-700 mt-4">No published version yet. This plan is not available for subscriptions.</p></div>;
  }
  const scheduledVersion = plan.versions.find(
    (v) => isDateAfter(v.effectiveFrom, asOfDate) && v.isActive
  );
  const isBasic = plan.code === 'BASIC';
  const isPro = plan.code === 'PRO';
  const isStandard = plan.code === 'STANDARD';

  const hasDraft = Boolean(plan.draftVersion);
  const isArchived = Boolean(plan.isArchived);

  // Gradient accents for cards
  const borderAccent = isPro
    ? 'border-[#9D2558]/35 hover:border-[#9D2558]/70 shadow-[0_10px_32px_rgba(157,37,88,0.12)] hover:shadow-[0_16px_40px_rgba(157,37,88,0.18)]'
    : isStandard
    ? 'border-[#B82E69]/35 hover:border-[#B82E69]/70 shadow-[0_10px_32px_rgba(184,46,105,0.10)] hover:shadow-[0_16px_40px_rgba(184,46,105,0.16)]'
    : 'border-white/70 hover:border-[#9D2558]/35 shadow-[0_8px_28px_rgba(24,25,27,0.06)] hover:shadow-[0_14px_36px_rgba(157,37,88,0.10)]';

  const badgeTheme = isPro
    ? 'bg-[#550C2C]/10 text-[#550C2C] border-[#550C2C]/20'
    : isStandard
    ? 'bg-[#851C47]/10 text-[#851C47] border-[#851C47]/20'
    : 'bg-slate-100 text-slate-700 border-slate-200';

  // Counts in the catalogue describe the authoritative published version.
  // The effective-date selector is still used for scheduled calculations, but
  // must not make a current page-level plan look like an older legacy version.
  const entitlementVersion = plan.currentVersion ?? current;
  const isPageLevel = entitlementVersion.entitlementMode === 'PAGE_LEVEL';
  const moduleCount = pageRegistry.length
    ? resolveEffectivePageKeys(entitlementVersion.entitlementMode ?? 'LEGACY_MODULES', entitlementVersion.pageEntitlementKeys, entitlementVersion.allowedModules as FeatureKey[], pageRegistry).length
    : (isPageLevel ? (entitlementVersion.pageEntitlementKeys?.length ?? 0) : entitlementVersion.allowedModules.length);
  const totalModules = pageRegistry.length ? pageRegistry.length : (isPageLevel ? 46 : 20);
  const modulePercentage = Math.round((moduleCount / totalModules) * 100);

  return (
    <div
      className={`rounded-2xl bg-gradient-to-br from-white/90 via-white/75 to-[#FFF1F5]/65 dark:from-slate-900/85 dark:via-slate-900/75 dark:to-slate-900/65 backdrop-blur-2xl ring-1 ring-inset ring-white/80 dark:ring-white/10 border ${borderAccent} p-6 flex flex-col justify-between transition-all duration-300 hover:-translate-y-0.5 relative group overflow-hidden`}
    >
      {/* Top Banner Tag if draft or archived */}
      {hasDraft && (
        <div className="absolute -top-3 right-6 bg-amber-500 text-white text-[10px] font-semibold tracking-wider uppercase px-2.5 py-0.5 rounded-full shadow-sm flex items-center gap-1">
          <Edit3 className="w-3 h-3" />
          <span>Draft In Progress</span>
        </div>
      )}

      {isArchived && (
        <div className="absolute -top-3 left-6 bg-slate-600 text-white text-[10px] font-semibold tracking-wider uppercase px-2.5 py-0.5 rounded-full shadow-sm flex items-center gap-1">
          <ShieldAlert className="w-3 h-3" />
          <span>Archived for Signups</span>
        </div>
      )}

      <div className="space-y-5">
        {/* Header */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span
              className={`text-[11px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-md border ${badgeTheme}`}
            >
              {plan.code} TIER
            </span>
            <div className="flex flex-col items-end gap-1">
              <div className="flex items-center gap-1.5 text-xs text-slate-500 font-mono">
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                <span>v{current.versionNumber}.0 Published</span>
              </div>
              {scheduledVersion && (
                <div className="flex items-center gap-1 text-[10px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/40 px-1.5 py-0.5 rounded font-mono">
                  <Clock className="w-2.5 h-2.5" />
                  <span>v{scheduledVersion.versionNumber}.0 Scheduled ({scheduledVersion.effectiveFrom})</span>
                </div>
              )}
            </div>
          </div>

          <h3 className="text-xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            {plan.name}
          </h3>
          <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">
            {plan.description}
          </p>
        </div>

        {/* Pricing Display */}
        <div className="rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 p-4 space-y-3">
          <div className="flex items-baseline justify-between border-b border-slate-200/50 dark:border-slate-800 pb-2.5">
            <div>
              <span className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                {formatPKR(current.monthlyPricePaisa)}
              </span>
              <span className="text-xs text-slate-500 ml-1">/ month</span>
            </div>
            <div className="text-right">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 font-mono tabular-nums">
                {formatPKR(current.annualPricePaisa)}
              </div>
              <div className="text-[10px] text-slate-600 dark:text-slate-300">Annual (12 mos)</div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div>
              <span className="text-[11px] text-slate-600 dark:text-slate-300 block">One-Time Setup:</span>
              <strong className="text-slate-800 dark:text-slate-200 font-mono tabular-nums">
                {formatPKR(current.setupFeePaisa)}
              </strong>
            </div>
            <div>
              <span className="text-[11px] text-slate-600 dark:text-slate-300 block">Included Branches:</span>
              <strong className="text-slate-800 dark:text-slate-200 font-mono">
                {current.includedBranches} {current.includedBranches === 1 ? 'Branch' : 'Branches'}
              </strong>
            </div>
            <div className="col-span-2 pt-1 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center">
              <span className="text-[11px] text-slate-600 dark:text-slate-300">Additional Branch Fee:</span>
              <strong className="text-slate-800 dark:text-slate-200 font-mono tabular-nums">
                {isBasic ? 'Not Allowed' : `${formatPKR(current.extraBranchMonthlyPricePaisa)} / mo`}
              </strong>
            </div>
          </div>
        </div>

        {/* Real Fleet Subscribers & MRR */}
        <div className="grid grid-cols-2 gap-3 py-1">
          <div className="p-2.5 rounded-lg bg-white/60 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
            <span className="text-[10px] text-slate-600 dark:text-slate-300 uppercase tracking-wider block font-medium">
              Subscribed Salons
            </span>
            <div className="flex items-baseline gap-1 mt-0.5">
              <span className="text-base font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                {subscribedCount}
              </span>
              <span className="text-[10px] text-slate-600 dark:text-slate-300">
                {subscribedCount === 1 ? 'Salon' : 'Salons'}
              </span>
            </div>
          </div>

          <div className="p-2.5 rounded-lg bg-white/60 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
            <span className="text-[10px] text-slate-600 dark:text-slate-300 uppercase tracking-wider block font-medium">
              Contracted MRR
            </span>
            <div className="mt-0.5">
              <span className="text-sm font-bold text-[#851C47] dark:text-[#B82E69] font-mono tabular-nums">
                {formatPKR(contractedMRRPaisa)}
              </span>
            </div>
          </div>
        </div>

        {/* Feature Summary */}
        <div className="space-y-1.5 pt-1">
          <div className="flex justify-between items-center text-xs">
            <span className="text-slate-500 font-medium flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-slate-400" />
              <span>Features Entitled:</span>
            </span>
            <span className="font-semibold text-slate-700 dark:text-slate-300 font-mono">
              {moduleCount} / {totalModules} {isPageLevel ? 'Pages & Capabilities' : 'Modules'}
              {hasDraft && plan.draftVersion && plan.draftVersion.allowedModules.length !== moduleCount && (
                <span className="ml-1.5 text-[10px] text-amber-600 dark:text-amber-400 font-normal">
                  (Draft: {plan.draftVersion.allowedModules.length})
                </span>
              )}
            </span>
          </div>

          <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                isPro
                  ? 'bg-gradient-to-r from-[#9D2558] to-[#550C2C]'
                  : isStandard
                  ? 'bg-gradient-to-r from-[#B82E69] to-[#801D48]'
                  : 'bg-slate-400'
              }`}
              style={{ width: `${modulePercentage}%` }}
            />
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="pt-6 mt-6 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2">
        <button
          onClick={() => onViewDetails(plan)}
          className="flex-1 py-2 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100/80 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-lg transition-colors flex items-center justify-center gap-1.5"
        >
          <Eye className="w-3.5 h-3.5" />
          <span>View Details</span>
        </button>

        <button
          onClick={() => onEditPlan(plan)}
          className="flex-1 py-2 px-3 text-xs font-semibold text-white bg-gradient-to-r from-[#9D2558] to-[#851C47] hover:from-[#851C47] hover:to-[#550C2C] rounded-lg shadow-sm hover:shadow transition-all flex items-center justify-center gap-1.5"
        >
          <Edit3 className="w-3.5 h-3.5" />
          <span>{hasDraft ? 'Resume Draft' : 'Edit Version'}</span>
        </button>
        {onDeletePlan && (
          <button
            onClick={() => onDeletePlan(plan)}
            className="py-2 px-2.5 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition-colors flex items-center justify-center"
            title="Delete this plan from local development"
            aria-label={`Delete ${plan.code} plan`}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};
