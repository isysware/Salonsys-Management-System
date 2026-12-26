/**
 * SalonSys SaaS Platform Portal — Receivables Aging & Outstanding Engine
 * 
 * Provides canonical calculation of aging schedules:
 * Current, 1–30, 31–60, 61–90, 90+ days overdue, client aggregation,
 * and collection efficiency metrics.
 * 
 * Strict accounting rules:
 * - Only open invoices (outstandingPaisa > 0) are bucketed.
 * - VOIDED and DRAFT invoices are strictly excluded.
 * - Partially paid invoices include ONLY their unpaid balance in aging.
 * - Due dates strictly compared against asOfDate simulation cutoff.
 * - Zero double-counting of invoices, payments or unapplied advances.
 */

import { Invoice, Tenant } from '../types';
import { addPaisa, subtractPaisa } from './money';
import { calculateDaysRemaining, isDateBefore } from './dates';
import { isInvoiceOverdue, PlatformState } from '../selectors';

export type AgingBucketKey = 'CURRENT' | '1_30' | '31_60' | '61_90' | 'OVER_90';

export interface AgingBucketConfig {
  key: AgingBucketKey;
  label: string;
  shortLabel: string;
  minDays: number;
  maxDays: number | null;
  badgeClass: string;
  barColor: string;
}

export const AGING_BUCKET_CONFIGS: Record<AgingBucketKey, AgingBucketConfig> = {
  CURRENT: {
    key: 'CURRENT',
    label: 'Current (Not Due)',
    shortLabel: 'Current',
    minDays: 0,
    maxDays: 0,
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    barColor: 'bg-emerald-500',
  },
  '1_30': {
    key: '1_30',
    label: '1–30 Days Past Due',
    shortLabel: '1–30d',
    minDays: 1,
    maxDays: 30,
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    barColor: 'bg-amber-500',
  },
  '31_60': {
    key: '31_60',
    label: '31–60 Days Past Due',
    shortLabel: '31–60d',
    minDays: 31,
    maxDays: 60,
    badgeClass: 'bg-orange-50 text-orange-800 border-orange-200',
    barColor: 'bg-orange-500',
  },
  '61_90': {
    key: '61_90',
    label: '61–90 Days Past Due',
    shortLabel: '61–90d',
    minDays: 61,
    maxDays: 90,
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
    barColor: 'bg-rose-500',
  },
  OVER_90: {
    key: 'OVER_90',
    label: '90+ Days Past Due',
    shortLabel: '90d+',
    minDays: 91,
    maxDays: null,
    badgeClass: 'bg-purple-900/10 text-purple-900 border-purple-900/30 font-bold',
    barColor: 'bg-[#550C2C]',
  },
};

/**
 * Calculates days past due for a single invoice as of cutoff date.
 * Returns 0 if not overdue, or a positive integer if overdue.
 */
export function getInvoiceDaysOverdue(inv: Invoice, asOfDate: string): number {
  if (inv.status === 'VOIDED' || inv.status === 'DRAFT' || inv.outstandingPaisa <= 0) {
    return 0;
  }
  if (!isInvoiceOverdue(inv, asOfDate)) {
    return 0;
  }
  const days = calculateDaysRemaining(asOfDate, inv.dueDate);
  return days > 0 ? days : 0;
}

/**
 * Assigns an open invoice to its appropriate aging bucket.
 */
export function getInvoiceAgingBucket(inv: Invoice, asOfDate: string): AgingBucketKey {
  const days = getInvoiceDaysOverdue(inv, asOfDate);
  if (days <= 0) return 'CURRENT';
  if (days <= 30) return '1_30';
  if (days <= 60) return '31_60';
  if (days <= 90) return '61_90';
  return 'OVER_90';
}

export interface ReceivablesAgingSummary {
  currentPaisa: number;
  currentCount: number;
  days1To30Paisa: number;
  days1To30Count: number;
  days31To60Paisa: number;
  days31To60Count: number;
  days61To90Paisa: number;
  days61To90Count: number;
  over90Paisa: number;
  over90Count: number;
  totalOutstandingPaisa: number;
  totalOverduePaisa: number;
  totalInvoicesCount: number;
  /** Invoice Settlement Rate: (Total Invoiced - Total Outstanding) / Total Invoiced * 100 */
  invoiceSettlementRatePercent: number;
  /** Cash Collection Rate: Cleared Cash Collections / Total Invoiced * 100 */
  cashCollectionRatePercent: number;
  /** Alias for backward compatibility */
  collectionRatePercent: number;
}

/**
 * Calculates the overall receivables aging summary across all open invoices.
 * 
 * Audit Invariants:
 * 1. Invoice Settlement Rate is strictly distinct from Cash Collection Rate.
 * 2. Unapplied advances (Khata) are customer liabilities and NEVER reduce
 *    invoice receivables or aging totals until explicitly applied.
 * 3. Only open, non-voided invoices with outstandingPaisa > 0 are bucketed.
 */
export function calculateReceivablesAgingSummary(
  invoices: Invoice[],
  asOfDate: string,
  totalInvoicedPaisa?: number,
  clearedCollectionsPaisa?: number
): ReceivablesAgingSummary {
  let currentPaisa = 0;
  let currentCount = 0;
  let days1To30Paisa = 0;
  let days1To30Count = 0;
  let days31To60Paisa = 0;
  let days31To60Count = 0;
  let days61To90Paisa = 0;
  let days61To90Count = 0;
  let over90Paisa = 0;
  let over90Count = 0;

  for (const inv of invoices) {
    if (inv.status === 'VOIDED' || inv.status === 'DRAFT' || inv.outstandingPaisa <= 0) {
      continue;
    }

    const bucket = getInvoiceAgingBucket(inv, asOfDate);
    switch (bucket) {
      case 'CURRENT':
        currentPaisa = addPaisa(currentPaisa, inv.outstandingPaisa);
        currentCount += 1;
        break;
      case '1_30':
        days1To30Paisa = addPaisa(days1To30Paisa, inv.outstandingPaisa);
        days1To30Count += 1;
        break;
      case '31_60':
        days31To60Paisa = addPaisa(days31To60Paisa, inv.outstandingPaisa);
        days31To60Count += 1;
        break;
      case '61_90':
        days61To90Paisa = addPaisa(days61To90Paisa, inv.outstandingPaisa);
        days61To90Count += 1;
        break;
      case 'OVER_90':
        over90Paisa = addPaisa(over90Paisa, inv.outstandingPaisa);
        over90Count += 1;
        break;
    }
  }

  const totalOverduePaisa = addPaisa(
    addPaisa(days1To30Paisa, days31To60Paisa),
    addPaisa(days61To90Paisa, over90Paisa)
  );
  const totalOutstandingPaisa = addPaisa(currentPaisa, totalOverduePaisa);
  const totalInvoicesCount = currentCount + days1To30Count + days31To60Count + days61To90Count + over90Count;

  // Invoice Settlement Rate = (Total Invoiced - Total Outstanding) / Total Invoiced * 100
  let invoiceSettlementRatePercent = 100;
  if (totalInvoicedPaisa && totalInvoicedPaisa > 0) {
    const settledPaisa = Math.max(0, subtractPaisa(totalInvoicedPaisa, totalOutstandingPaisa));
    invoiceSettlementRatePercent = Math.round((settledPaisa / totalInvoicedPaisa) * 1000) / 10;
  }

  // Cash Collection Rate = Cleared Cash Collections / Total Invoiced * 100
  let cashCollectionRatePercent = invoiceSettlementRatePercent;
  if (totalInvoicedPaisa && totalInvoicedPaisa > 0 && clearedCollectionsPaisa !== undefined) {
    cashCollectionRatePercent = Math.round((clearedCollectionsPaisa / totalInvoicedPaisa) * 1000) / 10;
  }

  return {
    currentPaisa,
    currentCount,
    days1To30Paisa,
    days1To30Count,
    days31To60Paisa,
    days31To60Count,
    days61To90Paisa,
    days61To90Count,
    over90Paisa,
    over90Count,
    totalOutstandingPaisa,
    totalOverduePaisa,
    totalInvoicesCount,
    invoiceSettlementRatePercent,
    cashCollectionRatePercent,
    collectionRatePercent: invoiceSettlementRatePercent,
  };
}

export interface ClientReceivablesItem {
  tenantId: string;
  tenantName: string;
  slug: string;
  planCode: string;
  status: string;
  totalInvoicedPaisa: number;
  totalCollectedPaisa: number;
  totalOutstandingPaisa: number;
  totalOverduePaisa: number;
  unappliedAdvancePaisa: number;
  openInvoicesCount: number;
  oldestDueDate: string | null;
  maxDaysOverdue: number;
  primaryAgingBucket: AgingBucketKey;
  invoices: Invoice[];
}

/**
 * Aggregates client-wise receivables across all salons with outstanding balances.
 */
export function calculateClientReceivables(
  state: PlatformState,
  asOfDate: string
): ClientReceivablesItem[] {
  const tenants = state.tenants || [];
  const invoices = state.invoices || [];

  const items: ClientReceivablesItem[] = [];

  for (const tenant of tenants) {
    const tenantInvoices = invoices.filter(
      (inv) => inv.tenantId === tenant.id && inv.status !== 'VOIDED' && inv.status !== 'DRAFT'
    );
    const openInvoices = tenantInvoices.filter((inv) => inv.outstandingPaisa > 0);

    const totalInvoicedPaisa = tenantInvoices.reduce((sum, inv) => addPaisa(sum, inv.totalPaisa), 0);
    const totalCollectedPaisa = tenantInvoices.reduce(
      (sum, inv) => addPaisa(sum, inv.paidAmountPaisa),
      0
    );
    const totalOutstandingPaisa = openInvoices.reduce(
      (sum, inv) => addPaisa(sum, inv.outstandingPaisa),
      0
    );

    let totalOverduePaisa = 0;
    let maxDaysOverdue = 0;
    let oldestDueDate: string | null = null;

    for (const inv of openInvoices) {
      if (isInvoiceOverdue(inv, asOfDate)) {
        totalOverduePaisa = addPaisa(totalOverduePaisa, inv.outstandingPaisa);
        const days = getInvoiceDaysOverdue(inv, asOfDate);
        if (days > maxDaysOverdue) {
          maxDaysOverdue = days;
        }
      }
      if (!oldestDueDate || isDateBefore(inv.dueDate, oldestDueDate)) {
        oldestDueDate = inv.dueDate;
      }
    }

    let primaryAgingBucket: AgingBucketKey = 'CURRENT';
    if (maxDaysOverdue > 90) primaryAgingBucket = 'OVER_90';
    else if (maxDaysOverdue > 60) primaryAgingBucket = '61_90';
    else if (maxDaysOverdue > 30) primaryAgingBucket = '31_60';
    else if (maxDaysOverdue > 0) primaryAgingBucket = '1_30';

    const advance = state.customerAdvances?.[tenant.id];
    const unappliedAdvancePaisa = advance?.unappliedBalancePaisa || 0;

    items.push({
      tenantId: tenant.id,
      tenantName: tenant.name,
      slug: tenant.slug,
      planCode: tenant.contractPlanCode || 'BASIC',
      status: tenant.status,
      totalInvoicedPaisa,
      totalCollectedPaisa,
      totalOutstandingPaisa,
      totalOverduePaisa,
      unappliedAdvancePaisa,
      openInvoicesCount: openInvoices.length,
      oldestDueDate,
      maxDaysOverdue,
      primaryAgingBucket,
      invoices: openInvoices.sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    });
  }

  return items;
}
