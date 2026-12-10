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

/**
 * Deterministic daily proration in integer paisa with half-up rounding.
 */
export function prorateDailyPaisa(
  totalAmountPaisa: number,
  activeDays: number,
  totalDaysInPeriod: number
): number {
  assertSafeIntegerPaisa(totalAmountPaisa, 'totalAmountPaisa');
  if (totalDaysInPeriod <= 0 || activeDays <= 0) {
    return 0;
  }
  if (activeDays >= totalDaysInPeriod) {
    return totalAmountPaisa;
  }
  const result = Math.round((totalAmountPaisa * activeDays) / totalDaysInPeriod);
  assertSafeIntegerPaisa(result, 'proratedPaisa');
  return result;
}

export function calculatePercentagePaisa(basePaisa: number, percentValue: number): number {
  assertSafeIntegerPaisa(basePaisa, 'basePaisa');
  const clamped = Math.min(100, Math.max(0, percentValue));
  const result = Math.round((basePaisa * clamped) / 100);
  assertSafeIntegerPaisa(result, 'percentagePaisa');
  return result;
}

export function calculatePercentageBigInt(basePaisa: bigint, percentValue: number): bigint {
  if (basePaisa < 0n) {
    throw new Error('[Monetary Precision] Base paisa cannot be negative.');
  }
  if (!Number.isFinite(percentValue) || percentValue < 0 || percentValue > 100) {
    throw new Error(`[Monetary Precision] Percentage must be within 0..100: ${percentValue}`);
  }
  const scaledPercent = BigInt(Math.round(percentValue * 100));
  return (basePaisa * scaledPercent + 5000n) / 10000n;
}

export function prorateDailyBigInt(
  totalAmountPaisa: bigint,
  activeDays: number,
  totalDaysInPeriod: number
): bigint {
  if (totalDaysInPeriod <= 0 || activeDays <= 0) return 0n;
  if (activeDays >= totalDaysInPeriod) return totalAmountPaisa;
  const num = totalAmountPaisa * BigInt(activeDays);
  const den = BigInt(totalDaysInPeriod);
  return (num + den / 2n) / den;
}

export function calculateTaxExclusiveBigInt(
  taxableAmountPaisa: bigint,
  taxRatePercent: number
): { taxAmountPaisa: bigint; grossAmountPaisa: bigint } {
  const taxAmountPaisa =
    taxRatePercent > 0 ? calculatePercentageBigInt(taxableAmountPaisa, taxRatePercent) : 0n;
  return {
    taxAmountPaisa,
    grossAmountPaisa: taxableAmountPaisa + taxAmountPaisa,
  };
}

export function calculateTaxInclusiveBigInt(
  grossAmountPaisa: bigint,
  taxRatePercent: number
): { netAmountPaisa: bigint; taxAmountPaisa: bigint } {
  if (taxRatePercent <= 0) {
    return { netAmountPaisa: grossAmountPaisa, taxAmountPaisa: 0n };
  }
  const rateScaled = BigInt(Math.round(taxRatePercent * 100));
  const denominator = 10000n + rateScaled;
  const netAmountPaisa = (grossAmountPaisa * 10000n + denominator / 2n) / denominator;
  return {
    netAmountPaisa,
    taxAmountPaisa: grossAmountPaisa - netAmountPaisa,
  };
}
