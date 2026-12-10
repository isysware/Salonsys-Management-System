/**
 * SalonSys SaaS Platform Portal — Renewal Billing & Invoice Operations Engine
 * 
 * Implements canonical monthly and annual renewal calculations, billing anchor
 * alignments (Anniversary, 1st of Month, Custom First Period, Calendar Month),
 * end-exclusive [periodStart, periodEnd) coverage, extra branch recurring charges,
 * and duplicate billing prevention.
 * 
 * Invariants:
 * 1. Setup fee is strictly 0 PKR on renewals (one-time setup fee is never repeated).
 * 2. Natural billing identity: (tenantId + purpose + periodStart + periodEnd) must be unique.
 * 3. Issuing an invoice does NOT mark it paid or extend subscription entitlement.
 * 4. Advance credit application reduces outstanding balance without duplicate cash collection.
 * 5. Strict minor unit currency: 1 PKR = 100 paisa (safe integers).
 */

import {
  Subscription,
  Tenant,
  Plan,
  PlanVersion,
  Invoice,
  InvoiceLine,
  BillingCycle,
  BillingAnchorType,
} from '../types';
import { PlatformState } from '../selectors';
import {
  addPaisa,
  subtractPaisa,
  assertSafePaisa,
  calculateTaxExclusive,
  calculateTaxInclusive,
} from './money';
import {
  addDays,
  addMonths,
  formatISODate,
  parseISODate,
  calculateDaysRemaining,
  getDaysInMonth,
  isDateBefore,
  isDateAfter,
} from './dates';
import { isTemporaryDiscountActive } from './pricingAdjustments';

export interface NextRenewalPeriodResult {
  periodStart: string;
  periodEnd: string;
  anchorType: BillingAnchorType;
  billingCycle: BillingCycle;
}

/**
 * Calculates the canonical next renewal period [periodStart, periodEnd)
 * for a subscription based on its billing cycle, anchor type, and month-end rules.
 */
export function calculateNextRenewalPeriod(
  sub: Subscription,
  billingCycleOverride?: BillingCycle
): NextRenewalPeriodResult {
  const billingCycle = billingCycleOverride || sub.billingCycle || 'MONTHLY';
  const periodStart = sub.currentPeriodEnd;
  const startParsed = parseISODate(periodStart);

  // Extract original anchor day:
  const origStartParsed = parseISODate(sub.currentPeriodStart);
  let targetDay = startParsed.day;

  if (sub.billingAnchorType === 'ANNIVERSARY') {
    // Preserve anniversary day if currentPeriodEnd was clamped by month end (e.g., Jan 31 -> Feb 28 -> Mar 31)
    targetDay = Math.max(origStartParsed.day, startParsed.day);
  } else if (
    sub.billingAnchorType === 'FIRST_OF_MONTH' ||
    sub.billingAnchorType === 'CALENDAR_MONTH' ||
    sub.billingAnchorType === 'CUSTOM_FIRST_PERIOD'
  ) {
    // Standard calendar month anchor aligns to the 1st
    targetDay = 1;
  }

  const monthsToAdd = billingCycle === 'ANNUAL' ? 12 : 1;
  let targetYear = startParsed.year;
  let targetMonth = startParsed.month + monthsToAdd;

  while (targetMonth > 12) {
    targetYear += 1;
    targetMonth -= 12;
  }
  while (targetMonth < 1) {
    targetYear -= 1;
    targetMonth += 12;
  }

  const daysInTargetMonth = getDaysInMonth(targetYear, targetMonth);
  const clampedDay = Math.min(targetDay, daysInTargetMonth);
  const periodEnd = formatISODate(targetYear, targetMonth, clampedDay);

  if (!isDateBefore(periodStart, periodEnd)) {
    throw new Error(
      `[Renewal Billing Engine] Invalid renewal range: start (${periodStart}) must precede end (${periodEnd}).`
    );
  }

  return {
    periodStart,
    periodEnd,
    anchorType: sub.billingAnchorType === 'CUSTOM_FIRST_PERIOD' ? 'FIRST_OF_MONTH' : sub.billingAnchorType,
    billingCycle,
  };
}

export interface RenewalInvoicePreviewParams {
  subscription: Subscription;
  tenant: Tenant;
  planVersion: PlanVersion;
  existingInvoices?: Invoice[];
  currentDate: string;
  billingCycle?: BillingCycle;
  issueDate?: string;
  dueDate?: string;
  customDiscountPaisa?: number;
  customDiscountReason?: string;
  taxRatePercent?: number;
  isTaxInclusive?: boolean;
  leadTimeDays?: number;
  actor?: string;
  customInvoiceNumber?: string;
}

export interface RenewalInvoicePreviewResult {
  invoice: Invoice;
  periodStart: string;
  periodEnd: string;
  billingCycle: BillingCycle;
  daysUntilRenewal: number;
  isWithinLeadTime: boolean;
  isAlreadyBilled: boolean;
  existingInvoice?: Invoice;
  baseSubscriptionPaisa: number;
  extraBranchesCount: number;
  extraBranchUnitPricePaisa: number;
  extraBranchesPaisa: number;
  discountPaisa: number;
  discountReason?: string;
  taxPaisa: number;
  totalPaisa: number;
  setupFeePaisa: number; // Invariant: strictly 0
}

/**
 * Calculates a preview of the upcoming renewal invoice without modifying state.
 * Validates natural billing identity and checks if the period is already billed.
 */
export function calculateRenewalInvoicePreview(
  params: RenewalInvoicePreviewParams
): RenewalInvoicePreviewResult {
  const {
    subscription: sub,
    tenant,
    planVersion,
    existingInvoices = [],
    currentDate,
    billingCycle = sub.billingCycle || 'MONTHLY',
    issueDate = currentDate,
    customDiscountPaisa = 0,
    customDiscountReason,
    taxRatePercent = 0,
    isTaxInclusive = false,
    leadTimeDays = 7,
    actor = 'Super Administrator',
    customInvoiceNumber,
  } = params;

  // 1. Calculate next period coverage
  const { periodStart, periodEnd } = calculateNextRenewalPeriod(sub, billingCycle);

  // 2. Lead-time eligibility
  const daysUntilRenewal = calculateDaysRemaining(sub.currentPeriodEnd, currentDate);
  const isWithinLeadTime = daysUntilRenewal <= leadTimeDays;

  // 3. Natural billing identity check: is this period already billed?
  const existingInvoice = existingInvoices.find(
    (inv) =>
      inv.tenantId === sub.tenantId &&
      (inv.purpose === 'MONTHLY_RENEWAL' || inv.purpose === 'ANNUAL_SUBSCRIPTION') &&
      inv.periodStart === periodStart &&
      inv.periodEnd === periodEnd &&
      inv.status !== 'VOIDED'
  );
  const isAlreadyBilled = Boolean(existingInvoice);

  // 4. Contract pricing resolution:
  // Subscriptions preserve historical contract pricing (contractMonthlyPaisa),
  // or apply scheduled plan changes if configured for next renewal.
  const extraBranchesCount =
    sub.scheduledExtraBranches !== undefined ? sub.scheduledExtraBranches : (sub.extraBranches || 0);
  const extraBranchUnitPricePaisa =
    tenant.extraBranchPricePaisa ?? planVersion.extraBranchMonthlyPricePaisa;
  assertSafePaisa(extraBranchUnitPricePaisa, 'extraBranchUnitPricePaisa');

  let baseSubscriptionPaisa: number;
  let extraBranchesPaisa: number;
  let branchUnitPriceForLine: number;

  const isScheduledChange = Boolean(sub.scheduledPlanCode && sub.scheduledPlanCode !== sub.planCode);

  // Determine effective monthly base rate (accounting for scheduled price adjustments and custom negotiated pricing)
  const monthlyExtra = extraBranchesCount * extraBranchUnitPricePaisa;
  let effectiveMonthlyBase: number;
  if (isScheduledChange) {
    effectiveMonthlyBase = planVersion.monthlyPricePaisa;
  } else if (sub.scheduledPriceAdjustment && sub.scheduledPriceAdjustment.timing === 'NEXT_RENEWAL') {
    effectiveMonthlyBase = Math.max(0, sub.scheduledPriceAdjustment.newMonthlyPaisa - monthlyExtra);
  } else if (sub.customBasePricePaisa !== undefined && sub.customBasePricePaisa >= 0) {
    effectiveMonthlyBase = sub.customBasePricePaisa;
  } else {
    const contractedBase = Math.max(0, sub.contractMonthlyPaisa - monthlyExtra);
    effectiveMonthlyBase = contractedBase > 0 ? contractedBase : planVersion.monthlyPricePaisa;
  }

  if (billingCycle === 'ANNUAL') {
    // Annual recurring charge
    if (planVersion.annualPricePaisa && planVersion.annualPricePaisa > 0 && !sub.customBasePricePaisa) {
      baseSubscriptionPaisa = planVersion.annualPricePaisa;
    } else {
      baseSubscriptionPaisa = effectiveMonthlyBase * 12;
    }
    branchUnitPriceForLine = extraBranchUnitPricePaisa * 12;
    extraBranchesPaisa = extraBranchesCount * branchUnitPriceForLine;
  } else {
    // Monthly recurring charge
    baseSubscriptionPaisa = effectiveMonthlyBase;
    branchUnitPriceForLine = extraBranchUnitPricePaisa;
    extraBranchesPaisa = extraBranchesCount * branchUnitPriceForLine;
  }

  assertSafePaisa(baseSubscriptionPaisa, 'baseSubscriptionPaisa');
  assertSafePaisa(extraBranchesPaisa, 'extraBranchesPaisa');

  // 5. Discount calculation (including active temporary discounts)
  let effectiveDiscountPaisa = customDiscountPaisa;
  let effectiveDiscountReason = customDiscountReason;

  if (sub.temporaryDiscount && isTemporaryDiscountActive(sub.temporaryDiscount, periodStart)) {
    let tempDiscountAmount = 0;
    if (sub.temporaryDiscount.discountType === 'PERCENTAGE') {
      const pct = Math.min(100, Math.max(0, sub.temporaryDiscount.percentValue || 0));
      tempDiscountAmount = Math.round((baseSubscriptionPaisa * pct) / 100);
    } else {
      tempDiscountAmount = billingCycle === 'ANNUAL'
        ? sub.temporaryDiscount.discountPaisa * 12
        : sub.temporaryDiscount.discountPaisa;
    }
    effectiveDiscountPaisa = Math.max(effectiveDiscountPaisa, tempDiscountAmount);
    if (!effectiveDiscountReason) {
      effectiveDiscountReason = `${sub.temporaryDiscount.reason} (Promo Discount)`;
    }
  }

  assertSafePaisa(effectiveDiscountPaisa, 'effectiveDiscountPaisa');
  const discountPaisa = Math.min(baseSubscriptionPaisa, Math.max(0, effectiveDiscountPaisa));

  const netBasePaisa = subtractPaisa(baseSubscriptionPaisa, discountPaisa);
  const netSubtotalPaisa = addPaisa(netBasePaisa, extraBranchesPaisa);

  // 6. Tax calculation
  let taxPaisa = 0;
  if (taxRatePercent > 0) {
    if (isTaxInclusive) {
      taxPaisa = calculateTaxInclusive(netSubtotalPaisa, taxRatePercent).taxAmountPaisa;
    } else {
      taxPaisa = calculateTaxExclusive(netSubtotalPaisa, taxRatePercent).taxAmountPaisa;
    }
  }

  const totalPaisa = isTaxInclusive
    ? netSubtotalPaisa
    : addPaisa(netSubtotalPaisa, taxPaisa);
  assertSafePaisa(totalPaisa, 'totalPaisa');

  // Due date defaults to renewal period start date (coverage effective date) or 7 days from issue
  const defaultDueDate = isDateAfter(periodStart, issueDate)
    ? periodStart
    : addDays(issueDate, 7);
  const dueDate = params.dueDate || defaultDueDate;

  // Deterministic IDs
  const cleanSlug = tenant.slug.replace(/[^a-z0-9]/gi, '').toLowerCase();
  const dateSuffix = periodStart.replace(/-/g, '');
  const invoiceNumber =
    customInvoiceNumber ||
    `INV-REN-${cleanSlug.slice(0, 6).toUpperCase()}-${dateSuffix}`;
  const invoiceId = `inv-ren-${cleanSlug}-${periodStart}`;
  const idempotencyKey = `idemp-ren-${sub.tenantId}-${periodStart}`;

  // 7. Invoice Lines — STRICT INVARIANT: Setup fee is 0 PKR (no setup fee line)
  const lines: InvoiceLine[] = [];

  // Line 1: Subscription Service Charge
  lines.push({
    id: `line-${invoiceId}-sub`,
    invoiceId,
    description: `${planVersion.name} — ${
      billingCycle === 'ANNUAL' ? 'Annual Subscription Renewal' : 'Monthly Subscription Renewal'
    } (${periodStart} to ${periodEnd})`,
    purpose: billingCycle === 'ANNUAL' ? 'ANNUAL_SUBSCRIPTION' : 'MONTHLY_RENEWAL',
    quantity: 1,
    unitPricePaisa: baseSubscriptionPaisa,
    subtotalPaisa: baseSubscriptionPaisa,
    discountPaisa,
    taxPaisa: isTaxInclusive
      ? calculateTaxInclusive(netBasePaisa, taxRatePercent).taxAmountPaisa
      : calculateTaxExclusive(netBasePaisa, taxRatePercent).taxAmountPaisa,
  });

  // Line 2: Extra Branches Add-On (if applicable)
  if (extraBranchesCount > 0) {
    const branchDesc = `Additional Branches Add-On (${extraBranchesCount} location${
      extraBranchesCount > 1 ? 's' : ''
    }${billingCycle === 'ANNUAL' ? ' × 12 months' : ''} @ PKR ${(
      extraBranchUnitPricePaisa / 100
    ).toLocaleString()}/mo)`;

    lines.push({
      id: `line-${invoiceId}-branch`,
      invoiceId,
      description: branchDesc,
      purpose: 'EXTRA_BRANCH',
      quantity: extraBranchesCount,
      unitPricePaisa: branchUnitPriceForLine,
      subtotalPaisa: extraBranchesPaisa,
      discountPaisa: 0,
      taxPaisa: isTaxInclusive
        ? calculateTaxInclusive(extraBranchesPaisa, taxRatePercent).taxAmountPaisa
        : calculateTaxExclusive(extraBranchesPaisa, taxRatePercent).taxAmountPaisa,
    });
  }

  const invoice: Invoice = {
    id: invoiceId,
    invoiceNumber,
    tenantId: sub.tenantId,
    purpose: billingCycle === 'ANNUAL' ? 'ANNUAL_SUBSCRIPTION' : 'MONTHLY_RENEWAL',
    issueDate,
    dueDate,
    periodStart,
    periodEnd,
    lines,
    subtotalPaisa: addPaisa(baseSubscriptionPaisa, extraBranchesPaisa),
    discountPaisa,
    subscriptionDiscountPaisa: discountPaisa,
    setupDiscountPaisa: 0,
    taxPaisa,
    subscriptionTaxPaisa: taxPaisa,
    setupTaxPaisa: 0,
    taxRatePercent,
    isTaxInclusive,
    totalPaisa,
    paidAmountPaisa: 0,
    outstandingPaisa: totalPaisa,
    status: 'ISSUED',
    isOverdue: false,
    idempotencyKey,
    allocations: [],
    creditNotes: [],
  };

  return {
    invoice,
    periodStart,
    periodEnd,
    billingCycle,
    daysUntilRenewal,
    isWithinLeadTime,
    isAlreadyBilled,
    existingInvoice,
    baseSubscriptionPaisa,
    extraBranchesCount,
    extraBranchUnitPricePaisa,
    extraBranchesPaisa,
    discountPaisa,
    discountReason: effectiveDiscountReason,
    taxPaisa,
    totalPaisa,
    setupFeePaisa: 0,
  };
}

export interface DueRenewalItem {
  subscription: Subscription;
  tenant: Tenant;
  planVersion: PlanVersion;
  preview: RenewalInvoicePreviewResult;
}

/**
 * Finds all active or grace subscriptions that are eligible for renewal invoice generation
 * within the specified lead time (default 7 days) and have NOT already been billed for the next period.
 */
export function findDueRenewalSubscriptions(
  state: PlatformState,
  leadTimeDays = 7
): DueRenewalItem[] {
  const currentDate = state.simulationSettings?.currentDate || '2026-11-02';
  const dueItems: DueRenewalItem[] = [];

  for (const tenant of state.tenants || []) {
    // Exclude cancelled and suspended salons
    if (tenant.status === 'CANCELLED' || tenant.status === 'SUSPENDED') {
      continue;
    }

    const sub = (state.subscriptions || []).find((s: Subscription) => s.tenantId === tenant.id);
    if (!sub) continue;

    // Must be in active, grace, or past_due status
    if (sub.status !== 'ACTIVE' && sub.status !== 'GRACE' && sub.status !== 'PAST_DUE' && sub.status !== 'TRIALING') {
      continue;
    }

    // Must not be future-starting
    if (isDateAfter(sub.currentPeriodStart, currentDate)) {
      continue;
    }

    // Check days remaining
    const daysRemaining = calculateDaysRemaining(sub.currentPeriodEnd, currentDate);
    if (daysRemaining > leadTimeDays) {
      continue; // Renewal is outside lead time window
    }

    // Resolve plan version (honoring scheduled plan upgrade/downgrade for next renewal)
    const effectivePlanCode = sub.scheduledPlanCode || sub.planCode;
    const targetVersionId = sub.scheduledPlanVersionId || sub.planVersionId;
    const plan = (state.plans || []).find((p: Plan) => p.code === effectivePlanCode);
    const planVersion =
      plan?.versions.find((v: PlanVersion) => v.id === targetVersionId) ||
      plan?.currentVersion || {
        id: targetVersionId || 'pv-default',
        versionNumber: '1.0',
        name: effectivePlanCode,
        monthlyPricePaisa: sub.scheduledPlanCode
          ? (plan?.currentVersion?.monthlyPricePaisa || sub.contractMonthlyPaisa)
          : sub.contractMonthlyPaisa,
        annualPricePaisa:
          (sub.scheduledPlanCode
            ? (plan?.currentVersion?.monthlyPricePaisa || sub.contractMonthlyPaisa)
            : sub.contractMonthlyPaisa) * 12,
        setupFeePaisa: 0,
        includedBranches: 1,
        extraBranchMonthlyPricePaisa: 100000,
        features: [],
        effectiveFrom: '2026-01-01',
        isCurrent: true,
      };

    // Calculate preview
    const preview = calculateRenewalInvoicePreview({
      subscription: sub,
      tenant,
      planVersion: planVersion as PlanVersion,
      existingInvoices: state.invoices || [],
      currentDate,
      leadTimeDays,
    });

    // If not already billed, add to due queue
    if (!preview.isAlreadyBilled) {
      dueItems.push({
        subscription: sub,
        tenant,
        planVersion: planVersion as PlanVersion,
        preview,
      });
    }
  }

  return dueItems.sort((a, b) => a.preview.daysUntilRenewal - b.preview.daysUntilRenewal);
}

/**
 * Generates an array of batch renewal invoices for all eligible salons.
 */
export function generateBatchRenewalInvoices(
  state: PlatformState,
  options?: { leadTimeDays?: number; actor?: string }
): {
  invoices: Invoice[];
  count: number;
  totalPaisa: number;
} {
  const dueItems = findDueRenewalSubscriptions(state, options?.leadTimeDays ?? 7);
  const invoices = dueItems.map((item) => item.preview.invoice);
  const totalPaisa = invoices.reduce((sum, inv) => addPaisa(sum, inv.totalPaisa), 0);

  return {
    invoices,
    count: invoices.length,
    totalPaisa,
  };
}
