/**
 * SalonSys SaaS Platform Portal — Canonical Onboarding Draft to Payload Adapter
 * 
 * Pure, typed conversion layer that transforms an interactive OnboardingDraft
 * and selected initial payment configuration into a validated OnboardTenantPayload
 * for atomic execution via ONBOARD_TENANT in platformReducer.
 */

import {
  Tenant,
  TenantBranch,
  TenantOwner,
  Subscription,
  Invoice,
  Payment,
  PaymentMethod,
  PlanCode,
  PlanVersion,
  BillingCycle,
  BillingAnchorType,
  OnboardTenantPayload,
} from '../types';
import {
  OnboardingDraft,
  validateStep1,
  validateStep2,
  validateStep3,
  validateStep4,
} from '../types/onboarding';
import {
  assertSafePaisa,
  addPaisa,
  subtractPaisa,
} from './money';
import {
  addMonths,
  addDays,
  isDateAfter,
  parseISODate,
} from './dates';
import {
  calculateFirstInvoiceBreakdown,
  FirstInvoiceBreakdown,
} from './firstInvoice';
import type { PlatformState } from '../selectors';

export type InitialPaymentMode =
  | 'UNPAID'
  | 'CLEARED_FULL'
  | 'CLEARED_PARTIAL'
  | 'PENDING_CLEARANCE';

export interface InitialPaymentFormState {
  mode: InitialPaymentMode;
  accountId: string;
  method: PaymentMethod;
  amountPaisa?: number; // Integer paisa
  receiptNumber: string;
  referenceNumber: string;
  paymentDate: string;
  notes?: string;
}

export interface ConvertDraftToPayloadOptions {
  draft: OnboardingDraft;
  planVersion: PlanVersion;
  paymentForm: InitialPaymentFormState;
  existingState: PlatformState;
  currentDate?: string;
  actor?: string;
  idempotencyKey?: string;
}

export interface AdapterValidationResult {
  isValid: boolean;
  errors: Record<string, string>;
  payload?: OnboardTenantPayload;
  breakdown?: FirstInvoiceBreakdown;
}

/**
 * Generates a stable tenant ID from a unique URL slug.
 */
export function generateTenantId(slug: string): string {
  const normalized = slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-');
  return `tnt-${normalized}`;
}

/**
 * Generates a stable receipt number for an onboarding payment attempt.
 */
export function generateDefaultReceiptNumber(slug: string, date: string): string {
  const cleanDate = date.replace(/-/g, '');
  const cleanSlug = slug.slice(0, 8).toUpperCase().replace(/[^A-Z0-9]/g, '');
  return `REC-${cleanDate}-${cleanSlug}`;
}

/**
 * Generates a stable transaction reference number for an onboarding payment attempt.
 */
export function generateDefaultReferenceNumber(slug: string, method: PaymentMethod): string {
  const prefix = method === 'CASH' ? 'CSH' : method === 'CHEQUE' ? 'CHK' : method === 'JAZZCASH' ? 'JC' : method === 'EASYPAISA' ? 'EP' : 'TXN';
  const cleanSlug = slug.slice(0, 6).toUpperCase().replace(/[^A-Z0-9]/g, '');
  const randomSuffix = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${cleanSlug}-${randomSuffix}`;
}

/**
 * Validates the draft and payment form against business rules, and if valid,
 * constructs the complete canonical OnboardTenantPayload.
 */
export function convertDraftToOnboardPayload(
  options: ConvertDraftToPayloadOptions
): AdapterValidationResult {
  const {
    draft,
    planVersion,
    paymentForm,
    existingState,
    currentDate = existingState.simulationSettings?.currentDate || '2026-11-02',
    actor = 'Super Administrator',
    idempotencyKey,
  } = options;

  const errors: Record<string, string> = {};

  // 1. Validate Steps 1 through 4
  const existingSlugs = (existingState.tenants || []).map((t) => t.slug);
  const step1Errors = validateStep1(draft.business, existingSlugs);
  Object.assign(errors, step1Errors);

  const step2Errors = validateStep2(draft.branches, draft.commercial.planCode);
  Object.assign(errors, step2Errors);

  const step3Errors = validateStep3(draft.owner);
  Object.assign(errors, step3Errors);

  const step4Errors = validateStep4(draft.commercial, draft.branches.length, planVersion);
  Object.assign(errors, step4Errors);

  // 2. Validate Selected Plan and Version against State
  const selectedPlan = (existingState.plans || []).find((p) => p.code === draft.commercial.planCode);
  if (!selectedPlan) {
    errors.planCode = `Plan '${draft.commercial.planCode}' does not exist in commercial catalogue.`;
  } else if (selectedPlan.isArchived) {
    errors.planCode = `Plan '${selectedPlan.name}' has been archived and is not available for new signups.`;
  }

  if (planVersion.effectiveFrom > draft.commercial.startDate) {
    errors.planVersion = `Plan version '${planVersion.versionNumber}' is scheduled for ${planVersion.effectiveFrom} and is not yet eligible on subscription start date ${draft.commercial.startDate}.`;
  }

  if (draft.commercial.planCode === 'BASIC' && draft.branches.length > 1) {
    errors.branches = 'Basic tier only permits 1 branch location. Extra branches are not supported on Basic.';
  }

  // 3. Generate stable identifiers
  const tenantSlug = draft.business.slug.trim().toLowerCase();
  const tenantId = generateTenantId(tenantSlug);
  const ownerId = `own-${tenantSlug}`;
  const subscriptionId = `sub-${tenantSlug}`;
  const invoiceId = `inv-${tenantSlug}-01`;
  const paymentId = `pay-${tenantSlug}-01`;
  const resolvedIdempotencyKey = idempotencyKey || `idemp-onboard-${tenantSlug}`;

  // Check ID collisions against existing state
  if ((existingState.tenants || []).some((t) => t.id === tenantId)) {
    errors.tenantId = `Tenant ID '${tenantId}' already exists in platform records.`;
  }
  if ((existingState.subscriptions || []).some((s) => s.id === subscriptionId)) {
    errors.subscriptionId = `Subscription ID '${subscriptionId}' already exists.`;
  }
  if ((existingState.invoices || []).some((i) => i.id === invoiceId)) {
    errors.invoiceId = `Invoice ID '${invoiceId}' already exists.`;
  }
  if (
    resolvedIdempotencyKey &&
    (existingState.auditEvents || []).some((a) => a.details?.idempotencyKey === resolvedIdempotencyKey)
  ) {
    errors.idempotency = `Onboarding with idempotency key '${resolvedIdempotencyKey}' has already been processed.`;
  }

  // 4. Calculate Canonical First Invoice
  const extraBranchesCount = Math.max(0, draft.branches.length - planVersion.includedBranches);
  let breakdown: FirstInvoiceBreakdown;
  try {
    breakdown = calculateFirstInvoiceBreakdown({
      tenantId,
      tenantName: draft.business.name.trim(),
      planCode: draft.commercial.planCode,
      planVersion,
      negotiatedMonthlyPricePaisa: draft.commercial.negotiatedMonthlyPricePaisa,
      annualContractPricePaisa: draft.commercial.annualContractPricePaisa,
      agreedSetupFeePaisa: draft.commercial.agreedSetupFeePaisa,
      setupFeeWaived: draft.commercial.setupFeeWaived,
      setupDiscountPaisa: draft.commercial.setupDiscountPaisa,
      setupDiscountReason: draft.commercial.setupDiscountReason,
      subscriptionDiscountPaisa: draft.commercial.subscriptionDiscountPaisa,
      subscriptionDiscountReason: draft.commercial.subscriptionDiscountReason,
      extraBranchesCount: draft.commercial.planCode === 'BASIC' ? 0 : extraBranchesCount,
      extraBranchUnitPricePaisa: draft.commercial.extraBranchUnitPricePaisa,
      billingCycle: draft.commercial.billingCycle,
      billingAnchor: draft.commercial.billingAnchor,
      startDate: draft.commercial.startDate,
      periodEnd: draft.commercial.billingAnchor === 'CUSTOM_FIRST_PERIOD' ? draft.commercial.customPeriodEnd : undefined,
      issueDate: draft.commercial.issueDate || currentDate,
      dueDate: draft.commercial.dueDate || addDays(currentDate, 7),
      actor,
    });
  } catch (err: unknown) {
    errors.invoiceCalculation = (err as Error).message;
    return { isValid: false, errors };
  }

  // 5. Validate Payment Form Details
  let initialPaymentPayload: { payment: Payment; allocationAmountPaisa: number } | undefined;

  if (paymentForm.mode !== 'UNPAID') {
    const rawAmountPaisa = paymentForm.amountPaisa;
    if (rawAmountPaisa === undefined || rawAmountPaisa <= 0) {
      errors.paymentAmount = 'Payment amount must be a positive number greater than 0 PKR.';
    } else {
      try {
        assertSafePaisa(rawAmountPaisa, 'paymentForm.amountPaisa');
      } catch (err: unknown) {
        errors.paymentAmount = (err as Error).message;
      }
    }

    if (!paymentForm.accountId) {
      errors.paymentAccount = 'Receiving payment account must be selected.';
    } else {
      const account = (existingState.accounts || []).find((a) => a.id === paymentForm.accountId);
      if (!account) {
        errors.paymentAccount = `Selected account '${paymentForm.accountId}' does not exist.`;
      } else if (!account.isActive) {
        errors.paymentAccount = `Selected account '${account.name}' is inactive and cannot receive funds.`;
      }
    }

    const trimmedReceipt = (paymentForm.receiptNumber || '').trim();
    if (!trimmedReceipt) {
      errors.receiptNumber = 'Receipt number is required for payment records.';
    } else if (
      (existingState.payments || []).some(
        (p) => p.receiptNumber.trim().toLowerCase() === trimmedReceipt.toLowerCase()
      )
    ) {
      errors.receiptNumber = `Receipt number '${trimmedReceipt}' has already been registered in the platform.`;
    }

    const trimmedRef = (paymentForm.referenceNumber || '').trim();
    if (!trimmedRef) {
      errors.referenceNumber = 'Transaction / reference number is required.';
    } else if (
      paymentForm.accountId &&
      (existingState.payments || []).some(
        (p) =>
          p.accountId === paymentForm.accountId &&
          p.referenceNumber.trim().toLowerCase() === trimmedRef.toLowerCase()
      )
    ) {
      errors.referenceNumber = `Reference '${trimmedRef}' already exists on this account. References must be unique per receiving account.`;
    }

    if (!paymentForm.paymentDate) {
      errors.paymentDate = 'Payment date is required.';
    } else {
      try {
        parseISODate(paymentForm.paymentDate);
      } catch (err: unknown) {
        errors.paymentDate = (err as Error).message;
      }
    }

    // If no payment errors, construct initialPaymentPayload
    if (!errors.paymentAmount && !errors.paymentAccount && !errors.receiptNumber && !errors.referenceNumber && !errors.paymentDate) {
      const amountPaisa = rawAmountPaisa!;
      const allocationAmountPaisa = Math.min(amountPaisa, breakdown.grandTotalPaisa);
      const isCleared = paymentForm.mode === 'CLEARED_FULL' || paymentForm.mode === 'CLEARED_PARTIAL';

      const paymentRecord: Payment = {
        id: paymentId,
        receiptNumber: trimmedReceipt,
        tenantId,
        accountId: paymentForm.accountId,
        amountPaisa,
        paymentDate: paymentForm.paymentDate,
        method: paymentForm.method,
        referenceNumber: trimmedRef,
        status: isCleared ? 'CLEARED' : 'PENDING_CLEARANCE',
        isAdvanceDeposit: false,
        idempotencyKey: `idemp-pay-${tenantSlug}`,
        createdAt: currentDate,
      };

      initialPaymentPayload = {
        payment: paymentRecord,
        allocationAmountPaisa,
      };
    }
  }

  if (Object.keys(errors).length > 0) {
    return { isValid: false, errors, breakdown };
  }

  // 6. Construct Tenant, Branches, Owner, and Subscription entities
  const branches: TenantBranch[] = draft.branches.map((b, idx) => ({
    id: `br-${tenantSlug}-${idx + 1}`,
    tenantId,
    name: b.name.trim(),
    address: b.address.trim(),
    city: b.city.trim() || draft.business.city.trim(),
    phone: b.phone?.trim() || draft.business.phone.trim(),
    isPrimary: idx === 0,
    createdAt: draft.commercial.startDate || currentDate,
  }));

  const owner: TenantOwner = {
    id: ownerId,
    tenantId,
    name: draft.owner.name.trim(),
    email: draft.owner.email.trim(),
    phone: draft.owner.phone.trim(),
    city: draft.owner.city?.trim() || draft.business.city.trim(),
  };

  // Monthly contracted run-rate calculation (recurring run rate including extra branches)
  const baseMonthlyRate =
    draft.commercial.negotiatedMonthlyPricePaisa !== undefined
      ? draft.commercial.negotiatedMonthlyPricePaisa
      : planVersion.monthlyPricePaisa;

  const extraBranchUnitRate =
    draft.commercial.extraBranchUnitPricePaisa !== undefined
      ? draft.commercial.extraBranchUnitPricePaisa
      : planVersion.extraBranchMonthlyPricePaisa;

  const extraBranchesRecurringPaisa =
    draft.commercial.planCode === 'BASIC' ? 0 : extraBranchesCount * extraBranchUnitRate;

  const contractMonthlyRunRatePaisa = addPaisa(baseMonthlyRate, extraBranchesRecurringPaisa);

  // Status determinations
  const isFutureStarting = isDateAfter(draft.commercial.startDate, currentDate);
  const isPendingClearance = paymentForm.mode === 'PENDING_CLEARANCE';

  let subscriptionStatus: Subscription['status'] = 'ACTIVE';
  if (isPendingClearance) {
    subscriptionStatus = 'PENDING';
  }

  const tenantStatus: Tenant['status'] = 'ACTIVE';

  const tenant: Tenant = {
    id: tenantId,
    name: draft.business.name.trim(),
    slug: tenantSlug,
    status: tenantStatus,
    setupFulfilled: true,
    ownerId,
    owner,
    branches,
    branchesCount: branches.length,
    contractPlanCode: draft.commercial.planCode,
    contractPlanVersionId: planVersion.id,
    contractMonthlyPaisa: contractMonthlyRunRatePaisa,
    extraBranchPricePaisa: extraBranchUnitRate,
    agreedSetupFeePaisa: draft.commercial.setupFeeWaived
      ? 0
      : draft.commercial.agreedSetupFeePaisa !== undefined
        ? draft.commercial.agreedSetupFeePaisa
        : planVersion.setupFeePaisa,
    discountPaisa: addPaisa(
      draft.commercial.setupDiscountPaisa || 0,
      draft.commercial.subscriptionDiscountPaisa || 0
    ),
    currency: 'PKR',
    timezone: 'Asia/Karachi',
    createdAt: draft.commercial.startDate || currentDate,
  };

  // Determine period end date
  let periodEnd = draft.commercial.startDate;
  if (draft.commercial.billingAnchor === 'CUSTOM_FIRST_PERIOD' && draft.commercial.customPeriodEnd) {
    periodEnd = draft.commercial.customPeriodEnd;
  } else if (draft.commercial.billingCycle === 'ANNUAL') {
    periodEnd = addMonths(draft.commercial.startDate, 12);
  } else {
    periodEnd = addMonths(draft.commercial.startDate, 1);
  }

  let anchorType: BillingAnchorType = 'ANNIVERSARY';
  if (draft.commercial.billingAnchor === 'CUSTOM_FIRST_PERIOD') {
    anchorType = 'CUSTOM_FIRST_PERIOD';
  } else if (draft.commercial.billingAnchor === 'FIRST_OF_MONTH' || (draft.commercial.billingAnchor as string) === 'CALENDAR_FIRST_OF_MONTH') {
    anchorType = 'FIRST_OF_MONTH';
  }

  const subscription: Subscription = {
    id: subscriptionId,
    tenantId,
    planCode: draft.commercial.planCode,
    planVersionId: planVersion.id,
    status: subscriptionStatus,
    billingCycle: draft.commercial.billingCycle,
    billingAnchorType: anchorType,
    currentPeriodStart: draft.commercial.startDate,
    currentPeriodEnd: periodEnd,
    extraBranches: draft.commercial.planCode === 'BASIC' ? 0 : extraBranchesCount,
    contractMonthlyPaisa: contractMonthlyRunRatePaisa,
    autoRenew: true,
  };

  const payload: OnboardTenantPayload = {
    tenant,
    subscription,
    initialInvoice: breakdown.invoice,
    initialPayment: initialPaymentPayload,
    idempotencyKey: resolvedIdempotencyKey,
    actor,
  };

  return {
    isValid: true,
    errors: {},
    payload,
    breakdown,
  };
}
