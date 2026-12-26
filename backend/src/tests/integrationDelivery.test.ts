import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetEnvCache } from '../config/env.js';
import { deliverOutboxEvent, INTEGRATION_CONTRACT_VERSION, processOutboxBatch } from '../modules/integration/delivery.service.js';

const event = {
  id: 'event-1', aggregateType: 'Tenant', aggregateId: 'tenant-1', eventType: 'tenant.provisioned',
  targetSystem: 'SALON_OPERATIONS_APP', payloadJson: { platformTenantId: 'tenant-1' },
  status: 'PROCESSING', attempts: 1, maxAttempts: 3, nextRetryAt: null, lastError: null,
  deliveredAt: null, correlationId: 'corr-1', createdAt: new Date('2026-12-11T00:00:00Z'), updatedAt: new Date(),
};

function prismaMock() {
  const tx = {
    transactionalOutboxEvent: { update: vi.fn() },
    externalAppTenantMapping: { updateMany: vi.fn() },
    tenantOnboardingState: { updateMany: vi.fn() },
  };
  return {
    $queryRaw: vi.fn(async () => [{ database_name: 'salonsys_platform_qa_batch2_20261214' }]),
    $transaction: vi.fn(async (callback: (tx: typeof tx) => unknown) => callback(tx)),
    transactionalOutboxEvent: {
      findUnique: vi.fn(async () => event),
      findMany: vi.fn(async () => [{ id: event.id }]),
      updateMany: vi.fn(async () => ({ count: 1 })),
      update: vi.fn(),
    },
    integrationDeliveryLog: { create: vi.fn() },
    externalAppTenantMapping: { updateMany: vi.fn() },
    __tx: tx,
  } as never;
}

beforeEach(() => {
  process.env.OPERATIONAL_INTEGRATION_ENABLED = 'true';
  process.env.OPERATIONAL_INTEGRATION_URL = 'http://127.0.0.1:5001';
  process.env.OPERATIONAL_INTEGRATION_TOKEN = '0123456789012345';
  process.env.INTEGRATION_ENVIRONMENT = 'QA';
  process.env.INTEGRATION_EXPECTED_DATABASE = 'salonsys_platform_qa_batch2_20261214';
  process.env.INTEGRATION_ALLOWED_DESTINATION_URL = 'http://127.0.0.1:5001';
  process.env.DATABASE_URL = 'postgresql://user:password@127.0.0.1:5432/salonsys_platform_qa_batch2_20261214';
  resetEnvCache();
});

describe('operational integration outbox delivery', () => {
  it('sends the versioned idempotent contract and records verified acceptance', async () => {
    const prisma = prismaMock() as any;
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body));
      expect(body.contractVersion).toBe(INTEGRATION_CONTRACT_VERSION);
      expect(body.idempotencyKey).toBe('salonsys-outbox:event-1');
      return new Response(JSON.stringify({ accepted: true, externalTenantId: 'ops-tenant-1', syncVersion: 2 }), { status: 202 });
    });
    const result = await deliverOutboxEvent(prisma, event.id, fetchMock);
    expect(result.status).toBe('DELIVERED');
    expect(prisma.integrationDeliveryLog.create).toHaveBeenCalledOnce();
    expect(prisma.$transaction).toHaveBeenCalledOnce();
    expect((prisma as any).__tx.tenantOnboardingState.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ tenantId: 'tenant-1', provisioningStatus: { not: 'PROVISIONED' } }),
    }));
  });

  it('preserves failed delivery for bounded retry and skips a competing claim', async () => {
    const prisma = prismaMock() as any;
    const fetchMock = vi.fn(async () => { throw new Error('receiver unavailable'); });
    const result = await deliverOutboxEvent(prisma, event.id, fetchMock);
    expect(result.status).toBe('FAILED');
    expect(prisma.integrationDeliveryLog.create).toHaveBeenCalledOnce();
    const competing = prismaMock() as any;
    competing.transactionalOutboxEvent.updateMany = vi.fn(async () => ({ count: 0 }));
    expect((await processOutboxBatch(competing, 1, fetchMock)).length).toBe(0);
  });
});
