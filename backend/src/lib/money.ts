/**
 * Canonical Minor-Unit Monetary Helpers for Backend (1 PKR = 100 Paisa).
 * All database monetary fields use PostgreSQL BIGINT (Prisma `bigint`).
 */

export const PAISA_PER_PKR = 100n;

export function assertSafeIntegerPaisa(value: number, field = 'amountPaisa'): void {
  if (typeof value !== 'number' || !Number.isFinite(value) || !Number.isSafeInteger(value)) {
    throw new Error(`[Monetary Precision] ${field} must be a safe integer paisa value.`);
  }
}

export function toPaisaBigInt(value: number | bigint, field = 'amountPaisa'): bigint {
  if (typeof value === 'bigint') {
    return value;
  }
  assertSafeIntegerPaisa(value, field);
  return BigInt(value);
}

export function bigIntToSafeNumber(value: bigint, field = 'amountPaisa'): number {
  if (value > BigInt(Number.MAX_SAFE_INTEGER) || value < BigInt(Number.MIN_SAFE_INTEGER)) {
    throw new Error(
      `[Monetary Precision] ${field} exceeds JavaScript Number.MAX_SAFE_INTEGER bounds.`
    );
  }
  return Number(value);
}

/**
 * Serializes a BigInt paisa amount cleanly for REST JSON DTO responses:
 * - Returns safe integer number when within Number.MAX_SAFE_INTEGER
 * - Throws explicitly rather than silently truncating or coercing to float
 */
export function serializePaisaDTO(value: bigint, field = 'amountPaisa'): number {
  return bigIntToSafeNumber(value, field);
}
