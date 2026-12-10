/**
 * SalonSys SaaS Platform Portal — Master State Reducer
 * 
 * Enforces atomic financial transactions, minor unit precision (integer paisa),
 * tenant isolation, double-entry asset ledger reconciliation, idempotency,
 * and immutable audit logging.
 */

import { PlatformState, getEffectivePlanVersion, isInvoiceOverdue } from '../domain/selectors';
import { PlatformAction } from './platformActions';
import {
  addPaisa,
  subtractPaisa,
  assertSafePaisa,
} from '../domain/calculations/money';
import {
  addDays,
  addMonths,
  isDateBefore,
  isDateAfter,
} from '../domain/calculations/dates';
import {
  SEED_TENANTS,
  SEED_SUBSCRIPTIONS,
  SEED_INVOICES,
  SEED_PAYMENTS,
  SEED_PAYMENT_PROOFS,
  SEED_CUSTOMER_ADVANCES,
  SEED_ACCOUNTS,
  SEED_ACCOUNT_LEDGER_ENTRIES,
  SEED_COMPANY_EXPENSES,
  SEED_AUDIT_EVENTS,
  INITIAL_SIMULATION_SETTINGS,
} from '../mock/seeds/demoData';
import {
  SEED_PLANS,
} from '../domain/constants/plans';
import {
  ALL_FEATURE_MODULES,
} from '../domain/constants/featureModules';
import {
  DEFAULT_SYSTEM_SETTINGS,
} from '../domain/constants/systemSettings';
import {
  DEFAULT_PORTAL_USERS,
  DEFAULT_ROLE_PERMISSIONS,
  canManageUser,
} from '../domain/constants/portalUsers';
import {
  DEFAULT_INFRASTRUCTURE_PROVIDERS,
  DEFAULT_HOSTING_ENVIRONMENTS,
  DEFAULT_SALON_DOMAINS,
  DEFAULT_INFRASTRUCTURE_LOGS,
} from '../domain/constants/infrastructure';
import {
  InfrastructureProvider,
  HostingEnvironment,
  SalonDomainMapping,
  InfrastructureActivityLog,
  ExpectedDnsRecord,
} from '../domain/types/infrastructure';
import {
  validateCustomDomainInput,
  generateDomainDnsInstructions,
} from '../domain/services/infrastructureAdapters';
import {
  PortalUser,
  PortalRole,
  UserStatus,
  RolePermissionConfig,
} from '../domain/types';
import {
  AccountLedgerEntry,
  CreditNote,
  CustomerAdvance,
  Invoice,
  Payment,
  PaymentAccount,
  PlatformAuditEvent,
  Subscription,
  Plan,
  PlanVersion,
  FeatureKey,
  RefundRecord,
  PaymentStatus,
  CompanyExpense,
  ExpensePaymentRecord,
  ExpenseStatus,
  GLAccount,
  SubscriptionPriceHistoryEntry,
  SubscriptionTemporaryDiscount,
  ScheduledPriceAdjustment,
} from '../domain/types';
import { calculatePriceAdjustmentPreview } from '../domain/calculations/pricingAdjustments';
import { STANDARD_CHART_OF_ACCOUNTS } from '../domain/constants/chartOfAccounts';
import {
  parseISODate,
} from '../domain/calculations/dates';
import {
  determinePaymentAllocationBreakdown,
  getInvoiceSetupPortionPaisa,
  getInvoiceSubscriptionNetPaisa,
} from '../domain/calculations/firstInvoice';
import { calculatePlanChangePreview } from '../domain/calculations/planChange';

function generateUniqueId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Calculates total committed funds funded by a given payment:
 * - Direct allocations to invoices (sourceType: 'CLEARED_PAYMENT')
 * - Customer advance deposit entries funded by this payment
 */
export function getCommittedFundsForPayment(state: PlatformState, paymentId: string): number {
  let directAllocations = 0;
  for (const inv of state.invoices) {
    for (const alloc of inv.allocations) {
      if (alloc.paymentId === paymentId && alloc.sourceType === 'CLEARED_PAYMENT') {
        directAllocations = addPaisa(directAllocations, alloc.amountPaisa);
      }
    }
  }

  let advanceDeposits = 0;
  for (const adv of Object.values(state.customerAdvances)) {
    for (const entry of adv.entries) {
      if (entry.paymentId === paymentId && entry.type === 'DEPOSIT') {
        advanceDeposits = addPaisa(advanceDeposits, entry.amountPaisa);
      }
    }
  }

  return addPaisa(directAllocations, advanceDeposits);
}

/**
 * Evaluates subscription grace and overdue invoice state against a given simulation cutoff date.
 * - Invoices past due date with remaining outstanding balance are marked overdue.
 * - Subscriptions in GRACE past graceUntil with unpaid overdue invoices transition to SUSPENDED.
 * - Subscriptions with manualHold or isManualOverride are protected from automated suspension.
 */
export function evaluateSubscriptionLifecycleInternal(state: PlatformState, asOfDate: string): PlatformState {
  // 1. Invoices overdue evaluation
  const updatedInvoices = state.invoices.map((inv) => {
    if (inv.status === 'VOIDED' || inv.status === 'DRAFT' || inv.outstandingPaisa === 0) {
      return inv;
    }
    if (isDateBefore(inv.dueDate, asOfDate)) {
      if (inv.status === 'ISSUED') {
        return { ...inv, status: 'OVERDUE' as const, isOverdue: true };
      } else if (inv.status === 'PARTIALLY_PAID') {
        return { ...inv, isOverdue: true };
      }
    }
    return inv;
  });

  // 2. Subscriptions and tenants lifecycle evaluation
  const newAuditEvents: PlatformAuditEvent[] = [];

  const updatedSubscriptions = state.subscriptions.map((sub) => {
    let currentSub = { ...sub };

    // Activate scheduled plan change when effective date/renewal reached
    if (
      currentSub.scheduledPlanCode &&
      !isDateAfter(currentSub.scheduledEffectiveDate || currentSub.currentPeriodEnd, asOfDate)
    ) {
      const scheduledPlanCode = currentSub.scheduledPlanCode;
      const scheduledPlanVersionId = currentSub.scheduledPlanVersionId || currentSub.planVersionId;
      const scheduledExtraBranches =
        currentSub.scheduledExtraBranches !== undefined
          ? currentSub.scheduledExtraBranches
          : currentSub.extraBranches;

      const plan = (state.plans || []).find((p) => p.code === scheduledPlanCode);
      const planVersion =
        plan?.versions.find((v) => v.id === scheduledPlanVersionId) || plan?.currentVersion;
      const baseRate = planVersion?.monthlyPricePaisa || currentSub.contractMonthlyPaisa;
      const extraBranchRate = planVersion?.extraBranchMonthlyPricePaisa || 0;
      const newMonthlyRunRate = baseRate + (scheduledExtraBranches || 0) * extraBranchRate;

      newAuditEvents.push({
        id: generateUniqueId('aud'),
        timestamp: new Date().toISOString(),
        actorId: 'sys-lifecycle',
        actorName: 'System Lifecycle Engine',
        actorRole: 'SYSTEM',
        action: 'SCHEDULED_PLAN_ACTIVATED_AT_RENEWAL',
        entity: 'Subscription',
        entityId: currentSub.id,
        details: {
          tenantId: currentSub.tenantId,
          activatedPlanCode: scheduledPlanCode,
          contractMonthlyPaisa: newMonthlyRunRate,
          effectiveDate: asOfDate,
        },
        type: 'subscription',
      });

      currentSub = {
        ...currentSub,
        planCode: scheduledPlanCode,
        planVersionId: scheduledPlanVersionId,
        extraBranches: scheduledExtraBranches,
        contractMonthlyPaisa: newMonthlyRunRate,
        scheduledPlanCode: undefined,
        scheduledPlanVersionId: undefined,
        scheduledExtraBranches: undefined,
        scheduledEffectiveDate: undefined,
        scheduledReason: undefined,
      };
    }

    if (currentSub.manualHold || currentSub.isManualOverride) {
      return currentSub;
    }

    if (currentSub.status === 'GRACE') {
      if (currentSub.graceUntil && isDateBefore(currentSub.graceUntil, asOfDate)) {
        const hasOverdueInvoices = updatedInvoices.some(
          (inv) => inv.tenantId === currentSub.tenantId && isDateBefore(inv.dueDate, asOfDate) && inv.outstandingPaisa > 0
        );
        if (hasOverdueInvoices) {
          newAuditEvents.push({
            id: generateUniqueId('aud'),
            timestamp: new Date().toISOString(),
            actorId: 'sys-lifecycle',
            actorName: 'System Lifecycle Engine',
            actorRole: 'SYSTEM',
            action: 'SUBSCRIPTION_AUTO_SUSPENDED',
            entity: 'Subscription',
            entityId: currentSub.id,
            details: { tenantId: currentSub.tenantId, graceUntil: currentSub.graceUntil, asOfDate },
            type: 'subscription',
          });
          return { ...currentSub, status: 'SUSPENDED' as const };
        }
      }
    }

    // Batch 10P: Apply scheduled price adjustments when effective date is reached
    if (
      currentSub.scheduledPriceAdjustment &&
      currentSub.scheduledPriceAdjustment.timing === 'NEXT_RENEWAL' &&
      !isDateBefore(asOfDate, currentSub.scheduledPriceAdjustment.effectiveDate)
    ) {
      const scheduledAdj = currentSub.scheduledPriceAdjustment;
      currentSub = {
        ...currentSub,
        contractMonthlyPaisa: scheduledAdj.newMonthlyPaisa,
        scheduledPriceAdjustment: null,
      };
    }

    return currentSub;
  });

  const updatedTenants = state.tenants.map((t) => {
    const sub = updatedSubscriptions.find((s) => s.tenantId === t.id);
    let updatedTenant = { ...t };
    if (sub && (t.contractPlanCode !== sub.planCode || t.contractMonthlyPaisa !== sub.contractMonthlyPaisa)) {
      updatedTenant = {
        ...updatedTenant,
        contractPlanCode: sub.planCode,
        contractPlanVersionId: sub.planVersionId,
        contractMonthlyPaisa: sub.contractMonthlyPaisa,
      };
    }
    if (sub && sub.status === 'SUSPENDED' && t.status !== 'SUSPENDED' && t.status !== 'CANCELLED') {
      return {
        ...updatedTenant,
        status: 'SUSPENDED' as const,
        suspendedAt: asOfDate,
        suspensionReason: 'Suspended automatically due to non-payment after grace period expiration',
      };
    }
    return updatedTenant;
  });

  const updatedPlans = (state.plans || []).map((plan) => {
    const effective = getEffectivePlanVersion(plan, asOfDate);
    if (plan.currentVersion.id !== effective.id) {
      return {
        ...plan,
        currentVersion: effective,
      };
    }
    return plan;
  });

  return {
    ...state,
    invoices: updatedInvoices,
    subscriptions: updatedSubscriptions,
    tenants: updatedTenants,
    plans: updatedPlans,
    auditEvents: newAuditEvents.length > 0 ? [...newAuditEvents, ...state.auditEvents] : state.auditEvents,
  };
}

export function getInitialPlatformState(): PlatformState {
  return {
    tenants: JSON.parse(JSON.stringify(SEED_TENANTS)),
    subscriptions: JSON.parse(JSON.stringify(SEED_SUBSCRIPTIONS)),
    invoices: JSON.parse(JSON.stringify(SEED_INVOICES)),
    payments: JSON.parse(JSON.stringify(SEED_PAYMENTS)),
    paymentProofs: JSON.parse(JSON.stringify(SEED_PAYMENT_PROOFS)),
    customerAdvances: JSON.parse(JSON.stringify(SEED_CUSTOMER_ADVANCES)),
    accounts: JSON.parse(JSON.stringify(SEED_ACCOUNTS)),
    accountLedgerEntries: JSON.parse(JSON.stringify(SEED_ACCOUNT_LEDGER_ENTRIES)),
    expenses: JSON.parse(JSON.stringify(SEED_COMPANY_EXPENSES)),
    auditEvents: JSON.parse(JSON.stringify(SEED_AUDIT_EVENTS)),
    simulationSettings: { ...INITIAL_SIMULATION_SETTINGS },
    plans: JSON.parse(JSON.stringify(SEED_PLANS)),
    refunds: [],
    customGLAccounts: [],
    systemSettings: JSON.parse(JSON.stringify(DEFAULT_SYSTEM_SETTINGS)),
    portalUsers: JSON.parse(JSON.stringify(DEFAULT_PORTAL_USERS)),
    rolePermissions: JSON.parse(JSON.stringify(DEFAULT_ROLE_PERMISSIONS)),
    currentPortalUser: JSON.parse(JSON.stringify(DEFAULT_PORTAL_USERS[0])),
    infrastructureProviders: JSON.parse(JSON.stringify(DEFAULT_INFRASTRUCTURE_PROVIDERS)),
    hostingEnvironments: JSON.parse(JSON.stringify(DEFAULT_HOSTING_ENVIRONMENTS)),
    salonDomains: JSON.parse(JSON.stringify(DEFAULT_SALON_DOMAINS)),
    infrastructureLogs: JSON.parse(JSON.stringify(DEFAULT_INFRASTRUCTURE_LOGS)),
  };
}

export function platformReducer(state: PlatformState, action: PlatformAction): PlatformState {
  switch (action.type) {
    case 'COMMIT_VALIDATED_STATE': {
      return action.payload.nextState;
    }

    // ========================================================================
    // 1. TENANT ONBOARDING & CREATION
    // ========================================================================
    case 'ONBOARD_TENANT': {
      const {
        tenant,
        subscription,
        initialInvoice,
        initialPayment,
        idempotencyKey,
        actor = 'Super Administrator',
      } = action.payload;

      // 1. Atomic Pre-validations
      if (idempotencyKey && state.auditEvents.some((a) => a.details?.idempotencyKey === idempotencyKey)) {
        throw new Error(`[Tenant Onboarding] Duplicate onboarding command with key '${idempotencyKey}'.`);
      }

      if (state.tenants.some((t) => t.id === tenant.id)) {
        throw new Error(`[Tenant Onboarding] Tenant with ID '${tenant.id}' already exists.`);
      }

      if (state.tenants.some((t) => t.slug.toLowerCase() === tenant.slug.toLowerCase())) {
        throw new Error(`[Tenant Onboarding] A salon with slug '/${tenant.slug}' already exists.`);
      }

      if (state.subscriptions.some((s) => s.id === subscription.id)) {
        throw new Error(`[Tenant Onboarding] Subscription with ID '${subscription.id}' already exists.`);
      }

      if (state.invoices.some((i) => i.id === initialInvoice.id)) {
        throw new Error(`[Tenant Onboarding] Invoice with ID '${initialInvoice.id}' already exists.`);
      }

      if (state.invoices.some((i) => i.invoiceNumber === initialInvoice.invoiceNumber)) {
        throw new Error(`[Tenant Onboarding] Invoice with number '${initialInvoice.invoiceNumber}' already exists.`);
      }

      if (!tenant.branches || tenant.branches.length === 0) {
        throw new Error(`[Tenant Onboarding] Primary branch is required for salon registration.`);
      }

      const primaryBranches = tenant.branches.filter((b) => b.isPrimary);
      if (primaryBranches.length !== 1) {
        throw new Error(`[Tenant Onboarding] Exactly one primary branch is required (found ${primaryBranches.length}).`);
      }

      for (const branch of tenant.branches) {
        if (branch.tenantId !== tenant.id) {
          throw new Error(`[Tenant Onboarding] Branch tenant mismatch: ${branch.tenantId} !== ${tenant.id}`);
        }
      }

      if (!tenant.owner || tenant.owner.tenantId !== tenant.id) {
        throw new Error(`[Tenant Onboarding] Owner tenant mismatch.`);
      }

      if (subscription.tenantId !== tenant.id) {
        throw new Error(`[Tenant Onboarding] Subscription tenant mismatch: ${subscription.tenantId} !== ${tenant.id}`);
      }

      if (subscription.currentPeriodEnd <= subscription.currentPeriodStart) {
        throw new Error(`[Tenant Onboarding] Subscription period end must be after period start.`);
      }

      if (initialInvoice.tenantId !== tenant.id) {
        throw new Error(`[Tenant Onboarding] Initial invoice tenant mismatch: ${initialInvoice.tenantId} !== ${tenant.id}`);
      }

      const selectedPlan = (state.plans || []).find((p) => p.code === tenant.contractPlanCode);
      if (selectedPlan) {
        if (selectedPlan.isArchived) {
          throw new Error(`[Tenant Onboarding] Plan '${selectedPlan.name}' is archived and unavailable for new signups.`);
        }
        const selectedVersion = (selectedPlan.versions || []).find((v) => v.id === tenant.contractPlanVersionId);
        if (selectedVersion && selectedVersion.effectiveFrom > subscription.currentPeriodStart) {
          throw new Error(`[Tenant Onboarding] Selected plan version '${selectedVersion.versionNumber}' is scheduled for ${selectedVersion.effectiveFrom} and is not yet effective on ${subscription.currentPeriodStart}.`);
        }
      }

      if (tenant.contractPlanCode === 'BASIC' && tenant.branches.length > 1) {
        throw new Error(`[Tenant Onboarding] Basic plan only permits 1 branch. Extra branches are not permitted.`);
      }

      // Check one-time setup fee: ensure no other non-voided invoice exists with setup fee for this tenant
      const hasSetupLine =
        initialInvoice.purpose === 'SETUP_FEE' ||
        initialInvoice.lines.some((l) => l.purpose === 'SETUP_FEE');
      if (hasSetupLine) {
        const alreadyBilledSetup = state.invoices.some(
          (inv) =>
            inv.tenantId === tenant.id &&
            inv.status !== 'VOIDED' &&
            (inv.purpose === 'SETUP_FEE' || inv.lines.some((l) => l.purpose === 'SETUP_FEE'))
        );
        if (alreadyBilledSetup) {
          throw new Error(`[Tenant Onboarding] One-time setup fee has already been billed for tenant '${tenant.id}'.`);
        }
      }

      // Initial payment validation if provided
      let targetAccount: PaymentAccount | undefined;
      if (initialPayment) {
        const { payment, allocationAmountPaisa } = initialPayment;
        assertSafePaisa(payment.amountPaisa, 'initialPayment.amountPaisa');
        assertSafePaisa(allocationAmountPaisa, 'initialPayment.allocationAmountPaisa');

        if (payment.amountPaisa <= 0) {
          throw new Error(`[Tenant Onboarding] Payment amount must be strictly positive: ${payment.amountPaisa}`);
        }

        if (payment.tenantId !== tenant.id) {
          throw new Error(`[Tenant Onboarding] Payment tenant mismatch: ${payment.tenantId} !== ${tenant.id}`);
        }

        targetAccount = state.accounts.find((a) => a.id === payment.accountId);
        if (!targetAccount) {
          throw new Error(`[Tenant Onboarding] Payment account '${payment.accountId}' not found.`);
        }

        if (!targetAccount.isActive) {
          throw new Error(`[Tenant Onboarding] Payment account '${targetAccount.name}' is inactive and cannot receive funds.`);
        }

        if (state.payments.some((p) => p.id === payment.id)) {
          throw new Error(`[Tenant Onboarding] Duplicate payment ID detected: '${payment.id}'.`);
        }

        if (state.payments.some((p) => p.receiptNumber.toLowerCase() === payment.receiptNumber.toLowerCase())) {
          throw new Error(`[Tenant Onboarding] Duplicate receipt number detected: '${payment.receiptNumber}'.`);
        }

        if (
          state.payments.some(
            (p) => p.accountId === payment.accountId && p.referenceNumber.toLowerCase() === payment.referenceNumber.toLowerCase()
          )
        ) {
          throw new Error(
            `[Tenant Onboarding] Duplicate reference number '${payment.referenceNumber}' on account '${payment.accountId}'.`
          );
        }

        if (allocationAmountPaisa > payment.amountPaisa) {
          throw new Error(
            `[Tenant Onboarding] Allocation amount (${allocationAmountPaisa}) cannot exceed payment (${payment.amountPaisa}).`
          );
        }

        const invoiceOutstanding = initialInvoice.outstandingPaisa ?? initialInvoice.totalPaisa;
        if (allocationAmountPaisa > invoiceOutstanding) {
          throw new Error(
            `[Tenant Onboarding] Allocation amount (${allocationAmountPaisa}) cannot exceed invoice outstanding (${invoiceOutstanding}).`
          );
        }
      }

      // 2. Atomic Execution
      let committedInvoice: Invoice = { ...initialInvoice };
      let committedSubscription: Subscription = { ...subscription };
      let newPayments = state.payments;
      let newAccounts = state.accounts;
      let newLedgerEntries = state.accountLedgerEntries;
      const newCustomerAdvances = { ...state.customerAdvances };

      if (initialPayment) {
        const { payment, allocationAmountPaisa } = initialPayment;

        if (payment.status === 'CLEARED') {
          const allocBreakdown = determinePaymentAllocationBreakdown(initialInvoice, allocationAmountPaisa);

          const newPaid = allocationAmountPaisa;
          const newOutstanding = subtractPaisa(initialInvoice.totalPaisa, allocationAmountPaisa);
          const newStatus =
            newOutstanding === 0
              ? 'PAID'
              : allocationAmountPaisa > 0
                ? 'PARTIALLY_PAID'
                : initialInvoice.status;

          const allocId = generateUniqueId('alloc');
          committedInvoice = {
            ...initialInvoice,
            paidAmountPaisa: newPaid,
            outstandingPaisa: newOutstanding,
            status: newStatus,
            setupFeeSettledPaisa: allocBreakdown.setupSettledPaisa,
            subscriptionSettledPaisa: allocBreakdown.subscriptionSettledPaisa,
            allocations: [
              ...initialInvoice.allocations,
              {
                id: allocId,
                paymentId: payment.id,
                invoiceId: initialInvoice.id,
                amountPaisa: allocationAmountPaisa,
                allocatedAt: payment.paymentDate || state.simulationSettings.currentDate,
                sourceType: 'CLEARED_PAYMENT',
                tenantId: tenant.id,
                lineAllocations: {
                  setupFeePaisa: allocBreakdown.setupSettledPaisa,
                  subscriptionPaisa: allocBreakdown.subscriptionSettledPaisa,
                },
              },
            ],
          };

          if (targetAccount) {
            const updatedBalance = addPaisa(targetAccount.balancePaisa, payment.amountPaisa);
            newAccounts = state.accounts.map((a) =>
              a.id === targetAccount!.id ? { ...a, balancePaisa: updatedBalance } : a
            );

            const ledgerEntry: AccountLedgerEntry = {
              id: generateUniqueId('ale'),
              accountId: targetAccount.id,
              type: 'DEBIT',
              amountPaisa: payment.amountPaisa,
              balanceAfterPaisa: updatedBalance,
              referenceType: 'PAYMENT',
              referenceId: payment.id,
              description: `Initial payment from salon ${tenant.name} (${payment.receiptNumber})`,
              postedAt: payment.paymentDate ? `${payment.paymentDate}T00:00:00.000Z` : new Date().toISOString(),
              actor,
            };
            newLedgerEntries = [ledgerEntry, ...state.accountLedgerEntries];

            // Surplus into customer advance if payment exceeds allocation
            const surplusPaisa = subtractPaisa(payment.amountPaisa, allocationAmountPaisa);
            if (surplusPaisa > 0) {
              const currentAdv = state.customerAdvances[tenant.id] || {
                tenantId: tenant.id,
                unappliedBalancePaisa: 0,
                entries: [],
              };
              const updatedUnapplied = addPaisa(currentAdv.unappliedBalancePaisa, surplusPaisa);
              const advEntry = {
                id: generateUniqueId('adv-entry'),
                tenantId: tenant.id,
                paymentId: payment.id,
                type: 'DEPOSIT' as const,
                amountPaisa: surplusPaisa,
                balanceAfterPaisa: updatedUnapplied,
                description: `Surplus payment on onboarding invoice ${initialInvoice.invoiceNumber}`,
                date: payment.paymentDate || state.simulationSettings.currentDate,
              };
              newCustomerAdvances[tenant.id] = {
                ...currentAdv,
                unappliedBalancePaisa: updatedUnapplied,
                entries: [advEntry, ...currentAdv.entries],
              };
            }
          }
        } else {
          // Payment is PENDING_CLEARANCE:
          // Must NOT settle invoice, must NOT increase account balance, must NOT activate subscription
          committedInvoice = {
            ...initialInvoice,
            paidAmountPaisa: 0,
            outstandingPaisa: initialInvoice.totalPaisa,
            status: initialInvoice.status === 'PAID' ? 'ISSUED' : initialInvoice.status,
            setupFeeSettledPaisa: 0,
            subscriptionSettledPaisa: 0,
            allocations: initialInvoice.allocations,
          };

          if (committedSubscription.status === 'ACTIVE') {
            committedSubscription = {
              ...committedSubscription,
              status: 'PENDING',
            };
          }
        }

        // Always preserve payment record in payments array with original status
        newPayments = [payment, ...state.payments];
      }

      if (!newCustomerAdvances[tenant.id]) {
        newCustomerAdvances[tenant.id] = {
          tenantId: tenant.id,
          unappliedBalancePaisa: 0,
          entries: [],
        };
      }

      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud'),
        timestamp: new Date().toISOString(),
        actorId: 'usr-admin-01',
        actorName: actor,
        actorRole: 'SUPER_ADMIN',
        action: 'TENANT_ONBOARDED',
        entity: 'Tenant',
        entityId: tenant.id,
        details: {
          name: tenant.name,
          plan: tenant.contractPlanCode,
          slug: tenant.slug,
          invoiceId: committedInvoice.id,
          paymentId: initialPayment?.payment.id,
          paymentStatus: initialPayment?.payment.status,
          idempotencyKey,
        },
        type: 'tenant',
      };

      const existingDomains = state.salonDomains || DEFAULT_SALON_DOMAINS;
      const defaultSubdomain: SalonDomainMapping = {
        id: `dom-${tenant.slug}-saas`,
        tenantId: tenant.id,
        tenantName: tenant.name,
        tenantSlug: tenant.slug,
        domain: `${tenant.slug}.salonsys.pk`,
        domainType: 'SAAS_SUBDOMAIN',
        isPrimary: true,
        verificationStatus: 'VERIFIED',
        sslStatus: 'ACTIVE',
        sslIssuedAt: `${state.simulationSettings.currentDate} 00:00 PKT`,
        sslExpiresAt: '2027-11-01 00:00 PKT',
        status: 'ACTIVE',
        lifecycleStatus: 'ACTIVE',
        hostingEnvironmentId: 'env-prod-01',
        dnsProviderId: 'prv-cloudflare-01',
        expectedDnsRecords: [
          {
            type: 'CNAME',
            host: tenant.slug,
            value: 'cname.salonsys.pk',
            target: 'cname.salonsys.pk',
            isConfigured: true,
            status: 'VERIFIED',
            ttl: 300,
            purpose: 'ROUTING',
          },
        ],
        expectedRecords: [
          {
            type: 'CNAME',
            host: tenant.slug,
            value: 'cname.salonsys.pk',
            target: 'cname.salonsys.pk',
            isConfigured: true,
            status: 'VERIFIED',
            ttl: 300,
            purpose: 'ROUTING',
          },
        ],
        createdAt: state.simulationSettings.currentDate,
        updatedAt: state.simulationSettings.currentDate,
        notes: 'Automated provisioning via salon onboarding workflow',
      };

      return {
        ...state,
        tenants: [tenant, ...state.tenants],
        salonDomains: [defaultSubdomain, ...existingDomains],
        subscriptions: [committedSubscription, ...state.subscriptions],
        invoices: [committedInvoice, ...state.invoices],
        payments: newPayments,
        accounts: newAccounts,
        accountLedgerEntries: newLedgerEntries,
        customerAdvances: newCustomerAdvances,
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    case 'CREATE_TENANT': {
      const { tenant, subscription, initialInvoice } = action.payload;

      // Prevent duplicate slug
      if (state.tenants.some((t) => t.slug === tenant.slug)) {
        throw new Error(`[Tenant Onboarding] A salon with slug '/${tenant.slug}' already exists.`);
      }

      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud'),
        timestamp: new Date().toISOString(),
        actorId: 'usr-admin-01',
        actorName: 'Super Administrator',
        actorRole: 'SUPER_ADMIN',
        action: 'TENANT_PROVISIONED',
        entity: 'Tenant',
        entityId: tenant.id,
        details: { name: tenant.name, plan: tenant.contractPlanCode, slug: tenant.slug },
        type: 'tenant',
      };

      const existingDomains = state.salonDomains || DEFAULT_SALON_DOMAINS;
      const defaultSubdomain: SalonDomainMapping = {
        id: `dom-${tenant.slug}-saas`,
        tenantId: tenant.id,
        tenantName: tenant.name,
        tenantSlug: tenant.slug,
        domain: `${tenant.slug}.salonsys.pk`,
        domainType: 'SAAS_SUBDOMAIN',
        isPrimary: true,
        verificationStatus: 'VERIFIED',
        sslStatus: 'ACTIVE',
        sslIssuedAt: `${state.simulationSettings.currentDate} 00:00 PKT`,
        sslExpiresAt: '2027-11-01 00:00 PKT',
        status: 'ACTIVE',
        lifecycleStatus: 'ACTIVE',
        hostingEnvironmentId: 'env-prod-01',
        dnsProviderId: 'prv-cloudflare-01',
        expectedDnsRecords: [
          {
            type: 'CNAME',
            host: tenant.slug,
            value: 'cname.salonsys.pk',
            target: 'cname.salonsys.pk',
            isConfigured: true,
            status: 'VERIFIED',
            ttl: 300,
            purpose: 'ROUTING',
          },
        ],
        expectedRecords: [
          {
            type: 'CNAME',
            host: tenant.slug,
            value: 'cname.salonsys.pk',
            target: 'cname.salonsys.pk',
            isConfigured: true,
            status: 'VERIFIED',
            ttl: 300,
            purpose: 'ROUTING',
          },
        ],
        createdAt: state.simulationSettings.currentDate,
        updatedAt: state.simulationSettings.currentDate,
        notes: 'Automated provisioning via salon onboarding workflow',
      };

      return {
        ...state,
        tenants: [tenant, ...state.tenants],
        salonDomains: [defaultSubdomain, ...existingDomains],
        subscriptions: [subscription, ...state.subscriptions],
        invoices: initialInvoice ? [initialInvoice, ...state.invoices] : state.invoices,
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    case 'CREATE_SUBSCRIPTION': {
      const { subscription } = action.payload;
      return {
        ...state,
        subscriptions: [subscription, ...state.subscriptions],
      };
    }

    // ========================================================================
    // 2. INVOICE ISSUANCE (WITH IDEMPOTENCY)
    // ========================================================================
    case 'ISSUE_INVOICE': {
      const { invoice } = action.payload;

      // Validate tenant existence
      const targetTenant = state.tenants.find((t) => t.id === invoice.tenantId);
      if (!targetTenant) {
        throw new Error(`[Invoice Center] Tenant '${invoice.tenantId}' not found.`);
      }

      // Idempotency check: prevent duplicate invoice with same idempotencyKey
      if (
        invoice.idempotencyKey &&
        state.invoices.some((inv) => inv.idempotencyKey === invoice.idempotencyKey)
      ) {
        throw new Error(
          `[Invoice Center] Duplicate invoice detected. Key '${invoice.idempotencyKey}' already issued.`
        );
      }

      // Natural billing identity check: prevent duplicate monthly/annual renewal for same period even with differing idempotencyKey
      if (invoice.purpose === 'MONTHLY_RENEWAL' || invoice.purpose === 'ANNUAL_SUBSCRIPTION') {
        const duplicateBilling = state.invoices.some(
          (inv) =>
            inv.tenantId === invoice.tenantId &&
            (inv.purpose === 'MONTHLY_RENEWAL' || inv.purpose === 'ANNUAL_SUBSCRIPTION') &&
            inv.periodStart === invoice.periodStart &&
            inv.periodEnd === invoice.periodEnd &&
            inv.status !== 'VOIDED'
        );
        if (duplicateBilling) {
          throw new Error(
            `[Invoice Center] Duplicate billing detected: Invoice for tenant '${invoice.tenantId}' covering period ${invoice.periodStart} to ${invoice.periodEnd} already exists.`
          );
        }
      }

      // Prevent duplicate one-time setup fee
      const hasSetupLine =
        invoice.purpose === 'SETUP_FEE' || invoice.lines.some((l) => l.purpose === 'SETUP_FEE');
      if (hasSetupLine) {
        const alreadyBilledSetup = state.invoices.some(
          (inv) =>
            inv.tenantId === invoice.tenantId &&
            inv.status !== 'VOIDED' &&
            inv.id !== invoice.id &&
            (inv.purpose === 'SETUP_FEE' || inv.lines.some((l) => l.purpose === 'SETUP_FEE'))
        );
        if (alreadyBilledSetup) {
          throw new Error(
            `[Invoice Center] One-time setup fee has already been billed for tenant '${invoice.tenantId}'. Duplicate setup fee charges are strictly prohibited.`
          );
        }
      }

      assertSafePaisa(invoice.totalPaisa, 'invoice totalPaisa');

      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud'),
        timestamp: new Date().toISOString(),
        actorId: 'usr-admin-01',
        actorName: 'Super Administrator',
        actorRole: 'SUPER_ADMIN',
        action: 'INVOICE_ISSUED',
        entity: 'Invoice',
        entityId: invoice.id,
        details: { invoiceNumber: invoice.invoiceNumber, totalPaisa: invoice.totalPaisa },
        type: 'billing',
      };

      return {
        ...state,
        invoices: [invoice, ...state.invoices],
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    // ========================================================================
    // 3. PAYMENT RECORDING & ALLOCATION
    // ========================================================================
    case 'RECORD_PAYMENT': {
      const { payment, allocation } = action.payload;
      assertSafePaisa(payment.amountPaisa, 'payment amountPaisa');

      if (payment.amountPaisa <= 0) {
        throw new Error(`[Payment Collection] Payment amount must be strictly positive: ${payment.amountPaisa}`);
      }

      // Check idempotency
      if (
        payment.idempotencyKey &&
        state.payments.some((p) => p.idempotencyKey === payment.idempotencyKey)
      ) {
        throw new Error(`[Payment Collection] Duplicate payment detected. Key '${payment.idempotencyKey}' already recorded.`);
      }

      if (state.payments.some((p) => p.id === payment.id)) {
        throw new Error(`[Payment Collection] Payment ID '${payment.id}' already exists.`);
      }

      // Receipt number uniqueness
      if (state.payments.some((p) => p.receiptNumber === payment.receiptNumber)) {
        throw new Error(`[Payment Collection] Duplicate receiptNumber detected: '${payment.receiptNumber}' already exists.`);
      }

      // Namespace-safe reference number uniqueness per account
      if (payment.referenceNumber && payment.referenceNumber.trim() !== '' && payment.method !== 'CASH') {
        const hasDuplicateRef = state.payments.some(
          (p) =>
            p.accountId === payment.accountId &&
            p.referenceNumber === payment.referenceNumber &&
            p.status !== 'REVERSED'
        );
        if (hasDuplicateRef) {
          throw new Error(
            `[Payment Collection] Duplicate reference number '${payment.referenceNumber}' already exists for account '${payment.accountId}'.`
          );
        }
      }

      let updatedAccounts = state.accounts;
      let newLedgerEntries = state.accountLedgerEntries;

      // If status is CLEARED: update account balance and add debit ledger entry
      if (payment.status === 'CLEARED') {
        const accountIndex = state.accounts.findIndex((a) => a.id === payment.accountId);
        if (accountIndex === -1) {
          throw new Error(`[Payment Collection] Target receiving account not found: ${payment.accountId}`);
        }

        const targetAccount = state.accounts[accountIndex];
        if (!targetAccount.isActive) {
          throw new Error(`[Payment Collection] Target account '${targetAccount.name}' is inactive.`);
        }

        const newBalancePaisa = addPaisa(targetAccount.balancePaisa, payment.amountPaisa);
        updatedAccounts = [...state.accounts];
        updatedAccounts[accountIndex] = {
          ...targetAccount,
          balancePaisa: newBalancePaisa,
        };

        const ledgerEntry: AccountLedgerEntry = {
          id: generateUniqueId('ale'),
          accountId: targetAccount.id,
          type: 'DEBIT',
          amountPaisa: payment.amountPaisa,
          balanceAfterPaisa: newBalancePaisa,
          referenceType: 'PAYMENT',
          referenceId: payment.id,
          description: `Deposit payment (${payment.receiptNumber}) for tenant ${payment.tenantId}`,
          postedAt: payment.paymentDate || state.simulationSettings.currentDate,
          actor: 'Super Administrator',
        };
        newLedgerEntries = [...state.accountLedgerEntries, ledgerEntry];
      } else if (payment.status === 'PENDING_CLEARANCE') {
        // Uncleared payments cannot settle invoices
        if (allocation && allocation.amountPaisa > 0) {
          throw new Error(`[Payment Collection] Uncleared payment cannot be allocated to settle an invoice.`);
        }
      }

      // Allocation handling
      let updatedInvoices = state.invoices;
      if (allocation && allocation.amountPaisa > 0) {
        const { invoiceId, amountPaisa } = allocation;
        assertSafePaisa(amountPaisa, 'allocation amountPaisa');

        if (payment.status !== 'CLEARED') {
          throw new Error(`[Payment Allocation] Only cleared payments can be allocated to invoices.`);
        }

        if (amountPaisa > payment.amountPaisa) {
          throw new Error(`[Payment Allocation] Allocation amount (${amountPaisa}) cannot exceed payment (${payment.amountPaisa})`);
        }

        const targetInvoice = state.invoices.find((inv) => inv.id === invoiceId);
        if (!targetInvoice) {
          throw new Error(`[Payment Allocation] Target invoice not found: ${invoiceId}`);
        }

        if (targetInvoice.status === 'VOIDED') {
          throw new Error(`[Payment Allocation] Cannot allocate payment to voided invoice: ${invoiceId}`);
        }

        // Cross-tenant verification
        if (targetInvoice.tenantId !== payment.tenantId) {
          throw new Error(
            `[Tenant Isolation] Payment tenant (${payment.tenantId}) does not match invoice tenant (${targetInvoice.tenantId})`
          );
        }

        if (amountPaisa > targetInvoice.outstandingPaisa) {
          throw new Error(
            `[Payment Allocation] Allocation (${amountPaisa}) cannot exceed invoice outstanding (${targetInvoice.outstandingPaisa})`
          );
        }

        updatedInvoices = state.invoices.map((inv) => {
          if (inv.id === invoiceId) {
            const newPaid = addPaisa(inv.paidAmountPaisa, amountPaisa);
            const newOutstanding = subtractPaisa(inv.outstandingPaisa, amountPaisa);
            const newStatus = newOutstanding === 0 ? 'PAID' : 'PARTIALLY_PAID';

            const allocBreakdown = determinePaymentAllocationBreakdown(inv, amountPaisa);
            const newSetupSettled = addPaisa(inv.setupFeeSettledPaisa || 0, allocBreakdown.setupSettledPaisa);
            const newSubSettled = addPaisa(inv.subscriptionSettledPaisa || 0, allocBreakdown.subscriptionSettledPaisa);

            return {
              ...inv,
              paidAmountPaisa: newPaid,
              outstandingPaisa: newOutstanding,
              status: newStatus,
              setupFeeSettledPaisa: newSetupSettled,
              subscriptionSettledPaisa: newSubSettled,
              allocations: [
                ...inv.allocations,
                {
                  id: generateUniqueId('alloc'),
                  paymentId: payment.id,
                  invoiceId: inv.id,
                  amountPaisa,
                  allocatedAt: payment.paymentDate || state.simulationSettings.currentDate,
                  sourceType: 'CLEARED_PAYMENT' as const,
                  tenantId: payment.tenantId,
                  lineAllocations: {
                    setupFeePaisa: allocBreakdown.setupSettledPaisa,
                    subscriptionPaisa: allocBreakdown.subscriptionSettledPaisa,
                  },
                },
              ],
            };
          }
          return inv;
        });
      }

      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud'),
        timestamp: new Date().toISOString(),
        actorId: 'usr-admin-01',
        actorName: 'Super Administrator',
        actorRole: 'SUPER_ADMIN',
        action: 'PAYMENT_RECORDED',
        entity: 'Payment',
        entityId: payment.id,
        details: { receipt: payment.receiptNumber, amountPaisa: payment.amountPaisa, status: payment.status },
        type: 'payment',
      };

      return {
        ...state,
        payments: [payment, ...state.payments],
        accounts: updatedAccounts,
        accountLedgerEntries: newLedgerEntries,
        invoices: updatedInvoices,
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    case 'ALLOCATE_PAYMENT': {
      const { paymentId, invoiceId, amountPaisa, actor = 'Super Administrator' } = action.payload;
      assertSafePaisa(amountPaisa, 'allocation amountPaisa');

      if (amountPaisa <= 0) {
        throw new Error(`[Payment Allocation] Allocation amount must be strictly positive: ${amountPaisa}`);
      }

      const payment = state.payments.find((p) => p.id === paymentId);
      if (!payment) {
        throw new Error(`[Payment Allocation] Payment not found: ${paymentId}`);
      }

      if (payment.status !== 'CLEARED') {
        throw new Error(`[Payment Allocation] Payment ${paymentId} is ${payment.status}; only cleared payments can be allocated.`);
      }

      const targetInvoice = state.invoices.find((inv) => inv.id === invoiceId);
      if (!targetInvoice) {
        throw new Error(`[Payment Allocation] Invoice not found: ${invoiceId}`);
      }

      if (targetInvoice.status === 'VOIDED') {
        throw new Error(`[Payment Allocation] Cannot allocate payment to voided invoice: ${invoiceId}`);
      }

      // Strict Cross-Tenant Isolation
      if (payment.tenantId !== targetInvoice.tenantId) {
        throw new Error(
          `[Tenant Isolation] Cannot allocate payment belonging to tenant '${payment.tenantId}' to invoice of tenant '${targetInvoice.tenantId}'.`
        );
      }

      // Check total committed funds from this payment across all invoices and customer advances
      const committedFunds = getCommittedFundsForPayment(state, paymentId);
      const unallocatedPaymentPaisa = subtractPaisa(payment.amountPaisa, committedFunds);
      if (amountPaisa > unallocatedPaymentPaisa) {
        throw new Error(
          `[Payment Allocation] Requested allocation (${amountPaisa}) exceeds unallocated cleared payment balance (${unallocatedPaymentPaisa}). Total committed: ${committedFunds}`
        );
      }

      if (amountPaisa > targetInvoice.outstandingPaisa) {
        throw new Error(
          `[Payment Allocation] Requested allocation (${amountPaisa}) exceeds invoice outstanding balance (${targetInvoice.outstandingPaisa}).`
        );
      }

      const updatedInvoices = state.invoices.map((inv) => {
        if (inv.id === invoiceId) {
          const newPaid = addPaisa(inv.paidAmountPaisa, amountPaisa);
          const newOutstanding = subtractPaisa(inv.outstandingPaisa, amountPaisa);
          const newStatus = newOutstanding === 0 ? 'PAID' : 'PARTIALLY_PAID';

          const allocBreakdown = determinePaymentAllocationBreakdown(inv, amountPaisa);
          const newSetupSettled = addPaisa(inv.setupFeeSettledPaisa || 0, allocBreakdown.setupSettledPaisa);
          const newSubSettled = addPaisa(inv.subscriptionSettledPaisa || 0, allocBreakdown.subscriptionSettledPaisa);

          return {
            ...inv,
            paidAmountPaisa: newPaid,
            outstandingPaisa: newOutstanding,
            status: newStatus as Invoice['status'],
            setupFeeSettledPaisa: newSetupSettled,
            subscriptionSettledPaisa: newSubSettled,
            allocations: [
              ...inv.allocations,
              {
                id: generateUniqueId('alloc'),
                paymentId: payment.id,
                invoiceId: inv.id,
                amountPaisa,
                allocatedAt: state.simulationSettings.currentDate,
                sourceType: 'CLEARED_PAYMENT' as const,
                tenantId: payment.tenantId,
                lineAllocations: {
                  setupFeePaisa: allocBreakdown.setupSettledPaisa,
                  subscriptionPaisa: allocBreakdown.subscriptionSettledPaisa,
                },
              },
            ],
          };
        }
        return inv;
      });

      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud'),
        timestamp: new Date().toISOString(),
        actorId: 'usr-admin-01',
        actorName: actor,
        actorRole: 'SUPER_ADMIN',
        action: 'PAYMENT_ALLOCATED',
        entity: 'Invoice',
        entityId: invoiceId,
        details: { paymentId, amountPaisa },
        type: 'billing',
      };

      return {
        ...state,
        invoices: updatedInvoices,
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    // ========================================================================
    // 4. CUSTOMER ADVANCES
    // ========================================================================
    case 'RECORD_ADVANCE': {
      const { tenantId, paymentId, amountPaisa, description } = action.payload;
      assertSafePaisa(amountPaisa, 'advance amountPaisa');

      if (amountPaisa <= 0) {
        throw new Error(`[Customer Advance] Advance amount must be strictly positive: ${amountPaisa}`);
      }

      const payment = state.payments.find((p) => p.id === paymentId);
      if (!payment) {
        throw new Error(`[Customer Advance] Backing payment '${paymentId}' not found.`);
      }

      if (payment.status !== 'CLEARED') {
        throw new Error(`[Customer Advance] Backing payment is ${payment.status}; only cleared payments can fund advances.`);
      }

      if (payment.tenantId !== tenantId) {
        throw new Error(`[Tenant Isolation] Payment tenant (${payment.tenantId}) does not match advance tenant (${tenantId}).`);
      }

      // Check total committed funds against payment: cannot commit more funds than cleared payment
      const committedFunds = getCommittedFundsForPayment(state, paymentId);
      const uncommittedFunds = subtractPaisa(payment.amountPaisa, committedFunds);

      if (amountPaisa > uncommittedFunds) {
        throw new Error(
          `[Customer Advance] Requested advance amount (${amountPaisa}) exceeds remaining uncommitted payment balance (${uncommittedFunds}). Total committed: ${committedFunds}`
        );
      }

      const existingAdvance: CustomerAdvance = state.customerAdvances[tenantId] || {
        tenantId,
        unappliedBalancePaisa: 0,
        entries: [],
      };

      const newBalance = addPaisa(existingAdvance.unappliedBalancePaisa, amountPaisa);
      const newAdvance: CustomerAdvance = {
        ...existingAdvance,
        unappliedBalancePaisa: newBalance,
        entries: [
          ...existingAdvance.entries,
          {
            id: generateUniqueId('adv-ent'),
            tenantId,
            paymentId,
            type: 'DEPOSIT',
            amountPaisa,
            balanceAfterPaisa: newBalance,
            description,
            date: state.simulationSettings.currentDate,
          },
        ],
      };

      return {
        ...state,
        customerAdvances: {
          ...state.customerAdvances,
          [tenantId]: newAdvance,
        },
      };
    }

    case 'APPLY_ADVANCE_TO_INVOICE': {
      const { tenantId, invoiceId, amountPaisa, actor = 'Super Administrator' } = action.payload;
      assertSafePaisa(amountPaisa, 'advance application amountPaisa');

      if (amountPaisa <= 0) {
        throw new Error(`[Customer Advance] Advance application amount must be strictly positive: ${amountPaisa}`);
      }

      const targetInvoice = state.invoices.find((inv) => inv.id === invoiceId);
      if (!targetInvoice) {
        throw new Error(`[Customer Advance] Target invoice not found: ${invoiceId}`);
      }

      if (targetInvoice.status === 'VOIDED') {
        throw new Error(`[Customer Advance] Cannot apply advance to voided invoice: ${invoiceId}`);
      }

      // Strict Cross-Tenant Isolation
      if (targetInvoice.tenantId !== tenantId) {
        throw new Error(
          `[Tenant Isolation] Cannot apply advance credit of tenant '${tenantId}' to invoice '${invoiceId}' belonging to tenant '${targetInvoice.tenantId}'.`
        );
      }

      const advance = state.customerAdvances[tenantId];
      if (!advance || advance.unappliedBalancePaisa < amountPaisa) {
        throw new Error(
          `[Customer Advance] Insufficient unapplied advance balance (${advance?.unappliedBalancePaisa || 0}) for request: ${amountPaisa}`
        );
      }

      if (amountPaisa > targetInvoice.outstandingPaisa) {
        throw new Error(
          `[Customer Advance] Cannot apply more than invoice outstanding balance: ${targetInvoice.outstandingPaisa}`
        );
      }

      // Deduct advance balance (Asset accounts are NOT touched; cash was collected earlier)
      const newAdvanceBalance = subtractPaisa(advance.unappliedBalancePaisa, amountPaisa);
      const updatedAdvance: CustomerAdvance = {
        ...advance,
        unappliedBalancePaisa: newAdvanceBalance,
        entries: [
          ...advance.entries,
          {
            id: generateUniqueId('adv-ent'),
            tenantId,
            invoiceId,
            type: 'CONSUMPTION',
            amountPaisa,
            balanceAfterPaisa: newAdvanceBalance,
            description: `Applied advance credit to invoice ${invoiceId}`,
            date: state.simulationSettings.currentDate,
          },
        ],
      };

      // Reduce invoice outstanding
      const updatedInvoices = state.invoices.map((inv) => {
        if (inv.id === invoiceId) {
          const newPaid = addPaisa(inv.paidAmountPaisa, amountPaisa);
          const newOutstanding = subtractPaisa(inv.outstandingPaisa, amountPaisa);
          return {
            ...inv,
            paidAmountPaisa: newPaid,
            outstandingPaisa: newOutstanding,
            status: (newOutstanding === 0 ? 'PAID' : 'PARTIALLY_PAID') as Invoice['status'],
            allocations: [
              ...inv.allocations,
              {
                id: generateUniqueId('alloc'),
                paymentId: 'CUSTOMER_ADVANCE',
                invoiceId: inv.id,
                amountPaisa,
                allocatedAt: state.simulationSettings.currentDate,
                sourceType: 'CUSTOMER_ADVANCE' as const,
                tenantId,
              },
            ],
          };
        }
        return inv;
      });

      // If the advance fully settles a next-period renewal invoice, advance subscription period
      const updatedSubscriptions = state.subscriptions.map((sub) => {
        if (sub.tenantId === tenantId && (sub.status === 'GRACE' || sub.status === 'PAST_DUE' || sub.status === 'ACTIVE')) {
          const hasUnpaidInvoices = updatedInvoices.some(
            (inv) => inv.tenantId === tenantId && inv.outstandingPaisa > 0
          );

          // Check if an invoice covering the NEXT period exists and is fully settled
          const nextPeriodInvoice = updatedInvoices.find(
            (inv) =>
              inv.tenantId === tenantId &&
              (inv.purpose === 'MONTHLY_RENEWAL' || inv.purpose === 'ANNUAL_SUBSCRIPTION') &&
              !isDateBefore(inv.periodStart, sub.currentPeriodEnd) &&
              isDateBefore(sub.currentPeriodEnd, inv.periodEnd) &&
              inv.outstandingPaisa === 0
          );

          if (nextPeriodInvoice) {
            const hasScheduled = !!sub.scheduledPlanCode;
            const newPlanCode = sub.scheduledPlanCode || sub.planCode;
            const newPlanVersionId = sub.scheduledPlanVersionId || sub.planVersionId;
            const newExtraBranches =
              sub.scheduledExtraBranches !== undefined ? sub.scheduledExtraBranches : sub.extraBranches;

            const plan = (state.plans || []).find((p) => p.code === newPlanCode);
            const planVersion =
              plan?.versions.find((v) => v.id === newPlanVersionId) || plan?.currentVersion;
            const baseRate = planVersion?.monthlyPricePaisa || sub.contractMonthlyPaisa;
            const extraBranchRate = planVersion?.extraBranchMonthlyPricePaisa || 0;
            const newMonthlyRunRate = baseRate + (newExtraBranches || 0) * extraBranchRate;

            return {
              ...sub,
              status: 'ACTIVE' as const,
              planCode: newPlanCode,
              planVersionId: newPlanVersionId,
              extraBranches: newExtraBranches,
              contractMonthlyPaisa: hasScheduled ? newMonthlyRunRate : sub.contractMonthlyPaisa,
              currentPeriodStart: nextPeriodInvoice.periodStart,
              currentPeriodEnd: nextPeriodInvoice.periodEnd,
              scheduledPlanCode: undefined,
              scheduledPlanVersionId: undefined,
              scheduledExtraBranches: undefined,
              scheduledEffectiveDate: undefined,
              scheduledReason: undefined,
            };
          } else if (!hasUnpaidInvoices && (sub.status === 'GRACE' || sub.status === 'PAST_DUE')) {
            return {
              ...sub,
              status: 'ACTIVE' as const,
            };
          }
        }
        return sub;
      });

      const updatedTenants = state.tenants.map((t) => {
        const sub = updatedSubscriptions.find((s) => s.tenantId === t.id);
        if (sub && (t.contractPlanCode !== sub.planCode || t.contractMonthlyPaisa !== sub.contractMonthlyPaisa)) {
          return {
            ...t,
            contractPlanCode: sub.planCode,
            contractPlanVersionId: sub.planVersionId,
            contractMonthlyPaisa: sub.contractMonthlyPaisa,
          };
        }
        return t;
      });

      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud'),
        timestamp: new Date().toISOString(),
        actorId: 'usr-admin-01',
        actorName: actor,
        actorRole: 'SUPER_ADMIN',
        action: 'ADVANCE_APPLIED',
        entity: 'Invoice',
        entityId: invoiceId,
        details: { tenantId, amountPaisa },
        type: 'billing',
      };

      return {
        ...state,
        customerAdvances: {
          ...state.customerAdvances,
          [tenantId]: updatedAdvance,
        },
        invoices: updatedInvoices,
        subscriptions: updatedSubscriptions,
        tenants: updatedTenants,
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    // ========================================================================
    // 5. PAYMENT PROOF VERIFICATION & REJECTION
    // ========================================================================
    case 'VERIFY_PAYMENT_PROOF': {
      const { proofId, receivingAccountId, verifiedBy } = action.payload;
      const proofIndex = state.paymentProofs.findIndex((p) => p.id === proofId);
      if (proofIndex === -1) {
        throw new Error(`[Verification Desk] Payment proof not found: ${proofId}`);
      }

      const proof = state.paymentProofs[proofIndex];
      if (proof.status !== 'PENDING_VERIFICATION') {
        throw new Error(`[Verification Desk] Proof is already ${proof.status}`);
      }

      const targetAccount = state.accounts.find((a) => a.id === receivingAccountId);
      if (!targetAccount) {
        throw new Error(`[Verification Desk] Target account not found: ${receivingAccountId}`);
      }
      if (!targetAccount.isActive) {
        throw new Error(`[Verification Desk] Target account '${targetAccount.name}' is inactive.`);
      }

      // 1. Mark proof verified
      const updatedProofs = [...state.paymentProofs];
      updatedProofs[proofIndex] = {
        ...proof,
        status: 'VERIFIED',
        verifiedAt: new Date().toISOString(),
        verifiedBy,
      };

      // 2. Create cleared payment
      const newPayment: Payment = {
        id: generateUniqueId('pay'),
        receiptNumber: `REC-${Date.now().toString().slice(-6)}`,
        tenantId: proof.tenantId,
        accountId: receivingAccountId,
        amountPaisa: proof.claimedAmountPaisa,
        paymentDate: state.simulationSettings.currentDate,
        method: 'BANK_TRANSFER',
        referenceNumber: proof.referenceNumber,
        proofId: proof.id,
        status: 'CLEARED',
        isAdvanceDeposit: false,
        createdAt: new Date().toISOString(),
      };

      // 3. Update receiving account & create debit ledger entry
      const newAccountBalance = addPaisa(targetAccount.balancePaisa, proof.claimedAmountPaisa);
      const updatedAccounts = state.accounts.map((acc) =>
        acc.id === receivingAccountId ? { ...acc, balancePaisa: newAccountBalance } : acc
      );

      const ledgerEntry: AccountLedgerEntry = {
        id: generateUniqueId('ale'),
        accountId: receivingAccountId,
        type: 'DEBIT',
        amountPaisa: proof.claimedAmountPaisa,
        balanceAfterPaisa: newAccountBalance,
        referenceType: 'PAYMENT',
        referenceId: newPayment.id,
        description: `Verified deposit proof ${proof.id} for tenant ${proof.tenantId}`,
        postedAt: state.simulationSettings.currentDate,
        actor: verifiedBy,
      };
      const updatedLedgerEntries = [...state.accountLedgerEntries, ledgerEntry];

      // 4. Allocate to tenant's eligible unpaid invoices (ordered by dueDate ascending)
      const eligibleInvoices = state.invoices
        .filter(
          (inv) =>
            inv.tenantId === proof.tenantId &&
            inv.status !== 'VOIDED' &&
            inv.status !== 'DRAFT' &&
            inv.outstandingPaisa > 0
        )
        .sort((a, b) => (a.dueDate > b.dueDate ? 1 : -1));

      let remainingToAllocate = proof.claimedAmountPaisa;
      const invoiceAllocationsMap = new Map<string, number>();

      for (const inv of eligibleInvoices) {
        if (remainingToAllocate <= 0) break;
        const alloc = Math.min(remainingToAllocate, inv.outstandingPaisa);
        invoiceAllocationsMap.set(inv.id, alloc);
        remainingToAllocate = subtractPaisa(remainingToAllocate, alloc);
      }

      const updatedInvoices = state.invoices.map((inv) => {
        const allocAmount = invoiceAllocationsMap.get(inv.id);
        if (allocAmount && allocAmount > 0) {
          const newPaid = addPaisa(inv.paidAmountPaisa, allocAmount);
          const newOutstanding = subtractPaisa(inv.outstandingPaisa, allocAmount);
          return {
            ...inv,
            paidAmountPaisa: newPaid,
            outstandingPaisa: newOutstanding,
            status: (newOutstanding === 0 ? 'PAID' : 'PARTIALLY_PAID') as Invoice['status'],
            allocations: [
              ...inv.allocations,
              {
                id: generateUniqueId('alloc'),
                paymentId: newPayment.id,
                invoiceId: inv.id,
                amountPaisa: allocAmount,
                allocatedAt: state.simulationSettings.currentDate,
                sourceType: 'CLEARED_PAYMENT' as const,
                tenantId: proof.tenantId,
              },
            ],
          };
        }
        return inv;
      });

      // 5. Surplus amount becomes customer advance liability
      let updatedAdvances = state.customerAdvances;
      if (remainingToAllocate > 0) {
        const existingAdvance: CustomerAdvance = state.customerAdvances[proof.tenantId] || {
          tenantId: proof.tenantId,
          unappliedBalancePaisa: 0,
          entries: [],
        };
        const newAdvBalance = addPaisa(existingAdvance.unappliedBalancePaisa, remainingToAllocate);
        updatedAdvances = {
          ...state.customerAdvances,
          [proof.tenantId]: {
            ...existingAdvance,
            unappliedBalancePaisa: newAdvBalance,
            entries: [
              ...existingAdvance.entries,
              {
                id: generateUniqueId('adv-ent'),
                tenantId: proof.tenantId,
                paymentId: newPayment.id,
                type: 'DEPOSIT',
                amountPaisa: remainingToAllocate,
                balanceAfterPaisa: newAdvBalance,
                description: `Surplus payment proof allocation credited as customer advance`,
                date: state.simulationSettings.currentDate,
              },
            ],
          },
        };
      }

      // 6. Subscription extension logic:
      // Only extend subscription period if a renewal invoice covering the upcoming renewal period is fully settled.
      // Settling historical invoices in arrears restores ACTIVE status from GRACE/PAST_DUE,
      // but does NOT advance currentPeriodEnd into a future period that hasn't been billed or paid.
      const updatedSubscriptions = state.subscriptions.map((sub) => {
        if (sub.tenantId === proof.tenantId && (sub.status === 'GRACE' || sub.status === 'PAST_DUE' || sub.status === 'ACTIVE')) {
          // Check if there are any remaining unpaid invoices for this tenant
          const hasUnpaidInvoices = updatedInvoices.some(
            (inv) => inv.tenantId === proof.tenantId && inv.outstandingPaisa > 0
          );

          // Check if an invoice covering the NEXT period exists and is fully settled
          const nextPeriodInvoice = updatedInvoices.find(
            (inv) =>
              inv.tenantId === proof.tenantId &&
              (inv.purpose === 'MONTHLY_RENEWAL' || inv.purpose === 'ANNUAL_SUBSCRIPTION') &&
              !isDateBefore(inv.periodStart, sub.currentPeriodEnd) &&
              isDateBefore(sub.currentPeriodEnd, inv.periodEnd) &&
              inv.outstandingPaisa === 0
          );

          if (nextPeriodInvoice) {
            const hasScheduled = !!sub.scheduledPlanCode;
            const newPlanCode = sub.scheduledPlanCode || sub.planCode;
            const newPlanVersionId = sub.scheduledPlanVersionId || sub.planVersionId;
            const newExtraBranches =
              sub.scheduledExtraBranches !== undefined ? sub.scheduledExtraBranches : sub.extraBranches;

            const plan = (state.plans || []).find((p) => p.code === newPlanCode);
            const planVersion =
              plan?.versions.find((v) => v.id === newPlanVersionId) || plan?.currentVersion;
            const baseRate = planVersion?.monthlyPricePaisa || sub.contractMonthlyPaisa;
            const extraBranchRate = planVersion?.extraBranchMonthlyPricePaisa || 0;
            const newMonthlyRunRate = baseRate + (newExtraBranches || 0) * extraBranchRate;

            return {
              ...sub,
              status: 'ACTIVE' as const,
              planCode: newPlanCode,
              planVersionId: newPlanVersionId,
              extraBranches: newExtraBranches,
              contractMonthlyPaisa: hasScheduled ? newMonthlyRunRate : sub.contractMonthlyPaisa,
              currentPeriodStart: nextPeriodInvoice.periodStart,
              currentPeriodEnd: nextPeriodInvoice.periodEnd,
              scheduledPlanCode: undefined,
              scheduledPlanVersionId: undefined,
              scheduledExtraBranches: undefined,
              scheduledEffectiveDate: undefined,
              scheduledReason: undefined,
            };
          } else if (!hasUnpaidInvoices && (sub.status === 'GRACE' || sub.status === 'PAST_DUE')) {
            // Arrears cleared: restore active status without jumping period forward
            return {
              ...sub,
              status: 'ACTIVE' as const,
            };
          }
        }
        return sub;
      });

      const updatedTenants = state.tenants.map((t) => {
        const sub = updatedSubscriptions.find((s) => s.tenantId === t.id);
        let updatedTenant = { ...t };
        if (sub && (t.contractPlanCode !== sub.planCode || t.contractMonthlyPaisa !== sub.contractMonthlyPaisa)) {
          updatedTenant = {
            ...updatedTenant,
            contractPlanCode: sub.planCode,
            contractPlanVersionId: sub.planVersionId,
            contractMonthlyPaisa: sub.contractMonthlyPaisa,
          };
        }
        if (t.id === proof.tenantId && t.status === 'PAST_DUE') {
          const remainingUnpaid = updatedInvoices.some(
            (inv) => inv.tenantId === proof.tenantId && inv.outstandingPaisa > 0
          );
          if (!remainingUnpaid) {
            return { ...updatedTenant, status: 'ACTIVE' as const };
          }
        }
        return updatedTenant;
      });

      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud'),
        timestamp: new Date().toISOString(),
        actorId: 'usr-admin-01',
        actorName: verifiedBy,
        actorRole: 'SUPER_ADMIN',
        action: 'PAYMENT_PROOF_VERIFIED',
        entity: 'PaymentProof',
        entityId: proof.id,
        details: { amountPaisa: proof.claimedAmountPaisa, ref: proof.referenceNumber },
        type: 'payment',
      };

      return {
        ...state,
        paymentProofs: updatedProofs,
        payments: [newPayment, ...state.payments],
        accounts: updatedAccounts,
        accountLedgerEntries: updatedLedgerEntries,
        invoices: updatedInvoices,
        customerAdvances: updatedAdvances,
        subscriptions: updatedSubscriptions,
        tenants: updatedTenants,
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    case 'REJECT_PAYMENT_PROOF': {
      const { proofId, reason, rejectedBy } = action.payload;

      const targetProof = state.paymentProofs.find((p) => p.id === proofId);
      if (!targetProof) {
        throw new Error(`[Verification Desk] Payment proof not found: ${proofId}`);
      }

      if (targetProof.status !== 'PENDING_VERIFICATION') {
        throw new Error(`[Verification Desk] Payment proof is already ${targetProof.status}; cannot be rejected.`);
      }

      if (!reason || reason.trim().length === 0) {
        throw new Error(`[Verification Desk] Mandatory rejection reason required to reject proof.`);
      }

      const updatedProofs = state.paymentProofs.map((p) => {
        if (p.id === proofId) {
          return {
            ...p,
            status: 'REJECTED' as const,
            rejectionReason: reason.trim(),
            verifiedAt: new Date().toISOString(),
            verifiedBy: rejectedBy,
          };
        }
        return p;
      });

      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud'),
        timestamp: new Date().toISOString(),
        actorId: 'usr-admin-01',
        actorName: rejectedBy,
        actorRole: 'SUPER_ADMIN',
        action: 'PAYMENT_PROOF_REJECTED',
        entity: 'PaymentProof',
        entityId: proofId,
        details: { reason: reason.trim() },
        type: 'payment',
      };

      return {
        ...state,
        paymentProofs: updatedProofs,
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    // ========================================================================
    // 6. CREDIT NOTES & TRANSACTION REVERSALS
    // ========================================================================
    case 'APPLY_CREDIT_NOTE': {
      const { invoiceId, amountPaisa, reason, actor, targetPurpose } = action.payload;
      assertSafePaisa(amountPaisa, 'credit note amountPaisa');

      if (!reason || reason.trim().length === 0) {
        throw new Error(`[Credit Note] Mandatory reason required for issuing a credit note.`);
      }

      if (amountPaisa <= 0) {
        throw new Error(`[Credit Note] Credit note amount must be strictly positive: ${amountPaisa}`);
      }

      const targetInvoice = state.invoices.find((inv) => inv.id === invoiceId);
      if (!targetInvoice) {
        throw new Error(`[Credit Note] Target invoice not found: ${invoiceId}`);
      }

      if (targetInvoice.status === 'VOIDED') {
        throw new Error(`[Credit Note] Cannot apply credit note to voided invoice: ${invoiceId}`);
      }

      if (targetInvoice.outstandingPaisa <= 0) {
        throw new Error(
          `[Credit Note] Cannot apply credit note to fully settled invoice: ${invoiceId}. Cash refunds/advances are not supported in this batch.`
        );
      }

      if (amountPaisa > targetInvoice.outstandingPaisa) {
        throw new Error(
          `[Credit Note] Credit note amount (${amountPaisa}) cannot exceed invoice outstanding (${targetInvoice.outstandingPaisa}).`
        );
      }

      const totalCreditNotes = state.invoices.reduce((sum, i) => sum + (i.creditNotes?.length || 0), 0);
      const creditNote: CreditNote = {
        id: generateUniqueId('cn'),
        creditNoteNumber: `CN-2026-${String(totalCreditNotes + 1).padStart(4, '0')}`,
        invoiceId: targetInvoice.id,
        tenantId: targetInvoice.tenantId,
        amountPaisa,
        reason: reason.trim(),
        issuedAt: state.simulationSettings.currentDate,
        issuedBy: actor || 'Super Administrator',
        ...(targetPurpose ? { targetPurpose } : {}),
      };

      const updatedInvoices = state.invoices.map((inv) => {
        if (inv.id === invoiceId) {
          const newOutstanding = subtractPaisa(inv.outstandingPaisa, amountPaisa);
          const newTotal = subtractPaisa(inv.totalPaisa, amountPaisa);
          const newStatus: Invoice['status'] =
            newOutstanding === 0
              ? 'PAID'
              : inv.paidAmountPaisa > 0
                ? 'PARTIALLY_PAID'
                : inv.status;
          return {
            ...inv,
            totalPaisa: newTotal,
            outstandingPaisa: newOutstanding,
            status: newStatus,
            creditNotes: [...inv.creditNotes, creditNote],
            allocations: [
              ...inv.allocations,
              {
                id: generateUniqueId('alloc'),
                paymentId: creditNote.id,
                invoiceId: inv.id,
                amountPaisa,
                allocatedAt: state.simulationSettings.currentDate,
                sourceType: 'CREDIT_NOTE' as const,
                tenantId: inv.tenantId,
              },
            ],
          };
        }
        return inv;
      });

      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud'),
        timestamp: new Date().toISOString(),
        actorId: 'usr-admin-01',
        actorName: actor,
        actorRole: 'SUPER_ADMIN',
        action: 'CREDIT_NOTE_APPLIED',
        entity: 'CreditNote',
        entityId: creditNote.id,
        details: { invoiceId, amountPaisa, reason },
        type: 'billing',
      };

      return {
        ...state,
        invoices: updatedInvoices,
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    case 'RECORD_REFUND': {
      const {
        tenantId: explicitTenantId,
        accountId,
        amountPaisa,
        reason,
        actor = 'Super Administrator',
        refundType,
        paymentId,
        invoiceId,
        date,
      } = action.payload;

      assertSafePaisa(amountPaisa, 'refund amountPaisa');

      if (amountPaisa <= 0) {
        throw new Error(`[Refund] Refund amount must be strictly positive: ${amountPaisa}`);
      }

      if (!reason || reason.trim().length < 5) {
        throw new Error(`[Refund] Mandatory justification reason (minimum 5 characters) required.`);
      }

      const derivedTenantId =
        explicitTenantId ||
        (invoiceId ? state.invoices.find((i) => i.id === invoiceId)?.tenantId : undefined) ||
        (paymentId ? state.payments.find((p) => p.id === paymentId)?.tenantId : undefined);

      if (!derivedTenantId) {
        throw new Error(`[Refund] Could not determine tenantId for refund.`);
      }
      const tenantId = derivedTenantId;

      const tenant = state.tenants.find((t) => t.id === tenantId);
      if (!tenant) {
        throw new Error(`[Refund] Tenant '${tenantId}' not found.`);
      }

      const accountIndex = state.accounts.findIndex((a) => a.id === accountId);
      if (accountIndex === -1) {
        throw new Error(`[Refund] Payment account '${accountId}' not found.`);
      }

      const account = state.accounts[accountIndex];
      if (!account.isActive) {
        throw new Error(`[Refund] Payment account '${account.name}' is inactive and cannot disburse refunds.`);
      }

      if (account.balancePaisa < amountPaisa) {
        throw new Error(
          `[Refund] Insufficient funds in account '${account.name}'. Available: ${account.balancePaisa} paisa, Requested: ${amountPaisa} paisa.`
        );
      }

      const refundDate = date || state.simulationSettings.currentDate;
      const totalRefunds = state.refunds?.length || 0;
      const refundNumber = `REF-2026-${String(totalRefunds + 1).padStart(4, '0')}`;

      const refundRecord: RefundRecord = {
        id: generateUniqueId('ref'),
        refundNumber,
        tenantId,
        accountId,
        amountPaisa,
        reason: reason.trim(),
        refundDate,
        actor: actor.trim() || 'Super Administrator',
        refundType,
        paymentId,
        invoiceId,
        createdAt: new Date().toISOString(),
      };

      // 1. Account & Ledger updates (CREDIT movement)
      const newAccountBalance = subtractPaisa(account.balancePaisa, amountPaisa);
      const updatedAccounts = [...state.accounts];
      updatedAccounts[accountIndex] = {
        ...account,
        balancePaisa: newAccountBalance,
      };

      const ledgerEntry: AccountLedgerEntry = {
        id: generateUniqueId('ale'),
        accountId: account.id,
        type: 'CREDIT',
        amountPaisa,
        balanceAfterPaisa: newAccountBalance,
        referenceType: 'REFUND',
        referenceId: refundRecord.id,
        description: `Refund ${refundNumber}: ${reason.trim()}`,
        postedAt: refundDate,
        actor: actor.trim() || 'Super Administrator',
      };
      const updatedLedgerEntries = [...state.accountLedgerEntries, ledgerEntry];

      let updatedInvoices = [...state.invoices];
      let updatedPayments = [...state.payments];
      let updatedCustomerAdvances = { ...state.customerAdvances };

      // 2. Handle INVOICE_REFUND
      if (refundType === 'INVOICE_REFUND' || invoiceId) {
        const invIndex = updatedInvoices.findIndex((i) => i.id === invoiceId);
        if (invIndex === -1) {
          throw new Error(`[Refund] Target invoice '${invoiceId}' not found.`);
        }
        const inv = updatedInvoices[invIndex];
        if (inv.status === 'VOIDED') {
          throw new Error(`[Refund] Cannot issue refund on voided invoice: ${inv.id}`);
        }
        if (inv.paidAmountPaisa <= 0) {
          throw new Error(
            `[Refund] Cannot issue cash refund: Invoice '${inv.invoiceNumber}' has zero cash payments. Non-cash credit notes cannot be refunded in cash.`
          );
        }
        if (amountPaisa > inv.paidAmountPaisa) {
          throw new Error(
            `[Refund] Refund amount (${amountPaisa}) cannot exceed remaining cash paid on invoice (${inv.paidAmountPaisa}).`
          );
        }

        const newPaid = subtractPaisa(inv.paidAmountPaisa, amountPaisa);
        const newOutstanding = addPaisa(inv.outstandingPaisa, amountPaisa);
        const isOverdue = inv.dueDate < refundDate;
        const newStatus: Invoice['status'] =
          newPaid === 0
            ? (isOverdue ? 'OVERDUE' : 'ISSUED')
            : (isOverdue ? 'OVERDUE' : 'PARTIALLY_PAID');

        updatedInvoices[invIndex] = {
          ...inv,
          paidAmountPaisa: newPaid,
          outstandingPaisa: newOutstanding,
          status: newStatus,
          refunds: [...(inv.refunds || []), refundRecord],
        };

        // If a specific payment was associated with this invoice refund, update payment's refundedAmount
        if (paymentId) {
          const pIndex = updatedPayments.findIndex((p) => p.id === paymentId);
          if (pIndex !== -1) {
            const p = updatedPayments[pIndex];
            const pRefunded = addPaisa(p.refundedAmountPaisa || 0, amountPaisa);
            updatedPayments[pIndex] = {
              ...p,
              refundedAmountPaisa: pRefunded,
              status: pRefunded === p.amountPaisa ? 'REVERSED' : p.status,
              refunds: [...(p.refunds || []), refundRecord],
            };
          }
        }
      }

      // 3. Handle PAYMENT_REFUND
      else if (refundType === 'PAYMENT_REFUND') {
        if (!paymentId) {
          throw new Error(`[Refund] Missing paymentId for PAYMENT_REFUND.`);
        }
        const pIndex = updatedPayments.findIndex((p) => p.id === paymentId);
        if (pIndex === -1) {
          throw new Error(`[Refund] Target payment '${paymentId}' not found.`);
        }
        const payment = updatedPayments[pIndex];
        if (payment.status !== 'CLEARED') {
          throw new Error(
            `[Refund] Only CLEARED payments can be refunded. Current status: ${payment.status}`
          );
        }

        const currentRefunded = payment.refundedAmountPaisa || 0;
        const remainingRefundable = subtractPaisa(payment.amountPaisa, currentRefunded);
        if (amountPaisa > remainingRefundable) {
          throw new Error(
            `[Refund] Refund amount (${amountPaisa}) exceeds remaining refundable payment balance (${remainingRefundable}).`
          );
        }

        const newRefunded = addPaisa(currentRefunded, amountPaisa);
        const newPaymentStatus: PaymentStatus =
          newRefunded === payment.amountPaisa ? 'REVERSED' : payment.status;

        updatedPayments[pIndex] = {
          ...payment,
          refundedAmountPaisa: newRefunded,
          status: newPaymentStatus,
          refunds: [...(payment.refunds || []), refundRecord],
        };

        // If this payment was allocated to invoices, unwind that amount from invoice paid amounts
        let remainingToUnwind = amountPaisa;
        updatedInvoices = updatedInvoices.map((inv) => {
          if (remainingToUnwind <= 0) return inv;
          const matchingAllocs = inv.allocations.filter((a) => a.paymentId === paymentId);
          if (matchingAllocs.length === 0) return inv;

          const allocSum = matchingAllocs.reduce((s, a) => addPaisa(s, a.amountPaisa), 0);
          const toUnwind = Math.min(allocSum, remainingToUnwind);
          remainingToUnwind = subtractPaisa(remainingToUnwind, toUnwind);

          const newPaid = Math.max(0, subtractPaisa(inv.paidAmountPaisa, toUnwind));
          const newOutstanding = addPaisa(inv.outstandingPaisa, toUnwind);
          const isOverdue = inv.dueDate < refundDate;
          const newStatus: Invoice['status'] =
            newPaid === 0
              ? (isOverdue ? 'OVERDUE' : 'ISSUED')
              : (isOverdue ? 'OVERDUE' : 'PARTIALLY_PAID');

          return {
            ...inv,
            paidAmountPaisa: newPaid,
            outstandingPaisa: newOutstanding,
            status: newStatus,
            refunds: [...(inv.refunds || []), refundRecord],
          };
        });

        // If this payment funded an advance deposit, also unwind from customer advance
        const tenantAdv = updatedCustomerAdvances[tenantId];
        if (tenantAdv && (payment.isAdvanceDeposit || remainingToUnwind > 0)) {
          const depositEntry = tenantAdv.entries.find(
            (e) => e.paymentId === paymentId && e.type === 'DEPOSIT'
          );
          if (depositEntry) {
            const advToUnwind = Math.min(tenantAdv.unappliedBalancePaisa, amountPaisa);
            const newAdvBalance = subtractPaisa(tenantAdv.unappliedBalancePaisa, advToUnwind);
            updatedCustomerAdvances[tenantId] = {
              ...tenantAdv,
              unappliedBalancePaisa: newAdvBalance,
              entries: [
                ...tenantAdv.entries,
                {
                  id: generateUniqueId('adv-ent'),
                  tenantId,
                  paymentId,
                  type: 'CONSUMPTION',
                  amountPaisa: advToUnwind,
                  balanceAfterPaisa: newAdvBalance,
                  description: `Refund ${refundNumber} against advance deposit: ${reason.trim()}`,
                  date: refundDate,
                },
              ],
            };
          }
        }
      }

      // 4. Handle ADVANCE_REFUND
      else if (refundType === 'ADVANCE_REFUND') {
        const tenantAdv = updatedCustomerAdvances[tenantId];
        if (!tenantAdv || tenantAdv.unappliedBalancePaisa < amountPaisa) {
          const available = tenantAdv ? tenantAdv.unappliedBalancePaisa : 0;
          throw new Error(
            `[Refund] Insufficient unapplied customer advance balance to refund. Available: ${available} paisa, Requested: ${amountPaisa} paisa.`
          );
        }

        const newAdvBalance = subtractPaisa(tenantAdv.unappliedBalancePaisa, amountPaisa);
        updatedCustomerAdvances[tenantId] = {
          ...tenantAdv,
          unappliedBalancePaisa: newAdvBalance,
          entries: [
            ...tenantAdv.entries,
            {
              id: generateUniqueId('adv-ent'),
              tenantId,
              paymentId,
              type: 'CONSUMPTION',
              amountPaisa,
              balanceAfterPaisa: newAdvBalance,
              description: `Cash withdrawal / refund of customer advance (${refundNumber}): ${reason.trim()}`,
              date: refundDate,
            },
          ],
        };
      }

      // 5. Emit Audit Event
      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud'),
        timestamp: new Date().toISOString(),
        actorId: 'usr-admin-01',
        actorName: actor,
        actorRole: 'SUPER_ADMIN',
        action: 'REFUND_RECORDED',
        entity: 'Refund',
        entityId: refundRecord.id,
        details: {
          refundNumber,
          amountPaisa,
          accountId,
          reason,
          refundType,
          paymentId,
          invoiceId,
        },
        type: 'billing',
      };

      return {
        ...state,
        accounts: updatedAccounts,
        accountLedgerEntries: updatedLedgerEntries,
        invoices: updatedInvoices,
        payments: updatedPayments,
        customerAdvances: updatedCustomerAdvances,
        refunds: [...(state.refunds || []), refundRecord],
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    case 'REVERSE_TRANSACTION': {
      const { paymentId, reason, actor } = action.payload;
      const paymentIndex = state.payments.findIndex((p) => p.id === paymentId);
      if (paymentIndex === -1) {
        throw new Error(`[Transaction Reversal] Payment not found: ${paymentId}`);
      }

      const payment = state.payments[paymentIndex];
      if (payment.status === 'REVERSED') {
        throw new Error(`[Transaction Reversal] Payment '${paymentId}' has already been reversed.`);
      }

      if (payment.status !== 'CLEARED') {
        throw new Error(`[Transaction Reversal] Only CLEARED payments can be reversed. Current status: ${payment.status}`);
      }

      // Deduct from account balance & create credit ledger entry
      const accountIndex = state.accounts.findIndex((a) => a.id === payment.accountId);
      if (accountIndex === -1) {
        throw new Error(`[Transaction Reversal] Payment account '${payment.accountId}' not found.`);
      }

      const acc = state.accounts[accountIndex];
      if (acc.balancePaisa < payment.amountPaisa) {
        throw new Error(`[Transaction Reversal] Account '${acc.name}' has insufficient balance to reverse payment.`);
      }

      const newAccountBalance = subtractPaisa(acc.balancePaisa, payment.amountPaisa);
      const updatedAccounts = [...state.accounts];
      updatedAccounts[accountIndex] = {
        ...acc,
        balancePaisa: newAccountBalance,
      };

      const ledgerEntry: AccountLedgerEntry = {
        id: generateUniqueId('ale'),
        accountId: acc.id,
        type: 'CREDIT',
        amountPaisa: payment.amountPaisa,
        balanceAfterPaisa: newAccountBalance,
        referenceType: 'REVERSAL',
        referenceId: payment.id,
        description: `Reversal of payment ${payment.receiptNumber}: ${reason}`,
        postedAt: state.simulationSettings.currentDate,
        actor,
      };
      const updatedLedgerEntries = [...state.accountLedgerEntries, ledgerEntry];

      // Mark payment reversed
      const updatedPayments = [...state.payments];
      updatedPayments[paymentIndex] = {
        ...payment,
        status: 'REVERSED',
        reversedAt: new Date().toISOString(),
        reversalReason: reason,
        reversedBy: actor,
      };

      // Track how much advance was restored by reversing advance-sourced allocations directly in step 1
      let advanceRestoredFromPaymentAllocs = 0;

      // Reverse invoice allocations associated with this payment
      let updatedInvoices = state.invoices.map((inv) => {
        const matchingAllocs = inv.allocations.filter((a) => a.paymentId === paymentId);
        if (matchingAllocs.length > 0) {
          const reversedAllocPaisa = matchingAllocs.reduce((sum, a) => addPaisa(sum, a.amountPaisa), 0);
          const advanceAllocs = matchingAllocs.filter((a) => a.sourceType === 'CUSTOMER_ADVANCE');
          const advanceRestored = advanceAllocs.reduce((sum, a) => addPaisa(sum, a.amountPaisa), 0);
          advanceRestoredFromPaymentAllocs = addPaisa(advanceRestoredFromPaymentAllocs, advanceRestored);

          const newPaid = subtractPaisa(inv.paidAmountPaisa, reversedAllocPaisa);
          const newOutstanding = addPaisa(inv.outstandingPaisa, reversedAllocPaisa);
          return {
            ...inv,
            paidAmountPaisa: newPaid,
            outstandingPaisa: newOutstanding,
            status: (newPaid === 0 ? 'ISSUED' : 'PARTIALLY_PAID') as Invoice['status'],
            allocations: inv.allocations.filter((a) => a.paymentId !== paymentId),
          };
        }
        return inv;
      });

      // If this payment funded an advance deposit, safely reverse the advance balance
      let updatedAdvances = state.customerAdvances;
      const tenantAdv = state.customerAdvances[payment.tenantId];
      const isAdvanceDeposit =
        payment.isAdvanceDeposit ||
        (tenantAdv && tenantAdv.entries.some((e) => e.paymentId === paymentId && e.type === 'DEPOSIT'));

      if (isAdvanceDeposit && tenantAdv) {
        const depositEntry = tenantAdv.entries.find((e) => e.paymentId === paymentId && e.type === 'DEPOSIT');
        const depositAmount = depositEntry ? depositEntry.amountPaisa : payment.amountPaisa;

        let availableAdvance = addPaisa(tenantAdv.unappliedBalancePaisa, advanceRestoredFromPaymentAllocs);

        // If available advance is less than depositAmount, advance was consumed downstream by invoices!
        if (availableAdvance < depositAmount) {
          const deficit = subtractPaisa(depositAmount, availableAdvance);
          let unwound = 0;

          updatedInvoices = updatedInvoices.map((inv) => {
            if (inv.tenantId !== payment.tenantId || unwound >= deficit) {
              return inv;
            }
            const advAllocs = inv.allocations.filter((a) => a.sourceType === 'CUSTOMER_ADVANCE');
            if (advAllocs.length === 0) return inv;

            let invUnwound = 0;
            const keptAllocs: typeof inv.allocations = [];
            for (const alloc of inv.allocations) {
              if (alloc.sourceType === 'CUSTOMER_ADVANCE' && unwound + invUnwound < deficit) {
                const needed = deficit - (unwound + invUnwound);
                const toUnwind = Math.min(alloc.amountPaisa, needed);
                invUnwound = addPaisa(invUnwound, toUnwind);
                if (toUnwind < alloc.amountPaisa) {
                  keptAllocs.push({ ...alloc, amountPaisa: subtractPaisa(alloc.amountPaisa, toUnwind) });
                }
              } else {
                keptAllocs.push(alloc);
              }
            }

            unwound = addPaisa(unwound, invUnwound);
            const newPaid = subtractPaisa(inv.paidAmountPaisa, invUnwound);
            const newOutstanding = addPaisa(inv.outstandingPaisa, invUnwound);
            return {
              ...inv,
              paidAmountPaisa: newPaid,
              outstandingPaisa: newOutstanding,
              status: (newPaid === 0 ? 'ISSUED' : 'PARTIALLY_PAID') as Invoice['status'],
              allocations: keptAllocs,
            };
          });

          if (unwound < deficit) {
            throw new Error(
              `[Transaction Reversal] Cannot reverse advance payment: unable to unwind downstream consumed advance of ${deficit} paisa.`
            );
          }
          availableAdvance = addPaisa(availableAdvance, unwound);
        }

        const newAdvBalance = subtractPaisa(availableAdvance, depositAmount);
        updatedAdvances = {
          ...state.customerAdvances,
          [payment.tenantId]: {
            ...tenantAdv,
            unappliedBalancePaisa: newAdvBalance,
            entries: [
              ...tenantAdv.entries,
              {
                id: generateUniqueId('adv-ent'),
                tenantId: payment.tenantId,
                paymentId: payment.id,
                type: 'CONSUMPTION',
                amountPaisa: depositAmount,
                balanceAfterPaisa: newAdvBalance,
                description: `Reversal of advance deposit payment ${payment.id}: ${reason}`,
                date: state.simulationSettings.currentDate,
              },
            ],
          },
        };
      }

      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud'),
        timestamp: new Date().toISOString(),
        actorId: 'usr-admin-01',
        actorName: actor,
        actorRole: 'SUPER_ADMIN',
        action: 'PAYMENT_REVERSED',
        entity: 'Payment',
        entityId: paymentId,
        details: { reason, amountPaisa: payment.amountPaisa },
        type: 'payment',
      };

      return {
        ...state,
        payments: updatedPayments,
        accounts: updatedAccounts,
        accountLedgerEntries: updatedLedgerEntries,
        invoices: updatedInvoices,
        customerAdvances: updatedAdvances,
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    // ========================================================================
    // 7. EXPENSES & INTERNAL TRANSFERS
    // ========================================================================
    case 'RECORD_EXPENSE': {
      const { expense } = action.payload;
      assertSafePaisa(expense.amountPaisa, 'expense amountPaisa');

      if (expense.amountPaisa <= 0) {
        throw new Error(`[Company Expenses] Expense amount must be strictly positive: ${expense.amountPaisa}`);
      }

      if (state.expenses.some((e) => e.id === expense.id)) {
        throw new Error(`[Company Expenses] Expense with ID '${expense.id}' already exists.`);
      }

      const accountIndex = state.accounts.findIndex((a) => a.id === expense.accountId);
      if (accountIndex === -1) {
        throw new Error(`[Company Expenses] Account not found: ${expense.accountId}`);
      }

      const acc = state.accounts[accountIndex];
      if (acc.balancePaisa < expense.amountPaisa) {
        throw new Error(`[Company Expenses] Account '${acc.name}' has insufficient balance (${acc.balancePaisa}) for expense (${expense.amountPaisa})`);
      }

      const newBalancePaisa = subtractPaisa(acc.balancePaisa, expense.amountPaisa);
      const updatedAccounts = [...state.accounts];
      updatedAccounts[accountIndex] = {
        ...acc,
        balancePaisa: newBalancePaisa,
      };

      const ledgerEntry: AccountLedgerEntry = {
        id: generateUniqueId('ale'),
        accountId: acc.id,
        type: 'CREDIT',
        amountPaisa: expense.amountPaisa,
        balanceAfterPaisa: newBalancePaisa,
        referenceType: 'EXPENSE',
        referenceId: expense.id,
        description: `Expense to ${expense.payee || expense.vendor}: ${expense.description}`,
        postedAt: expense.expenseDate || state.simulationSettings.currentDate,
        actor: 'Super Administrator',
      };

      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud'),
        timestamp: new Date().toISOString(),
        actorId: 'usr-admin-01',
        actorName: 'Super Administrator',
        actorRole: 'SUPER_ADMIN',
        action: 'EXPENSE_RECORDED',
        entity: 'CompanyExpense',
        entityId: expense.id,
        details: { vendor: expense.payee || expense.vendor, amountPaisa: expense.amountPaisa, category: expense.category },
        type: 'account',
      };

      const enrichedExpense: CompanyExpense = {
        ...expense,
        payee: expense.payee || expense.vendor || 'Vendor',
        vendor: expense.vendor || expense.payee || 'Vendor',
        status: expense.status || 'PAID',
        paidAmountPaisa: expense.paidAmountPaisa !== undefined ? expense.paidAmountPaisa : expense.amountPaisa,
      };

      return {
        ...state,
        expenses: [enrichedExpense, ...state.expenses],
        accounts: updatedAccounts,
        accountLedgerEntries: [...state.accountLedgerEntries, ledgerEntry],
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    case 'CREATE_EXPENSE': {
      const {
        category,
        payee,
        amountPaisa,
        description,
        expenseDate,
        dueDate,
        referenceNumber,
        status,
        accountId,
        actor,
      } = action.payload;

      assertSafePaisa(amountPaisa, 'create expense amountPaisa');
      if (amountPaisa <= 0) {
        throw new Error(`[Company Expenses] Expense amount must be strictly positive: ${amountPaisa}`);
      }
      if (!payee || payee.trim().length === 0) {
        throw new Error(`[Company Expenses] Payee is required.`);
      }
      if (!description || description.trim().length < 3) {
        throw new Error(`[Company Expenses] Description must be at least 3 characters long.`);
      }

      const newExpenseId = generateUniqueId('exp');
      const year = (expenseDate || state.simulationSettings.currentDate).substring(0, 4) || '2026';

      const prefix = `EXP-${year}-`;
      const existingSeqNums = state.expenses
        .map((e) => e.expenseNumber)
        .filter((num): num is string => !!num && num.startsWith(prefix))
        .map((num) => {
          const parsed = parseInt(num.replace(prefix, ''), 10);
          return isNaN(parsed) ? 0 : parsed;
        });
      const nextSeq = existingSeqNums.length > 0 ? Math.max(...existingSeqNums) + 1 : state.expenses.length + 1;
      const expenseNumber = `${prefix}${String(nextSeq).padStart(4, '0')}`;

      let updatedAccounts = [...state.accounts];
      const newLedgerEntries: AccountLedgerEntry[] = [];
      const paymentRecords: ExpensePaymentRecord[] = [];
      let finalStatus: ExpenseStatus = status;
      let paidAmountPaisa = 0;
      let effectivePaidAt: string | undefined;
      let effectivePaidBy: string | undefined;

      if (status === 'PAID') {
        if (!accountId) {
          throw new Error(`[Company Expenses] Paying account is required for immediate cash disbursement.`);
        }
        const accIdx = state.accounts.findIndex((a) => a.id === accountId);
        if (accIdx === -1) {
          throw new Error(`[Company Expenses] Account not found: ${accountId}`);
        }
        const acc = state.accounts[accIdx];
        if (!acc.isActive) {
          throw new Error(`[Company Expenses] Account '${acc.name}' is inactive and cannot disburse funds.`);
        }
        if (acc.balancePaisa < amountPaisa) {
          throw new Error(`[Company Expenses] Account '${acc.name}' has insufficient balance (${acc.balancePaisa} paisa) for expense payment (${amountPaisa} paisa).`);
        }

        const newBalance = subtractPaisa(acc.balancePaisa, amountPaisa);
        updatedAccounts[accIdx] = {
          ...acc,
          balancePaisa: newBalance,
        };

        const ledgerEntry: AccountLedgerEntry = {
          id: generateUniqueId('ale'),
          accountId: acc.id,
          type: 'CREDIT',
          amountPaisa,
          balanceAfterPaisa: newBalance,
          referenceType: 'EXPENSE',
          referenceId: newExpenseId,
          description: `Expense Payment (${expenseNumber}) to ${payee.trim()}: ${description.trim()}`,
          postedAt: expenseDate || state.simulationSettings.currentDate,
          actor: actor || 'Super Administrator',
        };
        newLedgerEntries.push(ledgerEntry);

        const paymentRec: ExpensePaymentRecord = {
          id: generateUniqueId('epay'),
          expenseId: newExpenseId,
          accountId: acc.id,
          amountPaisa,
          paidAt: expenseDate || state.simulationSettings.currentDate,
          referenceNumber: referenceNumber || '',
          paymentMethod: acc.type,
          actor: actor || 'Super Administrator',
        };
        paymentRecords.push(paymentRec);

        paidAmountPaisa = amountPaisa;
        effectivePaidAt = expenseDate || state.simulationSettings.currentDate;
        effectivePaidBy = actor || 'Super Administrator';
      }

      const newExpense: CompanyExpense = {
        id: newExpenseId,
        expenseNumber,
        category,
        accountId: accountId || undefined,
        amountPaisa,
        paidAmountPaisa,
        vendor: payee.trim(),
        payee: payee.trim(),
        description: description.trim(),
        expenseDate: expenseDate || state.simulationSettings.currentDate,
        dueDate: dueDate || undefined,
        referenceNumber: referenceNumber?.trim() || undefined,
        status: finalStatus,
        actor: actor || 'Super Administrator',
        approvedAt: status === 'PAID' || status === 'APPROVED' ? (expenseDate || state.simulationSettings.currentDate) : undefined,
        approvedBy: status === 'PAID' || status === 'APPROVED' ? (actor || 'Super Administrator') : undefined,
        paidAt: effectivePaidAt,
        paidBy: effectivePaidBy,
        payments: paymentRecords,
      };

      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud'),
        timestamp: new Date().toISOString(),
        actorId: 'usr-admin-01',
        actorName: actor || 'Super Administrator',
        actorRole: 'SUPER_ADMIN',
        action: status === 'PAID' ? 'EXPENSE_RECORDED_AND_PAID' : (status === 'APPROVED' ? 'EXPENSE_RECORDED_APPROVED' : 'EXPENSE_DRAFT_CREATED'),
        entity: 'CompanyExpense',
        entityId: newExpenseId,
        details: {
          expenseNumber,
          payee: payee.trim(),
          amountPaisa,
          category,
          status: finalStatus,
          accountId,
        },
        type: 'account',
      };

      return {
        ...state,
        expenses: [newExpense, ...state.expenses],
        accounts: updatedAccounts,
        accountLedgerEntries: [...state.accountLedgerEntries, ...newLedgerEntries],
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    case 'UPDATE_EXPENSE_DRAFT': {
      const { expenseId, category, payee, amountPaisa, description, expenseDate, dueDate, referenceNumber, actor } = action.payload;

      const expenseIndex = state.expenses.findIndex((e) => e.id === expenseId);
      if (expenseIndex === -1) {
        throw new Error(`[Company Expenses] Expense not found: ${expenseId}`);
      }

      const existing = state.expenses[expenseIndex];
      if (existing.status === 'PAID') {
        throw new Error(`[Company Expenses] Cannot directly edit paid expense '${existing.expenseNumber || existing.id}'. Use reverse workflow.`);
      }
      if (existing.status === 'REVERSED') {
        throw new Error(`[Company Expenses] Cannot edit reversed expense '${existing.expenseNumber || existing.id}'.`);
      }

      if (amountPaisa !== undefined) {
        assertSafePaisa(amountPaisa, 'updated expense amountPaisa');
        if (amountPaisa <= 0) {
          throw new Error(`[Company Expenses] Expense amount must be strictly positive: ${amountPaisa}`);
        }
        if (existing.status === 'PARTIALLY_PAID' && amountPaisa < (existing.paidAmountPaisa || 0)) {
          throw new Error(`[Company Expenses] New amount cannot be less than already disbursed amount (${existing.paidAmountPaisa} paisa).`);
        }
      }

      const updatedExpense: CompanyExpense = {
        ...existing,
        category: category || existing.category,
        payee: payee ? payee.trim() : existing.payee,
        vendor: payee ? payee.trim() : existing.vendor,
        amountPaisa: amountPaisa !== undefined ? amountPaisa : existing.amountPaisa,
        description: description ? description.trim() : existing.description,
        expenseDate: expenseDate || existing.expenseDate,
        dueDate: dueDate !== undefined ? dueDate : existing.dueDate,
        referenceNumber: referenceNumber !== undefined ? referenceNumber.trim() : existing.referenceNumber,
      };

      const updatedExpenses = [...state.expenses];
      updatedExpenses[expenseIndex] = updatedExpense;

      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud'),
        timestamp: new Date().toISOString(),
        actorId: 'usr-admin-01',
        actorName: actor || 'Super Administrator',
        actorRole: 'SUPER_ADMIN',
        action: 'EXPENSE_UPDATED',
        entity: 'CompanyExpense',
        entityId: expenseId,
        details: {
          expenseNumber: existing.expenseNumber,
          changes: { category, payee, amountPaisa, description },
        },
        type: 'account',
      };

      return {
        ...state,
        expenses: updatedExpenses,
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    case 'APPROVE_EXPENSE': {
      const { expenseId, actor } = action.payload;
      const expenseIndex = state.expenses.findIndex((e) => e.id === expenseId);
      if (expenseIndex === -1) {
        throw new Error(`[Company Expenses] Expense not found: ${expenseId}`);
      }
      const existing = state.expenses[expenseIndex];
      if (existing.status !== 'DRAFT') {
        throw new Error(`[Company Expenses] Only DRAFT expenses can be approved. Current status: ${existing.status}`);
      }

      const updatedExpense: CompanyExpense = {
        ...existing,
        status: 'APPROVED',
        approvedAt: state.simulationSettings.currentDate,
        approvedBy: actor || 'Super Administrator',
      };

      const updatedExpenses = [...state.expenses];
      updatedExpenses[expenseIndex] = updatedExpense;

      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud'),
        timestamp: new Date().toISOString(),
        actorId: 'usr-admin-01',
        actorName: actor || 'Super Administrator',
        actorRole: 'SUPER_ADMIN',
        action: 'EXPENSE_APPROVED',
        entity: 'CompanyExpense',
        entityId: expenseId,
        details: {
          expenseNumber: existing.expenseNumber,
          payee: existing.payee || existing.vendor,
          amountPaisa: existing.amountPaisa,
        },
        type: 'account',
      };

      return {
        ...state,
        expenses: updatedExpenses,
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    case 'PAY_EXPENSE': {
      const { expenseId, accountId, amountPaisa, paymentDate, referenceNumber, actor } = action.payload;

      assertSafePaisa(amountPaisa, 'pay expense amountPaisa');
      if (amountPaisa <= 0) {
        throw new Error(`[Company Expenses] Payment amount must be strictly positive: ${amountPaisa}`);
      }

      const expenseIndex = state.expenses.findIndex((e) => e.id === expenseId);
      if (expenseIndex === -1) {
        throw new Error(`[Company Expenses] Expense not found: ${expenseId}`);
      }
      const existing = state.expenses[expenseIndex];

      if (existing.status !== 'APPROVED' && existing.status !== 'PARTIALLY_PAID') {
        throw new Error(`[Company Expenses] Cannot disburse payment for expense with status '${existing.status}'.`);
      }

      const currentPaid = existing.paidAmountPaisa || 0;
      const remainingDue = Math.max(0, subtractPaisa(existing.amountPaisa, currentPaid));
      if (amountPaisa > remainingDue) {
        throw new Error(`[Company Expenses] Payment amount (${amountPaisa} paisa) exceeds remaining balance due (${remainingDue} paisa).`);
      }

      const accIdx = state.accounts.findIndex((a) => a.id === accountId);
      if (accIdx === -1) {
        throw new Error(`[Company Expenses] Account not found: ${accountId}`);
      }
      const acc = state.accounts[accIdx];
      if (!acc.isActive) {
        throw new Error(`[Company Expenses] Account '${acc.name}' is inactive and cannot disburse funds.`);
      }
      if (acc.balancePaisa < amountPaisa) {
        throw new Error(`[Company Expenses] Account '${acc.name}' has insufficient balance (${acc.balancePaisa} paisa) for payment (${amountPaisa} paisa).`);
      }

      const newBalance = subtractPaisa(acc.balancePaisa, amountPaisa);
      const updatedAccounts = [...state.accounts];
      updatedAccounts[accIdx] = {
        ...acc,
        balancePaisa: newBalance,
      };

      const ledgerEntry: AccountLedgerEntry = {
        id: generateUniqueId('ale'),
        accountId: acc.id,
        type: 'CREDIT',
        amountPaisa,
        balanceAfterPaisa: newBalance,
        referenceType: 'EXPENSE',
        referenceId: existing.id,
        description: `Payment for ${existing.expenseNumber || existing.id} to ${existing.payee || existing.vendor}: ${referenceNumber || existing.description}`,
        postedAt: paymentDate || state.simulationSettings.currentDate,
        actor: actor || 'Super Administrator',
      };

      const paymentRec: ExpensePaymentRecord = {
        id: generateUniqueId('epay'),
        expenseId: existing.id,
        accountId: acc.id,
        amountPaisa,
        paidAt: paymentDate || state.simulationSettings.currentDate,
        referenceNumber: referenceNumber || '',
        paymentMethod: acc.type,
        actor: actor || 'Super Administrator',
      };

      const newPaidPaisa = addPaisa(currentPaid, amountPaisa);
      const newStatus: ExpenseStatus = newPaidPaisa >= existing.amountPaisa ? 'PAID' : 'PARTIALLY_PAID';

      const updatedExpense: CompanyExpense = {
        ...existing,
        accountId: acc.id,
        paidAmountPaisa: newPaidPaisa,
        status: newStatus,
        paidAt: paymentDate || state.simulationSettings.currentDate,
        paidBy: actor || 'Super Administrator',
        payments: [...(existing.payments || []), paymentRec],
      };

      const updatedExpenses = [...state.expenses];
      updatedExpenses[expenseIndex] = updatedExpense;

      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud'),
        timestamp: new Date().toISOString(),
        actorId: 'usr-admin-01',
        actorName: actor || 'Super Administrator',
        actorRole: 'SUPER_ADMIN',
        action: 'EXPENSE_PAID',
        entity: 'CompanyExpense',
        entityId: existing.id,
        details: {
          expenseNumber: existing.expenseNumber,
          accountId: acc.id,
          amountPaisa,
          newPaidPaisa,
          status: newStatus,
        },
        type: 'account',
      };

      return {
        ...state,
        expenses: updatedExpenses,
        accounts: updatedAccounts,
        accountLedgerEntries: [...state.accountLedgerEntries, ledgerEntry],
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    case 'REVERSE_EXPENSE': {
      const { expenseId, reason, actor, recoveryReceived, recoveryAccountId, recoveryReference } = action.payload;
      if (!reason || reason.trim().length < 5) {
        throw new Error(`[Company Expenses] Reversal reason must be at least 5 characters long.`);
      }

      const expenseIndex = state.expenses.findIndex((e) => e.id === expenseId);
      if (expenseIndex === -1) {
        throw new Error(`[Company Expenses] Expense not found: ${expenseId}`);
      }
      const existing = state.expenses[expenseIndex];

      if (existing.status === 'REVERSED') {
        throw new Error(`[Company Expenses] Expense '${existing.expenseNumber || existing.id}' is already reversed.`);
      }

      let updatedAccounts = [...state.accounts];
      const newLedgerEntries: AccountLedgerEntry[] = [];
      const currentDate = state.simulationSettings.currentDate;

      const currentPaid = existing.paidAmountPaisa !== undefined
        ? existing.paidAmountPaisa
        : (existing.status === 'PAID' ? existing.amountPaisa : 0);

      // Invariant: Expense reversal must not restore actual cash without an explicit recorded refund/recovery!
      let actualRestoredCash = 0;
      if (currentPaid > 0 && recoveryReceived === true) {
        const targetAccountId = recoveryAccountId || existing.accountId;
        if (targetAccountId) {
          const accIdx = updatedAccounts.findIndex((a) => a.id === targetAccountId);
          if (accIdx !== -1) {
            const acc = updatedAccounts[accIdx];
            const newBalance = addPaisa(acc.balancePaisa, currentPaid);
            updatedAccounts[accIdx] = {
              ...acc,
              balancePaisa: newBalance,
            };
            actualRestoredCash = currentPaid;

            newLedgerEntries.push({
              id: generateUniqueId('ale'),
              accountId: acc.id,
              type: 'DEBIT',
              amountPaisa: currentPaid,
              balanceAfterPaisa: newBalance,
              referenceType: 'ADJUSTMENT',
              referenceId: existing.id,
              description: `Expense Recovery / Vendor Refund for ${existing.expenseNumber || existing.id} (${existing.payee || existing.vendor}): ${recoveryReference || reason.trim()}`,
              postedAt: currentDate,
              actor: actor || 'Super Administrator',
            });
          }
        }
      }

      const updatedExpense: CompanyExpense = {
        ...existing,
        status: 'REVERSED',
        reversedAt: currentDate,
        reversedBy: actor || 'Super Administrator',
        reversalReason: reason.trim(),
        recoveryReceived: recoveryReceived === true,
        recoveredAmountPaisa: actualRestoredCash,
      };

      const updatedExpenses = [...state.expenses];
      updatedExpenses[expenseIndex] = updatedExpense;

      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud'),
        timestamp: new Date().toISOString(),
        actorId: 'usr-admin-01',
        actorName: actor || 'Super Administrator',
        actorRole: 'SUPER_ADMIN',
        action: 'EXPENSE_REVERSED',
        entity: 'CompanyExpense',
        entityId: existing.id,
        details: {
          expenseNumber: existing.expenseNumber,
          recoveryReceived: recoveryReceived === true,
          restoredFundsPaisa: actualRestoredCash,
          reason: reason.trim(),
        },
        type: 'account',
      };

      return {
        ...state,
        expenses: updatedExpenses,
        accounts: updatedAccounts,
        accountLedgerEntries: [...state.accountLedgerEntries, ...newLedgerEntries],
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    case 'TRANSFER_ACCOUNTS': {
      const { fromAccountId, toAccountId, amountPaisa, reason, actor } = action.payload;
      assertSafePaisa(amountPaisa, 'transfer amountPaisa');

      if (amountPaisa <= 0) {
        throw new Error(`[Account Transfer] Transfer amount must be strictly positive: ${amountPaisa}`);
      }

      if (fromAccountId === toAccountId) {
        throw new Error(`[Account Transfer] Cannot transfer to same account.`);
      }

      const fromIndex = state.accounts.findIndex((a) => a.id === fromAccountId);
      const toIndex = state.accounts.findIndex((a) => a.id === toAccountId);

      if (fromIndex === -1 || toIndex === -1) {
        throw new Error(`[Account Transfer] Source or destination account not found.`);
      }

      const fromAcc = state.accounts[fromIndex];
      const toAcc = state.accounts[toIndex];

      if (!fromAcc.isActive) {
        throw new Error(`[Account Transfer] Source account is inactive: ${fromAcc.name}`);
      }
      if (!toAcc.isActive) {
        throw new Error(`[Account Transfer] Destination account is inactive: ${toAcc.name}`);
      }
      if (!reason || !reason.trim()) {
        throw new Error(`[Account Transfer] Mandatory non-empty transfer reason required.`);
      }

      if (fromAcc.balancePaisa < amountPaisa) {
        throw new Error(`[Account Transfer] Insufficient balance in ${fromAcc.name}`);
      }

      const newFromBalance = subtractPaisa(fromAcc.balancePaisa, amountPaisa);
      const newToBalance = addPaisa(toAcc.balancePaisa, amountPaisa);

      const updatedAccounts = [...state.accounts];
      updatedAccounts[fromIndex] = {
        ...fromAcc,
        balancePaisa: newFromBalance,
      };
      updatedAccounts[toIndex] = {
        ...toAcc,
        balancePaisa: newToBalance,
      };

      const transferId = generateUniqueId('xfer');
      const creditEntry: AccountLedgerEntry = {
        id: generateUniqueId('ale'),
        accountId: fromAccountId,
        type: 'CREDIT',
        amountPaisa,
        balanceAfterPaisa: newFromBalance,
        referenceType: 'TRANSFER',
        referenceId: transferId,
        description: `Internal transfer out to ${toAcc.name}: ${reason}`,
        postedAt: state.simulationSettings.currentDate,
        actor,
      };

      const debitEntry: AccountLedgerEntry = {
        id: generateUniqueId('ale'),
        accountId: toAccountId,
        type: 'DEBIT',
        amountPaisa,
        balanceAfterPaisa: newToBalance,
        referenceType: 'TRANSFER',
        referenceId: transferId,
        description: `Internal transfer in from ${fromAcc.name}: ${reason}`,
        postedAt: state.simulationSettings.currentDate,
        actor,
      };

      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud'),
        timestamp: new Date().toISOString(),
        actorId: 'usr-admin-01',
        actorName: actor,
        actorRole: 'SUPER_ADMIN',
        action: 'INTERNAL_ACCOUNT_TRANSFER',
        entity: 'PaymentAccount',
        entityId: fromAccountId,
        details: { from: fromAcc.name, to: toAcc.name, amountPaisa, reason },
        type: 'account',
      };

      return {
        ...state,
        accounts: updatedAccounts,
        accountLedgerEntries: [...state.accountLedgerEntries, creditEntry, debitEntry],
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    case 'CREATE_PAYMENT_ACCOUNT': {
      const { name, type, accountNumberMasked, bankName, openingBalancePaisa, actor } = action.payload;
      assertSafePaisa(openingBalancePaisa, 'openingBalancePaisa');

      if (!name || !name.trim()) {
        throw new Error('[Account Management] Account title/name is required.');
      }
      if (!accountNumberMasked || !accountNumberMasked.trim()) {
        throw new Error('[Account Management] Masked account number or identifier is required.');
      }
      if (openingBalancePaisa < 0) {
        throw new Error('[Account Management] Opening balance cannot be negative.');
      }

      const duplicateName = state.accounts.some(
        (a) => a.name.toLowerCase().trim() === name.toLowerCase().trim()
      );
      if (duplicateName) {
        throw new Error(`[Account Management] An account named '${name}' already exists.`);
      }

      const newAccount: PaymentAccount = {
        id: generateUniqueId('acc'),
        name: name.trim(),
        type,
        accountNumberMasked: accountNumberMasked.trim(),
        bankName: bankName?.trim() || undefined,
        openingBalancePaisa,
        balancePaisa: openingBalancePaisa,
        currency: 'PKR',
        isActive: true,
      };

      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud'),
        timestamp: new Date().toISOString(),
        actorId: 'usr-admin-01',
        actorName: actor || 'Super Administrator',
        actorRole: 'SUPER_ADMIN',
        action: 'CREATE_PAYMENT_ACCOUNT',
        entity: 'PaymentAccount',
        entityId: newAccount.id,
        details: { name: newAccount.name, type: newAccount.type, openingBalancePaisa },
        type: 'account',
      };

      return {
        ...state,
        accounts: [...state.accounts, newAccount],
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    case 'UPDATE_PAYMENT_ACCOUNT': {
      const { accountId, name, accountNumberMasked, bankName, actor } = action.payload;
      const accountIndex = state.accounts.findIndex((a) => a.id === accountId);
      if (accountIndex === -1) {
        throw new Error(`[Account Management] Payment account not found: ${accountId}`);
      }

      if (!name || !name.trim()) {
        throw new Error('[Account Management] Account title/name is required.');
      }
      if (!accountNumberMasked || !accountNumberMasked.trim()) {
        throw new Error('[Account Management] Masked account number or identifier is required.');
      }

      const duplicateName = state.accounts.some(
        (a) => a.id !== accountId && a.name.toLowerCase().trim() === name.toLowerCase().trim()
      );
      if (duplicateName) {
        throw new Error(`[Account Management] An account named '${name}' already exists.`);
      }

      const existing = state.accounts[accountIndex];
      const updatedAccount: PaymentAccount = {
        ...existing,
        name: name.trim(),
        accountNumberMasked: accountNumberMasked.trim(),
        bankName: bankName?.trim() || undefined,
      };

      const updatedAccounts = [...state.accounts];
      updatedAccounts[accountIndex] = updatedAccount;

      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud'),
        timestamp: new Date().toISOString(),
        actorId: 'usr-admin-01',
        actorName: actor || 'Super Administrator',
        actorRole: 'SUPER_ADMIN',
        action: 'UPDATE_PAYMENT_ACCOUNT',
        entity: 'PaymentAccount',
        entityId: accountId,
        details: { name: updatedAccount.name, bankName: updatedAccount.bankName },
        type: 'account',
      };

      return {
        ...state,
        accounts: updatedAccounts,
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    case 'TOGGLE_PAYMENT_ACCOUNT_STATUS': {
      const { accountId, isActive, reason = '', actor } = action.payload;
      const accountIndex = state.accounts.findIndex((a) => a.id === accountId);
      if (accountIndex === -1) {
        throw new Error(`[Account Management] Payment account not found: ${accountId}`);
      }

      const existing = state.accounts[accountIndex];
      if (existing.isActive === isActive) {
        return state;
      }

      // Safeguard: Cannot deactivate the only active bank account
      if (!isActive && existing.type === 'BANK') {
        const otherActiveBanks = state.accounts.filter(
          (a) => a.id !== accountId && a.isActive && a.type === 'BANK'
        );
        if (otherActiveBanks.length === 0) {
          throw new Error('[Account Management] Cannot deactivate the only active bank account.');
        }
      }

      const updatedAccount: PaymentAccount = {
        ...existing,
        isActive,
      };

      const updatedAccounts = [...state.accounts];
      updatedAccounts[accountIndex] = updatedAccount;

      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud'),
        timestamp: new Date().toISOString(),
        actorId: 'usr-admin-01',
        actorName: actor || 'Super Administrator',
        actorRole: 'SUPER_ADMIN',
        action: 'TOGGLE_PAYMENT_ACCOUNT_STATUS',
        entity: 'PaymentAccount',
        entityId: accountId,
        details: { name: existing.name, newStatus: isActive ? 'ACTIVE' : 'INACTIVE', reason },
        type: 'account',
      };

      return {
        ...state,
        accounts: updatedAccounts,
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    // ========================================================================
    // 8. SUBSCRIPTION & TENANT STATUS CONTROLS
    // ========================================================================
    case 'UPDATE_SUBSCRIPTION_STATUS': {
      const { subscriptionId, status, reason = '' } = action.payload;
      const updatedSubscriptions = state.subscriptions.map((s) => {
        if (s.id === subscriptionId) {
          return {
            ...s,
            status,
            cancelledAt: status === 'CANCELLED' ? state.simulationSettings.currentDate : s.cancelledAt,
          };
        }
        return s;
      });

      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud'),
        timestamp: new Date().toISOString(),
        actorId: 'usr-admin-01',
        actorName: 'Super Administrator',
        actorRole: 'SUPER_ADMIN',
        action: 'SUBSCRIPTION_STATUS_UPDATED',
        entity: 'Subscription',
        entityId: subscriptionId,
        details: { status, reason },
        type: 'subscription',
      };

      return {
        ...state,
        subscriptions: updatedSubscriptions,
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    // ========================================================================
    // 7D. CHART OF ACCOUNTS (CUSTOM GL ACCOUNTS)
    // ========================================================================
    case 'CREATE_GL_ACCOUNT': {
      const { code, name, category, subCategory, normalBalance, description, actor } = action.payload;

      if (!code || !code.trim()) {
        throw new Error('[Chart of Accounts] Account code is required.');
      }
      if (!name || name.trim().length < 3) {
        throw new Error('[Chart of Accounts] Account title must be at least 3 characters long.');
      }

      const trimmedCode = code.trim();
      const allAccounts = [...STANDARD_CHART_OF_ACCOUNTS, ...(state.customGLAccounts || [])];

      if (allAccounts.some((a) => a.code === trimmedCode)) {
        throw new Error(`[Chart of Accounts] Account code '${trimmedCode}' already exists in Chart of Accounts.`);
      }

      const newAccount: GLAccount = {
        code: trimmedCode,
        name: name.trim(),
        category,
        subCategory,
        normalBalance,
        description: description?.trim() || '',
        isSystem: false,
        isActive: true,
      };

      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud'),
        timestamp: new Date().toISOString(),
        actorId: 'usr-admin-01',
        actorName: actor || 'Super Administrator',
        actorRole: 'SUPER_ADMIN',
        action: 'GL_ACCOUNT_CREATED',
        entity: 'GLAccount',
        entityId: trimmedCode,
        details: { code: trimmedCode, name: newAccount.name, category, normalBalance },
        type: 'account',
      };

      return {
        ...state,
        customGLAccounts: [...(state.customGLAccounts || []), newAccount],
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    case 'UPDATE_GL_ACCOUNT': {
      const { code, name, description, isActive, actor } = action.payload;

      const isStandard = STANDARD_CHART_OF_ACCOUNTS.some((a) => a.code === code);
      if (isStandard && (code === '1100' || code === '2010' || code === '2020' || code === '3010') && isActive === false) {
        throw new Error(`[Chart of Accounts] Protected system control account '${code}' cannot be deactivated.`);
      }

      const existingCustomIndex = (state.customGLAccounts || []).findIndex((a) => a.code === code);
      if (existingCustomIndex === -1 && !isStandard) {
        throw new Error(`[Chart of Accounts] GL Account '${code}' not found.`);
      }

      let updatedCustom = [...(state.customGLAccounts || [])];
      if (existingCustomIndex !== -1) {
        const cur = updatedCustom[existingCustomIndex];
        updatedCustom[existingCustomIndex] = {
          ...cur,
          name: name !== undefined ? name.trim() : cur.name,
          description: description !== undefined ? description.trim() : cur.description,
          isActive: isActive !== undefined ? isActive : cur.isActive,
        };
      }

      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud'),
        timestamp: new Date().toISOString(),
        actorId: 'usr-admin-01',
        actorName: actor || 'Super Administrator',
        actorRole: 'SUPER_ADMIN',
        action: 'GL_ACCOUNT_UPDATED',
        entity: 'GLAccount',
        entityId: code,
        details: { code, name, isActive },
        type: 'account',
      };

      return {
        ...state,
        customGLAccounts: updatedCustom,
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    case 'UPDATE_TENANT_STATUS': {
      const { tenantId, status, reason, actor } = action.payload;
      const updatedTenants = state.tenants.map((t) => {
        if (t.id === tenantId) {
          return {
            ...t,
            status,
            suspendedAt: status === 'SUSPENDED' ? state.simulationSettings.currentDate : t.suspendedAt,
            suspensionReason: status === 'SUSPENDED' ? reason : t.suspensionReason,
            cancelledAt: status === 'CANCELLED' ? state.simulationSettings.currentDate : t.cancelledAt,
            cancellationReason: status === 'CANCELLED' ? reason : t.cancellationReason,
          };
        }
        return t;
      });

      // Synchronize subscription status
      const updatedSubscriptions = state.subscriptions.map((s) => {
        if (s.tenantId === tenantId) {
          if (status === 'SUSPENDED') return { ...s, status: 'SUSPENDED' as const };
          if (status === 'CANCELLED') return { ...s, status: 'CANCELLED' as const };
          if (status === 'ACTIVE' && s.status === 'SUSPENDED') return { ...s, status: 'ACTIVE' as const };
        }
        return s;
      });

      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud'),
        timestamp: new Date().toISOString(),
        actorId: 'usr-admin-01',
        actorName: actor,
        actorRole: 'SUPER_ADMIN',
        action: 'TENANT_STATUS_UPDATED',
        entity: 'Tenant',
        entityId: tenantId,
        details: { newStatus: status, reason },
        type: 'tenant',
      };

      return {
        ...state,
        tenants: updatedTenants,
        subscriptions: updatedSubscriptions,
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    case 'MANAGE_SUBSCRIPTION_LIFECYCLE': {
      const {
        subscriptionId,
        action: lifecycleAction,
        reason = '',
        actor = 'Super Administrator',
        graceDays,
        graceUntil: customGraceUntil,
        manualHold: requestedManualHold,
        isManualOverride,
        authorizedOverride,
        billingCycle: newBillingCycle,
      } = action.payload;

      const trimmedReason = reason.trim();
      const trimmedActor = actor.trim() || 'Super Administrator';

      // 1. Target subscription lookup
      const targetSubIndex = state.subscriptions.findIndex((s) => s.id === subscriptionId);
      if (targetSubIndex === -1) {
        throw new Error(`[Subscription Lifecycle] Subscription '${subscriptionId}' not found.`);
      }
      const targetSub = state.subscriptions[targetSubIndex];

      // 2. Target tenant lookup
      const targetTenantIndex = state.tenants.findIndex((t) => t.id === targetSub.tenantId);
      if (targetTenantIndex === -1) {
        throw new Error(`[Subscription Lifecycle] Tenant '${targetSub.tenantId}' not found.`);
      }
      const targetTenant = state.tenants[targetTenantIndex];

      // 3. Reason requirement for sensitive operations
      if (
        (lifecycleAction === 'SUSPEND' ||
          lifecycleAction === 'REACTIVATE' ||
          lifecycleAction === 'CANCEL' ||
          lifecycleAction === 'TOGGLE_HOLD' ||
          lifecycleAction === 'SET_PAST_DUE') &&
        !trimmedReason
      ) {
        throw new Error(`[Subscription Lifecycle] A non-empty reason is required for action '${lifecycleAction}'.`);
      }

      let updatedSub = { ...targetSub };
      let updatedTenant = { ...targetTenant };
      let auditAction = 'SUBSCRIPTION_LIFECYCLE_UPDATED';
      let auditDetails: Record<string, unknown> = {
        action: lifecycleAction,
        reason: trimmedReason,
        previousStatus: targetSub.status,
      };

      const currentDate = state.simulationSettings.currentDate;

      switch (lifecycleAction) {
        case 'GRANT_GRACE': {
          if (targetSub.status === 'CANCELLED') {
            throw new Error(`[Subscription Lifecycle] Cannot grant grace to a cancelled subscription.`);
          }

          let graceUntilDate = customGraceUntil;
          if (!graceUntilDate) {
            const days = graceDays !== undefined ? graceDays : 3;
            const baseDate = isDateAfter(targetSub.currentPeriodEnd, currentDate)
              ? targetSub.currentPeriodEnd
              : currentDate;
            graceUntilDate = addDays(baseDate, days);
          }

          parseISODate(graceUntilDate);
          if (isDateBefore(graceUntilDate, currentDate)) {
            throw new Error(
              `[Subscription Lifecycle] Grace period deadline (${graceUntilDate}) cannot be in the past relative to current date (${currentDate}).`
            );
          }

          // Invariant: Granting grace must not silently override a manual suspension
          if ((targetSub.status === 'SUSPENDED' || targetTenant.status === 'SUSPENDED') && !authorizedOverride) {
            throw new Error(
              `[Subscription Lifecycle] Cannot grant grace to a suspended subscription without explicit authorized administrative override. Reactivation must be performed explicitly.`
            );
          }

          updatedSub = {
            ...targetSub,
            status: 'GRACE',
            graceUntil: graceUntilDate,
          };

          // If tenant was suspended, restoring grace reactivates tenant access under authorized override
          if (targetTenant.status === 'SUSPENDED') {
            updatedTenant = {
              ...targetTenant,
              status: 'ACTIVE',
              suspendedAt: undefined,
              suspensionReason: undefined,
            };
          }

          auditAction = 'SUBSCRIPTION_GRACE_GRANTED';
          auditDetails = {
            previousStatus: targetSub.status,
            newStatus: 'GRACE',
            graceUntil: graceUntilDate,
            authorizedOverride: Boolean(authorizedOverride),
            reason: trimmedReason || (authorizedOverride ? 'Grace period granted under authorized override' : 'Grace period granted'),
          };
          break;
        }

        case 'SET_PAST_DUE': {
          if (targetSub.status === 'CANCELLED') {
            throw new Error(`[Subscription Lifecycle] Cannot mark a cancelled subscription as past due.`);
          }

          updatedSub = {
            ...targetSub,
            status: 'PAST_DUE',
          };

          auditAction = 'SUBSCRIPTION_PAST_DUE_MARKED';
          auditDetails = {
            previousStatus: targetSub.status,
            newStatus: 'PAST_DUE',
            reason: trimmedReason,
          };
          break;
        }

        case 'TOGGLE_HOLD': {
          const nextHold = requestedManualHold !== undefined ? requestedManualHold : !targetSub.manualHold;

          updatedSub = {
            ...targetSub,
            manualHold: nextHold,
            manualOverrideReason: nextHold ? trimmedReason : undefined,
          };

          auditAction = 'SUBSCRIPTION_HOLD_TOGGLED';
          auditDetails = {
            previousHold: Boolean(targetSub.manualHold),
            manualHold: nextHold,
            reason: trimmedReason,
          };
          break;
        }

        case 'SUSPEND': {
          if (targetSub.status === 'CANCELLED') {
            throw new Error(`[Subscription Lifecycle] Cannot suspend a cancelled subscription.`);
          }
          if (targetSub.status === 'SUSPENDED') {
            throw new Error(`[Subscription Lifecycle] Subscription '${subscriptionId}' is already suspended.`);
          }

          updatedSub = {
            ...targetSub,
            status: 'SUSPENDED',
            suspendedAt: currentDate,
            suspensionReason: trimmedReason,
          };

          updatedTenant = {
            ...targetTenant,
            status: 'SUSPENDED',
            suspendedAt: currentDate,
            suspensionReason: trimmedReason,
          };

          auditAction = 'SUBSCRIPTION_SUSPENDED';
          auditDetails = {
            previousStatus: targetSub.status,
            newStatus: 'SUSPENDED',
            reason: trimmedReason,
            suspendedAt: currentDate,
          };
          break;
        }

        case 'REACTIVATE': {
          if (targetSub.status === 'CANCELLED') {
            throw new Error(
              `[Subscription Lifecycle] Cannot reactivate a cancelled subscription. A new onboarding or commercial contract is required.`
            );
          }
          if (targetSub.status === 'ACTIVE' && targetTenant.status === 'ACTIVE') {
            throw new Error(`[Subscription Lifecycle] Subscription '${subscriptionId}' is already active.`);
          }

          // Policy check: unpaid overdue invoices
          const overdueInvoices = state.invoices.filter(
            (inv) =>
              inv.tenantId === targetSub.tenantId &&
              isInvoiceOverdue(inv, currentDate) &&
              inv.outstandingPaisa > 0 &&
              inv.status !== 'VOIDED'
          );

          if (overdueInvoices.length > 0 && !authorizedOverride) {
            throw new Error(
              `[Subscription Lifecycle] Cannot reactivate subscription for '${targetTenant.name}' with ${overdueInvoices.length} unpaid overdue invoice(s) without authorized administrative override.`
            );
          }

          // Policy check 2: valid coverage check
          const isCoverageExpired =
            isDateBefore(targetSub.currentPeriodEnd, currentDate) &&
            (!targetSub.graceUntil || isDateBefore(targetSub.graceUntil, currentDate));

          if (isCoverageExpired && !authorizedOverride) {
            throw new Error(
              `[Subscription Lifecycle] Cannot reactivate subscription for '${targetTenant.name}' with expired coverage period (${targetSub.currentPeriodEnd}) without authorized administrative override or renewed coverage.`
            );
          }

          const hasOverride = Boolean(authorizedOverride || isManualOverride || targetSub.isManualOverride);

          updatedSub = {
            ...targetSub,
            status: 'ACTIVE',
            suspendedAt: undefined,
            suspensionReason: undefined,
            isManualOverride: hasOverride,
            manualOverrideReason: hasOverride ? trimmedReason : targetSub.manualOverrideReason,
          };

          updatedTenant = {
            ...targetTenant,
            status: 'ACTIVE',
            suspendedAt: undefined,
            suspensionReason: undefined,
          };

          auditAction = 'SUBSCRIPTION_REACTIVATED';
          auditDetails = {
            previousStatus: targetSub.status,
            newStatus: 'ACTIVE',
            authorizedOverride: Boolean(authorizedOverride),
            reason: trimmedReason,
          };
          break;
        }

        case 'CANCEL': {
          if (targetSub.status === 'CANCELLED') {
            throw new Error(`[Subscription Lifecycle] Subscription '${subscriptionId}' is already cancelled.`);
          }

          updatedSub = {
            ...targetSub,
            status: 'CANCELLED',
            cancelledAt: currentDate,
            cancellationReason: trimmedReason,
          };

          updatedTenant = {
            ...targetTenant,
            status: 'CANCELLED',
            cancelledAt: currentDate,
            cancellationReason: trimmedReason,
          };

          auditAction = 'SUBSCRIPTION_CANCELLED';
          auditDetails = {
            previousStatus: targetSub.status,
            newStatus: 'CANCELLED',
            reason: trimmedReason,
            cancelledAt: currentDate,
          };
          break;
        }

        case 'CHANGE_BILLING_CYCLE': {
          if (!newBillingCycle) {
            throw new Error(`[Subscription Lifecycle] Target billingCycle ('MONTHLY' | 'ANNUAL') is required.`);
          }
          if (targetSub.status === 'CANCELLED') {
            throw new Error(`[Subscription Lifecycle] Cannot change billing cycle on a cancelled subscription.`);
          }
          if (newBillingCycle === targetSub.billingCycle) {
            throw new Error(`[Subscription Lifecycle] Subscription is already on '${newBillingCycle}' billing cycle.`);
          }
          if (!trimmedReason) {
            throw new Error(`[Subscription Lifecycle] A non-empty reason is required for changing billing cycle.`);
          }

          updatedSub = {
            ...targetSub,
            billingCycle: newBillingCycle,
          };

          auditAction = 'SUBSCRIPTION_BILLING_CYCLE_CHANGED';
          auditDetails = {
            previousCycle: targetSub.billingCycle,
            newCycle: newBillingCycle,
            reason: trimmedReason,
          };
          break;
        }

        default:
          throw new Error(`[Subscription Lifecycle] Unsupported lifecycle action: '${lifecycleAction}'`);
      }

      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud'),
        timestamp: new Date().toISOString(),
        actorId: 'usr-admin-01',
        actorName: trimmedActor,
        actorRole: 'SUPER_ADMIN',
        action: auditAction,
        entity: 'Subscription',
        entityId: subscriptionId,
        details: {
          tenantId: targetTenant.id,
          tenantName: targetTenant.name,
          ...auditDetails,
        },
        type: 'subscription',
      };

      const nextSubscriptions = [...state.subscriptions];
      nextSubscriptions[targetSubIndex] = updatedSub;

      const nextTenants = [...state.tenants];
      nextTenants[targetTenantIndex] = updatedTenant;

      return {
        ...state,
        subscriptions: nextSubscriptions,
        tenants: nextTenants,
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    // ========================================================================
    // 8B. SUBSCRIPTION PLAN UPGRADE / DOWNGRADE & CONTRACT CHANGES
    // ========================================================================
    case 'CHANGE_SUBSCRIPTION_PLAN': {
      const {
        subscriptionId,
        targetPlanCode,
        targetPlanVersionId,
        targetExtraBranches,
        timing,
        effectiveDate: customEffectiveDate,
        reason = '',
        actor = 'Super Administrator',
        authorizedOverride,
      } = action.payload;

      const trimmedReason = reason.trim();
      const trimmedActor = actor.trim() || 'Super Administrator';
      const currentDate = state.simulationSettings.currentDate;

      if (!trimmedReason) {
        throw new Error(`[Plan Change] A non-empty reason is required for changing subscription plan.`);
      }

      const targetSubIndex = state.subscriptions.findIndex((s) => s.id === subscriptionId);
      if (targetSubIndex === -1) {
        throw new Error(`[Plan Change] Subscription '${subscriptionId}' not found.`);
      }
      const targetSub = state.subscriptions[targetSubIndex];

      const targetTenantIndex = state.tenants.findIndex((t) => t.id === targetSub.tenantId);
      if (targetTenantIndex === -1) {
        throw new Error(`[Plan Change] Tenant '${targetSub.tenantId}' not found.`);
      }
      const targetTenant = state.tenants[targetTenantIndex];

      if (targetSub.status === 'CANCELLED') {
        throw new Error(`[Plan Change] Cannot change plan on a cancelled subscription agreement.`);
      }

      if (targetSub.status === 'SUSPENDED' && !authorizedOverride) {
        throw new Error(
          `[Plan Change] Cannot change plan for a suspended subscription without explicit authorized administrative override.`
        );
      }

      // Resolve current plan & target plan
      const currentPlan = state.plans.find((p) => p.code === targetSub.planCode);
      const currentVersion =
        currentPlan?.versions.find((v) => v.id === targetSub.planVersionId) ||
        currentPlan?.currentVersion;

      if (!currentVersion) {
        throw new Error(`[Plan Change] Current contracted plan version '${targetSub.planVersionId}' not found.`);
      }

      const targetPlan = state.plans.find((p) => p.code === targetPlanCode);
      if (!targetPlan) {
        throw new Error(`[Plan Change] Target plan '${targetPlanCode}' not found.`);
      }

      const targetVersion = targetPlanVersionId
        ? targetPlan.versions.find((v) => v.id === targetPlanVersionId) || targetPlan.currentVersion
        : getEffectivePlanVersion(targetPlan, currentDate);

      if (!targetVersion) {
        throw new Error(`[Plan Change] Could not resolve an effective version for plan '${targetPlanCode}'.`);
      }

      const preview = calculatePlanChangePreview({
        subscription: targetSub,
        tenant: targetTenant,
        currentPlanVersion: currentVersion,
        targetPlanVersion: targetVersion,
        targetPlanCode,
        targetExtraBranches,
        timing,
        asOfDate: customEffectiveDate || currentDate,
      });

      if (!preview.isValid) {
        throw new Error(
          `[Plan Change] ${preview.validationError || preview.branchQuotaError || 'Invalid plan change request.'}`
        );
      }

      let updatedSub = { ...targetSub };
      let updatedTenant = { ...targetTenant };
      let newInvoices = [...state.invoices];
      let newAdvances = { ...state.customerAdvances };

      if (timing === 'IMMEDIATE') {
        // Apply immediately to subscription and tenant
        updatedSub = {
          ...targetSub,
          planCode: targetPlanCode,
          planVersionId: targetVersion.id,
          contractMonthlyPaisa: preview.targetTotalMonthlyPaisa,
          extraBranches: preview.targetExtraBranches,
          scheduledPlanCode: undefined,
          scheduledPlanVersionId: undefined,
          scheduledExtraBranches: undefined,
          scheduledEffectiveDate: undefined,
          scheduledReason: undefined,
        };

        updatedTenant = {
          ...targetTenant,
          contractPlanCode: targetPlanCode,
          contractPlanVersionId: targetVersion.id,
          contractMonthlyPaisa: preview.targetTotalMonthlyPaisa,
        };

        // Financial adjustments with ZERO setup fee invariant
        if (preview.isCharge && preview.proratedAdjustmentPaisa > 0) {
          const adjInvoiceId = generateUniqueId('inv-adj');
          const invNumber = `INV-ADJ-${targetTenant.slug.toUpperCase()}-${Date.now().toString().slice(-4)}`;
          const adjInvoice: Invoice = {
            id: adjInvoiceId,
            invoiceNumber: invNumber,
            tenantId: targetTenant.id,
            purpose: 'ADJUSTMENT',
            issueDate: currentDate,
            dueDate: addDays(currentDate, 7),
            periodStart: preview.effectiveDate,
            periodEnd: targetSub.currentPeriodEnd,
            subtotalPaisa: preview.proratedAdjustmentPaisa,
            discountPaisa: 0,
            taxPaisa: 0,
            taxRatePercent: 0,
            isTaxInclusive: false,
            totalPaisa: preview.proratedAdjustmentPaisa,
            paidAmountPaisa: 0,
            outstandingPaisa: preview.proratedAdjustmentPaisa,
            status: 'ISSUED',
            idempotencyKey: generateUniqueId('idemp-adj'),
            allocations: [],
            creditNotes: [],
            lines: [
              {
                id: generateUniqueId('line-adj'),
                invoiceId: adjInvoiceId,
                description: `Plan Upgrade Prorated Adjustment: ${targetSub.planCode} to ${targetPlanCode} (${preview.daysRemaining}/${preview.totalDaysInPeriod} days)`,
                purpose: 'ADJUSTMENT',
                quantity: 1,
                unitPricePaisa: preview.proratedAdjustmentPaisa,
                subtotalPaisa: preview.proratedAdjustmentPaisa,
              },
            ],
          };
          newInvoices = [adjInvoice, ...newInvoices];
        } else if (preview.isCredit && preview.proratedAdjustmentPaisa > 0) {
          const creditAmountPaisa = preview.proratedAdjustmentPaisa;

          // Find if an active invoice exists for the current subscription coverage period
          const currentPeriodInvoiceIndex = newInvoices.findIndex(
            (inv) =>
              inv.tenantId === targetTenant.id &&
              inv.status !== 'VOIDED' &&
              inv.purpose !== 'ADJUSTMENT' &&
              inv.periodStart === targetSub.currentPeriodStart &&
              inv.periodEnd === targetSub.currentPeriodEnd
          );

          let creditAppliedToInvoicePaisa = 0;
          let creditToAdvancePaisa = 0;

          if (currentPeriodInvoiceIndex !== -1) {
            const currentInv = newInvoices[currentPeriodInvoiceIndex];
            if (currentInv.outstandingPaisa > 0) {
              // Outstanding balance exists on the period invoice: offset it directly first
              creditAppliedToInvoicePaisa = Math.min(currentInv.outstandingPaisa, creditAmountPaisa);
              const excessCredit = creditAmountPaisa - creditAppliedToInvoicePaisa;
              // Only cash actually paid in excess of the revised liability becomes an unapplied advance
              creditToAdvancePaisa = Math.min(excessCredit, currentInv.paidAmountPaisa);

              const creditNote: CreditNote = {
                id: generateUniqueId('cn'),
                creditNoteNumber: `CN-PLAN-${Date.now().toString().slice(-6)}`,
                invoiceId: currentInv.id,
                tenantId: targetTenant.id,
                amountPaisa: creditAppliedToInvoicePaisa,
                reason: `Mid-cycle plan downgrade credit: ${targetSub.planCode} to ${targetPlanCode}`,
                issuedAt: currentDate,
                issuedBy: trimmedActor,
                targetPurpose: 'SUBSCRIPTION',
              };

              const newOutstanding = subtractPaisa(currentInv.outstandingPaisa, creditAppliedToInvoicePaisa);
              const newTotal = subtractPaisa(currentInv.totalPaisa, creditAppliedToInvoicePaisa);

              newInvoices[currentPeriodInvoiceIndex] = {
                ...currentInv,
                totalPaisa: newTotal,
                outstandingPaisa: newOutstanding,
                status: newOutstanding === 0 ? 'PAID' : (currentInv.paidAmountPaisa > 0 ? 'PARTIALLY_PAID' : 'ISSUED'),
                creditNotes: [...(currentInv.creditNotes || []), creditNote],
              };
            } else {
              // Invoice was already fully paid: credit is 100% funded by prior cash collection
              creditToAdvancePaisa = creditAmountPaisa;
            }
          } else {
            // No current period invoice: credit directly funded by customer advances/payments
            creditToAdvancePaisa = creditAmountPaisa;
          }

          if (creditToAdvancePaisa > 0) {
            const existingAdv = newAdvances[targetTenant.id];
            const currentBalancePaisa = existingAdv?.unappliedBalancePaisa || 0;
            const newBalancePaisa = addPaisa(currentBalancePaisa, creditToAdvancePaisa);
            const entry = {
              id: generateUniqueId('cae'),
              tenantId: targetTenant.id,
              type: 'DEPOSIT' as const,
              amountPaisa: creditToAdvancePaisa,
              balanceAfterPaisa: newBalancePaisa,
              description: `Prorated mid-cycle credit for plan change: ${targetSub.planCode} to ${targetPlanCode}`,
              date: currentDate,
            };
            newAdvances[targetTenant.id] = {
              tenantId: targetTenant.id,
              unappliedBalancePaisa: newBalancePaisa,
              entries: existingAdv ? [entry, ...existingAdv.entries] : [entry],
            };
          }
        }
      } else {
        // NEXT_RENEWAL: schedule change for renewal
        updatedSub = {
          ...targetSub,
          scheduledPlanCode: targetPlanCode,
          scheduledPlanVersionId: targetVersion.id,
          scheduledExtraBranches: preview.targetExtraBranches,
          scheduledEffectiveDate: targetSub.currentPeriodEnd,
          scheduledReason: trimmedReason,
        };
      }

      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud'),
        timestamp: new Date().toISOString(),
        actorId: 'usr-admin-01',
        actorName: trimmedActor,
        actorRole: 'SUPER_ADMIN',
        action: timing === 'IMMEDIATE' ? 'SUBSCRIPTION_PLAN_CHANGED' : 'SUBSCRIPTION_PLAN_CHANGE_SCHEDULED',
        entity: 'Subscription',
        entityId: targetSub.id,
        details: {
          tenantId: targetTenant.id,
          tenantName: targetTenant.name,
          changeType: preview.changeType,
          previousPlan: targetSub.planCode,
          targetPlan: targetPlanCode,
          timing,
          effectiveDate: preview.effectiveDate,
          proratedAdjustmentPaisa: preview.proratedAdjustmentPaisa,
          isCharge: preview.isCharge,
          isCredit: preview.isCredit,
          reason: trimmedReason,
          authorizedOverride: Boolean(authorizedOverride),
        },
        type: 'subscription',
      };

      const nextSubscriptions = [...state.subscriptions];
      nextSubscriptions[targetSubIndex] = updatedSub;

      const nextTenants = [...state.tenants];
      nextTenants[targetTenantIndex] = updatedTenant;

      return {
        ...state,
        subscriptions: nextSubscriptions,
        tenants: nextTenants,
        invoices: newInvoices,
        customerAdvances: newAdvances,
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    case 'CANCEL_SCHEDULED_PLAN_CHANGE': {
      const { subscriptionId, reason = '', actor = 'Super Administrator' } = action.payload;
      const trimmedReason = reason.trim();
      const trimmedActor = actor.trim() || 'Super Administrator';

      const targetSubIndex = state.subscriptions.findIndex((s) => s.id === subscriptionId);
      if (targetSubIndex === -1) {
        throw new Error(`[Plan Change] Subscription '${subscriptionId}' not found.`);
      }
      const targetSub = state.subscriptions[targetSubIndex];

      if (!targetSub.scheduledPlanCode) {
        throw new Error(`[Plan Change] Subscription '${subscriptionId}' does not have any scheduled plan change.`);
      }

      const updatedSub: Subscription = {
        ...targetSub,
        scheduledPlanCode: undefined,
        scheduledPlanVersionId: undefined,
        scheduledExtraBranches: undefined,
        scheduledEffectiveDate: undefined,
        scheduledReason: undefined,
      };

      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud'),
        timestamp: new Date().toISOString(),
        actorId: 'usr-admin-01',
        actorName: trimmedActor,
        actorRole: 'SUPER_ADMIN',
        action: 'SUBSCRIPTION_PLAN_CHANGE_CANCELLED',
        entity: 'Subscription',
        entityId: targetSub.id,
        details: {
          tenantId: targetSub.tenantId,
          cancelledScheduledPlan: targetSub.scheduledPlanCode,
          reason: trimmedReason || 'Scheduled plan change cancelled',
        },
        type: 'subscription',
      };

      const nextSubscriptions = [...state.subscriptions];
      nextSubscriptions[targetSubIndex] = updatedSub;

      return {
        ...state,
        subscriptions: nextSubscriptions,
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    // ========================================================================
    // BATCH 10P: SUBSCRIPTION PRICING & AMOUNT ADJUSTMENT CONTROLS
    // ========================================================================
    case 'ADJUST_SUBSCRIPTION_PRICE': {
      const {
        subscriptionId,
        newMonthlyPaisa,
        timing,
        effectiveDate: customEffectiveDate,
        reason = '',
        actor = 'Super Administrator',
        approvedBy,
        isCustomNegotiated,
      } = action.payload;

      const trimmedReason = reason.trim();
      const trimmedActor = actor.trim() || 'Super Administrator';
      const currentDate = state.simulationSettings.currentDate;

      if (!trimmedReason) {
        throw new Error('[Price Adjustment] A mandatory justification reason is required.');
      }

      if (!Number.isInteger(newMonthlyPaisa) || newMonthlyPaisa < 0) {
        throw new Error('[Price Adjustment] Proposed monthly price must be a non-negative integer amount in paisa.');
      }
      assertSafePaisa(newMonthlyPaisa, 'newMonthlyPaisa');

      const targetSubIndex = state.subscriptions.findIndex((s) => s.id === subscriptionId);
      if (targetSubIndex === -1) {
        throw new Error(`[Price Adjustment] Subscription '${subscriptionId}' not found.`);
      }
      const targetSub = state.subscriptions[targetSubIndex];

      if (targetSub.status === 'CANCELLED' || targetSub.status === 'EXPIRED') {
        throw new Error(`[Price Adjustment] Cannot adjust price for a ${targetSub.status.toLowerCase()} subscription.`);
      }

      const targetTenantIndex = state.tenants.findIndex((t) => t.id === targetSub.tenantId);
      if (targetTenantIndex === -1) {
        throw new Error(`[Price Adjustment] Tenant '${targetSub.tenantId}' not found.`);
      }
      const targetTenant = state.tenants[targetTenantIndex];

      const preview = calculatePriceAdjustmentPreview({
        subscription: targetSub,
        tenant: targetTenant,
        newMonthlyPaisa,
        timing,
        asOfDate: customEffectiveDate || currentDate,
        isCustomNegotiated,
      });

      if (!preview.isValid) {
        throw new Error(`[Price Adjustment] ${preview.validationError || 'Invalid price adjustment request.'}`);
      }

      const oldMonthlyPaisa = targetSub.contractMonthlyPaisa;
      const deltaMonthlyPaisa = preview.deltaMonthlyPaisa;
      const historyEntryId = generateUniqueId('sph');

      const priceHistoryEntry: SubscriptionPriceHistoryEntry = {
        id: historyEntryId,
        subscriptionId: targetSub.id,
        tenantId: targetSub.tenantId,
        oldMonthlyPaisa,
        newMonthlyPaisa,
        deltaMonthlyPaisa,
        billingCycle: targetSub.billingCycle,
        effectiveDate: preview.effectiveDate,
        timing,
        reason: trimmedReason,
        actor: trimmedActor,
        approvedBy: approvedBy?.trim() || undefined,
        createdAt: new Date().toISOString(),
        type: isCustomNegotiated ? 'CUSTOM_NEGOTIATION' : 'MANUAL_ADJUSTMENT',
      };

      let updatedSub: Subscription = {
        ...targetSub,
        priceHistory: [priceHistoryEntry, ...(targetSub.priceHistory || [])],
      };
      const nextTenants = [...state.tenants];
      let newInvoices = [...state.invoices];
      const newAdvances = { ...state.customerAdvances };

      if (timing === 'NEXT_RENEWAL') {
        const scheduledAdj: ScheduledPriceAdjustment = {
          newMonthlyPaisa,
          effectiveDate: preview.effectiveDate,
          timing: 'NEXT_RENEWAL',
          reason: trimmedReason,
          actor: trimmedActor,
          approvedBy: approvedBy?.trim() || undefined,
        };
        updatedSub = {
          ...updatedSub,
          scheduledPriceAdjustment: scheduledAdj,
          ...(isCustomNegotiated ? { customBasePricePaisa: newMonthlyPaisa } : {}),
        };
      } else {
        // IMMEDIATE: apply immediately to contract rate and proration
        const extraBranches = targetSub.extraBranches || 0;
        const extraBranchPrice = targetTenant.extraBranchPricePaisa || 0;
        const basePrice = Math.max(0, newMonthlyPaisa - extraBranches * extraBranchPrice);

        updatedSub = {
          ...updatedSub,
          contractMonthlyPaisa: newMonthlyPaisa,
          scheduledPriceAdjustment: null,
          customBasePricePaisa: isCustomNegotiated ? basePrice : updatedSub.customBasePricePaisa,
        };

        nextTenants[targetTenantIndex] = {
          ...targetTenant,
          contractMonthlyPaisa: newMonthlyPaisa,
        };

        // Financial proration: zero setup fee invariant
        if (preview.isCharge && preview.proratedAdjustmentPaisa > 0) {
          const adjInvoiceId = generateUniqueId('inv-adj');
          const cleanSlug = targetTenant.slug.replace(/[^a-z0-9]/gi, '').toLowerCase();
          const invNumber = `INV-ADJ-${cleanSlug.slice(0, 6).toUpperCase()}-${Date.now().toString().slice(-4)}`;
          const adjInvoice: Invoice = {
            id: adjInvoiceId,
            invoiceNumber: invNumber,
            tenantId: targetTenant.id,
            purpose: 'ADJUSTMENT',
            issueDate: currentDate,
            dueDate: addDays(currentDate, 7),
            periodStart: preview.effectiveDate,
            periodEnd: targetSub.currentPeriodEnd,
            subtotalPaisa: preview.proratedAdjustmentPaisa,
            discountPaisa: 0,
            taxPaisa: 0,
            taxRatePercent: 0,
            isTaxInclusive: false,
            totalPaisa: preview.proratedAdjustmentPaisa,
            paidAmountPaisa: 0,
            outstandingPaisa: preview.proratedAdjustmentPaisa,
            status: 'ISSUED',
            idempotencyKey: generateUniqueId('idemp-adj'),
            allocations: [],
            creditNotes: [],
            lines: [
              {
                id: generateUniqueId('line-adj'),
                invoiceId: adjInvoiceId,
                description: `Subscription Price Adjustment (+PKR ${(preview.deltaMonthlyPaisa / 100).toLocaleString()}/mo): ${preview.daysRemaining}/${preview.totalDaysInPeriod} days remaining`,
                purpose: 'ADJUSTMENT',
                quantity: 1,
                unitPricePaisa: preview.proratedAdjustmentPaisa,
                subtotalPaisa: preview.proratedAdjustmentPaisa,
              },
            ],
          };
          newInvoices = [adjInvoice, ...newInvoices];
        } else if (preview.isCredit && preview.proratedAdjustmentPaisa > 0) {
          // Deposit into Customer Advance Khata (unearned revenue credit)
          const creditAmountPaisa = preview.proratedAdjustmentPaisa;
          const tenantAdv = newAdvances[targetTenant.id] || {
            tenantId: targetTenant.id,
            unappliedBalancePaisa: 0,
            entries: [],
          };
          const updatedUnapplied = addPaisa(tenantAdv.unappliedBalancePaisa, creditAmountPaisa);
          const advEntry = {
            id: generateUniqueId('adv-entry'),
            tenantId: targetTenant.id,
            paymentId: generateUniqueId('pay-cred'),
            type: 'DEPOSIT' as const,
            amountPaisa: creditAmountPaisa,
            balanceAfterPaisa: updatedUnapplied,
            description: `Prorated credit for subscription price decrease (${preview.daysRemaining}/${preview.totalDaysInPeriod} days)`,
            date: currentDate,
          };
          newAdvances[targetTenant.id] = {
            ...tenantAdv,
            unappliedBalancePaisa: updatedUnapplied,
            entries: [advEntry, ...tenantAdv.entries],
          };
        }
      }

      const nextSubscriptions = [...state.subscriptions];
      nextSubscriptions[targetSubIndex] = updatedSub;

      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud'),
        timestamp: new Date().toISOString(),
        actorId: 'usr-admin-01',
        actorName: trimmedActor,
        actorRole: 'SUPER_ADMIN',
        action: 'SUBSCRIPTION_PRICE_ADJUSTED',
        entity: 'Subscription',
        entityId: targetSub.id,
        details: {
          tenantId: targetSub.tenantId,
          salonName: targetTenant.name,
          oldMonthlyPaisa,
          newMonthlyPaisa,
          deltaMonthlyPaisa,
          timing,
          effectiveDate: preview.effectiveDate,
          reason: trimmedReason,
          approvedBy: approvedBy?.trim() || undefined,
          isCustomNegotiated: Boolean(isCustomNegotiated),
          proratedAdjustmentPaisa: preview.proratedAdjustmentPaisa,
        },
        type: 'billing',
      };

      return {
        ...state,
        subscriptions: nextSubscriptions,
        tenants: nextTenants,
        invoices: newInvoices,
        customerAdvances: newAdvances,
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    case 'APPLY_TEMPORARY_DISCOUNT': {
      const {
        subscriptionId,
        discountType,
        discountValue,
        startDate,
        endDate,
        reason = '',
        actor = 'Super Administrator',
        approvedBy,
      } = action.payload;

      const trimmedReason = reason.trim();
      const trimmedActor = actor.trim() || 'Super Administrator';

      if (!trimmedReason) {
        throw new Error('[Temporary Discount] A mandatory justification reason is required.');
      }
      if (!startDate || !endDate) {
        throw new Error('[Temporary Discount] Valid start and end dates are required.');
      }
      if (isDateAfter(startDate, endDate)) {
        throw new Error('[Temporary Discount] Start date cannot be after end date.');
      }

      if (discountType === 'PERCENTAGE') {
        if (!Number.isInteger(discountValue) || discountValue <= 0 || discountValue > 100) {
          throw new Error('[Temporary Discount] Percentage discount must be an integer between 1 and 100.');
        }
      } else {
        if (!Number.isInteger(discountValue) || discountValue <= 0) {
          throw new Error('[Temporary Discount] Fixed discount amount must be a positive integer amount in paisa.');
        }
        assertSafePaisa(discountValue, 'discountValue');
      }

      const targetSubIndex = state.subscriptions.findIndex((s) => s.id === subscriptionId);
      if (targetSubIndex === -1) {
        throw new Error(`[Temporary Discount] Subscription '${subscriptionId}' not found.`);
      }
      const targetSub = state.subscriptions[targetSubIndex];

      const discountId = generateUniqueId('disc');
      const tempDiscount: SubscriptionTemporaryDiscount = {
        id: discountId,
        discountType,
        discountPaisa: discountType === 'FIXED_AMOUNT' ? discountValue : 0,
        percentValue: discountType === 'PERCENTAGE' ? discountValue : undefined,
        startDate,
        endDate,
        reason: trimmedReason,
        appliedBy: trimmedActor,
        appliedAt: new Date().toISOString(),
      };

      const historyEntry: SubscriptionPriceHistoryEntry = {
        id: generateUniqueId('sph'),
        subscriptionId: targetSub.id,
        tenantId: targetSub.tenantId,
        oldMonthlyPaisa: targetSub.contractMonthlyPaisa,
        newMonthlyPaisa: targetSub.contractMonthlyPaisa,
        deltaMonthlyPaisa: 0,
        billingCycle: targetSub.billingCycle,
        effectiveDate: startDate,
        timing: 'IMMEDIATE',
        reason: `Temporary Discount Applied: ${trimmedReason} (${discountType === 'PERCENTAGE' ? `${discountValue}%` : `PKR ${(discountValue / 100).toLocaleString()}`} until ${endDate})`,
        actor: trimmedActor,
        approvedBy: approvedBy?.trim() || undefined,
        createdAt: new Date().toISOString(),
        type: 'TEMPORARY_DISCOUNT_APPLIED',
      };

      const updatedSub: Subscription = {
        ...targetSub,
        temporaryDiscount: tempDiscount,
        priceHistory: [historyEntry, ...(targetSub.priceHistory || [])],
      };

      const nextSubscriptions = [...state.subscriptions];
      nextSubscriptions[targetSubIndex] = updatedSub;

      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud'),
        timestamp: new Date().toISOString(),
        actorId: 'usr-admin-01',
        actorName: trimmedActor,
        actorRole: 'SUPER_ADMIN',
        action: 'TEMPORARY_DISCOUNT_APPLIED',
        entity: 'Subscription',
        entityId: targetSub.id,
        details: {
          tenantId: targetSub.tenantId,
          discountType,
          discountValue,
          startDate,
          endDate,
          reason: trimmedReason,
          approvedBy: approvedBy?.trim() || undefined,
        },
        type: 'billing',
      };

      return {
        ...state,
        subscriptions: nextSubscriptions,
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    case 'REMOVE_TEMPORARY_DISCOUNT': {
      const { subscriptionId, reason = '', actor = 'Super Administrator' } = action.payload;
      const trimmedReason = reason.trim() || 'Temporary discount removed';
      const trimmedActor = actor.trim() || 'Super Administrator';

      const targetSubIndex = state.subscriptions.findIndex((s) => s.id === subscriptionId);
      if (targetSubIndex === -1) {
        throw new Error(`[Temporary Discount] Subscription '${subscriptionId}' not found.`);
      }
      const targetSub = state.subscriptions[targetSubIndex];

      if (!targetSub.temporaryDiscount) {
        return state;
      }

      const historyEntry: SubscriptionPriceHistoryEntry = {
        id: generateUniqueId('sph'),
        subscriptionId: targetSub.id,
        tenantId: targetSub.tenantId,
        oldMonthlyPaisa: targetSub.contractMonthlyPaisa,
        newMonthlyPaisa: targetSub.contractMonthlyPaisa,
        deltaMonthlyPaisa: 0,
        billingCycle: targetSub.billingCycle,
        effectiveDate: state.simulationSettings.currentDate,
        timing: 'IMMEDIATE',
        reason: `Temporary Discount Removed: ${trimmedReason}`,
        actor: trimmedActor,
        createdAt: new Date().toISOString(),
        type: 'TEMPORARY_DISCOUNT_REMOVED',
      };

      const updatedSub: Subscription = {
        ...targetSub,
        temporaryDiscount: null,
        priceHistory: [historyEntry, ...(targetSub.priceHistory || [])],
      };

      const nextSubscriptions = [...state.subscriptions];
      nextSubscriptions[targetSubIndex] = updatedSub;

      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud'),
        timestamp: new Date().toISOString(),
        actorId: 'usr-admin-01',
        actorName: trimmedActor,
        actorRole: 'SUPER_ADMIN',
        action: 'TEMPORARY_DISCOUNT_REMOVED',
        entity: 'Subscription',
        entityId: targetSub.id,
        details: {
          tenantId: targetSub.tenantId,
          reason: trimmedReason,
        },
        type: 'billing',
      };

      return {
        ...state,
        subscriptions: nextSubscriptions,
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    case 'BULK_MIGRATE_PLAN_PRICING': {
      const {
        planCode,
        targetPlanVersionId,
        tenantIds,
        reason = '',
        actor = 'Super Administrator',
      } = action.payload;

      const trimmedReason = reason.trim();
      const trimmedActor = actor.trim() || 'Super Administrator';
      const currentDate = state.simulationSettings.currentDate;

      if (!trimmedReason) {
        throw new Error('[Bulk Plan Migration] A mandatory migration reason is required.');
      }
      if (!Array.isArray(tenantIds) || tenantIds.length === 0) {
        throw new Error('[Bulk Plan Migration] At least one tenant must be selected for migration.');
      }

      const plan = (state.plans || []).find((p) => p.code === planCode);
      if (!plan) {
        throw new Error(`[Bulk Plan Migration] Plan '${planCode}' not found.`);
      }

      const targetVersion = (plan.versions || []).find((v) => v.id === targetPlanVersionId);
      if (!targetVersion) {
        throw new Error(`[Bulk Plan Migration] Target plan version '${targetPlanVersionId}' not found.`);
      }

      const tenantIdSet = new Set(tenantIds);
      let updatedCount = 0;
      const newAuditEvents: PlatformAuditEvent[] = [];

      const nextSubscriptions = state.subscriptions.map((sub) => {
        if (!tenantIdSet.has(sub.tenantId) || sub.planCode !== planCode) {
          return sub;
        }
        if (sub.status === 'CANCELLED' || sub.status === 'EXPIRED') {
          return sub;
        }

        const extraBranches = sub.extraBranches || 0;
        const newMonthlyPaisa = addPaisa(
          targetVersion.monthlyPricePaisa,
          extraBranches * targetVersion.extraBranchMonthlyPricePaisa
        );
        const oldMonthlyPaisa = sub.contractMonthlyPaisa;
        const deltaMonthlyPaisa = newMonthlyPaisa - oldMonthlyPaisa;

        const historyEntry: SubscriptionPriceHistoryEntry = {
          id: generateUniqueId('sph'),
          subscriptionId: sub.id,
          tenantId: sub.tenantId,
          oldMonthlyPaisa,
          newMonthlyPaisa,
          deltaMonthlyPaisa,
          billingCycle: sub.billingCycle,
          effectiveDate: currentDate,
          timing: 'IMMEDIATE',
          reason: `Bulk Migration to ${plan.name} v${targetVersion.versionNumber}: ${trimmedReason}`,
          actor: trimmedActor,
          createdAt: new Date().toISOString(),
          type: 'GLOBAL_MIGRATION',
        };

        updatedCount += 1;

        newAuditEvents.push({
          id: generateUniqueId('aud'),
          timestamp: new Date().toISOString(),
          actorId: 'usr-admin-01',
          actorName: trimmedActor,
          actorRole: 'SUPER_ADMIN',
          action: 'SUBSCRIPTION_PRICE_MIGRATED',
          entity: 'Subscription',
          entityId: sub.id,
          details: {
            tenantId: sub.tenantId,
            planCode,
            targetPlanVersionId,
            targetVersionNumber: targetVersion.versionNumber,
            oldMonthlyPaisa,
            newMonthlyPaisa,
            deltaMonthlyPaisa,
            reason: trimmedReason,
          },
          type: 'subscription',
        });

        return {
          ...sub,
          planVersionId: targetVersion.id,
          contractMonthlyPaisa: newMonthlyPaisa,
          priceHistory: [historyEntry, ...(sub.priceHistory || [])],
        };
      });

      const nextTenants = state.tenants.map((t) => {
        if (!tenantIdSet.has(t.id) || t.contractPlanCode !== planCode) {
          return t;
        }
        const extraBranches = t.branchesCount > 1 ? t.branchesCount - 1 : 0;
        const newMonthlyPaisa = addPaisa(
          targetVersion.monthlyPricePaisa,
          extraBranches * targetVersion.extraBranchMonthlyPricePaisa
        );
        return {
          ...t,
          contractPlanVersionId: targetVersion.id,
          contractMonthlyPaisa: newMonthlyPaisa,
        };
      });

      const summaryAuditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud'),
        timestamp: new Date().toISOString(),
        actorId: 'usr-admin-01',
        actorName: trimmedActor,
        actorRole: 'SUPER_ADMIN',
        action: 'BULK_PLAN_PRICING_MIGRATED',
        entity: 'Plan',
        entityId: plan.id,
        details: {
          planCode,
          targetPlanVersionId,
          targetVersionNumber: targetVersion.versionNumber,
          migratedTenantsCount: updatedCount,
          reason: trimmedReason,
        },
        type: 'plan',
      };

      return {
        ...state,
        subscriptions: nextSubscriptions,
        tenants: nextTenants,
        auditEvents: [summaryAuditEvent, ...newAuditEvents, ...state.auditEvents],
      };
    }

    case 'RECORD_AUDIT_EVENT': {
      const { event } = action.payload;
      return {
        ...state,
        auditEvents: [event, ...state.auditEvents],
      };
    }

    // ========================================================================
    // 9. SIMULATION DATE ADVANCEMENT
    // ========================================================================
    case 'EVALUATE_SUBSCRIPTION_LIFECYCLE': {
      const targetDate = action.payload?.asOfDate || state.simulationSettings.currentDate;
      return evaluateSubscriptionLifecycleInternal(state, targetDate);
    }

    case 'SET_SIMULATION_DATE': {
      const { newDate } = action.payload;

      const stateWithNewDate: PlatformState = {
        ...state,
        simulationSettings: {
          ...state.simulationSettings,
          currentDate: newDate,
        },
      };

      return evaluateSubscriptionLifecycleInternal(stateWithNewDate, newDate);
    }

    case 'ADVANCE_SIMULATION_DAYS': {
      const { days } = action.payload;
      const newDate = addDays(state.simulationSettings.currentDate, days);
      return platformReducer(state, { type: 'SET_SIMULATION_DATE', payload: { newDate } });
    }

    // ========================================================================
    // 10. SAAS PLANS & CATALOGUE VERSIONING COMMANDS
    // ========================================================================
    case 'CREATE_PLAN_DRAFT': {
      const { planCode, actor } = action.payload;
      const plans = state.plans || JSON.parse(JSON.stringify(SEED_PLANS));
      const planIndex = plans.findIndex((p: Plan) => p.code === planCode);
      if (planIndex === -1) {
        throw new Error(`Plan with code '${planCode}' not found in catalogue.`);
      }
      const plan = plans[planIndex];

      // Prevent Draft Overwriting: If a draft already exists, preserve staged changes and safely return state unchanged.
      if (plan.draftVersion) {
        return state;
      }

      const nextVersionNumber = (plan.versions.reduce((max: number, v: PlanVersion) => Math.max(max, v.versionNumber), 0) || plan.currentVersion.versionNumber) + 1;
      const draft: PlanVersion = {
        ...JSON.parse(JSON.stringify(plan.currentVersion)),
        id: `ver-${plan.code.toLowerCase()}-v${nextVersionNumber}-draft`,
        versionNumber: nextVersionNumber,
        name: `${plan.name} v${nextVersionNumber}.0`,
        effectiveFrom: state.simulationSettings.currentDate,
        isActive: true,
        changeReason: '',
        publishedBy: actor || 'Super Administrator',
        publishedAt: undefined,
      };
      const updatedPlan: Plan = {
        ...plan,
        draftVersion: draft,
      };
      const newPlans = [...plans];
      newPlans[planIndex] = updatedPlan;
      return {
        ...state,
        plans: newPlans,
      };
    }

    case 'UPDATE_PLAN_DRAFT': {
      const { planCode, draft } = action.payload;
      const plans = state.plans || JSON.parse(JSON.stringify(SEED_PLANS));
      const planIndex = plans.findIndex((p: Plan) => p.code === planCode);
      if (planIndex === -1) {
        throw new Error(`Plan with code '${planCode}' not found.`);
      }
      const plan = plans[planIndex];
      if (!plan.draftVersion) {
        throw new Error(`Cannot update draft for '${planCode}': no active draft exists. Create a draft first.`);
      }

      const rawDraft = draft as Record<string, unknown>;
      if (rawDraft.maxBranches !== undefined) {
        if (plan.code === 'BASIC' && rawDraft.maxBranches !== 1) {
          throw new Error('Basic plan cannot allow more than 1 branch.');
        }
      }

      // Reject unauthorized identity & capability fields at runtime
      const FORBIDDEN_FIELDS = [
        'id', 'planCode', 'versionNumber', 'publishedBy', 'publishedAt',
        'isActive', 'allowedModules', 'maxBranches', 'maxStaff', 'maxDevices'
      ];
      const ALLOWED_COMMERCIAL_DRAFT_FIELDS = [
        'monthlyPricePaisa',
        'annualPricePaisa',
        'setupFeePaisa',
        'includedBranches',
        'extraBranchMonthlyPricePaisa',
        'effectiveFrom',
        'changeReason',
      ];

      for (const key of Object.keys(draft)) {
        if (FORBIDDEN_FIELDS.includes(key)) {
          throw new Error(`Unauthorized modification of protected plan identity or capability field '${key}'. Only commercial pricing fields may be updated in drafts.`);
        }
        if (!ALLOWED_COMMERCIAL_DRAFT_FIELDS.includes(key)) {
          throw new Error(`Unauthorized or unknown commercial draft field '${key}'. Only approved commercial pricing fields may be updated in commercial drafts.`);
        }
      }

      // Defect A & B validations:
      if (plan.code === 'BASIC') {
        if (draft.includedBranches !== undefined && draft.includedBranches !== 1) {
          throw new Error('Basic plan must have exactly 1 included branch.');
        }
        if (draft.extraBranchMonthlyPricePaisa !== undefined && draft.extraBranchMonthlyPricePaisa !== 0) {
          throw new Error('Additional branches are strictly disallowed on the Basic plan.');
        }
      }

      if (draft.includedBranches !== undefined) {
        if (!Number.isInteger(draft.includedBranches) || draft.includedBranches < 1) {
          throw new Error('Included branches must be an integer of at least 1.');
        }
      }

      // Input validations:
      if (draft.monthlyPricePaisa !== undefined) {
        assertSafePaisa(draft.monthlyPricePaisa, 'monthlyPricePaisa');
        if (draft.monthlyPricePaisa < 0) {
          throw new Error('Monthly subscription price cannot be negative.');
        }
      }
      if (draft.annualPricePaisa !== undefined) {
        assertSafePaisa(draft.annualPricePaisa, 'annualPricePaisa');
        if (draft.annualPricePaisa < 0) {
          throw new Error('Annual subscription price cannot be negative.');
        }
      }
      if (draft.setupFeePaisa !== undefined) {
        assertSafePaisa(draft.setupFeePaisa, 'setupFeePaisa');
        if (draft.setupFeePaisa < 0) {
          throw new Error('One-time setup fee cannot be negative.');
        }
      }
      if (draft.extraBranchMonthlyPricePaisa !== undefined) {
        assertSafePaisa(draft.extraBranchMonthlyPricePaisa, 'extraBranchMonthlyPricePaisa');
        if (draft.extraBranchMonthlyPricePaisa < 0) {
          throw new Error('Extra branch price cannot be negative.');
        }
      }
      if (draft.effectiveFrom !== undefined) {
        parseISODate(draft.effectiveFrom);
      }

      const updatedDraft: PlanVersion = {
        ...plan.draftVersion,
        ...draft,
      };

      if (updatedDraft.maxBranches !== undefined && updatedDraft.includedBranches > updatedDraft.maxBranches) {
        throw new Error('Included branches cannot exceed maximum branches limit.');
      }

      const updatedPlan: Plan = {
        ...plan,
        draftVersion: updatedDraft,
      };
      const newPlans = [...plans];
      newPlans[planIndex] = updatedPlan;
      return {
        ...state,
        plans: newPlans,
      };
    }

    case 'UPDATE_PLAN_ENTITLEMENTS_DRAFT': {
      const { planCode, allowedModules, actor = 'Super Administrator' } = action.payload;
      const plans = state.plans || JSON.parse(JSON.stringify(SEED_PLANS));
      const planIndex = plans.findIndex((p: Plan) => p.code === planCode);
      if (planIndex === -1) {
        throw new Error(`Plan with code '${planCode}' not found.`);
      }
      const plan = plans[planIndex];
      if (!plan.draftVersion) {
        throw new Error(`Cannot update entitlements for '${planCode}': no active draft exists. Create a draft first.`);
      }

      if (!Array.isArray(allowedModules)) {
        throw new Error('Allowed modules must be an array of feature keys.');
      }

      // Check for duplicate keys
      const seenKeys = new Set<string>();
      for (const key of allowedModules) {
        if (seenKeys.has(key)) {
          throw new Error(`Duplicate feature key '${key}' detected in entitlements update.`);
        }
        seenKeys.add(key);
      }

      // Check for unknown keys against ALL_FEATURE_MODULES
      const validFeatureKeys = new Set(ALL_FEATURE_MODULES.map((m) => m.key));
      for (const key of allowedModules) {
        if (!validFeatureKeys.has(key as FeatureKey)) {
          throw new Error(`Unknown feature key '${key}'. Must be one of the 20 approved feature modules.`);
        }
      }

      // Sort deterministically according to ALL_FEATURE_MODULES canonical index order
      const canonicalSortedModules = ALL_FEATURE_MODULES
        .filter((m) => seenKeys.has(m.key))
        .map((m) => m.key);

      const updatedDraft: PlanVersion = {
        ...plan.draftVersion,
        allowedModules: canonicalSortedModules,
      };

      const updatedPlan: Plan = {
        ...plan,
        draftVersion: updatedDraft,
      };
      const newPlans = [...plans];
      newPlans[planIndex] = updatedPlan;

      return {
        ...state,
        plans: newPlans,
      };
    }

    case 'UPDATE_PLAN_QUOTAS_DRAFT': {
      const { planCode, quotas, actor = 'Super Administrator' } = action.payload;
      const plans = state.plans || JSON.parse(JSON.stringify(SEED_PLANS));
      const planIndex = plans.findIndex((p: Plan) => p.code === planCode);
      if (planIndex === -1) {
        throw new Error(`Plan with code '${planCode}' not found.`);
      }
      const plan = plans[planIndex];
      if (!plan.draftVersion) {
        throw new Error(`Cannot update quotas for '${planCode}': no active draft exists. Create a draft first.`);
      }

      const quotaChanges = quotas || {
        maxBranches: action.payload.maxBranches,
        maxStaff: action.payload.maxStaff,
        maxDevices: action.payload.maxDevices,
      };

      const updatedDraft = { ...plan.draftVersion };
      if (quotaChanges.maxBranches !== undefined) {
        if (!Number.isInteger(quotaChanges.maxBranches) || quotaChanges.maxBranches < 1) {
          throw new Error('Maximum branches must be an integer of at least 1.');
        }
        if (plan.code === 'BASIC' && quotaChanges.maxBranches !== 1) {
          throw new Error('Basic plan cannot allow more than 1 branch (strictly restricted to 1 branch).');
        }
        updatedDraft.maxBranches = quotaChanges.maxBranches;
      }
      if (quotaChanges.maxStaff !== undefined) {
        if (!Number.isInteger(quotaChanges.maxStaff) || quotaChanges.maxStaff < 1) {
          throw new Error('Maximum staff must be an integer of at least 1.');
        }
        updatedDraft.maxStaff = quotaChanges.maxStaff;
      }
      if (quotaChanges.maxDevices !== undefined) {
        if (!Number.isInteger(quotaChanges.maxDevices) || quotaChanges.maxDevices < 1) {
          throw new Error('Maximum devices must be an integer of at least 1.');
        }
        updatedDraft.maxDevices = quotaChanges.maxDevices;
      }

      if (updatedDraft.maxBranches !== undefined && updatedDraft.includedBranches > updatedDraft.maxBranches) {
        throw new Error('Included branches cannot exceed maximum branches limit.');
      }

      const updatedPlan: Plan = {
        ...plan,
        draftVersion: updatedDraft,
      };
      const newPlans = [...plans];
      newPlans[planIndex] = updatedPlan;

      return {
        ...state,
        plans: newPlans,
      };
    }

    case 'DISCARD_PLAN_DRAFT': {
      const { planCode } = action.payload;
      const plans = state.plans || JSON.parse(JSON.stringify(SEED_PLANS));
      const planIndex = plans.findIndex((p: Plan) => p.code === planCode);
      if (planIndex === -1) {
        throw new Error(`Plan with code '${planCode}' not found.`);
      }
      const plan = plans[planIndex];
      const updatedPlan: Plan = {
        ...plan,
        draftVersion: null,
      };
      const newPlans = [...plans];
      newPlans[planIndex] = updatedPlan;
      return {
        ...state,
        plans: newPlans,
      };
    }

    case 'PUBLISH_PLAN_VERSION': {
      const {
        planCode,
        effectiveFrom,
        changeReason,
        actor,
        draftChanges,
        entitlementChanges,
        quotaChanges,
      } = action.payload;
      const plans = state.plans || JSON.parse(JSON.stringify(SEED_PLANS));
      const planIndex = plans.findIndex((p: Plan) => p.code === planCode);
      if (planIndex === -1) {
        throw new Error(`Plan with code '${planCode}' not found.`);
      }
      const plan = plans[planIndex];
      if (!plan.draftVersion) {
        throw new Error(`Cannot publish version for '${planCode}': no active draft exists.`);
      }

      // If draftChanges provided, validate & merge them first atomically
      let workingDraft = { ...plan.draftVersion };
      if (draftChanges) {
        const FORBIDDEN_FIELDS = [
          'id', 'planCode', 'versionNumber', 'publishedBy', 'publishedAt',
          'isActive', 'allowedModules', 'maxBranches', 'maxStaff', 'maxDevices'
        ];
        const ALLOWED_COMMERCIAL_DRAFT_FIELDS = [
          'monthlyPricePaisa',
          'annualPricePaisa',
          'setupFeePaisa',
          'includedBranches',
          'extraBranchMonthlyPricePaisa',
          'effectiveFrom',
          'changeReason',
        ];
        for (const key of Object.keys(draftChanges)) {
          if (FORBIDDEN_FIELDS.includes(key)) {
            throw new Error(`Unauthorized modification of protected plan identity or capability field '${key}'.`);
          }
          if (!ALLOWED_COMMERCIAL_DRAFT_FIELDS.includes(key)) {
            throw new Error(`Unauthorized or unknown commercial draft field '${key}'. Only approved commercial pricing fields may be updated in commercial drafts.`);
          }
        }
        workingDraft = {
          ...workingDraft,
          ...draftChanges,
        };
      }

      // If entitlementChanges provided, validate & merge atomically
      if (entitlementChanges !== undefined) {
        if (!Array.isArray(entitlementChanges)) {
          throw new Error('Entitlement changes must be an array of feature keys.');
        }
        const seenKeys = new Set<string>();
        for (const key of entitlementChanges) {
          if (seenKeys.has(key)) {
            throw new Error(`Duplicate feature key '${key}' detected in entitlement changes.`);
          }
          seenKeys.add(key);
        }
        const validFeatureKeys = new Set(ALL_FEATURE_MODULES.map((m) => m.key));
        for (const key of entitlementChanges) {
          if (!validFeatureKeys.has(key as FeatureKey)) {
            throw new Error(`Unknown feature key '${key}'. Must be one of the 20 approved feature modules.`);
          }
        }
        // Canonical deterministic sort order
        const canonicalModules = ALL_FEATURE_MODULES
          .filter((m) => seenKeys.has(m.key))
          .map((m) => m.key);
        workingDraft = {
          ...workingDraft,
          allowedModules: canonicalModules,
        };
      }

      // If quotaChanges provided, validate & merge atomically
      if (quotaChanges !== undefined) {
        if (quotaChanges.maxBranches !== undefined) {
          if (!Number.isInteger(quotaChanges.maxBranches) || quotaChanges.maxBranches < 1) {
            throw new Error('Maximum branches must be an integer of at least 1.');
          }
          if (plan.code === 'BASIC' && quotaChanges.maxBranches !== 1) {
            throw new Error('Basic plan cannot allow more than 1 branch.');
          }
          workingDraft.maxBranches = quotaChanges.maxBranches;
        }
        if (quotaChanges.maxStaff !== undefined) {
          if (!Number.isInteger(quotaChanges.maxStaff) || quotaChanges.maxStaff < 1) {
            throw new Error('Maximum staff must be an integer of at least 1.');
          }
          workingDraft.maxStaff = quotaChanges.maxStaff;
        }
        if (quotaChanges.maxDevices !== undefined) {
          if (!Number.isInteger(quotaChanges.maxDevices) || quotaChanges.maxDevices < 1) {
            throw new Error('Maximum devices must be an integer of at least 1.');
          }
          workingDraft.maxDevices = quotaChanges.maxDevices;
        }
      }

      if (!changeReason || changeReason.trim().length === 0) {
        throw new Error('A mandatory change reason is required to publish a new plan version.');
      }
      if (!effectiveFrom) {
        throw new Error('A valid effective-from date is required to publish a new plan version.');
      }
      parseISODate(effectiveFrom);

      assertSafePaisa(workingDraft.monthlyPricePaisa, 'monthlyPricePaisa');
      assertSafePaisa(workingDraft.annualPricePaisa, 'annualPricePaisa');
      assertSafePaisa(workingDraft.setupFeePaisa, 'setupFeePaisa');
      assertSafePaisa(workingDraft.extraBranchMonthlyPricePaisa, 'extraBranchMonthlyPricePaisa');

      if (
        workingDraft.monthlyPricePaisa < 0 ||
        workingDraft.annualPricePaisa < 0 ||
        workingDraft.setupFeePaisa < 0 ||
        workingDraft.extraBranchMonthlyPricePaisa < 0
      ) {
        throw new Error('Commercial prices and setup fees cannot be negative.');
      }
      if (plan.code === 'BASIC') {
        if (workingDraft.includedBranches !== 1) {
          throw new Error('Basic plan must have exactly 1 included branch.');
        }
        if (workingDraft.extraBranchMonthlyPricePaisa !== 0) {
          throw new Error('Additional branches are strictly disallowed on the Basic plan.');
        }
        if (workingDraft.maxBranches !== 1) {
          throw new Error('Basic plan cannot allow more than 1 branch.');
        }
      }
      if (!Number.isInteger(workingDraft.includedBranches) || workingDraft.includedBranches < 1) {
        throw new Error('Included branches must be an integer of at least 1.');
      }
      if (workingDraft.maxBranches !== undefined && workingDraft.includedBranches > workingDraft.maxBranches) {
        throw new Error('Included branches cannot exceed maximum branches limit.');
      }

      // Check for duplicate effectiveFrom date on published versions of the same plan
      const existingSameDate = plan.versions.find((v: PlanVersion) => v.effectiveFrom === effectiveFrom);
      if (existingSameDate) {
        throw new Error(
          `A published plan version for ${plan.code} with effective date '${effectiveFrom}' already exists (v${existingSameDate.versionNumber}). Same-date conflicting versions are not permitted.`
        );
      }

      // Ensure versionNumber is unique across published versions
      if (plan.versions.some((v: PlanVersion) => v.versionNumber === workingDraft.versionNumber)) {
        throw new Error(`Version number ${workingDraft.versionNumber} has already been published for plan ${plan.code}. Version identity cannot be reused.`);
      }

      const publishedId = `ver-${plan.code.toLowerCase()}-v${workingDraft.versionNumber}`;
      if (plan.versions.some((v: PlanVersion) => v.id === publishedId)) {
        throw new Error(`Version ID ${publishedId} already exists. Plan version identity must never be reused.`);
      }

      const publishedVersion: PlanVersion = {
        ...workingDraft,
        id: publishedId,
        versionNumber: workingDraft.versionNumber,
        effectiveFrom,
        changeReason: changeReason.trim(),
        publishedBy: actor || 'Super Administrator',
        publishedAt: new Date().toISOString(),
        isActive: true,
      };

      const previousVersion = plan.currentVersion;
      const allVersions = [...plan.versions, publishedVersion];

      // Future-effective governance:
      // The new version does not become plan.currentVersion until the simulation date reaches or passes effectiveFrom!
      const asOfDate = state.simulationSettings.currentDate;
      const planWithAllVersions: Plan = { ...plan, versions: allVersions };
      const effectiveCurrentVersion = getEffectivePlanVersion(planWithAllVersions, asOfDate);

      const updatedPlan: Plan = {
        ...plan,
        currentVersion: effectiveCurrentVersion,
        versions: allVersions,
        draftVersion: null,
      };

      const newPlans = [...plans];
      newPlans[planIndex] = updatedPlan;

      // Entitlement difference analysis for audit
      const previousFeatures = previousVersion.allowedModules || [];
      const newFeatures = publishedVersion.allowedModules || [];
      const addedFeatures = newFeatures.filter((k) => !previousFeatures.includes(k));
      const removedFeatures = previousFeatures.filter((k) => !newFeatures.includes(k));

      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud-plan'),
        timestamp: new Date().toISOString(),
        actorId: actor || 'usr-admin-01',
        actorName: actor || 'Super Administrator',
        actorRole: 'SUPER_ADMIN',
        action: 'PLAN_VERSION_PUBLISHED',
        entity: 'PlanVersion',
        entityId: publishedId,
        details: {
          planCode: plan.code,
          versionNumber: publishedVersion.versionNumber,
          previousMonthlyPaisa: previousVersion.monthlyPricePaisa,
          newMonthlyPaisa: publishedVersion.monthlyPricePaisa,
          previousAnnualPaisa: previousVersion.annualPricePaisa,
          newAnnualPaisa: publishedVersion.annualPricePaisa,
          previousSetupFeePaisa: previousVersion.setupFeePaisa,
          newSetupFeePaisa: publishedVersion.setupFeePaisa,
          previousFeatureCount: previousFeatures.length,
          newFeatureCount: newFeatures.length,
          addedFeatures,
          removedFeatures,
          previousMaxBranches: previousVersion.maxBranches,
          newMaxBranches: publishedVersion.maxBranches,
          previousMaxStaff: previousVersion.maxStaff,
          newMaxStaff: publishedVersion.maxStaff,
          previousMaxDevices: previousVersion.maxDevices,
          newMaxDevices: publishedVersion.maxDevices,
          changeReason: changeReason.trim(),
          effectiveFrom,
        },
        type: 'plan',
      };

      return {
        ...state,
        plans: newPlans,
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    case 'ARCHIVE_PLAN_FOR_NEW_SIGNUPS': {
      const { planCode, actor, reason } = action.payload;
      const plans = state.plans || JSON.parse(JSON.stringify(SEED_PLANS));
      const planIndex = plans.findIndex((p: Plan) => p.code === planCode);
      if (planIndex === -1) {
        throw new Error(`Plan with code '${planCode}' not found.`);
      }
      const plan = plans[planIndex];
      const updatedPlan: Plan = {
        ...plan,
        isArchived: true,
      };
      const newPlans = [...plans];
      newPlans[planIndex] = updatedPlan;

      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud-plan-arch'),
        timestamp: new Date().toISOString(),
        actorId: actor || 'usr-admin-01',
        actorName: actor || 'Super Administrator',
        actorRole: 'SUPER_ADMIN',
        action: 'PLAN_ARCHIVED',
        entity: 'Plan',
        entityId: plan.id,
        details: {
          planCode: plan.code,
          reason: reason || 'Archived for new signups by administrator',
        },
        type: 'plan',
      };

      return {
        ...state,
        plans: newPlans,
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    // ========================================================================
    // 12. COMPANY & SYSTEM SETTINGS COMMANDS (Batch 10A)
    // ========================================================================
    case 'UPDATE_SYSTEM_SETTINGS': {
      const { settings, actor, reason } = action.payload;
      const currentSettings = state.systemSettings || JSON.parse(JSON.stringify(DEFAULT_SYSTEM_SETTINGS));

      // Validation safeguards
      if (settings.taxAndDiscounts?.defaultTaxRatePercent !== undefined) {
        const rate = settings.taxAndDiscounts.defaultTaxRatePercent;
        if (typeof rate !== 'number' || rate < 0 || rate > 100 || isNaN(rate)) {
          throw new Error('[Settings Validation] Default sales tax rate must be a valid percentage between 0 and 100.');
        }
      }

      if (settings.billingDefaults?.gracePeriodDays !== undefined) {
        const grace = settings.billingDefaults.gracePeriodDays;
        if (typeof grace !== 'number' || grace < 0 || !Number.isInteger(grace)) {
          throw new Error('[Settings Validation] Grace period days must be a non-negative integer (0 or greater).');
        }
      }

      if (settings.billingDefaults?.invoiceLeadDays !== undefined) {
        const lead = settings.billingDefaults.invoiceLeadDays;
        if (typeof lead !== 'number' || lead < 1 || !Number.isInteger(lead)) {
          throw new Error('[Settings Validation] Invoice lead time must be an integer of at least 1 day.');
        }
      }

      if (settings.companyProfile?.tradeName !== undefined) {
        if (!settings.companyProfile.tradeName.trim()) {
          throw new Error('[Settings Validation] Company trade name cannot be empty.');
        }
      }

      if (settings.companyProfile?.supportEmail !== undefined) {
        const email = settings.companyProfile.supportEmail.trim();
        if (!email || !email.includes('@')) {
          throw new Error('[Settings Validation] Support email must be a valid email address.');
        }
      }

      // Deep merge
      const updatedSystemSettings = {
        ...currentSettings,
        companyProfile: {
          ...currentSettings.companyProfile,
          ...(settings.companyProfile || {}),
        },
        regional: {
          ...currentSettings.regional,
          ...(settings.regional || {}),
          currency: 'PKR' as const, // Invariant: sovereign PKR baseline cannot be mutated
          currencySymbol: 'PKR' as const,
        },
        taxAndDiscounts: {
          ...currentSettings.taxAndDiscounts,
          ...(settings.taxAndDiscounts || {}),
        },
        billingDefaults: {
          ...currentSettings.billingDefaults,
          ...(settings.billingDefaults || {}),
          setupFeeOneTimePolicy: true, // Invariant: setup fee is strictly one-time
        },
        invoicePreferences: {
          ...currentSettings.invoicePreferences,
          ...(settings.invoicePreferences || {}),
        },
        paymentPreferences: {
          ...currentSettings.paymentPreferences,
          ...(settings.paymentPreferences || {}),
        },
      };

      // Keep simulationSettings in sync with billing defaults
      const updatedSimulationSettings = {
        ...state.simulationSettings,
        gracePeriodDays: updatedSystemSettings.billingDefaults.gracePeriodDays,
        invoiceLeadDays: updatedSystemSettings.billingDefaults.invoiceLeadDays,
      };

      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud-sys-cfg'),
        timestamp: new Date().toISOString(),
        actorId: actor || 'usr-admin-01',
        actorName: actor || 'Super Administrator',
        actorRole: 'SUPER_ADMIN',
        action: 'SYSTEM_SETTINGS_UPDATED',
        entity: 'SystemSettings',
        entityId: 'cfg-enterprise-01',
        details: {
          changes: settings,
          reason: reason || 'Enterprise settings configuration updated by administrator',
        },
        type: 'system',
      };

      return {
        ...state,
        systemSettings: updatedSystemSettings,
        simulationSettings: updatedSimulationSettings,
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    case 'RESET_SYSTEM_SETTINGS': {
      const resetSettings = JSON.parse(JSON.stringify(DEFAULT_SYSTEM_SETTINGS));

      const updatedSimulationSettings = {
        ...state.simulationSettings,
        gracePeriodDays: resetSettings.billingDefaults.gracePeriodDays,
        invoiceLeadDays: resetSettings.billingDefaults.invoiceLeadDays,
      };

      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud-sys-reset'),
        timestamp: new Date().toISOString(),
        actorId: action.payload?.actor || 'usr-admin-01',
        actorName: action.payload?.actor || 'Super Administrator',
        actorRole: 'SUPER_ADMIN',
        action: 'SYSTEM_SETTINGS_RESET',
        entity: 'SystemSettings',
        entityId: 'cfg-enterprise-01',
        details: {
          reason: action.payload?.reason || 'Restored system configuration to canonical enterprise defaults',
        },
        type: 'system',
      };

      return {
        ...state,
        systemSettings: resetSettings,
        simulationSettings: updatedSimulationSettings,
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    // ========================================================================
    // 13. PORTAL USERS & ROLE PERMISSIONS COMMANDS (Batch 10B)
    // ========================================================================
    case 'ADD_PORTAL_USER': {
      const { user, actor, reason } = action.payload;
      const currentUsers = state.portalUsers || JSON.parse(JSON.stringify(DEFAULT_PORTAL_USERS));
      const currentActor = state.currentPortalUser || currentUsers[0];

      // 1. Validation
      if (!user.name?.trim()) {
        throw new Error('[User Validation] Full user display name is required.');
      }
      const cleanEmail = user.email?.trim().toLowerCase();
      if (!cleanEmail || !cleanEmail.includes('@') || !cleanEmail.includes('.')) {
        throw new Error('[User Validation] A valid email address is required.');
      }
      const cleanUsername = (user.username?.trim() || cleanEmail.split('@')[0]).toLowerCase();

      // 2. Uniqueness checks
      if (currentUsers.some((u: PortalUser) => u.email.toLowerCase() === cleanEmail)) {
        throw new Error(`[User Validation] A portal user with email '${cleanEmail}' already exists.`);
      }
      if (currentUsers.some((u: PortalUser) => u.username.toLowerCase() === cleanUsername)) {
        throw new Error(`[User Validation] Username '${cleanUsername}' is already taken.`);
      }

      // 3. Super Admin creation safeguard
      if (user.role === 'SUPER_ADMIN' && currentActor.role !== 'SUPER_ADMIN') {
        throw new Error('[Super Admin Safeguard] Only an active Super Administrator can provision new Super Administrator accounts.');
      }

      const now = new Date().toISOString();
      const newUser: PortalUser = {
        id: generateUniqueId('usr'),
        name: user.name.trim(),
        email: cleanEmail,
        username: cleanUsername,
        role: user.role,
        status: user.status || 'ACTIVE',
        department: user.department?.trim() || 'General Operations',
        phone: user.phone?.trim(),
        mfaEnabled: Boolean(user.mfaEnabled),
        isProtected: false,
        invitationToken: (user.status || 'ACTIVE') === 'INVITED' ? `https://salonsys.pk/auth/activate?token=sim_${cleanUsername}_${Date.now().toString(36)}` : undefined,
        invitedAt: user.status === 'INVITED' ? now : undefined,
        createdAt: now,
        updatedAt: now,
        notes: user.notes?.trim(),
      };

      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud-usr-add'),
        timestamp: now,
        actorId: actor || currentActor.id,
        actorName: actor || currentActor.name,
        actorRole: currentActor.role,
        action: 'PORTAL_USER_CREATED',
        entity: 'PortalUser',
        entityId: newUser.id,
        details: {
          name: newUser.name,
          email: newUser.email,
          role: newUser.role,
          status: newUser.status,
          department: newUser.department,
          reason: reason || 'New portal user provisioned by administrator',
        },
        type: 'system',
      };

      return {
        ...state,
        portalUsers: [...currentUsers, newUser],
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    case 'UPDATE_PORTAL_USER': {
      const { userId, updates, actor, reason } = action.payload;
      const currentUsers = state.portalUsers || JSON.parse(JSON.stringify(DEFAULT_PORTAL_USERS));
      const currentActor = state.currentPortalUser || currentUsers[0];

      const targetIndex = currentUsers.findIndex((u: PortalUser) => u.id === userId);
      if (targetIndex === -1) {
        throw new Error(`[User Validation] Portal user with ID '${userId}' not found.`);
      }
      const targetUser = currentUsers[targetIndex];

      // Safeguard: Check if actor can manage target user
      const guard = canManageUser(currentActor.role, targetUser, currentUsers);
      if (!guard.allowed) {
        throw new Error(guard.reason);
      }

      // Safeguard: Only Super Admin can promote someone to Super Admin
      if (updates.role === 'SUPER_ADMIN' && targetUser.role !== 'SUPER_ADMIN' && currentActor.role !== 'SUPER_ADMIN') {
        throw new Error('[Super Admin Safeguard] Only an active Super Administrator can promote accounts to Super Administrator.');
      }

      // Safeguard: Demoting a Super Admin
      if (targetUser.role === 'SUPER_ADMIN' && updates.role && updates.role !== 'SUPER_ADMIN') {
        if (targetUser.isProtected) {
          throw new Error('[Super Admin Safeguard] Protected root Super Administrator cannot be demoted.');
        }
        const activeSuperAdmins = currentUsers.filter((u: PortalUser) => u.role === 'SUPER_ADMIN' && u.status === 'ACTIVE');
        if (activeSuperAdmins.length <= 1) {
          throw new Error('[Super Admin Safeguard] Anti-Lockout: Cannot demote the last remaining active Super Administrator.');
        }
      }

      // Validate email uniqueness if changed
      if (updates.email) {
        const cleanEmail = updates.email.trim().toLowerCase();
        if (!cleanEmail.includes('@') || !cleanEmail.includes('.')) {
          throw new Error('[User Validation] A valid email address is required.');
        }
        if (currentUsers.some((u: PortalUser) => u.id !== userId && u.email.toLowerCase() === cleanEmail)) {
          throw new Error(`[User Validation] A portal user with email '${cleanEmail}' already exists.`);
        }
      }

      // Validate username uniqueness if changed
      if (updates.username) {
        const cleanUsername = updates.username.trim().toLowerCase();
        if (currentUsers.some((u: PortalUser) => u.id !== userId && u.username.toLowerCase() === cleanUsername)) {
          throw new Error(`[User Validation] Username '${cleanUsername}' is already taken.`);
        }
      }

      const now = new Date().toISOString();
      const updatedUser: PortalUser = {
        ...targetUser,
        ...updates,
        updatedAt: now,
      };

      const updatedUsers = [...currentUsers];
      updatedUsers[targetIndex] = updatedUser;

      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud-usr-upd'),
        timestamp: now,
        actorId: actor || currentActor.id,
        actorName: actor || currentActor.name,
        actorRole: currentActor.role,
        action: 'PORTAL_USER_UPDATED',
        entity: 'PortalUser',
        entityId: updatedUser.id,
        details: {
          updates,
          reason: reason || 'Portal user updated by administrator',
        },
        type: 'system',
      };

      // Keep currentPortalUser synchronized if self was updated
      const nextCurrentPortalUser = state.currentPortalUser?.id === userId ? updatedUser : state.currentPortalUser;

      return {
        ...state,
        portalUsers: updatedUsers,
        currentPortalUser: nextCurrentPortalUser,
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    case 'UPDATE_USER_STATUS': {
      const { userId, status, reason, actor } = action.payload;
      const currentUsers = state.portalUsers || JSON.parse(JSON.stringify(DEFAULT_PORTAL_USERS));
      const currentActor = state.currentPortalUser || currentUsers[0];

      const targetIndex = currentUsers.findIndex((u: PortalUser) => u.id === userId);
      if (targetIndex === -1) {
        throw new Error(`[User Validation] Portal user with ID '${userId}' not found.`);
      }
      const targetUser = currentUsers[targetIndex];

      // Safeguard against deactivating/restricting protected or last active Super Admin
      if (status === 'DEACTIVATED' || status === 'RESTRICTED') {
        const guard = canManageUser(currentActor.role, targetUser, currentUsers);
        if (!guard.allowed) {
          throw new Error(guard.reason);
        }
      }

      if (!reason?.trim()) {
        throw new Error('[User Validation] A mandatory operational reason is required to alter user status.');
      }

      const now = new Date().toISOString();
      const updatedUser: PortalUser = {
        ...targetUser,
        status,
        updatedAt: now,
      };

      const updatedUsers = [...currentUsers];
      updatedUsers[targetIndex] = updatedUser;

      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud-usr-sts'),
        timestamp: now,
        actorId: actor || currentActor.id,
        actorName: actor || currentActor.name,
        actorRole: currentActor.role,
        action: status === 'DEACTIVATED' ? 'PORTAL_USER_DEACTIVATED' : status === 'RESTRICTED' ? 'PORTAL_USER_RESTRICTED' : 'PORTAL_USER_ACTIVATED',
        entity: 'PortalUser',
        entityId: updatedUser.id,
        details: {
          previousStatus: targetUser.status,
          newStatus: status,
          reason: reason.trim(),
        },
        type: 'system',
      };

      const nextCurrentPortalUser = state.currentPortalUser?.id === userId ? updatedUser : state.currentPortalUser;

      return {
        ...state,
        portalUsers: updatedUsers,
        currentPortalUser: nextCurrentPortalUser,
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    case 'REISSUE_USER_INVITATION': {
      const { userId, actor } = action.payload;
      const currentUsers = state.portalUsers || JSON.parse(JSON.stringify(DEFAULT_PORTAL_USERS));
      const currentActor = state.currentPortalUser || currentUsers[0];

      const targetIndex = currentUsers.findIndex((u: PortalUser) => u.id === userId);
      if (targetIndex === -1) {
        throw new Error(`[User Validation] Portal user with ID '${userId}' not found.`);
      }
      const targetUser = currentUsers[targetIndex];

      const now = new Date().toISOString();
      const updatedUser: PortalUser = {
        ...targetUser,
        invitationToken: `https://salonsys.pk/auth/activate?token=sim_${targetUser.username}_${Date.now().toString(36)}`,
        invitedAt: now,
        updatedAt: now,
      };

      const updatedUsers = [...currentUsers];
      updatedUsers[targetIndex] = updatedUser;

      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud-usr-inv'),
        timestamp: now,
        actorId: actor || currentActor.id,
        actorName: actor || currentActor.name,
        actorRole: currentActor.role,
        action: 'USER_INVITATION_REISSUED',
        entity: 'PortalUser',
        entityId: updatedUser.id,
        details: {
          recipientEmail: targetUser.email,
          reissuedAt: now,
        },
        type: 'system',
      };

      return {
        ...state,
        portalUsers: updatedUsers,
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    case 'UPDATE_ROLE_PERMISSIONS': {
      const { role, permissions, actor, reason } = action.payload;
      const currentRolePermissions = state.rolePermissions || JSON.parse(JSON.stringify(DEFAULT_ROLE_PERMISSIONS));
      const currentActor = state.currentPortalUser || (state.portalUsers || DEFAULT_PORTAL_USERS)[0];

      // Safeguard: Super Admin permissions are permanently locked
      if (role === 'SUPER_ADMIN') {
        throw new Error('[Security Invariant] Super Administrator permissions are permanently locked and cannot be modified.');
      }

      // Safeguard: Only Super Admin and Admin can edit permissions
      if (currentActor.role !== 'SUPER_ADMIN' && currentActor.role !== 'ADMIN') {
        throw new Error('[Access Denied] Insufficient privileges: Only Administrators can configure role permissions.');
      }

      const now = new Date().toISOString();
      const updatedRolePermissions = {
        ...currentRolePermissions,
        [role]: {
          ...currentRolePermissions[role],
          permissions,
        },
      };

      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud-role-perm'),
        timestamp: now,
        actorId: actor || currentActor.id,
        actorName: actor || currentActor.name,
        actorRole: currentActor.role,
        action: 'ROLE_PERMISSIONS_UPDATED',
        entity: 'RolePermission',
        entityId: `role-${role.toLowerCase()}`,
        details: {
          role,
          reason: reason || 'Role permissions configuration modified by administrator',
        },
        type: 'system',
      };

      return {
        ...state,
        rolePermissions: updatedRolePermissions,
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    case 'RESET_ROLE_PERMISSIONS': {
      const { role, actor } = action.payload || {};
      const currentRolePermissions = state.rolePermissions || JSON.parse(JSON.stringify(DEFAULT_ROLE_PERMISSIONS));
      const currentActor = state.currentPortalUser || (state.portalUsers || DEFAULT_PORTAL_USERS)[0];

      let updatedRolePermissions;
      if (role) {
        updatedRolePermissions = {
          ...currentRolePermissions,
          [role]: JSON.parse(JSON.stringify(DEFAULT_ROLE_PERMISSIONS[role])),
        };
      } else {
        updatedRolePermissions = JSON.parse(JSON.stringify(DEFAULT_ROLE_PERMISSIONS));
      }

      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud-role-reset'),
        timestamp: new Date().toISOString(),
        actorId: actor || currentActor.id,
        actorName: actor || currentActor.name,
        actorRole: currentActor.role,
        action: 'ROLE_PERMISSIONS_RESET',
        entity: 'RolePermission',
        entityId: role ? `role-${role.toLowerCase()}` : 'all-roles',
        details: {
          role: role || 'ALL_ROLES',
          reason: 'Role permissions restored to canonical factory defaults',
        },
        type: 'system',
      };

      return {
        ...state,
        rolePermissions: updatedRolePermissions,
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    case 'SWITCH_ACTIVE_DEMO_USER': {
      const { userId } = action.payload;
      const currentUsers = state.portalUsers || DEFAULT_PORTAL_USERS;
      const target = currentUsers.find((u: PortalUser) => u.id === userId);
      if (!target) {
        throw new Error(`[User Simulation] User with ID '${userId}' not found.`);
      }

      return {
        ...state,
        currentPortalUser: target,
      };
    }

    // ========================================================================
    // 10H. INFRASTRUCTURE, HOSTING & DOMAIN COMMANDS
    // ========================================================================
    case 'ADD_INFRASTRUCTURE_PROVIDER': {
      const { provider, actor = 'Super Administrator' } = action.payload;
      const existingProviders = state.infrastructureProviders || DEFAULT_INFRASTRUCTURE_PROVIDERS;
      if (existingProviders.some((p) => p.id === provider.id || p.name.toLowerCase() === provider.name.toLowerCase())) {
        throw new Error(`[Infrastructure] Provider with ID '${provider.id}' or name '${provider.name}' already exists.`);
      }
      const newProviders = [...existingProviders, provider];
      const logEntry: InfrastructureActivityLog = {
        id: generateUniqueId('infra-log'),
        timestamp: `${state.simulationSettings.currentDate} ${new Date().toTimeString().slice(0, 5)} PKT`,
        category: 'PROVIDER',
        action: 'PROVIDER_ADDED',
        target: provider.name,
        actor,
        summary: `Added infrastructure provider ${provider.name} (${provider.providerType})`,
        details: JSON.stringify({ providerId: provider.id, providerType: provider.providerType, roles: provider.roles }),
        status: 'SUCCESS',
      };
      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud-infra-prov'),
        timestamp: new Date().toISOString(),
        actorId: 'usr-admin-01',
        actorName: actor,
        actorRole: 'SUPER_ADMIN',
        action: 'INFRASTRUCTURE_PROVIDER_ADDED',
        entity: 'InfrastructureProvider',
        entityId: provider.id,
        details: { name: provider.name, type: provider.providerType },
        type: 'system',
      };
      return {
        ...state,
        infrastructureProviders: newProviders,
        infrastructureLogs: [logEntry, ...(state.infrastructureLogs || DEFAULT_INFRASTRUCTURE_LOGS)],
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    case 'UPDATE_INFRASTRUCTURE_PROVIDER': {
      const { providerId, updates, actor = 'Super Administrator' } = action.payload;
      const existingProviders = state.infrastructureProviders || DEFAULT_INFRASTRUCTURE_PROVIDERS;
      const target = existingProviders.find((p) => p.id === providerId);
      if (!target) {
        throw new Error(`[Infrastructure] Provider '${providerId}' not found.`);
      }
      const updated: InfrastructureProvider = {
        ...target,
        ...updates,
        updatedAt: state.simulationSettings.currentDate,
      };
      const newProviders = existingProviders.map((p) => (p.id === providerId ? updated : p));
      const logEntry: InfrastructureActivityLog = {
        id: generateUniqueId('infra-log'),
        timestamp: `${state.simulationSettings.currentDate} ${new Date().toTimeString().slice(0, 5)} PKT`,
        category: 'PROVIDER',
        action: 'PROVIDER_UPDATED',
        target: target.name,
        actor,
        summary: `Updated settings for provider ${target.name}`,
        details: JSON.stringify({ providerId, updates }),
        status: 'SUCCESS',
      };
      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud-infra-prov'),
        timestamp: new Date().toISOString(),
        actorId: 'usr-admin-01',
        actorName: actor,
        actorRole: 'SUPER_ADMIN',
        action: 'INFRASTRUCTURE_PROVIDER_UPDATED',
        entity: 'InfrastructureProvider',
        entityId: providerId,
        details: { name: target.name, updates },
        type: 'system',
      };
      return {
        ...state,
        infrastructureProviders: newProviders,
        infrastructureLogs: [logEntry, ...(state.infrastructureLogs || DEFAULT_INFRASTRUCTURE_LOGS)],
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    case 'TEST_PROVIDER_CONNECTION': {
      const { providerId, actor = 'Super Administrator' } = action.payload;
      const existingProviders = state.infrastructureProviders || DEFAULT_INFRASTRUCTURE_PROVIDERS;
      const target = existingProviders.find((p) => p.id === providerId);
      if (!target) {
        throw new Error(`[Infrastructure] Provider '${providerId}' not found.`);
      }
      const updated: InfrastructureProvider = {
        ...target,
        status: 'MOCK_CONFIGURED',
        lastVerifiedAt: `${state.simulationSettings.currentDate} 12:00 PKT`,
        updatedAt: state.simulationSettings.currentDate,
      };
      const newProviders = existingProviders.map((p) => (p.id === providerId ? updated : p));
      const logEntry: InfrastructureActivityLog = {
        id: generateUniqueId('infra-log'),
        timestamp: `${state.simulationSettings.currentDate} ${new Date().toTimeString().slice(0, 5)} PKT`,
        category: 'PROVIDER',
        action: 'PROVIDER_CONNECTION_TESTED',
        target: target.name,
        actor,
        summary: `Verified mock API connection for ${target.name} (${target.providerType})`,
        details: JSON.stringify({ providerId, latencyMs: 24, status: 'CONNECTED' }),
        status: 'SUCCESS',
      };
      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud-infra-prov'),
        timestamp: new Date().toISOString(),
        actorId: 'usr-admin-01',
        actorName: actor,
        actorRole: 'SUPER_ADMIN',
        action: 'INFRASTRUCTURE_PROVIDER_TESTED',
        entity: 'InfrastructureProvider',
        entityId: providerId,
        details: { name: target.name, result: 'SUCCESS' },
        type: 'system',
      };
      return {
        ...state,
        infrastructureProviders: newProviders,
        infrastructureLogs: [logEntry, ...(state.infrastructureLogs || DEFAULT_INFRASTRUCTURE_LOGS)],
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    case 'MAP_SALON_DOMAIN': {
      const { tenantId, domain, isPrimary = false, actor = 'Super Administrator' } = action.payload;
      const existingDomains = state.salonDomains || DEFAULT_SALON_DOMAINS;
      const validation = validateCustomDomainInput(domain, tenantId, existingDomains);
      if (!validation.valid) {
        throw new Error(`[Infrastructure] ${validation.error}`);
      }
      const tenant = state.tenants.find((t) => t.id === tenantId);
      if (!tenant) {
        throw new Error(`[Infrastructure] Tenant with ID '${tenantId}' not found.`);
      }
      const normalizedDomain = validation.normalizedDomain!;
      const generatedRecords = generateDomainDnsInstructions(normalizedDomain, tenant.slug);
      const newDomain: SalonDomainMapping = {
        id: generateUniqueId('dom'),
        tenantId: tenant.id,
        tenantName: tenant.name,
        tenantSlug: tenant.slug,
        domain: normalizedDomain,
        domainType: 'CUSTOM_DOMAIN',
        isPrimary,
        verificationStatus: 'PENDING_DNS',
        sslStatus: 'PENDING_ISSUANCE',
        status: 'ACTIVE',
        lifecycleStatus: 'ACTIVE',
        hostingEnvironmentId: 'env-prod-01',
        dnsProviderId: 'prv-cloudflare-01',
        expectedDnsRecords: generatedRecords,
        expectedRecords: generatedRecords,
        createdAt: state.simulationSettings.currentDate,
        updatedAt: state.simulationSettings.currentDate,
        notes: 'Mapped custom domain awaiting DNS propagation',
      };
      const logEntry: InfrastructureActivityLog = {
        id: generateUniqueId('infra-log'),
        timestamp: `${state.simulationSettings.currentDate} ${new Date().toTimeString().slice(0, 5)} PKT`,
        category: 'DOMAIN',
        action: 'CUSTOM_DOMAIN_MAPPED',
        target: normalizedDomain,
        actor,
        summary: `Mapped custom domain ${normalizedDomain} for salon ${tenant.name}`,
        details: JSON.stringify({ domain: normalizedDomain, tenantId: tenant.id, isPrimary }),
        status: 'SUCCESS',
      };
      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud-infra-dom'),
        timestamp: new Date().toISOString(),
        actorId: 'usr-admin-01',
        actorName: actor,
        actorRole: 'SUPER_ADMIN',
        action: 'SALON_CUSTOM_DOMAIN_MAPPED',
        entity: 'SalonDomainMapping',
        entityId: newDomain.id,
        details: { domain: normalizedDomain, tenantName: tenant.name },
        type: 'tenant',
      };
      return {
        ...state,
        salonDomains: [newDomain, ...existingDomains],
        infrastructureLogs: [logEntry, ...(state.infrastructureLogs || DEFAULT_INFRASTRUCTURE_LOGS)],
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    case 'VERIFY_SALON_DOMAIN_DNS': {
      const { domainId, actor = 'Super Administrator' } = action.payload;
      const existingDomains = state.salonDomains || DEFAULT_SALON_DOMAINS;
      const target = existingDomains.find((d) => d.id === domainId);
      if (!target) {
        throw new Error(`[Infrastructure] Domain mapping '${domainId}' not found.`);
      }
      const sourceRecords = target.expectedDnsRecords || target.expectedRecords || [];
      const updatedRecords: ExpectedDnsRecord[] = sourceRecords.map((r) => ({
        ...r,
        status: 'VERIFIED',
        isConfigured: true,
        lastCheckedAt: `${state.simulationSettings.currentDate} 12:00 PKT`,
      }));
      const updatedDomain: SalonDomainMapping = {
        ...target,
        verificationStatus: 'VERIFIED',
        lastVerifiedAt: `${state.simulationSettings.currentDate} 12:00 PKT`,
        verifiedAt: `${state.simulationSettings.currentDate} 12:00 PKT`,
        sslStatus: 'ACTIVE',
        sslIssuedAt: `${state.simulationSettings.currentDate} 12:00 PKT`,
        sslExpiresAt: '2027-11-01 00:00 PKT',
        expectedDnsRecords: updatedRecords,
        expectedRecords: updatedRecords,
        updatedAt: state.simulationSettings.currentDate,
      };
      const newDomains = existingDomains.map((d) => (d.id === domainId ? updatedDomain : d));
      const logEntry: InfrastructureActivityLog = {
        id: generateUniqueId('infra-log'),
        timestamp: `${state.simulationSettings.currentDate} ${new Date().toTimeString().slice(0, 5)} PKT`,
        category: 'DNS',
        action: 'DNS_VERIFIED',
        target: target.domain,
        actor,
        summary: `DNS verified and SSL certificate provisioned for ${target.domain}`,
        details: JSON.stringify({ domainId, domain: target.domain, tenantId: target.tenantId }),
        status: 'SUCCESS',
      };
      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud-infra-dom'),
        timestamp: new Date().toISOString(),
        actorId: 'usr-admin-01',
        actorName: actor,
        actorRole: 'SUPER_ADMIN',
        action: 'SALON_DOMAIN_DNS_VERIFIED',
        entity: 'SalonDomainMapping',
        entityId: domainId,
        details: { domain: target.domain, tenantName: target.tenantName },
        type: 'tenant',
      };
      return {
        ...state,
        salonDomains: newDomains,
        infrastructureLogs: [logEntry, ...(state.infrastructureLogs || DEFAULT_INFRASTRUCTURE_LOGS)],
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    case 'SUSPEND_SALON_DOMAIN': {
      const { domainId, reason, actor = 'Super Administrator' } = action.payload;
      const existingDomains = state.salonDomains || DEFAULT_SALON_DOMAINS;
      const target = existingDomains.find((d) => d.id === domainId);
      if (!target) {
        throw new Error(`[Infrastructure] Domain mapping '${domainId}' not found.`);
      }
      if (target.domainType === 'SAAS_SUBDOMAIN') {
        throw new Error(`[Infrastructure] System SaaS subdomains cannot be suspended.`);
      }
      const updatedDomain: SalonDomainMapping = {
        ...target,
        status: 'SUSPENDED',
        lifecycleStatus: 'SUSPENDED',
        suspendedAt: `${state.simulationSettings.currentDate} 12:00 PKT`,
        suspensionReason: reason,
        updatedAt: state.simulationSettings.currentDate,
      };
      const newDomains = existingDomains.map((d) => (d.id === domainId ? updatedDomain : d));
      const logEntry: InfrastructureActivityLog = {
        id: generateUniqueId('infra-log'),
        timestamp: `${state.simulationSettings.currentDate} ${new Date().toTimeString().slice(0, 5)} PKT`,
        category: 'DOMAIN',
        action: 'DOMAIN_SUSPENDED',
        target: target.domain,
        actor,
        summary: `Custom domain ${target.domain} routing suspended: ${reason}`,
        details: JSON.stringify({ domainId, domain: target.domain, reason }),
        status: 'WARNING',
      };
      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud-infra-dom'),
        timestamp: new Date().toISOString(),
        actorId: 'usr-admin-01',
        actorName: actor,
        actorRole: 'SUPER_ADMIN',
        action: 'SALON_DOMAIN_SUSPENDED',
        entity: 'SalonDomainMapping',
        entityId: domainId,
        details: { domain: target.domain, reason },
        type: 'tenant',
      };
      return {
        ...state,
        salonDomains: newDomains,
        infrastructureLogs: [logEntry, ...(state.infrastructureLogs || DEFAULT_INFRASTRUCTURE_LOGS)],
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    case 'ACTIVATE_SALON_DOMAIN': {
      const { domainId, actor = 'Super Administrator' } = action.payload;
      const existingDomains = state.salonDomains || DEFAULT_SALON_DOMAINS;
      const target = existingDomains.find((d) => d.id === domainId);
      if (!target) {
        throw new Error(`[Infrastructure] Domain mapping '${domainId}' not found.`);
      }
      const updatedDomain: SalonDomainMapping = {
        ...target,
        status: 'ACTIVE',
        lifecycleStatus: 'ACTIVE',
        suspendedAt: undefined,
        suspensionReason: undefined,
        updatedAt: state.simulationSettings.currentDate,
      };
      const newDomains = existingDomains.map((d) => (d.id === domainId ? updatedDomain : d));
      const logEntry: InfrastructureActivityLog = {
        id: generateUniqueId('infra-log'),
        timestamp: `${state.simulationSettings.currentDate} ${new Date().toTimeString().slice(0, 5)} PKT`,
        category: 'DOMAIN',
        action: 'DOMAIN_ACTIVATED',
        target: target.domain,
        actor,
        summary: `Custom domain ${target.domain} routing reactivated`,
        details: JSON.stringify({ domainId, domain: target.domain }),
        status: 'SUCCESS',
      };
      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud-infra-dom'),
        timestamp: new Date().toISOString(),
        actorId: 'usr-admin-01',
        actorName: actor,
        actorRole: 'SUPER_ADMIN',
        action: 'SALON_DOMAIN_ACTIVATED',
        entity: 'SalonDomainMapping',
        entityId: domainId,
        details: { domain: target.domain },
        type: 'tenant',
      };
      return {
        ...state,
        salonDomains: newDomains,
        infrastructureLogs: [logEntry, ...(state.infrastructureLogs || DEFAULT_INFRASTRUCTURE_LOGS)],
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    case 'RELEASE_SALON_DOMAIN': {
      const { domainId, reason = 'Administrative domain release', actor = 'Super Administrator' } = action.payload;
      const existingDomains = state.salonDomains || DEFAULT_SALON_DOMAINS;
      const target = existingDomains.find((d) => d.id === domainId);
      if (!target) {
        throw new Error(`[Infrastructure] Domain mapping '${domainId}' not found.`);
      }
      if (target.domainType === 'SAAS_SUBDOMAIN') {
        throw new Error(`[Infrastructure] System SaaS subdomains cannot be released.`);
      }
      const newDomains = existingDomains.filter((d) => d.id !== domainId);
      const logEntry: InfrastructureActivityLog = {
        id: generateUniqueId('infra-log'),
        timestamp: `${state.simulationSettings.currentDate} ${new Date().toTimeString().slice(0, 5)} PKT`,
        category: 'DOMAIN',
        action: 'DOMAIN_RELEASED',
        target: target.domain,
        actor,
        summary: `Custom domain ${target.domain} released and mapping removed: ${reason}`,
        details: JSON.stringify({ domainId, domain: target.domain, reason }),
        status: 'WARNING',
      };
      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud-infra-dom'),
        timestamp: new Date().toISOString(),
        actorId: 'usr-admin-01',
        actorName: actor,
        actorRole: 'SUPER_ADMIN',
        action: 'SALON_DOMAIN_RELEASED',
        entity: 'SalonDomainMapping',
        entityId: domainId,
        details: { domain: target.domain, reason },
        type: 'tenant',
      };
      return {
        ...state,
        salonDomains: newDomains,
        infrastructureLogs: [logEntry, ...(state.infrastructureLogs || DEFAULT_INFRASTRUCTURE_LOGS)],
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    case 'DEPLOY_HOSTING_ENVIRONMENT': {
      const { environmentId, deploymentReference, actor = 'Super Administrator' } = action.payload;
      const existingEnvs = state.hostingEnvironments || DEFAULT_HOSTING_ENVIRONMENTS;
      const target = existingEnvs.find((e) => e.id === environmentId);
      if (!target) {
        throw new Error(`[Infrastructure] Hosting environment '${environmentId}' not found.`);
      }
      const updatedEnv: HostingEnvironment = {
        ...target,
        deploymentReference,
        lastDeployedAt: `${state.simulationSettings.currentDate} ${new Date().toTimeString().slice(0, 5)} PKT`,
        healthStatus: 'HEALTHY',
        updatedAt: state.simulationSettings.currentDate,
      };
      const newEnvs = existingEnvs.map((e) => (e.id === environmentId ? updatedEnv : e));
      const logEntry: InfrastructureActivityLog = {
        id: generateUniqueId('infra-log'),
        timestamp: `${state.simulationSettings.currentDate} ${new Date().toTimeString().slice(0, 5)} PKT`,
        category: 'DEPLOYMENT',
        action: 'ENVIRONMENT_DEPLOYED',
        target: target.name,
        actor,
        summary: `Deployed release ${deploymentReference} to ${target.name}`,
        details: JSON.stringify({ environmentId, deploymentReference }),
        status: 'SUCCESS',
      };
      const auditEvent: PlatformAuditEvent = {
        id: generateUniqueId('aud-infra-env'),
        timestamp: new Date().toISOString(),
        actorId: 'usr-admin-01',
        actorName: actor,
        actorRole: 'SUPER_ADMIN',
        action: 'HOSTING_ENVIRONMENT_DEPLOYED',
        entity: 'HostingEnvironment',
        entityId: environmentId,
        details: { environment: target.name, release: deploymentReference },
        type: 'system',
      };
      return {
        ...state,
        hostingEnvironments: newEnvs,
        infrastructureLogs: [logEntry, ...(state.infrastructureLogs || DEFAULT_INFRASTRUCTURE_LOGS)],
        auditEvents: [auditEvent, ...state.auditEvents],
      };
    }

    // ========================================================================
    // 11. DEMO RESET COMMAND
    // ========================================================================
    case 'HYDRATE_FROM_BACKEND': {
      return {
        ...state,
        ...action.payload,
      };
    }

    case 'RESET_DEMO_DATA': {
      return getInitialPlatformState();
    }

    default:
      return state;
  }
}
