import {
  InvoicePurpose,
  InvoiceStatus,
  Prisma,
  type AdjustmentTargetPurpose,
  type PrismaClient,
} from '@prisma/client';
import {
  calculateDaysBetween,
  isoDateToUtcDate,
  todayIsoKarachi,
  utcDateToIsoDate,
} from '../../lib/dates.js';
import { serializePaisaDTO, toPaisaBigInt } from '../../lib/money.js';
import { ConflictError, NotFoundError, ValidationError } from '../../lib/errors.js';
import type { AuthenticatedActorContext } from '../../types/express.js';
import { recordAuditEvent } from '../audit/audit.service.js';
import { runWithIdempotency } from '../integration/outbox.service.js';
import { computeSetupFirstBreakdown } from './financialMath.js';
import {
  createFirstInvoiceForSubscriptionTx,
  serializeInvoiceSummaryDto,
  syncSubscriptionAndTenantAfterInvoiceSettlementTx,
} from './invoiceCreation.helper.js';
import { generateNextDocumentNumber } from './sequence.helper.js';

export interface ListInvoicesQuery {
  page: number;
  pageSize: number;
  search?: string;
  tenantId?: string;
  subscriptionId?: string;
  purpose?: InvoicePurpose;
  status?: InvoiceStatus;
  issueFrom?: string;
  issueTo?: string;
  dueFrom?: string;
  dueTo?: string;
  invoiceNumber?: string;
}

export async function listInvoices(prisma: PrismaClient, query: ListInvoicesQuery) {
  const todayIso = todayIsoKarachi();
  const where: Prisma.InvoiceWhereInput = {};

  if (query.tenantId) where.tenantId = query.tenantId;
  if (query.subscriptionId) where.subscriptionId = query.subscriptionId;
  if (query.purpose) where.purpose = query.purpose;
  if (query.invoiceNumber) {
    where.invoiceNumber = { equals: query.invoiceNumber.trim(), mode: 'insensitive' };
  }
  if (query.status) {
    if (query.status === 'OVERDUE') {
      where.status = { notIn: ['VOIDED', 'PAID', 'DRAFT'] };
      where.outstandingPaisa = { gt: 0n };
      where.dueDate = { lt: isoDateToUtcDate(todayIso) };
    } else {
      where.status = query.status;
    }
  }
  if (query.issueFrom || query.issueTo) {
    where.issueDate = {
      ...(query.issueFrom ? { gte: isoDateToUtcDate(query.issueFrom) } : {}),
      ...(query.issueTo ? { lte: isoDateToUtcDate(query.issueTo) } : {}),
    };
  }
  if (query.dueFrom || query.dueTo) {
    where.dueDate = {
      ...(query.dueFrom ? { gte: isoDateToUtcDate(query.dueFrom) } : {}),
      ...(query.dueTo ? { lte: isoDateToUtcDate(query.dueTo) } : {}),
    };
  }
  if (query.search) {
    const q = query.search.trim();
    where.OR = [
      { invoiceNumber: { contains: q, mode: 'insensitive' } },
      { tenant: { name: { contains: q, mode: 'insensitive' } } },
      { tenant: { slug: { contains: q, mode: 'insensitive' } } },
    ];
  }

  const skip = (query.page - 1) * query.pageSize;
  const [total, items] = await prisma.$transaction([
    prisma.invoice.count({ where }),
    prisma.invoice.findMany({
      where,
      skip,
      take: query.pageSize,
      orderBy: [{ issueDate: 'desc' }, { createdAt: 'desc' }],
      include: {
        tenant: { select: { id: true, name: true, slug: true, contractPlanCode: true } },
        createdBy: { select: { id: true, name: true } },
      },
    }),
  ]);

  return {
    items: items.map((inv) => serializeInvoiceSummaryDto(inv, todayIso)),
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    },
  };
}

export async function getInvoiceDetail(prisma: PrismaClient, invoiceId: string) {
  const inv = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    include: {
      tenant: {
        select: {
          id: true,
          name: true,
          slug: true,
          contractPlanCode: true,
          owner: { select: { name: true, email: true, phone: true, city: true } },
        },
      },
      subscription: {
        select: {
          id: true,
          planCode: true,
          planVersionId: true,
          billingCycle: true,
          status: true,
        },
      },
      createdBy: { select: { id: true, name: true, username: true } },
      voidedBy: { select: { id: true, name: true, username: true } },
      lines: { orderBy: { lineOrder: 'asc' } },
      allocations: {
        where: { isReversed: false },
        orderBy: { createdAt: 'asc' },
        include: {
          payment: {
            select: {
              id: true,
              receiptNumber: true,
              method: true,
              referenceNumber: true,
              paymentDate: true,
              status: true,
            },
          },
          advanceEntry: {
            select: { id: true, entryType: true, entryDate: true, description: true },
          },
        },
      },
      creditNotes: { orderBy: { createdAt: 'asc' } },
      adjustmentHistory: { orderBy: { createdAt: 'desc' } },
      refunds: { orderBy: { createdAt: 'desc' } },
      replacesInvoice: { select: { id: true, invoiceNumber: true, status: true } },
      replacedByInvoices: { select: { id: true, invoiceNumber: true, status: true } },
    },
  });

  if (!inv) {
    throw new NotFoundError('Invoice was not found.', 'INVOICE_NOT_FOUND');
  }

  return {
    ...serializeInvoiceSummaryDto(inv),
    owner: inv.tenant.owner ?? null,
    subscription: inv.subscription ?? null,
    pricingSnapshot: inv.pricingSnapshotJson,
    replacesInvoice: inv.replacesInvoice,
    replacedByInvoices: inv.replacedByInvoices,
    voidedBy: inv.voidedBy,
    lines: inv.lines.map((l) => ({
      id: l.id,
      lineOrder: l.lineOrder,
      description: l.description,
      purpose: l.purpose,
      quantity: l.quantity,
      unitPricePaisa: serializePaisaDTO(l.unitPricePaisa),
      subtotalPaisa: serializePaisaDTO(l.subtotalPaisa),
      discountPaisa: serializePaisaDTO(l.discountPaisa),
      taxPaisa: serializePaisaDTO(l.taxPaisa),
      settledPaisa: serializePaisaDTO(l.settledPaisa),
    })),
    allocations: inv.allocations.map((a) => ({
      id: a.id,
      sourceType: a.sourceType,
      paymentId: a.paymentId,
      advanceEntryId: a.advanceEntryId,
      amountPaisa: serializePaisaDTO(a.amountPaisa),
      unwoundAmountPaisa: serializePaisaDTO(a.unwoundAmountPaisa),
      netAllocatedPaisa: serializePaisaDTO(a.amountPaisa - a.unwoundAmountPaisa),
      setupFeePaisa: serializePaisaDTO(a.setupFeePaisa),
      subscriptionPaisa: serializePaisaDTO(a.subscriptionPaisa),
      extraBranchPaisa: serializePaisaDTO(a.extraBranchPaisa),
      setupFeeNetPaisa: serializePaisaDTO(a.setupFeeNetPaisa),
      subscriptionNetPaisa: serializePaisaDTO(a.subscriptionNetPaisa),
      setupTaxPaisa: serializePaisaDTO(a.setupTaxPaisa),
      subscriptionTaxPaisa: serializePaisaDTO(a.subscriptionTaxPaisa),
      allocatedAt: utcDateToIsoDate(a.allocatedAt),
      payment: a.payment
        ? {
            id: a.payment.id,
            receiptNumber: a.payment.receiptNumber,
            method: a.payment.method,
            referenceNumber: a.payment.referenceNumber,
            paymentDate: utcDateToIsoDate(a.payment.paymentDate),
            status: a.payment.status,
          }
        : null,
      advanceEntry: a.advanceEntry
        ? {
            id: a.advanceEntry.id,
            entryType: a.advanceEntry.entryType,
            entryDate: utcDateToIsoDate(a.advanceEntry.entryDate),
            description: a.advanceEntry.description,
          }
        : null,
    })),
    creditNotes: inv.creditNotes.map((cn) => ({
      id: cn.id,
      publicId: cn.publicId,
      creditNoteNumber: cn.creditNoteNumber,
      amountPaisa: serializePaisaDTO(cn.amountPaisa),
      targetPurpose: cn.targetPurpose,
      reason: cn.reason,
      issuedAt: utcDateToIsoDate(cn.issuedAt),
      issuedByName: cn.issuedByName,
    })),
    adjustmentHistory: inv.adjustmentHistory.map((h) => ({
      id: h.id,
      adjustmentType: h.adjustmentType,
      previousOutstandingPaisa: serializePaisaDTO(h.previousOutstandingPaisa),
      newOutstandingPaisa: serializePaisaDTO(h.newOutstandingPaisa),
      amountPaisa: serializePaisaDTO(h.amountPaisa),
      reason: h.reason,
      actorName: h.actorName,
      createdAt: h.createdAt.toISOString(),
    })),
    refunds: inv.refunds.map((r) => ({
      id: r.id,
      publicId: r.publicId,
      refundNumber: r.refundNumber,
      refundType: r.refundType,
      status: r.status,
      amountPaisa: serializePaisaDTO(r.amountPaisa),
      reason: r.reason,
      refundDate: utcDateToIsoDate(r.refundDate),
      actorName: r.actorName,
    })),
  };
}

export async function generateFirstInvoice(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  input: {
    subscriptionId: string;
    issueDate?: string;
    dueDate?: string;
    setupDiscountPaisa?: number;
    setupDiscountReason?: string;
    subscriptionDiscountPaisa?: number;
    subscriptionDiscountReason?: string;
    setupFeeWaived?: boolean;
    customFirstPeriodPaisa?: number;
    replacesInvoiceId?: string;
    idempotencyKey?: string;
  }
) {
  return runWithIdempotency({
    prisma,
    idempotencyKey: input.idempotencyKey,
    scope: 'INVOICE_FIRST_ISSUE',
    actorId: actor.userId,
    requestPayload: input,
    execute: async () => {
      const created = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "subscriptions" WHERE id = ${input.subscriptionId}::uuid FOR UPDATE`;
        return createFirstInvoiceForSubscriptionTx(tx, actor, input.subscriptionId, input);
      });

      return {
        statusCode: 201,
        body: { invoice: serializeInvoiceSummaryDto(created) },
      };
    },
  });
}

export async function previewCreditNote(
  prisma: PrismaClient,
  invoiceId: string,
  amountPaisa: number
) {
  const amountBig = toPaisaBigInt(amountPaisa, 'amountPaisa');
  if (amountBig <= 0n) {
    throw new ValidationError('Credit note amount must be strictly positive.');
  }

  const inv = await prisma.invoice.findUnique({ where: { id: invoiceId } });
  if (!inv) {
    throw new NotFoundError('Invoice was not found.', 'INVOICE_NOT_FOUND');
  }
  if (inv.status === 'VOIDED' || inv.status === 'DRAFT') {
    throw new ConflictError(`Cannot issue credit note for invoice in status '${inv.status}'.`);
  }

  const adjustedCollectibleBefore = inv.grossTotalPaisa - inv.creditNotesTotalPaisa;
  if (amountBig > adjustedCollectibleBefore) {
    throw new ValidationError(
      `Credit note amount (${amountBig}) exceeds remaining collectible invoice amount (${adjustedCollectibleBefore}).`,
      undefined,
      'CREDIT_NOTE_EXCEEDS_COLLECTIBLE'
    );
  }

  const adjustedCollectibleAfter = adjustedCollectibleBefore - amountBig;
  const excessPaidPaisa =
    inv.paidAmountPaisa > adjustedCollectibleAfter
      ? inv.paidAmountPaisa - adjustedCollectibleAfter
      : 0n;
  const newOutstandingPaisa =
    adjustedCollectibleAfter > inv.paidAmountPaisa
      ? adjustedCollectibleAfter - inv.paidAmountPaisa
      : 0n;

  return {
    invoiceId: inv.id,
    invoiceNumber: inv.invoiceNumber,
    grossTotalPaisa: serializePaisaDTO(inv.grossTotalPaisa),
    existingCreditNotesPaisa: serializePaisaDTO(inv.creditNotesTotalPaisa),
    adjustedCollectibleBeforePaisa: serializePaisaDTO(adjustedCollectibleBefore),
    creditAmountPaisa: serializePaisaDTO(amountBig),
    adjustedCollectibleAfterPaisa: serializePaisaDTO(adjustedCollectibleAfter),
    paidAmountPaisa: serializePaisaDTO(inv.paidAmountPaisa),
    previousOutstandingPaisa: serializePaisaDTO(inv.outstandingPaisa),
    newOutstandingPaisa: serializePaisaDTO(newOutstandingPaisa),
    requiresExcessResolution: excessPaidPaisa > 0n,
    excessOverpaymentPaisa: serializePaisaDTO(excessPaidPaisa),
    allowedExcessResolutions: excessPaidPaisa > 0n ? ['CUSTOMER_ADVANCE', 'REFUND'] : [],
  };
}

export async function applyCreditNote(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  invoiceId: string,
  input: {
    amountPaisa: number;
    reason: string;
    targetPurpose?: AdjustmentTargetPurpose;
    issuedAt?: string;
    excessResolution?: 'CUSTOMER_ADVANCE' | 'REFUND';
    refundAccountId?: string;
    idempotencyKey?: string;
  }
) {
  return runWithIdempotency({
    prisma,
    idempotencyKey: input.idempotencyKey,
    scope: 'INVOICE_CREDIT_NOTE',
    actorId: actor.userId,
    requestPayload: { invoiceId, ...input },
    execute: async () => {
      const amountBig = toPaisaBigInt(input.amountPaisa, 'amountPaisa');
      if (amountBig <= 0n) {
        throw new ValidationError('Credit note amount must be strictly positive.');
      }

      const issuedDate = input.issuedAt ?? todayIsoKarachi();

      const result = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "invoices" WHERE id = ${invoiceId}::uuid FOR UPDATE`;
        const inv = await tx.invoice.findUnique({
          where: { id: invoiceId },
          include: {
            allocations: { where: { isReversed: false }, orderBy: { createdAt: 'desc' } },
          },
        });
        if (!inv) {
          throw new NotFoundError('Invoice was not found.', 'INVOICE_NOT_FOUND');
        }
        if (inv.status === 'VOIDED' || inv.status === 'DRAFT') {
          throw new ConflictError(
            `Cannot apply credit note to ${inv.status.toLowerCase()} invoice.`,
            undefined,
            'INVOICE_NOT_CREDITABLE'
          );
        }

        const adjustedBefore = inv.grossTotalPaisa - inv.creditNotesTotalPaisa;
        if (amountBig > adjustedBefore) {
          throw new ValidationError(
            `Credit note amount (${amountBig}) exceeds remaining collectible invoice amount (${adjustedBefore}).`,
            undefined,
            'CREDIT_NOTE_EXCEEDS_COLLECTIBLE'
          );
        }

        const adjustedAfter = adjustedBefore - amountBig;
        const excessPaisa =
          inv.paidAmountPaisa > adjustedAfter ? inv.paidAmountPaisa - adjustedAfter : 0n;

        if (excessPaisa > 0n && !input.excessResolution) {
          throw new ValidationError(
            `Credit note creates an overpayment of ${excessPaisa} paisa against settled invoice funds. Specify excessResolution ('CUSTOMER_ADVANCE' or 'REFUND').`,
            { excessOverpaymentPaisa: serializePaisaDTO(excessPaisa) },
            'OVERPAYMENT_RESOLUTION_REQUIRED'
          );
        }

        const issueYear = Number(issuedDate.slice(0, 4));
        const cnNumber = await generateNextDocumentNumber(tx, 'CREDIT_NOTE', issueYear);

        const creditNote = await tx.creditNote.create({
          data: {
            creditNoteNumber: cnNumber,
            invoiceId: inv.id,
            tenantId: inv.tenantId,
            amountPaisa: amountBig,
            targetPurpose: input.targetPurpose ?? null,
            reason: input.reason.trim(),
            issuedAt: isoDateToUtcDate(issuedDate),
            issuedById: actor.userId,
            issuedByName: actor.name,
          },
        });

        let newPaidAmount = inv.paidAmountPaisa;
        let refundRecord = null;

        if (excessPaisa > 0n) {
          newPaidAmount = inv.paidAmountPaisa - excessPaisa;

          if (input.excessResolution === 'CUSTOMER_ADVANCE') {
            await tx.$queryRaw`
              INSERT INTO "customer_advance_accounts" ("id", "tenantId", "unappliedBalancePaisa", "version", "createdAt", "updatedAt")
              VALUES (gen_random_uuid(), ${inv.tenantId}::uuid, 0, 1, NOW(), NOW())
              ON CONFLICT ("tenantId") DO NOTHING
            `;
            await tx.$queryRaw`
              SELECT id FROM "customer_advance_accounts" WHERE "tenantId" = ${inv.tenantId}::uuid FOR UPDATE
            `;
            const advAccount = await tx.customerAdvanceAccount.findUniqueOrThrow({
              where: { tenantId: inv.tenantId },
            });
            const newAdvBalance = advAccount.unappliedBalancePaisa + excessPaisa;
            await tx.customerAdvanceAccount.update({
              where: { id: advAccount.id },
              data: { unappliedBalancePaisa: newAdvBalance, version: { increment: 1 } },
            });
            await tx.customerAdvanceEntry.create({
              data: {
                advanceAccountId: advAccount.id,
                tenantId: inv.tenantId,
                entryType: 'DEPOSIT',
                invoiceId: inv.id,
                amountPaisa: excessPaisa,
                balanceAfterPaisa: newAdvBalance,
                description: `Overpayment credit from credit note ${cnNumber} on ${inv.invoiceNumber}`,
                entryDate: isoDateToUtcDate(issuedDate),
              },
            });
          } else if (input.excessResolution === 'REFUND') {
            if (!input.refundAccountId) {
              throw new ValidationError(
                'refundAccountId is required when excessResolution is REFUND.'
              );
            }
            await tx.$queryRaw`
              SELECT id FROM "payment_accounts" WHERE id = ${input.refundAccountId}::uuid FOR UPDATE
            `;
            const refundAccount = await tx.paymentAccount.findUnique({
              where: { id: input.refundAccountId },
            });
            if (!refundAccount || !refundAccount.isActive) {
              throw new ValidationError(
                'Selected refund account does not exist or is inactive.',
                undefined,
                'INVALID_REFUND_ACCOUNT'
              );
            }
            if (refundAccount.balancePaisa < excessPaisa) {
              throw new ConflictError(
                `Insufficient balance in '${refundAccount.name}' to refund excess overpayment.`,
                undefined,
                'INSUFFICIENT_ACCOUNT_BALANCE'
              );
            }

            const refNumber = await generateNextDocumentNumber(tx, 'REFUND', issueYear);
            refundRecord = await tx.refundRecord.create({
              data: {
                refundNumber: refNumber,
                tenantId: inv.tenantId,
                accountId: refundAccount.id,
                refundType: 'INVOICE_REFUND',
                status: 'DISBURSED',
                invoiceId: inv.id,
                amountPaisa: excessPaisa,
                reason: `Credit note ${cnNumber} overpayment refund: ${input.reason.trim()}`,
                refundDate: isoDateToUtcDate(issuedDate),
                actorId: actor.userId,
                actorName: actor.name,
                approvedById: actor.userId,
                approvedByName: actor.name,
                approvedAt: new Date(),
              },
            });

            const newAccountBalance = refundAccount.balancePaisa - excessPaisa;
            await tx.paymentAccount.update({
              where: { id: refundAccount.id },
              data: { balancePaisa: newAccountBalance, version: { increment: 1 } },
            });
            await tx.accountLedgerEntry.create({
              data: {
                accountId: refundAccount.id,
                entryType: 'CREDIT',
                amountPaisa: excessPaisa,
                balanceAfterPaisa: newAccountBalance,
                referenceType: 'REFUND',
                referenceId: refundRecord.id,
                description: `Overpayment refund ${refNumber} from credit note ${cnNumber}`,
                postedAt: isoDateToUtcDate(issuedDate),
                actorId: actor.userId,
                actorName: actor.name,
              },
            });
          }
        }

        const newCreditTotal = inv.creditNotesTotalPaisa + amountBig;
        const newOutstanding =
          adjustedAfter > newPaidAmount ? adjustedAfter - newPaidAmount : 0n;
        const nextStatus: InvoiceStatus =
          newOutstanding === 0n
            ? 'PAID'
            : newPaidAmount > 0n
              ? 'PARTIALLY_PAID'
              : inv.status;

        const updatedInv = await tx.invoice.update({
          where: { id: inv.id },
          data: {
            creditNotesTotalPaisa: newCreditTotal,
            paidAmountPaisa: newPaidAmount,
            outstandingPaisa: newOutstanding,
            status: nextStatus,
            version: { increment: 1 },
          },
          include: {
            tenant: { select: { id: true, name: true, slug: true, contractPlanCode: true } },
            createdBy: { select: { id: true, name: true } },
          },
        });

        await tx.invoiceAdjustmentHistory.create({
          data: {
            invoiceId: inv.id,
            tenantId: inv.tenantId,
            adjustmentType: 'CREDIT_NOTE',
            previousOutstandingPaisa: inv.outstandingPaisa,
            newOutstandingPaisa: newOutstanding,
            amountPaisa: amountBig,
            reason: input.reason.trim(),
            actorId: actor.userId,
            actorName: actor.name,
          },
        });

        await syncSubscriptionAndTenantAfterInvoiceSettlementTx(
          tx,
          actor,
          inv.tenantId,
          updatedInv
        );

        await recordAuditEvent(tx, {
          actorId: actor.userId,
          actorName: actor.name,
          actorRole: actor.roleCode,
          action: 'CREDIT_NOTE_ISSUED',
          entity: 'CreditNote',
          entityId: creditNote.id,
          eventType: 'billing',
          details: {
            creditNoteNumber: cnNumber,
            invoiceId: inv.id,
            invoiceNumber: inv.invoiceNumber,
            amountPaisa: serializePaisaDTO(amountBig),
            excessOverpaymentPaisa: serializePaisaDTO(excessPaisa),
            excessResolution: input.excessResolution ?? null,
          },
          ipAddress: actor.ipAddress,
          correlationId: actor.correlationId,
        });

        return { updatedInv, creditNote, refundRecord };
      });

      return {
        statusCode: 201,
        body: {
          invoice: serializeInvoiceSummaryDto(result.updatedInv),
          creditNote: {
            id: result.creditNote.id,
            creditNoteNumber: result.creditNote.creditNoteNumber,
            amountPaisa: serializePaisaDTO(result.creditNote.amountPaisa),
            reason: result.creditNote.reason,
            issuedAt: utcDateToIsoDate(result.creditNote.issuedAt),
          },
          refund: result.refundRecord
            ? {
                id: result.refundRecord.id,
                refundNumber: result.refundRecord.refundNumber,
                amountPaisa: serializePaisaDTO(result.refundRecord.amountPaisa),
              }
            : null,
        },
      };
    },
  });
}

export async function voidInvoice(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  invoiceId: string,
  reason: string
) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "invoices" WHERE id = ${invoiceId}::uuid FOR UPDATE`;
    const inv = await tx.invoice.findUnique({
      where: { id: invoiceId },
      include: {
        allocations: { where: { isReversed: false } },
        creditNotes: true,
      },
    });
    if (!inv) {
      throw new NotFoundError('Invoice was not found.', 'INVOICE_NOT_FOUND');
    }
    if (inv.status === 'VOIDED') {
      throw new ConflictError('Invoice is already voided.', undefined, 'INVOICE_ALREADY_VOIDED');
    }
    if (inv.paidAmountPaisa > 0n || inv.allocations.length > 0) {
      throw new ConflictError(
        'Cannot void an invoice with active payment or advance settlements. Reverse or refund settlements first.',
        { paidAmountPaisa: serializePaisaDTO(inv.paidAmountPaisa) },
        'INVOICE_HAS_SETTLEMENTS'
      );
    }
    if (inv.creditNotesTotalPaisa > 0n || inv.creditNotes.length > 0) {
      throw new ConflictError(
        'Cannot void an invoice that has issued credit notes.',
        undefined,
        'INVOICE_HAS_CREDIT_NOTES'
      );
    }

    const updated = await tx.invoice.update({
      where: { id: inv.id },
      data: {
        status: 'VOIDED',
        outstandingPaisa: 0n,
        voidedAt: new Date(),
        voidReason: reason.trim(),
        voidedById: actor.userId,
        version: { increment: 1 },
      },
      include: {
        tenant: { select: { id: true, name: true, slug: true, contractPlanCode: true } },
        createdBy: { select: { id: true, name: true } },
      },
    });

    await tx.invoiceAdjustmentHistory.create({
      data: {
        invoiceId: inv.id,
        tenantId: inv.tenantId,
        adjustmentType: 'VOID',
        previousOutstandingPaisa: inv.outstandingPaisa,
        newOutstandingPaisa: 0n,
        amountPaisa: inv.grossTotalPaisa,
        reason: reason.trim(),
        actorId: actor.userId,
        actorName: actor.name,
      },
    });

    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: 'INVOICE_VOIDED',
      entity: 'Invoice',
      entityId: inv.id,
      eventType: 'billing',
      details: {
        invoiceNumber: inv.invoiceNumber,
        tenantId: inv.tenantId,
        previousOutstandingPaisa: serializePaisaDTO(inv.outstandingPaisa),
        reason: reason.trim(),
      },
      ipAddress: actor.ipAddress,
      correlationId: actor.correlationId,
    });

    return serializeInvoiceSummaryDto(updated);
  });
}

export async function applyAdvanceToInvoice(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  invoiceId: string,
  input: {
    tenantId: string;
    amountPaisa?: number;
    entryDate?: string;
    idempotencyKey?: string;
  }
) {
  return runWithIdempotency({
    prisma,
    idempotencyKey: input.idempotencyKey,
    scope: 'APPLY_ADVANCE_TO_INVOICE',
    actorId: actor.userId,
    requestPayload: { invoiceId, ...input },
    execute: async () => {
      const entryDate = input.entryDate ?? todayIsoKarachi();

      const outcome = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`
          SELECT id FROM "customer_advance_accounts" WHERE "tenantId" = ${input.tenantId}::uuid FOR UPDATE
        `;
        await tx.$queryRaw`
          SELECT id FROM "invoices" WHERE id = ${invoiceId}::uuid FOR UPDATE
        `;

        const inv = await tx.invoice.findUnique({
          where: { id: invoiceId },
          include: {
            lines: true,
            creditNotes: true,
          },
        });
        if (!inv) {
          throw new NotFoundError('Target invoice was not found.', 'INVOICE_NOT_FOUND');
        }
        if (inv.tenantId !== input.tenantId) {
          throw new ConflictError(
            'Cross-tenant advance application is prohibited.',
            undefined,
            'CROSS_TENANT_FORBIDDEN'
          );
        }
        if (inv.status === 'VOIDED' || inv.status === 'DRAFT') {
          throw new ConflictError(`Cannot apply advance to invoice in status '${inv.status}'.`);
        }
        if (inv.outstandingPaisa <= 0n) {
          throw new ConflictError('Invoice is already fully settled.');
        }

        const advAccount = await tx.customerAdvanceAccount.findUnique({
          where: { tenantId: input.tenantId },
        });
        if (!advAccount || advAccount.unappliedBalancePaisa <= 0n) {
          throw new ConflictError(
            'Tenant has zero unapplied customer advance balance.',
            undefined,
            'INSUFFICIENT_ADVANCE_BALANCE'
          );
        }

        const maxApplicable =
          advAccount.unappliedBalancePaisa < inv.outstandingPaisa
            ? advAccount.unappliedBalancePaisa
            : inv.outstandingPaisa;

        const applyBig =
          input.amountPaisa !== undefined
            ? toPaisaBigInt(input.amountPaisa, 'amountPaisa')
            : maxApplicable;

        if (applyBig <= 0n) {
          throw new ValidationError('Advance application amount must be strictly positive.');
        }
        if (applyBig > advAccount.unappliedBalancePaisa) {
          throw new ConflictError(
            `Requested advance (${applyBig}) exceeds available Khata advance balance (${advAccount.unappliedBalancePaisa}).`,
            undefined,
            'INSUFFICIENT_ADVANCE_BALANCE'
          );
        }
        if (applyBig > inv.outstandingPaisa) {
          throw new ValidationError(
            `Requested advance (${applyBig}) exceeds invoice outstanding (${inv.outstandingPaisa}).`
          );
        }

        const breakdown = computeSetupFirstBreakdown({
          invoiceLines: inv.lines,
          creditNotes: inv.creditNotes,
          isTaxInclusive: inv.isTaxInclusive,
          setupFeeSettledPaisa: inv.setupFeeSettledPaisa,
          subscriptionSettledPaisa: inv.subscriptionSettledPaisa,
          outstandingPaisa: inv.outstandingPaisa,
          allocationAmountPaisa: applyBig,
        });

        const newAdvBalance = advAccount.unappliedBalancePaisa - applyBig;
        await tx.customerAdvanceAccount.update({
          where: { id: advAccount.id },
          data: { unappliedBalancePaisa: newAdvBalance, version: { increment: 1 } },
        });

        // Customer advance consumption NEVER creates a bank AccountLedgerEntry because cash was received at deposit time.
        const advEntry = await tx.customerAdvanceEntry.create({
          data: {
            advanceAccountId: advAccount.id,
            tenantId: inv.tenantId,
            entryType: 'CONSUMPTION',
            invoiceId: inv.id,
            amountPaisa: applyBig,
            balanceAfterPaisa: newAdvBalance,
            description: `Applied customer advance to invoice ${inv.invoiceNumber}`,
            entryDate: isoDateToUtcDate(entryDate),
          },
        });

        const allocation = await tx.invoiceAllocation.create({
          data: {
            invoiceId: inv.id,
            advanceEntryId: advEntry.id,
            tenantId: inv.tenantId,
            sourceType: 'CUSTOMER_ADVANCE',
            amountPaisa: applyBig,
            setupFeePaisa: breakdown.setupFeePaisa,
            subscriptionPaisa: breakdown.subscriptionPaisa,
            extraBranchPaisa: 0n,
            setupFeeNetPaisa: breakdown.setupFeeNetPaisa,
            subscriptionNetPaisa: breakdown.subscriptionNetPaisa,
            setupTaxPaisa: breakdown.setupTaxPaisa,
            subscriptionTaxPaisa: breakdown.subscriptionTaxPaisa,
            allocatedAt: isoDateToUtcDate(entryDate),
          },
        });

        const newPaid = inv.paidAmountPaisa + applyBig;
        const newOutstanding = inv.outstandingPaisa - applyBig;
        const newStatus: InvoiceStatus = newOutstanding === 0n ? 'PAID' : 'PARTIALLY_PAID';

        const updatedInv = await tx.invoice.update({
          where: { id: inv.id },
          data: {
            paidAmountPaisa: newPaid,
            setupFeeSettledPaisa: inv.setupFeeSettledPaisa + breakdown.setupFeePaisa,
            subscriptionSettledPaisa: inv.subscriptionSettledPaisa + breakdown.subscriptionPaisa,
            outstandingPaisa: newOutstanding,
            status: newStatus,
            version: { increment: 1 },
          },
          include: {
            tenant: { select: { id: true, name: true, slug: true, contractPlanCode: true } },
            createdBy: { select: { id: true, name: true } },
          },
        });

        await syncSubscriptionAndTenantAfterInvoiceSettlementTx(
          tx,
          actor,
          inv.tenantId,
          updatedInv
        );

        await recordAuditEvent(tx, {
          actorId: actor.userId,
          actorName: actor.name,
          actorRole: actor.roleCode,
          action: 'ADVANCE_APPLIED_TO_INVOICE',
          entity: 'Invoice',
          entityId: inv.id,
          eventType: 'billing',
          details: {
            invoiceNumber: inv.invoiceNumber,
            tenantId: inv.tenantId,
            appliedPaisa: serializePaisaDTO(applyBig),
            remainingAdvancePaisa: serializePaisaDTO(newAdvBalance),
            newOutstandingPaisa: serializePaisaDTO(newOutstanding),
          },
          ipAddress: actor.ipAddress,
          correlationId: actor.correlationId,
        });

        return { updatedInv, advEntry, allocation, newAdvBalance };
      });

      return {
        statusCode: 200,
        body: {
          invoice: serializeInvoiceSummaryDto(outcome.updatedInv),
          allocationId: outcome.allocation.id,
          advanceEntryId: outcome.advEntry.id,
          remainingAdvanceBalancePaisa: serializePaisaDTO(outcome.newAdvBalance),
        },
      };
    },
  });
}

export async function getReceivablesSummary(
  prisma: PrismaClient,
  params: { asOfDate?: string; tenantId?: string }
) {
  const asOfDate = params.asOfDate ?? todayIsoKarachi();
  const openInvoices = await prisma.invoice.findMany({
    where: {
      ...(params.tenantId ? { tenantId: params.tenantId } : {}),
      status: { notIn: ['VOIDED', 'DRAFT', 'PAID'] },
      outstandingPaisa: { gt: 0n },
    },
    include: {
      tenant: { select: { id: true, name: true, slug: true, contractPlanCode: true } },
    },
    orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }],
  });

  const buckets = {
    currentPaisa: 0n,
    days1To30Paisa: 0n,
    days31To60Paisa: 0n,
    days61To90Paisa: 0n,
    days90PlusPaisa: 0n,
  };

  let totalOutstandingPaisa = 0n;
  let totalOverduePaisa = 0n;
  const byTenantMap = new Map<
    string,
    {
      tenantId: string;
      tenantName: string;
      tenantSlug: string;
      planCode: string;
      openInvoicesCount: number;
      overdueInvoicesCount: number;
      totalOutstandingPaisa: bigint;
      overduePaisa: bigint;
      oldestDueDate: string;
    }
  >();

  const invoiceRows = openInvoices.map((inv) => {
    const dueIso = utcDateToIsoDate(inv.dueDate);
    const daysPastDue = dueIso < asOfDate ? calculateDaysBetween(dueIso, asOfDate) : 0;
    totalOutstandingPaisa += inv.outstandingPaisa;

    let bucket: 'CURRENT' | '1_30' | '31_60' | '61_90' | '90_PLUS' = 'CURRENT';
    if (daysPastDue <= 0) {
      buckets.currentPaisa += inv.outstandingPaisa;
    } else if (daysPastDue <= 30) {
      bucket = '1_30';
      buckets.days1To30Paisa += inv.outstandingPaisa;
      totalOverduePaisa += inv.outstandingPaisa;
    } else if (daysPastDue <= 60) {
      bucket = '31_60';
      buckets.days31To60Paisa += inv.outstandingPaisa;
      totalOverduePaisa += inv.outstandingPaisa;
    } else if (daysPastDue <= 90) {
      bucket = '61_90';
      buckets.days61To90Paisa += inv.outstandingPaisa;
      totalOverduePaisa += inv.outstandingPaisa;
    } else {
      bucket = '90_PLUS';
      buckets.days90PlusPaisa += inv.outstandingPaisa;
      totalOverduePaisa += inv.outstandingPaisa;
    }

    const existingTenant = byTenantMap.get(inv.tenantId);
    if (existingTenant) {
      existingTenant.openInvoicesCount += 1;
      if (daysPastDue > 0) {
        existingTenant.overdueInvoicesCount += 1;
        existingTenant.overduePaisa += inv.outstandingPaisa;
      }
      existingTenant.totalOutstandingPaisa += inv.outstandingPaisa;
      if (dueIso < existingTenant.oldestDueDate) {
        existingTenant.oldestDueDate = dueIso;
      }
    } else {
      byTenantMap.set(inv.tenantId, {
        tenantId: inv.tenantId,
        tenantName: inv.tenant.name,
        tenantSlug: inv.tenant.slug,
        planCode: inv.tenant.contractPlanCode,
        openInvoicesCount: 1,
        overdueInvoicesCount: daysPastDue > 0 ? 1 : 0,
        totalOutstandingPaisa: inv.outstandingPaisa,
        overduePaisa: daysPastDue > 0 ? inv.outstandingPaisa : 0n,
        oldestDueDate: dueIso,
      });
    }

    return {
      ...serializeInvoiceSummaryDto(inv, asOfDate),
      daysPastDue,
      agingBucket: bucket,
    };
  });

  return {
    asOfDate,
    summary: {
      totalOpenInvoices: openInvoices.length,
      totalClientsWithDues: byTenantMap.size,
      totalOutstandingPaisa: serializePaisaDTO(totalOutstandingPaisa),
      totalOverduePaisa: serializePaisaDTO(totalOverduePaisa),
      currentReceivablesPaisa: serializePaisaDTO(buckets.currentPaisa),
    },
    agingBuckets: {
      currentPaisa: serializePaisaDTO(buckets.currentPaisa),
      days1To30Paisa: serializePaisaDTO(buckets.days1To30Paisa),
      days31To60Paisa: serializePaisaDTO(buckets.days31To60Paisa),
      days61To90Paisa: serializePaisaDTO(buckets.days61To90Paisa),
      days90PlusPaisa: serializePaisaDTO(buckets.days90PlusPaisa),
    },
    byClient: [...byTenantMap.values()].map((c) => ({
      ...c,
      totalOutstandingPaisa: serializePaisaDTO(c.totalOutstandingPaisa),
      overduePaisa: serializePaisaDTO(c.overduePaisa),
    })),
    openInvoices: invoiceRows,
  };
}
