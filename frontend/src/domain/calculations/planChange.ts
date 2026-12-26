/**
 * SalonSys SaaS Platform Portal — Subscription Plan Upgrade & Downgrade Engine
 * 
 * Canonical logic for subscription plan upgrades, downgrades, and contract revisions.
 * Handles:
 * - Commercial pricing comparison (Monthly rate, extra branches rate, total monthly run-rate)
 * - 20-Feature entitlement comparison (Added vs Removed features)
 * - Immediate mid-cycle proration using end-exclusive daily proration math
 * - Next-renewal scheduled plan change alignment
 * - Branch quota enforcement (e.g. Basic plan 1-branch limit)
 * - Zero setup fee invariant (never charge or repeat one-time setup fee on plan changes)
 */

import {
  Subscription,
  Tenant,
  PlanVersion,
  PlanCode,
  FeatureKey,
  PlanChangeTiming,
} from '../types';
import { assertSafePaisa, prorateDailyPaisa } from './money';
import { calculateDaysBetween, isDateAfter } from './dates';

export const PLAN_TIER_RANK: Record<PlanCode, number> = {
  BASIC: 1,
  STANDARD: 2,
  PRO: 3,
};

export interface PlanChangePreviewParams {
  subscription: Subscription;
  tenant: Tenant;
  currentPlanVersion: PlanVersion;
  targetPlanVersion: PlanVersion;
  targetPlanCode: PlanCode;
  targetExtraBranches?: number;
  timing: PlanChangeTiming;
  asOfDate: string;
}

export interface PlanChangePreviewResult {
  changeType: 'UPGRADE' | 'DOWNGRADE' | 'REVISION';
  currentPlanCode: PlanCode;
  targetPlanCode: PlanCode;
  currentPlanVersionId: string;
  targetPlanVersionId: string;

  // Pricing & Branches
  currentMonthlyRatePaisa: number;
  targetMonthlyRatePaisa: number;
  currentExtraBranches: number;
  targetExtraBranches: number;
  currentExtraBranchMonthlyPricePaisa: number;
  targetExtraBranchMonthlyPricePaisa: number;
  currentTotalMonthlyPaisa: number;
  targetTotalMonthlyPaisa: number;
  monthlyDifferencePaisa: number; // positive = increase, negative = decrease

  // Timing & Days
  timing: PlanChangeTiming;
  effectiveDate: string;
  totalDaysInPeriod: number;
  daysElapsed: number;
  daysRemaining: number;

  // Prorated Adjustment
  proratedAdjustmentPaisa: number;
  isCharge: boolean;
  isCredit: boolean;

  // Features
  currentFeatures: FeatureKey[];
  targetFeatures: FeatureKey[];
  addedFeatures: FeatureKey[];
  removedFeatures: FeatureKey[];

  // Validation
  isBranchQuotaExceeded: boolean;
  branchQuotaError?: string;
  isValid: boolean;
  validationError?: string;
}

/**
 * Calculates a comprehensive preview of an upgrade, downgrade, or revision.
 * Strictly pure function without modifying state.
 */
export function calculatePlanChangePreview(
  params: PlanChangePreviewParams
): PlanChangePreviewResult {
  const {
    subscription: sub,
    tenant,
    currentPlanVersion,
    targetPlanVersion,
    targetPlanCode,
    timing,
    asOfDate,
  } = params;

  // 1. Determine Change Direction
  const currentRank = PLAN_TIER_RANK[sub.planCode] || 1;
  const targetRank = PLAN_TIER_RANK[targetPlanCode] || 1;

  let changeType: 'UPGRADE' | 'DOWNGRADE' | 'REVISION' = 'REVISION';
  if (targetRank > currentRank) {
    changeType = 'UPGRADE';
  } else if (targetRank < currentRank) {
    changeType = 'DOWNGRADE';
  }

  // 2. Extra Branches & Quota Validation
  const currentExtraBranches = sub.extraBranches || 0;
  let targetExtraBranches =
    params.targetExtraBranches !== undefined
      ? params.targetExtraBranches
      : currentExtraBranches;

  if (targetPlanCode === 'BASIC') {
    targetExtraBranches = 0;
  }

  const totalBranchesCount =
    tenant.branchesCount || (tenant.branches ? tenant.branches.length : 1);

  let isBranchQuotaExceeded = false;
  let branchQuotaError: string | undefined;

  if (targetPlanCode === 'BASIC' && totalBranchesCount > 1) {
    isBranchQuotaExceeded = true;
    branchQuotaError = `Salon '${tenant.name}' operates ${totalBranchesCount} locations, but the Basic plan strictly permits a maximum of 1 branch. Please consolidate or remove additional branches before downgrading.`;
  }

  // 3. Pricing & Differences
  const currentMonthlyRatePaisa = currentPlanVersion.monthlyPricePaisa;
  const targetMonthlyRatePaisa = targetPlanVersion.monthlyPricePaisa;
  assertSafePaisa(currentMonthlyRatePaisa, 'currentMonthlyRatePaisa');
  assertSafePaisa(targetMonthlyRatePaisa, 'targetMonthlyRatePaisa');

  const currentExtraBranchMonthlyPricePaisa =
    currentPlanVersion.extraBranchMonthlyPricePaisa || 0;
  const targetExtraBranchMonthlyPricePaisa =
    targetPlanVersion.extraBranchMonthlyPricePaisa || 0;

  const currentTotalMonthlyPaisa =
    currentMonthlyRatePaisa + currentExtraBranches * currentExtraBranchMonthlyPricePaisa;
  const targetTotalMonthlyPaisa =
    targetMonthlyRatePaisa + targetExtraBranches * targetExtraBranchMonthlyPricePaisa;

  assertSafePaisa(currentTotalMonthlyPaisa, 'currentTotalMonthlyPaisa');
  assertSafePaisa(targetTotalMonthlyPaisa, 'targetTotalMonthlyPaisa');

  const monthlyDifferencePaisa = targetTotalMonthlyPaisa - currentTotalMonthlyPaisa;

  // 4. Feature Entitlements Comparison
  const currentFeatures = currentPlanVersion.allowedModules || [];
  const targetFeatures = targetPlanVersion.allowedModules || [];

  const addedFeatures = targetFeatures.filter((f: FeatureKey) => !currentFeatures.includes(f));
  const removedFeatures = currentFeatures.filter((f: FeatureKey) => !targetFeatures.includes(f));

  // 5. Timing, Days, and Proration
  const totalDaysInPeriod = calculateDaysBetween(
    sub.currentPeriodStart,
    sub.currentPeriodEnd
  );

  let effectiveDate: string;
  let daysElapsed: number;
  let daysRemaining: number;
  let proratedAdjustmentPaisa = 0;
  let isCharge = false;
  let isCredit = false;

  if (timing === 'IMMEDIATE') {
    effectiveDate = asOfDate;
    daysElapsed = Math.min(
      totalDaysInPeriod,
      Math.max(0, calculateDaysBetween(sub.currentPeriodStart, effectiveDate))
    );
    daysRemaining = Math.max(
      0,
      calculateDaysBetween(effectiveDate, sub.currentPeriodEnd)
    );

    const isAnnual = sub.billingCycle === 'ANNUAL';
    const termDifferencePaisa = isAnnual
      ? monthlyDifferencePaisa * 12
      : monthlyDifferencePaisa;

    if (totalDaysInPeriod > 0 && daysRemaining > 0 && termDifferencePaisa !== 0) {
      if (termDifferencePaisa > 0) {
        // Upgrade: Prorated charge for the remaining coverage days
        proratedAdjustmentPaisa = prorateDailyPaisa(
          termDifferencePaisa,
          daysRemaining,
          totalDaysInPeriod
        );
        isCharge = true;
      } else {
        // Downgrade: Prorated credit for unused portion of higher tier
        proratedAdjustmentPaisa = prorateDailyPaisa(
          Math.abs(termDifferencePaisa),
          daysRemaining,
          totalDaysInPeriod
        );
        isCredit = true;
      }
    }
  } else {
    // NEXT_RENEWAL: Aligns with currentPeriodEnd; zero mid-cycle proration
    effectiveDate = sub.currentPeriodEnd;
    daysElapsed = totalDaysInPeriod;
    daysRemaining = 0;
    proratedAdjustmentPaisa = 0;
    isCharge = false;
    isCredit = false;
  }

  // 6. Overall Validity
  let isValid = true;
  let validationError: string | undefined;

  if (isBranchQuotaExceeded) {
    isValid = false;
    validationError = branchQuotaError;
  } else if (
    sub.planCode === targetPlanCode &&
    currentMonthlyRatePaisa === targetMonthlyRatePaisa &&
    currentExtraBranches === targetExtraBranches &&
    sub.planVersionId === targetPlanVersion.id
  ) {
    isValid = false;
    validationError = 'Target plan, version, and extra branch configuration are identical to the current active subscription.';
  } else if (sub.status === 'CANCELLED') {
    isValid = false;
    validationError = 'Cannot change plan on a cancelled subscription agreement.';
  }

  return {
    changeType,
    currentPlanCode: sub.planCode,
    targetPlanCode,
    currentPlanVersionId: sub.planVersionId,
    targetPlanVersionId: targetPlanVersion.id,

    currentMonthlyRatePaisa,
    targetMonthlyRatePaisa,
    currentExtraBranches,
    targetExtraBranches,
    currentExtraBranchMonthlyPricePaisa,
    targetExtraBranchMonthlyPricePaisa,
    currentTotalMonthlyPaisa,
    targetTotalMonthlyPaisa,
    monthlyDifferencePaisa,

    timing,
    effectiveDate,
    totalDaysInPeriod,
    daysElapsed,
    daysRemaining,

    proratedAdjustmentPaisa,
    isCharge,
    isCredit,

    currentFeatures,
    targetFeatures,
    addedFeatures,
    removedFeatures,

    isBranchQuotaExceeded,
    branchQuotaError,
    isValid,
    validationError,
  };
}
