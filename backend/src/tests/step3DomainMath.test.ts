import { describe, it, expect } from 'vitest';
import {
  addDays,
  addMonthsClamped,
  calculateDaysBetween,
  calculateInitialCoveragePeriod,
  getDaysInMonth,
  isLeapYear,
} from '../lib/dates.js';
import { calculatePercentagePaisa, prorateDailyPaisa, serializePaisaDTO } from '../lib/money.js';
import { CANONICAL_FEATURE_ORDER } from '../modules/plans/plans.service.js';

describe('Step 3 Domain Date & Minor-Unit Integer Paisa Calculations', () => {
  it('handles leap years, month-end clamping, and end-exclusive coverage periods accurately', () => {
    expect(isLeapYear(2024)).toBe(true);
    expect(isLeapYear(2026)).toBe(false);
    expect(getDaysInMonth(2024, 2)).toBe(29);
    expect(getDaysInMonth(2025, 2)).toBe(28);

    // Month-end clamping
    expect(addMonthsClamped('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonthsClamped('2024-01-31', 1)).toBe('2024-02-29');

    // End-exclusive day counting [start, end)
    expect(calculateDaysBetween('2026-11-15', '2026-12-01')).toBe(16);
    expect(addDays('2026-11-01', 3)).toBe('2026-11-04');

    const anniversary = calculateInitialCoveragePeriod({
      startDate: '2026-11-15',
      billingCycle: 'MONTHLY',
      billingAnchorType: 'ANNIVERSARY',
    });
    expect(anniversary).toEqual({ periodStart: '2026-11-15', periodEnd: '2026-12-15' });

    const firstOfMonthMidMonth = calculateInitialCoveragePeriod({
      startDate: '2026-11-15',
      billingCycle: 'MONTHLY',
      billingAnchorType: 'CALENDAR_MONTH',
    });
    expect(firstOfMonthMidMonth).toEqual({ periodStart: '2026-11-15', periodEnd: '2026-12-01' });

    const annual = calculateInitialCoveragePeriod({
      startDate: '2026-11-15',
      billingCycle: 'ANNUAL',
      billingAnchorType: 'ANNIVERSARY',
    });
    expect(annual).toEqual({ periodStart: '2026-11-15', periodEnd: '2027-11-15' });
  });

  it('computes integer-paisa daily proration & percentage discounts without float drift', () => {
    // PKR 5,500 (550000 paisa) for 16 active days of 30-day November = 293333 paisa
    expect(prorateDailyPaisa(550000, 16, 30)).toBe(293333);
    // Upgrade diff: PRO (750000) - STANDARD (550000) = 200000 for 15 of 30 days = 100000
    expect(prorateDailyPaisa(200000, 15, 30)).toBe(100000);
    // Annual diff: 200000 * 12 = 2400000 for 183 of 365 days
    expect(prorateDailyPaisa(2400000, 183, 365)).toBe(1203288);

    // 15% of 550000 = 82500
    expect(calculatePercentagePaisa(550000, 15)).toBe(82500);
    expect(serializePaisaDTO(550000n)).toBe(550000);
  });

  it('preserves all 20 approved canonical SalonSys feature keys without duplicates', () => {
    expect(CANONICAL_FEATURE_ORDER.length).toBe(20);
    expect(new Set(CANONICAL_FEATURE_ORDER).size).toBe(20);
  });
});
