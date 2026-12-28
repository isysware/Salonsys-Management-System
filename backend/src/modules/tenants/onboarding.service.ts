import { Prisma, type PrismaClient } from '@prisma/client';
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../lib/errors.js';
import { todayIsoKarachi, utcDateToIsoDate } from '../../lib/dates.js';
import { serializePaisaDTO } from '../../lib/money.js';
import {
  queueEmailNotification,
  renderSubscriptionActivatedEmail,
} from '../notifications/emailNotification.service.js';
import type { AuthenticatedActorContext } from '../../types/express.js';
import { recordAuditEvent } from '../audit/audit.service.js';
import { enqueueOutboxEvent, runWithIdempotency } from '../integration/outbox.service.js';
import { resolveEffectivePlanVersion } from '../plans/plans.service.js';
import {
  provisionTenantInsideTransaction,
  SLUG_REGEX,
  type AtomicOnboardInput,
} from './provisioning.helper.js';

interface StagedOnboardingDraft {
  stage1?: {
    name: string;
    slug: string;
    timezone?: string;
    notes?: string;
  };
  stage2?: {
    branches: AtomicOnboardInput['branches'];
  };
  stage3?: {
    owner: AtomicOnboardInput['owner'];
  };
  stage4?: {
    planCode: AtomicOnboardInput['planCode'];
    planVersionId?: string;
    billingCycle: AtomicOnboardInput['billingCycle'];
    billingAnchorType?: AtomicOnboardInput['billingAnchorType'];
    startDate?: string;
    periodEnd?: string;
    agreedMonthlyPaisa?: number;
    agreedSetupFeePaisa?: number;
    extraBranchPricePaisa?: number;
    setupFeeWaived?: boolean;
    discountPaisa?: number;
  };
  stage5?: {
    reviewed: boolean;
  };
}

function serializeOnboardingStateDto(row: {
  id: string;
  tenantId: string | null;
  provisioningStatus: string;
  currentStage: number;
  completedStep: number;
  idempotencyKey: string | null;
  onboardedById: string | null;
  onboardedAt: Date;
  provisionedAt: Date | null;
  failureReason: string | null;
  draftPayloadJson: unknown;
  stageHistoryJson: unknown;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: row.id,
    tenantId: row.tenantId,
    provisioningStatus: row.provisioningStatus,
    currentStage: row.currentStage,
    completedStep: row.completedStep,
    idempotencyKey: row.idempotencyKey,
    onboardedById: row.onboardedById,
    onboardedAt: row.onboardedAt.toISOString(),
    provisionedAt: row.provisionedAt?.toISOString() ?? null,
    failureReason: row.failureReason,
    draftPayload: row.draftPayloadJson ?? null,
    stageHistory: Array.isArray(row.stageHistoryJson) ? row.stageHistoryJson : [],
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function startStagedOnboarding(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  input: { idempotencyKey?: string; initialBusiness?: StagedOnboardingDraft['stage1'] }
) {
  return runWithIdempotency({
    prisma,
    idempotencyKey: input.idempotencyKey,
    scope: 'ONBOARDING_START',
    actorId: actor.userId,
    requestPayload: input,
    execute: async () => {
      if (input.initialBusiness) {
        const slug = input.initialBusiness.slug.trim().toLowerCase();
        if (!SLUG_REGEX.test(slug) || slug.length < 3) {
          throw new ValidationError('Invalid salon slug format.', undefined, 'INVALID_SLUG');
        }
        const dup = await prisma.tenant.findUnique({ where: { slug } });
        if (dup) {
          throw new ConflictError(`Slug '${slug}' is already taken.`, undefined, 'DUPLICATE_TENANT_SLUG');
        }
      }

      const draft: StagedOnboardingDraft = input.initialBusiness
        ? {
            stage1: {
              ...input.initialBusiness,
              slug: input.initialBusiness.slug.trim().toLowerCase(),
            },
          }
        : {};

      const historyEntry = {
        stage: 1,
        action: 'ONBOARDING_STARTED',
        status: 'DRAFT',
        actorId: actor.userId,
        actorName: actor.name,
        timestamp: new Date().toISOString(),
      };

      const row = await prisma.$transaction(async (tx) => {
        const created = await tx.tenantOnboardingState.create({
          data: {
            tenantId: null,
            provisioningStatus: 'DRAFT',
            currentStage: input.initialBusiness ? 2 : 1,
            completedStep: input.initialBusiness ? 1 : 0,
            idempotencyKey: input.idempotencyKey?.trim() || null,
            onboardedById: actor.userId,
            draftPayloadJson: draft as Prisma.InputJsonValue,
            stageHistoryJson: [historyEntry],
          },
        });

        await recordAuditEvent(tx, {
          actorId: actor.userId,
          actorName: actor.name,
          actorRole: actor.roleCode,
          action: 'ONBOARDING_STARTED',
          entity: 'TenantOnboardingState',
          entityId: created.id,
          eventType: 'tenant',
          details: { completedStep: created.completedStep },
          ipAddress: actor.ipAddress,
          correlationId: actor.correlationId,
        });

        return created;
      });

      return {
        statusCode: 201,
        body: { onboarding: serializeOnboardingStateDto(row) },
      };
    },
  });
}

export async function getStagedOnboarding(prisma: PrismaClient, onboardingId: string) {
  const row = await prisma.tenantOnboardingState.findUnique({
    where: { id: onboardingId },
  });
  if (!row) {
    throw new NotFoundError('Onboarding session was not found.', 'ONBOARDING_NOT_FOUND');
  }
  return serializeOnboardingStateDto(row);
}

export async function saveOnboardingStage(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  onboardingId: string,
  stage: number,
  data: Record<string, unknown>
) {
  const row = await prisma.tenantOnboardingState.findUnique({
    where: { id: onboardingId },
  });
  if (!row) {
    throw new NotFoundError('Onboarding session was not found.', 'ONBOARDING_NOT_FOUND');
  }
  if (row.provisioningStatus === 'ABANDONED') {
    throw new ConflictError('Abandoned onboarding session cannot be modified.', undefined, 'ONBOARDING_ABANDONED');
  }
  if (row.tenantId !== null || row.provisioningStatus === 'PENDING_PROVISIONING' || row.provisioningStatus === 'PROVISIONED') {
    throw new ConflictError('Completed onboarding cannot be edited via draft stage endpoints.', undefined, 'ONBOARDING_ALREADY_COMPLETED');
  }

  // Enforce sequential stage progression (allow updating already completed stage <= completedStep + 1)
  if (stage < 1 || stage > 5) {
    throw new ValidationError('Stage must be between 1 and 5 before completion.');
  }
  if (stage > row.completedStep + 1) {
    throw new ValidationError(
      `Cannot skip onboarding stage: stage ${row.completedStep + 1} must be completed before stage ${stage}.`,
      undefined,
      'ONBOARDING_STAGE_SKIPPED'
    );
  }

  const draft: StagedOnboardingDraft = ((row.draftPayloadJson as StagedOnboardingDraft) || {});

  if (stage === 1) {
    const s1 = data as NonNullable<StagedOnboardingDraft['stage1']>;
    const slug = s1.slug.trim().toLowerCase();
    if (!SLUG_REGEX.test(slug) || slug.length < 3 || slug.length > 80) {
      throw new ValidationError('Invalid salon slug format.', undefined, 'INVALID_SLUG');
    }
    const existingSlug = await prisma.tenant.findUnique({ where: { slug } });
    if (existingSlug) {
      throw new ConflictError(`A salon with slug '${slug}' already exists.`, undefined, 'DUPLICATE_TENANT_SLUG');
    }
    draft.stage1 = {
      name: s1.name.trim(),
      slug,
      timezone: s1.timezone?.trim() || 'Asia/Karachi',
      notes: s1.notes?.trim() || undefined,
    };
  } else if (stage === 2) {
    const s2 = data as NonNullable<StagedOnboardingDraft['stage2']>;
    if (!s2.branches || s2.branches.length === 0) {
      throw new ValidationError('At least one branch is required.');
    }
    const primaryCount = s2.branches.filter((b) => b.isPrimary).length;
    if (primaryCount !== 1) {
      throw new ValidationError('Exactly one branch must be marked as primary.');
    }
    draft.stage2 = { branches: s2.branches };
  } else if (stage === 3) {
    const s3 = data as NonNullable<StagedOnboardingDraft['stage3']>;
    draft.stage3 = { owner: s3.owner };
  } else if (stage === 4) {
    const s4 = data as NonNullable<StagedOnboardingDraft['stage4']>;
    const plan = await prisma.plan.findUnique({
      where: { code: s4.planCode },
      include: {
        versions: { include: { entitlements: true, quota: true }, orderBy: { versionNumber: 'desc' } },
        currentVersion: { include: { entitlements: true, quota: true } },
      },
    });
    if (!plan) {
      throw new NotFoundError(`Plan '${s4.planCode}' not found.`, 'PLAN_NOT_FOUND');
    }
    if (plan.isArchived) {
      throw new ConflictError(`Plan '${plan.name}' is archived and cannot be selected for new signups.`, undefined, 'PLAN_ARCHIVED');
    }

    const startDate = s4.startDate || todayIsoKarachi();
    const version = s4.planVersionId
      ? plan.versions.find((v) => v.id === s4.planVersionId)
      : resolveEffectivePlanVersion(plan.versions, startDate) || plan.currentVersion;
    if (!version) {
      throw new NotFoundError('No effective plan version found.');
    }
    if (utcDateToIsoDate(version.effectiveFrom) > startDate) {
      throw new ValidationError(
        `Selected plan version is not yet effective on ${startDate}.`,
        undefined,
        'PLAN_VERSION_NOT_YET_EFFECTIVE'
      );
    }
    const branchCount = draft.stage2?.branches.length ?? 1;
    const maxBranches = version.quota?.maxBranches ?? version.includedBranches;
    if (plan.code === 'BASIC' && branchCount > 1) {
      throw new ValidationError(
        'Basic plan permits only 1 branch. Update branch configuration before selecting Basic.',
        undefined,
        'BASIC_BRANCH_LIMIT'
      );
    }
    if (branchCount > maxBranches) {
      throw new ValidationError(
        `Configured ${branchCount} branches exceeds plan limit (${maxBranches}).`,
        undefined,
        'BRANCH_QUOTA_EXCEEDED'
      );
    }
    draft.stage4 = {
      ...s4,
      planVersionId: version.id,
      startDate,
    };
  } else if (stage === 5) {
    if (!draft.stage1 || !draft.stage2 || !draft.stage3 || !draft.stage4) {
      throw new ValidationError('All stages 1–4 must be saved before review stage 5.');
    }
    draft.stage5 = { reviewed: true };
  }

  const nextCompleted = Math.max(row.completedStep, stage);
  const nextCurrent = Math.min(6, Math.max(row.currentStage, stage + 1));
  const prevHistory = Array.isArray(row.stageHistoryJson) ? row.stageHistoryJson : [];
  const nextHistory = [
    ...prevHistory,
    {
      stage,
      action: `STAGE_${stage}_SAVED`,
      status: 'DRAFT',
      actorId: actor.userId,
      actorName: actor.name,
      timestamp: new Date().toISOString(),
    },
  ];

  const updated = await prisma.$transaction(async (tx) => {
    const saved = await tx.tenantOnboardingState.update({
      where: { id: row.id },
      data: {
        currentStage: nextCurrent,
        completedStep: nextCompleted,
        draftPayloadJson: draft as Prisma.InputJsonValue,
        stageHistoryJson: nextHistory as Prisma.InputJsonValue,
        failureReason: null,
      },
    });

    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: 'ONBOARDING_STAGE_SAVED',
      entity: 'TenantOnboardingState',
      entityId: saved.id,
      eventType: 'tenant',
      details: { stage, completedStep: nextCompleted },
      ipAddress: actor.ipAddress,
      correlationId: actor.correlationId,
    });

    return saved;
  });

  return serializeOnboardingStateDto(updated);
}

export async function completeStagedOnboarding(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  onboardingId: string,
  idempotencyKey?: string
) {
  return runWithIdempotency({
    prisma,
    idempotencyKey,
    scope: `ONBOARDING_COMPLETE:${onboardingId}`,
    actorId: actor.userId,
    requestPayload: { onboardingId },
    execute: async () => {
      const row = await prisma.tenantOnboardingState.findUnique({
        where: { id: onboardingId },
      });
      if (!row) {
        throw new NotFoundError('Onboarding session was not found.', 'ONBOARDING_NOT_FOUND');
      }
      if (row.provisioningStatus === 'ABANDONED') {
        throw new ConflictError('Cannot complete an abandoned onboarding attempt.', undefined, 'ONBOARDING_ABANDONED');
      }
      if (row.tenantId !== null) {
        throw new ConflictError('Onboarding session has already provisioned a tenant.', undefined, 'ONBOARDING_ALREADY_COMPLETED');
      }
      if (row.completedStep < 5) {
        throw new ValidationError(
          `Cannot complete onboarding at stage ${row.completedStep}. Stages 1–5 must be completed first.`,
          undefined,
          'ONBOARDING_PREREQUISITES_INCOMPLETE'
        );
      }

      const draft = (row.draftPayloadJson as StagedOnboardingDraft) || {};
      if (!draft.stage1 || !draft.stage2 || !draft.stage3 || !draft.stage4) {
        throw new ValidationError('Missing staged onboarding payloads.', undefined, 'ONBOARDING_PREREQUISITES_INCOMPLETE');
      }

      const atomicInput: AtomicOnboardInput = {
        name: draft.stage1.name,
        slug: draft.stage1.slug,
        timezone: draft.stage1.timezone,
        notes: draft.stage1.notes,
        branches: draft.stage2.branches,
        owner: draft.stage3.owner,
        ...draft.stage4,
        idempotencyKey: idempotencyKey || row.idempotencyKey || undefined,
      };

      const provisioned = await prisma.$transaction((tx) =>
        provisionTenantInsideTransaction(tx, actor, atomicInput, row.id)
      );

      const ownerEmail = (provisioned as any).owner?.email || (atomicInput as any).ownerEmail || (provisioned.tenant as any).ownerEmail;
      if (ownerEmail) {
        queueEmailNotification(prisma, {
          tenantId: provisioned.tenant.id,
          type: 'SUBSCRIPTION_ACTIVATED',
          eventKey: `SUBSCRIPTION_ACTIVATED:${provisioned.subscription.id}`,
          recipientEmail: ownerEmail,
          email: renderSubscriptionActivatedEmail({
            salonName: provisioned.tenant.name,
            planName: provisioned.subscription.planCode,
            billingCycle: provisioned.subscription.billingCycle,
            startDate: provisioned.subscription.currentPeriodStart,
            nextRenewalDate: provisioned.subscription.currentPeriodEnd,
            amountPaisa: Number((provisioned.subscription as any).agreedMonthlyPricePaisa ?? (provisioned.subscription as any).monthlyRatePaisa ?? 0),
          }),
        });
      }

      return {
        statusCode: 201,
        body: {
          tenant: {
            id: provisioned.tenant.id,
            name: provisioned.tenant.name,
            slug: provisioned.tenant.slug,
            status: provisioned.tenant.status,
            contractPlanCode: provisioned.tenant.contractPlanCode,
            contractPlanVersionId: provisioned.tenant.contractPlanVersionId,
            contractMonthlyPaisa: serializePaisaDTO(provisioned.tenant.contractMonthlyPaisa),
          },
          subscription: {
            id: provisioned.subscription.id,
            status: provisioned.subscription.status,
            billingCycle: provisioned.subscription.billingCycle,
            currentPeriodStart: utcDateToIsoDate(provisioned.subscription.currentPeriodStart),
            currentPeriodEnd: utcDateToIsoDate(provisioned.subscription.currentPeriodEnd),
          },
          initialInvoice: provisioned.initialInvoice,
          onboarding: serializeOnboardingStateDto(provisioned.onboardingState),
          externalMapping: {
            syncStatus: provisioned.externalMapping.syncStatus,
            externalTenantId: provisioned.externalMapping.externalTenantId,
          },
          outboxEventId: provisioned.outboxEvent.id,
        },
      };
    },
  });
}

export async function abandonStagedOnboarding(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  onboardingId: string,
  reason: string
) {
  const row = await prisma.tenantOnboardingState.findUnique({ where: { id: onboardingId } });
  if (!row) {
    throw new NotFoundError('Onboarding session was not found.', 'ONBOARDING_NOT_FOUND');
  }
  if (row.tenantId !== null) {
    throw new ConflictError(
      'Cannot abandon onboarding after tenant record has been provisioned.',
      undefined,
      'ONBOARDING_ALREADY_COMPLETED'
    );
  }
  if (row.provisioningStatus === 'ABANDONED') {
    throw new ConflictError('Onboarding session is already abandoned.');
  }

  const prevHistory = Array.isArray(row.stageHistoryJson) ? row.stageHistoryJson : [];
  const nextHistory = [
    ...prevHistory,
    {
      stage: row.currentStage,
      action: 'ONBOARDING_ABANDONED',
      status: 'ABANDONED',
      reason: reason.trim(),
      actorId: actor.userId,
      actorName: actor.name,
      timestamp: new Date().toISOString(),
    },
  ];

  const updated = await prisma.$transaction(async (tx) => {
    const saved = await tx.tenantOnboardingState.update({
      where: { id: row.id },
      data: {
        provisioningStatus: 'ABANDONED',
        failureReason: reason.trim(),
        stageHistoryJson: nextHistory as Prisma.InputJsonValue,
      },
    });

    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: 'ONBOARDING_ABANDONED',
      entity: 'TenantOnboardingState',
      entityId: saved.id,
      eventType: 'tenant',
      details: { reason: reason.trim(), completedStep: saved.completedStep },
      ipAddress: actor.ipAddress,
      correlationId: actor.correlationId,
    });

    return saved;
  });

  return serializeOnboardingStateDto(updated);
}

export async function retryOnboardingProvisioning(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  onboardingId: string,
  note?: string
) {
  const row = await prisma.tenantOnboardingState.findUnique({
    where: { id: onboardingId },
    include: {
      tenant: {
        include: {
          owner: true,
          branches: true,
          subscriptions: { include: { contractSnapshot: true }, orderBy: { createdAt: 'desc' }, take: 1 },
        },
      },
    },
  });

  if (!row) {
    throw new NotFoundError('Onboarding session was not found.', 'ONBOARDING_NOT_FOUND');
  }
  if (row.provisioningStatus === 'ABANDONED') {
    throw new ConflictError('Abandoned onboarding cannot be retried.');
  }
  if (row.provisioningStatus === 'PROVISIONED') {
    throw new ConflictError('Onboarding provisioning is already completed.');
  }
  if (row.provisioningStatus === 'DRAFT' || !row.tenant) {
    throw new ConflictError(
      'Draft onboarding has not reached provisioning yet; call /complete first.',
      undefined,
      'ONBOARDING_NOT_READY_FOR_RETRY'
    );
  }

  const prevHistory = Array.isArray(row.stageHistoryJson) ? row.stageHistoryJson : [];
  const nextHistory = [
    ...prevHistory,
    {
      stage: 6,
      action: 'PROVISIONING_RETRY_QUEUED',
      status: 'PENDING_PROVISIONING',
      reason: note?.trim() || 'Manual retry queued',
      actorId: actor.userId,
      actorName: actor.name,
      timestamp: new Date().toISOString(),
    },
  ];

  const result = await prisma.$transaction(async (tx) => {
    const updated = await tx.tenantOnboardingState.update({
      where: { id: row.id },
      data: {
        provisioningStatus: 'PENDING_PROVISIONING',
        failureReason: null,
        stageHistoryJson: nextHistory as Prisma.InputJsonValue,
      },
    });

    // Retry the original canonical provisioning event. A separate lifecycle
    // event cannot create a missing Operational tenant and would turn a safe
    // recovery into a 404. Reusing the canonical payload and event semantics
    // preserves receiver idempotency and recovers receiver-commit/SaaS-ack
    // failures without creating duplicate tenants or owners.
    const original = await tx.transactionalOutboxEvent.findFirst({
      where: { aggregateType: 'Tenant', aggregateId: row.tenant!.id, eventType: 'tenant.provisioned' },
      orderBy: { createdAt: 'asc' },
    });
    if (!original) {
      throw new ConflictError('The canonical provisioning event is missing; manual identity resolution is required.', undefined, 'PROVISIONING_EVENT_MISSING');
    }
    const outboxEvent = await tx.transactionalOutboxEvent.update({
      where: { id: original.id },
      data: { status: 'PENDING', nextRetryAt: null, lastError: null },
    });

    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: 'ONBOARDING_RETRY_QUEUED',
      entity: 'TenantOnboardingState',
      entityId: row.id,
      eventType: 'tenant',
      details: { tenantId: row.tenant!.id, outboxEventId: outboxEvent.id },
      ipAddress: actor.ipAddress,
      correlationId: actor.correlationId,
    });

    return { onboarding: serializeOnboardingStateDto(updated), outboxEventId: outboxEvent.id };
  });

  return result;
}
