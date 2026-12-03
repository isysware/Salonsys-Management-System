import type { PrismaClient } from '@prisma/client';
import { utcDateToIsoDate } from '../../lib/dates.js';
import { serializePaisaDTO } from '../../lib/money.js';
import { NotFoundError } from '../../lib/errors.js';

export type KhataSubLedger = 'RECEIVABLE' | 'ADVANCE';

export type KhataEntryType =
  | 'INVOICE'
  | 'PAYMENT_RECEIPT'
  | 'CREDIT_NOTE'
  | 'ADVANCE_CONSUMPTION'
  | 'OVERPAYMENT_TRANSFER_TO_ADVANCE'
  | 'CUSTOMER_REFUND'
  | 'PAYMENT_REVERSAL'
  | 'ADVANCE_DEPOSIT'
  | 'ADVANCE_REFUND'
  | 'ADVANCE_REVERSAL_CLAWBACK';

export interface KhataLedgerEntry {
  id: string;
  date: string;
  subLedger: KhataSubLedger;
  type: KhataEntryType;
  referenceType: 'INVOICE' | 'PAYMENT' | 'CREDIT_NOTE' | 'REFUND' | 'REVERSAL' | 'ADVANCE';
  referenceId: string;
  referenceNumber: string;
  description: string;
  debitPaisa: number;
  creditPaisa: number;
  runningBalancePaisa: number;
  actor: string;
  accountName: string | null;
}

const ENTRY_TYPE_ORDER: Record<KhataEntryType, number> = {
  INVOICE: 1,
  ADVANCE_DEPOSIT: 2,
  PAYMENT_RECEIPT: 3,
  ADVANCE_CONSUMPTION: 4,
  CREDIT_NOTE: 5,
  OVERPAYMENT_TRANSFER_TO_ADVANCE: 6,
  CUSTOMER_REFUND: 7,
  ADVANCE_REFUND: 8,
  PAYMENT_REVERSAL: 9,
  ADVANCE_REVERSAL_CLAWBACK: 10,
};

export async function calculateServerClientLedger(
  prisma: PrismaClient,
  tenantId: string,
  options?: {
    startDate?: string;
    endDate?: string;
    category?: 'ALL' | 'RECEIVABLE' | 'ADVANCE';
  }
) {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    include: { owner: true },
  });
  if (!tenant) {
    throw new NotFoundError('Tenant was not found.', 'TENANT_NOT_FOUND');
  }

  const [invoices, creditNotes, payments, advanceAccount, advanceEntries, refunds, reversals] =
    await Promise.all([
      prisma.invoice.findMany({
        where: { tenantId, status: { notIn: ['VOIDED', 'DRAFT'] } },
        include: {
          createdBy: { select: { name: true } },
          allocations: {
            where: { sourceType: 'CLEARED_PAYMENT' },
          },
        },
        orderBy: [{ issueDate: 'asc' }, { createdAt: 'asc' }],
      }),
      prisma.creditNote.findMany({
        where: { tenantId },
        orderBy: [{ issuedAt: 'asc' }, { createdAt: 'asc' }],
      }),
      prisma.payment.findMany({
        where: { tenantId, status: { not: 'PENDING_CLEARANCE' } },
        include: {
          account: { select: { name: true } },
          createdBy: { select: { name: true } },
          allocations: { where: { sourceType: 'CLEARED_PAYMENT' } },
        },
        orderBy: [{ paymentDate: 'asc' }, { createdAt: 'asc' }],
      }),
      prisma.customerAdvanceAccount.findUnique({ where: { tenantId } }),
      prisma.customerAdvanceEntry.findMany({
        where: { tenantId },
        orderBy: [{ entryDate: 'asc' }, { createdAt: 'asc' }],
      }),
      prisma.refundRecord.findMany({
        where: { tenantId, status: 'DISBURSED' },
        include: { account: { select: { name: true } } },
        orderBy: [{ refundDate: 'asc' }, { createdAt: 'asc' }],
      }),
      prisma.paymentReversal.findMany({
        where: { tenantId },
        include: {
          account: { select: { name: true } },
          payment: {
            select: {
              receiptNumber: true,
              allocations: { where: { sourceType: 'CLEARED_PAYMENT' } },
              advanceEntries: { where: { entryType: 'REVERSAL_CLAWBACK' } },
            },
          },
        },
        orderBy: [{ reversedDate: 'asc' }, { createdAt: 'asc' }],
      }),
    ]);

  interface RawEntry {
    id: string;
    date: string;
    subLedger: KhataSubLedger;
    type: KhataEntryType;
    referenceType: KhataLedgerEntry['referenceType'];
    referenceId: string;
    referenceNumber: string;
    description: string;
    debitPaisa: bigint;
    creditPaisa: bigint;
    actor: string;
    accountName: string | null;
  }

  const rawEntries: RawEntry[] = [];

  for (const inv of invoices) {
    rawEntries.push({
      id: `kht-inv-${inv.id}`,
      date: utcDateToIsoDate(inv.issueDate),
      subLedger: 'RECEIVABLE',
      type: 'INVOICE',
      referenceType: 'INVOICE',
      referenceId: inv.id,
      referenceNumber: inv.invoiceNumber,
      description: `Invoice ${inv.invoiceNumber} (${inv.purpose.replace(/_/g, ' ')})`,
      debitPaisa: inv.grossTotalPaisa,
      creditPaisa: 0n,
      actor: inv.createdBy?.name ?? 'Billing System',
      accountName: null,
    });
  }

  for (const cn of creditNotes) {
    rawEntries.push({
      id: `kht-cn-${cn.id}`,
      date: utcDateToIsoDate(cn.issuedAt),
      subLedger: 'RECEIVABLE',
      type: 'CREDIT_NOTE',
      referenceType: 'CREDIT_NOTE',
      referenceId: cn.id,
      referenceNumber: cn.creditNoteNumber,
      description: `Credit Note ${cn.creditNoteNumber}: ${cn.reason}`,
      debitPaisa: 0n,
      creditPaisa: cn.amountPaisa,
      actor: cn.issuedByName,
      accountName: null,
    });
  }

  for (const pay of payments) {
    const invoicePortion = pay.allocations.reduce((s, a) => s + a.amountPaisa, 0n);
    if (invoicePortion > 0n) {
      rawEntries.push({
        id: `kht-pay-${pay.id}`,
        date: utcDateToIsoDate(pay.paymentDate),
        subLedger: 'RECEIVABLE',
        type: 'PAYMENT_RECEIPT',
        referenceType: 'PAYMENT',
        referenceId: pay.id,
        referenceNumber: pay.receiptNumber,
        description: `Payment ${pay.receiptNumber} via ${pay.account.name} (${pay.method})`,
        debitPaisa: 0n,
        creditPaisa: invoicePortion,
        actor: pay.createdBy?.name ?? 'Collections Desk',
        accountName: pay.account.name,
      });
    }
  }

  for (const adv of advanceEntries) {
    const dateIso = utcDateToIsoDate(adv.entryDate);
    if (adv.entryType === 'DEPOSIT') {
      rawEntries.push({
        id: `kht-adv-dep-${adv.id}`,
        date: dateIso,
        subLedger: 'ADVANCE',
        type: 'ADVANCE_DEPOSIT',
        referenceType: adv.paymentId ? 'PAYMENT' : 'ADVANCE',
        referenceId: adv.paymentId ?? adv.id,
        referenceNumber: `ADV-${adv.id.slice(0, 8).toUpperCase()}`,
        description: adv.description,
        debitPaisa: 0n,
        creditPaisa: adv.amountPaisa,
        actor: 'Collections Desk',
        accountName: null,
      });

      // If deposit came from an invoice credit-note overpayment transfer, adjust Receivable side once.
      if (!adv.paymentId && adv.invoiceId) {
        rawEntries.push({
          id: `kht-adv-xfer-${adv.id}`,
          date: dateIso,
          subLedger: 'RECEIVABLE',
          type: 'OVERPAYMENT_TRANSFER_TO_ADVANCE',
          referenceType: 'ADVANCE',
          referenceId: adv.id,
          referenceNumber: `ADV-${adv.id.slice(0, 8).toUpperCase()}`,
          description: `Invoice overpayment reclassified to customer advance: ${adv.description}`,
          debitPaisa: adv.amountPaisa,
          creditPaisa: 0n,
          actor: 'Billing Adjustment',
          accountName: null,
        });
      }
    } else if (adv.entryType === 'CONSUMPTION') {
      rawEntries.push({
        id: `kht-adv-cons-a-${adv.id}`,
        date: dateIso,
        subLedger: 'ADVANCE',
        type: 'ADVANCE_CONSUMPTION',
        referenceType: 'ADVANCE',
        referenceId: adv.id,
        referenceNumber: `KHT-${adv.id.slice(0, 8).toUpperCase()}`,
        description: adv.description,
        debitPaisa: adv.amountPaisa,
        creditPaisa: 0n,
        actor: 'Khata Application',
        accountName: null,
      });
      if (adv.invoiceId) {
        rawEntries.push({
          id: `kht-adv-cons-r-${adv.id}`,
          date: dateIso,
          subLedger: 'RECEIVABLE',
          type: 'ADVANCE_CONSUMPTION',
          referenceType: 'ADVANCE',
          referenceId: adv.id,
          referenceNumber: `KHT-${adv.id.slice(0, 8).toUpperCase()}`,
          description: adv.description,
          debitPaisa: 0n,
          creditPaisa: adv.amountPaisa,
          actor: 'Khata Application',
          accountName: null,
        });
      }
    } else if (adv.entryType === 'REVERSAL_CLAWBACK') {
      rawEntries.push({
        id: `kht-adv-claw-${adv.id}`,
        date: dateIso,
        subLedger: 'ADVANCE',
        type: 'ADVANCE_REVERSAL_CLAWBACK',
        referenceType: 'REVERSAL',
        referenceId: adv.paymentId ?? adv.id,
        referenceNumber: `CLAW-${adv.id.slice(0, 8).toUpperCase()}`,
        description: adv.description,
        debitPaisa: adv.amountPaisa,
        creditPaisa: 0n,
        actor: 'Reversal Desk',
        accountName: null,
      });
    }
  }

  // Canonical RefundRecord loop (emits strictly ONCE per disbursed refund — never triggers duplicate PAYMENT_REVERSAL).
  const advRefundEntriesByRefundId = new Map<string, bigint>();
  for (const ae of advanceEntries) {
    if (ae.entryType === 'REFUND' && ae.refundId) {
      advRefundEntriesByRefundId.set(
        ae.refundId,
        (advRefundEntriesByRefundId.get(ae.refundId) ?? 0n) + ae.amountPaisa
      );
    }
  }

  for (const ref of refunds) {
    const dateIso = utcDateToIsoDate(ref.refundDate);
    const advPortion = advRefundEntriesByRefundId.get(ref.id) ?? 0n;
    const recPortion = ref.amountPaisa > advPortion ? ref.amountPaisa - advPortion : 0n;

    if (advPortion > 0n) {
      rawEntries.push({
        id: `kht-ref-adv-${ref.id}`,
        date: dateIso,
        subLedger: 'ADVANCE',
        type: 'ADVANCE_REFUND',
        referenceType: 'REFUND',
        referenceId: ref.id,
        referenceNumber: ref.refundNumber,
        description: `Advance Refund ${ref.refundNumber} via ${ref.account.name}: ${ref.reason}`,
        debitPaisa: advPortion,
        creditPaisa: 0n,
        actor: ref.actorName,
        accountName: ref.account.name,
      });
    }

    if (recPortion > 0n) {
      rawEntries.push({
        id: `kht-ref-rec-${ref.id}`,
        date: dateIso,
        subLedger: 'RECEIVABLE',
        type: 'CUSTOMER_REFUND',
        referenceType: 'REFUND',
        referenceId: ref.id,
        referenceNumber: ref.refundNumber,
        description: `Customer Refund ${ref.refundNumber} via ${ref.account.name}: ${ref.reason}`,
        debitPaisa: recPortion,
        creditPaisa: 0n,
        actor: ref.actorName,
        accountName: ref.account.name,
      });
    }
  }

  // Canonical PaymentReversal loop (strictly from PaymentReversal table, never inferred from REFUNDED payments).
  for (const rev of reversals) {
    const invReversedPortion = rev.payment.allocations.reduce((s, a) => s + a.amountPaisa, 0n);
    if (invReversedPortion > 0n) {
      rawEntries.push({
        id: `kht-rev-${rev.id}`,
        date: utcDateToIsoDate(rev.reversedDate),
        subLedger: 'RECEIVABLE',
        type: 'PAYMENT_REVERSAL',
        referenceType: 'REVERSAL',
        referenceId: rev.id,
        referenceNumber: rev.reversalNumber,
        description: `Payment Reversal ${rev.reversalNumber} (${rev.payment.receiptNumber}): ${rev.reason}`,
        debitPaisa: invReversedPortion,
        creditPaisa: 0n,
        actor: rev.actorName,
        accountName: rev.account.name,
      });
    }
  }

  rawEntries.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    const od = ENTRY_TYPE_ORDER[a.type] - ENTRY_TYPE_ORDER[b.type];
    return od !== 0 ? od : a.id.localeCompare(b.id);
  });

  let runRec = 0n;
  let runAdv = 0n;
  let openingRec = 0n;
  let openingAdv = 0n;

  const processedAll: KhataLedgerEntry[] = [];
  for (const item of rawEntries) {
    let running: bigint;
    if (item.subLedger === 'RECEIVABLE') {
      runRec += item.debitPaisa - item.creditPaisa;
      running = runRec;
      if (options?.startDate && item.date < options.startDate) {
        openingRec = runRec;
      }
    } else {
      runAdv += item.creditPaisa - item.debitPaisa;
      running = runAdv;
      if (options?.startDate && item.date < options.startDate) {
        openingAdv = runAdv;
      }
    }

    processedAll.push({
      id: item.id,
      date: item.date,
      subLedger: item.subLedger,
      type: item.type,
      referenceType: item.referenceType,
      referenceId: item.referenceId,
      referenceNumber: item.referenceNumber,
      description: item.description,
      debitPaisa: serializePaisaDTO(item.debitPaisa),
      creditPaisa: serializePaisaDTO(item.creditPaisa),
      runningBalancePaisa: serializePaisaDTO(running),
      actor: item.actor,
      accountName: item.accountName,
    });
  }

  const canonicalReceivablesPaisa = invoices.reduce((s, i) => s + i.outstandingPaisa, 0n);
  const canonicalAdvancePaisa = advanceAccount?.unappliedBalancePaisa ?? 0n;
  const recDiscrepancy =
    runRec >= canonicalReceivablesPaisa
      ? runRec - canonicalReceivablesPaisa
      : canonicalReceivablesPaisa - runRec;
  const advDiscrepancy =
    runAdv >= canonicalAdvancePaisa
      ? runAdv - canonicalAdvancePaisa
      : canonicalAdvancePaisa - runAdv;

  let filteredEntries = processedAll;
  if (options?.category === 'RECEIVABLE') {
    filteredEntries = filteredEntries.filter((e) => e.subLedger === 'RECEIVABLE');
  } else if (options?.category === 'ADVANCE') {
    filteredEntries = filteredEntries.filter((e) => e.subLedger === 'ADVANCE');
  }
  if (options?.startDate) {
    filteredEntries = filteredEntries.filter((e) => e.date >= options.startDate!);
  }
  if (options?.endDate) {
    filteredEntries = filteredEntries.filter((e) => e.date <= options.endDate!);
  }

  return {
    tenant: {
      id: tenant.id,
      name: tenant.name,
      slug: tenant.slug,
      status: tenant.status,
      planCode: tenant.contractPlanCode,
      ownerName: tenant.owner?.name ?? null,
    },
    filter: {
      category: options?.category ?? 'ALL',
      startDate: options?.startDate ?? null,
      endDate: options?.endDate ?? null,
    },
    balances: {
      openingReceivablesPaisa: serializePaisaDTO(openingRec),
      openingAdvancePaisa: serializePaisaDTO(openingAdv),
      closingReceivablesPaisa: serializePaisaDTO(canonicalReceivablesPaisa),
      unappliedAdvancePaisa: serializePaisaDTO(canonicalAdvancePaisa),
      netCustomerPositionPaisa: serializePaisaDTO(
        canonicalReceivablesPaisa - canonicalAdvancePaisa
      ),
    },
    totals: {
      totalInvoicedPaisa: serializePaisaDTO(
        invoices.reduce((s, i) => s + i.grossTotalPaisa, 0n)
      ),
      totalCreditNotesPaisa: serializePaisaDTO(
        creditNotes.reduce((s, c) => s + c.amountPaisa, 0n)
      ),
      totalPaymentsReceivedPaisa: serializePaisaDTO(
        payments
          .filter((p) => p.status !== 'REVERSED')
          .reduce((s, p) => s + p.amountPaisa, 0n)
      ),
      totalRefundsDisbursedPaisa: serializePaisaDTO(
        refunds.reduce((s, r) => s + r.amountPaisa, 0n)
      ),
      totalPaymentsReversedPaisa: serializePaisaDTO(
        reversals.reduce((s, r) => s + r.amountPaisa, 0n)
      ),
    },
    reconciliation: {
      isReconciled: recDiscrepancy === 0n && advDiscrepancy === 0n,
      computedReceivablesPaisa: serializePaisaDTO(runRec),
      canonicalReceivablesPaisa: serializePaisaDTO(canonicalReceivablesPaisa),
      receivablesDiscrepancyPaisa: serializePaisaDTO(recDiscrepancy),
      computedAdvancePaisa: serializePaisaDTO(runAdv),
      canonicalAdvancePaisa: serializePaisaDTO(canonicalAdvancePaisa),
      advanceDiscrepancyPaisa: serializePaisaDTO(advDiscrepancy),
    },
    entries: filteredEntries,
    receivableEntries: processedAll.filter((e) => e.subLedger === 'RECEIVABLE'),
    advanceEntries: processedAll.filter((e) => e.subLedger === 'ADVANCE'),
  };
}
