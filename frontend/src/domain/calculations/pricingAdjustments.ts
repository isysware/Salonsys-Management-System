/**
 * SalonSys SaaS Platform Portal — Subscription Pricing & Amount Adjustment Engine
 * 
 * Batch 10P: Canonical calculation engine for subscription pricing controls:
 * - Individual salon subscription price adjustments (increase/decrease)
 * - Custom negotiated monthly and annual subscription rates
 * - Immediate proration vs next-renewal cycle boundaries
 * - Temporary discounts (fixed or percentage) with automatic date expiry
 * - Bulk migration preview & execution for published plan version changes
 * - Existing client price protection invariant (zero silent changes)
 * - Zero setup fee invariant on adjustments and renewals
 */

import {
  Subscription,
  Tenant,
  Plan,
  PlanVersion,
  PlanCode,
  PriceAdjustmentTiming,
  SubscriptionTemporaryDiscount,
  SubscriptionPriceHistoryEntry,
} from '../types';
import {
  assertSafePaisa,
  prorateDailyPaisa,
  addPaisa,
  subtractPaisa,
} from './money';
import {
  calculateDaysBetween,
  calculateDaysRemaining,
  isDateBefore,
  isDateAfter,
} from './dates';

export interface PriceAdjustmentPreviewParams {
  subscription: Subscription;
  tenant: Tenant;
  newMonthlyPaisa: number;
  timing: PriceAdjustmentTiming;
  asOfDate: string;
  isCustomNegotiated?: boolean;
}

export interface PriceAdjustmentPreviewResult {
  currentMonthlyPaisa: number;
  targetMonthlyPaisa: number;
  deltaMonthlyPaisa: number;
  deltaPercent: number;
  isIncrease: boolean;
  isDecrease: boolean;
  timing: PriceAdjustmentTiming;
  effectiveDate: string;
  totalDaysInPeriod: number;
  daysRemaining: number;
  proratedAdjustmentPaisa: number;
  isCharge: boolean;
  isCredit: boolean;
  isValid: boolean;
  validationError?: string;
}

/**
 * Calculates a preview of a subscription price adjustment without modifying state.
 */
export function calculatePriceAdjustmentPreview(
  params: PriceAdjustmentPreviewParams
): PriceAdjustmentPreviewResult {
  const {
    subscription: sub,
    newMonthlyPaisa,
    timing,
    asOfDate,
  } = params;

  // 1. Validation checks
  if (!Number.isInteger(newMonthlyPaisa) || newMonthlyPaisa < 0) {
    return {
      currentMonthlyPaisa: sub.contractMonthlyPaisa,
      targetMonthlyPaisa: newMonthlyPaisa,
      deltaMonthlyPaisa: 0,
      deltaPercent: 0,
      isIncrease: false,
      isDecrease: false,
      timing,
      effectiveDate: asOfDate,
      totalDaysInPeriod: 0,
      daysRemaining: 0,
      proratedAdjustmentPaisa: 0,
      isCharge: false,
      isCredit: false,
      isValid: false,
      validationError: 'Proposed monthly price must be a non-negative integer amount in paisa.',
    };
  }

  try {
    assertSafePaisa(newMonthlyPaisa, 'newMonthlyPaisa');
  } catch (err) {
    return {
      currentMonthlyPaisa: sub.contractMonthlyPaisa,
      targetMonthlyPaisa: newMonthlyPaisa,
      deltaMonthlyPaisa: 0,
      deltaPercent: 0,
      isIncrease: false,
      isDecrease: false,
      timing,
      effectiveDate: asOfDate,
      totalDaysInPeriod: 0,
      daysRemaining: 0,
      proratedAdjustmentPaisa: 0,
      isCharge: false,
      isCredit: false,
      isValid: false,
      validationError: (err as Error).message,
    };
  }

  if (sub.status === 'CANCELLED' || sub.status === 'EXPIRED') {
    return {
      currentMonthlyPaisa: sub.contractMonthlyPaisa,
      targetMonthlyPaisa: newMonthlyPaisa,
      deltaMonthlyPaisa: 0,
      deltaPercent: 0,
      isIncrease: false,
      isDecrease: false,
      timing,
      effectiveDate: asOfDate,
      totalDaysInPeriod: 0,
      daysRemaining: 0,
      proratedAdjustmentPaisa: 0,
      isCharge: false,
      isCredit: false,
      isValid: false,
      validationError: `Cannot adjust price for a ${sub.status.toLowerCase()} subscription agreement.`,
    };
  }

  const currentMonthlyPaisa = sub.contractMonthlyPaisa;
  const deltaMonthlyPaisa = newMonthlyPaisa - currentMonthlyPaisa;
  const deltaPercent =
    currentMonthlyPaisa > 0
      ? Math.round(((newMonthlyPaisa - currentMonthlyPaisa) / currentMonthlyPaisa) * 10000) / 100
      : 0;
  const isIncrease = deltaMonthlyPaisa > 0;
  const isDecrease = deltaMonthlyPaisa < 0;

  // 2. Timing & Proration
  let effectiveDate = asOfDate;
  let totalDaysInPeriod = 0;
  let daysRemaining = 0;
  let proratedAdjustmentPaisa = 0;
  let isCharge = false;
  let isCredit = false;

  if (timing === 'NEXT_RENEWAL') {
    effectiveDate = sub.currentPeriodEnd;
    proratedAdjustmentPaisa = 0;
  } else {
    // IMMEDIATE adjustment: Prorate the remaining days of current cycle
    effectiveDate = asOfDate;
    totalDaysInPeriod = calculateDaysBetween(sub.currentPeriodStart, sub.currentPeriodEnd);
    const rawDaysRemaining = calculateDaysRemaining(sub.currentPeriodEnd, asOfDate);
    daysRemaining = Math.max(0, Math.min(rawDaysRemaining, totalDaysInPeriod));

    if (totalDaysInPeriod > 0 && daysRemaining > 0 && deltaMonthlyPaisa !== 0) {
      const proratedDelta = prorateDailyPaisa(
        Math.abs(deltaMonthlyPaisa),
        daysRemaining,
        totalDaysInPeriod
      );
      proratedAdjustmentPaisa = proratedDelta;

      if (isIncrease) {
        isCharge = true;
      } else if (isDecrease) {
        isCredit = true;
      }
    }
  }

  return {
    currentMonthlyPaisa,
    targetMonthlyPaisa: newMonthlyPaisa,
    deltaMonthlyPaisa,
    deltaPercent,
    isIncrease,
    isDecrease,
    timing,
    effectiveDate,
    totalDaysInPeriod,
    daysRemaining,
    proratedAdjustmentPaisa,
    isCharge,
    isCredit,
    isValid: true,
  };
}

/**
 * Checks whether a temporary discount is active as of a given date (end-inclusive).
 */
export function isTemporaryDiscountActive(
  discount: SubscriptionTemporaryDiscount | null | undefined,
  asOfDate: string
): boolean {
  if (!discount) return false;
  if (!discount.startDate || !discount.endDate) return false;

  // Active if startDate <= asOfDate <= endDate
  const isBeforeStart = isDateBefore(asOfDate, discount.startDate);
  const isAfterEnd = isDateAfter(asOfDate, discount.endDate);

  return !isBeforeStart && !isAfterEnd;
}

/**
 * Calculates the temporary discount amount in paisa for a base rate on a specific date.
 */
export function calculateTemporaryDiscountAmount(
  basePaisa: number,
  discount: SubscriptionTemporaryDiscount | null | undefined,
  asOfDate: string
): number {
  if (!discount || !isTemporaryDiscountActive(discount, asOfDate)) {
    return 0;
  }

  if (discount.discountType === 'PERCENTAGE') {
    const percent = Math.min(100, Math.max(0, discount.percentValue ?? 0));
    return Math.round((basePaisa * percent) / 100);
  }

  // FIXED_AMOUNT: Clamped to base amount
  return Math.min(basePaisa, Math.max(0, discount.discountPaisa));
}

export interface BulkMigrationPreviewParams {
  plan: Plan;
  targetVersion: PlanVersion;
  subscriptions: Subscription[];
  tenants: Tenant[];
}

export interface BulkMigrationTenantCandidate {
  tenantId: string;
  salonName: string;
  subscriptionId: string;
  currentVersionId: string;
  currentVersionNumber: number;
  currentMonthlyPaisa: number;
  proposedMonthlyPaisa: number;
  deltaMonthlyPaisa: number;
  extraBranches: number;
  status: string;
}

export interface BulkMigrationPreviewResult {
  planCode: PlanCode;
  planName: string;
  targetVersionId: string;
  targetVersionNumber: number;
  targetVersionMonthlyPaisa: number;
  targetVersionExtraBranchPaisa: number;
  candidates: BulkMigrationTenantCandidate[];
  totalEligibleTenants: number;
  currentTotalMRRPaisa: number;
  projectedTotalMRRPaisa: number;
  deltaTotalMRRPaisa: number;
}

/**
 * Evaluates the impact of migrating existing subscriptions on a plan to a target version.
 * Pure preview function.
 */
export function calculateBulkMigrationPreview(
  params: BulkMigrationPreviewParams
): BulkMigrationPreviewResult {
  const { plan, targetVersion, subscriptions, tenants } = params;

  const tenantMap = new Map<string, Tenant>(tenants.map((t) => [t.id, t]));
  const versionMap = new Map<string, PlanVersion>(plan.versions.map((v) => [v.id, v]));

  const candidates: BulkMigrationTenantCandidate[] = [];
  let currentTotalMRRPaisa = 0;
  let projectedTotalMRRPaisa = 0;

  for (const sub of subscriptions) {
    if (sub.planCode !== plan.code) continue;
    if (sub.status === 'CANCELLED' || sub.status === 'EXPIRED') continue;

    const tenant = tenantMap.get(sub.tenantId);
    if (!tenant) continue;

    const currentVersion = versionMap.get(sub.planVersionId) || plan.currentVersion;
    const currentVersionNum = currentVersion?.versionNumber || 1;

    // Calculate proposed monthly run rate under target plan version
    const extraBranches = sub.extraBranches || 0;
    const extraBranchPrice = targetVersion.extraBranchMonthlyPricePaisa;
    const proposedMonthly = addPaisa(targetVersion.monthlyPricePaisa, extraBranches * extraBranchPrice);
    const deltaMonthly = proposedMonthly - sub.contractMonthlyPaisa;

    // Only include if on a different version or price is different
    const isDifferent = sub.planVersionId !== targetVersion.id || deltaMonthly !== 0;

    if (isDifferent) {
      candidates.push({
        tenantId: tenant.id,
        salonName: tenant.name,
        subscriptionId: sub.id,
        currentVersionId: sub.planVersionId,
        currentVersionNumber: currentVersionNum,
        currentMonthlyPaisa: sub.contractMonthlyPaisa,
        proposedMonthlyPaisa: proposedMonthly,
        deltaMonthlyPaisa: deltaMonthly,
        extraBranches,
        status: sub.status,
      });

      currentTotalMRRPaisa = addPaisa(currentTotalMRRPaisa, sub.contractMonthlyPaisa);
      projectedTotalMRRPaisa = addPaisa(projectedTotalMRRPaisa, proposedMonthly);
    }
  }

  return {
    planCode: plan.code,
    planName: plan.name,
    targetVersionId: targetVersion.id,
    targetVersionNumber: targetVersion.versionNumber,
    targetVersionMonthlyPaisa: targetVersion.monthlyPricePaisa,
    targetVersionExtraBranchPaisa: targetVersion.extraBranchMonthlyPricePaisa,
    candidates,
    totalEligibleTenants: candidates.length,
    currentTotalMRRPaisa,
    projectedTotalMRRPaisa,
    deltaTotalMRRPaisa: projectedTotalMRRPaisa - currentTotalMRRPaisa,
  };
}
