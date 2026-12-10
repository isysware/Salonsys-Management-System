import { ValidationError } from './errors.js';

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function getDaysInMonth(year: number, month1Indexed: number): number {
  if (month1Indexed < 1 || month1Indexed > 12) {
    throw new ValidationError(`Invalid month index (1-12): ${month1Indexed}`);
  }
  const daysMap = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return daysMap[month1Indexed - 1]!;
}

export function parseISODate(dateStr: string): { year: number; month: number; day: number } {
  if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    throw new ValidationError(`Invalid ISO date format (expected YYYY-MM-DD): '${dateStr}'.`);
  }
  const [yStr, mStr, dStr] = dateStr.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  if (month < 1 || month > 12) {
    throw new ValidationError(`Invalid calendar month in date '${dateStr}'.`);
  }
  const maxDays = getDaysInMonth(year, month);
  if (day < 1 || day > maxDays) {
    throw new ValidationError(`Invalid calendar day '${day}' for ${year}-${month}.`);
  }
  return { year, month, day };
}

export function formatISODate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function isoDateToUtcDate(dateStr: string): Date {
  parseISODate(dateStr);
  return new Date(`${dateStr}T00:00:00.000Z`);
}

export function utcDateToIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Current calendar date in Asia/Karachi (UTC+5).
 */
export function todayIsoKarachi(now = new Date()): string {
  const pktMs = now.getTime() + 5 * 60 * 60 * 1000;
  return new Date(pktMs).toISOString().slice(0, 10);
}

export function addDays(dateStr: string, days: number): string {
  const { year, month, day } = parseISODate(dateStr);
  const d = new Date(Date.UTC(year, month - 1, day));
  d.setUTCDate(d.getUTCDate() + days);
  return formatISODate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

export function addMonthsClamped(dateStr: string, months: number): string {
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
  return formatISODate(targetYear, targetMonth, Math.min(day, maxDays));
}

export function calculateDaysBetween(startDateStr: string, endDateStr: string): number {
  const s = parseISODate(startDateStr);
  const e = parseISODate(endDateStr);
  const t1 = Date.UTC(s.year, s.month - 1, s.day);
  const t2 = Date.UTC(e.year, e.month - 1, e.day);
  return Math.max(0, Math.round((t2 - t1) / (1000 * 60 * 60 * 24)));
}

export function getFirstOfNextMonth(dateStr: string): string {
  const { year, month } = parseISODate(dateStr);
  if (month === 12) {
    return formatISODate(year + 1, 1, 1);
  }
  return formatISODate(year, month + 1, 1);
}

export function calculateInitialCoveragePeriod(params: {
  startDate: string;
  billingCycle: 'MONTHLY' | 'ANNUAL';
  billingAnchorType: 'ANNIVERSARY' | 'FIRST_OF_MONTH' | 'CUSTOM' | 'CUSTOM_FIRST_PERIOD' | 'CALENDAR_MONTH';
  explicitPeriodEnd?: string;
}): { periodStart: string; periodEnd: string } {
  const { startDate, billingCycle, billingAnchorType, explicitPeriodEnd } = params;
  parseISODate(startDate);

  let periodEnd: string;
  if (explicitPeriodEnd) {
    parseISODate(explicitPeriodEnd);
    periodEnd = explicitPeriodEnd;
  } else if (
    billingAnchorType === 'CUSTOM_FIRST_PERIOD' ||
    billingAnchorType === 'FIRST_OF_MONTH' ||
    billingAnchorType === 'CALENDAR_MONTH'
  ) {
    const { day } = parseISODate(startDate);
    if (day === 1) {
      periodEnd = addMonthsClamped(startDate, billingCycle === 'ANNUAL' ? 12 : 1);
    } else {
      periodEnd = getFirstOfNextMonth(startDate);
    }
  } else {
    periodEnd = addMonthsClamped(startDate, billingCycle === 'ANNUAL' ? 12 : 1);
  }

  if (periodEnd <= startDate) {
    throw new ValidationError(
      `Subscription period end (${periodEnd}) must be strictly after period start (${startDate}).`
    );
  }

  return { periodStart: startDate, periodEnd };
}

export function calculateNextRenewalPeriod(params: {
  currentPeriodStart: string;
  currentPeriodEnd: string;
  billingCycle: 'MONTHLY' | 'ANNUAL';
  billingAnchorType: 'ANNIVERSARY' | 'FIRST_OF_MONTH' | 'CUSTOM' | 'CUSTOM_FIRST_PERIOD' | 'CALENDAR_MONTH';
}): {
  periodStart: string;
  periodEnd: string;
  normalizedAnchor: 'ANNIVERSARY' | 'FIRST_OF_MONTH' | 'CUSTOM' | 'CALENDAR_MONTH';
  billingCycle: 'MONTHLY' | 'ANNUAL';
} {
  const startParsed = parseISODate(params.currentPeriodEnd);
  const origStartParsed = parseISODate(params.currentPeriodStart);

  let targetDay = startParsed.day;
  let normalizedAnchor: 'ANNIVERSARY' | 'FIRST_OF_MONTH' | 'CUSTOM' | 'CALENDAR_MONTH' =
    params.billingAnchorType === 'CUSTOM_FIRST_PERIOD'
      ? 'FIRST_OF_MONTH'
      : params.billingAnchorType;

  if (params.billingAnchorType === 'ANNIVERSARY') {
    targetDay = Math.max(origStartParsed.day, startParsed.day);
  } else if (
    params.billingAnchorType === 'FIRST_OF_MONTH' ||
    params.billingAnchorType === 'CALENDAR_MONTH' ||
    params.billingAnchorType === 'CUSTOM_FIRST_PERIOD'
  ) {
    targetDay = 1;
    normalizedAnchor =
      params.billingAnchorType === 'CUSTOM_FIRST_PERIOD' ? 'FIRST_OF_MONTH' : params.billingAnchorType;
  }

  const monthsToAdd = params.billingCycle === 'ANNUAL' ? 12 : 1;
  let targetYear = startParsed.year;
  let targetMonth = startParsed.month + monthsToAdd;
  while (targetMonth > 12) {
    targetYear += 1;
    targetMonth -= 12;
  }

  const maxDays = getDaysInMonth(targetYear, targetMonth);
  const periodEnd = formatISODate(targetYear, targetMonth, Math.min(targetDay, maxDays));

  if (periodEnd <= params.currentPeriodEnd) {
    throw new ValidationError(
      `Invalid renewal range: start (${params.currentPeriodEnd}) must precede end (${periodEnd}).`
    );
  }

  return {
    periodStart: params.currentPeriodEnd,
    periodEnd,
    normalizedAnchor,
    billingCycle: params.billingCycle,
  };
}
