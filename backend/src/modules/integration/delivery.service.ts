import { createHmac } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import { getEnv } from '../../config/env.js';
import { assertConnectedDatabase } from '../../config/databaseTarget.js';
import { assertIntegrationBoundary } from './integrationSafety.js';

export const INTEGRATION_CONTRACT_VERSION = '2026-12-11.v1';

type DeliveryResponse = {
  accepted: boolean;
  externalTenantId?: string;
  externalDefaultBranchId?: string;
  externalOwnerUserId?: string;
  syncVersion?: number;
};

function backoff(attempt: number): Date {
  return new Date(Date.now() + Math.min(60 * 60_000, 1_000 * 2 ** Math.max(0, attempt - 1)));
}

function endpointUrl(base: string): string {
  return `${base.replace(/\/$/, '')}/api/v1/integration/v1/events`;
}

/**
 * Delivers one claimed event. DELIVERED is written only after a valid 2xx
 * response whose JSON body confirms acceptance.
 */
export async function deliverOutboxEvent(
  prisma: PrismaClient,
  eventId: string,
  fetchImpl: typeof fetch = fetch
): Promise<{ status: 'DELIVERED' | 'FAILED' | 'SKIPPED'; error?: string }> {
  const env = getEnv();
  if (!env.OPERATIONAL_INTEGRATION_ENABLED || !env.OPERATIONAL_INTEGRATION_URL || !env.OPERATIONAL_INTEGRATION_TOKEN) {
    return { status: 'SKIPPED' };
  }

  try {
    assertIntegrationBoundary({
      environment: env.INTEGRATION_ENVIRONMENT,
      expectedDatabase: env.INTEGRATION_EXPECTED_DATABASE,
      databaseUrl: env.DATABASE_URL,
      destinationUrl: env.OPERATIONAL_INTEGRATION_URL,
      allowedDestinationUrl: env.INTEGRATION_ALLOWED_DESTINATION_URL,
    });
    await assertConnectedDatabase(prisma, env.INTEGRATION_EXPECTED_DATABASE!);
  } catch (error) {
    // Do not claim or send an event when the process is not bound to its
    // explicitly authorized environment/database/destination.
    return { status: 'FAILED', error: error instanceof Error ? error.message : 'Integration boundary validation failed.' };
  }

  const event = await prisma.transactionalOutboxEvent.findUnique({ where: { id: eventId } });
  if (!event || event.status !== 'PROCESSING') return { status: 'SKIPPED' };

  const body = JSON.stringify({
    contractVersion: INTEGRATION_CONTRACT_VERSION,
    eventId: event.id,
    idempotencyKey: `salonsys-outbox:${event.id}`,
    aggregateType: event.aggregateType,
    aggregateId: event.aggregateId,
    eventType: event.eventType,
    occurredAt: event.createdAt.toISOString(),
    correlationId: event.correlationId,
    payload: event.payloadJson,
  });
  const signature = createHmac('sha256', env.OPERATIONAL_INTEGRATION_TOKEN).update(body).digest('hex');
  const started = Date.now();
  let response: Response | undefined;
  let responseSummary: unknown;
  let errorMessage: string | undefined;
  try {
    response = await fetchImpl(endpointUrl(env.OPERATIONAL_INTEGRATION_URL), {
      method: 'POST',
      headers: {
        authorization: `Bearer ${env.OPERATIONAL_INTEGRATION_TOKEN}`,
        'content-type': 'application/json',
        'x-salonsys-contract-version': INTEGRATION_CONTRACT_VERSION,
        'x-salonsys-event-signature': signature,
        'x-idempotency-key': `salonsys-outbox:${event.id}`,
      },
      body,
      signal: AbortSignal.timeout(env.OPERATIONAL_INTEGRATION_TIMEOUT_MS),
    });
    responseSummary = await response.json().catch(() => ({ text: 'non-json response' }));
    if (!response.ok || typeof responseSummary !== 'object' || responseSummary === null || (responseSummary as DeliveryResponse).accepted !== true) {
      errorMessage = `Receiver rejected event (${response.status}).`;
    }
  } catch (error) {
    errorMessage = error instanceof Error ? error.message : 'Unknown delivery error.';
  }

  const attemptNumber = event.attempts;
  await prisma.integrationDeliveryLog.create({
    data: {
      outboxEventId: event.id,
      attemptNumber,
      endpoint: endpointUrl(env.OPERATIONAL_INTEGRATION_URL),
      httpStatus: response?.status,
      requestSummaryJson: { contractVersion: INTEGRATION_CONTRACT_VERSION, eventId: event.id, eventType: event.eventType },
      responseSummaryJson: (responseSummary ?? null) as object,
      errorMessage: errorMessage ?? null,
      durationMs: Date.now() - started,
    },
  });

  if (errorMessage) {
    const terminal = event.attempts >= event.maxAttempts;
    await prisma.transactionalOutboxEvent.update({
      where: { id: event.id },
      data: { status: terminal ? 'DEAD_LETTER' : 'FAILED', lastError: errorMessage, nextRetryAt: terminal ? null : backoff(event.attempts) },
    });
    return { status: 'FAILED', error: errorMessage };
  }

  const accepted = responseSummary as DeliveryResponse;
  await prisma.$transaction(async (tx) => {
    const deliveredAt = new Date();
    await tx.transactionalOutboxEvent.update({
      where: { id: event.id },
      data: { status: 'DELIVERED', deliveredAt, nextRetryAt: null, lastError: null },
    });
    // SYNCED is a verified complete acknowledgement, not merely evidence that
    // the receiver created a tenant. Activation requires all external IDs.
    if (accepted.externalTenantId && accepted.externalDefaultBranchId && accepted.externalOwnerUserId) {
      await tx.externalAppTenantMapping.updateMany({
        where: { tenantId: event.aggregateId },
        data: {
          externalTenantId: accepted.externalTenantId,
          externalDefaultBranchId: accepted.externalDefaultBranchId,
          externalOwnerUserId: accepted.externalOwnerUserId,
          syncStatus: 'SYNCED',
          lastSyncedAt: new Date(),
          lastSyncError: null,
          ...(accepted.syncVersion ? { entitlementVersion: accepted.syncVersion } : {}),
        },
      });
    } else if (event.eventType === 'tenant.provisioned') {
      await tx.externalAppTenantMapping.updateMany({
        where: { tenantId: event.aggregateId },
        data: { syncStatus: 'FAILED', lastSyncError: 'Receiver acknowledgement did not include tenant, branch, and owner IDs.' },
      });
    }
    // Only an accepted tenant.provisioned acknowledgement completes onboarding.
    // The conditional update keeps duplicate delivery idempotent and preserves
    // the original provisionedAt timestamp.
    if (event.eventType === 'tenant.provisioned' && event.aggregateType === 'Tenant') {
      await tx.tenantOnboardingState.updateMany({
        where: { tenantId: event.aggregateId, provisioningStatus: { not: 'PROVISIONED' } },
        data: { provisioningStatus: 'PROVISIONED', provisionedAt: deliveredAt, failureReason: null },
      });
    }
  });
  return { status: 'DELIVERED' };
}

/** Claims due work with an atomic status transition, making parallel workers safe. */
export async function processOutboxBatch(prisma: PrismaClient, limit = 25, fetchImpl: typeof fetch = fetch) {
  const now = new Date();
  // A crashed worker can leave a claim in PROCESSING forever. Requeue only
  // stale claims; active workers use short delivery timeouts and are not
  // disturbed by this recovery window.
  await prisma.transactionalOutboxEvent.updateMany({
    where: {
      targetSystem: 'SALON_OPERATIONS_APP',
      status: 'PROCESSING',
      updatedAt: { lt: new Date(now.getTime() - 2 * 60_000) },
    },
    data: { status: 'FAILED', nextRetryAt: now, lastError: 'Recovered stale PROCESSING claim after worker restart.' },
  });
  const due = await prisma.transactionalOutboxEvent.findMany({
    where: { targetSystem: 'SALON_OPERATIONS_APP', status: { in: ['PENDING', 'FAILED'] }, OR: [{ nextRetryAt: null }, { nextRetryAt: { lte: now } }] },
    orderBy: { createdAt: 'asc' },
    take: Math.min(limit, 100),
    select: { id: true },
  });
  const results = [];
  for (const candidate of due) {
    const claimed = await prisma.transactionalOutboxEvent.updateMany({
      where: { id: candidate.id, status: { in: ['PENDING', 'FAILED'] }, OR: [{ nextRetryAt: null }, { nextRetryAt: { lte: now } }] },
      data: { status: 'PROCESSING', attempts: { increment: 1 } },
    });
    if (claimed.count !== 1) continue;
    results.push(await deliverOutboxEvent(prisma, candidate.id, fetchImpl));
  }
  return results;
}
