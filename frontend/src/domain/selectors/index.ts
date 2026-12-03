/**
 * SalonSys SaaS Platform Portal — Business Analytics Selectors
 * 
 * Pure, reusable selectors with explicit financial and business domain rules.
 * All financial amounts returned in integer paisa (1 PKR = 100 paisa).
 */

import {
  Tenant,
  Subscription,
  Invoice,
  Payment,
  PaymentProof,
  CustomerAdvance,
  PaymentAccount,
  AccountLedgerEntry,
  CompanyExpense,
  PlatformAuditEvent,
  SimulationSettings,
  DateRangeFilter,
  SubscriptionStatus,
  Plan,
  PlanVersion,
  PlanCode,
  FeatureKey,
  RefundRecord,
  SystemSettings,
  CompanyProfile,
  RegionalSettings,
  TaxAndDiscountPolicy,
  BillingDefaultSettings,
  InvoiceStatementPreferences,
  PaymentAccountPreferences,
  PortalUser,
  PortalRole,
  RolePermissionConfig,
  ModulePermissionKey,
  PermissionAction,
} from '../types';
import { DEFAULT_SYSTEM_SETTINGS } from '../constants/systemSettings';
import { CONFIGURED_COMPANY_PROFILE } from '../constants/companyProfile';
import { DEFAULT_PORTAL_USERS, DEFAULT_ROLE_PERMISSIONS, hasPermission } from '../constants/portalUsers';
import {
  InfrastructureProvider,
  HostingEnvironment,
  SalonDomainMapping,
  InfrastructureActivityLog,
} from '../types/infrastructure';
import {
  DEFAULT_INFRASTRUCTURE_PROVIDERS,
  DEFAULT_HOSTING_ENVIRONMENTS,
  DEFAULT_SALON_DOMAINS,
  DEFAULT_INFRASTRUCTURE_LOGS,
} from '../constants/infrastructure';
import { addPaisa, subtractPaisa, prorateDailyPaisa } from '../calculations/money';
import {
  isDateBefore,
  isDateAfter,
  calculateDaysRemaining,
  calculateDaysBetween,
  addDays,
  parseISODate,
  formatISODate,
  getDaysInMonth,
  formatDisplayDate,
} from '../calculations/dates';

export interface PlatformState {
  tenants: Tenant[];
  subscriptions: Subscription[];
  invoices: Invoice[];
  payments: Payment[];
  paymentProofs: PaymentProof[];
  customerAdvances: Record<string, CustomerAdvance>;
  accounts: PaymentAccount[];
  accountLedgerEntries: AccountLedgerEntry[];
  expenses: CompanyExpense[];
  auditEvents: PlatformAuditEvent[];
  simulationSettings: SimulationSettings;
  plans: Plan[];
  refunds?: RefundRecord[];
  customGLAccounts?: import('../types').GLAccount[];
  systemSettings?: SystemSettings;
  portalUsers?: PortalUser[];
  rolePermissions?: Record<PortalRole, RolePermissionConfig>;
  currentPortalUser?: PortalUser;
  infrastructureProviders?: InfrastructureProvider[];
  hostingEnvironments?: HostingEnvironment[];
  salonDomains?: SalonDomainMapping[];
  infrastructureLogs?: InfrastructureActivityLog[];
}

// ============================================================================
// 1. TENANT FLEET SELECTORS
// ============================================================================

export function selectTotalSalons(state: PlatformState): number {
  return state.tenants.length;
}

export function selectActiveSalons(state: PlatformState): number {
  return selectTenantLifecycleCounts(state).active;
}

export function selectTrialSalons(state: PlatformState): number {
  return state.tenants.filter((t) => t.status === 'TRIAL').length;
}

export function selectGraceSalons(state: PlatformState): number {
  return state.subscriptions.filter((s) => s.status === 'GRACE').length;
}

export function selectSuspendedSalons(state: PlatformState): number {
  return state.tenants.filter((t) => t.status === 'SUSPENDED').length;
}

export function selectCancelledSalons(state: PlatformState): number {
  return state.tenants.filter((t) => t.status === 'CANCELLED').length;
}

export function selectActiveBranchesCount(state: PlatformState): number {
  return state.tenants
    .filter((t) => t.status === 'ACTIVE' || t.status === 'TRIAL')
    .reduce((sum, t) => sum + t.branchesCount, 0);
}

export interface TenantLifecycleCounts {
  active: number;
  trial: number;
  grace: number;
  suspended: number;
  cancelled: number;
  pendingActivation: number;
  pastDue: number;
  total: number;
  activeBranches: number;
  expiringSoon: number;
}

/**
 * Helper to determine if a subscription is currently active on a given date.
 * Enforces period coverage: currentPeriodStart <= asOfDate && asOfDate < currentPeriodEnd (or gracePeriodEnd).
 */
export function isSubscriptionActiveOnDate(
  sub: Subscription,
  tenant: Tenant | undefined,
  asOfDate: string
): boolean {
  if (!tenant || tenant.status === 'CANCELLED' || tenant.status === 'SUSPENDED') {
    return false;
  }
  const operationalStatuses: SubscriptionStatus[] = ['ACTIVE', 'TRIALING', 'GRACE'];
  if (!operationalStatuses.includes(sub.status)) {
    return false;
  }
  // Period must have already started (cannot be in the future)
  if (isDateAfter(sub.currentPeriodStart, asOfDate)) {
    return false;
  }
  // If in GRACE, check graceUntil (or fallback currentPeriodEnd + 3 days)
  if (sub.status === 'GRACE') {
    const graceEnd = sub.graceUntil || addDays(sub.currentPeriodEnd, 3);
    return !isDateAfter(asOfDate, graceEnd);
  }
  // If manual override or manual hold applies, allow active coverage through override
  if (sub.manualHold || sub.isManualOverride) {
    return true;
  }
  // ACTIVE or TRIALING: must be strictly before currentPeriodEnd
  return isDateBefore(asOfDate, sub.currentPeriodEnd);
}

/**
 * Selects the single authoritative effective subscription for a given tenant.
 * Uses subscription period boundaries and active status, ignoring obsolete historical records.
 * Deterministic and independent of array order.
 */
export function getEffectiveSubscriptionForTenant(
  state: PlatformState,
  tenantId: string,
  asOfDate: string = state.simulationSettings.currentDate
): Subscription | undefined {
  const tenantSubs = state.subscriptions.filter((s) => s.tenantId === tenantId);
  if (tenantSubs.length === 0) return undefined;
  const tenant = state.tenants.find((t) => t.id === tenantId);

  // If tenant is cancelled, return their cancelled subscription (latest by period end, tie-broken by id)
  if (tenant?.status === 'CANCELLED') {
    const cancelled = tenantSubs
      .filter((s) => s.status === 'CANCELLED')
      .sort((a, b) => b.currentPeriodEnd.localeCompare(a.currentPeriodEnd) || b.id.localeCompare(a.id));
    if (cancelled.length > 0) return cancelled[0];
  }

  // If tenant is suspended, return their suspended subscription (latest by period end, tie-broken by id)
  if (tenant?.status === 'SUSPENDED') {
    const suspended = tenantSubs
      .filter((s) => s.status === 'SUSPENDED')
      .sort((a, b) => b.currentPeriodEnd.localeCompare(a.currentPeriodEnd) || b.id.localeCompare(a.id));
    if (suspended.length > 0) return suspended[0];
  }

  const operationalStatuses: SubscriptionStatus[] = ['ACTIVE', 'TRIALING', 'GRACE', 'PAST_DUE'];

  // 1. Subscription active on asOfDate
  const activeSubs = tenantSubs
    .filter((s) => isSubscriptionActiveOnDate(s, tenant, asOfDate))
    .sort((a, b) => {
      const statusPriority: Record<string, number> = { ACTIVE: 3, TRIALING: 2, GRACE: 1 };
      const pA = statusPriority[a.status] || 0;
      const pB = statusPriority[b.status] || 0;
      if (pB !== pA) return pB - pA;
      return b.currentPeriodEnd.localeCompare(a.currentPeriodEnd) || b.id.localeCompare(a.id);
    });
  if (activeSubs.length > 0) return activeSubs[0];

  // 2. Future / upcoming active or pending subscription (starting after asOfDate)
  const upcomingSubs = tenantSubs
    .filter((s) => (operationalStatuses.includes(s.status) || s.status === 'PENDING') && isDateAfter(s.currentPeriodStart, asOfDate))
    .sort((a, b) => a.currentPeriodStart.localeCompare(b.currentPeriodStart) || b.id.localeCompare(a.id));
  if (upcomingSubs.length > 0) return upcomingSubs[0];

  // 3. Any operational subscription
  const anyOperational = tenantSubs
    .filter((s) => operationalStatuses.includes(s.status))
    .sort((a, b) => b.currentPeriodEnd.localeCompare(a.currentPeriodEnd) || b.id.localeCompare(a.id));
  if (anyOperational.length > 0) return anyOperational[0];

  // 4. Pending subscription
  const pendingSubs = tenantSubs
    .filter((s) => s.status === 'PENDING')
    .sort((a, b) => a.currentPeriodStart.localeCompare(b.currentPeriodStart) || b.id.localeCompare(a.id));
  if (pendingSubs.length > 0) return pendingSubs[0];

  // 5. Deterministic fallback
  return [...tenantSubs].sort((a, b) => b.currentPeriodEnd.localeCompare(a.currentPeriodEnd) || b.id.localeCompare(a.id))[0];
}

export type TenantEffectiveLifecycleStatus =
  | 'ACTIVE'
  | 'PENDING_ACTIVATION'
  | 'GRACE'
  | 'PAST_DUE'
  | 'SUSPENDED'
  | 'CANCELLED'
  | 'TRIAL';

/**
 * Returns the canonical effective lifecycle status for an individual tenant as of a given date.
 * Exactly matches the partition rules in selectTenantLifecycleCounts.
 */
export function getTenantEffectiveLifecycleStatus(
  state: PlatformState,
  tenantId: string,
  asOfDate: string = state.simulationSettings.currentDate
): TenantEffectiveLifecycleStatus {
  const tenant = (state.tenants || []).find((t) => t.id === tenantId);
  if (!tenant) return 'CANCELLED';

  if (tenant.status === 'CANCELLED') return 'CANCELLED';
  if (tenant.status === 'SUSPENDED') return 'SUSPENDED';

  const sub = getEffectiveSubscriptionForTenant(state, tenant.id, asOfDate);

  if (!sub || sub.status === 'PENDING' || isDateAfter(sub.currentPeriodStart, asOfDate)) {
    return 'PENDING_ACTIVATION';
  }

  if (sub.status === 'GRACE') {
    const graceEnd = sub.graceUntil || addDays(sub.currentPeriodEnd, 3);
    if (!isDateAfter(asOfDate, graceEnd) || sub.manualHold || sub.isManualOverride) {
      return 'GRACE';
    } else {
      return 'PAST_DUE';
    }
  }

  if (tenant.status === 'TRIAL' || sub.status === 'TRIALING') {
    if (isDateBefore(asOfDate, sub.currentPeriodEnd) || sub.manualHold || sub.isManualOverride) {
      return 'TRIAL';
    } else {
      return 'PAST_DUE';
    }
  }

  if (sub.status === 'PAST_DUE' || tenant.status === 'PAST_DUE') {
    return 'PAST_DUE';
  }

  if (isSubscriptionActiveOnDate(sub, tenant, asOfDate)) {
    return 'ACTIVE';
  }

  return 'PAST_DUE';
}

/**
 * Tenant-aware lifecycle counts.
 * Guarantees every registered tenant is evaluated exactly once without double-counting.
 * Mutually exclusive partition: active + trial + grace + suspended + cancelled + pendingActivation + pastDue === total
 */
export function selectTenantLifecycleCounts(state: PlatformState): TenantLifecycleCounts {
  const currentDate = state.simulationSettings.currentDate;
  let active = 0;
  let trial = 0;
  let grace = 0;
  let suspended = 0;
  let cancelled = 0;
  let pendingActivation = 0;
  let pastDue = 0;
  let expiringSoon = 0;
  let activeBranches = 0;

  for (const t of state.tenants) {
    const status = getTenantEffectiveLifecycleStatus(state, t.id, currentDate);

    if (status === 'CANCELLED') {
      cancelled += 1;
      continue;
    }

    if (status === 'SUSPENDED') {
      suspended += 1;
      continue;
    }

    // Active or trial or in-progress tenant branch capacity
    activeBranches += t.branchesCount;

    if (status === 'ACTIVE') {
      active += 1;
    } else if (status === 'PENDING_ACTIVATION') {
      pendingActivation += 1;
    } else if (status === 'GRACE') {
      grace += 1;
    } else if (status === 'TRIAL') {
      trial += 1;
    } else if (status === 'PAST_DUE') {
      pastDue += 1;
    }

    // Check if subscription renewal is due within 14 days (only if actively covering and in active/grace/trialing)
    const sub = getEffectiveSubscriptionForTenant(state, t.id, currentDate);
    if (
      sub &&
      isSubscriptionActiveOnDate(sub, t, currentDate) &&
      (sub.status === 'ACTIVE' || sub.status === 'GRACE' || sub.status === 'TRIALING')
    ) {
      const days = calculateDaysRemaining(sub.currentPeriodEnd, currentDate);
      if (days >= 0 && days <= 14) {
        expiringSoon += 1;
      }
    }
  }

  return {
    active,
    trial,
    grace,
    suspended,
    cancelled,
    pendingActivation,
    pastDue,
    total: state.tenants.length,
    activeBranches,
    expiringSoon,
  };
}

export function selectExpiringSoonSubscriptionsCount(state: PlatformState, withinDays = 14): number {
  const currentDate = state.simulationSettings.currentDate;
  let count = 0;

  for (const tenant of state.tenants) {
    if (tenant.status === 'CANCELLED' || tenant.status === 'SUSPENDED') {
      continue;
    }
    const sub = getEffectiveSubscriptionForTenant(state, tenant.id, currentDate);
    if (
      sub &&
      isSubscriptionActiveOnDate(sub, tenant, currentDate) &&
      (sub.status === 'ACTIVE' || sub.status === 'GRACE' || sub.status === 'TRIALING')
    ) {
      const days = calculateDaysRemaining(sub.currentPeriodEnd, currentDate);
      if (days >= 0 && days <= withinDays) {
        count += 1;
      }
    }
  }

  return count;
}

// ============================================================================
// 2. RECURRING REVENUE (MRR / ARR) SELECTORS
// ============================================================================

/**
 * CONTRACTED MRR (Monthly Recurring Revenue):
 * Represents the normalized monthly recurring subscription run-rate in paisa.
 * 
 * Inclusion Rule:
 * - Subscriptions with status 'ACTIVE', 'TRIALING', or 'GRACE'.
 * - Must be active as of currentDate (cannot be future-starting).
 * - Uses contracted monthly rate (contractMonthlyPaisa), which captures agreed tier fee + extra branch add-ons.
 * 
 * Exclusion Rule:
 * - Excludes future-starting subscriptions.
 * - Excludes one-time setup fees.
 * - Excludes sales tax.
 * - Excludes 'SUSPENDED' salons (service is withheld).
 * - Excludes 'CANCELLED' salons (captured separately as Lost MRR).
 */
export function selectContractedMRRPaisa(state: PlatformState): number {
  const asOfDate = state.simulationSettings.currentDate;
  let total = 0;

  for (const tenant of state.tenants) {
    if (tenant.status === 'CANCELLED' || tenant.status === 'SUSPENDED') {
      continue;
    }
    const sub = getEffectiveSubscriptionForTenant(state, tenant.id, asOfDate);
    if (sub && isSubscriptionActiveOnDate(sub, tenant, asOfDate)) {
      total = addPaisa(total, sub.contractMonthlyPaisa);
    }
  }

  return total;
}

/**
 * ANNUAL RECURRING REVENUE (ARR):
 * Contracted MRR multiplied by 12 months.
 */
export function selectARRPaisa(state: PlatformState): number {
  return selectContractedMRRPaisa(state) * 12;
}

/**
 * LOST MRR:
 * Contracted monthly recurring value removed by churned/cancelled clients.
 * Note: Lost MRR is a SaaS retention metric, NOT an operating P&L expense.
 */
export function selectLostMRRPaisa(state: PlatformState): number {
  const asOfDate = state.simulationSettings.currentDate;
  let total = 0;

  for (const tenant of state.tenants) {
    if (tenant.status !== 'CANCELLED') {
      continue;
    }
    const sub = getEffectiveSubscriptionForTenant(state, tenant.id, asOfDate);
    if (sub) {
      total = addPaisa(total, sub.contractMonthlyPaisa);
    }
  }

  return total;
}

// ============================================================================
// 3. BILLING, COLLECTIONS & RECEIVABLES SELECTORS
// ============================================================================

/**
 * Total invoiced amount across all active, issued, and paid invoices in paisa.
 */
export function selectTotalInvoicedPaisa(state: PlatformState): number {
  return state.invoices
    .filter((inv) => inv.status !== 'VOIDED' && inv.status !== 'DRAFT')
    .reduce((total, inv) => addPaisa(total, inv.totalPaisa), 0);
}

/**
 * Total cleared collections received into company accounts in paisa.
 * Only includes settled payments ('CLEARED') minus any approved cash refunds. Excludes pending or reversed transactions.
 */
export function selectClearedCollectionsPaisa(state: PlatformState): number {
  return state.payments
    .filter((pay) => pay.status === 'CLEARED')
    .reduce(
      (total, pay) => addPaisa(total, subtractPaisa(pay.amountPaisa, pay.refundedAmountPaisa || 0)),
      0
    );
}

/**
 * Total cash/bank refunds disbursed in paisa.
 */
export function selectTotalRefundsPaisa(state: PlatformState): number {
  return (state.refunds || []).reduce((sum, r) => addPaisa(sum, r.amountPaisa), 0);
}

/**
 * Cleared collections filtered by payment date range [startDate, endDate].
 * Only includes settled payments ('CLEARED') minus refunds. Excludes pending clearance, reversed, and rejected proof payments.
 * Cleared advance deposits are included once; subsequent advance applications do not create new payments.
 */
export function selectClearedCollectionsInPeriodPaisa(
  state: PlatformState,
  startDate?: string,
  endDate?: string
): number {
  return state.payments
    .filter((pay) => {
      if (pay.status !== 'CLEARED') return false;
      if (startDate && pay.paymentDate < startDate) return false;
      if (endDate && pay.paymentDate > endDate) return false;
      return true;
    })
    .reduce(
      (total, pay) => addPaisa(total, subtractPaisa(pay.amountPaisa, pay.refundedAmountPaisa || 0)),
      0
    );
}

/**
 * Helper to determine whether an invoice is overdue as of a given cutoff date.
 * Strict rules:
 * - Voided and Draft invoices are never overdue.
 * - Invoices with zero outstanding balance are settled and never overdue.
 * - An invoice is overdue if its dueDate is strictly before asOfDate.
 */
export function isInvoiceOverdue(
  inv: Invoice,
  asOfDate: string
): boolean {
  if (inv.status === 'VOIDED' || inv.status === 'DRAFT' || inv.outstandingPaisa <= 0) {
    return false;
  }
  return isDateBefore(inv.dueDate, asOfDate);
}

/**
 * Total outstanding receivables in paisa (unpaid & partially paid invoice balances).
 */
export function selectOutstandingReceivablesPaisa(state: PlatformState): number {
  return state.invoices
    .filter((inv) => inv.status !== 'VOIDED' && inv.status !== 'DRAFT' && inv.outstandingPaisa > 0)
    .reduce((total, inv) => addPaisa(total, inv.outstandingPaisa), 0);
}

/**
 * Total overdue receivables in paisa where dueDate is strictly before the asOf date.
 * Accurately aggregates overdue balances across OVERDUE, PARTIALLY_PAID, and ISSUED invoices.
 */
export function selectOverdueReceivablesPaisa(
  state: PlatformState,
  asOfDate: string = state.simulationSettings.currentDate
): number {
  return state.invoices
    .filter((inv) => isInvoiceOverdue(inv, asOfDate))
    .reduce((total, inv) => addPaisa(total, inv.outstandingPaisa), 0);
}

/**
 * Total customer advance balances (unapplied prepayments) currently held as liabilities.
 */
export function selectUnappliedAdvancesPaisa(state: PlatformState): number {
  return Object.values(state.customerAdvances).reduce(
    (total, adv) => addPaisa(total, adv.unappliedBalancePaisa),
    0
  );
}

// ============================================================================
// 4. FINANCIAL ACCOUNTS & EXPENSES SELECTORS
// ============================================================================

export function selectAccountBalances(state: PlatformState): Record<string, number> {
  const result: Record<string, number> = {};
  for (const acc of state.accounts) {
    result[acc.id] = acc.balancePaisa;
  }
  return result;
}

export function selectTotalAccountBalancesPaisa(state: PlatformState): number {
  return state.accounts.reduce((total, acc) => addPaisa(total, acc.balancePaisa), 0);
}

export function selectCompanyExpensesPaisa(state: PlatformState): number {
  return state.expenses
    .filter((exp) => exp.status !== 'DRAFT' && exp.status !== 'CANCELLED' && exp.status !== 'REVERSED')
    .reduce((total, exp) => addPaisa(total, exp.amountPaisa), 0);
}

export function selectPaidExpensesPaisa(state: PlatformState): number {
  return state.expenses
    .filter((exp) => exp.status !== 'REVERSED' && exp.status !== 'CANCELLED')
    .reduce((total, exp) => {
      const paid = exp.paidAmountPaisa !== undefined
        ? exp.paidAmountPaisa
        : (exp.status === 'PAID' || !exp.status ? exp.amountPaisa : 0);
      return addPaisa(total, paid);
    }, 0);
}

export function selectUnpaidExpenseLiabilitiesPaisa(state: PlatformState): number {
  return state.expenses
    .filter((exp) => exp.status === 'APPROVED' || exp.status === 'PARTIALLY_PAID')
    .reduce((total, exp) => {
      const paid = exp.paidAmountPaisa || 0;
      return addPaisa(total, Math.max(0, subtractPaisa(exp.amountPaisa, paid)));
    }, 0);
}

export function selectCompanyExpenses(state: PlatformState): CompanyExpense[] {
  return state.expenses;
}

export function selectExpenseById(state: PlatformState, expenseId: string): CompanyExpense | undefined {
  return state.expenses.find((e) => e.id === expenseId);
}

export function selectAccountLedgerEntries(
  state: PlatformState,
  accountId?: string
): AccountLedgerEntry[] {
  if (!accountId) {
    return state.accountLedgerEntries;
  }
  return state.accountLedgerEntries.filter((e) => e.accountId === accountId);
}

/**
 * Double-Entry Asset Account Ledger Verification:
 * For every account:
 * Closing Balance === Opening Balance + sum(Debits) - sum(Credits).
 */
export function verifyLedgerReconciliation(state: PlatformState): {
  isReconciled: boolean;
  discrepancies: Record<string, number>;
} {
  const discrepancies: Record<string, number> = {};
  let isReconciled = true;

  for (const acc of state.accounts) {
    const entries = state.accountLedgerEntries.filter((e) => e.accountId === acc.id);
    const totalDebits = entries
      .filter((e) => e.type === 'DEBIT')
      .reduce((sum, e) => addPaisa(sum, e.amountPaisa), 0);
    const totalCredits = entries
      .filter((e) => e.type === 'CREDIT')
      .reduce((sum, e) => addPaisa(sum, e.amountPaisa), 0);

    const expectedClosing = addPaisa(acc.openingBalancePaisa, subtractPaisa(totalDebits, totalCredits));
    const diff = acc.balancePaisa - expectedClosing;

    if (diff !== 0) {
      isReconciled = false;
      discrepancies[acc.id] = diff;
    }
  }

  return { isReconciled, discrepancies };
}

// ============================================================================
// 5. REVENUE RECOGNITION SELECTORS (ACCRUAL / EARNED BASIS & SETUP FEES)
// ============================================================================

import {
  getInvoiceSetupPortionPaisa,
  getInvoiceSubscriptionNetPaisa,
} from '../calculations/firstInvoice';

export {
  getInvoiceSetupPortionPaisa,
  getInvoiceSubscriptionNetPaisa,
};

/**
 * Calculates net subscription portion of an invoice (excluding setup fees, subtracting ONLY subscription discounts).
 */
export function getInvoiceSubscriptionPortionPaisa(inv: Invoice): number {
  return getInvoiceSubscriptionNetPaisa(inv);
}

/**
 * Total one-time setup fees invoiced across all non-voided invoices in paisa.
 */
export function selectSetupFeesInvoicedPaisa(state: PlatformState): number {
  return state.invoices
    .filter((inv) => inv.status !== 'VOIDED' && inv.status !== 'DRAFT')
    .reduce((total, inv) => addPaisa(total, getInvoiceSetupPortionPaisa(inv)), 0);
}

/**
 * Total one-time setup fees settled and collected in cash/bank in paisa.
 * Excludes uncollected receivables and uses deterministic line allocation.
 */
export function selectSetupFeesCollectedPaisa(state: PlatformState): number {
  return state.invoices
    .filter((inv) => inv.status !== 'VOIDED' && inv.status !== 'DRAFT')
    .reduce((total, inv) => {
      if (inv.setupFeeSettledPaisa !== undefined) {
        return addPaisa(total, inv.setupFeeSettledPaisa);
      }
      const setupPortion = getInvoiceSetupPortionPaisa(inv);
      if (setupPortion <= 0 || inv.paidAmountPaisa <= 0) return total;
      return addPaisa(total, Math.min(inv.paidAmountPaisa, setupPortion));
    }, 0);
}

/**
 * Total unpaid setup fees outstanding in paisa.
 */
export function selectSetupFeesOutstandingPaisa(state: PlatformState): number {
  const invoiced = selectSetupFeesInvoicedPaisa(state);
  const collected = selectSetupFeesCollectedPaisa(state);
  return Math.max(0, subtractPaisa(invoiced, collected));
}

/**
 * Total setup fee waivers and discounts granted to tenants in paisa.
 */
export function selectSetupFeesWaivedOrDiscountedPaisa(state: PlatformState): number {
  let total = 0;
  for (const inv of state.invoices) {
    if (inv.status === 'VOIDED' || inv.status === 'DRAFT') continue;
    if (inv.setupDiscountPaisa !== undefined && inv.setupDiscountPaisa > 0) {
      total = addPaisa(total, inv.setupDiscountPaisa);
    } else if (inv.pricingSnapshot?.setupDiscountPaisa) {
      total = addPaisa(total, inv.pricingSnapshot.setupDiscountPaisa);
    }
  }
  return total;
}

/**
 * RECOGNIZED SETUP FEE REVENUE:
 * Follows the configurable accounting policy:
 * - 'UPON_ONBOARDING_FULFILLMENT' (default): Recognized when onboarding setup is fulfilled (setupFulfilled !== false).
 * - 'UPON_PAYMENT_COLLECTION': Cash-basis, equals settled collections.
 * - 'DEFERRED': Fully deferred until explicit operational release.
 * 
 * Strict rule: Excluded from MRR and ARR.
 */
export function selectRecognizedSetupRevenuePaisa(
  state: PlatformState,
  asOfDate: string = state.simulationSettings.currentDate
): number {
  const policy = state.simulationSettings.setupFeeRecognitionPolicy || 'UPON_ONBOARDING_FULFILLMENT';

  if (policy === 'UPON_PAYMENT_COLLECTION') {
    return selectSetupFeesCollectedPaisa(state);
  }

  if (policy === 'DEFERRED') {
    return 0;
  }

  // Default: UPON_ONBOARDING_FULFILLMENT
  let recognized = 0;
  for (const inv of state.invoices) {
    if (inv.status === 'VOIDED' || inv.status === 'DRAFT') continue;

    const setupPortion = getInvoiceSetupPortionPaisa(inv);
    if (setupPortion <= 0) continue;

    const tenant = state.tenants.find((t) => t.id === inv.tenantId);
    // Unfulfilled onboarding setups remain deferred
    if (tenant && tenant.setupFulfilled === false) {
      continue;
    }

    // If setupFulfilledAt is specified, verify it occurred on or before asOfDate
    if (tenant?.setupFulfilledAt && isDateBefore(asOfDate, tenant.setupFulfilledAt)) {
      continue;
    }

    recognized = addPaisa(recognized, setupPortion);
  }

  return recognized;
}

/**
 * DEFERRED SETUP FEE REVENUE:
 * Setup fees invoiced but not yet recognized under the active revenue recognition policy.
 */
export function selectDeferredSetupRevenuePaisa(
  state: PlatformState,
  asOfDate: string = state.simulationSettings.currentDate
): number {
  const invoiced = selectSetupFeesInvoicedPaisa(state);
  const recognized = selectRecognizedSetupRevenuePaisa(state, asOfDate);
  return Math.max(0, subtractPaisa(invoiced, recognized));
}

/**
 * Legacy alias for recognized setup fee revenue
 */
export const selectRecognizedSetupFeeRevenuePaisa = selectRecognizedSetupRevenuePaisa;

/**
 * ACCRUAL SUBSCRIPTION REVENUE (Period-aware with date range and asOf cutoff):
 * Recognizes subscription revenue prorated daily across covered service delivery periods [periodStart, periodEnd),
 * regardless of whether the invoice is paid, partially paid, or unpaid.
 */
export function selectAccrualSubscriptionRevenue(
  state: PlatformState,
  filter?: DateRangeFilter
): number {
  const asOfDate = filter?.asOfDate || state.simulationSettings.currentDate;
  const filterStart = filter?.startDate;
  const filterEnd = filter?.endDate;

  let totalEarned = 0;

  for (const inv of state.invoices) {
    if (inv.status === 'VOIDED' || inv.status === 'DRAFT') continue;

    const subPortion = getInvoiceSubscriptionPortionPaisa(inv);
    if (subPortion <= 0) continue;

    const totalDays = calculateDaysBetween(inv.periodStart, inv.periodEnd);
    if (totalDays <= 0) continue;

    // Effective cutoff at asOfDate
    const serviceCutoff = isDateBefore(asOfDate, inv.periodEnd) ? asOfDate : inv.periodEnd;
    if (!isDateBefore(inv.periodStart, serviceCutoff)) {
      continue;
    }

    // Determine overlap with [filterStart, filterEnd)
    let overlapStart = inv.periodStart;
    let overlapEnd = serviceCutoff;

    if (filterStart && isDateBefore(overlapStart, filterStart)) {
      overlapStart = filterStart;
    }
    if (filterEnd && isDateBefore(filterEnd, overlapEnd)) {
      overlapEnd = filterEnd;
    }

    if (isDateBefore(overlapStart, overlapEnd)) {
      const activeDays = calculateDaysBetween(overlapStart, overlapEnd);
      const earned = prorateDailyPaisa(subPortion, activeDays, totalDays);
      totalEarned = addPaisa(totalEarned, earned);
    }
  }

  return totalEarned;
}

/**
 * RECOGNIZED SUBSCRIPTION REVENUE:
 * Subscription revenue earned up to the specified as-of date (defaulting to current simulation date).
 * Prorated daily across the covered period `[periodStart, periodEnd)`.
 */
export function selectRecognizedSubscriptionRevenuePaisa(
  state: PlatformState,
  asOfDate: string = state.simulationSettings.currentDate
): number {
  return selectAccrualSubscriptionRevenue(state, { asOfDate });
}

/**
 * DEFERRED SUBSCRIPTION REVENUE:
 * Subscription amounts for future periods not yet elapsed.
 * Total Invoiced Subscription Revenue minus Recognized Subscription Revenue up to asOfDate.
 */
export function selectDeferredSubscriptionRevenuePaisa(
  state: PlatformState,
  asOfDate: string = state.simulationSettings.currentDate
): number {
  let totalContractedSub = 0;

  for (const inv of state.invoices) {
    if (inv.status === 'VOIDED' || inv.status === 'DRAFT') continue;
    const subPortion = getInvoiceSubscriptionPortionPaisa(inv);
    totalContractedSub = addPaisa(totalContractedSub, subPortion);
  }

  const recognized = selectRecognizedSubscriptionRevenuePaisa(state, asOfDate);
  return Math.max(0, subtractPaisa(totalContractedSub, recognized));
}

/**
 * SALES TAX LIABILITY:
 * Total sales tax billed on non-voided invoices.
 * Sales tax is a government liability, strictly excluded from revenue.
 */
export function selectTaxLiabilityPaisa(state: PlatformState): number {
  return state.invoices
    .filter((inv) => inv.status !== 'VOIDED' && inv.status !== 'DRAFT')
    .reduce((sum, inv) => addPaisa(sum, inv.taxPaisa), 0);
}

/**
 * TOTAL RECOGNIZED EARNED REVENUE:
 * Earned subscription revenue + recognized setup fees.
 * Excludes sales tax and unapplied customer advances.
 */
export function selectRecognizedTotalRevenuePaisa(
  state: PlatformState,
  asOfDate: string = state.simulationSettings.currentDate
): number {
  const subRevenue = selectRecognizedSubscriptionRevenuePaisa(state, asOfDate);
  const setupRevenue = selectRecognizedSetupRevenuePaisa(state, asOfDate);
  return addPaisa(subRevenue, setupRevenue);
}

/**
 * Legacy alias for recognized revenue
 */
export function selectRecognizedEarnedRevenuePaisa(state: PlatformState): number {
  return selectRecognizedTotalRevenuePaisa(state);
}

/**
 * Common Reporting Selectors Aliases
 */
export const selectMRRPaisa = selectContractedMRRPaisa;
export const selectMRR = selectContractedMRRPaisa;
export const selectAccountsReceivablePaisa = selectOutstandingReceivablesPaisa;
export const selectCustomerAdvancesPaisa = selectUnappliedAdvancesPaisa;

/**
 * OPERATING PROFIT / LOSS:
 * Total recognized earned revenue minus legitimate operating expenses.
 * Excludes tax liabilities and unearned/unapplied advance cash.
 */
export function selectOperatingProfitPaisa(
  state: PlatformState,
  asOfDate: string = state.simulationSettings.currentDate
): number {
  const revenue = selectRecognizedTotalRevenuePaisa(state, asOfDate);
  const expenses = selectCompanyExpensesPaisa(state);
  return subtractPaisa(revenue, expenses);
}

// ============================================================================
// 6. QUEUES & PIPELINE SELECTORS
// ============================================================================

export function selectPendingProofsCount(state: PlatformState): number {
  return state.paymentProofs.filter((p) => p.status === 'PENDING_VERIFICATION').length;
}

export function selectPendingProofs(state: PlatformState): PaymentProof[] {
  return state.paymentProofs.filter((p) => p.status === 'PENDING_VERIFICATION');
}

export function selectPlanDistribution(state: PlatformState): {
  basic: number;
  standard: number;
  pro: number;
} {
  const counts = { basic: 0, standard: 0, pro: 0 };
  for (const t of state.tenants) {
    if (t.status === 'ACTIVE' || t.status === 'TRIAL' || t.status === 'PAST_DUE') {
      if (t.contractPlanCode === 'BASIC') counts.basic += 1;
      else if (t.contractPlanCode === 'STANDARD') counts.standard += 1;
      else if (t.contractPlanCode === 'PRO') counts.pro += 1;
    }
  }
  return counts;
}

export interface UpcomingRenewalItem {
  tenantId: string;
  salonName: string;
  planCode: string;
  currentPeriodEnd: string;
  daysRemaining: number;
  contractMonthlyPaisa: number;
  isOverdue: boolean;
  subscriptionStatus: SubscriptionStatus;
}

export function selectUpcomingRenewals(
  state: PlatformState,
  withinDays = 15,
  includeOverdue = true
): UpcomingRenewalItem[] {
  const currentDate = state.simulationSettings.currentDate;
  const items: UpcomingRenewalItem[] = [];

  for (const tenant of state.tenants) {
    // Exclude cancelled and suspended salons from renewal pipelines
    if (tenant.status === 'CANCELLED' || tenant.status === 'SUSPENDED') {
      continue;
    }

    const sub = getEffectiveSubscriptionForTenant(state, tenant.id, currentDate);
    if (!sub) continue;

    // Exclude future-starting subscriptions from current renewal pipelines
    if (isDateAfter(sub.currentPeriodStart, currentDate)) {
      continue;
    }

    if (sub.status === 'ACTIVE' || sub.status === 'GRACE' || sub.status === 'TRIALING' || sub.status === 'PAST_DUE') {
      const daysRemaining = calculateDaysRemaining(sub.currentPeriodEnd, currentDate);
      if (!includeOverdue && daysRemaining < 0) {
        continue;
      }

      if (daysRemaining <= withinDays) {
        items.push({
          tenantId: tenant.id,
          salonName: tenant.name,
          planCode: sub.planCode,
          currentPeriodEnd: sub.currentPeriodEnd,
          daysRemaining,
          contractMonthlyPaisa: sub.contractMonthlyPaisa,
          isOverdue: daysRemaining < 0,
          subscriptionStatus: sub.status,
        });
      }
    }
  }

  return items.sort((a, b) => a.daysRemaining - b.daysRemaining);
}

// ============================================================================
// 7. FINANCIAL TRAJECTORY & CHART SELECTORS
// ============================================================================

export interface FinancialChartBucket {
  label: string;
  shortLabel: string;
  startDate: string;
  endDate: string;
  invoicedPaisa: number;
  collectionsPaisa: number;
  earnedPaisa: number;
}

export interface FinancialChartData {
  cadence: '30d' | '90d' | '12m';
  buckets: FinancialChartBucket[];
  totalInvoicedPaisa: number;
  totalCollectionsPaisa: number;
  totalEarnedPaisa: number;
  maxPaisa: number;
  hasData: boolean;
  startDate: string;
  endDate: string;
}

/**
 * Derives dynamic financial chart series across 30-day, 90-day, or 12-month cadences.
 * Series 1: Gross Invoiced (Debit)
 * Series 2: Cleared Cash Collections (Cash/Bank)
 * Series 3: Recognized Earned Subscription Revenue (Accrual cumulative proration)
 */
export function selectFinancialChartSeries(
  state: PlatformState,
  cadence: '30d' | '90d' | '12m'
): FinancialChartData {
  const currentDate = state.simulationSettings.currentDate;
  // End of business day cutoff for accrual recognition
  const asOfCutoff = addDays(currentDate, 1);

  const buckets: FinancialChartBucket[] = [];

  if (cadence === '30d') {
    // 30 daily buckets: from 29 days ago up to currentDate
    const windowStartDate = addDays(currentDate, -29);

    for (let i = 0; i < 30; i++) {
      const daysAgo = 29 - i;
      const date = addDays(currentDate, -daysAgo);
      const { month, day } = parseISODate(date);
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const shortLabel = `${monthNames[month - 1]} ${String(day).padStart(2, '0')}`;
      const label = formatDisplayDate(date);

      // 1. Invoiced: non-voided/non-draft invoices issued on this date
      const invoicedPaisa = state.invoices
        .filter((inv) => inv.status !== 'VOIDED' && inv.status !== 'DRAFT' && inv.issueDate === date)
        .reduce((sum, inv) => addPaisa(sum, inv.totalPaisa), 0);

      // 2. Collections: cleared payments received on this date
      const collectionsPaisa = state.payments
        .filter((pay) => pay.status === 'CLEARED' && pay.paymentDate === date)
        .reduce((sum, pay) => addPaisa(sum, pay.amountPaisa), 0);

      // 3. Earned subscription revenue: cumulative accrual difference to eliminate rounding drift
      let earnedPaisa = 0;
      if (!isDateAfter(date, currentDate)) {
        const cumAtEnd = selectAccrualSubscriptionRevenue(state, {
          startDate: windowStartDate,
          endDate: addDays(date, 1),
          asOfDate: asOfCutoff,
        });
        const cumAtStart = selectAccrualSubscriptionRevenue(state, {
          startDate: windowStartDate,
          endDate: date,
          asOfDate: asOfCutoff,
        });
        earnedPaisa = Math.max(0, subtractPaisa(cumAtEnd, cumAtStart));
      }

      buckets.push({
        label,
        shortLabel,
        startDate: date,
        endDate: date,
        invoicedPaisa,
        collectionsPaisa,
        earnedPaisa,
      });
    }
  } else if (cadence === '90d') {
    // Exactly 90 calendar days ending on currentDate:
    // Window: from addDays(currentDate, -89) to currentDate
    // 13 contiguous non-overlapping buckets:
    // - Bucket 0 (w = 0): 6 days from addDays(currentDate, -89) to addDays(currentDate, -84)
    // - Buckets 1..12 (w = 1..12): 12 full 7-day weeks ending at currentDate
    const windowStartDate = addDays(currentDate, -89);

    for (let w = 0; w < 13; w++) {
      let startDate: string;
      let endDate: string;

      if (w === 0) {
        startDate = windowStartDate; // addDays(currentDate, -89)
        endDate = addDays(currentDate, -84); // 6 days
      } else {
        const weeksFromEnd = 12 - w;
        endDate = addDays(currentDate, -weeksFromEnd * 7);
        startDate = addDays(endDate, -6); // 7 days
      }

      const { month: sm, day: sd } = parseISODate(startDate);
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const shortLabel = `${monthNames[sm - 1]} ${sd}`;
      const label = `${formatDisplayDate(startDate)} – ${formatDisplayDate(endDate)}`;

      // 1. Invoiced: invoices with issueDate in [startDate, endDate]
      const invoicedPaisa = state.invoices
        .filter(
          (inv) =>
            inv.status !== 'VOIDED' &&
            inv.status !== 'DRAFT' &&
            inv.issueDate >= startDate &&
            inv.issueDate <= endDate
        )
        .reduce((sum, inv) => addPaisa(sum, inv.totalPaisa), 0);

      // 2. Collections: cleared payments with paymentDate in [startDate, endDate]
      const collectionsPaisa = state.payments
        .filter(
          (pay) =>
            pay.status === 'CLEARED' &&
            pay.paymentDate >= startDate &&
            pay.paymentDate <= endDate
        )
        .reduce((sum, pay) => addPaisa(sum, pay.amountPaisa), 0);

      // 3. Earned subscription revenue: cumulative accrual difference to eliminate rounding drift
      let earnedPaisa = 0;
      if (!isDateAfter(startDate, currentDate)) {
        const cumAtEnd = selectAccrualSubscriptionRevenue(state, {
          startDate: windowStartDate,
          endDate: addDays(endDate, 1),
          asOfDate: asOfCutoff,
        });
        const cumAtStart = selectAccrualSubscriptionRevenue(state, {
          startDate: windowStartDate,
          endDate: startDate,
          asOfDate: asOfCutoff,
        });
        earnedPaisa = Math.max(0, subtractPaisa(cumAtEnd, cumAtStart));
      }

      buckets.push({
        label,
        shortLabel,
        startDate,
        endDate,
        invoicedPaisa,
        collectionsPaisa,
        earnedPaisa,
      });
    }
  } else if (cadence === '12m') {
    // 12 calendar month buckets ending with current month of currentDate
    const { year: curYear, month: curMonth } = parseISODate(currentDate);
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const fullMonthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];

    interface MonthBucketMeta {
      targetYear: number;
      targetMonth: number;
      startDate: string;
      endDate: string;
      shortLabel: string;
      label: string;
    }
    const monthMetas: MonthBucketMeta[] = [];

    for (let m = 0; m < 12; m++) {
      const monthsAgo = 11 - m;
      let targetMonth = curMonth - monthsAgo;
      let targetYear = curYear;
      while (targetMonth < 1) {
        targetYear -= 1;
        targetMonth += 12;
      }

      const daysInMonth = getDaysInMonth(targetYear, targetMonth);
      const startDate = formatISODate(targetYear, targetMonth, 1);
      const endDate = formatISODate(targetYear, targetMonth, daysInMonth);

      const shortLabel = `${monthNames[targetMonth - 1]} '${String(targetYear).slice(2)}`;
      const label = `${fullMonthNames[targetMonth - 1]} ${targetYear}`;

      monthMetas.push({ targetYear, targetMonth, startDate, endDate, shortLabel, label });
    }

    const windowStartDate = monthMetas[0].startDate;

    for (const meta of monthMetas) {
      const { startDate, endDate, shortLabel, label } = meta;

      // 1. Invoiced: invoices with issueDate in [startDate, endDate], strictly <= currentDate
      const invoicedPaisa = state.invoices
        .filter(
          (inv) =>
            inv.status !== 'VOIDED' &&
            inv.status !== 'DRAFT' &&
            inv.issueDate >= startDate &&
            inv.issueDate <= endDate &&
            !isDateAfter(inv.issueDate, currentDate)
        )
        .reduce((sum, inv) => addPaisa(sum, inv.totalPaisa), 0);

      // 2. Collections: cleared payments with paymentDate in [startDate, endDate], strictly <= currentDate
      const collectionsPaisa = state.payments
        .filter(
          (pay) =>
            pay.status === 'CLEARED' &&
            pay.paymentDate >= startDate &&
            pay.paymentDate <= endDate &&
            !isDateAfter(pay.paymentDate, currentDate)
        )
        .reduce((sum, pay) => addPaisa(sum, pay.amountPaisa), 0);

      // 3. Earned subscription revenue: cumulative accrual difference
      let earnedPaisa = 0;
      if (!isDateAfter(startDate, currentDate)) {
        const cumAtEnd = selectAccrualSubscriptionRevenue(state, {
          startDate: windowStartDate,
          endDate: addDays(endDate, 1),
          asOfDate: asOfCutoff,
        });
        const cumAtStart = selectAccrualSubscriptionRevenue(state, {
          startDate: windowStartDate,
          endDate: startDate,
          asOfDate: asOfCutoff,
        });
        earnedPaisa = Math.max(0, subtractPaisa(cumAtEnd, cumAtStart));
      }

      buckets.push({
        label,
        shortLabel,
        startDate,
        endDate,
        invoicedPaisa,
        collectionsPaisa,
        earnedPaisa,
      });
    }
  }

  const totalInvoicedPaisa = buckets.reduce((sum, b) => addPaisa(sum, b.invoicedPaisa), 0);
  const totalCollectionsPaisa = buckets.reduce((sum, b) => addPaisa(sum, b.collectionsPaisa), 0);
  const totalEarnedPaisa = buckets.reduce((sum, b) => addPaisa(sum, b.earnedPaisa), 0);

  const highestPaisa = Math.max(0, ...buckets.map((b) => Math.max(b.invoicedPaisa, b.collectionsPaisa, b.earnedPaisa)));
  const hasData = highestPaisa > 0;
  const maxPaisa = hasData ? highestPaisa : 100000;

  return {
    cadence,
    buckets,
    totalInvoicedPaisa,
    totalCollectionsPaisa,
    totalEarnedPaisa,
    maxPaisa,
    hasData,
    startDate: buckets[0]?.startDate || currentDate,
    endDate: buckets[buckets.length - 1]?.endDate || currentDate,
  };
}

export function selectRecentAuditEvents(
  state: PlatformState,
  limit = 10
): PlatformAuditEvent[] {
  return [...state.auditEvents]
    .sort((a, b) => (b.timestamp > a.timestamp ? 1 : -1))
    .slice(0, limit);
}

/**
 * Computes dynamic navigation badges from live store state.
 */
export function selectDynamicNavBadges(state: PlatformState): Record<string, { badge?: string | number; badgeVariant?: 'subtle' | 'amber' | 'emerald' | 'warning' }> {
  const pendingProofs = selectPendingProofsCount(state);
  const totalSalons = state.tenants.length;

  return {
    'all-salons': {
      badge: `${totalSalons} Salons`,
      badgeVariant: 'subtle',
    },
    'payment-proofs': pendingProofs > 0
      ? { badge: pendingProofs, badgeVariant: 'amber' }
      : {},
  };
}

// ============================================================================
// 14. SAAS PLANS & CATALOGUE SELECTORS
// ============================================================================

export function selectPlans(state: PlatformState): Plan[] {
  return state.plans || [];
}

export function selectPlanByCode(state: PlatformState, code: PlanCode): Plan | undefined {
  return (state.plans || []).find((p) => p.code === code);
}

export function selectPublishedPlanVersionCount(state: PlatformState): number {
  return (state.plans || []).reduce((count, p) => count + (p.versions?.length || 0), 0);
}

export function selectTotalSubscribedSalonsForPlan(state: PlatformState, planCode: PlanCode): number {
  return state.tenants.filter(
    (t) => t.contractPlanCode === planCode && t.status !== 'CANCELLED'
  ).length;
}

export function selectActiveTenantsForPlan(state: PlatformState, planCode: PlanCode): Tenant[] {
  return state.tenants.filter(
    (t) => t.contractPlanCode === planCode
  );
}

export function selectContractedMRRForPlanPaisa(state: PlatformState, planCode: PlanCode): number {
  const asOfDate = state.simulationSettings?.currentDate || '2026-11-02';
  let total = 0;
  for (const tenant of state.tenants) {
    if (tenant.contractPlanCode !== planCode) continue;
    const effectiveSub = getEffectiveSubscriptionForTenant(state, tenant.id, asOfDate);
    if (!effectiveSub) continue;
    if (isSubscriptionActiveOnDate(effectiveSub, tenant, asOfDate)) {
      total = addPaisa(total, effectiveSub.contractMonthlyPaisa);
    }
  }
  return total;
}

/**
 * Returns the effective PlanVersion for a Plan as of the given date.
 * A version is eligible if its effectiveFrom is <= asOfDate and isActive is true.
 * If multiple versions are eligible, the one with the latest effectiveFrom (and highest versionNumber as tiebreaker) wins.
 * If no versions are eligible (e.g. all published versions have future effectiveFrom), falls back to plan.currentVersion.
 */
export function getEffectivePlanVersion(plan: Plan, asOfDate: string): PlanVersion {
  if (!plan.versions || plan.versions.length === 0) {
    return plan.currentVersion;
  }

  const eligible = plan.versions.filter(
    (v) => !isDateAfter(v.effectiveFrom, asOfDate) && v.isActive
  );

  if (eligible.length === 0) {
    return plan.currentVersion;
  }

  // Sort descending by effectiveFrom, then descending by versionNumber
  eligible.sort((a, b) => {
    if (a.effectiveFrom !== b.effectiveFrom) {
      return a.effectiveFrom > b.effectiveFrom ? -1 : 1;
    }
    return b.versionNumber - a.versionNumber;
  });

  return eligible[0];
}

/**
 * Selector to retrieve the effective plan version for a given planCode and optional asOfDate.
 */
export function selectEffectivePlanVersion(
  state: PlatformState,
  planCode: PlanCode,
  asOfDate?: string
): PlanVersion | undefined {
  const plan = selectPlanByCode(state, planCode);
  if (!plan) return undefined;
  const targetDate = asOfDate || state.simulationSettings?.currentDate || '2026-11-02';
  return getEffectivePlanVersion(plan, targetDate);
}

/**
 * Returns plans eligible for new signups (i.e. not archived).
 */
export function selectActivePlansForNewSignups(state: PlatformState): Plan[] {
  return (state.plans || []).filter((p) => !p.isArchived);
}

/**
 * Diagnostic record explaining contracted plan version resolution.
 */
export interface ContractVersionDiagnostic {
  status: 'RESOLVED' | 'UNRESOLVED_EXPLICIT_ID_MISSING' | 'UNRESOLVED_NO_VERSION_SPECIFIED' | 'UNRESOLVED_TENANT_OR_PLAN_NOT_FOUND';
  tenantId: string;
  contractPlanCode?: string;
  contractPlanVersionId?: string;
  error?: string;
}

/**
 * Returns diagnostic details about a tenant's contracted plan version resolution.
 */
export function getTenantContractVersionDiagnostic(
  state: PlatformState,
  tenantId: string
): ContractVersionDiagnostic {
  const tenant = (state.tenants || []).find((t) => t.id === tenantId);
  if (!tenant) {
    return { status: 'UNRESOLVED_TENANT_OR_PLAN_NOT_FOUND', tenantId, error: `Tenant '${tenantId}' not found.` };
  }
  if (!tenant.contractPlanCode) {
    return { status: 'UNRESOLVED_TENANT_OR_PLAN_NOT_FOUND', tenantId, error: `Tenant '${tenantId}' has no contractPlanCode.` };
  }
  const plan = selectPlanByCode(state, tenant.contractPlanCode);
  if (!plan) {
    return { status: 'UNRESOLVED_TENANT_OR_PLAN_NOT_FOUND', tenantId, contractPlanCode: tenant.contractPlanCode, error: `Plan '${tenant.contractPlanCode}' not found in catalogue.` };
  }
  if (!tenant.contractPlanVersionId) {
    return { status: 'UNRESOLVED_NO_VERSION_SPECIFIED', tenantId, contractPlanCode: tenant.contractPlanCode, error: `Tenant '${tenantId}' has no explicit contractPlanVersionId recorded.` };
  }
  const historicalVersion = (plan.versions || []).find((v) => v.id === tenant.contractPlanVersionId);
  if (!historicalVersion) {
    return {
      status: 'UNRESOLVED_EXPLICIT_ID_MISSING',
      tenantId,
      contractPlanCode: tenant.contractPlanCode,
      contractPlanVersionId: tenant.contractPlanVersionId,
      error: `Explicit contracted version ID '${tenant.contractPlanVersionId}' not found in plan '${tenant.contractPlanCode}' versions list.`,
    };
  }
  return { status: 'RESOLVED', tenantId, contractPlanCode: tenant.contractPlanCode, contractPlanVersionId: tenant.contractPlanVersionId };
}

/**
 * Resolves the contracted PlanVersion for a given tenant.
 * Uses historical version snapshots rather than latest catalogue versions.
 * Returns undefined if tenant, plan, or specific historical version is missing or invalid.
 * Strictly avoids falling back to another published version when explicit contract ID does not resolve.
 */
export function selectTenantContractedPlanVersion(
  state: PlatformState,
  tenantId: string
): PlanVersion | undefined {
  const tenant = (state.tenants || []).find((t) => t.id === tenantId);
  if (!tenant || !tenant.contractPlanCode) return undefined;

  const plan = selectPlanByCode(state, tenant.contractPlanCode);
  if (!plan || !plan.versions || plan.versions.length === 0) return undefined;

  // Exact historical version match only
  if (tenant.contractPlanVersionId) {
    const historicalVersion = plan.versions.find((v) => v.id === tenant.contractPlanVersionId);
    if (historicalVersion) return historicalVersion;
    // Strict contract isolation: DO NOT fall back to another version if explicit ID was specified
    return undefined;
  }

  // Without an explicit version ID, return undefined to prevent silently granting arbitrary features
  return undefined;
}

/**
 * Resolves the feature entitlements associated with a tenant's contracted plan version.
 * Adheres to inviolable contract protection: even if catalogue tier upgrades, existing
 * tenant retains their contracted version's allowedModules snapshot.
 * Returns empty array if version cannot be resolved (safe error state, does NOT silently grant features).
 */
export function selectTenantContractedFeatures(
  state: PlatformState,
  tenantId: string
): FeatureKey[] {
  const version = selectTenantContractedPlanVersion(state, tenantId);
  if (!version || !Array.isArray(version.allowedModules)) {
    return [];
  }
  return [...version.allowedModules];
}

// ============================================================================
// 12. TENANT-SCOPED FINANCIAL & DRILLDOWN SELECTORS
// ============================================================================

/**
 * Returns all invoices issued to a specific tenant, strictly isolated from other tenants.
 * Sorted descending by issueDate (most recent first).
 */
export function selectTenantInvoices(
  state: PlatformState,
  tenantId: string
): Invoice[] {
  return (state.invoices || [])
    .filter((inv) => inv.tenantId === tenantId)
    .sort((a, b) => b.issueDate.localeCompare(a.issueDate) || b.id.localeCompare(a.id));
}

/**
 * Returns all payments recorded for a specific tenant, strictly isolated from other tenants.
 * Sorted descending by paymentDate (most recent first).
 */
export function selectTenantPayments(
  state: PlatformState,
  tenantId: string
): Payment[] {
  return (state.payments || [])
    .filter((pay) => pay.tenantId === tenantId)
    .sort((a, b) => b.paymentDate.localeCompare(a.paymentDate) || b.id.localeCompare(a.id));
}

/**
 * Returns total outstanding receivables for a specific tenant in paisa.
 * Excludes VOIDED and DRAFT invoices.
 */
export function selectTenantOutstandingReceivablesPaisa(
  state: PlatformState,
  tenantId: string
): number {
  return (state.invoices || [])
    .filter(
      (inv) =>
        inv.tenantId === tenantId &&
        inv.status !== 'VOIDED' &&
        inv.status !== 'DRAFT' &&
        inv.outstandingPaisa > 0
    )
    .reduce((sum, inv) => addPaisa(sum, inv.outstandingPaisa), 0);
}

/**
 * Returns overdue receivables for a specific tenant in paisa.
 * Checks against the provided asOfDate or the system's simulated currentDate.
 */
export function selectTenantOverdueReceivablesPaisa(
  state: PlatformState,
  tenantId: string,
  asOfDate: string = state.simulationSettings.currentDate
): number {
  return (state.invoices || [])
    .filter(
      (inv) =>
        inv.tenantId === tenantId &&
        isInvoiceOverdue(inv, asOfDate)
    )
    .reduce((sum, inv) => addPaisa(sum, inv.outstandingPaisa), 0);
}

/**
 * Returns the unapplied advance balance held for a specific tenant in paisa.
 */
export function selectTenantAvailableAdvancePaisa(
  state: PlatformState,
  tenantId: string
): number {
  const advance = state.customerAdvances?.[tenantId];
  if (!advance) return 0;
  return advance.unappliedBalancePaisa ?? (advance as any).balancePaisa ?? 0;
}

/**
 * Returns the current effective subscription for a specific tenant.
 */
export function selectTenantCurrentSubscription(
  state: PlatformState,
  tenantId: string,
  asOfDate: string = state.simulationSettings.currentDate
): Subscription | undefined {
  return getEffectiveSubscriptionForTenant(state, tenantId, asOfDate);
}

export interface TenantFinancialSummary {
  tenantId: string;
  totalInvoicedPaisa: number;
  totalCollectedPaisa: number;
  outstandingReceivablesPaisa: number;
  overdueReceivablesPaisa: number;
  unappliedAdvancePaisa: number;
  contractMonthlyPaisa: number;
  effectiveStatus: TenantEffectiveLifecycleStatus | SubscriptionStatus | 'NO_SUBSCRIPTION';
  hasOverdue: boolean;
  totalInvoicesCount: number;
  paidInvoicesCount: number;
  openInvoicesCount: number;
}

/**
 * Comprehensive financial summary for an individual tenant.
 * Guarantees zero cross-tenant contamination and strict accrual integrity.
 */
export function selectTenantFinancialSummary(
  state: PlatformState,
  tenantId: string,
  asOfDate: string = state.simulationSettings.currentDate
): TenantFinancialSummary {
  const invoices = selectTenantInvoices(state, tenantId);
  const validInvoices = invoices.filter((i) => i.status !== 'VOIDED' && i.status !== 'DRAFT');
  
  const totalInvoicedPaisa = validInvoices.reduce((sum, i) => addPaisa(sum, i.totalPaisa), 0);
  
  const payments = selectTenantPayments(state, tenantId);
  // Enforce paymentDate <= asOfDate and status === 'CLEARED'. Excludes pending/reversed payments.
  const clearedPayments = payments.filter(
    (p) => p.status === 'CLEARED' && (!asOfDate || p.paymentDate <= asOfDate)
  );
  const totalCollectedPaisa = clearedPayments.reduce(
    (sum, p) => addPaisa(sum, subtractPaisa(p.amountPaisa, p.refundedAmountPaisa || 0)),
    0
  );

  const outstandingReceivablesPaisa = selectTenantOutstandingReceivablesPaisa(state, tenantId);
  const overdueReceivablesPaisa = selectTenantOverdueReceivablesPaisa(state, tenantId, asOfDate);
  const unappliedAdvancePaisa = selectTenantAvailableAdvancePaisa(state, tenantId);

  const sub = selectTenantCurrentSubscription(state, tenantId, asOfDate);
  const contractMonthlyPaisa = sub ? sub.contractMonthlyPaisa : 0;
  const effectiveStatus = getTenantEffectiveLifecycleStatus(state, tenantId, asOfDate);

  const paidInvoicesCount = validInvoices.filter((i) => i.status === 'PAID').length;
  const openInvoicesCount = validInvoices.filter((i) => i.outstandingPaisa > 0).length;

  return {
    tenantId,
    totalInvoicedPaisa,
    totalCollectedPaisa,
    outstandingReceivablesPaisa,
    overdueReceivablesPaisa,
    unappliedAdvancePaisa,
    contractMonthlyPaisa,
    effectiveStatus,
    hasOverdue: overdueReceivablesPaisa > 0,
    totalInvoicesCount: validInvoices.length,
    paidInvoicesCount,
    openInvoicesCount,
  };
}

// ============================================================================
// SYSTEM SETTINGS SELECTORS (Batch 10A)
// ============================================================================

export function selectSystemSettings(state: PlatformState): SystemSettings {
  return state.systemSettings || DEFAULT_SYSTEM_SETTINGS;
}

export function selectEffectiveCompanyProfile(state: PlatformState): CompanyProfile {
  return state.systemSettings?.companyProfile || CONFIGURED_COMPANY_PROFILE;
}

export function selectRegionalSettings(state: PlatformState): RegionalSettings {
  return state.systemSettings?.regional || DEFAULT_SYSTEM_SETTINGS.regional;
}

export function selectTaxAndDiscountPolicy(state: PlatformState): TaxAndDiscountPolicy {
  return state.systemSettings?.taxAndDiscounts || DEFAULT_SYSTEM_SETTINGS.taxAndDiscounts;
}

export function selectBillingDefaults(state: PlatformState): BillingDefaultSettings {
  return state.systemSettings?.billingDefaults || DEFAULT_SYSTEM_SETTINGS.billingDefaults;
}

export function selectInvoicePreferences(state: PlatformState): InvoiceStatementPreferences {
  return state.systemSettings?.invoicePreferences || DEFAULT_SYSTEM_SETTINGS.invoicePreferences;
}

export function selectPaymentPreferences(state: PlatformState): PaymentAccountPreferences {
  return state.systemSettings?.paymentPreferences || DEFAULT_SYSTEM_SETTINGS.paymentPreferences;
}

// ============================================================================
// PORTAL USERS & ROLE PERMISSION SELECTORS (Batch 10B)
// ============================================================================

export function selectPortalUsers(state: PlatformState): PortalUser[] {
  return state.portalUsers || DEFAULT_PORTAL_USERS;
}

export function selectPortalUserById(state: PlatformState, id: string): PortalUser | undefined {
  return selectPortalUsers(state).find((u) => u.id === id);
}

export function selectRolePermissions(state: PlatformState): Record<PortalRole, RolePermissionConfig> {
  return state.rolePermissions || DEFAULT_ROLE_PERMISSIONS;
}

export function selectCurrentPortalUser(state: PlatformState): PortalUser {
  return state.currentPortalUser || selectPortalUsers(state)[0] || DEFAULT_PORTAL_USERS[0];
}

export function selectUserCounts(state: PlatformState): {
  total: number;
  active: number;
  invited: number;
  deactivated: number;
  restricted: number;
  superAdmins: number;
  admins: number;
  specialists: number;
  mfaEnabledCount: number;
  mfaAdoptionPercent: number;
} {
  const users = selectPortalUsers(state);
  const total = users.length;
  const active = users.filter((u) => u.status === 'ACTIVE').length;
  const invited = users.filter((u) => u.status === 'INVITED').length;
  const deactivated = users.filter((u) => u.status === 'DEACTIVATED').length;
  const restricted = users.filter((u) => u.status === 'RESTRICTED').length;
  const superAdmins = users.filter((u) => u.role === 'SUPER_ADMIN').length;
  const admins = users.filter((u) => u.role === 'ADMIN').length;
  const specialists = users.filter((u) => u.role !== 'SUPER_ADMIN' && u.role !== 'ADMIN').length;
  const mfaEnabledCount = users.filter((u) => u.mfaEnabled).length;
  const mfaAdoptionPercent = total > 0 ? Math.round((mfaEnabledCount / total) * 100) : 0;

  return {
    total,
    active,
    invited,
    deactivated,
    restricted,
    superAdmins,
    admins,
    specialists,
    mfaEnabledCount,
    mfaAdoptionPercent,
  };
}

export function selectHasPermission(
  state: PlatformState,
  module: ModulePermissionKey,
  action: PermissionAction
): boolean {
  const currentUser = selectCurrentPortalUser(state);
  const rolePermissions = selectRolePermissions(state);
  return hasPermission(currentUser.role, module, action, rolePermissions);
}

// ============================================================================
// INFRASTRUCTURE & DOMAINS SELECTORS
// ============================================================================

export function selectInfrastructureProviders(state: PlatformState): InfrastructureProvider[] {
  return state.infrastructureProviders || DEFAULT_INFRASTRUCTURE_PROVIDERS;
}

export function selectHostingEnvironments(state: PlatformState): HostingEnvironment[] {
  return state.hostingEnvironments || DEFAULT_HOSTING_ENVIRONMENTS;
}

export function selectSalonDomains(state: PlatformState): SalonDomainMapping[] {
  return state.salonDomains || DEFAULT_SALON_DOMAINS;
}

export function selectSalonDomainByTenantId(state: PlatformState, tenantId: string): SalonDomainMapping[] {
  const domains = selectSalonDomains(state);
  return domains.filter((d) => d.tenantId === tenantId);
}

export function selectInfrastructureLogs(state: PlatformState): InfrastructureActivityLog[] {
  return state.infrastructureLogs || DEFAULT_INFRASTRUCTURE_LOGS;
}

export function selectInfrastructureKPIs(state: PlatformState): {
  totalDomains: number;
  activeDomains: number;
  verifiedCustomDomains: number;
  pendingDnsCount: number;
  activeEnvironments: number;
  configuredProvidersCount: number;
  totalSubdomains: number;
} {
  const domains = selectSalonDomains(state);
  const providers = selectInfrastructureProviders(state);
  const envs = selectHostingEnvironments(state);

  const totalDomains = domains.length;
  const activeDomains = domains.filter((d) => d.lifecycleStatus === 'ACTIVE').length;
  const verifiedCustomDomains = domains.filter(
    (d) => d.domainType === 'CUSTOM_DOMAIN' && d.verificationStatus === 'VERIFIED'
  ).length;
  const pendingDnsCount = domains.filter((d) => d.verificationStatus === 'PENDING_DNS').length;
  const activeEnvironments = envs.filter((e) => e.healthStatus === 'HEALTHY').length;
  const configuredProvidersCount = providers.filter((p) => p.status === 'MOCK_CONFIGURED').length;
  const totalSubdomains = domains.filter((d) => d.domainType === 'SAAS_SUBDOMAIN').length;

  return {
    totalDomains,
    activeDomains,
    verifiedCustomDomains,
    pendingDnsCount,
    activeEnvironments,
    configuredProvidersCount,
    totalSubdomains,
  };
}

export * from '../constants/chartOfAccounts';
export * from '../calculations/generalLedger';
export * from '../calculations/reports';
export * from '../constants/infrastructure';
export * from '../types/infrastructure';
export * from './audit';
export * from './analytics';





