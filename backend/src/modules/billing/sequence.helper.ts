import crypto from 'node:crypto';
import type { PrismaTx } from '../audit/audit.service.js';

type SequenceDomain =
  | 'INVOICE'
  | 'RECEIPT'
  | 'CREDIT_NOTE'
  | 'REFUND'
  | 'REVERSAL'
  | 'TRANSFER'
  | 'BATCH_RUN';

const PREFIX_MAP: Record<SequenceDomain, string> = {
  INVOICE: 'INV',
  RECEIPT: 'REC',
  CREDIT_NOTE: 'CN',
  REFUND: 'REF',
  REVERSAL: 'REV',
  TRANSFER: 'XFER',
  BATCH_RUN: 'BRN',
};

const TABLE_MAP: Record<SequenceDomain, { table: string; column: string }> = {
  INVOICE: { table: 'invoices', column: 'invoiceNumber' },
  RECEIPT: { table: 'payments', column: 'receiptNumber' },
  CREDIT_NOTE: { table: 'credit_notes', column: 'creditNoteNumber' },
  REFUND: { table: 'refund_records', column: 'refundNumber' },
  REVERSAL: { table: 'payment_reversals', column: 'reversalNumber' },
  TRANSFER: { table: 'internal_account_transfers', column: 'transferNumber' },
  BATCH_RUN: { table: 'billing_batch_runs', column: 'runKey' },
};

export async function generateNextDocumentNumber(
  tx: PrismaTx,
  domain: SequenceDomain,
  year: number,
  subPrefix?: string
): Promise<string> {
  const basePrefix = subPrefix ? `${PREFIX_MAP[domain]}-${subPrefix}` : PREFIX_MAP[domain];
  const fullPrefix = `${basePrefix}-${year}-`;

  // Acquire transaction-scoped advisory lock per sequence prefix so concurrent writers serialize sequence generation.
  const digest = crypto.createHash('sha256').update(`seq:${fullPrefix}`).digest();
  const lockId = digest.readInt32BE(0);
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${lockId})`;

  const meta = TABLE_MAP[domain];
  const likePattern = `${fullPrefix}%`;
  const rows = await tx.$queryRawUnsafe<Array<{ val: string }>>(
    `SELECT "${meta.column}" AS val FROM "${meta.table}" WHERE "${meta.column}" LIKE $1 ORDER BY "${meta.column}" DESC LIMIT 1`,
    likePattern
  );

  let nextSeq = 1;
  const lastVal = rows[0]?.val;
  if (lastVal) {
    const tail = lastVal.slice(fullPrefix.length);
    const parsed = Number.parseInt(tail, 10);
    if (Number.isFinite(parsed) && parsed >= 1) {
      nextSeq = parsed + 1;
    }
  }

  return `${fullPrefix}${String(nextSeq).padStart(4, '0')}`;
}
