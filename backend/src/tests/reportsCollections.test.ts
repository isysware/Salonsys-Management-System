import { describe, expect, it } from 'vitest';
import { buildReport, ReportQuerySchema } from '../modules/reports/reports.service.js';

const query = (extra: Record<string, unknown> = {}) => ReportQuerySchema.parse({
  preset: 'CUSTOM', startDate: '2026-11-01', endDate: '2026-12-31', page: 1, pageSize: 100, ...extra,
});
const tenant = { name: 'QA Salon' };
const account = { name: 'QA Cash' };
const date = new Date('2026-12-01T00:00:00Z');

function fixturePrisma() {
  return {
    payment: { findMany: async () => [{ id: 'p1', receiptNumber: 'R-1', tenantId: 't1', accountId: 'a1', amountPaisa: 3001200n, refundedAmountPaisa: 200000n, paymentDate: date, method: 'CHEQUE', status: 'CLEARED', isAdvanceDeposit: true, tenant, account }] },
    refundRecord: { findMany: async () => [{ id: 'r1', refundNumber: 'RF-1', tenant: { name: 'QA Salon' }, account, payment: { method: 'CHEQUE' }, status: 'DISBURSED', amountPaisa: 100000n, refundDate: date }] },
    paymentReversal: { findMany: async () => [{ id: 'rv1', reversalNumber: 'RV-1', tenant: { name: 'QA Salon' }, account, payment: { method: 'CHEQUE' }, amountPaisa: 50000n, reversedDate: date }] },
    customerAdvanceEntry: { findMany: async () => [{ id: 'a1', entryType: 'DEPOSIT', amountPaisa: 200000n, entryDate: date, tenant: { name: 'QA Salon' } }] },
  } as any;
}

describe('collections report canonical cash scope', () => {
  it('does not add advance ledger deposits to cash receipts', async () => {
    const report = await buildReport(fixturePrisma(), 'COLLECTIONS_ADVANCES_REFUNDS', query());
    const moneyIn = report.rows.reduce((sum: bigint, row: any) => sum + BigInt(String(row.moneyIn).replace(/[^0-9-]/g, '')), 0n);
    expect(moneyIn).toBe(3001200n);
    expect(report.rows.find((row: any) => row.id === 'a1')).toMatchObject({ transactionType: 'ADVANCE_DEPOSIT', moneyIn: 'PKR 0.00', advanceMovement: 'PKR 2,000.00' });
  });

  it('scopes semantic status and linked payment-method filters', async () => {
    const prisma = fixturePrisma();
    const refunded = await buildReport(prisma, 'COLLECTIONS_ADVANCES_REFUNDS', query({ status: 'REFUNDED' }));
    const cheque = await buildReport(prisma, 'COLLECTIONS_ADVANCES_REFUNDS', query({ paymentMethod: 'CHEQUE' }));
    expect(refunded.pagination.total).toBe(1);
    expect(cheque.pagination.total).toBe(3);
    expect(cheque.summaries.find((s: any) => s.label === 'Refunds')?.value).toBe('PKR 1,000.00');
  });

  it('rejects unsupported status values before database execution', () => {
    expect(() => ReportQuerySchema.parse(query({ status: 'NOT_A_STATUS' }))).toThrow();
  });
});
