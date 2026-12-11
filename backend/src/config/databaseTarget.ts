import { PrismaClient } from '@prisma/client';

export type AuthorizedDatabase = 'salonsys_platform_dev' | 'salonsys_platform_test' | 'salonsys_platform_e2e';

export function databaseName(url?: string): string | null {
  if (!url) return null;
  try {
    const name = new URL(url).pathname.replace(/^\//, '').split('?')[0] ?? '';
    return decodeURIComponent(name) || null;
  } catch {
    return null;
  }
}

export function requireDatabaseTarget(url: string | undefined, expected: AuthorizedDatabase): string {
  const actual = databaseName(url);
  if (actual !== expected) {
    throw new Error(`[Database Guard] Refusing operation: expected '${expected}', received '${actual ?? 'unknown'}'.`);
  }
  return actual;
}

export async function assertConnectedDatabase(prisma: PrismaClient, expected: AuthorizedDatabase): Promise<void> {
  const result = await prisma.$queryRaw<Array<{ database_name: string }>>`SELECT current_database() AS database_name`;
  if (result[0]?.database_name !== expected) {
    throw new Error(`[Database Guard] Connected database '${result[0]?.database_name ?? 'unknown'}' is not authorized for '${expected}'.`);
  }
}
