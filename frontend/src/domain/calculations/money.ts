/**
 * SalonSys SaaS Platform Portal — Financial Calculation Engine
 * 
 * Strict minor-unit currency: 1 PKR = 100 paisa.
 * Guaranteed safe integer arithmetic with deterministic rounding.
 * No binary floating-point rupee values are used for financial posting or storage.
 */

export const PAISA_PER_PKR = 100;

/**
 * Validates that a paisa value is a safe integer and not NaN or infinite.
 */
export function assertSafePaisa(paisa: unknown, fieldName = 'amount'): asserts paisa is number {
  if (typeof paisa !== 'number' || !Number.isFinite(paisa) || isNaN(paisa)) {
    throw new Error(`[Financial Precision] ${fieldName} must be a valid finite number, received: ${paisa}`);
  }
  if (!Number.isSafeInteger(paisa)) {
    throw new Error(`[Financial Precision] ${fieldName} must be a safe integer paisa value, received: ${paisa}`);
  }
}

/**
 * Converts whole or decimal rupees into exact integer paisa with half-up rounding.
 * Example: 2700 -> 270000, 2933.33 -> 293333
 */
export function rupeesToPaisa(rupees: number | string): number {
  let numericRupees: number;
  if (typeof rupees === 'string') {
    const cleaned = rupees.replace(/,/g, '').trim();
    // Strict numeric regex: must be a well-formed integer or decimal with optional negative sign
    if (!/^-?\d+(\.\d+)?$/.test(cleaned)) {
      throw new Error(`[Financial Precision] Invalid rupee string format: "${rupees}"`);
    }
    numericRupees = Number(cleaned);
  } else {
    numericRupees = rupees;
  }
  if (!Number.isFinite(numericRupees) || isNaN(numericRupees)) {
    throw new Error(`[Financial Precision] Invalid rupee amount: ${rupees}`);
  }
  // Round to nearest integer paisa to eliminate floating point binary inaccuracies
  const paisa = Math.round(numericRupees * PAISA_PER_PKR);
  assertSafePaisa(paisa, 'rupeesToPaisa');
  return paisa;
}

/**
 * Converts a user-entered PKR amount to integer paisa without floating-point
 * arithmetic. Unlike the legacy rounding helper above, this boundary helper
 * rejects more than two decimal places instead of silently rounding them.
 */
export function pkrToPaisaExact(input: string | number): number {
  const raw = String(input).replace(/,/g, '').trim();
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) {
    throw new Error('Amount must be a non-negative PKR value with at most 2 decimal places.');
  }
  const [whole, fraction = ''] = raw.split('.');
  const paisa = BigInt(whole) * 100n + BigInt((fraction + '00').slice(0, 2));
  if (paisa > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error('Amount exceeds the maximum supported value.');
  }
  return Number(paisa);
}

export function parsePKRInput(input: string | number): number | null {
  try {
    return rupeesToPaisa(input);
  } catch {
    return null;
  }
}

/**
 * Converts integer paisa into decimal rupees for display only.
 */
export function paisaToRupees(paisa: number): number {
  assertSafePaisa(paisa, 'paisaToRupees');
  return paisa / PAISA_PER_PKR;
}

/**
 * Formats integer paisa as standard Pakistani Rupee currency string.
 * Example: 270000 -> "PKR 2,700.00" or without decimals "PKR 2,700"
 */
export function formatPKR(paisa: number | null | undefined, showDecimals = true): string {
  if (paisa === null || paisa === undefined || isNaN(paisa)) {
    return 'PKR —';
  }
  assertSafePaisa(paisa, 'formatPKR');
  const rupees = paisaToRupees(paisa);
  const formatted = rupees.toLocaleString('en-PK', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  });
  return `PKR ${formatted}`;
}

/**
 * Sums an arbitrary sequence of integer paisa amounts safely.
 */
export function addPaisa(...amounts: number[]): number {
  let total = 0;
  for (const amt of amounts) {
    assertSafePaisa(amt, 'addPaisa term');
    total += amt;
    assertSafePaisa(total, 'addPaisa running total');
  }
  return total;
}

/**
 * Subtracts integer paisa amounts (a - b).
 */
export function subtractPaisa(a: number, b: number): number {
  assertSafePaisa(a, 'subtractPaisa minuend');
  assertSafePaisa(b, 'subtractPaisa subtrahend');
  const result = a - b;
  assertSafePaisa(result, 'subtractPaisa difference');
  return result;
}

/**
 * Multiplies an integer paisa amount by a quantity or factor with deterministic half-up rounding.
 */
export function multiplyPaisa(amountPaisa: number, factor: number): number {
  assertSafePaisa(amountPaisa, 'multiplyPaisa amount');
  if (!Number.isFinite(factor) || isNaN(factor)) {
    throw new Error(`[Financial Precision] Invalid factor: ${factor}`);
  }
  const result = Math.round(amountPaisa * factor);
  assertSafePaisa(result, 'multiplyPaisa result');
  return result;
}

/**
 * Calculates a percentage of an amount in paisa with deterministic half-up rounding.
 * Example: calculatePercentagePaisa(100000, 15) = 15000 (15% of PKR 1,000)
 */
export function calculatePercentagePaisa(basePaisa: number, percentage: number): number {
  assertSafePaisa(basePaisa, 'calculatePercentagePaisa base');
  if (percentage < 0) {
    throw new Error(`[Financial Precision] Percentage cannot be negative: ${percentage}`);
  }
  const result = Math.round((basePaisa * percentage) / 100);
  assertSafePaisa(result, 'calculatePercentagePaisa result');
  return result;
}

/**
 * Applies a fixed discount in paisa. Caps discount at base amount.
 */
export function applyFixedDiscount(
  amountPaisa: number,
  discountPaisa: number
): { netAmountPaisa: number; appliedDiscountPaisa: number } {
  assertSafePaisa(amountPaisa, 'applyFixedDiscount amount');
  assertSafePaisa(discountPaisa, 'applyFixedDiscount discount');
  if (discountPaisa < 0) {
    throw new Error(`[Financial Precision] Discount cannot be negative: ${discountPaisa}`);
  }
  const appliedDiscountPaisa = Math.min(amountPaisa, discountPaisa);
  const netAmountPaisa = subtractPaisa(amountPaisa, appliedDiscountPaisa);
  return { netAmountPaisa, appliedDiscountPaisa };
}

/**
 * Applies a percentage discount with deterministic rounding. Caps discount at 100%.
 */
export function applyPercentDiscount(
  amountPaisa: number,
  discountPercent: number
): { netAmountPaisa: number; appliedDiscountPaisa: number } {
  assertSafePaisa(amountPaisa, 'applyPercentDiscount amount');
  if (discountPercent < 0 || discountPercent > 100) {
    throw new Error(`[Financial Precision] Discount percentage must be between 0 and 100: ${discountPercent}`);
  }
  const appliedDiscountPaisa = calculatePercentagePaisa(amountPaisa, discountPercent);
  const netAmountPaisa = subtractPaisa(amountPaisa, appliedDiscountPaisa);
  return { netAmountPaisa, appliedDiscountPaisa };
}

/**
 * Tax Exclusive: Tax is added on top of the taxable net base.
 * Total = Net + Tax
 */
export function calculateTaxExclusive(
  taxableAmountPaisa: number,
  taxRatePercent: number
): { taxAmountPaisa: number; grossAmountPaisa: number } {
  assertSafePaisa(taxableAmountPaisa, 'calculateTaxExclusive taxable amount');
  if (taxRatePercent < 0) {
    throw new Error(`[Financial Precision] Tax rate cannot be negative: ${taxRatePercent}`);
  }
  const taxAmountPaisa = calculatePercentagePaisa(taxableAmountPaisa, taxRatePercent);
  const grossAmountPaisa = addPaisa(taxableAmountPaisa, taxAmountPaisa);
  return { taxAmountPaisa, grossAmountPaisa };
}

/**
 * Tax Inclusive: Base amount already includes tax.
 * Net Base = Gross / (1 + rate/100), Tax = Gross - Net
 */
export function calculateTaxInclusive(
  grossAmountPaisa: number,
  taxRatePercent: number
): { netAmountPaisa: number; taxAmountPaisa: number } {
  assertSafePaisa(grossAmountPaisa, 'calculateTaxInclusive gross amount');
  if (taxRatePercent < 0) {
    throw new Error(`[Financial Precision] Tax rate cannot be negative: ${taxRatePercent}`);
  }
  if (taxRatePercent === 0) {
    return { netAmountPaisa: grossAmountPaisa, taxAmountPaisa: 0 };
  }
  // Net = Gross * 100 / (100 + rate)
  const netAmountPaisa = Math.round((grossAmountPaisa * 100) / (100 + taxRatePercent));
  assertSafePaisa(netAmountPaisa, 'calculateTaxInclusive net amount');
  const taxAmountPaisa = subtractPaisa(grossAmountPaisa, netAmountPaisa);
  return { netAmountPaisa, taxAmountPaisa };
}

/**
 * Daily proration calculation in paisa with deterministic rounding.
 * Example: PKR 5,500 monthly across 16 active days in a 30-day month:
 * 550000 * 16 / 30 = 293333.333... -> 293333 paisa (PKR 2,933.33)
 */
export function prorateDailyPaisa(
  fullPeriodAmountPaisa: number,
  daysActive: number,
  totalDaysInPeriod: number
): number {
  assertSafePaisa(fullPeriodAmountPaisa, 'prorateDailyPaisa amount');
  if (totalDaysInPeriod <= 0) {
    throw new Error(`[Financial Precision] totalDaysInPeriod must be > 0: ${totalDaysInPeriod}`);
  }
  if (daysActive < 0 || daysActive > totalDaysInPeriod) {
    throw new Error(`[Financial Precision] daysActive must be between 0 and ${totalDaysInPeriod}, got: ${daysActive}`);
  }
  const proratedPaisa = Math.round((fullPeriodAmountPaisa * daysActive) / totalDaysInPeriod);
  assertSafePaisa(proratedPaisa, 'prorateDailyPaisa result');
  return proratedPaisa;
}
