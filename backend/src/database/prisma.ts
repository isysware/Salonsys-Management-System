import { PrismaClient } from '@prisma/client';
import { getEnv, maskDatabaseUrl } from '../config/env.js';
import { logger } from '../lib/logger.js';

let prismaInstance: PrismaClient | null = null;

export function createPrismaClient(): PrismaClient {
  const env = getEnv();
  return new PrismaClient({
    log:
      env.NODE_ENV === 'development'
        ? [
            { emit: 'event', level: 'error' },
            { emit: 'event', level: 'warn' },
          ]
        : [{ emit: 'event', level: 'error' }],
  });
}

export function getPrisma(): PrismaClient {
  if (!prismaInstance) {
    prismaInstance = createPrismaClient();
  }
  return prismaInstance;
}

export async function disconnectPrisma(): Promise<void> {
  if (prismaInstance) {
    await prismaInstance.$disconnect();
    prismaInstance = null;
    logger.info('Prisma database client disconnected cleanly.');
  }
}

export interface DatabaseHealthCheckResult {
  connected: boolean;
  configured: boolean;
  latencyMs: number | null;
  engine: 'postgresql';
  target: string;
  errorCode?: string;
  message: string;
}

export interface DatabaseHealthProbe {
  queryRaw: (sql: TemplateStringsArray) => Promise<unknown>;
}

/**
 * Checks live PostgreSQL connectivity safely without exposing credentials or stack traces.
 */
export async function checkDatabaseHealth(
  probe?: DatabaseHealthProbe
): Promise<DatabaseHealthCheckResult> {
  const env = getEnv();
  const target = maskDatabaseUrl(env.DATABASE_URL);

  if (!probe && !env.DATABASE_URL) {
    return {
      connected: false,
      configured: false,
      latencyMs: null,
      engine: 'postgresql',
      target: 'not_configured',
      errorCode: 'DATABASE_NOT_CONFIGURED',
      message: 'DATABASE_URL is not configured in environment.',
    };
  }

  const startedAt = performance.now();
  try {
    if (probe) {
      await probe.queryRaw`SELECT 1`;
    } else {
      const client = getPrisma();
      const timeoutMs = env.DB_CONNECT_TIMEOUT_MS;
      await Promise.race([
        client.$queryRaw`SELECT 1`,
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error('DB_HEALTH_TIMEOUT')), timeoutMs)
        ),
      ]);
    }
    const latencyMs = Math.round((performance.now() - startedAt) * 100) / 100;
    return {
      connected: true,
      configured: true,
      latencyMs,
      engine: 'postgresql',
      target,
      message: 'PostgreSQL connection healthy.',
    };
  } catch (err: unknown) {
    const latencyMs = Math.round((performance.now() - startedAt) * 100) / 100;
    const errorCode =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : err instanceof Error && err.message === 'DB_HEALTH_TIMEOUT'
          ? 'DB_HEALTH_TIMEOUT'
          : 'DB_CONNECTION_ERROR';

    logger.warn({ errorCode, target, latencyMs }, 'PostgreSQL health probe failed.');

    return {
      connected: false,
      configured: true,
      latencyMs,
      engine: 'postgresql',
      target,
      errorCode,
      message: 'Unable to reach PostgreSQL database.',
    };
  }
}
