/**
 * SalonSys SaaS Platform Portal — Salon Onboarding Wizard Types & Validation
 * 
 * Typed draft structures for the 6-step New Salon Onboarding Wizard.
 * Prepares a completely validated onboarding draft for the final atomic posting
 * workflow in Batch 5B.2.
 */

import {
  PlanCode,
  PlanVersion,
  BillingCycle,
  BillingAnchorType,
  Invoice,
  FirstInvoicePricingSnapshot,
} from './index';
import { FirstInvoiceBreakdown } from '../calculations/firstInvoice';

export interface OnboardingDraftBusiness {
  name: string;
  slug: string;
  phone: string;
  email: string;
  city: string;
  address: string;
  notes?: string;
}

export interface OnboardingDraftBranch {
  id: string;
  name: string;
  address: string;
  city: string;
  phone: string;
  isPrimary: boolean;
}

export interface OnboardingDraftOwner {
  name: string;
  email: string;
  phone: string;
  city: string;
  proposedUsername: string;
}

export interface OnboardingDraftCommercial {
  planCode: PlanCode;
  billingCycle: BillingCycle;
  billingAnchor: BillingAnchorType;
  startDate: string;           // ISO 'YYYY-MM-DD'
  issueDate: string;           // ISO 'YYYY-MM-DD'
  dueDate: string;             // ISO 'YYYY-MM-DD'
  customPeriodEnd?: string;     // ISO 'YYYY-MM-DD' when billingAnchor === 'CUSTOM_FIRST_PERIOD'

  // Negotiated pricing & overrides
  hasPriceOverride: boolean;
  negotiatedMonthlyPricePaisa?: number;
  annualContractPricePaisa?: number;
  agreedSetupFeePaisa?: number;
  setupFeeWaived: boolean;
  setupDiscountPaisa?: number;
  setupDiscountReason?: string;
  subscriptionDiscountPaisa?: number;
  subscriptionDiscountReason?: string;
  extraBranchUnitPricePaisa?: number;
  overrideReason?: string;
}

export interface OnboardingDraft {
  id: string;
  currentStep: number;
  business: OnboardingDraftBusiness;
  branches: OnboardingDraftBranch[];
  owner: OnboardingDraftOwner;
  commercial: OnboardingDraftCommercial;
  cachedBreakdown?: FirstInvoiceBreakdown;
  createdAt: string;
  updatedAt: string;
}

/**
 * Slug regex: lowercase alphanumeric with hyphens, no consecutive hyphens, no leading/trailing hyphens.
 */
export const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Validates a salon URL slug against format rules and existing tenant slugs.
 */
export function validateSlug(
  slug: string,
  existingSlugs: string[] = []
): { isValid: boolean; error?: string } {
  const trimmed = slug.trim();
  if (!trimmed) {
    return { isValid: false, error: 'URL slug is required.' };
  }
  if (trimmed.length < 2) {
    return { isValid: false, error: 'URL slug must be at least 2 characters long.' };
  }
  if (trimmed.length > 40) {
    return { isValid: false, error: 'URL slug cannot exceed 40 characters.' };
  }
  // Case-insensitive duplicate check
  const lowerSlugs = existingSlugs.map((s) => s.toLowerCase());
  if (lowerSlugs.includes(trimmed.toLowerCase())) {
    return {
      isValid: false,
      error: `The slug '${trimmed}' is already in use by another salon.`,
    };
  }

  if (!SLUG_REGEX.test(trimmed)) {
    return {
      isValid: false,
      error: 'Slug may only contain lowercase letters, numbers, and hyphens (no spaces or uppercase).',
    };
  }

  return { isValid: true };
}

/**
 * Validates Step 1: Salon Business Details
 */
export function validateStep1(
  business: OnboardingDraftBusiness,
  existingSlugs: string[] = []
): Record<string, string> {
  const errors: Record<string, string> = {};

  if (!business.name || business.name.trim().length < 2) {
    errors.name = 'Salon business name is required (minimum 2 characters).';
  }

  const slugRes = validateSlug(business.slug, existingSlugs);
  if (!slugRes.isValid) {
    errors.slug = slugRes.error || 'Invalid slug.';
  }

  if (!business.phone || business.phone.trim().length < 7) {
    errors.phone = 'Valid business contact phone number is required.';
  }

  if (!business.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(business.email.trim())) {
    errors.email = 'Valid business email address is required.';
  }

  if (!business.city || business.city.trim().length < 2) {
    errors.city = 'Operating city is required.';
  }

  return errors;
}

/**
 * Validates Step 2: Primary Branch & Locations
 */
export function validateStep2(
  branches: OnboardingDraftBranch[],
  planCode?: PlanCode
): Record<string, string> {
  const errors: Record<string, string> = {};

  if (!branches || branches.length === 0) {
    errors.branches = 'At least one branch location must be configured.';
    return errors;
  }

  const primary = branches.find((b) => b.isPrimary) || branches[0];
  if (!primary.name || primary.name.trim().length < 2) {
    errors['branch_0_name'] = 'Primary branch name is required.';
  }
  if (!primary.address || primary.address.trim().length < 4) {
    errors['branch_0_address'] = 'Primary branch address is required.';
  }
  if (!primary.city || primary.city.trim().length < 2) {
    errors['branch_0_city'] = 'Primary branch city is required.';
  }

  // Basic tier does not permit additional branches
  if (planCode === 'BASIC' && branches.length > 1) {
    errors.branches = 'The Basic plan only includes 1 branch. Upgrade to Standard or Pro to add branches.';
  }

  // Validate any additional branches
  branches.slice(1).forEach((branch, idx) => {
    if (!branch.name || branch.name.trim().length < 2) {
      errors[`branch_${idx + 1}_name`] = `Branch ${idx + 2} name is required.`;
    }
    if (!branch.address || branch.address.trim().length < 4) {
      errors[`branch_${idx + 1}_address`] = `Branch ${idx + 2} address is required.`;
    }
  });

  return errors;
}

/**
 * Validates Step 3: Owner & Login Identity
 */
export function validateStep3(owner: OnboardingDraftOwner): Record<string, string> {
  const errors: Record<string, string> = {};

  if (!owner.name || owner.name.trim().length < 2) {
    errors.name = 'Salon owner / executive full name is required.';
  }

  if (!owner.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(owner.email.trim())) {
    errors.email = 'Valid owner email address is required for administrative notifications.';
  }

  if (!owner.phone || owner.phone.trim().length < 7) {
    errors.phone = 'Valid mobile phone number is required.';
  }

  return errors;
}

/**
 * Validates Step 4: Plan & Commercial Contract
 */
export function validateStep4(
  commercial: OnboardingDraftCommercial,
  branchesCount: number,
  planVersion?: PlanVersion
): Record<string, string> {
  const errors: Record<string, string> = {};

  if (!commercial.planCode) {
    errors.planCode = 'A commercial SaaS plan must be selected.';
  }

  if (commercial.planCode === 'BASIC' && branchesCount > 1) {
    errors.planCode = 'Basic tier only permits 1 branch. Reduce branches or select Standard/Pro.';
  }

  if (!commercial.startDate) {
    errors.startDate = 'Subscription start date is required.';
  }

  if (!commercial.dueDate) {
    errors.dueDate = 'First invoice due date is required.';
  }

  if (commercial.billingAnchor === 'CUSTOM_FIRST_PERIOD') {
    if (!commercial.customPeriodEnd) {
      errors.customPeriodEnd = 'Custom period end date is required when custom billing anchor is selected.';
    } else if (commercial.customPeriodEnd <= commercial.startDate) {
      errors.customPeriodEnd = 'Custom period end date must be after subscription start date.';
    }
  }

  // Validate discount bounds
  if (planVersion) {
    const setupFee = commercial.agreedSetupFeePaisa !== undefined
      ? commercial.agreedSetupFeePaisa
      : planVersion.setupFeePaisa;

    if (commercial.setupDiscountPaisa && commercial.setupDiscountPaisa > setupFee) {
      errors.setupDiscountPaisa = 'Setup fee discount cannot exceed the agreed setup fee.';
    }

    const subFee = commercial.billingCycle === 'ANNUAL'
      ? (commercial.annualContractPricePaisa !== undefined ? commercial.annualContractPricePaisa : planVersion.annualPricePaisa)
      : (commercial.negotiatedMonthlyPricePaisa !== undefined ? commercial.negotiatedMonthlyPricePaisa : planVersion.monthlyPricePaisa);

    if (commercial.subscriptionDiscountPaisa && commercial.subscriptionDiscountPaisa > subFee) {
      errors.subscriptionDiscountPaisa = 'Subscription discount cannot exceed the base subscription fee.';
    }
  }

  return errors;
}
