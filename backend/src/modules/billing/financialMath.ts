import type {
  BillingAnchorType,
  BillingCycle,
  DiscountType,
  InvoiceLinePurpose,
  InvoicePurpose,
} from '@prisma/client';
import type { PlanCode } from '../../lib/planCode.js';
import {
  addDays,
  addMonthsClamped,
  calculateDaysBetween,
  calculateNextRenewalPeriod,
  getDaysInMonth,
  parseISODate,
} from '../../lib/dates.js';
import {
  calculatePercentageBigInt,
  calculateTaxExclusiveBigInt,
  calculateTaxInclusiveBigInt,
  prorateDailyBigInt,
  serializePaisaDTO,
} from '../../lib/money.js';
import { ValidationError } from '../../lib/errors.js';

export interface ComputedInvoiceLine {
  lineOrder: number;
  description: string;
  purpose: InvoiceLinePurpose;
  quantity: number;
  unitPricePaisa: bigint;
  subtotalPaisa: bigint;
  discountPaisa: bigint;
  taxPaisa: bigint;
}

export interface ComputedFirstInvoice {
  purpose: InvoicePurpose;
  issueDate: string;
  dueDate: string;
  periodStart: string;
  periodEnd: string;
  subtotalPaisa: bigint;
  setupDiscountPaisa: bigint;
  subscriptionDiscountPaisa: bigint;
  discountPaisa: bigint;
  setupTaxPaisa: bigint;
  subscriptionTaxPaisa: bigint;
  taxPaisa: bigint;
  extraBranchesPaisa: bigint;
  taxRatePercent: number;
  isTaxInclusive: boolean;
  grossTotalPaisa: bigint;
  netSetupFeePaisa: bigint;
  netSubscriptionPaisa: bigint;
  lines: ComputedInvoiceLine[];
  pricingSnapshot: Record<string, unknown>;
}

export function computeFirstInvoiceBreakdown(params: {
  planCode: PlanCode;
  planName: string;
  planVersionId: string;
  catalogSetupFeePaisa: bigint;
  catalogMonthlyPricePaisa: bigint;
  catalogAnnualPricePaisa: bigint;
  agreedSetupFeePaisa: bigint;
  agreedMonthlyPricePaisa: bigint;
  agreedAnnualPricePaisa?: bigint;
  setupFeeWaived: boolean;
  setupDiscountPaisa?: bigint;
  setupDiscountReason?: string;
  subscriptionDiscountPaisa?: bigint;
  subscriptionDiscountReason?: string;
  extraBranchesCount: number;
  extraBranchUnitPricePaisa: bigint;
  billingCycle: BillingCycle;
  billingAnchorType: BillingAnchorType;
  startDate: string;
  periodEnd: string;
  issueDate: string;
  dueDate: string;
  taxRatePercent: number;
  isTaxInclusive: boolean;
  taxPolicyName?: string;
  actorName: string;
  customFirstPeriodPaisa?: bigint;
}): ComputedFirstInvoice {
  parseISODate(params.issueDate);
  parseISODate(params.dueDate);
  parseISODate(params.startDate);
  parseISODate(params.periodEnd);

  if (params.periodEnd <= params.startDate) {
    throw new ValidationError('Invoice periodEnd must be strictly after startDate.');
  }
  if (params.dueDate < params.issueDate) {
    throw new ValidationError('Invoice dueDate cannot precede issueDate.');
  }
  if (params.taxRatePercent < 0 || params.taxRatePercent > 100) {
    throw new ValidationError('Tax rate percentage must be between 0 and 100.');
  }
  if (params.planCode === 'BASIC' && params.extraBranchesCount > 0) {
    throw new ValidationError('Basic plan strictly prohibits extra branches.', undefined, 'BASIC_BRANCH_LIMIT');
  }

  const rawSetupFee = params.agreedSetupFeePaisa;
  if (rawSetupFee < 0n) {
    throw new ValidationError('Agreed setup fee cannot be negative.');
  }

  let setupDiscount = 0n;
  if (params.setupFeeWaived) {
    setupDiscount = rawSetupFee;
  } else if (params.setupDiscountPaisa && params.setupDiscountPaisa > 0n) {
    setupDiscount = params.setupDiscountPaisa > rawSetupFee ? rawSetupFee : params.setupDiscountPaisa;
  }
  const netSetupPreTax = rawSetupFee - setupDiscount;

  const isProratedInitialPeriod =
    params.customFirstPeriodPaisa !== undefined ||
    params.billingAnchorType === 'CUSTOM_FIRST_PERIOD' ||
    ((params.billingAnchorType === 'FIRST_OF_MONTH' ||
      params.billingAnchorType === 'CALENDAR_MONTH') &&
      parseISODate(params.startDate).day !== 1 &&
      params.periodEnd !== addMonthsClamped(params.startDate, params.billingCycle === 'ANNUAL' ? 12 : 1));

  const daysActive = calculateDaysBetween(params.startDate, params.periodEnd);
  const startParsed = parseISODate(params.startDate);
  const daysInStartMonth = getDaysInMonth(startParsed.year, startParsed.month);

  let baseSubscriptionPaisa: bigint;
  if (params.customFirstPeriodPaisa !== undefined) {
    baseSubscriptionPaisa = params.customFirstPeriodPaisa;
  } else if (isProratedInitialPeriod) {
    baseSubscriptionPaisa = prorateDailyBigInt(
      params.agreedMonthlyPricePaisa,
      daysActive,
      daysInStartMonth
    );
  } else if (params.billingCycle === 'ANNUAL') {
    baseSubscriptionPaisa =
      params.agreedAnnualPricePaisa ??
      (params.agreedMonthlyPricePaisa !== params.catalogMonthlyPricePaisa
        ? params.agreedMonthlyPricePaisa * 12n
        : params.catalogAnnualPricePaisa);
  } else {
    baseSubscriptionPaisa = params.agreedMonthlyPricePaisa;
  }

  let branchUnitForLine = params.extraBranchUnitPricePaisa;
  let extraBranchesPaisa = 0n;
  if (params.extraBranchesCount > 0) {
    if (isProratedInitialPeriod) {
      branchUnitForLine = prorateDailyBigInt(
        params.extraBranchUnitPricePaisa,
        daysActive,
        daysInStartMonth
      );
      extraBranchesPaisa = branchUnitForLine * BigInt(params.extraBranchesCount);
    } else if (params.billingCycle === 'ANNUAL') {
      branchUnitForLine = params.extraBranchUnitPricePaisa * 12n;
      extraBranchesPaisa = branchUnitForLine * BigInt(params.extraBranchesCount);
    } else {
      extraBranchesPaisa = params.extraBranchUnitPricePaisa * BigInt(params.extraBranchesCount);
    }
  }

  const rawSubDiscount = params.subscriptionDiscountPaisa ?? 0n;
  const subscriptionDiscountPaisa =
    rawSubDiscount > baseSubscriptionPaisa ? baseSubscriptionPaisa : rawSubDiscount;
  const netBaseSubscription = baseSubscriptionPaisa - subscriptionDiscountPaisa;

  const subtotalPaisa = rawSetupFee + baseSubscriptionPaisa + extraBranchesPaisa;
  const totalDiscountPaisa = setupDiscount + subscriptionDiscountPaisa;
  const netBeforeTax = netSetupPreTax + netBaseSubscription + extraBranchesPaisa;

  const taxHelper = params.isTaxInclusive
    ? calculateTaxInclusiveBigInt
    : calculateTaxExclusiveBigInt;

  const setupTaxPaisa =
    params.taxRatePercent > 0 && netSetupPreTax > 0n
      ? taxHelper(netSetupPreTax, params.taxRatePercent).taxAmountPaisa
      : 0n;
  const subBaseTaxPaisa =
    params.taxRatePercent > 0 && netBaseSubscription > 0n
      ? taxHelper(netBaseSubscription, params.taxRatePercent).taxAmountPaisa
      : 0n;
  const branchTaxPaisa =
    params.taxRatePercent > 0 && extraBranchesPaisa > 0n
      ? taxHelper(extraBranchesPaisa, params.taxRatePercent).taxAmountPaisa
      : 0n;

  const subscriptionTaxPaisa = subBaseTaxPaisa + branchTaxPaisa;
  const taxPaisa = setupTaxPaisa + subscriptionTaxPaisa;
  const grossTotalPaisa = params.isTaxInclusive ? netBeforeTax : netBeforeTax + taxPaisa;

  const lines: ComputedInvoiceLine[] = [
    {
      lineOrder: 1,
      description: `${params.planName} — One-Time Setup & Onboarding Fee${
        params.setupFeeWaived ? ' (Waived)' : setupDiscount > 0n ? ' (Discounted)' : ''
      }`,
      purpose: 'SETUP_FEE',
      quantity: 1,
      unitPricePaisa: rawSetupFee,
      subtotalPaisa: rawSetupFee,
      discountPaisa: setupDiscount,
      taxPaisa: setupTaxPaisa,
    },
    {
      lineOrder: 2,
      description: `${params.planName} — ${
        isProratedInitialPeriod
          ? `Custom Prorated Initial Period (${params.startDate} to ${params.periodEnd})`
          : params.billingCycle === 'ANNUAL'
            ? `Annual Subscription (${params.startDate} to ${params.periodEnd})`
            : `First Month Subscription (${params.startDate} to ${params.periodEnd})`
      }`,
      purpose: isProratedInitialPeriod ? 'CUSTOM_PRORATION' : 'SUBSCRIPTION',
      quantity: 1,
      unitPricePaisa: baseSubscriptionPaisa,
      subtotalPaisa: baseSubscriptionPaisa,
      discountPaisa: subscriptionDiscountPaisa,
      taxPaisa: subBaseTaxPaisa,
    },
  ];

  if (params.extraBranchesCount > 0) {
    lines.push({
      lineOrder: 3,
      description: `Additional Branches Add-On (${params.extraBranchesCount} branch${
        params.extraBranchesCount > 1 ? 'es' : ''
      }${params.billingCycle === 'ANNUAL' ? ' × 12 months' : isProratedInitialPeriod ? ` prorated ${daysActive}/${daysInStartMonth}d` : ''})`,
      purpose: 'EXTRA_BRANCH',
      quantity: params.extraBranchesCount,
      unitPricePaisa: branchUnitForLine,
      subtotalPaisa: extraBranchesPaisa,
      discountPaisa: 0n,
      taxPaisa: branchTaxPaisa,
    });
  }

  return {
    purpose: 'FIRST_INVOICE',
    issueDate: params.issueDate,
    dueDate: params.dueDate,
    periodStart: params.startDate,
    periodEnd: params.periodEnd,
    subtotalPaisa,
    setupDiscountPaisa: setupDiscount,
    subscriptionDiscountPaisa,
    discountPaisa: totalDiscountPaisa,
    setupTaxPaisa,
    subscriptionTaxPaisa,
    taxPaisa,
    extraBranchesPaisa,
    taxRatePercent: params.taxRatePercent,
    isTaxInclusive: params.isTaxInclusive,
    grossTotalPaisa,
    netSetupFeePaisa: params.isTaxInclusive ? netSetupPreTax : netSetupPreTax + setupTaxPaisa,
    netSubscriptionPaisa: params.isTaxInclusive
      ? netBaseSubscription + extraBranchesPaisa
      : netBaseSubscription + extraBranchesPaisa + subscriptionTaxPaisa,
    lines,
    pricingSnapshot: {
      planCode: params.planCode,
      planVersionId: params.planVersionId,
      catalogSetupFeePaisa: serializePaisaDTO(params.catalogSetupFeePaisa),
      agreedSetupFeePaisa: serializePaisaDTO(rawSetupFee),
      setupFeeWaived: params.setupFeeWaived,
      setupDiscountPaisa: serializePaisaDTO(setupDiscount),
      setupDiscountReason: params.setupDiscountReason ?? null,
      contractMonthlyPricePaisa: serializePaisaDTO(params.agreedMonthlyPricePaisa),
      agreedSubscriptionPricePaisa: serializePaisaDTO(baseSubscriptionPaisa),
      subscriptionDiscountPaisa: serializePaisaDTO(subscriptionDiscountPaisa),
      subscriptionDiscountReason: params.subscriptionDiscountReason ?? null,
      extraBranchesCount: params.extraBranchesCount,
      extraBranchUnitPricePaisa: serializePaisaDTO(params.extraBranchUnitPricePaisa),
      extraBranchesPaisa: serializePaisaDTO(extraBranchesPaisa),
      billingCycle: params.billingCycle,
      billingAnchorType: params.billingAnchorType,
      taxRatePercent: params.taxRatePercent,
      isTaxInclusive: params.isTaxInclusive,
      taxPolicyName: params.taxPolicyName ?? null,
      actor: params.actorName,
    },
  };
}

export interface ComputedRenewalInvoice {
  purpose: 'MONTHLY_RENEWAL' | 'ANNUAL_SUBSCRIPTION';
  issueDate: string;
  dueDate: string;
  periodStart: string;
  periodEnd: string;
  billingCycle: BillingCycle;
  baseSubscriptionPaisa: bigint;
  extraBranchesCount: number;
  extraBranchUnitPricePaisa: bigint;
  extraBranchesPaisa: bigint;
  discountPaisa: bigint;
  discountReason: string | null;
  subtotalPaisa: bigint;
  taxPaisa: bigint;
  grossTotalPaisa: bigint;
  taxRatePercent: number;
  isTaxInclusive: boolean;
  naturalDeduplicationKey: string;
  lines: ComputedInvoiceLine[];
  pricingSnapshot: Record<string, unknown>;
}

export function computeRenewalInvoiceBreakdown(params: {
  tenantId: string;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  billingCycle: BillingCycle;
  billingAnchorType: BillingAnchorType;
  contractMonthlyPaisa: bigint;
  customBasePricePaisa: bigint | null;
  extraBranches: number;
  extraBranchUnitPricePaisa: bigint;
  effectivePlanCode: PlanCode;
  effectivePlanName: string;
  effectivePlanVersionId: string;
  effectivePlanMonthlyPaisa: bigint;
  effectivePlanAnnualPaisa: bigint;
  scheduledChange?: {
    targetPlanCode: PlanCode | null;
    targetPlanVersionId: string | null;
    targetExtraBranches: number | null;
    targetMonthlyPaisa: bigint | null;
    effectivePlanMonthlyPaisa: bigint;
    effectivePlanAnnualPaisa: bigint;
  } | null;
  activeDiscount?: {
    discountType: DiscountType;
    discountPaisa: bigint;
    percentValue: number | null;
    startDate: string;
    endDate: string;
    reason: string;
  } | null;
  customDiscountPaisa?: bigint;
  customDiscountReason?: string;
  issueDate: string;
  dueDate?: string;
  taxRatePercent: number;
  isTaxInclusive: boolean;
  actorName: string;
}): ComputedRenewalInvoice {
  const nextPeriod = calculateNextRenewalPeriod({
    currentPeriodStart: params.currentPeriodStart,
    currentPeriodEnd: params.currentPeriodEnd,
    billingCycle: params.billingCycle,
    billingAnchorType: params.billingAnchorType,
  });

  const extraBranchesCount =
    params.scheduledChange?.targetExtraBranches ?? params.extraBranches;
  if (params.effectivePlanCode === 'BASIC' && extraBranchesCount > 0) {
    throw new ValidationError('Basic plan strictly prohibits extra branches.', undefined, 'BASIC_BRANCH_LIMIT');
  }

  let effectiveMonthlyBase: bigint;
  if (params.scheduledChange) {
    effectiveMonthlyBase =
      params.scheduledChange.targetMonthlyPaisa ??
      params.scheduledChange.effectivePlanMonthlyPaisa;
  } else if (params.customBasePricePaisa !== null) {
    effectiveMonthlyBase = params.customBasePricePaisa;
  } else {
    const monthlyExtra = BigInt(extraBranchesCount) * params.extraBranchUnitPricePaisa;
    const derivedBase = params.contractMonthlyPaisa - monthlyExtra;
    effectiveMonthlyBase =
      derivedBase > 0n ? derivedBase : params.effectivePlanMonthlyPaisa;
  }

  let baseSubscriptionPaisa: bigint;
  let branchUnitForLine: bigint;
  if (params.billingCycle === 'ANNUAL') {
    baseSubscriptionPaisa = params.scheduledChange
      ? params.scheduledChange.effectivePlanAnnualPaisa
      : params.customBasePricePaisa !== null
        ? effectiveMonthlyBase * 12n
        : params.effectivePlanAnnualPaisa > 0n
          ? params.effectivePlanAnnualPaisa
          : effectiveMonthlyBase * 12n;
    branchUnitForLine = params.extraBranchUnitPricePaisa * 12n;
  } else {
    baseSubscriptionPaisa = effectiveMonthlyBase;
    branchUnitForLine = params.extraBranchUnitPricePaisa;
  }

  const extraBranchesPaisa = BigInt(extraBranchesCount) * branchUnitForLine;

  let discountPaisa = params.customDiscountPaisa ?? 0n;
  let discountReason = params.customDiscountReason ?? null;

  if (
    params.activeDiscount &&
    params.activeDiscount.startDate <= nextPeriod.periodStart &&
    params.activeDiscount.endDate >= nextPeriod.periodStart
  ) {
    const promoAmount =
      params.activeDiscount.discountType === 'PERCENTAGE'
        ? calculatePercentageBigInt(baseSubscriptionPaisa, params.activeDiscount.percentValue ?? 0)
        : params.billingCycle === 'ANNUAL'
          ? params.activeDiscount.discountPaisa * 12n
          : params.activeDiscount.discountPaisa;
    if (promoAmount > discountPaisa) {
      discountPaisa = promoAmount;
      discountReason = discountReason ?? `${params.activeDiscount.reason} (Promo Discount)`;
    }
  }

  if (discountPaisa > baseSubscriptionPaisa) {
    discountPaisa = baseSubscriptionPaisa;
  }

  const netBasePaisa = baseSubscriptionPaisa - discountPaisa;
  const subtotalPaisa = baseSubscriptionPaisa + extraBranchesPaisa;
  const netBeforeTax = netBasePaisa + extraBranchesPaisa;

  const taxHelper = params.isTaxInclusive
    ? calculateTaxInclusiveBigInt
    : calculateTaxExclusiveBigInt;

  const subLineTaxPaisa =
    params.taxRatePercent > 0 && netBasePaisa > 0n
      ? taxHelper(netBasePaisa, params.taxRatePercent).taxAmountPaisa
      : 0n;
  const branchLineTaxPaisa =
    params.taxRatePercent > 0 && extraBranchesPaisa > 0n
      ? taxHelper(extraBranchesPaisa, params.taxRatePercent).taxAmountPaisa
      : 0n;

  const taxPaisa = subLineTaxPaisa + branchLineTaxPaisa;
  const grossTotalPaisa = params.isTaxInclusive ? netBeforeTax : netBeforeTax + taxPaisa;

  const purpose: 'MONTHLY_RENEWAL' | 'ANNUAL_SUBSCRIPTION' =
    params.billingCycle === 'ANNUAL' ? 'ANNUAL_SUBSCRIPTION' : 'MONTHLY_RENEWAL';

  const defaultDueDate =
    nextPeriod.periodStart > params.issueDate
      ? nextPeriod.periodStart
      : addDays(params.issueDate, 7);
  const dueDate = params.dueDate ?? defaultDueDate;

  if (dueDate < params.issueDate) {
    throw new ValidationError('Renewal invoice dueDate cannot precede issueDate.');
  }

  const lines: ComputedInvoiceLine[] = [
    {
      lineOrder: 1,
      description: `${params.effectivePlanName} — ${
        params.billingCycle === 'ANNUAL'
          ? 'Annual Subscription Renewal'
          : 'Monthly Subscription Renewal'
      } (${nextPeriod.periodStart} to ${nextPeriod.periodEnd})`,
      purpose: 'SUBSCRIPTION',
      quantity: 1,
      unitPricePaisa: baseSubscriptionPaisa,
      subtotalPaisa: baseSubscriptionPaisa,
      discountPaisa,
      taxPaisa: subLineTaxPaisa,
    },
  ];

  if (extraBranchesCount > 0) {
    lines.push({
      lineOrder: 2,
      description: `Additional Branches Add-On (${extraBranchesCount} branch${
        extraBranchesCount > 1 ? 'es' : ''
      }${params.billingCycle === 'ANNUAL' ? ' × 12 months' : ''})`,
      purpose: 'EXTRA_BRANCH',
      quantity: extraBranchesCount,
      unitPricePaisa: branchUnitForLine,
      subtotalPaisa: extraBranchesPaisa,
      discountPaisa: 0n,
      taxPaisa: branchLineTaxPaisa,
    });
  }

  return {
    purpose,
    issueDate: params.issueDate,
    dueDate,
    periodStart: nextPeriod.periodStart,
    periodEnd: nextPeriod.periodEnd,
    billingCycle: params.billingCycle,
    baseSubscriptionPaisa,
    extraBranchesCount,
    extraBranchUnitPricePaisa: params.extraBranchUnitPricePaisa,
    extraBranchesPaisa,
    discountPaisa,
    discountReason,
    subtotalPaisa,
    taxPaisa,
    grossTotalPaisa,
    taxRatePercent: params.taxRatePercent,
    isTaxInclusive: params.isTaxInclusive,
    naturalDeduplicationKey: `ren:${params.tenantId}:${purpose}:${nextPeriod.periodStart}:${nextPeriod.periodEnd}`,
    lines,
    pricingSnapshot: {
      planCode: params.effectivePlanCode,
      planVersionId: params.effectivePlanVersionId,
      setupFeePaisa: 0,
      baseSubscriptionPaisa: serializePaisaDTO(baseSubscriptionPaisa),
      extraBranchesCount,
      extraBranchUnitPricePaisa: serializePaisaDTO(params.extraBranchUnitPricePaisa),
      extraBranchesPaisa: serializePaisaDTO(extraBranchesPaisa),
      discountPaisa: serializePaisaDTO(discountPaisa),
      discountReason,
      taxRatePercent: params.taxRatePercent,
      isTaxInclusive: params.isTaxInclusive,
      scheduledChangeApplied: Boolean(params.scheduledChange),
      actor: params.actorName,
    },
  };
}

/**
 * Computes SETUP_FIRST allocation breakdown including applicable taxes on setup vs subscription
 * so allocated component parts always sum strictly to allocationAmountPaisa without tax orphans.
 */
export function computeSetupFirstBreakdown(params: {
  invoiceLines: Array<{
    purpose: InvoiceLinePurpose;
    subtotalPaisa: bigint;
    discountPaisa: bigint;
    taxPaisa: bigint;
  }>;
  creditNotes: Array<{
    targetPurpose: 'SETUP_FEE' | 'SUBSCRIPTION' | null;
    amountPaisa: bigint;
  }>;
  isTaxInclusive: boolean;
  setupFeeSettledPaisa: bigint;
  subscriptionSettledPaisa: bigint;
  outstandingPaisa: bigint;
  allocationAmountPaisa: bigint;
}): {
  setupFeePaisa: bigint;
  subscriptionPaisa: bigint;
  setupFeeNetPaisa: bigint;
  subscriptionNetPaisa: bigint;
  setupTaxPaisa: bigint;
  subscriptionTaxPaisa: bigint;
} {
  if (params.allocationAmountPaisa <= 0n) {
    throw new ValidationError('Allocation amount must be strictly positive.');
  }
  if (params.allocationAmountPaisa > params.outstandingPaisa) {
    throw new ValidationError(
      `Allocation (${params.allocationAmountPaisa}) cannot exceed invoice outstanding balance (${params.outstandingPaisa}).`
    );
  }

  let setupCollectible = 0n;
  let setupNetCollectible = 0n;
  let subscriptionGrossCollectible = 0n;
  let subscriptionNetCollectible = 0n;
  for (const line of params.invoiceLines) {
    const net = line.subtotalPaisa - line.discountPaisa;
    const gross = net + (params.isTaxInclusive ? 0n : line.taxPaisa);
    if (line.purpose === 'SETUP_FEE') {
      setupCollectible += gross;
      setupNetCollectible += net;
    } else if (line.purpose === 'SUBSCRIPTION' || line.purpose === 'EXTRA_BRANCH') {
      subscriptionGrossCollectible += gross;
      subscriptionNetCollectible += net;
    }
  }
  for (const cn of params.creditNotes) {
    if (cn.targetPurpose === 'SETUP_FEE') {
      setupCollectible -= cn.amountPaisa;
    }
  }
  if (setupCollectible < 0n) setupCollectible = 0n;

  const remainingSetup =
    setupCollectible > params.setupFeeSettledPaisa
      ? setupCollectible - params.setupFeeSettledPaisa
      : 0n;

  const setupPortion =
    params.allocationAmountPaisa < remainingSetup
      ? params.allocationAmountPaisa
      : remainingSetup;
  const subscriptionPortion = params.allocationAmountPaisa - setupPortion;
  const setupFeeNetPaisa =
    setupPortion === 0n || setupCollectible === 0n
      ? 0n
      : (setupPortion * setupNetCollectible) / setupCollectible;
  const setupTaxPaisa = setupPortion - setupFeeNetPaisa;
  const subscriptionNetPaisa =
    subscriptionPortion === 0n || subscriptionGrossCollectible === 0n
      ? 0n
      : (subscriptionPortion * subscriptionNetCollectible) / subscriptionGrossCollectible;
  const subscriptionTaxPaisa = subscriptionPortion - subscriptionNetPaisa;

  return {
    setupFeePaisa: setupPortion,
    subscriptionPaisa: subscriptionPortion,
    setupFeeNetPaisa,
    subscriptionNetPaisa,
    setupTaxPaisa,
    subscriptionTaxPaisa,
  };
}
