/**
 * SalonSys SaaS Platform Portal — Subscription Date & Proration Engine
 * 
 * Strict end-exclusive date convention: [periodStart, periodEnd)
 * Coverage spans from periodStart up to the day before periodEnd.
 * Timezone reference: Asia/Karachi (UTC+5).
 * Deterministic date calculations with leap year & irregular month support.
 */

import { prorateDailyPaisa } from './money';

/**
 * Checks if a year is a leap year.
 */
export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/**
 * Returns exact days in a given month (1-indexed month: 1=Jan, 2=Feb, etc.).
 */
export function getDaysInMonth(year: number, month1Indexed: number): number {
  if (month1Indexed < 1 || month1Indexed > 12) {
    throw new Error(`[Date Engine] Invalid month index (1-12): ${month1Indexed}`);
  }
  const daysMap = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return daysMap[month1Indexed - 1];
}

/**
 * Parses an ISO date string 'YYYY-MM-DD' into { year, month, day }.
 */
export function parseISODate(dateStr: string): { year: number; month: number; day: number } {
  if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}(T.*)?$/.test(dateStr)) {
    throw new Error(`[Date Engine] Invalid ISO date string format: "${dateStr}"`);
  }
  const clean = dateStr.slice(0, 10);
  const parts = clean.split('-');
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10);
  const day = parseInt(parts[2], 10);
  if (isNaN(year) || isNaN(month) || isNaN(day)) {
    throw new Error(`[Date Engine] Non-numeric ISO date components: ${dateStr}`);
  }
  if (month < 1 || month > 12) {
    throw new Error(`[Date Engine] Invalid month (${month}) in date: ${dateStr}`);
  }
  const maxDays = getDaysInMonth(year, month);
  if (day < 1 || day > maxDays) {
    throw new Error(`[Date Engine] Invalid day (${day}) for month ${month}/${year} (max ${maxDays}): ${dateStr}`);
  }
  return { year, month, day };
}

/**
 * Formats year, month, day into standard ISO 'YYYY-MM-DD' string.
 */
export function formatISODate(year: number, month: number, day: number): string {
  const y = String(year).padStart(4, '0');
  const m = String(month).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Adds an integer number of days to an ISO date string.
 */
export function addDays(dateStr: string, days: number): string {
  const { year, month, day } = parseISODate(dateStr);
  const d = new Date(Date.UTC(year, month - 1, day));
  d.setUTCDate(d.getUTCDate() + days);
  return formatISODate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

/**
 * Adds months to an ISO date string, gracefully handling month-end boundaries and leap years.
 * Example: '2024-01-31' + 1 month = '2024-02-29' (leap year).
 * Example: '2025-01-31' + 1 month = '2025-02-28' (non-leap year).
 */
export function addMonths(dateStr: string, months: number): string {
  const { year, month, day } = parseISODate(dateStr);
  let targetYear = year;
  let targetMonth = month + months;

  while (targetMonth > 12) {
    targetYear += 1;
    targetMonth -= 12;
  }
  while (targetMonth < 1) {
    targetYear -= 1;
    targetMonth += 12;
  }

  const maxDays = getDaysInMonth(targetYear, targetMonth);
  const clampedDay = Math.min(day, maxDays);
  return formatISODate(targetYear, targetMonth, clampedDay);
}

/**
 * Calculates total inclusive days between two dates [startDate, endDate).
 * Since end date is exclusive, calculateDaysBetween('2026-11-15', '2026-12-01') = 16 days.
 */
export function calculateDaysBetween(startDateStr: string, endDateStr: string): number {
  const { year: y1, month: m1, day: d1 } = parseISODate(startDateStr);
  const { year: y2, month: m2, day: d2 } = parseISODate(endDateStr);

  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  const diffMs = t2 - t1;
  const days = Math.round(diffMs / (1000 * 60 * 60 * 24));
  return Math.max(0, days);
}

/**
 * Returns the first day of the next month.
 * Example: '2026-11-15' -> '2026-12-01'
 */
export function getFirstOfNextMonth(dateStr: string): string {
  const { year, month } = parseISODate(dateStr);
  if (month === 12) {
    return formatISODate(year + 1, 1, 1);
  }
  return formatISODate(year, month + 1, 1);
}

/**
 * Calculates standard monthly anniversary cycle [periodStart, periodEnd).
 * Example: '2026-11-15' -> periodEnd is '2026-12-15'
 */
export function calculateMonthlyAnniversary(periodStartStr: string): {
  periodStart: string;
  periodEnd: string;
  nextRenewalDate: string;
} {
  const periodEnd = addMonths(periodStartStr, 1);
  return {
    periodStart: periodStartStr,
    periodEnd,
    nextRenewalDate: periodEnd,
  };
}

/**
 * Calculates 12-month annual subscription cycle [periodStart, periodEnd).
 */
export function calculateAnnualPeriod(periodStartStr: string): {
  periodStart: string;
  periodEnd: string;
  nextRenewalDate: string;
} {
  const periodEnd = addMonths(periodStartStr, 12);
  return {
    periodStart: periodStartStr,
    periodEnd,
    nextRenewalDate: periodEnd,
  };
}

/**
 * Calculates custom initial prorated period aligned to 1st of next month.
 * Example: Standard started 2026-11-15. Regular starts 2026-12-01.
 * Active days in November = 16. Total days in November = 30.
 * Prorated fee for PKR 5,500 (550000 paisa) = 550000 * 16 / 30 = 293333 paisa (PKR 2,933.33).
 */
export function calculateCustomFirstPeriodProration(
  startDateStr: string,
  targetAnchorOrPrice: string | number,
  optionalPricePaisa?: number
): {
  periodStart: string;
  periodEnd: string;
  daysActive: number;
  daysInPeriod: number;
  daysInMonth: number;
  totalDaysInMonth: number;
  proratedPaisa: number;
} {
  const { year, month } = parseISODate(startDateStr);
  const totalDaysInMonth = getDaysInMonth(year, month);

  let periodEnd: string;
  let monthlyPricePaisa: number;

  if (typeof targetAnchorOrPrice === 'string') {
    periodEnd = targetAnchorOrPrice;
    monthlyPricePaisa = optionalPricePaisa ?? 0;
  } else {
    periodEnd = getFirstOfNextMonth(startDateStr);
    monthlyPricePaisa = targetAnchorOrPrice;
  }

  const daysActive = calculateDaysBetween(startDateStr, periodEnd);
  const proratedPaisa = prorateDailyPaisa(monthlyPricePaisa, daysActive, totalDaysInMonth);

  return {
    periodStart: startDateStr,
    periodEnd,
    daysActive,
    daysInPeriod: daysActive,
    daysInMonth: totalDaysInMonth,
    totalDaysInMonth,
    proratedPaisa,
  };
}

/**
 * Calculates grace period expiration date.
 * Example: Subscription ends '2026-11-01', 3-day grace ends '2026-11-04'.
 */
export function calculateGracePeriodEnd(currentPeriodEndStr: string, graceDays = 3): string {
  return addDays(currentPeriodEndStr, graceDays);
}

/**
 * Compares two ISO date strings (a < b).
 */
export function isDateBefore(dateA: string, dateB: string): boolean {
  return dateA < dateB;
}

/**
 * Compares two ISO date strings (a > b).
 */
export function isDateAfter(dateA: string, dateB: string): boolean {
  return dateA > dateB;
}

/**
 * Calculates days remaining from reference date to target date.
 * If targetDate is in the past, returns a negative integer.
 */
export function calculateDaysRemaining(targetDateStr: string, referenceDateStr: string): number {
  const { year: y1, month: m1, day: d1 } = parseISODate(referenceDateStr);
  const { year: y2, month: m2, day: d2 } = parseISODate(targetDateStr);

  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  const diffMs = t2 - t1;
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

/**
 * Formats an ISO date string 'YYYY-MM-DD' into a human-readable format like '02 Nov 2026'.
 */
export function formatDisplayDate(dateStr: string): string {
  if (!dateStr) return '—';
  try {
    const { year, month, day } = parseISODate(dateStr);
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${String(day).padStart(2, '0')} ${monthNames[month - 1]} ${year}`;
  } catch {
    return dateStr;
  }
}

/**
 * Calculates start and end ISO dates for standard dashboard period filters relative to a reference date.
 */
export function calculatePeriodDateRange(
  period: 'today' | '7d' | '30d' | 'month',
  referenceDateStr: string
): { startDate: string; endDate: string; label: string; periodName: string } {
  const { year, month } = parseISODate(referenceDateStr);

  switch (period) {
    case 'today':
      return {
        startDate: referenceDateStr,
        endDate: referenceDateStr,
        label: formatDisplayDate(referenceDateStr),
        periodName: 'Today',
      };
    case '7d': {
      const startDate = addDays(referenceDateStr, -6);
      return {
        startDate,
        endDate: referenceDateStr,
        label: `${formatDisplayDate(startDate)} – ${formatDisplayDate(referenceDateStr)}`,
        periodName: 'Last 7 Days',
      };
    }
    case '30d': {
      const startDate = addDays(referenceDateStr, -29);
      return {
        startDate,
        endDate: referenceDateStr,
        label: `${formatDisplayDate(startDate)} – ${formatDisplayDate(referenceDateStr)}`,
        periodName: 'Last 30 Days',
      };
    }
    case 'month': {
      const startDate = formatISODate(year, month, 1);
      return {
        startDate,
        endDate: referenceDateStr,
        label: `${formatDisplayDate(startDate)} – ${formatDisplayDate(referenceDateStr)}`,
        periodName: 'This Month',
      };
    }
  }
}
