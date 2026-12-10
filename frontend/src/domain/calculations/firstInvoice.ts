/**
 * SalonSys SaaS Platform Portal — Canonical First Invoice Calculation Engine
 * 
 * Generates deterministic first invoices with distinct, immutable charge lines for:
 * 1. One-Time Setup & Onboarding Fee (agreed price, waiver, or authorized discount)
 * 2. Initial Subscription Period Charge (standard tier or negotiated contract price)
 * 3. Applicable Extra Branch Recurring Add-Ons
 * 4. Separate Setup and Subscription Discounts (no cross-contamination)
 * 5. Applicable Sales Tax (exclusive or inclusive)
 * 
 * Strict minor unit currency: 1 PKR = 100 paisa (safe integers).
 */

import {
  Invoice,
  InvoiceLine,
  FirstInvoicePricingSnapshot,
  PlanCode,
  PlanVersion,
  BillingCycle,
  BillingAnchorType,
} from '../types';
import {
  addPaisa,
  subtractPaisa,
  calculateTaxExclusive,
  calculateTaxInclusive,
  assertSafePaisa,
  prorateDailyPaisa,
} from './money';
import {
  addMonths,
  isDateBefore,
  parseISODate,
  calculateDaysBetween,
  getDaysInMonth,
} from './dates';

export interface FirstInvoiceInput {
  tenantId: string;
  tenantName: string;
  planCode: PlanCode;
  planVersion: PlanVersion;

  // Commercial terms & overrides
  negotiatedMonthlyPricePaisa?: number;
  annualContractPricePaisa?: number;
  agreedSetupFeePaisa?: number;
  setupFeeWaived?: boolean;
  setupDiscountPaisa?: number;
  setupDiscountReason?: string;

  subscriptionDiscountPaisa?: number;
  subscriptionDiscountReason?: string;

  extraBranchesCount?: number;
  extraBranchUnitPricePaisa?: number;

  // Billing schedule & period
  billingCycle?: BillingCycle;
  billingAnchor?: BillingAnchorType;
  startDate: string;           // ISO 'YYYY-MM-DD'
  periodEnd?: string;           // Optional override for custom first period
  customFirstPeriodPaisa?: number;

  // Tax settings
  taxRatePercent?: number;
  isTaxInclusive?: boolean;
  taxPolicyName?: string;

  // Metadata
  issueDate: string;           // ISO 'YYYY-MM-DD'
  dueDate: string;             // ISO 'YYYY-MM-DD'
  invoiceNumber?: string;
  idempotencyKey?: string;
  actor?: string;
}

export interface FirstInvoiceBreakdown {
  invoice: Invoice;
  pricingSnapshot: FirstInvoicePricingSnapshot;
  netSetupFeePaisa: number;
  netSubscriptionPaisa: number;
  netExtraBranchesPaisa: number;
  totalBeforeTaxPaisa: number;
  totalTaxPaisa: number;
  grandTotalPaisa: number;
}

/**
 * Calculates a complete first invoice with immutable breakdown and pricing snapshot.
 */
export function calculateFirstInvoiceBreakdown(input: FirstInvoiceInput): FirstInvoiceBreakdown {
  const {
    tenantId,
    tenantName,
    planCode,
    planVersion,
    issueDate,
    dueDate,
    startDate,
    actor = 'usr-admin-01',
  } = input;

  // 0. Date & Input Validation
  parseISODate(issueDate);
  parseISODate(dueDate);
  parseISODate(startDate);

  const billingCycle: BillingCycle = input.billingCycle || 'MONTHLY';
  const billingAnchor = input.billingAnchor || 'ANNIVERSARY';
  const taxRate = input.taxRatePercent || 0;
  if (taxRate < 0) {
    throw new Error(`[First Invoice Engine] Tax rate cannot be negative: ${taxRate}`);
  }
  const isTaxInclusive = !!input.isTaxInclusive;

  // --------------------------------------------------------------------------
  // 1. One-Time Setup Fee Calculation
  // --------------------------------------------------------------------------
  const originalSetupFeePaisa = planVersion.setupFeePaisa;
  const agreedSetupFeePaisa =
    input.agreedSetupFeePaisa !== undefined
      ? input.agreedSetupFeePaisa
      : originalSetupFeePaisa;

  assertSafePaisa(agreedSetupFeePaisa, 'agreedSetupFeePaisa');
  if (agreedSetupFeePaisa < 0) {
    throw new Error(`[First Invoice Engine] Agreed setup fee cannot be negative: ${agreedSetupFeePaisa}`);
  }

  let setupDiscountPaisa = 0;
  let setupFeeWaived = !!input.setupFeeWaived;

  if (setupFeeWaived) {
    setupDiscountPaisa = agreedSetupFeePaisa;
  } else if (input.setupDiscountPaisa && input.setupDiscountPaisa > 0) {
    setupDiscountPaisa = Math.min(agreedSetupFeePaisa, input.setupDiscountPaisa);
  } else if (input.setupDiscountPaisa && input.setupDiscountPaisa < 0) {
    throw new Error(`[First Invoice Engine] Setup discount cannot be negative: ${input.setupDiscountPaisa}`);
  }

  assertSafePaisa(setupDiscountPaisa, 'setupDiscountPaisa');
  const netSetupFeePaisa = subtractPaisa(agreedSetupFeePaisa, setupDiscountPaisa);

  // --------------------------------------------------------------------------
  // 2. Extra Branches Recurring Calculation & Validation
  // --------------------------------------------------------------------------
  const rawBranchesCount = input.extraBranchesCount ?? 0;
  if (typeof rawBranchesCount !== 'number' || !Number.isInteger(rawBranchesCount) || rawBranchesCount < 0) {
    throw new Error(`[First Invoice Engine] Invalid extra branches count: ${rawBranchesCount}. Must be a non-negative integer.`);
  }

  if (planCode === 'BASIC' && rawBranchesCount > 0) {
    throw new Error(`[First Invoice Engine] Basic plan does not support additional branches (requested: ${rawBranchesCount}).`);
  }

  const extraBranchesCount = rawBranchesCount;
  const extraBranchUnitPricePaisa =
    input.extraBranchUnitPricePaisa !== undefined
      ? input.extraBranchUnitPricePaisa
      : planVersion.extraBranchMonthlyPricePaisa;

  assertSafePaisa(extraBranchUnitPricePaisa, 'extraBranchUnitPricePaisa');
  if (extraBranchUnitPricePaisa < 0) {
    throw new Error(`[First Invoice Engine] Extra branch unit price cannot be negative: ${extraBranchUnitPricePaisa}`);
  }

  // --------------------------------------------------------------------------
  // 3. Subscription Charge Calculation (Monthly or Annual or Custom Prorated)
  // --------------------------------------------------------------------------
  let baseSubscriptionPaisa: number;
  let periodEnd: string;

  if (input.customFirstPeriodPaisa !== undefined) {
    baseSubscriptionPaisa = input.customFirstPeriodPaisa;
    periodEnd = input.periodEnd || addMonths(startDate, 1);
  } else if (billingAnchor === 'CUSTOM_FIRST_PERIOD' && input.periodEnd) {
    periodEnd = input.periodEnd;
    const monthlyRate =
      input.negotiatedMonthlyPricePaisa !== undefined
        ? input.negotiatedMonthlyPricePaisa
        : planVersion.monthlyPricePaisa;
    const daysActive = calculateDaysBetween(startDate, periodEnd);
    const { year, month } = parseISODate(startDate);
    const totalDaysInMonth = getDaysInMonth(year, month);
    baseSubscriptionPaisa = prorateDailyPaisa(monthlyRate, daysActive, totalDaysInMonth);
  } else if (billingCycle === 'ANNUAL') {
    baseSubscriptionPaisa =
      input.annualContractPricePaisa !== undefined
        ? input.annualContractPricePaisa
        : planVersion.annualPricePaisa;
    periodEnd = input.periodEnd || addMonths(startDate, 12);
  } else {
    baseSubscriptionPaisa =
      input.negotiatedMonthlyPricePaisa !== undefined
        ? input.negotiatedMonthlyPricePaisa
        : planVersion.monthlyPricePaisa;
    periodEnd = input.periodEnd || addMonths(startDate, 1);
  }

  assertSafePaisa(baseSubscriptionPaisa, 'baseSubscriptionPaisa');
  if (baseSubscriptionPaisa < 0) {
    throw new Error(`[First Invoice Engine] Base subscription price cannot be negative: ${baseSubscriptionPaisa}`);
  }

  parseISODate(periodEnd);
  if (!isDateBefore(startDate, periodEnd)) {
    throw new Error(`[First Invoice Engine] Period start date (${startDate}) must be strictly before period end date (${periodEnd}).`);
  }

  // Extra branches computation according to billing cycle and coverage:
  let netExtraBranchesPaisa = 0;
  let branchUnitPriceForLine = extraBranchUnitPricePaisa;

  if (extraBranchesCount > 0) {
    if (input.customFirstPeriodPaisa !== undefined || billingAnchor === 'CUSTOM_FIRST_PERIOD') {
      const daysActive = calculateDaysBetween(startDate, periodEnd);
      const { year, month } = parseISODate(startDate);
      const totalDaysInMonth = getDaysInMonth(year, month);
      const proratedUnit = prorateDailyPaisa(extraBranchUnitPricePaisa, daysActive, totalDaysInMonth);
      branchUnitPriceForLine = proratedUnit;
      netExtraBranchesPaisa = extraBranchesCount * proratedUnit;
    } else if (billingCycle === 'ANNUAL') {
      branchUnitPriceForLine = extraBranchUnitPricePaisa * 12;
      netExtraBranchesPaisa = extraBranchesCount * branchUnitPriceForLine;
    } else {
      netExtraBranchesPaisa = extraBranchesCount * extraBranchUnitPricePaisa;
    }
    assertSafePaisa(netExtraBranchesPaisa, 'netExtraBranchesPaisa');
  }

  if (input.subscriptionDiscountPaisa && input.subscriptionDiscountPaisa < 0) {
    throw new Error(`[First Invoice Engine] Subscription discount cannot be negative: ${input.subscriptionDiscountPaisa}`);
  }

  const subscriptionDiscountPaisa = input.subscriptionDiscountPaisa
    ? Math.min(baseSubscriptionPaisa, input.subscriptionDiscountPaisa)
    : 0;

  assertSafePaisa(subscriptionDiscountPaisa, 'subscriptionDiscountPaisa');

  const netBaseSubscriptionPaisa = subtractPaisa(baseSubscriptionPaisa, subscriptionDiscountPaisa);
  const netSubscriptionPaisa = addPaisa(netBaseSubscriptionPaisa, netExtraBranchesPaisa);

  // --------------------------------------------------------------------------
  // 4. Subtotal & Combined Discount Calculation
  // --------------------------------------------------------------------------
  const grossSubtotalPaisa = addPaisa(
    addPaisa(agreedSetupFeePaisa, baseSubscriptionPaisa),
    netExtraBranchesPaisa
  );
  const totalDiscountPaisa = addPaisa(setupDiscountPaisa, subscriptionDiscountPaisa);
  const netBeforeTaxPaisa = addPaisa(netSetupFeePaisa, netSubscriptionPaisa);

  // --------------------------------------------------------------------------
  // 5. Separate Tax Allocations (Setup vs Subscription)
  // --------------------------------------------------------------------------
  let setupTaxPaisa = 0;
  let subscriptionTaxPaisa = 0;

  if (taxRate > 0) {
    if (isTaxInclusive) {
      if (netSetupFeePaisa > 0) {
        setupTaxPaisa = calculateTaxInclusive(netSetupFeePaisa, taxRate).taxAmountPaisa;
      }
      if (netSubscriptionPaisa > 0) {
        subscriptionTaxPaisa = calculateTaxInclusive(netSubscriptionPaisa, taxRate).taxAmountPaisa;
      }
    } else {
      if (netSetupFeePaisa > 0) {
        setupTaxPaisa = calculateTaxExclusive(netSetupFeePaisa, taxRate).taxAmountPaisa;
      }
      if (netSubscriptionPaisa > 0) {
        subscriptionTaxPaisa = calculateTaxExclusive(netSubscriptionPaisa, taxRate).taxAmountPaisa;
      }
    }
  }

  const totalTaxPaisa = addPaisa(setupTaxPaisa, subscriptionTaxPaisa);

  const grandTotalPaisa = isTaxInclusive
    ? netBeforeTaxPaisa
    : addPaisa(netBeforeTaxPaisa, totalTaxPaisa);

  // --------------------------------------------------------------------------
  // 6. Pricing Snapshot Capture (Immutable Historical Audit Record)
  // --------------------------------------------------------------------------
  const pricingSnapshot: FirstInvoicePricingSnapshot = {
    planVersionId: planVersion.id,
    planCode,
    originalSetupFeePaisa,
    agreedSetupFeePaisa,
    setupFeeWaived,
    setupDiscountPaisa,
    setupDiscountReason: input.setupDiscountReason,
    netSetupFeePaisa,

    contractMonthlyPricePaisa: input.negotiatedMonthlyPricePaisa ?? planVersion.monthlyPricePaisa,
    agreedSubscriptionPricePaisa: baseSubscriptionPaisa,
    subscriptionDiscountPaisa,
    subscriptionDiscountReason: input.subscriptionDiscountReason,
    netSubscriptionPricePaisa: netSubscriptionPaisa,

    billingCycle,
    extraBranchesCount,
    extraBranchUnitPricePaisa,
    netExtraBranchesPaisa,

    taxRatePercent: taxRate,
    isTaxInclusive,
    taxPolicyName: input.taxPolicyName,

    actor,
    timestamp: input.issueDate ? `${input.issueDate}T00:00:00.000Z` : '2026-11-02T00:00:00.000Z',
  };

  // --------------------------------------------------------------------------
  // 7. Separate Immutable Invoice Lines
  // --------------------------------------------------------------------------
  const invoiceId = input.invoiceNumber
    ? `inv-${input.invoiceNumber.toLowerCase().replace(/[^a-z0-9_-]/g, '')}`
    : input.idempotencyKey
    ? `inv-${input.idempotencyKey}`
    : `inv-first-${tenantId}`;

  const lines: InvoiceLine[] = [];

  // Line 1: Setup Fee (Immutable charge line)
  lines.push({
    id: `line-${invoiceId}-setup`,
    invoiceId,
    description: `${planVersion.name} — One-Time Setup & Onboarding Fee${
      setupFeeWaived ? ' (Waived)' : setupDiscountPaisa > 0 ? ' (Discounted)' : ''
    }`,
    purpose: 'SETUP_FEE',
    quantity: 1,
    unitPricePaisa: agreedSetupFeePaisa,
    subtotalPaisa: agreedSetupFeePaisa,
    discountPaisa: setupDiscountPaisa,
    taxPaisa: setupTaxPaisa,
  });

  // Line 2: Subscription Period Charge
  const isCustomProrated = input.customFirstPeriodPaisa !== undefined;
  lines.push({
    id: `line-${invoiceId}-sub`,
    invoiceId,
    description: `${planVersion.name} — ${
      isCustomProrated
        ? `Custom Prorated Initial Period (${startDate} to ${periodEnd})`
        : billingCycle === 'ANNUAL'
        ? `Annual Subscription (${startDate} to ${periodEnd})`
        : `First Month Subscription (${startDate} to ${periodEnd})`
    }`,
    purpose: isCustomProrated ? 'CUSTOM_PRORATION' : (billingCycle === 'ANNUAL' ? 'ANNUAL_SUBSCRIPTION' : 'MONTHLY_RENEWAL'),
    quantity: 1,
    unitPricePaisa: baseSubscriptionPaisa,
    subtotalPaisa: baseSubscriptionPaisa,
    discountPaisa: subscriptionDiscountPaisa,
    taxPaisa: subscriptionTaxPaisa,
  });

  // Line 3: Extra Branches (if applicable)
  if (extraBranchesCount > 0) {
    let branchDesc = `Additional Branches Add-On (${extraBranchesCount} location${
      extraBranchesCount > 1 ? 's' : ''
    } @ PKR ${(extraBranchUnitPricePaisa / 100).toLocaleString()}/mo)`;

    if (billingCycle === 'ANNUAL') {
      branchDesc = `Additional Branches Add-On (${extraBranchesCount} location${
        extraBranchesCount > 1 ? 's' : ''
      } × 12 months @ PKR ${(extraBranchUnitPricePaisa / 100).toLocaleString()}/mo)`;
    } else if (isCustomProrated) {
      branchDesc = `Additional Branches Add-On (${extraBranchesCount} location${
        extraBranchesCount > 1 ? 's' : ''
      } — Custom Prorated ${startDate} to ${periodEnd} @ PKR ${(extraBranchUnitPricePaisa / 100).toLocaleString()}/mo)`;
    }

    lines.push({
      id: `line-${invoiceId}-branch`,
      invoiceId,
      description: branchDesc,
      purpose: 'EXTRA_BRANCH',
      quantity: extraBranchesCount,
      unitPricePaisa: branchUnitPriceForLine,
      subtotalPaisa: netExtraBranchesPaisa,
      discountPaisa: 0,
      taxPaisa: 0,
    });
  }

  const issueYear = parseISODate(issueDate).year;
  const invoice: Invoice = {
    id: invoiceId,
    invoiceNumber: input.invoiceNumber || `INV-FIRST-${tenantId.toUpperCase()}-${issueYear}`,
    tenantId,
    purpose: 'FIRST_INVOICE',
    issueDate,
    dueDate,
    periodStart: startDate,
    periodEnd,
    lines,
    subtotalPaisa: grossSubtotalPaisa,
    discountPaisa: totalDiscountPaisa,
    setupDiscountPaisa,
    subscriptionDiscountPaisa,
    taxPaisa: totalTaxPaisa,
    setupTaxPaisa,
    subscriptionTaxPaisa,
    taxRatePercent: taxRate,
    isTaxInclusive,
    totalPaisa: grandTotalPaisa,
    paidAmountPaisa: 0,
    setupFeeSettledPaisa: 0,
    subscriptionSettledPaisa: 0,
    outstandingPaisa: grandTotalPaisa,
    status: 'ISSUED',
    isOverdue: isDateBefore(dueDate, issueDate),
    idempotencyKey: input.idempotencyKey || `first-inv-${tenantId}-${startDate}`,
    pricingSnapshot,
    allocations: [],
    creditNotes: [],
  };

  return {
    invoice,
    pricingSnapshot,
    netSetupFeePaisa,
    netSubscriptionPaisa,
    netExtraBranchesPaisa,
    totalBeforeTaxPaisa: netBeforeTaxPaisa,
    totalTaxPaisa,
    grandTotalPaisa,
  };
}

/**
 * Calculates net setup portion of an invoice (gross setup lines minus setup discounts and credit notes).
 */
export function getInvoiceSetupPortionPaisa(inv: Invoice): number {
  if (inv.status === 'VOIDED' || inv.status === 'DRAFT') {
    return 0;
  }

  const setupLinesGross = inv.lines
    .filter((l) => l.purpose === 'SETUP_FEE')
    .reduce((sum, l) => addPaisa(sum, l.subtotalPaisa), 0);

  if (setupLinesGross === 0) {
    return 0;
  }

  // Setup specific discount
  let setupDiscount = 0;
  if (inv.setupDiscountPaisa !== undefined) {
    setupDiscount = inv.setupDiscountPaisa;
  } else if (inv.lines.some((l) => l.purpose === 'SETUP_FEE' && l.discountPaisa)) {
    setupDiscount = inv.lines
      .filter((l) => l.purpose === 'SETUP_FEE')
      .reduce((sum, l) => addPaisa(sum, l.discountPaisa || 0), 0);
  } else if (!inv.lines.some((l) => l.purpose !== 'SETUP_FEE')) {
    // Pure setup invoice
    setupDiscount = inv.discountPaisa;
  }

  // Setup specific credit notes
  const setupCreditNotes = inv.creditNotes
    .filter((cn) => cn.targetPurpose === 'SETUP_FEE')
    .reduce((sum, cn) => addPaisa(sum, cn.amountPaisa), 0);

  return Math.max(0, subtractPaisa(subtractPaisa(setupLinesGross, setupDiscount), setupCreditNotes));
}

/**
 * Calculates net subscription portion of an invoice (excluding setup fees, subtracting only subscription discounts and credit notes).
 */
export function getInvoiceSubscriptionNetPaisa(inv: Invoice): number {
  if (inv.status === 'VOIDED' || inv.status === 'DRAFT') {
    return 0;
  }

  const subLinesGross = inv.lines
    .filter((l) => l.purpose !== 'SETUP_FEE')
    .reduce((sum, l) => addPaisa(sum, l.subtotalPaisa), 0);

  if (subLinesGross === 0) {
    return 0;
  }

  // Subscription specific discount
  let subDiscount = 0;
  if (inv.subscriptionDiscountPaisa !== undefined) {
    subDiscount = inv.subscriptionDiscountPaisa;
  } else if (inv.lines.some((l) => l.purpose !== 'SETUP_FEE' && l.discountPaisa)) {
    subDiscount = inv.lines
      .filter((l) => l.purpose !== 'SETUP_FEE')
      .reduce((sum, l) => addPaisa(sum, l.discountPaisa || 0), 0);
  } else if (!inv.lines.some((l) => l.purpose === 'SETUP_FEE')) {
    // Pure subscription invoice
    subDiscount = inv.discountPaisa;
  }

  // Subscription specific credit notes
  const subCreditNotes = inv.creditNotes
    .filter((cn) => cn.targetPurpose !== 'SETUP_FEE')
    .reduce((sum, cn) => addPaisa(sum, cn.amountPaisa), 0);

  return Math.max(0, subtractPaisa(subtractPaisa(subLinesGross, subDiscount), subCreditNotes));
}

/**
 * Deterministic allocation rule: SETUP_FIRST.
 * Given a payment amount applied to an invoice containing both setup and subscription portions,
 * classifies how much settles the setup fee and how much settles the subscription.
 */
export function determinePaymentAllocationBreakdown(
  inv: Invoice,
  paymentAmountPaisa: number
): { setupSettledPaisa: number; subscriptionSettledPaisa: number } {
  assertSafePaisa(paymentAmountPaisa, 'paymentAmountPaisa');

  const netSetup = getInvoiceSetupPortionPaisa(inv);
  const netSub = getInvoiceSubscriptionNetPaisa(inv);

  const currentSetupSettled = inv.setupFeeSettledPaisa || 0;
  const currentSubSettled = inv.subscriptionSettledPaisa || 0;

  const remainingSetup = Math.max(0, subtractPaisa(netSetup, currentSetupSettled));
  const remainingSub = Math.max(0, subtractPaisa(netSub, currentSubSettled));

  // SETUP_FIRST priority: One-time setup/onboarding commitment is fulfilled first
  const allocatedToSetup = Math.min(paymentAmountPaisa, remainingSetup);
  const remainingPayment = subtractPaisa(paymentAmountPaisa, allocatedToSetup);
  const allocatedToSub = Math.min(remainingPayment, remainingSub);

  return {
    setupSettledPaisa: allocatedToSetup,
    subscriptionSettledPaisa: allocatedToSub,
  };
}
