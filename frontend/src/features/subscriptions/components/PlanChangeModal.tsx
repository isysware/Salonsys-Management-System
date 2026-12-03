/**
 * SalonSys SaaS Platform Portal — Plan Change Modal (Upgrade / Downgrade)
 * 
 * Functional modal for managing commercial subscription tier changes:
 * - Current plan -> New plan selection (Basic, Standard, Pro)
 * - Live commercial pricing & 20-feature entitlement comparison
 * - Immediate (prorated mid-cycle charge/credit) vs Next-Renewal timing
 * - Branch quota enforcement (Basic strictly 1 branch)
 * - Zero setup fee invariant (never charges or repeats setup fee)
 * - Operator audit attribution & executive override support
 */

import React, { useState, useMemo, useEffect } from 'react';
import {
  Subscription,
  PlanCode,
  PlanVersion,
  PlanChangeTiming,
  FeatureKey,
} from '../../../domain/types';
import { usePlatformStore } from '../../../store/PlatformStore';
import { formatPKR } from '../../../domain/calculations/money';
import { formatDisplayDate } from '../../../domain/calculations/dates';
import {
  calculatePlanChangePreview,
  PLAN_TIER_RANK,
} from '../../../domain/calculations/planChange';
import { ALL_FEATURE_MODULES } from '../../../domain/constants/featureModules';
import {
  X,
  ArrowUpRight,
  ArrowDownRight,
  RefreshCw,
  Layers,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Lock,
  Calendar,
  DollarSign,
  Building2,
  FileText,
  Clock,
  Sparkles,
  ArrowRight,
  Store,
} from 'lucide-react';

export interface PlanChangeModalProps {
  subscription: Subscription | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

const AVAILABLE_PLANS: {
  code: PlanCode;
  name: string;
  tagline: string;
  monthlyPKR: number;
  setupPKR: number;
  includedBranches: number;
  extraBranchPKR: number;
  allowsExtraBranches: boolean;
}[] = [
  {
    code: 'BASIC',
    name: 'Basic',
    tagline: 'Single location essentials',
    monthlyPKR: 2700,
    setupPKR: 5000,
    includedBranches: 1,
    extraBranchPKR: 0,
    allowsExtraBranches: false,
  },
  {
    code: 'STANDARD',
    name: 'Standard',
    tagline: 'Growing multi-chair salons',
    monthlyPKR: 5500,
    setupPKR: 7500,
    includedBranches: 1,
    extraBranchPKR: 1500,
    allowsExtraBranches: true,
  },
  {
    code: 'PRO',
    name: 'Pro',
    tagline: 'Full-featured enterprise luxury',
    monthlyPKR: 7500,
    setupPKR: 10000,
    includedBranches: 1,
    extraBranchPKR: 2000,
    allowsExtraBranches: true,
  },
];

export const PlanChangeModal: React.FC<PlanChangeModalProps> = ({
  subscription,
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { state, executeCommand } = usePlatformStore();
  const currentDate = state.simulationSettings?.currentDate || '2026-11-02';

  // Target tenant
  const tenant = useMemo(() => {
    if (!subscription) return null;
    return (state.tenants || []).find((t) => t.id === subscription.tenantId) || null;
  }, [state.tenants, subscription]);

  // Default target plan: pick higher plan or Standard
  const defaultTargetPlan: PlanCode = useMemo(() => {
    if (!subscription) return 'STANDARD';
    if (subscription.planCode === 'BASIC') return 'STANDARD';
    if (subscription.planCode === 'STANDARD') return 'PRO';
    if (subscription.planCode === 'PRO') return 'BASIC';
    return 'STANDARD';
  }, [subscription]);

  const [targetPlanCode, setTargetPlanCode] = useState<PlanCode>(defaultTargetPlan);
  const [targetExtraBranches, setTargetExtraBranches] = useState<number>(0);
  const [timing, setTiming] = useState<PlanChangeTiming>('IMMEDIATE');
  const [reason, setReason] = useState<string>('');
  const [authorizedOverride, setAuthorizedOverride] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Sync state on open
  useEffect(() => {
    if (isOpen && subscription) {
      setTargetPlanCode(defaultTargetPlan);
      setTargetExtraBranches(defaultTargetPlan === 'BASIC' ? 0 : subscription.extraBranches || 0);
      setTiming('IMMEDIATE');
      setReason('');
      setAuthorizedOverride(false);
      setError(null);
      setSuccessMessage(null);
    }
  }, [isOpen, subscription, defaultTargetPlan]);

  // Adjust branches when switching to Basic
  const handleSelectPlan = (code: PlanCode) => {
    setTargetPlanCode(code);
    if (code === 'BASIC') {
      setTargetExtraBranches(0);
    } else if (subscription && targetExtraBranches === 0 && subscription.extraBranches > 0) {
      setTargetExtraBranches(subscription.extraBranches);
    }
  };

  // Plan versions lookup
  const currentPlan = useMemo(() => {
    if (!subscription) return null;
    return (state.plans || []).find((p) => p.code === subscription.planCode) || null;
  }, [state.plans, subscription]);

  const currentPlanVersion = useMemo(() => {
    if (!currentPlan || !subscription) return null;
    return (
      currentPlan.versions.find((v) => v.id === subscription.planVersionId) ||
      currentPlan.currentVersion ||
      null
    );
  }, [currentPlan, subscription]);

  const targetPlan = useMemo(() => {
    return (state.plans || []).find((p) => p.code === targetPlanCode) || null;
  }, [state.plans, targetPlanCode]);

  const targetPlanVersion = useMemo(() => {
    if (!targetPlan) return null;
    return targetPlan.currentVersion || targetPlan.versions[0] || null;
  }, [targetPlan]);

  // Preview calculation
  const preview = useMemo(() => {
    if (!subscription || !tenant || !currentPlanVersion || !targetPlanVersion) {
      return null;
    }

    try {
      return calculatePlanChangePreview({
        subscription,
        tenant,
        currentPlanVersion,
        targetPlanVersion,
        targetPlanCode,
        targetExtraBranches,
        timing,
        asOfDate: currentDate,
      });
    } catch (err: any) {
      return null;
    }
  }, [
    subscription,
    tenant,
    currentPlanVersion,
    targetPlanVersion,
    targetPlanCode,
    targetExtraBranches,
    timing,
    currentDate,
  ]);

  if (!isOpen || !subscription || !tenant || !currentPlanVersion || !targetPlanVersion) {
    return null;
  }

  // Feature name lookup
  const getFeatureName = (key: FeatureKey) => {
    const mod = ALL_FEATURE_MODULES.find((m) => m.key === key);
    return mod ? mod.name : key;
  };

  // Handle Cancel Scheduled Plan Change
  const handleCancelScheduledChange = async () => {
    setError(null);
    setIsSubmitting(true);
    try {
      const result = await executeCommand({
        type: 'CANCEL_SCHEDULED_PLAN_CHANGE',
        payload: {
          subscriptionId: subscription.id,
          reason: 'Scheduled plan change cancelled by administrator',
          actor: 'Super Administrator',
        },
      });

      if (result.success) {
        setSuccessMessage('Scheduled plan change was successfully cancelled.');
        onSuccess?.();
      } else {
        setError(result.error || 'Failed to cancel scheduled plan change.');
      }
    } catch (err: any) {
      setError(err?.message || 'Unexpected error occurred.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Submit Plan Change
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!preview || !preview.isValid) return;

    if (!reason.trim()) {
      setError('Please provide a mandatory commercial reason for this plan change.');
      return;
    }

    setError(null);
    setIsSubmitting(true);

    try {
      const result = await executeCommand({
        type: 'CHANGE_SUBSCRIPTION_PLAN',
        payload: {
          subscriptionId: subscription.id,
          targetPlanCode,
          targetPlanVersionId: targetPlanVersion.id,
          targetExtraBranches,
          timing,
          effectiveDate: preview.effectiveDate,
          reason: reason.trim(),
          actor: 'Super Administrator',
          authorizedOverride,
        },
      });

      if (result.success) {
        setSuccessMessage(
          timing === 'IMMEDIATE'
            ? `Successfully changed subscription plan to ${targetPlanCode}.`
            : `Scheduled plan change to ${targetPlanCode} for renewal date (${formatDisplayDate(subscription.currentPeriodEnd)}).`
        );
        setTimeout(() => {
          onSuccess?.();
          onClose();
        }, 1200);
      } else {
        setError(result.error || 'Failed to update subscription plan.');
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to execute plan change.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const isCurrentPlan = subscription.planCode === targetPlanCode;
  const rankCurrent = PLAN_TIER_RANK[subscription.planCode] || 1;
  const rankTarget = PLAN_TIER_RANK[targetPlanCode] || 1;
  const isUpgrade = rankTarget > rankCurrent;
  const isDowngrade = rankTarget < rankCurrent;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="relative w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-3xl bg-white/95 backdrop-blur-2xl border border-white/90 shadow-2xl space-y-0 text-slate-900">
        
        {/* Header */}
        <div className="p-6 border-b border-slate-100 flex items-center justify-between sticky top-0 bg-white/95 backdrop-blur-md z-10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-linear-to-br from-[#9D2558] to-[#600A2B] text-white flex items-center justify-center shadow-md shrink-0">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Change Subscription Plan (Upgrade / Downgrade)
              </h2>
              <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5">
                <span className="font-semibold text-slate-800">{tenant.name}</span>
                <span>•</span>
                <span>Current: <strong className="text-slate-900">{subscription.planCode}</strong> (v{currentPlanVersion.versionNumber}.0)</span>
              </div>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Existing Scheduled Change Banner */}
        {subscription.scheduledPlanCode && (
          <div className="m-6 p-4 rounded-2xl bg-amber-50/90 border border-amber-200/90 text-xs flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Clock className="w-5 h-5 text-amber-600 shrink-0" />
              <div>
                <strong className="text-amber-900 block font-bold">
                  Scheduled Plan Change Pending: {subscription.scheduledPlanCode}
                </strong>
                <span className="text-amber-700 text-[11px]">
                  Scheduled to take effect on next renewal date ({formatDisplayDate(subscription.scheduledEffectiveDate || subscription.currentPeriodEnd)}).
                </span>
              </div>
            </div>
            <button
              onClick={handleCancelScheduledChange}
              disabled={isSubmitting}
              className="px-3 py-1.5 rounded-xl border border-amber-300 bg-white hover:bg-amber-100 text-amber-800 font-bold text-xs transition-all cursor-pointer shrink-0 disabled:opacity-50"
            >
              Cancel Scheduled
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          {/* Error Banner */}
          {error && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="font-medium">{error}</div>
            </div>
          )}

          {/* Success Banner */}
          {successMessage && (
            <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div className="font-medium">{successMessage}</div>
            </div>
          )}

          {/* Plan Selection Cards */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-700 block uppercase tracking-wider">
              1. Select Target Commercial Plan Tier
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {AVAILABLE_PLANS.map((plan) => {
                const isSelected = targetPlanCode === plan.code;
                const isCurrent = subscription.planCode === plan.code;
                const planRank = PLAN_TIER_RANK[plan.code];
                const isPlanUpgrade = planRank > rankCurrent;
                const isPlanDowngrade = planRank < rankCurrent;

                return (
                  <div
                    key={plan.code}
                    onClick={() => handleSelectPlan(plan.code)}
                    className={`p-4 rounded-2xl border transition-all cursor-pointer text-left relative flex flex-col justify-between ${
                      isSelected
                        ? 'border-[#9D2558] bg-[#9D2558]/5 ring-2 ring-[#9D2558]/20 shadow-sm'
                        : 'border-slate-200/90 bg-white hover:border-slate-300 hover:bg-slate-50/60'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <span className="font-bold text-sm text-slate-900">{plan.name}</span>
                        {isCurrent ? (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-600">
                            Current
                          </span>
                        ) : isPlanUpgrade ? (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 flex items-center gap-0.5">
                            <ArrowUpRight className="w-3 h-3" /> Upgrade
                          </span>
                        ) : isPlanDowngrade ? (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 flex items-center gap-0.5">
                            <ArrowDownRight className="w-3 h-3" /> Downgrade
                          </span>
                        ) : null}
                      </div>

                      <div className="text-[11px] text-slate-500 line-clamp-1 mb-2">
                        {plan.tagline}
                      </div>

                      <div className="text-base font-bold text-slate-900 tabular-nums">
                        PKR {plan.monthlyPKR.toLocaleString()}
                        <span className="text-[10px] text-slate-400 font-normal">/mo</span>
                      </div>
                    </div>

                    <div className="text-[10px] text-slate-500 pt-2 border-t border-slate-100 mt-3 flex items-center justify-between">
                      <span>{plan.includedBranches} Included</span>
                      <span>
                        {plan.allowsExtraBranches
                          ? `+${plan.extraBranchPKR.toLocaleString()} extra`
                          : 'Single location only'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Branch Quota Warning if Basic */}
          {preview?.isBranchQuotaExceeded && (
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <strong>Branch Quota Exceeded:</strong> {preview.branchQuotaError}
              </div>
            </div>
          )}

          {/* Extra Branches Selector (if Standard or Pro) */}
          {targetPlanCode !== 'BASIC' && (
            <div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div>
                <span className="font-bold text-slate-900 block">Additional Branch Locations</span>
                <span className="text-slate-500 text-[11px]">
                  Contracted add-on branches beyond the 1 included branch ({formatPKR(preview?.targetExtraBranchMonthlyPricePaisa || 0)}/mo per extra branch).
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setTargetExtraBranches(Math.max(0, targetExtraBranches - 1))}
                  className="w-8 h-8 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 font-bold text-slate-700 flex items-center justify-center cursor-pointer"
                >
                  -
                </button>
                <span className="w-8 text-center font-bold text-sm tabular-nums">
                  {targetExtraBranches}
                </span>
                <button
                  type="button"
                  onClick={() => setTargetExtraBranches(targetExtraBranches + 1)}
                  className="w-8 h-8 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 font-bold text-slate-700 flex items-center justify-center cursor-pointer"
                >
                  +
                </button>
              </div>
            </div>
          )}

          {/* Rate Difference & Feature Comparison */}
          {preview && (
            <div className="p-4 rounded-2xl bg-white border border-slate-200/90 shadow-2xs space-y-4 text-xs">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <span className="font-bold text-slate-900 text-xs uppercase tracking-wider">
                  Commercial Pricing Comparison
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-slate-400">Monthly Run-rate:</span>
                  <span className="line-through text-slate-500 tabular-nums">
                    {formatPKR(preview.currentTotalMonthlyPaisa)}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                  <span className="font-bold text-[#9D2558] tabular-nums text-sm">
                    {formatPKR(preview.targetTotalMonthlyPaisa)}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                      preview.monthlyDifferencePaisa > 0
                        ? 'bg-emerald-100 text-emerald-800'
                        : preview.monthlyDifferencePaisa < 0
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {preview.monthlyDifferencePaisa >= 0 ? '+' : ''}
                    {formatPKR(preview.monthlyDifferencePaisa)}/mo
                  </span>
                </div>
              </div>

              {/* Added Features */}
              {preview.addedFeatures.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-[11px] font-bold text-emerald-800 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Added Feature Entitlements (+{preview.addedFeatures.length} modules)</span>
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {preview.addedFeatures.map((f) => (
                      <span
                        key={f}
                        className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-900 text-[10px] font-medium"
                      >
                        {getFeatureName(f)}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Removed Features (if downgrade) */}
              {preview.removedFeatures.length > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-slate-100">
                  <span className="text-[11px] font-bold text-amber-800 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-amber-600" />
                    <span>De-provisioned Features (-{preview.removedFeatures.length} modules)</span>
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {preview.removedFeatures.map((f) => (
                      <span
                        key={f}
                        className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-900 text-[10px] font-medium"
                      >
                        {getFeatureName(f)}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 2. Effective Timing Selector */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-700 block uppercase tracking-wider">
              2. Effective Timing & Proration
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Immediate */}
              <div
                onClick={() => setTiming('IMMEDIATE')}
                className={`p-4 rounded-2xl border transition-all cursor-pointer text-left space-y-1 ${
                  timing === 'IMMEDIATE'
                    ? 'border-[#9D2558] bg-[#9D2558]/5 ring-2 ring-[#9D2558]/20 shadow-xs'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs text-slate-900">Immediate (Effective Today)</span>
                  <span className="text-[10px] font-mono text-slate-500">{currentDate}</span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Plan updates right away with mid-cycle proration for the remaining coverage days.
                </p>
              </div>

              {/* Next Renewal */}
              <div
                onClick={() => setTiming('NEXT_RENEWAL')}
                className={`p-4 rounded-2xl border transition-all cursor-pointer text-left space-y-1 ${
                  timing === 'NEXT_RENEWAL'
                    ? 'border-[#9D2558] bg-[#9D2558]/5 ring-2 ring-[#9D2558]/20 shadow-xs'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs text-slate-900">Next Renewal Date</span>
                  <span className="text-[10px] font-mono text-slate-500">
                    {formatDisplayDate(subscription.currentPeriodEnd)}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Schedules change for the renewal boundary. Zero mid-cycle charge or credit.
                </p>
              </div>
            </div>
          </div>

          {/* Immediate Proration Calculation Preview Card */}
          {timing === 'IMMEDIATE' && preview && (
            <div className="p-4 rounded-2xl bg-slate-50/90 border border-slate-200/90 space-y-3 text-xs">
              <div className="flex items-center justify-between border-b border-slate-200/80 pb-2">
                <span className="font-bold text-slate-800">Mid-Cycle Coverage Proration</span>
                <span className="font-mono text-slate-500 text-[11px]">
                  {preview.daysRemaining} days remaining of {preview.totalDaysInPeriod}-day cycle
                </span>
              </div>

              {preview.isCharge && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 space-y-1">
                  <div className="flex items-center justify-between font-bold">
                    <span>Prorated Upgrade Invoice Charge:</span>
                    <span className="text-base text-rose-700 tabular-nums">
                      {formatPKR(preview.proratedAdjustmentPaisa)}
                    </span>
                  </div>
                  <p className="text-[11px] text-rose-700">
                    An adjustment invoice (purpose: <code className="font-mono font-bold">ADJUSTMENT</code>) will be issued for remaining days.
                  </p>
                </div>
              )}

              {preview.isCredit && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 space-y-1">
                  <div className="flex items-center justify-between font-bold">
                    <span>Prorated Downgrade Credit:</span>
                    <span className="text-base text-emerald-700 tabular-nums">
                      {formatPKR(preview.proratedAdjustmentPaisa)}
                    </span>
                  </div>
                  <p className="text-[11px] text-emerald-700">
                    Credit for unused higher tier days will be deposited directly to Customer Advance liability (Khata).
                  </p>
                </div>
              )}

              {/* Zero Setup Fee Invariant Notice */}
              <div className="flex items-center gap-2 text-[11px] text-emerald-800 bg-emerald-50/50 p-2 rounded-lg border border-emerald-100">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  <strong>Zero Setup Fee Invariant:</strong> Setup fee is PKR 0. One-time setup fees are never repeated on plan changes.
                </span>
              </div>
            </div>
          )}

          {/* 3. Audit Reason & Authorizations */}
          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 block">
                3. Mandatory Commercial Justification & Reason <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={2}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Specify commercial justification, ticket number, or client contract agreement reference..."
                className="w-full p-2.5 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-hidden focus:border-[#9D2558] focus:ring-1 focus:ring-[#9D2558]"
              />
            </div>

            {/* Overdue/Suspended Exception Checkbox if needed */}
            {subscription.status === 'SUSPENDED' && (
              <label className="flex items-start gap-2.5 text-xs text-amber-900 bg-amber-50/90 p-3 rounded-xl border border-amber-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={authorizedOverride}
                  onChange={(e) => setAuthorizedOverride(e.target.checked)}
                  className="rounded text-[#9D2558] focus:ring-[#9D2558] mt-0.5"
                />
                <span>
                  <strong>Authorized Administrative Exception:</strong> This salon is currently suspended. I confirm this plan change has been explicitly authorized by executive leadership.
                </span>
              </label>
            )}

            <div className="text-[11px] font-mono text-slate-400 flex items-center justify-between pt-1">
              <span>Simulated Operator: <strong>Super Administrator</strong></span>
              <span>Simulation Date: <strong>{currentDate}</strong></span>
            </div>
          </div>

          {/* Footer Action Buttons */}
          <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 rounded-xl text-slate-600 hover:text-slate-900 text-xs font-bold transition-colors cursor-pointer"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={!preview?.isValid || !reason.trim() || isSubmitting}
              className={`px-5 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 shadow-sm transition-all cursor-pointer ${
                preview?.isValid && reason.trim() && !isSubmitting
                  ? 'bg-linear-to-r from-[#9D2558] to-[#750D35] hover:from-[#851C47] text-white hover:shadow-md'
                  : 'bg-slate-200 text-slate-400 cursor-not-allowed shadow-none'
              }`}
            >
              <span>
                {isUpgrade
                  ? 'Confirm Plan Upgrade'
                  : isDowngrade
                  ? 'Confirm Plan Downgrade'
                  : 'Confirm Contract Revision'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
