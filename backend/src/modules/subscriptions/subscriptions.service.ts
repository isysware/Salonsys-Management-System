import {
  BillingCycle,
  ChangeTiming,
  DiscountType,
  Prisma,
  ScheduledChangeKind,
  SubscriptionLifecycleActionType,
  SubscriptionStatus,
  type PrismaClient,
} from '@prisma/client';
import {
  queueEmailNotification,
  renderPlanChangedEmail,
} from '../notifications/emailNotification.service.js';
import type { PlanCode } from '../../lib/planCode.js';
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../lib/errors.js';
import {
  addDays,
  addMonthsClamped,
  calculateDaysBetween,
  calculateInitialCoveragePeriod,
  isoDateToUtcDate,
  parseISODate,
  todayIsoKarachi,
  utcDateToIsoDate,
} from '../../lib/dates.js';
import {
  calculatePercentagePaisa,
  prorateDailyPaisa,
  serializePaisaDTO,
  toPaisaBigInt,
} from '../../lib/money.js';
import crypto from 'node:crypto';
import type { AuthenticatedActorContext } from '../../types/express.js';
import { recordAuditEvent } from '../audit/audit.service.js';
import { enqueueOutboxEvent } from '../integration/outbox.service.js';
import { resolveEffectivePlanVersion } from '../plans/plans.service.js';
import { createRenewalInvoiceInsideTx } from '../billing/renewals.service.js';

const PLAN_TIER_RANK: Record<string, number> = {
  BASIC: 1,
  STANDARD: 2,
  PRO: 3,
};
const getPlanTierRank = (code: string) => PLAN_TIER_RANK[code] ?? 1;

function serializeSubscriptionDto(s: {
  id: string;
  publicId: number;
  tenantId: string;
  planCode: PlanCode;
  planVersionId: string;
  status: SubscriptionStatus;
  billingCycle: BillingCycle;
  billingAnchorType: string;
  currentPeriodStart: Date;
  currentPeriodEnd: Date;
  graceUntil: Date | null;
  extraBranches: number;
  contractMonthlyPaisa: bigint;
  customBasePricePaisa: bigint | null;
  autoRenew: boolean;
  manualHold: boolean;
  isManualOverride: boolean;
  manualOverrideReason: string | null;
  suspendedAt: Date | null;
  suspensionReason: string | null;
  cancelledAt: Date | null;
  cancellationReason: string | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: s.id,
    publicId: s.publicId,
    tenantId: s.tenantId,
    planCode: s.planCode,
    planVersionId: s.planVersionId,
    status: s.status,
    billingCycle: s.billingCycle,
    billingAnchorType: s.billingAnchorType,
    currentPeriodStart: utcDateToIsoDate(s.currentPeriodStart),
    currentPeriodEnd: utcDateToIsoDate(s.currentPeriodEnd),
    graceUntil: s.graceUntil ? utcDateToIsoDate(s.graceUntil) : null,
    extraBranches: s.extraBranches,
    contractMonthlyPaisa: serializePaisaDTO(s.contractMonthlyPaisa, 'contractMonthlyPaisa'),
    customBasePricePaisa:
      s.customBasePricePaisa !== null
        ? serializePaisaDTO(s.customBasePricePaisa, 'customBasePricePaisa')
        : null,
    autoRenew: s.autoRenew,
    manualHold: s.manualHold,
    isManualOverride: s.isManualOverride,
    manualOverrideReason: s.manualOverrideReason,
    suspendedAt: s.suspendedAt?.toISOString() ?? null,
    suspensionReason: s.suspensionReason,
    cancelledAt: s.cancelledAt?.toISOString() ?? null,
    cancellationReason: s.cancellationReason,
    version: s.version,
    createdAt: s.createdAt.toISOString(),
    updatedAt: s.updatedAt.toISOString(),
  };
}

export function isDiscountActiveOnDate(
  discount: { isActive: boolean; startDate: Date; endDate: Date },
  asOfDate: string
): boolean {
  if (!discount.isActive) return false;
  const start = utcDateToIsoDate(discount.startDate);
  const end = utcDateToIsoDate(discount.endDate);
  return asOfDate >= start && asOfDate <= end;
}

export function computeDiscountDeductionPaisa(
  basePaisa: number,
  discount: {
    isActive: boolean;
    discountType: DiscountType;
    discountPaisa: bigint;
    percentValue: number | null;
    startDate: Date;
    endDate: Date;
  },
  asOfDate: string
): number {
  if (!isDiscountActiveOnDate(discount, asOfDate)) return 0;
  if (discount.discountType === 'PERCENTAGE') {
    return calculatePercentagePaisa(basePaisa, discount.percentValue ?? 0);
  }
  const fixed = serializePaisaDTO(discount.discountPaisa, 'discountPaisa');
  return Math.min(basePaisa, Math.max(0, fixed));
}

export interface ListSubscriptionsQuery {
  page: number;
  pageSize: number;
  search?: string;
  status?: SubscriptionStatus;
  planCode?: PlanCode;
  billingCycle?: BillingCycle;
  tenantId?: string;
}

export async function listSubscriptions(prisma: PrismaClient, query: ListSubscriptionsQuery) {
  const where: Prisma.SubscriptionWhereInput = {};
  if (query.status) where.status = query.status;
  if (query.planCode) where.planCode = query.planCode;
  if (query.billingCycle) where.billingCycle = query.billingCycle;
  if (query.tenantId) where.tenantId = query.tenantId;
  if (query.search?.trim()) {
    const q = query.search.trim();
    where.tenant = {
      OR: [
        { name: { contains: q, mode: 'insensitive' } },
        { slug: { contains: q, mode: 'insensitive' } },
      ],
    };
  }

  const skip = (query.page - 1) * query.pageSize;
  const [total, items] = await Promise.all([
    prisma.subscription.count({ where }),
    prisma.subscription.findMany({
      where,
      include: {
        tenant: { select: { id: true, name: true, slug: true, status: true } },
        contractSnapshot: true,
        temporaryDiscounts: { where: { isActive: true }, take: 1 },
        scheduledChanges: { where: { status: 'PENDING' }, orderBy: { effectiveDate: 'asc' } },
      },
      orderBy: [{ createdAt: 'desc' }],
      skip,
      take: query.pageSize,
    }),
  ]);

  const today = todayIsoKarachi();

  return {
    items: items.map((s) => {
      const base = serializeSubscriptionDto(s);
      const activeDiscount = s.temporaryDiscounts[0];
      const discountDeductionPaisa = activeDiscount
        ? computeDiscountDeductionPaisa(base.contractMonthlyPaisa, activeDiscount, today)
        : 0;
      return {
        ...base,
        effectiveMonthlyPaisa: Math.max(0, base.contractMonthlyPaisa - discountDeductionPaisa),
        activeDiscountDeductionPaisa: discountDeductionPaisa,
        tenant: s.tenant,
        pendingScheduledChangesCount: s.scheduledChanges.length,
      };
    }),
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    },
  };
}

export async function getSubscriptionDetail(prisma: PrismaClient, subscriptionId: string) {
  const sub = await prisma.subscription.findUnique({
    where: { id: subscriptionId },
    include: {
      tenant: {
        include: {
          branches: { where: { isActive: true } },
        },
      },
      planVersion: { include: { entitlements: true, quota: true } },
      contractSnapshot: true,
      priceHistory: { orderBy: { createdAt: 'desc' }, take: 50 },
      temporaryDiscounts: { orderBy: { createdAt: 'desc' }, take: 20 },
      scheduledChanges: { orderBy: { createdAt: 'desc' }, take: 20 },
      lifecycleHistory: { orderBy: { createdAt: 'desc' }, take: 50 },
    },
  });

  if (!sub) {
    throw new NotFoundError('Subscription was not found.', 'SUBSCRIPTION_NOT_FOUND');
  }

  const today = todayIsoKarachi();
  const baseDto = serializeSubscriptionDto(sub);
  const activeDiscount = sub.temporaryDiscounts.find((d) => isDiscountActiveOnDate(d, today));
  const discountDeductionPaisa = activeDiscount
    ? computeDiscountDeductionPaisa(baseDto.contractMonthlyPaisa, activeDiscount, today)
    : 0;

  return {
    subscription: {
      ...baseDto,
      effectiveMonthlyPaisa: Math.max(0, baseDto.contractMonthlyPaisa - discountDeductionPaisa),
      activeDiscountDeductionPaisa: discountDeductionPaisa,
    },
    tenant: {
      id: sub.tenant.id,
      name: sub.tenant.name,
      slug: sub.tenant.slug,
      status: sub.tenant.status,
      activeBranchesCount: sub.tenant.branches.length,
    },
    contractedPlanVersion: {
      id: sub.planVersion.id,
      planCode: sub.planVersion.planCode,
      versionNumber: sub.planVersion.versionNumber,
      name: sub.planVersion.name,
      monthlyPricePaisa: serializePaisaDTO(sub.planVersion.monthlyPricePaisa),
      annualPricePaisa: serializePaisaDTO(sub.planVersion.annualPricePaisa),
      setupFeePaisa: serializePaisaDTO(sub.planVersion.setupFeePaisa),
      includedBranches: sub.planVersion.includedBranches,
      extraBranchMonthlyPricePaisa: serializePaisaDTO(
        sub.planVersion.extraBranchMonthlyPricePaisa
      ),
      effectiveFrom: utcDateToIsoDate(sub.planVersion.effectiveFrom),
    },
    contractSnapshot: sub.contractSnapshot
      ? {
          id: sub.contractSnapshot.id,
          planCode: sub.contractSnapshot.planCode,
          planVersionId: sub.contractSnapshot.planVersionId,
          allowedModules: sub.contractSnapshot.allowedModules,
          maxBranches: sub.contractSnapshot.maxBranches,
          maxStaff: sub.contractSnapshot.maxStaff,
          maxDevices: sub.contractSnapshot.maxDevices,
          agreedMonthlyPricePaisa: serializePaisaDTO(sub.contractSnapshot.agreedMonthlyPricePaisa),
          agreedAnnualPricePaisa: serializePaisaDTO(sub.contractSnapshot.agreedAnnualPricePaisa),
          agreedSetupFeePaisa: serializePaisaDTO(sub.contractSnapshot.agreedSetupFeePaisa),
          extraBranchMonthlyPricePaisa: serializePaisaDTO(
            sub.contractSnapshot.extraBranchMonthlyPricePaisa
          ),
          setupFeeWaived: sub.contractSnapshot.setupFeeWaived,
          snapshotAt: sub.contractSnapshot.snapshotAt.toISOString(),
        }
      : null,
    priceHistory: sub.priceHistory.map((p) => ({
      id: p.id,
      oldMonthlyPaisa: serializePaisaDTO(p.oldMonthlyPaisa),
      newMonthlyPaisa: serializePaisaDTO(p.newMonthlyPaisa),
      deltaMonthlyPaisa: serializePaisaDTO(p.deltaMonthlyPaisa),
      billingCycle: p.billingCycle,
      effectiveDate: utcDateToIsoDate(p.effectiveDate),
      timing: p.timing,
      changeType: p.changeType,
      reason: p.reason,
      actorName: p.actorName,
      approvedBy: p.approvedBy,
      createdAt: p.createdAt.toISOString(),
    })),
    temporaryDiscounts: sub.temporaryDiscounts.map((d) => ({
      id: d.id,
      discountType: d.discountType,
      discountPaisa: serializePaisaDTO(d.discountPaisa),
      percentValue: d.percentValue,
      startDate: utcDateToIsoDate(d.startDate),
      endDate: utcDateToIsoDate(d.endDate),
      isActive: d.isActive,
      isCurrentlyEffective: isDiscountActiveOnDate(d, today),
      reason: d.reason,
      removalReason: d.removalReason,
      appliedByName: d.appliedByName,
      createdAt: d.createdAt.toISOString(),
    })),
    scheduledChanges: sub.scheduledChanges.map((sc) => ({
      id: sc.id,
      changeKind: sc.changeKind,
      targetPlanCode: sc.targetPlanCode,
      targetPlanVersionId: sc.targetPlanVersionId,
      targetExtraBranches: sc.targetExtraBranches,
      targetMonthlyPaisa:
        sc.targetMonthlyPaisa !== null ? serializePaisaDTO(sc.targetMonthlyPaisa) : null,
      effectiveDate: utcDateToIsoDate(sc.effectiveDate),
      timing: sc.timing,
      status: sc.status,
      reason: sc.reason,
      cancelledReason: sc.cancelledReason,
      appliedAt: sc.appliedAt?.toISOString() ?? null,
      createdAt: sc.createdAt.toISOString(),
    })),
    lifecycleHistory: sub.lifecycleHistory.map((h) => ({
      id: h.id,
      action: h.action,
      previousStatus: h.previousStatus,
      newStatus: h.newStatus,
      previousPeriodEnd: h.previousPeriodEnd ? utcDateToIsoDate(h.previousPeriodEnd) : null,
      newPeriodEnd: h.newPeriodEnd ? utcDateToIsoDate(h.newPeriodEnd) : null,
      graceUntil: h.graceUntil ? utcDateToIsoDate(h.graceUntil) : null,
      manualHold: h.manualHold,
      authorizedOverride: h.authorizedOverride,
      reason: h.reason,
      actorName: h.actorName,
      createdAt: h.createdAt.toISOString(),
    })),
  };
}

export async function createSubscriptionForTenant(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  input: {
    tenantId: string;
    planCode: PlanCode;
    planVersionId?: string;
    billingCycle: BillingCycle;
    billingAnchorType?: 'ANNIVERSARY' | 'FIRST_OF_MONTH' | 'CUSTOM' | 'CUSTOM_FIRST_PERIOD' | 'CALENDAR_MONTH';
    startDate?: string;
    periodEnd?: string;
    extraBranches?: number;
    agreedMonthlyPricePaisa?: number;
    setupFeeWaived?: boolean;
  }
) {
  const tenant = await prisma.tenant.findUnique({
    where: { id: input.tenantId },
    include: {
      branches: { where: { isActive: true } },
      subscriptions: {
        where: { status: { in: ['PENDING', 'TRIALING', 'ACTIVE', 'GRACE', 'PAST_DUE', 'SUSPENDED'] } },
      },
    },
  });
  if (!tenant) {
    throw new NotFoundError('Tenant was not found.', 'TENANT_NOT_FOUND');
  }
  if (tenant.status === 'CANCELLED') {
    throw new ConflictError('Cannot create subscription for a cancelled tenant.');
  }
  if (tenant.subscriptions.length > 0) {
    throw new ConflictError(
      'Tenant already has an active or non-terminal subscription contract.',
      undefined,
      'OPEN_SUBSCRIPTION_EXISTS'
    );
  }

  const plan = await prisma.plan.findUnique({
    where: { code: input.planCode },
    include: {
      versions: { include: { entitlements: true, quota: true }, orderBy: { versionNumber: 'desc' } },
      currentVersion: { include: { entitlements: true, quota: true } },
    },
  });
  if (!plan) {
    throw new NotFoundError(`Plan '${input.planCode}' not found.`, 'PLAN_NOT_FOUND');
  }
  if (plan.isArchived) {
    throw new ConflictError(`Plan '${plan.name}' is archived.`, undefined, 'PLAN_ARCHIVED');
  }

  const startDate = input.startDate || todayIsoKarachi();
  const planVersion = input.planVersionId
    ? plan.versions.find((v) => v.id === input.planVersionId)
    : resolveEffectivePlanVersion(plan.versions, startDate) || plan.currentVersion;
  if (!planVersion) {
    throw new NotFoundError('No effective plan version found.');
  }

  const extraBranches = input.extraBranches ?? 0;
  const maxBranches = planVersion.quota?.maxBranches ?? planVersion.includedBranches;
  if (plan.code === 'BASIC' && (tenant.branches.length > 1 || extraBranches > 0)) {
    throw new ValidationError('Basic plan strictly permits 1 branch.', undefined, 'BASIC_BRANCH_LIMIT');
  }
  if (tenant.branches.length > maxBranches || planVersion.includedBranches + extraBranches > maxBranches) {
    throw new ValidationError('Branch allocation exceeds plan maxBranches quota.', undefined, 'BRANCH_QUOTA_EXCEEDED');
  }

  const baseMonthlyBig =
    input.agreedMonthlyPricePaisa !== undefined
      ? toPaisaBigInt(input.agreedMonthlyPricePaisa, 'agreedMonthlyPricePaisa')
      : planVersion.monthlyPricePaisa;
  const totalMonthlyBig =
    baseMonthlyBig + BigInt(extraBranches) * planVersion.extraBranchMonthlyPricePaisa;

  const coverage = calculateInitialCoveragePeriod({
    startDate,
    billingCycle: input.billingCycle,
    billingAnchorType: input.billingAnchorType ?? 'ANNIVERSARY',
    explicitPeriodEnd: input.periodEnd,
  });

  const allowedModules = planVersion.entitlements
    .filter((e) => e.isEnabled)
    .map((e) => e.featureKey);

  const created = await prisma.$transaction(async (tx) => {
    const sub = await tx.subscription.create({
      data: {
        tenantId: tenant.id,
        planCode: plan.code,
        planVersionId: planVersion.id,
        status: 'PENDING', // Awaits Step 4 payment/settlement
        billingCycle: input.billingCycle,
        billingAnchorType: input.billingAnchorType ?? 'ANNIVERSARY',
        currentPeriodStart: isoDateToUtcDate(coverage.periodStart),
        currentPeriodEnd: isoDateToUtcDate(coverage.periodEnd),
        extraBranches,
        contractMonthlyPaisa: totalMonthlyBig,
        customBasePricePaisa: input.agreedMonthlyPricePaisa !== undefined ? baseMonthlyBig : null,
        autoRenew: true,
        manualHold: false,
        createdById: actor.userId,
      },
    });

    await tx.subscriptionContractSnapshot.create({
      data: {
        subscriptionId: sub.id,
        tenantId: tenant.id,
        planVersionId: planVersion.id,
        planCode: plan.code,
        allowedModules,
        entitlementMode: planVersion.entitlementMode,
        registryVersion: planVersion.registryVersion,
        pageEntitlementKeys: planVersion.pageEntitlementKeys as Prisma.InputJsonValue,
        maxBranches,
        maxStaff: planVersion.quota?.maxStaff ?? 8,
        maxDevices: planVersion.quota?.maxDevices ?? 1,
        agreedMonthlyPricePaisa: baseMonthlyBig,
        agreedAnnualPricePaisa: planVersion.annualPricePaisa,
        agreedSetupFeePaisa: input.setupFeeWaived ? 0n : planVersion.setupFeePaisa,
        extraBranchMonthlyPricePaisa: planVersion.extraBranchMonthlyPricePaisa,
        setupFeeWaived: Boolean(input.setupFeeWaived),
      },
    });

    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: 'SUBSCRIPTION_CREATED',
      entity: 'Subscription',
      entityId: sub.id,
      eventType: 'subscription',
      details: {
        tenantId: tenant.id,
        planCode: plan.code,
        planVersionId: planVersion.id,
        status: sub.status,
        contractMonthlyPaisa: serializePaisaDTO(sub.contractMonthlyPaisa),
      },
      ipAddress: actor.ipAddress,
      correlationId: actor.correlationId,
    });

    return sub;
  });

  return serializeSubscriptionDto(created);
}

export async function manageSubscriptionLifecycle(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  subscriptionId: string,
  input: {
    action: SubscriptionLifecycleActionType;
    reason?: string;
    graceDays?: number;
    graceUntil?: string;
    manualHold?: boolean;
    authorizedOverride?: boolean;
    billingCycle?: BillingCycle;
    asOfDate?: string;
  }
) {
  const asOfDate = input.asOfDate || todayIsoKarachi();
  parseISODate(asOfDate);
  const trimmedReason = (input.reason ?? '').trim();

  if (
    (input.action === 'SUSPEND' ||
      input.action === 'REACTIVATE' ||
      input.action === 'CANCEL' ||
      input.action === 'TOGGLE_HOLD' ||
      input.action === 'SET_PAST_DUE' ||
      input.action === 'CHANGE_BILLING_CYCLE') &&
    !trimmedReason
  ) {
    throw new ValidationError(
      `A non-empty reason is required for lifecycle action '${input.action}'.`,
      undefined,
      'MISSING_LIFECYCLE_REASON'
    );
  }

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "subscriptions" WHERE id = ${subscriptionId}::uuid FOR UPDATE`;

    const sub = await tx.subscription.findUnique({
      where: { id: subscriptionId },
      include: { tenant: true, contractSnapshot: true },
    });
    if (!sub) {
      throw new NotFoundError('Subscription was not found.', 'SUBSCRIPTION_NOT_FOUND');
    }

    const periodEndIso = utcDateToIsoDate(sub.currentPeriodEnd);
    const graceUntilIso = sub.graceUntil ? utcDateToIsoDate(sub.graceUntil) : null;
    const now = new Date();

    let nextStatus = sub.status;
    let nextGraceUntil = sub.graceUntil;
    let nextManualHold = sub.manualHold;
    let nextManualReason = sub.manualOverrideReason;
    let nextBillingCycle = sub.billingCycle;
    let nextTenantStatus = sub.tenant.status;
    let nextSuspendedAt = sub.suspendedAt;
    let nextSuspensionReason = sub.suspensionReason;
    let nextCancelledAt = sub.cancelledAt;
    let nextCancellationReason = sub.cancellationReason;
    let isManualOverride = sub.isManualOverride;

    switch (input.action) {
      case 'GRANT_GRACE': {
        if (sub.status === 'CANCELLED') {
          throw new ConflictError('Cannot grant grace to a cancelled subscription.');
        }
        if ((sub.status === 'SUSPENDED' || sub.tenant.status === 'SUSPENDED') && !input.authorizedOverride) {
          throw new ConflictError(
            'Cannot grant grace to a suspended subscription without authorized administrative override.',
            undefined,
            'AUTHORIZED_OVERRIDE_REQUIRED'
          );
        }
        const computedGrace = input.graceUntil
          ? input.graceUntil
          : addDays(periodEndIso > asOfDate ? periodEndIso : asOfDate, input.graceDays ?? 3);
        parseISODate(computedGrace);
        if (computedGrace < asOfDate) {
          throw new ValidationError('Grace deadline cannot be in the past.');
        }

        nextStatus = 'GRACE';
        nextGraceUntil = isoDateToUtcDate(computedGrace);
        if (sub.tenant.status === 'SUSPENDED') {
          nextTenantStatus = 'ACTIVE';
          nextSuspendedAt = null;
          nextSuspensionReason = null;
        }
        isManualOverride = Boolean(input.authorizedOverride || sub.isManualOverride);
        break;
      }

      case 'SET_PAST_DUE': {
        if (sub.status === 'CANCELLED') {
          throw new ConflictError('Cannot mark a cancelled subscription as past due.');
        }
        nextStatus = 'PAST_DUE';
        nextTenantStatus = 'PAST_DUE';
        break;
      }

      case 'TOGGLE_HOLD': {
        if (sub.status === 'CANCELLED') {
          throw new ConflictError('Cannot toggle hold on a cancelled subscription.');
        }
        nextManualHold = input.manualHold !== undefined ? input.manualHold : !sub.manualHold;
        nextManualReason = nextManualHold ? trimmedReason : null;
        break;
      }

      case 'SUSPEND': {
        if (sub.status === 'CANCELLED') {
          throw new ConflictError('Cannot suspend a cancelled subscription.');
        }
        if (sub.status === 'SUSPENDED') {
          throw new ConflictError('Subscription is already suspended.');
        }
        nextStatus = 'SUSPENDED';
        nextTenantStatus = 'SUSPENDED';
        nextSuspendedAt = now;
        nextSuspensionReason = trimmedReason;
        break;
      }

      case 'REACTIVATE': {
        if (sub.status === 'CANCELLED') {
          throw new ConflictError(
            'Cannot reactivate a cancelled subscription. A new commercial contract is required.',
            undefined,
            'SUBSCRIPTION_CANCELLED'
          );
        }
        if (sub.status === 'ACTIVE' && sub.tenant.status === 'ACTIVE') {
          throw new ConflictError('Subscription is already active.');
        }
        if (sub.status === 'PENDING' && !input.authorizedOverride) {
          const settledFirstInvoice = await tx.invoice.findFirst({
            where: {
              subscriptionId: sub.id,
              purpose: 'FIRST_INVOICE',
              status: 'PAID',
              outstandingPaisa: 0n,
            },
          });
          if (!settledFirstInvoice) {
            throw new ConflictError(
              'Pending initial subscription requires Step 4 payment clearance or explicit authorized administrative override to activate.',
              undefined,
              'PAYMENT_SETTLEMENT_REQUIRED'
            );
          }
        }

        const overdueUnpaidCount = await tx.invoice.count({
          where: {
            tenantId: sub.tenantId,
            status: { not: 'VOIDED' },
            outstandingPaisa: { gt: 0n },
            dueDate: { lt: isoDateToUtcDate(asOfDate) },
          },
        });
        if (overdueUnpaidCount > 0 && !input.authorizedOverride) {
          throw new ConflictError(
            `Cannot reactivate subscription with ${overdueUnpaidCount} unpaid overdue invoice(s) without authorized override.`,
            undefined,
            'OVERDUE_INVOICE_BLOCKS_ACTIVATION'
          );
        }

        const isCoverageExpired =
          periodEndIso < asOfDate && (!graceUntilIso || graceUntilIso < asOfDate);
        if (isCoverageExpired && !input.authorizedOverride) {
          throw new ConflictError(
            `Cannot reactivate subscription with expired coverage period (${periodEndIso}) without authorized override or renewal.`,
            undefined,
            'COVERAGE_EXPIRED'
          );
        }

        nextStatus = 'ACTIVE';
        nextTenantStatus = 'ACTIVE';
        nextSuspendedAt = null;
        nextSuspensionReason = null;
        if (input.authorizedOverride) {
          isManualOverride = true;
          nextManualReason = trimmedReason;
        }
        break;
      }

      case 'CANCEL': {
        if (sub.status === 'CANCELLED') {
          throw new ConflictError('Subscription is already cancelled.');
        }
        nextStatus = 'CANCELLED';
        nextTenantStatus = 'CANCELLED';
        nextCancelledAt = now;
        nextCancellationReason = trimmedReason;
        await tx.subscriptionScheduledChange.updateMany({
          where: { subscriptionId: sub.id, status: 'PENDING' },
          data: { status: 'CANCELLED', cancelledReason: 'Subscription cancelled' },
        });
        break;
      }

      case 'CHANGE_BILLING_CYCLE': {
        if (!input.billingCycle) {
          throw new ValidationError('Target billingCycle is required.');
        }
        if (sub.status === 'CANCELLED' || sub.status === 'EXPIRED') {
          throw new ConflictError(`Cannot change billing cycle on a ${sub.status.toLowerCase()} subscription.`);
        }
        if (input.billingCycle === sub.billingCycle) {
          throw new ConflictError(`Subscription is already on '${input.billingCycle}' cycle.`);
        }
        nextBillingCycle = input.billingCycle;
        break;
      }
    }

    const updatedSub = await tx.subscription.update({
      where: { id: sub.id },
      data: {
        status: nextStatus,
        graceUntil: nextGraceUntil,
        manualHold: nextManualHold,
        manualOverrideReason: nextManualReason,
        isManualOverride,
        billingCycle: nextBillingCycle,
        suspendedAt: nextSuspendedAt,
        suspensionReason: nextSuspensionReason,
        cancelledAt: nextCancelledAt,
        cancellationReason: nextCancellationReason,
        version: { increment: 1 },
      },
    });

    if (nextTenantStatus !== sub.tenant.status) {
      await tx.tenant.update({
        where: { id: sub.tenantId },
        data: {
          status: nextTenantStatus,
          ...(nextTenantStatus === 'SUSPENDED'
            ? { suspendedAt: now, suspensionReason: trimmedReason }
            : {}),
          ...(nextTenantStatus === 'ACTIVE'
            ? { suspendedAt: null, suspensionReason: null }
            : {}),
          ...(nextTenantStatus === 'CANCELLED'
            ? { cancelledAt: now, cancellationReason: trimmedReason }
            : {}),
          version: { increment: 1 },
        },
      });

      await tx.tenantStatusHistory.create({
        data: {
          tenantId: sub.tenantId,
          previousStatus: sub.tenant.status,
          newStatus: nextTenantStatus,
          reason: trimmedReason || `Subscription lifecycle action ${input.action}`,
          changedById: actor.userId,
          changedByName: actor.name,
        },
      });
    }

    await tx.subscriptionLifecycleHistory.create({
      data: {
        subscriptionId: sub.id,
        tenantId: sub.tenantId,
        action: input.action,
        previousStatus: sub.status,
        newStatus: nextStatus,
        previousPeriodEnd: sub.currentPeriodEnd,
        newPeriodEnd: sub.currentPeriodEnd,
        graceUntil: nextGraceUntil,
        manualHold: nextManualHold,
        authorizedOverride: Boolean(input.authorizedOverride),
        reason: trimmedReason || `Lifecycle action ${input.action}`,
        actorId: actor.userId,
        actorName: actor.name,
      },
    });

    await enqueueOutboxEvent(tx, {
      aggregateType: 'Tenant',
      aggregateId: sub.tenantId,
      eventType: 'entitlements.updated',
      correlationId: actor.correlationId,
      payload: {
        platformTenantId: sub.tenantId,
        subscriptionId: sub.id,
        lifecycleAction: input.action,
        effectiveSubscriptionStatus: nextStatus,
        subscriptionStatus: nextStatus,
        effectiveTenantStatus: nextTenantStatus,
        allowedModules: sub.contractSnapshot?.allowedModules ?? [],
      },
    });

    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: `SUBSCRIPTION_${input.action}`,
      entity: 'Subscription',
      entityId: sub.id,
      eventType: 'subscription',
      details: {
        tenantId: sub.tenantId,
        previousStatus: sub.status,
        newStatus: nextStatus,
        reason: trimmedReason,
        authorizedOverride: Boolean(input.authorizedOverride),
      },
      ipAddress: actor.ipAddress,
      correlationId: actor.correlationId,
    });

    return serializeSubscriptionDto(updatedSub);
  });
}

export async function previewPlanChange(
  prisma: PrismaClient,
  subscriptionId: string,
  input: {
    targetPlanCode: PlanCode;
    targetPlanVersionId?: string;
    targetExtraBranches?: number;
    timing: ChangeTiming;
    asOfDate?: string;
  }
) {
  const asOfDate = input.asOfDate || todayIsoKarachi();
  parseISODate(asOfDate);

  const [sub, targetPlan] = await Promise.all([
    prisma.subscription.findUnique({
      where: { id: subscriptionId },
      include: {
        tenant: {
          include: {
            branches: { where: { isActive: true } },
            invoices: { where: { status: { not: 'VOIDED' } }, select: { outstandingPaisa: true } },
          },
        },
        planVersion: { include: { entitlements: true, quota: true } },
        contractSnapshot: true,
      },
    }),
    prisma.plan.findUnique({
      where: { code: input.targetPlanCode },
      include: {
        versions: { include: { entitlements: true, quota: true }, orderBy: { versionNumber: 'desc' } },
        currentVersion: { include: { entitlements: true, quota: true } },
      },
    }),
  ]);

  if (!sub) {
    throw new NotFoundError('Subscription was not found.', 'SUBSCRIPTION_NOT_FOUND');
  }
  if (!targetPlan) {
    throw new NotFoundError(`Target plan '${input.targetPlanCode}' not found.`, 'PLAN_NOT_FOUND');
  }
  if (targetPlan.isArchived) {
    throw new ConflictError(`Target plan '${targetPlan.name}' is archived.`, undefined, 'PLAN_ARCHIVED');
  }

  const targetVersion = input.targetPlanVersionId
    ? targetPlan.versions.find((v) => v.id === input.targetPlanVersionId)
    : resolveEffectivePlanVersion(targetPlan.versions, asOfDate) || targetPlan.currentVersion;
  if (!targetVersion) {
    throw new NotFoundError('No effective target plan version found.');
  }
  if (!targetVersion.isPublished || !targetVersion.isActive) {
    throw new ConflictError(
      'Target plan version must be published and active.',
      undefined,
      'PLAN_VERSION_NOT_PUBLISHED'
    );
  }

  const currentRank = getPlanTierRank(sub.planCode);
  const targetRank = getPlanTierRank(input.targetPlanCode);
  const changeType =
    targetRank > currentRank ? 'UPGRADE' : targetRank < currentRank ? 'DOWNGRADE' : 'REVISION';

  const currentExtraBranches = sub.extraBranches;
  const targetExtraBranches =
    input.targetPlanCode === 'BASIC'
      ? 0
      : (input.targetExtraBranches ?? currentExtraBranches);

  const activeBranchesCount = sub.tenant.branches.length;
  const targetMaxBranches = targetVersion.quota?.maxBranches ?? targetVersion.includedBranches;

  let isBranchQuotaExceeded = false;
  let branchQuotaError: string | undefined;
  if (input.targetPlanCode === 'BASIC' && activeBranchesCount > 1) {
    isBranchQuotaExceeded = true;
    branchQuotaError = `Tenant operates ${activeBranchesCount} active branches, but Basic plan strictly permits max 1 branch.`;
  } else if (activeBranchesCount > targetMaxBranches || targetVersion.includedBranches + targetExtraBranches > targetMaxBranches) {
    isBranchQuotaExceeded = true;
    branchQuotaError = `Branch count exceeds target plan maxBranches (${targetMaxBranches}).`;
  }

  // Contracted snapshot pricing is used for current baseline, NOT mutated latest published prices
  const currentMonthlyRatePaisa =
    sub.contractSnapshot !== null
      ? serializePaisaDTO(sub.contractSnapshot.agreedMonthlyPricePaisa)
      : serializePaisaDTO(sub.planVersion.monthlyPricePaisa);
  const currentExtraBranchUnitPaisa =
    sub.contractSnapshot !== null
      ? serializePaisaDTO(sub.contractSnapshot.extraBranchMonthlyPricePaisa)
      : serializePaisaDTO(sub.planVersion.extraBranchMonthlyPricePaisa);

  const currentTotalMonthlyPaisa = serializePaisaDTO(sub.contractMonthlyPaisa);
  const targetMonthlyRatePaisa = serializePaisaDTO(targetVersion.monthlyPricePaisa);
  const targetExtraBranchUnitPaisa = serializePaisaDTO(targetVersion.extraBranchMonthlyPricePaisa);
  const targetTotalMonthlyPaisa =
    targetMonthlyRatePaisa + targetExtraBranches * targetExtraBranchUnitPaisa;
  const targetInvoiceAmountPaisa =
    sub.billingCycle === 'ANNUAL'
      ? serializePaisaDTO(targetVersion.annualPricePaisa) +
        targetExtraBranches * targetExtraBranchUnitPaisa * 12
      : targetTotalMonthlyPaisa;
  const monthlyDifferencePaisa = targetTotalMonthlyPaisa - currentTotalMonthlyPaisa;

  const periodStartIso = utcDateToIsoDate(sub.currentPeriodStart);
  const periodEndIso = utcDateToIsoDate(sub.currentPeriodEnd);
  const totalDaysInPeriod = calculateDaysBetween(periodStartIso, periodEndIso);
  const billingStartForPreview = input.timing === 'IMMEDIATE' ? asOfDate : periodEndIso;
  const newBillingPeriod = calculateInitialCoveragePeriod({
    startDate: billingStartForPreview,
    billingCycle: sub.billingCycle,
    billingAnchorType: sub.billingAnchorType,
  });
  const currentOutstandingPaisa = sub.tenant.invoices.reduce(
    (sum, invoice) => sum + serializePaisaDTO(invoice.outstandingPaisa),
    0
  );

  let effectiveDate = asOfDate;
  let daysElapsed = 0;
  let daysRemaining = 0;
  let proratedAdjustmentPaisa = 0;
  let isCharge = false;
  let isCredit = false;

  // Plan changes never prorate or charge the current period. Access changes are
  // immediate, while the new recurring amount becomes effective at renewal.
  effectiveDate = billingStartForPreview;
  daysElapsed = totalDaysInPeriod;

  const currentFeatures =
    sub.contractSnapshot?.allowedModules ??
    sub.planVersion.entitlements.filter((e) => e.isEnabled).map((e) => e.featureKey);
  const targetFeatures = targetVersion.entitlements
    .filter((e) => e.isEnabled)
    .map((e) => e.featureKey);

  return {
    changeType,
    currentPlanCode: sub.planCode,
    targetPlanCode: input.targetPlanCode,
    currentPlanVersionId: sub.planVersionId,
    targetPlanVersionId: targetVersion.id,
    currentMonthlyRatePaisa,
    targetMonthlyRatePaisa,
    currentExtraBranches,
    targetExtraBranches,
    currentExtraBranchUnitPaisa,
    targetExtraBranchUnitPaisa,
    currentTotalMonthlyPaisa,
    targetTotalMonthlyPaisa,
    monthlyDifferencePaisa,
    timing: input.timing,
    effectiveDate,
    totalDaysInPeriod,
    daysElapsed,
    daysRemaining,
    proratedAdjustmentPaisa,
    isCharge,
    isCredit,
    setupFeeChargedPaisa: 0, // Zero setup fee invariant on plan changes
    currentFeatures,
    targetFeatures,
    addedFeatures: targetFeatures.filter((f) => !currentFeatures.includes(f)),
    removedFeatures: currentFeatures.filter((f) => !targetFeatures.includes(f)),
    isBranchQuotaExceeded,
    branchQuotaError,
    isValid:
      !isBranchQuotaExceeded &&
      sub.status !== 'CANCELLED' &&
      !(
        sub.planCode === input.targetPlanCode &&
        sub.planVersionId === targetVersion.id &&
        currentExtraBranches === targetExtraBranches
      ),
    step4BillingDependency: {
      requiresAdjustmentInvoice: false,
      requiresDowngradeCredit: false,
      proratedAdjustmentPaisa: 0,
    },
    tenant: { id: sub.tenant.id, name: sub.tenant.name, slug: sub.tenant.slug },
    currentLimits: {
      maxBranches: sub.planVersion.quota?.maxBranches ?? sub.planVersion.includedBranches,
      maxStaff: sub.planVersion.quota?.maxStaff ?? null,
      maxDevices: sub.planVersion.quota?.maxDevices ?? null,
    },
    targetLimits: {
      maxBranches: targetMaxBranches,
      maxStaff: targetVersion.quota?.maxStaff ?? null,
      maxDevices: targetVersion.quota?.maxDevices ?? null,
    },
    usage: { activeBranches: activeBranchesCount, staff: null, devices: null },
    currentSubscriptionVersion: sub.version,
    nextRenewalDate: periodEndIso,
    billingPolicy: 'Full target recurring invoice starts immediately; no proration, unused credit, or setup fee.',
    newBillingStartDate: newBillingPeriod.periodStart,
    newRenewalDate: newBillingPeriod.periodEnd,
    newInvoiceAmountPaisa: targetInvoiceAmountPaisa,
    currentOutstandingPaisa,
    projectedOutstandingPaisa: currentOutstandingPaisa + targetInvoiceAmountPaisa,
  };
}

export async function previewPriceAdjustment(
  prisma: PrismaClient,
  subscriptionId: string,
  input: { newMonthlyPaisa: number; timing: ChangeTiming; asOfDate?: string }
) {
  const asOfDate = input.asOfDate || todayIsoKarachi();
  parseISODate(asOfDate);
  toPaisaBigInt(input.newMonthlyPaisa, 'newMonthlyPaisa');

  const sub = await prisma.subscription.findUnique({ where: { id: subscriptionId } });
  if (!sub) {
    throw new NotFoundError('Subscription was not found.', 'SUBSCRIPTION_NOT_FOUND');
  }
  if (sub.status === 'CANCELLED' || sub.status === 'EXPIRED') {
    throw new ConflictError(`Cannot adjust price for a ${sub.status.toLowerCase()} subscription.`);
  }

  const currentMonthlyPaisa = serializePaisaDTO(sub.contractMonthlyPaisa);
  const deltaMonthlyPaisa = input.newMonthlyPaisa - currentMonthlyPaisa;
  const periodStartIso = utcDateToIsoDate(sub.currentPeriodStart);
  const periodEndIso = utcDateToIsoDate(sub.currentPeriodEnd);
  const totalDaysInPeriod = calculateDaysBetween(periodStartIso, periodEndIso);

  let effectiveDate = asOfDate;
  let daysRemaining = 0;
  let proratedAdjustmentPaisa = 0;

  if (input.timing === 'NEXT_RENEWAL') {
    effectiveDate = periodEndIso;
  } else {
    daysRemaining = Math.min(totalDaysInPeriod, Math.max(0, calculateDaysBetween(asOfDate, periodEndIso)));
    if (totalDaysInPeriod > 0 && daysRemaining > 0 && deltaMonthlyPaisa !== 0) {
      const termDelta = sub.billingCycle === 'ANNUAL' ? deltaMonthlyPaisa * 12 : deltaMonthlyPaisa;
      proratedAdjustmentPaisa = prorateDailyPaisa(
        Math.abs(termDelta),
        daysRemaining,
        totalDaysInPeriod
      );
    }
  }

  return {
    currentMonthlyPaisa,
    targetMonthlyPaisa: input.newMonthlyPaisa,
    deltaMonthlyPaisa,
    timing: input.timing,
    effectiveDate,
    totalDaysInPeriod,
    daysRemaining,
    proratedAdjustmentPaisa,
    isCharge: deltaMonthlyPaisa > 0 && proratedAdjustmentPaisa > 0,
    isCredit: deltaMonthlyPaisa < 0 && proratedAdjustmentPaisa > 0,
    setupFeeChargedPaisa: 0,
  };
}

export async function applySubscriptionPriceAdjustment(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  subscriptionId: string,
  input: {
    newMonthlyPaisa: number;
    timing: ChangeTiming;
    effectiveDate?: string;
    reason: string;
    isCustomNegotiated?: boolean;
    approvedBy?: string;
  }
) {
  const newMonthlyBig = toPaisaBigInt(input.newMonthlyPaisa, 'newMonthlyPaisa');
  if (newMonthlyBig < 0n) {
    throw new ValidationError('Monthly price cannot be negative.');
  }

  const preview = await previewPriceAdjustment(prisma, subscriptionId, {
    newMonthlyPaisa: input.newMonthlyPaisa,
    timing: input.timing,
    asOfDate: input.effectiveDate,
  });

  if (preview.deltaMonthlyPaisa === 0) {
    throw new ValidationError('Target monthly price is identical to the current contracted price.');
  }

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "subscriptions" WHERE id = ${subscriptionId}::uuid FOR UPDATE`;

    const sub = await tx.subscription.findUniqueOrThrow({
      where: { id: subscriptionId },
      include: { tenant: true },
    });

    const history = await tx.subscriptionPriceHistory.create({
      data: {
        subscriptionId: sub.id,
        tenantId: sub.tenantId,
        oldMonthlyPaisa: sub.contractMonthlyPaisa,
        newMonthlyPaisa: newMonthlyBig,
        deltaMonthlyPaisa: newMonthlyBig - sub.contractMonthlyPaisa,
        billingCycle: sub.billingCycle,
        effectiveDate: isoDateToUtcDate(preview.effectiveDate),
        timing: input.timing,
        changeType: input.isCustomNegotiated ? 'CUSTOM_NEGOTIATION' : 'MANUAL_ADJUSTMENT',
        reason: input.reason.trim(),
        actorId: actor.userId,
        actorName: actor.name,
        approvedBy: input.approvedBy?.trim() || null,
      },
    });

    let scheduledChange = null;
    if (input.timing === 'IMMEDIATE') {
      await tx.subscription.update({
        where: { id: sub.id },
        data: {
          contractMonthlyPaisa: newMonthlyBig,
          customBasePricePaisa: newMonthlyBig,
          version: { increment: 1 },
        },
      });

      await tx.tenant.update({
        where: { id: sub.tenantId },
        data: {
          contractMonthlyPaisa: newMonthlyBig,
          version: { increment: 1 },
        },
      });
    } else {
      const existingPending = await tx.subscriptionScheduledChange.findFirst({
        where: {
          subscriptionId: sub.id,
          changeKind: 'PRICE_CHANGE',
          status: 'PENDING',
        },
      });
      if (existingPending) {
        throw new ConflictError(
          'A pending scheduled price change already exists for this subscription.',
          undefined,
          'SCHEDULED_CHANGE_CONFLICT'
        );
      }

      scheduledChange = await tx.subscriptionScheduledChange.create({
        data: {
          subscriptionId: sub.id,
          tenantId: sub.tenantId,
          changeKind: 'PRICE_CHANGE',
          targetMonthlyPaisa: newMonthlyBig,
          effectiveDate: isoDateToUtcDate(preview.effectiveDate),
          // An immediate change is already active; keeping this row pending
          // would make the canonical renewal builder apply the same plan
          // change a second time while generating the fresh invoice.
          timing: 'IMMEDIATE',
          status: 'APPLIED',
          reason: input.reason.trim(),
          createdById: actor.userId,
          createdByName: actor.name,
          appliedAt: new Date(),
        },
      });
    }

    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action:
        input.timing === 'IMMEDIATE'
          ? 'SUBSCRIPTION_PRICE_ADJUSTED'
          : 'SUBSCRIPTION_PRICE_CHANGE_SCHEDULED',
      entity: 'Subscription',
      entityId: sub.id,
      eventType: 'subscription',
      details: {
        tenantId: sub.tenantId,
        oldMonthlyPaisa: preview.currentMonthlyPaisa,
        newMonthlyPaisa: preview.targetMonthlyPaisa,
        timing: input.timing,
        effectiveDate: preview.effectiveDate,
        proratedAdjustmentPaisa: preview.proratedAdjustmentPaisa,
        reason: input.reason.trim(),
      },
      ipAddress: actor.ipAddress,
      correlationId: actor.correlationId,
    });

    return {
      priceHistoryId: history.id,
      scheduledChangeId: scheduledChange?.id ?? null,
      preview,
    };
  });
}

export async function applyTemporaryDiscount(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  subscriptionId: string,
  input: {
    discountType: DiscountType;
    discountValue: number;
    startDate: string;
    endDate: string;
    reason: string;
  }
) {
  parseISODate(input.startDate);
  parseISODate(input.endDate);
  if (input.startDate > input.endDate) {
    throw new ValidationError('Discount startDate cannot be after endDate.');
  }
  if (input.discountType === 'PERCENTAGE') {
    if (!Number.isInteger(input.discountValue) || input.discountValue < 1 || input.discountValue > 100) {
      throw new ValidationError('Percentage discount must be an integer between 1 and 100.');
    }
  } else {
    toPaisaBigInt(input.discountValue, 'discountValue');
    if (input.discountValue <= 0) {
      throw new ValidationError('Fixed discount amount must be a positive integer paisa value.');
    }
  }

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "subscriptions" WHERE id = ${subscriptionId}::uuid FOR UPDATE`;

    const sub = await tx.subscription.findUnique({
      where: { id: subscriptionId },
      include: { temporaryDiscounts: { where: { isActive: true } } },
    });
    if (!sub) {
      throw new NotFoundError('Subscription was not found.', 'SUBSCRIPTION_NOT_FOUND');
    }
    if (sub.status === 'CANCELLED' || sub.status === 'EXPIRED') {
      throw new ConflictError(`Cannot apply temporary discount to a ${sub.status.toLowerCase()} subscription.`);
    }
    if (sub.temporaryDiscounts.length > 0) {
      throw new ConflictError(
        'An active temporary discount already exists on this subscription. Stacking is prohibited; remove the active discount first.',
        undefined,
        'ACTIVE_DISCOUNT_ALREADY_EXISTS'
      );
    }

    const discount = await tx.subscriptionTemporaryDiscount.create({
      data: {
        subscriptionId: sub.id,
        tenantId: sub.tenantId,
        discountType: input.discountType,
        discountPaisa:
          input.discountType === 'FIXED_AMOUNT'
            ? toPaisaBigInt(input.discountValue, 'discountValue')
            : 0n,
        percentValue: input.discountType === 'PERCENTAGE' ? input.discountValue : null,
        startDate: isoDateToUtcDate(input.startDate),
        endDate: isoDateToUtcDate(input.endDate),
        isActive: true,
        reason: input.reason.trim(),
        appliedById: actor.userId,
        appliedByName: actor.name,
      },
    });

    await tx.subscriptionPriceHistory.create({
      data: {
        subscriptionId: sub.id,
        tenantId: sub.tenantId,
        oldMonthlyPaisa: sub.contractMonthlyPaisa,
        newMonthlyPaisa: sub.contractMonthlyPaisa,
        deltaMonthlyPaisa: 0n,
        billingCycle: sub.billingCycle,
        effectiveDate: isoDateToUtcDate(input.startDate),
        timing: 'IMMEDIATE',
        changeType: 'TEMPORARY_DISCOUNT_APPLIED',
        reason: input.reason.trim(),
        actorId: actor.userId,
        actorName: actor.name,
      },
    });

    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: 'TEMPORARY_DISCOUNT_APPLIED',
      entity: 'SubscriptionTemporaryDiscount',
      entityId: discount.id,
      eventType: 'subscription',
      details: {
        subscriptionId: sub.id,
        discountType: discount.discountType,
        discountValue: input.discountValue,
        startDate: input.startDate,
        endDate: input.endDate,
        reason: input.reason.trim(),
      },
      ipAddress: actor.ipAddress,
      correlationId: actor.correlationId,
    });

    return {
      id: discount.id,
      subscriptionId: discount.subscriptionId,
      discountType: discount.discountType,
      discountPaisa: serializePaisaDTO(discount.discountPaisa),
      percentValue: discount.percentValue,
      startDate: utcDateToIsoDate(discount.startDate),
      endDate: utcDateToIsoDate(discount.endDate),
      isActive: discount.isActive,
      reason: discount.reason,
    };
  });
}

export async function removeTemporaryDiscount(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  subscriptionId: string,
  discountId: string,
  reason?: string
) {
  const discount = await prisma.subscriptionTemporaryDiscount.findFirst({
    where: { id: discountId, subscriptionId },
    include: { subscription: true },
  });
  if (!discount) {
    throw new NotFoundError('Temporary discount was not found.', 'DISCOUNT_NOT_FOUND');
  }
  if (!discount.isActive) {
    throw new ConflictError('Temporary discount is already inactive.');
  }

  await prisma.$transaction(async (tx) => {
    await tx.subscriptionTemporaryDiscount.update({
      where: { id: discount.id },
      data: {
        isActive: false,
        removedAt: new Date(),
        removalReason: reason?.trim() || 'Removed by administrator',
      },
    });

    await tx.subscriptionPriceHistory.create({
      data: {
        subscriptionId,
        tenantId: discount.tenantId,
        oldMonthlyPaisa: discount.subscription.contractMonthlyPaisa,
        newMonthlyPaisa: discount.subscription.contractMonthlyPaisa,
        deltaMonthlyPaisa: 0n,
        billingCycle: discount.subscription.billingCycle,
        effectiveDate: isoDateToUtcDate(todayIsoKarachi()),
        timing: 'IMMEDIATE',
        changeType: 'TEMPORARY_DISCOUNT_REMOVED',
        reason: reason?.trim() || 'Temporary discount removed',
        actorId: actor.userId,
        actorName: actor.name,
      },
    });

    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: 'TEMPORARY_DISCOUNT_REMOVED',
      entity: 'SubscriptionTemporaryDiscount',
      entityId: discount.id,
      eventType: 'subscription',
      details: { subscriptionId, reason: reason?.trim() || null },
      ipAddress: actor.ipAddress,
      correlationId: actor.correlationId,
    });
  });
}

export async function createOrExecutePlanChange(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  subscriptionId: string,
  input: {
    targetPlanCode: PlanCode;
    targetPlanVersionId?: string;
    targetExtraBranches?: number;
    timing: ChangeTiming;
    effectiveDate?: string;
    reason: string;
    authorizedOverride?: boolean;
    expectedSubscriptionVersion?: number;
  }
) {
  const preview = await previewPlanChange(prisma, subscriptionId, {
    targetPlanCode: input.targetPlanCode,
    targetPlanVersionId: input.targetPlanVersionId,
    targetExtraBranches: input.targetExtraBranches,
    timing: input.timing,
    asOfDate: input.effectiveDate,
  });

  if (preview.isBranchQuotaExceeded) {
    throw new ValidationError(
      preview.branchQuotaError || 'Branch quota exceeded.',
      undefined,
      'BRANCH_QUOTA_EXCEEDED'
    );
  }
  if (!preview.isValid) {
    throw new ConflictError(
      'Plan change request is invalid or identical to the current active subscription.',
      undefined,
      'INVALID_PLAN_CHANGE'
    );
  }

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "subscriptions" WHERE id = ${subscriptionId}::uuid FOR UPDATE`;

    const sub = await tx.subscription.findUniqueOrThrow({
      where: { id: subscriptionId },
      include: { tenant: true, contractSnapshot: true },
    });

    if (sub.status === 'SUSPENDED' && !input.authorizedOverride) {
      throw new ConflictError(
        'Cannot change plan on a suspended subscription without authorized administrative override.',
        undefined,
        'AUTHORIZED_OVERRIDE_REQUIRED'
      );
    }

    if (
      input.expectedSubscriptionVersion !== undefined &&
      sub.version !== input.expectedSubscriptionVersion
    ) {
      throw new ConflictError(
        'This plan-change preview is stale. Refresh the preview and confirm again.',
        undefined,
        'STALE_PLAN_CHANGE_PREVIEW'
      );
    }

    const targetVersion = await tx.planVersion.findUniqueOrThrow({
      where: { id: preview.targetPlanVersionId },
      include: { entitlements: true, quota: true },
    });

    if (input.timing === 'IMMEDIATE') {
      const targetMonthlyBig = toPaisaBigInt(preview.targetTotalMonthlyPaisa, 'targetTotalMonthlyPaisa');
      const targetBaseBig = toPaisaBigInt(preview.targetMonthlyRatePaisa, 'targetMonthlyRatePaisa');
      const targetExtraUnitBig = toPaisaBigInt(
        preview.targetExtraBranchUnitPaisa,
        'targetExtraBranchUnitPaisa'
      );
      const targetFeatures = targetVersion.entitlements
        .filter((e) => e.isEnabled)
        .map((e) => e.featureKey);

      const effectiveStart = input.effectiveDate || todayIsoKarachi();
      const freshPeriod = calculateInitialCoveragePeriod({
        startDate: effectiveStart,
        billingCycle: sub.billingCycle,
        billingAnchorType: sub.billingAnchorType,
      });

      const updatedSub = await tx.subscription.update({
        where: { id: sub.id },
        data: {
          planCode: input.targetPlanCode,
          planVersionId: targetVersion.id,
          extraBranches: preview.targetExtraBranches,
          currentPeriodStart: isoDateToUtcDate(freshPeriod.periodStart),
          currentPeriodEnd: isoDateToUtcDate(freshPeriod.periodEnd),
          contractMonthlyPaisa: targetMonthlyBig,
          customBasePricePaisa: null,
          version: { increment: 1 },
        },
      });

      await tx.tenant.update({
        where: { id: sub.tenantId },
        data: {
          contractPlanCode: input.targetPlanCode,
          contractPlanVersionId: targetVersion.id,
          contractMonthlyPaisa: targetMonthlyBig,
          extraBranchPricePaisa: targetExtraUnitBig,
          version: { increment: 1 },
        },
      });

      // Preserve historical agreedSetupFeePaisa & setupFeeWaived while updating contracted plan & entitlements
      await tx.subscriptionContractSnapshot.upsert({
        where: { subscriptionId: sub.id },
        create: {
          subscriptionId: sub.id,
          tenantId: sub.tenantId,
          planVersionId: targetVersion.id,
          planCode: input.targetPlanCode,
          allowedModules: targetFeatures,
          maxBranches: targetVersion.quota?.maxBranches ?? targetVersion.includedBranches,
          maxStaff: targetVersion.quota?.maxStaff ?? 8,
          maxDevices: targetVersion.quota?.maxDevices ?? 1,
          agreedMonthlyPricePaisa: targetBaseBig,
          agreedAnnualPricePaisa: targetVersion.annualPricePaisa,
          agreedSetupFeePaisa: sub.contractSnapshot?.agreedSetupFeePaisa ?? 0n,
          extraBranchMonthlyPricePaisa: targetExtraUnitBig,
          setupFeeWaived: sub.contractSnapshot?.setupFeeWaived ?? true,
        },
        update: {
          planVersionId: targetVersion.id,
          planCode: input.targetPlanCode,
          allowedModules: targetFeatures,
          maxBranches: targetVersion.quota?.maxBranches ?? targetVersion.includedBranches,
          maxStaff: targetVersion.quota?.maxStaff ?? 8,
          maxDevices: targetVersion.quota?.maxDevices ?? 1,
          agreedMonthlyPricePaisa: targetBaseBig,
          agreedAnnualPricePaisa: targetVersion.annualPricePaisa,
          extraBranchMonthlyPricePaisa: targetExtraUnitBig,
        },
      });

      // Supersede an older pending plan change before recording the new renewal target.
      await tx.subscriptionScheduledChange.updateMany({
        where: { subscriptionId: sub.id, changeKind: 'PLAN_CHANGE', status: 'PENDING' },
        data: { status: 'CANCELLED', cancelledReason: 'Superseded by immediate plan change' },
      });

      const scheduled = await tx.subscriptionScheduledChange.create({
        data: {
          subscriptionId: sub.id,
          tenantId: sub.tenantId,
          changeKind: ScheduledChangeKind.PLAN_CHANGE,
          targetPlanCode: input.targetPlanCode,
          targetPlanVersionId: targetVersion.id,
          targetExtraBranches: preview.targetExtraBranches,
          targetMonthlyPaisa: targetMonthlyBig,
          effectiveDate: isoDateToUtcDate(preview.effectiveDate),
          timing: 'NEXT_RENEWAL',
          status: 'PENDING',
          reason: input.reason.trim(),
          createdById: actor.userId,
          createdByName: actor.name,
        },
      });

      // The plan is now active and the new cycle starts today. Reuse the
      // canonical renewal invoice builder so tax, branch fees and receivable
      // ledger projection remain identical to normal billing. No setup fee,
      // credit or proration is supplied.
      const newInvoice = await createRenewalInvoiceInsideTx(tx, actor, {
        subscriptionId: sub.id,
        asOfDate: effectiveStart,
        issueDate: effectiveStart,
        dueDate: effectiveStart,
        // Invoice.idempotencyKey is VARCHAR(128); the previous composite UUID
        // key exceeded that limit and caused Prisma to reject invoice.create().
        idempotencyKey: `plan-change-invoice:${crypto
          .createHash('sha256')
          .update(`${actor.correlationId}:${sub.id}:${targetVersion.id}:${effectiveStart}`)
          .digest('hex')}`,
      });

      await enqueueOutboxEvent(tx, {
        aggregateType: 'Tenant',
        aggregateId: sub.tenantId,
          eventType: 'plan_entitlements.updated',
        correlationId: actor.correlationId,
        payload: {
          platformTenantId: sub.tenantId,
          subscriptionId: sub.id,
          planCode: input.targetPlanCode,
          planName: (targetVersion as any).plan?.name ?? input.targetPlanCode,
          planVersionId: targetVersion.id,
          subscriptionStartsAt: freshPeriod.periodStart,
          subscriptionEndsAt: freshPeriod.periodEnd,
          allowedModules: targetFeatures,
          entitlementMode: targetVersion.entitlementMode,
          registryVersion: targetVersion.registryVersion,
          pageEntitlementKeys: targetVersion.pageEntitlementKeys ?? [],
          syncVersion: updatedSub.version,
          periodStart: freshPeriod.periodStart,
          periodEnd: freshPeriod.periodEnd,
          step4BillingDependency: preview.step4BillingDependency,
          subscriptionStatus: sub.status,
          quotas: {
            maxBranches: targetVersion.quota?.maxBranches ?? targetVersion.includedBranches,
            maxStaff: targetVersion.quota?.maxStaff ?? 8,
            maxDevices: targetVersion.quota?.maxDevices ?? 1,
          },
        },
      });

      await recordAuditEvent(tx, {
        actorId: actor.userId,
        actorName: actor.name,
        actorRole: actor.roleCode,
        action: 'SUBSCRIPTION_PLAN_CHANGED',
        entity: 'Subscription',
        entityId: sub.id,
        eventType: 'subscription',
        details: {
          tenantId: sub.tenantId,
          changeType: preview.changeType,
          previousPlanCode: sub.planCode,
          targetPlanCode: input.targetPlanCode,
          currentPeriodPricePreserved: false,
          invoiceId: newInvoice.id,
          invoiceNumber: newInvoice.invoiceNumber,
          billingStartDate: freshPeriod.periodStart,
          nextRenewalDate: freshPeriod.periodEnd,
          fullRecurringChargePaisa: preview.targetTotalMonthlyPaisa,
          noProration: true,
          noUnusedCredit: true,
          setupFeeChargedPaisa: 0,
          reason: input.reason.trim(),
        },
        ipAddress: actor.ipAddress,
        correlationId: actor.correlationId,
      });

      const recipientEmail = (sub.tenant as any)?.ownerEmail || (sub.tenant as any)?.email;
      if (recipientEmail) {
        queueEmailNotification(prisma, {
          tenantId: sub.tenantId,
          type: 'PLAN_CHANGED',
          eventKey: `PLAN_CHANGED:${scheduled.id}`,
          recipientEmail,
          email: renderPlanChangedEmail({
            salonName: sub.tenant.name,
            previousPlan: sub.planCode,
            newPlan: preview.targetPlanCode,
            effectiveDate: freshPeriod.periodStart,
            newAmountPaisa: Number(preview.targetTotalMonthlyPaisa),
            newRenewalDate: freshPeriod.periodEnd,
            invoiceNumber: newInvoice.invoiceNumber,
            invoiceAmountPaisa: Number(newInvoice.grossTotalPaisa),
          }),
        });
      }

      return {
        appliedImmediately: true,
        subscription: serializeSubscriptionDto(updatedSub),
        scheduledChange: { id: scheduled.id, effectiveDate: utcDateToIsoDate(scheduled.effectiveDate), status: 'APPLIED' },
        invoice: { id: newInvoice.id, invoiceNumber: newInvoice.invoiceNumber, grossTotalPaisa: serializePaisaDTO(newInvoice.grossTotalPaisa) },
        preview,
      };
    }

    // NEXT_RENEWAL scheduled change: validate no conflicting PENDING PLAN_CHANGE exists
    const existingPending = await tx.subscriptionScheduledChange.findFirst({
      where: {
        subscriptionId: sub.id,
        changeKind: 'PLAN_CHANGE',
        status: 'PENDING',
      },
    });
    if (existingPending) {
      throw new ConflictError(
        'A pending scheduled plan change already exists for this subscription. Cancel it before scheduling another.',
        undefined,
        'SCHEDULED_CHANGE_CONFLICT'
      );
    }

    const scheduled = await tx.subscriptionScheduledChange.create({
      data: {
        subscriptionId: sub.id,
        tenantId: sub.tenantId,
        changeKind: ScheduledChangeKind.PLAN_CHANGE,
        targetPlanCode: input.targetPlanCode,
        targetPlanVersionId: targetVersion.id,
        targetExtraBranches: preview.targetExtraBranches,
        targetMonthlyPaisa: toPaisaBigInt(preview.targetTotalMonthlyPaisa, 'targetTotalMonthlyPaisa'),
        effectiveDate: isoDateToUtcDate(preview.effectiveDate),
        timing: 'NEXT_RENEWAL',
        status: 'PENDING',
        reason: input.reason.trim(),
        createdById: actor.userId,
        createdByName: actor.name,
      },
    });

    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: 'SUBSCRIPTION_PLAN_CHANGE_SCHEDULED',
      entity: 'SubscriptionScheduledChange',
      entityId: scheduled.id,
      eventType: 'subscription',
      details: {
        subscriptionId: sub.id,
        targetPlanCode: input.targetPlanCode,
        effectiveDate: preview.effectiveDate,
        reason: input.reason.trim(),
      },
      ipAddress: actor.ipAddress,
      correlationId: actor.correlationId,
    });

    return {
      appliedImmediately: false,
      subscription: serializeSubscriptionDto(sub),
      scheduledChange: {
        id: scheduled.id,
        changeKind: scheduled.changeKind,
        targetPlanCode: scheduled.targetPlanCode,
        targetPlanVersionId: scheduled.targetPlanVersionId,
        targetExtraBranches: scheduled.targetExtraBranches,
        targetMonthlyPaisa:
          scheduled.targetMonthlyPaisa !== null
            ? serializePaisaDTO(scheduled.targetMonthlyPaisa)
            : null,
        effectiveDate: utcDateToIsoDate(scheduled.effectiveDate),
        status: scheduled.status,
        reason: scheduled.reason,
      },
      preview,
    };
  });
}

export async function cancelScheduledChange(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  subscriptionId: string,
  changeId: string,
  reason?: string
) {
  const existing = await prisma.subscriptionScheduledChange.findFirst({
    where: { id: changeId, subscriptionId },
  });
  if (!existing) {
    throw new NotFoundError('Scheduled change was not found.', 'SCHEDULED_CHANGE_NOT_FOUND');
  }
  if (existing.status !== 'PENDING') {
    throw new ConflictError(`Cannot cancel scheduled change in status '${existing.status}'.`);
  }

  const cancelled = await prisma.$transaction(async (tx) => {
    const row = await tx.subscriptionScheduledChange.update({
      where: { id: existing.id },
      data: {
        status: 'CANCELLED',
        cancelledReason: reason?.trim() || 'Cancelled by administrator',
      },
    });

    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: 'SCHEDULED_CHANGE_CANCELLED',
      entity: 'SubscriptionScheduledChange',
      entityId: row.id,
      eventType: 'subscription',
      details: {
        subscriptionId,
        changeKind: row.changeKind,
        reason: row.cancelledReason,
      },
      ipAddress: actor.ipAddress,
      correlationId: actor.correlationId,
    });

    return row;
  });

  return {
    id: cancelled.id,
    status: cancelled.status,
    cancelledReason: cancelled.cancelledReason,
  };
}

/**
 * Prepares deterministic renewal period & Step 4 billing eligibility contract without issuing dummy invoices.
 */
export async function getSubscriptionRenewalEligibility(
  prisma: PrismaClient,
  subscriptionId: string,
  asOfDateInput?: string
) {
  const asOfDate = asOfDateInput || todayIsoKarachi();
  parseISODate(asOfDate);

  const sub = await prisma.subscription.findUnique({
    where: { id: subscriptionId },
    include: {
      contractSnapshot: true,
      temporaryDiscounts: { where: { isActive: true } },
      scheduledChanges: { where: { status: 'PENDING' }, orderBy: { effectiveDate: 'asc' } },
    },
  });
  if (!sub) {
    throw new NotFoundError('Subscription was not found.', 'SUBSCRIPTION_NOT_FOUND');
  }

  const nextStart = utcDateToIsoDate(sub.currentPeriodEnd);
  const origStart = utcDateToIsoDate(sub.currentPeriodStart);
  const monthsToAdd = sub.billingCycle === 'ANNUAL' ? 12 : 1;

  // Month-end & calendar-1st preservation matching renewalBilling.ts
  let nextEnd: string;
  if (
    sub.billingAnchorType === 'FIRST_OF_MONTH' ||
    sub.billingAnchorType === 'CALENDAR_MONTH' ||
    sub.billingAnchorType === 'CUSTOM_FIRST_PERIOD'
  ) {
    const startParsed = parseISODate(nextStart);
    const baseFirst = `${String(startParsed.year).padStart(4, '0')}-${String(startParsed.month).padStart(2, '0')}-01`;
    nextEnd = addMonthsClamped(baseFirst, monthsToAdd);
  } else {
    // Preserve original anniversary day across short months (Jan 31 -> Feb 28 -> Mar 31)
    const origParsed = parseISODate(origStart);
    const nextStartParsed = parseISODate(nextStart);
    const targetDay = Math.max(origParsed.day, nextStartParsed.day);
    const shifted = addMonthsClamped(nextStart, monthsToAdd);
    const shiftedParsed = parseISODate(shifted);
    const { year, month } = shiftedParsed;
    const daysInMonth = calculateDaysBetween(
      `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-01`,
      addMonthsClamped(`${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-01`, 1)
    );
    nextEnd = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(Math.min(targetDay, daysInMonth)).padStart(2, '0')}`;
  }

  const baseMonthlyPaisa = serializePaisaDTO(sub.contractMonthlyPaisa);
  const grossCyclePaisa =
    sub.billingCycle === 'ANNUAL' ? baseMonthlyPaisa * 12 : baseMonthlyPaisa;
  const activeDiscount = sub.temporaryDiscounts[0];
  const discountDeductionPaisa = activeDiscount
    ? computeDiscountDeductionPaisa(grossCyclePaisa, activeDiscount, nextStart)
    : 0;

  return {
    subscriptionId: sub.id,
    tenantId: sub.tenantId,
    isEligibleForRenewal:
      sub.status !== 'CANCELLED' && sub.status !== 'EXPIRED' && sub.autoRenew && !sub.manualHold,
    currentStatus: sub.status,
    billingCycle: sub.billingCycle,
    billingAnchorType: sub.billingAnchorType,
    nextPeriodStart: nextStart,
    nextPeriodEnd: nextEnd,
    setupFeePaisa: 0, // Strictly zero setup fee on renewals
    grossCyclePaisa,
    temporaryDiscountPaisa: discountDeductionPaisa,
    netProjectedCycleBeforeTaxPaisa: Math.max(0, grossCyclePaisa - discountDeductionPaisa),
    pendingScheduledChanges: sub.scheduledChanges.map((sc) => ({
      id: sc.id,
      changeKind: sc.changeKind,
      targetPlanCode: sc.targetPlanCode,
      targetMonthlyPaisa:
        sc.targetMonthlyPaisa !== null ? serializePaisaDTO(sc.targetMonthlyPaisa) : null,
      effectiveDate: utcDateToIsoDate(sc.effectiveDate),
    })),
    step4BillingContractAllocated: true,
    asOfDate,
  };
}
