import type { PlatformAuditEventType, Prisma, PrismaClient } from '@prisma/client';

export type PrismaTx = Prisma.TransactionClient | PrismaClient;

const SENSITIVE_AUDIT_KEYS = new Set([
  'password',
  'currentpassword',
  'newpassword',
  'passwordhash',
  'mfasecret',
  'mfasecretenc',
  'token',
  'accesstoken',
  'refreshtoken',
  'refreshtokenhash',
  'resettoken',
  'invitetoken',
  'tokenhash',
  'csrftoken',
  'csrftokenhash',
  'secret',
  'jwt_access_secret',
  'authorization',
  'cookie',
  'database_url',
  'direct_url',
]);

export function redactAuditDetails(value: unknown, depth = 0): unknown {
  if (depth > 6 || value === null || value === undefined) {
    return value ?? null;
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactAuditDetails(item, depth + 1));
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === 'bigint') {
    return value.toString();
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_AUDIT_KEYS.has(k.toLowerCase())) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = redactAuditDetails(v, depth + 1);
      }
    }
    return out;
  }
  return value;
}

export interface RecordAuditInput {
  actorId?: string | null;
  actorName: string;
  actorRole: string;
  action: string;
  entity: string;
  entityId: string;
  eventType: PlatformAuditEventType;
  details?: Record<string, unknown>;
  ipAddress?: string | null;
  correlationId?: string | null;
}

export async function recordAuditEvent(
  db: PrismaTx,
  input: RecordAuditInput
): Promise<void> {
  const safeDetails = redactAuditDetails(input.details ?? {}) as Prisma.InputJsonValue;
  await db.platformAuditEvent.create({
    data: {
      actorId: input.actorId ?? null,
      actorName: input.actorName.slice(0, 128),
      actorRole: input.actorRole.slice(0, 32),
      action: input.action.slice(0, 100),
      entity: input.entity.slice(0, 64),
      entityId: input.entityId.slice(0, 128),
      eventType: input.eventType,
      detailsJson: safeDetails,
      ipAddress: input.ipAddress ? input.ipAddress.slice(0, 64) : null,
      correlationId: input.correlationId ? input.correlationId.slice(0, 64) : null,
    },
  });
}

export interface AuditListQuery {
  page: number;
  pageSize: number;
  search?: string;
  eventType?: PlatformAuditEventType;
  actorRole?: string;
  entity?: string;
  fromDate?: string;
  toDate?: string;
}

export async function listAuditEvents(prisma: PrismaClient, query: AuditListQuery) {
  const where: Prisma.PlatformAuditEventWhereInput = {};

  if (query.eventType) {
    where.eventType = query.eventType;
  }
  if (query.actorRole) {
    where.actorRole = query.actorRole;
  }
  if (query.entity) {
    where.entity = query.entity;
  }
  if (query.fromDate || query.toDate) {
    where.timestamp = {};
    if (query.fromDate) {
      where.timestamp.gte = new Date(`${query.fromDate}T00:00:00.000Z`);
    }
    if (query.toDate) {
      where.timestamp.lte = new Date(`${query.toDate}T23:59:59.999Z`);
    }
  }
  if (query.search?.trim()) {
    const q = query.search.trim();
    where.OR = [
      { action: { contains: q, mode: 'insensitive' } },
      { actorName: { contains: q, mode: 'insensitive' } },
      { entity: { contains: q, mode: 'insensitive' } },
      { entityId: { contains: q, mode: 'insensitive' } },
    ];
  }

  const skip = (query.page - 1) * query.pageSize;
  const [total, items] = await Promise.all([
    prisma.platformAuditEvent.count({ where }),
    prisma.platformAuditEvent.findMany({
      where,
      orderBy: [{ timestamp: 'desc' }, { createdAt: 'desc' }],
      skip,
      take: query.pageSize,
    }),
  ]);

  return {
    items: items.map((e) => ({
      id: e.id,
      timestamp: e.timestamp.toISOString(),
      actorId: e.actorId,
      actorName: e.actorName,
      actorRole: e.actorRole,
      action: e.action,
      entity: e.entity,
      entityId: e.entityId,
      eventType: e.eventType,
      details: redactAuditDetails(e.detailsJson),
      ipAddress: e.ipAddress,
      correlationId: e.correlationId,
    })),
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    },
  };
}
