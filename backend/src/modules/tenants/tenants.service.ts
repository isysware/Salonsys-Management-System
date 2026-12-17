import {
  Prisma,
  SubscriptionStatus,
  TenantStatus,
  type PrismaClient,
} from '@prisma/client';
import type { PlanCode } from '../../lib/planCode.js';
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../lib/errors.js';
import { isoDateToUtcDate, todayIsoKarachi, utcDateToIsoDate } from '../../lib/dates.js';
import { serializePaisaDTO } from '../../lib/money.js';
import type { AuthenticatedActorContext } from '../../types/express.js';
import { recordAuditEvent } from '../audit/audit.service.js';
import { enqueueOutboxEvent, runWithIdempotency } from '../integration/outbox.service.js';
import {
  provisionTenantInsideTransaction,
  type AtomicOnboardInput,
  type BranchInput,
  type OwnerInput,
} from './provisioning.helper.js';

export interface ListTenantsQuery {
  page: number;
  pageSize: number;
  search?: string;
  status?: TenantStatus;
  planCode?: PlanCode;
}

const VALID_TENANT_STATUS_TRANSITIONS: Record<TenantStatus, TenantStatus[]> = {
  TRIAL: ['ACTIVE', 'PAST_DUE', 'SUSPENDED', 'CANCELLED'],
  ACTIVE: ['PAST_DUE', 'SUSPENDED', 'CANCELLED'],
  PAST_DUE: ['ACTIVE', 'SUSPENDED', 'CANCELLED'],
  SUSPENDED: ['ACTIVE', 'CANCELLED'],
  CANCELLED: [], // Terminal unless new commercial contract / explicit reactivation
};

function serializeTenantSummary(
  t: {
    id: string;
    publicId: number;
    name: string;
    slug: string;
    status: TenantStatus;
    contractPlanCode: PlanCode;
    contractPlanVersionId: string;
    contractMonthlyPaisa: bigint;
    extraBranchPricePaisa: bigint;
    agreedSetupFeePaisa: bigint;
    discountPaisa: bigint;
    currency: string;
    timezone: string;
    setupFulfilled: boolean;
    setupFulfilledAt: Date | null;
    notes: string | null;
    suspendedAt: Date | null;
    suspensionReason: string | null;
    cancelledAt: Date | null;
    cancellationReason: string | null;
    version: number;
    createdAt: Date;
    updatedAt: Date;
  }
) {
  return {
    id: t.id,
    publicId: t.publicId,
    name: t.name,
    slug: t.slug,
    status: t.status,
    contractPlanCode: t.contractPlanCode,
    contractPlanVersionId: t.contractPlanVersionId,
    contractMonthlyPaisa: serializePaisaDTO(t.contractMonthlyPaisa, 'contractMonthlyPaisa'),
    extraBranchPricePaisa: serializePaisaDTO(t.extraBranchPricePaisa, 'extraBranchPricePaisa'),
    agreedSetupFeePaisa: serializePaisaDTO(t.agreedSetupFeePaisa, 'agreedSetupFeePaisa'),
    discountPaisa: serializePaisaDTO(t.discountPaisa, 'discountPaisa'),
    currency: t.currency,
    timezone: t.timezone,
    setupFulfilled: t.setupFulfilled,
    setupFulfilledAt: t.setupFulfilledAt ? utcDateToIsoDate(t.setupFulfilledAt) : null,
    notes: t.notes,
    suspendedAt: t.suspendedAt?.toISOString() ?? null,
    suspensionReason: t.suspensionReason,
    cancelledAt: t.cancelledAt?.toISOString() ?? null,
    cancellationReason: t.cancellationReason,
    version: t.version,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
  };
}

export async function listTenants(prisma: PrismaClient, query: ListTenantsQuery) {
  const where: Prisma.TenantWhereInput = {};
  if (query.status) where.status = query.status;
  if (query.planCode) where.contractPlanCode = query.planCode;
  if (query.search?.trim()) {
    const q = query.search.trim();
    where.OR = [
      { name: { contains: q, mode: 'insensitive' } },
      { slug: { contains: q, mode: 'insensitive' } },
      { owner: { name: { contains: q, mode: 'insensitive' } } },
      { owner: { email: { contains: q, mode: 'insensitive' } } },
    ];
  }

  const skip = (query.page - 1) * query.pageSize;
  const [total, items] = await Promise.all([
    prisma.tenant.count({ where }),
    prisma.tenant.findMany({
      where,
      include: {
        owner: true,
        branches: { where: { isActive: true } },
        onboardingState: {
          select: { id: true, provisioningStatus: true, currentStage: true, completedStep: true },
        },
        subscriptions: {
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
      orderBy: [{ createdAt: 'desc' }, { name: 'asc' }],
      skip,
      take: query.pageSize,
    }),
  ]);

  return {
    items: items.map((t) => ({
      ...serializeTenantSummary(t),
      branchesCount: t.branches.length,
      owner: t.owner
        ? {
            id: t.owner.id,
            name: t.owner.name,
            email: t.owner.email,
            phone: t.owner.phone,
            city: t.owner.city,
          }
        : null,
      onboardingStatus: t.onboardingState?.provisioningStatus ?? null,
      currentSubscription: t.subscriptions[0]
        ? {
            id: t.subscriptions[0].id,
            status: t.subscriptions[0].status,
            billingCycle: t.subscriptions[0].billingCycle,
            currentPeriodStart: utcDateToIsoDate(t.subscriptions[0].currentPeriodStart),
            currentPeriodEnd: utcDateToIsoDate(t.subscriptions[0].currentPeriodEnd),
          }
        : null,
    })),
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    },
  };
}

export async function getTenantDetail(prisma: PrismaClient, tenantId: string) {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    include: {
      owner: true,
      branches: { orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }] },
      onboardingState: true,
      externalAppMapping: true,
      domains: { orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }] },
      contractPlanVersion: { include: { entitlements: true, quota: true } },
      subscriptions: {
        include: {
          contractSnapshot: true,
          temporaryDiscounts: { where: { isActive: true }, take: 1 },
          scheduledChanges: { where: { status: 'PENDING' }, orderBy: { effectiveDate: 'asc' } },
        },
        orderBy: { createdAt: 'desc' },
      },
    },
  });

  if (!tenant) {
    throw new NotFoundError('Tenant was not found.', 'TENANT_NOT_FOUND');
  }

  return {
    tenant: serializeTenantSummary(tenant),
    owner: tenant.owner
      ? {
          id: tenant.owner.id,
          tenantId: tenant.owner.tenantId,
          name: tenant.owner.name,
          email: tenant.owner.email,
          phone: tenant.owner.phone,
          city: tenant.owner.city,
          proposedUsername: tenant.owner.proposedUsername,
          cnicMasked: tenant.owner.cnicMasked,
          createdAt: tenant.owner.createdAt.toISOString(),
          updatedAt: tenant.owner.updatedAt.toISOString(),
        }
      : null,
    branches: tenant.branches.map((b) => ({
      ...b,
      createdAt: b.createdAt.toISOString(),
      updatedAt: b.updatedAt.toISOString(),
    })),
    onboardingState: tenant.onboardingState
      ? {
          id: tenant.onboardingState.id,
          provisioningStatus: tenant.onboardingState.provisioningStatus,
          currentStage: tenant.onboardingState.currentStage,
          completedStep: tenant.onboardingState.completedStep,
          onboardedAt: tenant.onboardingState.onboardedAt.toISOString(),
          provisionedAt: tenant.onboardingState.provisionedAt?.toISOString() ?? null,
          failureReason: tenant.onboardingState.failureReason,
        }
      : null,
    externalAppMapping: tenant.externalAppMapping
      ? {
          ...tenant.externalAppMapping,
          lastSyncedAt: tenant.externalAppMapping.lastSyncedAt?.toISOString() ?? null,
          createdAt: tenant.externalAppMapping.createdAt.toISOString(),
          updatedAt: tenant.externalAppMapping.updatedAt.toISOString(),
        }
      : null,
    domains: tenant.domains.map((d) => ({
      id: d.id,
      domain: d.domain,
      domainType: d.domainType,
      isPrimary: d.isPrimary,
      verificationStatus: d.verificationStatus,
      sslStatus: d.sslStatus,
      lifecycleStatus: d.lifecycleStatus,
    })),
    subscriptions: tenant.subscriptions.map((s) => ({
      id: s.id,
      planCode: s.planCode,
      planVersionId: s.planVersionId,
      status: s.status,
      billingCycle: s.billingCycle,
      billingAnchorType: s.billingAnchorType,
      currentPeriodStart: utcDateToIsoDate(s.currentPeriodStart),
      currentPeriodEnd: utcDateToIsoDate(s.currentPeriodEnd),
      graceUntil: s.graceUntil ? utcDateToIsoDate(s.graceUntil) : null,
      extraBranches: s.extraBranches,
      contractMonthlyPaisa: serializePaisaDTO(s.contractMonthlyPaisa),
      autoRenew: s.autoRenew,
      manualHold: s.manualHold,
      version: s.version,
      contractSnapshot: s.contractSnapshot
        ? {
            planCode: s.contractSnapshot.planCode,
            planVersionId: s.contractSnapshot.planVersionId,
            allowedModules: s.contractSnapshot.allowedModules,
            maxBranches: s.contractSnapshot.maxBranches,
            maxStaff: s.contractSnapshot.maxStaff,
            maxDevices: s.contractSnapshot.maxDevices,
            agreedMonthlyPricePaisa: serializePaisaDTO(s.contractSnapshot.agreedMonthlyPricePaisa),
            agreedAnnualPricePaisa: serializePaisaDTO(s.contractSnapshot.agreedAnnualPricePaisa),
            agreedSetupFeePaisa: serializePaisaDTO(s.contractSnapshot.agreedSetupFeePaisa),
            extraBranchMonthlyPricePaisa: serializePaisaDTO(
              s.contractSnapshot.extraBranchMonthlyPricePaisa
            ),
            setupFeeWaived: s.contractSnapshot.setupFeeWaived,
          }
        : null,
    })),
  };
}

export async function onboardTenantAtomically(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  input: AtomicOnboardInput
) {
  return runWithIdempotency({
    prisma,
    idempotencyKey: input.idempotencyKey,
    scope: 'TENANT_ONBOARD',
    actorId: actor.userId,
    requestPayload: input,
    execute: async () => {
      const result = await prisma.$transaction((tx) =>
        provisionTenantInsideTransaction(tx, actor, input)
      );

      return {
        statusCode: 201,
        body: {
          tenant: serializeTenantSummary(result.tenant),
          owner: {
            id: result.owner.id,
            name: result.owner.name,
            email: result.owner.email,
            phone: result.owner.phone,
            city: result.owner.city,
            proposedUsername: result.owner.proposedUsername,
          },
          branches: result.branches.map((b) => ({
            id: b.id,
            branchCode: b.branchCode,
            name: b.name,
            isPrimary: b.isPrimary,
            city: b.city,
            isActive: b.isActive,
          })),
          subscription: {
            id: result.subscription.id,
            planCode: result.subscription.planCode,
            planVersionId: result.subscription.planVersionId,
            status: result.subscription.status,
            billingCycle: result.subscription.billingCycle,
            billingAnchorType: result.subscription.billingAnchorType,
            currentPeriodStart: utcDateToIsoDate(result.subscription.currentPeriodStart),
            currentPeriodEnd: utcDateToIsoDate(result.subscription.currentPeriodEnd),
            extraBranches: result.subscription.extraBranches,
            contractMonthlyPaisa: serializePaisaDTO(result.subscription.contractMonthlyPaisa),
          },
          contractSnapshot: {
            id: result.contractSnapshot.id,
            allowedModules: result.contractSnapshot.allowedModules,
            maxBranches: result.contractSnapshot.maxBranches,
            maxStaff: result.contractSnapshot.maxStaff,
            maxDevices: result.contractSnapshot.maxDevices,
            agreedMonthlyPricePaisa: serializePaisaDTO(
              result.contractSnapshot.agreedMonthlyPricePaisa
            ),
            agreedSetupFeePaisa: serializePaisaDTO(result.contractSnapshot.agreedSetupFeePaisa),
            setupFeeWaived: result.contractSnapshot.setupFeeWaived,
          },
          initialInvoice: result.initialInvoice,
          onboardingState: {
            id: result.onboardingState.id,
            provisioningStatus: result.onboardingState.provisioningStatus,
            completedStep: result.onboardingState.completedStep,
          },
          externalMapping: {
            id: result.externalMapping.id,
            syncStatus: result.externalMapping.syncStatus,
            externalTenantId: result.externalMapping.externalTenantId,
          },
          outboxEventId: result.outboxEvent.id,
        },
      };
    },
  });
}

export async function updateTenantProfile(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  tenantId: string,
  updates: {
    name?: string;
    timezone?: string;
    notes?: string | null;
    setupFulfilled?: boolean;
    setupFulfilledAt?: string | null;
    expectedVersion?: number;
  }
) {
  const existing = await prisma.tenant.findUnique({ where: { id: tenantId } });
  if (!existing) {
    throw new NotFoundError('Tenant was not found.', 'TENANT_NOT_FOUND');
  }
  if (updates.expectedVersion !== undefined && existing.version !== updates.expectedVersion) {
    throw new ConflictError(
      'Tenant was modified concurrently.',
      { expectedVersion: updates.expectedVersion, currentVersion: existing.version },
      'TENANT_VERSION_CONFLICT'
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.tenant.update({
      where: { id: tenantId },
      data: {
        ...(updates.name !== undefined ? { name: updates.name.trim() } : {}),
        ...(updates.timezone !== undefined ? { timezone: updates.timezone.trim() } : {}),
        ...(updates.notes !== undefined ? { notes: updates.notes?.trim() || null } : {}),
        ...(updates.setupFulfilled !== undefined ? { setupFulfilled: updates.setupFulfilled } : {}),
        ...(updates.setupFulfilledAt !== undefined
          ? {
              setupFulfilledAt: updates.setupFulfilledAt
                ? isoDateToUtcDate(updates.setupFulfilledAt)
                : null,
            }
          : {}),
        version: { increment: 1 },
      },
    });

    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: 'TENANT_UPDATED',
      entity: 'Tenant',
      entityId: row.id,
      eventType: 'tenant',
      details: {
        before: { name: existing.name, timezone: existing.timezone, setupFulfilled: existing.setupFulfilled },
        after: { name: row.name, timezone: row.timezone, setupFulfilled: row.setupFulfilled },
      },
      ipAddress: actor.ipAddress,
      correlationId: actor.correlationId,
    });

    return row;
  });

  return serializeTenantSummary(updated);
}

export async function transitionTenantStatus(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  tenantId: string,
  input: { status: TenantStatus; reason: string }
) {
  const existing = await prisma.tenant.findUnique({
    where: { id: tenantId },
    include: {
      subscriptions: {
        where: { status: { notIn: ['CANCELLED', 'EXPIRED'] } },
        orderBy: { createdAt: 'desc' },
        take: 1,
      },
    },
  });

  if (!existing) {
    throw new NotFoundError('Tenant was not found.', 'TENANT_NOT_FOUND');
  }
  if (existing.status === input.status) {
    throw new ConflictError(`Tenant is already in status '${input.status}'.`);
  }

  const allowedTargets = VALID_TENANT_STATUS_TRANSITIONS[existing.status] || [];
  if (!allowedTargets.includes(input.status)) {
    throw new ConflictError(
      `Invalid tenant status transition from '${existing.status}' to '${input.status}'.`,
      { allowedTargets },
      'INVALID_TENANT_STATUS_TRANSITION'
    );
  }

  const now = new Date();
  const activeSub = existing.subscriptions[0];

  const updatedTenant = await prisma.$transaction(async (tx) => {
    const row = await tx.tenant.update({
      where: { id: tenantId },
      data: {
        status: input.status,
        ...(input.status === 'SUSPENDED'
          ? { suspendedAt: now, suspensionReason: input.reason.trim() }
          : input.status === 'ACTIVE'
            ? { suspendedAt: null, suspensionReason: null }
            : {}),
        ...(input.status === 'CANCELLED'
          ? { cancelledAt: now, cancellationReason: input.reason.trim() }
          : {}),
        version: { increment: 1 },
      },
    });

    await tx.tenantStatusHistory.create({
      data: {
        tenantId: row.id,
        previousStatus: existing.status,
        newStatus: input.status,
        reason: input.reason.trim(),
        changedById: actor.userId,
        changedByName: actor.name,
      },
    });

    if (activeSub) {
      let nextSubStatus: SubscriptionStatus | null = null;
      if (input.status === 'SUSPENDED' && activeSub.status !== 'SUSPENDED') {
        nextSubStatus = 'SUSPENDED';
      } else if (input.status === 'CANCELLED' && activeSub.status !== 'CANCELLED') {
        nextSubStatus = 'CANCELLED';
      } else if (input.status === 'ACTIVE' && activeSub.status === 'SUSPENDED') {
        nextSubStatus = 'ACTIVE';
      }

      if (nextSubStatus) {
        await tx.subscription.update({
          where: { id: activeSub.id },
          data: {
            status: nextSubStatus,
            ...(nextSubStatus === 'SUSPENDED'
              ? { suspendedAt: now, suspensionReason: input.reason.trim() }
              : {}),
            ...(nextSubStatus === 'CANCELLED'
              ? { cancelledAt: now, cancellationReason: input.reason.trim() }
              : {}),
            ...(nextSubStatus === 'ACTIVE'
              ? { suspendedAt: null, suspensionReason: null }
              : {}),
            version: { increment: 1 },
          },
        });

        await tx.subscriptionLifecycleHistory.create({
          data: {
            subscriptionId: activeSub.id,
            tenantId: row.id,
            action:
              nextSubStatus === 'SUSPENDED'
                ? 'SUSPEND'
                : nextSubStatus === 'CANCELLED'
                  ? 'CANCEL'
                  : 'REACTIVATE',
            previousStatus: activeSub.status,
            newStatus: nextSubStatus,
            reason: `Synchronized from tenant status change: ${input.reason.trim()}`,
            actorId: actor.userId,
            actorName: actor.name,
          },
        });
      }
    }

    await enqueueOutboxEvent(tx, {
      aggregateType: 'Tenant',
      aggregateId: row.id,
      eventType: 'tenant.status_changed',
      correlationId: actor.correlationId,
      payload: {
        platformTenantId: row.id,
        previousStatus: existing.status,
        newStatus: input.status,
        reason: input.reason.trim(),
      },
    });

    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: 'TENANT_STATUS_CHANGED',
      entity: 'Tenant',
      entityId: row.id,
      eventType: 'tenant',
      details: {
        previousStatus: existing.status,
        newStatus: input.status,
        reason: input.reason.trim(),
      },
      ipAddress: actor.ipAddress,
      correlationId: actor.correlationId,
    });

    return row;
  });

  return serializeTenantSummary(updatedTenant);
}

export async function getTenantOwner(prisma: PrismaClient, tenantId: string) {
  const owner = await prisma.tenantOwner.findUnique({ where: { tenantId } });
  if (!owner) {
    throw new NotFoundError('Tenant owner record was not found.', 'TENANT_OWNER_NOT_FOUND');
  }
  return {
    ...owner,
    createdAt: owner.createdAt.toISOString(),
    updatedAt: owner.updatedAt.toISOString(),
  };
}

export async function updateTenantOwner(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  tenantId: string,
  updates: Partial<OwnerInput>
) {
  const existing = await prisma.tenantOwner.findUnique({ where: { tenantId } });
  if (!existing) {
    throw new NotFoundError('Tenant owner record was not found.', 'TENANT_OWNER_NOT_FOUND');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const owner = await tx.tenantOwner.update({
      where: { tenantId },
      data: {
        ...(updates.name !== undefined ? { name: updates.name.trim() } : {}),
        ...(updates.email !== undefined ? { email: updates.email.trim().toLowerCase() } : {}),
        ...(updates.phone !== undefined ? { phone: updates.phone.trim() } : {}),
        ...(updates.city !== undefined ? { city: updates.city.trim() } : {}),
        ...(updates.proposedUsername !== undefined
          ? { proposedUsername: updates.proposedUsername?.trim().toLowerCase() || null }
          : {}),
        ...(updates.cnicMasked !== undefined
          ? { cnicMasked: updates.cnicMasked?.trim() || null }
          : {}),
      },
    });

    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: 'TENANT_OWNER_UPDATED',
      entity: 'TenantOwner',
      entityId: owner.id,
      eventType: 'tenant',
      details: {
        tenantId,
        before: { name: existing.name, email: existing.email, phone: existing.phone },
        after: { name: owner.name, email: owner.email, phone: owner.phone },
      },
      ipAddress: actor.ipAddress,
      correlationId: actor.correlationId,
    });

    return owner;
  });

  return {
    ...updated,
    createdAt: updated.createdAt.toISOString(),
    updatedAt: updated.updatedAt.toISOString(),
  };
}

export async function listTenantBranches(prisma: PrismaClient, tenantId: string) {
  const tenant = await prisma.tenant.findUnique({ where: { id: tenantId } });
  if (!tenant) {
    throw new NotFoundError('Tenant was not found.', 'TENANT_NOT_FOUND');
  }
  const branches = await prisma.tenantBranch.findMany({
    where: { tenantId },
    orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
  });
  return branches.map((b) => ({
    ...b,
    createdAt: b.createdAt.toISOString(),
    updatedAt: b.updatedAt.toISOString(),
  }));
}

export async function addTenantBranch(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  tenantId: string,
  input: BranchInput
) {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    include: {
      branches: { where: { isActive: true } },
      contractPlanVersion: { include: { quota: true } },
      subscriptions: {
        where: { status: { notIn: ['CANCELLED', 'EXPIRED'] } },
        include: { contractSnapshot: true },
        orderBy: { createdAt: 'desc' },
        take: 1,
      },
    },
  });

  if (!tenant) {
    throw new NotFoundError('Tenant was not found.', 'TENANT_NOT_FOUND');
  }

  const activeSub = tenant.subscriptions[0];
  const effectivePlanCode = activeSub?.planCode ?? tenant.contractPlanCode;
  const maxBranches =
    activeSub?.contractSnapshot?.maxBranches ??
    tenant.contractPlanVersion.quota?.maxBranches ??
    tenant.contractPlanVersion.includedBranches;

  const activeBranchCount = tenant.branches.length;
  if (effectivePlanCode === 'BASIC' && activeBranchCount >= 1) {
    throw new ValidationError(
      'Basic plan strictly permits 1 branch. Upgrade subscription before adding extra branches.',
      undefined,
      'BASIC_BRANCH_LIMIT'
    );
  }
  if (activeBranchCount + 1 > maxBranches) {
    throw new ValidationError(
      `Adding another branch (${activeBranchCount + 1}) exceeds contracted quota (${maxBranches}).`,
      undefined,
      'BRANCH_QUOTA_EXCEEDED'
    );
  }

  const branch = await prisma.$transaction(async (tx) => {
    if (input.isPrimary) {
      await tx.tenantBranch.updateMany({
        where: { tenantId, isPrimary: true },
        data: { isPrimary: false },
      });
    }

    const created = await tx.tenantBranch.create({
      data: {
        tenantId,
        branchCode:
          input.branchCode?.trim() || `BR-${String(activeBranchCount + 1).padStart(2, '0')}`,
        name: input.name.trim(),
        isPrimary: input.isPrimary,
        address: input.address.trim(),
        city: input.city.trim(),
        phone: input.phone.trim(),
        managerName: input.managerName?.trim() || null,
        isActive: true,
      },
    });

    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: 'TENANT_BRANCH_CREATED',
      entity: 'TenantBranch',
      entityId: created.id,
      eventType: 'tenant',
      details: { tenantId, name: created.name, isPrimary: created.isPrimary },
      ipAddress: actor.ipAddress,
      correlationId: actor.correlationId,
    });

    return created;
  });

  return {
    ...branch,
    createdAt: branch.createdAt.toISOString(),
    updatedAt: branch.updatedAt.toISOString(),
  };
}

export async function updateTenantBranch(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  tenantId: string,
  branchId: string,
  updates: Partial<BranchInput>
) {
  const existing = await prisma.tenantBranch.findFirst({
    where: { id: branchId, tenantId },
  });
  if (!existing) {
    throw new NotFoundError('Tenant branch was not found.', 'BRANCH_NOT_FOUND');
  }
  if (existing.isPrimary && updates.isPrimary === false) {
    throw new ValidationError(
      'Cannot unmark the sole primary branch without assigning another primary branch.',
      undefined,
      'PRIMARY_BRANCH_REQUIRED'
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    if (updates.isPrimary === true && !existing.isPrimary) {
      await tx.tenantBranch.updateMany({
        where: { tenantId, isPrimary: true },
        data: { isPrimary: false },
      });
    }

    const row = await tx.tenantBranch.update({
      where: { id: branchId },
      data: {
        ...(updates.branchCode !== undefined
          ? { branchCode: updates.branchCode.trim() }
          : {}),
        ...(updates.name !== undefined ? { name: updates.name.trim() } : {}),
        ...(updates.isPrimary !== undefined ? { isPrimary: updates.isPrimary } : {}),
        ...(updates.address !== undefined ? { address: updates.address.trim() } : {}),
        ...(updates.city !== undefined ? { city: updates.city.trim() } : {}),
        ...(updates.phone !== undefined ? { phone: updates.phone.trim() } : {}),
        ...(updates.managerName !== undefined
          ? { managerName: updates.managerName?.trim() || null }
          : {}),
      },
    });

    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: 'TENANT_BRANCH_UPDATED',
      entity: 'TenantBranch',
      entityId: row.id,
      eventType: 'tenant',
      details: { tenantId, name: row.name, isPrimary: row.isPrimary },
      ipAddress: actor.ipAddress,
      correlationId: actor.correlationId,
    });

    return row;
  });

  return {
    ...updated,
    createdAt: updated.createdAt.toISOString(),
    updatedAt: updated.updatedAt.toISOString(),
  };
}

export async function deactivateTenantBranch(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  tenantId: string,
  branchId: string,
  reason?: string
) {
  const branch = await prisma.tenantBranch.findFirst({
    where: { id: branchId, tenantId },
  });
  if (!branch) {
    throw new NotFoundError('Tenant branch was not found.', 'BRANCH_NOT_FOUND');
  }
  if (branch.isPrimary) {
    throw new ConflictError(
      'Primary branch cannot be deactivated directly. Assign another active branch as primary first.',
      undefined,
      'PRIMARY_BRANCH_LOCKED'
    );
  }
  if (!branch.isActive) {
    throw new ConflictError('Branch is already inactive.');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.tenantBranch.update({
      where: { id: branchId },
      data: { isActive: false },
    });

    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: 'TENANT_BRANCH_DEACTIVATED',
      entity: 'TenantBranch',
      entityId: row.id,
      eventType: 'tenant',
      details: { tenantId, name: row.name, reason: reason?.trim() || null },
      ipAddress: actor.ipAddress,
      correlationId: actor.correlationId,
    });

    return row;
  });

  return {
    ...updated,
    createdAt: updated.createdAt.toISOString(),
    updatedAt: updated.updatedAt.toISOString(),
  };
}

/**
 * Authoritative SaaS Subscription Entitlement Resolver.
 * Strictly isolated from SaaS Platform staff permissions (PortalUser / RolePermission)
 * and separate from Salon Operational Staff permissions.
 */
export async function resolveTenantSubscriptionEntitlements(
  prisma: PrismaClient,
  tenantId: string
) {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    include: {
      branches: { where: { isActive: true } },
      contractPlanVersion: { include: { entitlements: true, quota: true } },
      subscriptions: {
        include: {
          contractSnapshot: true,
          planVersion: { include: { entitlements: true, quota: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 1,
      },
    },
  });

  if (!tenant) {
    throw new NotFoundError('Tenant was not found.', 'TENANT_NOT_FOUND');
  }

  const sub = tenant.subscriptions[0] ?? null;
  const snapshot = sub?.contractSnapshot ?? null;
  const planVer = sub?.planVersion ?? tenant.contractPlanVersion;

  const isTenantOperationalStatusAllowed =
    tenant.status === 'ACTIVE' || tenant.status === 'TRIAL' || tenant.status === 'PAST_DUE';
  const isSubscriptionAccessGranted =
    sub !== null &&
    (sub.status === 'ACTIVE' ||
      sub.status === 'TRIALING' ||
      sub.status === 'GRACE' ||
      sub.status === 'PAST_DUE');

  const operationalAccessEnabled =
    isTenantOperationalStatusAllowed && isSubscriptionAccessGranted;

  const rawModules =
    snapshot?.allowedModules ??
    planVer.entitlements.filter((e) => e.isEnabled).map((e) => e.featureKey);

  const maxBranches =
    snapshot?.maxBranches ?? planVer.quota?.maxBranches ?? planVer.includedBranches;
  const maxStaff = snapshot?.maxStaff ?? planVer.quota?.maxStaff ?? 8;
  const maxDevices = snapshot?.maxDevices ?? planVer.quota?.maxDevices ?? 1;
  const activeBranches = tenant.branches.length;

  return {
    entitlementLayer: 'SAAS_TENANT_SUBSCRIPTION',
    tenantId: tenant.id,
    tenantStatus: tenant.status,
    subscriptionId: sub?.id ?? null,
    subscriptionStatus: sub?.status ?? null,
    planCode: sub?.planCode ?? tenant.contractPlanCode,
    planVersionId: sub?.planVersionId ?? tenant.contractPlanVersionId,
    operationalAccessEnabled,
    accessMode: operationalAccessEnabled
      ? sub?.status === 'GRACE' || sub?.status === 'PAST_DUE'
        ? 'ACTIVE_WITH_RENEWAL_WARNING'
        : 'FULL_ENTITLED_ACCESS'
      : sub?.status === 'PENDING'
        ? 'PENDING_INITIAL_SETTLEMENT'
        : 'LOCKED_OR_READ_ONLY',
    allowedModules: operationalAccessEnabled ? rawModules : [],
    contractedModules: rawModules,
    quotas: {
      maxBranches,
      activeBranches,
      remainingBranches: Math.max(0, maxBranches - activeBranches),
      maxStaff,
      maxDevices,
    },
    asOfDate: todayIsoKarachi(),
  };
}

export async function getTenantActivityHistory(prisma: PrismaClient, tenantId: string) {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    include: {
      statusHistory: { orderBy: { changedAt: 'desc' }, take: 50 },
      lifecycleHistory: { orderBy: { createdAt: 'desc' }, take: 50 },
      priceHistory: { orderBy: { createdAt: 'desc' }, take: 50 },
      onboardingState: true,
    },
  });

  if (!tenant) {
    throw new NotFoundError('Tenant was not found.', 'TENANT_NOT_FOUND');
  }

  return {
    tenantId: tenant.id,
    statusHistory: tenant.statusHistory.map((h) => ({
      ...h,
      changedAt: h.changedAt.toISOString(),
    })),
    lifecycleHistory: tenant.lifecycleHistory.map((h) => ({
      ...h,
      previousPeriodEnd: h.previousPeriodEnd ? utcDateToIsoDate(h.previousPeriodEnd) : null,
      newPeriodEnd: h.newPeriodEnd ? utcDateToIsoDate(h.newPeriodEnd) : null,
      graceUntil: h.graceUntil ? utcDateToIsoDate(h.graceUntil) : null,
      createdAt: h.createdAt.toISOString(),
    })),
    priceHistory: tenant.priceHistory.map((p) => ({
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
      createdAt: p.createdAt.toISOString(),
    })),
    onboardingHistory: Array.isArray(tenant.onboardingState?.stageHistoryJson)
      ? tenant.onboardingState.stageHistoryJson
      : [],
  };
}
