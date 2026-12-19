import { createHash, createHmac } from 'node:crypto';
import { getEnv } from '../../config/env.js';
import type { OutboxDeliveryStatus, Prisma, PrismaClient } from '@prisma/client';
import { ConflictError, NotFoundError } from '../../lib/errors.js';
import type { AuthenticatedActorContext } from '../../types/express.js';
import { recordAuditEvent, type PrismaTx } from '../audit/audit.service.js';
import { INTEGRATION_CONTRACT_VERSION, deliverOutboxEvent } from './delivery.service.js';
import { assertIntegrationBoundary } from './integrationSafety.js';
import { assertConnectedDatabase } from '../../config/databaseTarget.js';

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((v) => canonicalJson(v)).join(',')}]`;
  }
  const keys = Object.keys(value as Record<string, unknown>).sort();
  return `{${keys
    .map((k) => `${JSON.stringify(k)}:${canonicalJson((value as Record<string, unknown>)[k])}`)
    .join(',')}}`;
}

export function hashRequestPayload(payload: unknown): string {
  return createHash('sha256').update(canonicalJson(payload)).digest('hex');
}

export async function runWithIdempotency<T>(params: {
  prisma: PrismaClient;
  idempotencyKey: string | undefined;
  scope: string;
  actorId: string;
  requestPayload: unknown;
  execute: () => Promise<{ statusCode: number; body: T }>;
}): Promise<{ statusCode: number; body: T; replayed: boolean }> {
  const key = params.idempotencyKey?.trim();
  if (!key) {
    const result = await params.execute();
    return { ...result, replayed: false };
  }

  const scopedKey = `${params.scope}:${key}`;
  const requestHash = hashRequestPayload(params.requestPayload);
  const existing = await params.prisma.idempotencyRecord.findUnique({
    where: { idempotencyKey: scopedKey },
  });

  if (existing) {
    if (existing.requestHash !== requestHash) {
      throw new ConflictError(
        'Idempotency key was already used with a different request payload.',
        { scope: params.scope },
        'IDEMPOTENCY_KEY_CONFLICT'
      );
    }
    if (existing.status === 'IN_PROGRESS') {
      throw new ConflictError(
        'A request with this idempotency key is currently in progress.',
        undefined,
        'IDEMPOTENCY_IN_PROGRESS'
      );
    }
    if (existing.status === 'COMPLETED' && existing.responseBodyJson !== null) {
      return {
        statusCode: existing.responseStatus ?? 200,
        body: existing.responseBodyJson as T,
        replayed: true,
      };
    }
    // Previous FAILED record can be retried cleanly
    await params.prisma.idempotencyRecord.update({
      where: { id: existing.id },
      data: {
        status: 'IN_PROGRESS',
        responseStatus: null,
        responseBodyJson: undefined,
      },
    });
  } else {
    try {
      await params.prisma.idempotencyRecord.create({
        data: {
          idempotencyKey: scopedKey,
          scope: params.scope,
          actorId: params.actorId,
          requestHash,
          status: 'IN_PROGRESS',
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        },
      });
    } catch {
      throw new ConflictError(
        'Duplicate concurrent request detected for this idempotency key.',
        undefined,
        'IDEMPOTENCY_CONFLICT'
      );
    }
  }

  try {
    const result = await params.execute();
    await params.prisma.idempotencyRecord.update({
      where: { idempotencyKey: scopedKey },
      data: {
        status: 'COMPLETED',
        responseStatus: result.statusCode,
        responseBodyJson: JSON.parse(JSON.stringify(result.body)) as Prisma.InputJsonValue,
      },
    });
    return { ...result, replayed: false };
  } catch (err) {
    await params.prisma.idempotencyRecord
      .update({
        where: { idempotencyKey: scopedKey },
        data: { status: 'FAILED' },
      })
      .catch(() => {});
    throw err;
  }
}

export async function enqueueOutboxEvent(
  db: PrismaTx,
  input: {
    aggregateType: string;
    aggregateId: string;
    eventType: string;
    payload: Record<string, unknown>;
    correlationId?: string | null;
  }
) {
  return db.transactionalOutboxEvent.create({
    data: {
      aggregateType: input.aggregateType,
      aggregateId: input.aggregateId,
      eventType: input.eventType,
      targetSystem: 'SALON_OPERATIONS_APP',
      payloadJson: input.payload as Prisma.InputJsonValue,
      status: 'PENDING',
      attempts: 0,
      maxAttempts: 5,
      correlationId: input.correlationId ?? null,
    },
  });
}

export async function getTenantIntegrationDetails(prisma: PrismaClient, tenantId: string) {
  const [tenant, mapping, outboxEvents] = await Promise.all([
    prisma.tenant.findUnique({
      where: { id: tenantId },
      include: { onboardingState: true },
    }),
    prisma.externalAppTenantMapping.findUnique({ where: { tenantId } }),
    prisma.transactionalOutboxEvent.findMany({
      where: { aggregateId: tenantId },
      orderBy: { createdAt: 'desc' },
      take: 25,
      include: { deliveryLogs: { orderBy: { attemptNumber: 'desc' }, take: 5 } },
    }),
  ]);

  if (!tenant) {
    throw new NotFoundError('Tenant was not found.', 'TENANT_NOT_FOUND');
  }

  return {
    tenantId: tenant.id,
    slug: tenant.slug,
    onboardingProvisioningStatus: tenant.onboardingState?.provisioningStatus ?? null,
    externalMapping: mapping
      ? {
          id: mapping.id,
          externalTenantId: mapping.externalTenantId,
          externalDefaultBranchId: mapping.externalDefaultBranchId,
          externalOwnerUserId: mapping.externalOwnerUserId,
          syncStatus: mapping.syncStatus,
          entitlementVersion: mapping.entitlementVersion,
          lastSyncedAt: mapping.lastSyncedAt?.toISOString() ?? null,
          lastSyncError: mapping.lastSyncError,
          updatedAt: mapping.updatedAt.toISOString(),
        }
      : null,
    outboxEvents: outboxEvents.map((e) => ({
      id: e.id,
      eventType: e.eventType,
      status: e.status,
      attempts: e.attempts,
      maxAttempts: e.maxAttempts,
      lastError: e.lastError,
      correlationId: e.correlationId,
      deliveredAt: e.deliveredAt?.toISOString() ?? null,
      createdAt: e.createdAt.toISOString(),
      deliveryLogs: e.deliveryLogs,
    })),
  };
}

export async function requestOwnerActivation(prisma: PrismaClient, actor: AuthenticatedActorContext, tenantId: string) {
  const env = getEnv();
  assertIntegrationBoundary({
    environment: env.INTEGRATION_ENVIRONMENT,
    expectedDatabase: env.INTEGRATION_EXPECTED_DATABASE,
    databaseUrl: env.DATABASE_URL,
    destinationUrl: env.OPERATIONAL_INTEGRATION_URL,
    allowedDestinationUrl: env.INTEGRATION_ALLOWED_DESTINATION_URL,
  });
  await assertConnectedDatabase(prisma, env.INTEGRATION_EXPECTED_DATABASE!);
  if (!env.OPERATIONAL_INTEGRATION_ENABLED || !env.OPERATIONAL_INTEGRATION_URL || !env.OPERATIONAL_INTEGRATION_TOKEN) throw new ConflictError('Operational integration is not enabled or configured.', undefined, 'INTEGRATION_UNAVAILABLE');
  let mapping = await prisma.externalAppTenantMapping.findUnique({ where: { tenantId } });
  if (!mapping || mapping.syncStatus !== 'SYNCED' || !mapping.externalTenantId || !mapping.externalOwnerUserId) {
    const provisionEvent = await prisma.transactionalOutboxEvent.findFirst({
      where: { aggregateId: tenantId, eventType: 'tenant.provisioned' },
      orderBy: { createdAt: 'desc' },
    });
    if (provisionEvent && provisionEvent.status !== 'DELIVERED') {
      if (provisionEvent.status !== 'PENDING') {
        await prisma.transactionalOutboxEvent.update({
          where: { id: provisionEvent.id },
          data: { status: 'PENDING', nextRetryAt: null, lastError: null },
        });
      }
      await deliverOutboxEvent(prisma, provisionEvent.id);
      mapping = await prisma.externalAppTenantMapping.findUnique({ where: { tenantId } });
    }
  }
  if (!mapping || mapping.syncStatus !== 'SYNCED' || !mapping.externalTenantId || !mapping.externalOwnerUserId) throw new ConflictError('Salon is not fully provisioned in the operational system.', { syncStatus: mapping?.syncStatus ?? 'MISSING' }, 'OPERATIONAL_NOT_SYNCED');
  const body = JSON.stringify({ tenantId: mapping.externalTenantId, ownerUserId: mapping.externalOwnerUserId });
  const signature = createHmac('sha256', env.OPERATIONAL_INTEGRATION_TOKEN).update(body).digest('hex');
  const response = await fetch(`${env.OPERATIONAL_INTEGRATION_URL.replace(/\/$/, '')}/api/v1/integration/v1/owner-activation`, { method: 'POST', headers: { authorization: `Bearer ${env.OPERATIONAL_INTEGRATION_TOKEN}`, 'content-type': 'application/json', 'x-salonsys-contract-version': INTEGRATION_CONTRACT_VERSION, 'x-salonsys-event-signature': signature }, body, signal: AbortSignal.timeout(env.OPERATIONAL_INTEGRATION_TIMEOUT_MS) });
  const result = (await response.json().catch(() => ({}))) as {
    accepted?: boolean;
    error?: string;
    activationPath?: string;
    expiresAt?: string;
  };
  if (!response.ok || result.accepted !== true || typeof result.activationPath !== 'string') throw new ConflictError(result.error || 'Operational owner activation was rejected.', undefined, 'OWNER_ACTIVATION_FAILED');
  await recordAuditEvent(prisma, { actorId: actor.userId, actorName: actor.name, actorRole: actor.roleCode, action: 'OWNER_ACTIVATION_LINK_GENERATED', entity: 'Tenant', entityId: tenantId, eventType: 'security', details: { externalTenantId: mapping.externalTenantId, externalOwnerUserId: mapping.externalOwnerUserId, expiresAt: result.expiresAt }, ipAddress: actor.ipAddress, correlationId: actor.correlationId });
  return { activationPath: result.activationPath, expiresAt: result.expiresAt, syncStatus: mapping.syncStatus };
}

export async function updateTenantExternalMapping(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  tenantId: string,
  input: {
    externalTenantId?: string | null;
    externalDefaultBranchId?: string | null;
    externalOwnerUserId?: string | null;
    syncStatus?: 'PENDING' | 'FAILED' | 'UNCONFIGURED';
    lastSyncError?: string | null;
  }
) {
  const existing = await prisma.externalAppTenantMapping.findUnique({
    where: { tenantId },
  });
  if (!existing) {
    throw new NotFoundError('External tenant mapping was not found.', 'MAPPING_NOT_FOUND');
  }

  // Honest integration boundary: cannot claim live external sync without verified external delivery
  if (input.externalTenantId) {
    const conflict = await prisma.externalAppTenantMapping.findFirst({
      where: {
        externalTenantId: input.externalTenantId.trim(),
        NOT: { tenantId },
      },
    });
    if (conflict) {
      throw new ConflictError(
        `External tenant ID '${input.externalTenantId}' is already mapped to another tenant.`,
        undefined,
        'DUPLICATE_EXTERNAL_TENANT_ID'
      );
    }
  }

  const updated = await prisma.$transaction(async (tx) => {
    const next = await tx.externalAppTenantMapping.update({
      where: { tenantId },
      data: {
        ...(input.externalTenantId !== undefined
          ? { externalTenantId: input.externalTenantId?.trim() || null }
          : {}),
        ...(input.externalDefaultBranchId !== undefined
          ? { externalDefaultBranchId: input.externalDefaultBranchId?.trim() || null }
          : {}),
        ...(input.externalOwnerUserId !== undefined
          ? { externalOwnerUserId: input.externalOwnerUserId?.trim() || null }
          : {}),
        ...(input.syncStatus !== undefined ? { syncStatus: input.syncStatus } : {}),
        ...(input.lastSyncError !== undefined ? { lastSyncError: input.lastSyncError } : {}),
        entitlementVersion: { increment: 1 },
      },
    });

    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: 'EXTERNAL_TENANT_MAPPING_UPDATED',
      entity: 'ExternalAppTenantMapping',
      entityId: next.id,
      eventType: 'tenant',
      details: {
        tenantId,
        previousSyncStatus: existing.syncStatus,
        newSyncStatus: next.syncStatus,
        externalTenantId: next.externalTenantId,
      },
      ipAddress: actor.ipAddress,
      correlationId: actor.correlationId,
    });

    return next;
  });

  return {
    ...updated,
    lastSyncedAt: updated.lastSyncedAt?.toISOString() ?? null,
    createdAt: updated.createdAt.toISOString(),
    updatedAt: updated.updatedAt.toISOString(),
  };
}

export async function listOutboxEvents(
  prisma: PrismaClient,
  query: {
    page: number;
    pageSize: number;
    status?: OutboxDeliveryStatus;
    aggregateType?: string;
    aggregateId?: string;
  }
) {
  const where: Prisma.TransactionalOutboxEventWhereInput = {};
  if (query.status) where.status = query.status;
  if (query.aggregateType) where.aggregateType = query.aggregateType;
  if (query.aggregateId) where.aggregateId = query.aggregateId;

  const skip = (query.page - 1) * query.pageSize;
  const [total, items] = await Promise.all([
    prisma.transactionalOutboxEvent.count({ where }),
    prisma.transactionalOutboxEvent.findMany({
      where,
      include: { deliveryLogs: { orderBy: { attemptNumber: 'desc' }, take: 5 } },
      orderBy: { createdAt: 'desc' },
      skip,
      take: query.pageSize,
    }),
  ]);

  return {
    items: items.map((e) => ({
      ...e,
      nextRetryAt: e.nextRetryAt?.toISOString() ?? null,
      deliveredAt: e.deliveredAt?.toISOString() ?? null,
      createdAt: e.createdAt.toISOString(),
      updatedAt: e.updatedAt.toISOString(),
    })),
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    },
  };
}
