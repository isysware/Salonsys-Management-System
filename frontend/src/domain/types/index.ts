/**
 * SalonSys SaaS Platform Portal — Core Domain Models & Type System
 * 
 * Strict minor-unit currency: 1 PKR = 100 paisa (safe integers).
 * Timezone: Asia/Karachi (UTC+5).
 * End-exclusive date ranges: [startDate, endDate)
 */

// ============================================================================
// 1. COMMERCIAL CATALOG & PLANS
// ============================================================================

export type PlanCode = string;

export type FeatureKey =
  | 'pos'
  | 'services'
  | 'packages'
  | 'clients'
  | 'client_khata'
  | 'appointments'
  | 'bookings'
  | 'cash'
  | 'inventory'
  | 'expenses'
  | 'attendance'
  | 'payroll'
  | 'commission'
  | 'tips'
  | 'reports_basic'
  | 'reports_advanced'
  | 'vendors'
  | 'loyalty'
  | 'biometrics'
  | 'branded_sms';

export interface PlanVersion {
  id: string;
  publicId?: number;
  planCode: PlanCode;
  versionNumber: number;
  name: string;
  description: string;
  monthlyPricePaisa: number;
  annualPricePaisa: number;
  setupFeePaisa: number;
  includedBranches: number;
  extraBranchMonthlyPricePaisa: number;
  allowedModules: FeatureKey[];
  maxBranches: number;
  maxStaff: number;
  maxDevices: number;
  isActive: boolean;
  isPublished?: boolean;
  effectiveFrom: string;
  changeReason?: string;
  publishedBy?: string;
  publishedAt?: string;
  registryVersion?: number;
  entitlementMode?: 'LEGACY_MODULES' | 'PAGE_LEVEL';
  pageEntitlementKeys?: string[];
}

export interface Plan {
  id: string;
  publicId?: number;
  code: PlanCode;
  name: string;
  description: string;
  currentVersion: PlanVersion;
  versions: PlanVersion[];
  draftVersion?: PlanVersion | null;
  isArchived?: boolean;
  isDraftOnly?: boolean;
}

export interface PlanDraftChanges {
  monthlyPricePaisa?: number;
  annualPricePaisa?: number;
  setupFeePaisa?: number;
  includedBranches?: number;
  extraBranchMonthlyPricePaisa?: number;
  effectiveFrom?: string;
  changeReason?: string;
}

export interface PlanQuotaChanges {
  maxBranches?: number;
  maxStaff?: number;
  maxDevices?: number;
}

// ============================================================================
// 2. SALON CLIENT MANAGEMENT (TENANTS)
// ============================================================================

export type TenantStatus = 'TRIAL' | 'ACTIVE' | 'PAST_DUE' | 'SUSPENDED' | 'CANCELLED';

export interface TenantOwner {
  id: string;
  tenantId: string;
  name: string;
  email: string;
  phone: string;
  city: string;
}

export interface TenantBranch {
  id: string;
  tenantId: string;
  name: string;
  isPrimary: boolean;
  address: string;
  city: string;
  phone: string;
  createdAt: string;
}

export interface TenantStatusHistory {
  id: string;
  tenantId: string;
  previousStatus: TenantStatus;
  newStatus: TenantStatus;
  reason: string;
  changedAt: string;
  changedBy: string;
}

export interface Tenant {
  id: string;
  publicId?: number;
  name: string;
  slug: string;
  status: TenantStatus;
  ownerId: string;
  owner: TenantOwner;
  branches: TenantBranch[];
  branchesCount: number;
  contractPlanCode: PlanCode;
  contractPlanVersionId: string;
  contractMonthlyPaisa: number;
  extraBranchPricePaisa: number;
  agreedSetupFeePaisa: number;
  discountPaisa: number;
  currency: 'PKR';
  timezone: 'Asia/Karachi';
  createdAt: string;
  setupFulfilled?: boolean;
  setupFulfilledAt?: string;
  suspendedAt?: string;
  suspensionReason?: string;
  cancelledAt?: string;
  cancellationReason?: string;
}

// ============================================================================
// 3. SUBSCRIPTIONS & LIFECYCLE
// ============================================================================

export type BillingCycle = 'MONTHLY' | 'ANNUAL';

export type BillingAnchorType =
  | 'ANNIVERSARY'
  | 'FIRST_OF_MONTH'
  | 'CUSTOM'
  | 'CUSTOM_FIRST_PERIOD'
  | 'CALENDAR_MONTH';

export type SubscriptionStatus =
  | 'PENDING'
  | 'TRIALING'
  | 'ACTIVE'
  | 'GRACE'
  | 'PAST_DUE'
  | 'SUSPENDED'
  | 'CANCELLED'
  | 'EXPIRED';

export interface Subscription {
  id: string;
  publicId?: number;
  tenantId: string;
  planCode: PlanCode;
  planVersionId: string;
  status: SubscriptionStatus;
  billingCycle: BillingCycle;
  billingAnchorType: BillingAnchorType;
  currentPeriodStart: string; // ISO date 'YYYY-MM-DD'
  currentPeriodEnd: string;   // ISO date 'YYYY-MM-DD' (end-exclusive)
  graceUntil?: string;       // ISO date 'YYYY-MM-DD'
  extraBranches: number;
  contractMonthlyPaisa: number;
  autoRenew: boolean;
  manualHold?: boolean;
  isManualOverride?: boolean;
  manualOverrideReason?: string;
  suspendedAt?: string;
  suspensionReason?: string;
  cancelledAt?: string;
  cancellationReason?: string;
  // Batch 6C.2: Scheduled Plan Changes
  scheduledPlanCode?: PlanCode;
  scheduledPlanVersionId?: string;
  scheduledExtraBranches?: number;
  scheduledEffectiveDate?: string;
  scheduledReason?: string;
  // Batch 10P: Pricing & Amount Adjustments
  customBasePricePaisa?: number;
  temporaryDiscount?: SubscriptionTemporaryDiscount | null;
  scheduledPriceAdjustment?: ScheduledPriceAdjustment | null;
  priceHistory?: SubscriptionPriceHistoryEntry[];
}

export type SubscriptionLifecycleActionType =
  | 'GRANT_GRACE'
  | 'SET_PAST_DUE'
  | 'TOGGLE_HOLD'
  | 'SUSPEND'
  | 'REACTIVATE'
  | 'CANCEL'
  | 'CHANGE_BILLING_CYCLE';

export interface ManageSubscriptionLifecyclePayload {
  subscriptionId: string;
  action: SubscriptionLifecycleActionType;
  reason: string;
  actor?: string;
  graceDays?: number;
  graceUntil?: string;
  manualHold?: boolean;
  isManualOverride?: boolean;
  authorizedOverride?: boolean;
  billingCycle?: BillingCycle;
}

export type PlanChangeTiming = 'IMMEDIATE' | 'NEXT_RENEWAL';

export interface ChangeSubscriptionPlanPayload {
  subscriptionId: string;
  targetPlanCode: PlanCode;
  targetPlanVersionId?: string;
  targetExtraBranches?: number;
  timing: PlanChangeTiming;
  effectiveDate?: string;
  reason: string;
  actor?: string;
  authorizedOverride?: boolean;
}

export interface CancelScheduledPlanChangePayload {
  subscriptionId: string;
  reason: string;
  actor?: string;
}

// ============================================================================
// 3B. BATCH 10P: SUBSCRIPTION PRICING & AMOUNT ADJUSTMENTS
// ============================================================================

export type PriceAdjustmentTiming = 'IMMEDIATE' | 'NEXT_RENEWAL';

export interface SubscriptionTemporaryDiscount {
  id: string;
  discountType: 'FIXED_AMOUNT' | 'PERCENTAGE';
  discountPaisa: number;
  percentValue?: number;
  startDate: string; // ISO date 'YYYY-MM-DD'
  endDate: string;   // ISO date 'YYYY-MM-DD'
  reason: string;
  appliedBy: string;
  appliedAt: string;
}

export interface ScheduledPriceAdjustment {
  newMonthlyPaisa: number;
  effectiveDate: string;
  timing: PriceAdjustmentTiming;
  reason: string;
  actor: string;
  approvedBy?: string;
}

export type SubscriptionPriceHistoryType =
  | 'MANUAL_ADJUSTMENT'
  | 'CUSTOM_NEGOTIATION'
  | 'GLOBAL_MIGRATION'
  | 'TEMPORARY_DISCOUNT_APPLIED'
  | 'TEMPORARY_DISCOUNT_REMOVED'
  | 'TEMPORARY_DISCOUNT_EXPIRED';

export interface SubscriptionPriceHistoryEntry {
  id: string;
  subscriptionId: string;
  tenantId: string;
  oldMonthlyPaisa: number;
  newMonthlyPaisa: number;
  deltaMonthlyPaisa: number;
  billingCycle: BillingCycle;
  effectiveDate: string;
  timing: PriceAdjustmentTiming;
  reason: string;
  actor: string;
  approvedBy?: string;
  createdAt: string;
  type: SubscriptionPriceHistoryType;
}

export interface AdjustSubscriptionPricePayload {
  subscriptionId: string;
  newMonthlyPaisa: number;
  timing: PriceAdjustmentTiming;
  effectiveDate?: string;
  reason: string;
  actor?: string;
  approvedBy?: string;
  isCustomNegotiated?: boolean;
}

export interface ApplyTemporaryDiscountPayload {
  subscriptionId: string;
  discountType: 'FIXED_AMOUNT' | 'PERCENTAGE';
  discountValue: number; // paisa for FIXED_AMOUNT or percent (1..100) for PERCENTAGE
  startDate: string;
  endDate: string;
  reason: string;
  actor?: string;
  approvedBy?: string;
}

export interface RemoveTemporaryDiscountPayload {
  subscriptionId: string;
  reason: string;
  actor?: string;
}

export interface BulkMigratePlanPricingPayload {
  planCode: PlanCode;
  targetPlanVersionId: string;
  tenantIds: string[];
  reason: string;
  actor?: string;
}

// ============================================================================
// 4. INVOICING & ADJUSTMENTS
// ============================================================================

export type InvoiceStatus = 'DRAFT' | 'ISSUED' | 'PARTIALLY_PAID' | 'PAID' | 'OVERDUE' | 'VOIDED';

export type InvoicePurpose =
  | 'SETUP_FEE'
  | 'MONTHLY_RENEWAL'
  | 'ANNUAL_SUBSCRIPTION'
  | 'EXTRA_BRANCH'
  | 'CUSTOM_PRORATION'
  | 'ADJUSTMENT'
  | 'FIRST_INVOICE';

export type InvoiceLinePurpose =
  | 'SETUP_FEE'
  | 'SUBSCRIPTION'
  | 'EXTRA_BRANCH'
  | 'CUSTOM_PRORATION'
  | 'DISCOUNT'
  | 'ADJUSTMENT';

export interface FirstInvoicePricingSnapshot {
  planVersionId: string;
  planCode: PlanCode;
  originalSetupFeePaisa: number;
  agreedSetupFeePaisa: number;
  setupFeeWaived: boolean;
  setupDiscountPaisa: number;
  setupDiscountReason?: string;
  netSetupFeePaisa: number;

  contractMonthlyPricePaisa: number;
  agreedSubscriptionPricePaisa: number;
  subscriptionDiscountPaisa: number;
  subscriptionDiscountReason?: string;
  netSubscriptionPricePaisa: number;

  billingCycle: BillingCycle;
  extraBranchesCount: number;
  extraBranchUnitPricePaisa: number;
  netExtraBranchesPaisa: number;

  taxRatePercent: number;
  isTaxInclusive: boolean;
  taxPolicyName?: string;

  actor: string;
  timestamp: string;
}

export interface InvoiceLine {
  id: string;
  invoiceId: string;
  description: string;
  purpose: InvoicePurpose | InvoiceLinePurpose;
  quantity: number;
  unitPricePaisa: number;
  subtotalPaisa: number;
  discountPaisa?: number;
  taxPaisa?: number;
  allocatedPaidPaisa?: number;
}

export interface InvoicePaymentAllocation {
  id: string;
  paymentId: string;
  invoiceId: string;
  amountPaisa: number;
  allocatedAt: string;
  sourceType: 'CLEARED_PAYMENT' | 'CUSTOMER_ADVANCE' | 'CREDIT_NOTE';
  setupFeePaisa?: number;
  subscriptionPaisa?: number;
  extraBranchPaisa?: number;
  setupFeeNetPaisa?: number;
  subscriptionNetPaisa?: number;
  setupTaxPaisa?: number;
  subscriptionTaxPaisa?: number;
  tenantId: string;
  lineAllocations?: {
    setupFeePaisa?: number;
    subscriptionPaisa?: number;
    extraBranchPaisa?: number;
  };
}

export interface CreditNote {
  id: string;
  publicId?: number;
  creditNoteNumber: string;
  invoiceId: string;
  tenantId: string;
  amountPaisa: number;
  reason: string;
  issuedAt: string;
  issuedBy: string;
  targetPurpose?: 'SETUP_FEE' | 'SUBSCRIPTION';
}

export interface RefundRecord {
  id: string;
  publicId?: number;
  refundNumber: string;
  tenantId: string;
  accountId: string;
  amountPaisa: number;
  reason: string;
  refundDate: string;
  actor: string;
  refundType: 'PAYMENT_REFUND' | 'INVOICE_REFUND' | 'ADVANCE_REFUND';
  paymentId?: string;
  invoiceId?: string;
  createdAt: string;
}

export interface Invoice {
  id: string;
  publicId?: number;
  invoiceNumber: string;
  tenantId: string;
  purpose: InvoicePurpose;
  issueDate: string;
  dueDate: string;
  periodStart: string;
  periodEnd: string;
  lines: InvoiceLine[];
  subtotalPaisa: number;
  discountPaisa: number;
  setupDiscountPaisa?: number;
  subscriptionDiscountPaisa?: number;
  taxPaisa: number;
  setupTaxPaisa?: number;
  subscriptionTaxPaisa?: number;
  taxRatePercent: number;
  isTaxInclusive: boolean;
  totalPaisa: number;
  paidAmountPaisa: number;
  setupFeeSettledPaisa?: number;
  subscriptionSettledPaisa?: number;
  outstandingPaisa: number;
  status: InvoiceStatus;
  isOverdue?: boolean;
  idempotencyKey: string;
  pricingSnapshot?: FirstInvoicePricingSnapshot;
  allocations: InvoicePaymentAllocation[];
  creditNotes: CreditNote[];
  refunds?: RefundRecord[];
}

// ============================================================================
// 5. COLLECTIONS, PROOFS & ADVANCES
// ============================================================================

export type PaymentMethod =
  | 'CASH'
  | 'BANK_TRANSFER'
  | 'JAZZCASH'
  | 'EASYPAISA'
  | 'GATEWAY'
  | 'CHEQUE';

export type PaymentProofStatus = 'PENDING_VERIFICATION' | 'VERIFIED' | 'REJECTED';

export interface PaymentProof {
  id: string;
  publicId?: number;
  tenantId: string;
  paymentId?: string;
  claimedAmountPaisa: number;
  bankName: string;
  referenceNumber: string;
  slipUrl: string;
  submittedAt: string;
  status: PaymentProofStatus;
  verifiedAt?: string;
  verifiedBy?: string;
  rejectionReason?: string;
}

export type PaymentStatus = 'CLEARED' | 'PENDING_CLEARANCE' | 'REVERSED';

export interface Payment {
  id: string;
  publicId?: number;
  receiptNumber: string;
  tenantId: string;
  accountId: string;
  amountPaisa: number;
  paymentDate: string;
  method: PaymentMethod;
  referenceNumber: string;
  proofId?: string;
  status: PaymentStatus;
  isAdvanceDeposit: boolean;
  idempotencyKey?: string;
  reversedAt?: string;
  reversalReason?: string;
  reversedBy?: string;
  refundedAmountPaisa?: number;
  refunds?: RefundRecord[];
  createdAt: string;
}

export interface CustomerAdvanceEntry {
  id: string;
  publicId?: number;
  tenantId: string;
  paymentId?: string;
  invoiceId?: string;
  type: 'DEPOSIT' | 'CONSUMPTION';
  amountPaisa: number;
  balanceAfterPaisa: number;
  description: string;
  date: string;
}

export interface CustomerAdvance {
  tenantId: string;
  unappliedBalancePaisa: number;
  entries: CustomerAdvanceEntry[];
}

// ============================================================================
// 6. COMPANY FINANCIAL ACCOUNTS & EXPENSES
// ============================================================================

export type AccountType = 'CASH' | 'BANK' | 'JAZZCASH' | 'EASYPAISA' | 'CLEARING' | 'OTHER';

export interface PaymentAccount {
  id: string;
  publicId?: number;
  name: string;
  type: AccountType;
  accountNumberMasked: string;
  bankName?: string;
  openingBalancePaisa: number;
  balancePaisa: number;
  currency: 'PKR';
  isActive: boolean;
}

export interface AccountLedgerEntry {
  id: string;
  accountId: string;
  type: 'DEBIT' | 'CREDIT';
  amountPaisa: number;
  balanceAfterPaisa: number;
  referenceType: 'PAYMENT' | 'EXPENSE' | 'TRANSFER' | 'ADJUSTMENT' | 'REVERSAL' | 'REFUND';
  referenceId: string;
  description: string;
  postedAt: string;
  actor: string;
}

export interface InternalAccountTransfer {
  id: string;
  publicId?: number;
  fromAccountId: string;
  toAccountId: string;
  amountPaisa: number;
  reason: string;
  transferredAt: string;
  transferredBy: string;
}

export type ExpenseCategory =
  | 'HOSTING'
  | 'SMS_GATEWAY'
  | 'MARKETING'
  | 'SALARIES'
  | 'OFFICE_RENT'
  | 'SOFTWARE_TOOLS'
  | 'LEGAL_COMPLIANCE'
  | 'HARDWARE_EQUIPMENT'
  | 'MISC';

export type ExpenseStatus = 'DRAFT' | 'APPROVED' | 'PARTIALLY_PAID' | 'PAID' | 'REVERSED' | 'CANCELLED';

export interface ExpensePaymentRecord {
  id: string;
  expenseId: string;
  accountId: string;
  amountPaisa: number;
  paidAt: string;
  referenceNumber?: string;
  paymentMethod?: string;
  actor: string;
}

export interface CompanyExpense {
  id: string;
  expenseNumber?: string;
  category: ExpenseCategory;
  accountId?: string;
  amountPaisa: number;
  paidAmountPaisa?: number;
  vendor?: string;
  payee?: string;
  description: string;
  expenseDate: string;
  dueDate?: string;
  referenceNumber?: string;
  receiptUrl?: string;
  status?: ExpenseStatus;
  actor?: string;
  approvedAt?: string;
  approvedBy?: string;
  paidAt?: string;
  paidBy?: string;
  reversedAt?: string;
  reversalReason?: string;
  reversedBy?: string;
  recoveryReceived?: boolean;
  recoveredAmountPaisa?: number;
  payments?: ExpensePaymentRecord[];
}

// ============================================================================
// 7. PLATFORM ADMINISTRATION & AUDIT
// ============================================================================

export type PlatformAuditEventType =
  | 'tenant'
  | 'subscription'
  | 'billing'
  | 'payment'
  | 'account'
  | 'system'
  | 'plan'
  | 'security'
  | 'infrastructure'
  | 'expense';

export interface PlatformAuditEvent {
  id: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  action: string;
  entity: string;
  entityId: string;
  details: Record<string, unknown>;
  type: PlatformAuditEventType;
}

export interface PlatformNotification {
  id: string;
  title: string;
  message: string;
  time: string;
  type: 'proof' | 'renewal' | 'info' | 'alert';
  isRead: boolean;
  actionPath?: string;
  actionLabel?: string;
}

export type SetupFeeRecognitionPolicy =
  | 'UPON_ONBOARDING_FULFILLMENT'
  | 'UPON_PAYMENT_COLLECTION'
  | 'DEFERRED';

export interface SimulationSettings {
  currentDate: string;  // Defaults to '2026-11-02'
  baselineDate: string; // Fixed baseline '2026-11-02'
  gracePeriodDays: number;
  invoiceLeadDays: number;
  setupFeeRecognitionPolicy?: SetupFeeRecognitionPolicy;
}

export interface CommandResult {
  success: boolean;
  message?: string;
  error?: string;
  actionType: string;
  timestamp: string;
}

export interface DateRangeFilter {
  startDate?: string;
  endDate?: string;
  asOfDate?: string;
}

export interface OnboardTenantPayload {
  tenant: Tenant;
  subscription: Subscription;
  initialInvoice: Invoice;
  initialPayment?: {
    payment: Payment;
    allocationAmountPaisa: number;
  };
  idempotencyKey?: string;
  actor?: string;
}

export * from './onboarding';
export * from './chartOfAccounts';
export * from './reports';
export * from '../constants/companyProfile';
export * from '../constants/systemSettings';
export * from '../constants/portalUsers';


