import { Prisma, RefundStatus, RefundType, type PrismaClient } from '@prisma/client';
import { isoDateToUtcDate, todayIsoKarachi, utcDateToIsoDate } from '../../lib/dates.js';
import { serializePaisaDTO, toPaisaBigInt } from '../../lib/money.js';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../lib/errors.js';
import type { AuthenticatedActorContext } from '../../types/express.js';
import { recordAuditEvent, type PrismaTx } from '../audit/audit.service.js';
import { runWithIdempotency } from '../integration/outbox.service.js';
import { generateNextDocumentNumber } from '../billing/sequence.helper.js';

export interface RefundInput {
  refundType: RefundType;
  tenantId?: string;
  accountId: string;
  paymentId?: string;
  invoiceId?: string;
  amountPaisa: number;
  reason: string;
  refundDate?: string;
  idempotencyKey?: string;
}

export function serializeRefundDto(r: {
  id: string;
  publicId: number;
  refundNumber: string;
  tenantId: string;
  accountId: string;
  refundType: RefundType;
  status: RefundStatus;
  paymentId: string | null;
  invoiceId: string | null;
  amountPaisa: bigint;
  reason: string;
  refundDate: Date;
  actorId: string | null;
  actorName: string;
  approvedById: string | null;
  approvedByName: string | null;
  approvedAt: Date | null;
  rejectedReason: string | null;
  rejectedAt: Date | null;
  createdAt: Date;
  tenant?: { id: string; name: string; slug: string } | null;
  account?: { id: string; name: string } | null;
}) {
  return {
    id: r.id,
    publicId: r.publicId,
    refundNumber: r.refundNumber,
    tenantId: r.tenantId,
    tenantName: r.tenant?.name ?? null,
    accountId: r.accountId,
    accountName: r.account?.name ?? null,
    refundType: r.refundType,
    status: r.status,
    paymentId: r.paymentId,
    invoiceId: r.invoiceId,
    amountPaisa: serializePaisaDTO(r.amountPaisa, 'amountPaisa'),
    reason: r.reason,
    refundDate: utcDateToIsoDate(r.refundDate),
    actorId: r.actorId,
    actorName: r.actorName,
    approvedById: r.approvedById,
    approvedByName: r.approvedByName,
    approvedAt: r.approvedAt?.toISOString() ?? null,
    rejectedReason: r.rejectedReason,
    rejectedAt: r.rejectedAt?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
  };
}

export async function listRefunds(
  prisma: PrismaClient,
  query: { page: number; pageSize: number; tenantId?: string; status?: RefundStatus; refundType?: RefundType }
) {
  const where: Prisma.RefundRecordWhereInput = {};
  if (query.tenantId) where.tenantId = query.tenantId;
  if (query.status) where.status = query.status;
  if (query.refundType) where.refundType = query.refundType;

  const skip = (query.page - 1) * query.pageSize;
  const [total, items] = await prisma.$transaction([
    prisma.refundRecord.count({ where }),
    prisma.refundRecord.findMany({
      where,
      skip,
      take: query.pageSize,
      orderBy: { createdAt: 'desc' },
      include: {
        tenant: { select: { id: true, name: true, slug: true } },
        account: { select: { id: true, name: true } },
      },
    }),
  ]);

  return {
    items: items.map(serializeRefundDto),
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    },
  };
}

export async function previewRefund(
  prisma: PrismaClient,
  input: Omit<RefundInput, 'reason'> & { reason?: string }
) {
  const amountBig = toPaisaBigInt(input.amountPaisa, 'amountPaisa');
  if (amountBig <= 0n) {
    throw new ValidationError('Refund amount must be strictly positive.');
  }

  const account = await prisma.paymentAccount.findUnique({ where: { id: input.accountId } });
  if (!account || !account.isActive) {
    throw new NotFoundError('Active refund payment account was not found.', 'ACCOUNT_NOT_FOUND');
  }

  let resolvedTenantId = input.tenantId;
  let maxEligiblePaisa = 0n;

  if (input.refundType === 'PAYMENT_REFUND') {
    if (!input.paymentId) {
      throw new ValidationError('paymentId is required for PAYMENT_REFUND.');
    }
    const payment = await prisma.payment.findUnique({ where: { id: input.paymentId } });
    if (!payment) {
      throw new NotFoundError('Source payment was not found.', 'PAYMENT_NOT_FOUND');
    }
    if (payment.status !== 'CLEARED' && payment.status !== 'PARTIALLY_REFUNDED') {
      throw new ConflictError(
        `Payment in status '${payment.status}' is not eligible for refund.`,
        undefined,
        'PAYMENT_NOT_REFUNDABLE'
      );
    }
    resolvedTenantId = resolvedTenantId ?? payment.tenantId;
    if (resolvedTenantId !== payment.tenantId) {
      throw new ConflictError('Cross-tenant refund mismatch.', undefined, 'CROSS_TENANT_FORBIDDEN');
    }
    maxEligiblePaisa = payment.amountPaisa - payment.refundedAmountPaisa;
  } else if (input.refundType === 'INVOICE_REFUND') {
    if (!input.invoiceId) {
      throw new ValidationError('invoiceId is required for INVOICE_REFUND.');
    }
    const inv = await prisma.invoice.findUnique({ where: { id: input.invoiceId } });
    if (!inv) {
      throw new NotFoundError('Target invoice was not found.', 'INVOICE_NOT_FOUND');
    }
    if (inv.status === 'VOIDED') {
      throw new ConflictError('Cannot refund a voided invoice.', undefined, 'INVOICE_VOIDED');
    }
    if (inv.paidAmountPaisa <= 0n) {
      throw new ConflictError(
        'Cannot issue cash refund against an invoice with zero cash settlements.',
        undefined,
        'NO_CASH_PAID_ON_INVOICE'
      );
    }
    resolvedTenantId = resolvedTenantId ?? inv.tenantId;
    if (resolvedTenantId !== inv.tenantId) {
      throw new ConflictError('Cross-tenant refund mismatch.', undefined, 'CROSS_TENANT_FORBIDDEN');
    }
    maxEligiblePaisa = inv.paidAmountPaisa;
  } else {
    if (!resolvedTenantId) {
      throw new ValidationError('tenantId is required for ADVANCE_REFUND.');
    }
    const adv = await prisma.customerAdvanceAccount.findUnique({
      where: { tenantId: resolvedTenantId },
    });
    maxEligiblePaisa = adv?.unappliedBalancePaisa ?? 0n;
  }

  return {
    tenantId: resolvedTenantId,
    refundType: input.refundType,
    accountId: account.id,
    accountName: account.name,
    accountBalanceAfterPaisa: serializePaisaDTO(account.balancePaisa - amountBig),
    hasSufficientAccountFunds: account.balancePaisa >= amountBig,
    maxEligibleRefundPaisa: serializePaisaDTO(maxEligiblePaisa),
    isAmountWithinEligibleLimit: amountBig <= maxEligiblePaisa,
    requestedAmountPaisa: serializePaisaDTO(amountBig),
  };
}

async function applyDisbursedRefundEffectsTx(
  tx: PrismaTx,
  actor: AuthenticatedActorContext,
  refundRecord: {
    id: string;
    refundNumber: string;
    tenantId: string;
    accountId: string;
    refundType: RefundType;
    paymentId: string | null;
    invoiceId: string | null;
    amountPaisa: bigint;
    reason: string;
    refundDate: Date;
  }
) {
  const amountBig = refundRecord.amountPaisa;
  const refundDateIso = utcDateToIsoDate(refundRecord.refundDate);

  await tx.$queryRaw`
    SELECT id FROM "payment_accounts" WHERE id = ${refundRecord.accountId}::uuid FOR UPDATE
  `;
  const account = await tx.paymentAccount.findUnique({
    where: { id: refundRecord.accountId },
  });
  if (!account || !account.isActive) {
    throw new ConflictError(
      'Refund source payment account does not exist or is inactive.',
      undefined,
      'INVALID_REFUND_ACCOUNT'
    );
  }
  if (account.balancePaisa < amountBig) {
    throw new ConflictError(
      `Insufficient funds in account '${account.name}' for refund disbursement.`,
      undefined,
      'INSUFFICIENT_ACCOUNT_BALANCE'
    );
  }

  const newAccountBalance = account.balancePaisa - amountBig;
  await tx.paymentAccount.update({
    where: { id: account.id },
    data: { balancePaisa: newAccountBalance, version: { increment: 1 } },
  });

  await tx.accountLedgerEntry.create({
    data: {
      accountId: account.id,
      entryType: 'CREDIT',
      amountPaisa: amountBig,
      balanceAfterPaisa: newAccountBalance,
      referenceType: 'REFUND',
      referenceId: refundRecord.id,
      description: `Refund ${refundRecord.refundNumber}: ${refundRecord.reason}`,
      postedAt: refundRecord.refundDate,
      actorId: actor.userId,
      actorName: actor.name,
    },
  });

  if (refundRecord.refundType === 'INVOICE_REFUND') {
    if (!refundRecord.invoiceId) {
      throw new ValidationError('invoiceId is required for INVOICE_REFUND.');
    }
    await tx.$queryRaw`
      SELECT id FROM "invoices" WHERE id = ${refundRecord.invoiceId}::uuid FOR UPDATE
    `;
    const inv = await tx.invoice.findUnique({
      where: { id: refundRecord.invoiceId },
      include: {
        allocations: {
          where: { isReversed: false, sourceType: 'CLEARED_PAYMENT' },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    if (!inv || inv.tenantId !== refundRecord.tenantId) {
      throw new NotFoundError('Target invoice was not found for tenant.', 'INVOICE_NOT_FOUND');
    }
    if (inv.status === 'VOIDED') {
      throw new ConflictError('Cannot refund a voided invoice.');
    }

    const activeCashPaid = inv.allocations.reduce(
      (s, a) => s + (a.amountPaisa - a.unwoundAmountPaisa),
      0n
    );
    if (inv.paidAmountPaisa <= 0n || activeCashPaid < amountBig) {
      throw new ConflictError(
        `Invoice has insufficient cash payments (${activeCashPaid} paisa) for refund (${amountBig} paisa). Non-cash credit notes cannot be refunded in cash.`,
        undefined,
        'INSUFFICIENT_CASH_SETTLEMENT'
      );
    }

    let toUnwind = amountBig;
    let unwoundSetup = 0n;
    let unwoundSub = 0n;

    for (const alloc of inv.allocations) {
      if (toUnwind <= 0n) break;
      const netAlloc = alloc.amountPaisa - alloc.unwoundAmountPaisa;
      if (netAlloc <= 0n) continue;
      const slice = toUnwind < netAlloc ? toUnwind : netAlloc;
      const newUnwound = alloc.unwoundAmountPaisa + slice;
      const fullyUnwound = newUnwound >= alloc.amountPaisa;

      await tx.invoiceAllocation.update({
        where: { id: alloc.id },
        data: {
          unwoundAmountPaisa: newUnwound,
          isReversed: fullyUnwound,
          reversedAt: fullyUnwound ? new Date() : null,
          reversedReason: `Unwound by refund ${refundRecord.refundNumber}`,
        },
      });

      const subRem =
        alloc.subscriptionPaisa < slice ? alloc.subscriptionPaisa : slice;
      const setupRem = slice - subRem;
      unwoundSub += subRem;
      unwoundSetup += setupRem;
      toUnwind -= slice;

      if (alloc.paymentId) {
        await tx.$queryRaw`SELECT id FROM "payments" WHERE id = ${alloc.paymentId}::uuid FOR UPDATE`;
        const p = await tx.payment.findUniqueOrThrow({ where: { id: alloc.paymentId } });
        const newRef = p.refundedAmountPaisa + slice;
        if (newRef > p.amountPaisa) {
          throw new ConflictError('Refund exceeds backing payment amount.');
        }
        await tx.payment.update({
          where: { id: p.id },
          data: {
            refundedAmountPaisa: newRef,
            status: newRef === p.amountPaisa ? 'REFUNDED' : 'PARTIALLY_REFUNDED',
            version: { increment: 1 },
          },
        });
      }
    }

    const newPaid = inv.paidAmountPaisa - amountBig;
    const adjustedCollectible = inv.grossTotalPaisa - inv.creditNotesTotalPaisa;
    const newOutstanding = adjustedCollectible > newPaid ? adjustedCollectible - newPaid : 0n;
    const isOverdue = utcDateToIsoDate(inv.dueDate) < refundDateIso;
    const nextStatus =
      newOutstanding === 0n
        ? 'PAID'
        : isOverdue
          ? 'OVERDUE'
          : newPaid > 0n
            ? 'PARTIALLY_PAID'
            : 'ISSUED';

    await tx.invoice.update({
      where: { id: inv.id },
      data: {
        paidAmountPaisa: newPaid,
        setupFeeSettledPaisa:
          inv.setupFeeSettledPaisa > unwoundSetup ? inv.setupFeeSettledPaisa - unwoundSetup : 0n,
        subscriptionSettledPaisa:
          inv.subscriptionSettledPaisa > unwoundSub
            ? inv.subscriptionSettledPaisa - unwoundSub
            : 0n,
        outstandingPaisa: newOutstanding,
        status: nextStatus,
        version: { increment: 1 },
      },
    });
  } else if (refundRecord.refundType === 'PAYMENT_REFUND') {
    if (!refundRecord.paymentId) {
      throw new ValidationError('paymentId is required for PAYMENT_REFUND.');
    }
    await tx.$queryRaw`SELECT id FROM "payments" WHERE id = ${refundRecord.paymentId}::uuid FOR UPDATE`;
    const payment = await tx.payment.findUnique({
      where: { id: refundRecord.paymentId },
      include: {
        allocations: { where: { isReversed: false }, orderBy: { createdAt: 'desc' } },
      },
    });
    if (!payment || payment.tenantId !== refundRecord.tenantId) {
      throw new NotFoundError('Payment was not found for tenant.', 'PAYMENT_NOT_FOUND');
    }
    if (payment.status !== 'CLEARED' && payment.status !== 'PARTIALLY_REFUNDED') {
      throw new ConflictError(
        `Payment in status '${payment.status}' cannot be refunded.`,
        undefined,
        'PAYMENT_NOT_REFUNDABLE'
      );
    }

    const remainingRefundable = payment.amountPaisa - payment.refundedAmountPaisa;
    if (amountBig > remainingRefundable) {
      throw new ConflictError(
        `Refund amount (${amountBig}) exceeds remaining refundable balance (${remainingRefundable}).`,
        undefined,
        'REFUND_EXCEEDS_PAYMENT'
      );
    }

    let toUnwind = amountBig;

    // 1. First unwind unapplied customer advance deposited by this payment (capped by current unapplied balance).
    const depositEntries = await tx.customerAdvanceEntry.findMany({
      where: { paymentId: payment.id, entryType: 'DEPOSIT' },
    });
    const depositedTotal = depositEntries.reduce((s, d) => s + d.amountPaisa, 0n);

    if (depositedTotal > 0n) {
      await tx.$queryRaw`
        SELECT id FROM "customer_advance_accounts" WHERE "tenantId" = ${refundRecord.tenantId}::uuid FOR UPDATE
      `;
      const advAcc = await tx.customerAdvanceAccount.findUnique({
        where: { tenantId: refundRecord.tenantId },
      });
      if (advAcc && advAcc.unappliedBalancePaisa > 0n) {
        const alreadyAdvRefunded = await tx.customerAdvanceEntry.findMany({
          where: { paymentId: payment.id, entryType: 'REFUND' },
        });
        const prevAdvOut = alreadyAdvRefunded.reduce((s, e) => s + e.amountPaisa, 0n);
        const remAdvDeposit =
          depositedTotal > prevAdvOut ? depositedTotal - prevAdvOut : 0n;
        const maxAdvUnwind =
          remAdvDeposit < advAcc.unappliedBalancePaisa
            ? remAdvDeposit
            : advAcc.unappliedBalancePaisa;
        const advSlice = toUnwind < maxAdvUnwind ? toUnwind : maxAdvUnwind;

        if (advSlice > 0n) {
          const newAdvBalance = advAcc.unappliedBalancePaisa - advSlice;
          await tx.customerAdvanceAccount.update({
            where: { id: advAcc.id },
            data: { unappliedBalancePaisa: newAdvBalance, version: { increment: 1 } },
          });
          await tx.customerAdvanceEntry.create({
            data: {
              advanceAccountId: advAcc.id,
              tenantId: refundRecord.tenantId,
              entryType: 'REFUND',
              paymentId: payment.id,
              refundId: refundRecord.id,
              amountPaisa: advSlice,
              balanceAfterPaisa: newAdvBalance,
              description: `Advance portion refunded via ${refundRecord.refundNumber}`,
              entryDate: refundRecord.refundDate,
            },
          });
          toUnwind -= advSlice;
        }
      }
    }

    // 2. Unwind remaining refund amount across active invoice allocations for this payment.
    for (const alloc of payment.allocations) {
      if (toUnwind <= 0n) break;
      const netAlloc = alloc.amountPaisa - alloc.unwoundAmountPaisa;
      if (netAlloc <= 0n) continue;
      const slice = toUnwind < netAlloc ? toUnwind : netAlloc;

      await tx.$queryRaw`SELECT id FROM "invoices" WHERE id = ${alloc.invoiceId}::uuid FOR UPDATE`;
      const inv = await tx.invoice.findUniqueOrThrow({ where: { id: alloc.invoiceId } });

      const newUnwound = alloc.unwoundAmountPaisa + slice;
      const fullyUnwound = newUnwound >= alloc.amountPaisa;
      await tx.invoiceAllocation.update({
        where: { id: alloc.id },
        data: {
          unwoundAmountPaisa: newUnwound,
          isReversed: fullyUnwound,
          reversedAt: fullyUnwound ? new Date() : null,
          reversedReason: `Unwound by payment refund ${refundRecord.refundNumber}`,
        },
      });

      const subUnwind = alloc.subscriptionPaisa < slice ? alloc.subscriptionPaisa : slice;
      const setupUnwind = slice - subUnwind;
      const newPaid = inv.paidAmountPaisa > slice ? inv.paidAmountPaisa - slice : 0n;
      const newOutstanding = inv.outstandingPaisa + slice;
      const isOverdue = utcDateToIsoDate(inv.dueDate) < refundDateIso;
      const nextStatus = isOverdue ? 'OVERDUE' : newPaid > 0n ? 'PARTIALLY_PAID' : 'ISSUED';

      await tx.invoice.update({
        where: { id: inv.id },
        data: {
          paidAmountPaisa: newPaid,
          setupFeeSettledPaisa:
            inv.setupFeeSettledPaisa > setupUnwind
              ? inv.setupFeeSettledPaisa - setupUnwind
              : 0n,
          subscriptionSettledPaisa:
            inv.subscriptionSettledPaisa > subUnwind
              ? inv.subscriptionSettledPaisa - subUnwind
              : 0n,
          outstandingPaisa: newOutstanding,
          status: nextStatus,
          version: { increment: 1 },
        },
      });
      toUnwind -= slice;
    }

    if (toUnwind > 0n) {
      throw new ConflictError(
        `Unable to unwind ${toUnwind} paisa of refundable payment allocation (advance may already be consumed on another invoice).`,
        undefined,
        'REFUND_UNWIND_CONFLICT'
      );
    }

    const newRefunded = payment.refundedAmountPaisa + amountBig;
    // IMPORTANT: Keep status as REFUNDED / PARTIALLY_REFUNDED — NEVER REVERSED (prevents clientLedger double-debit).
    await tx.payment.update({
      where: { id: payment.id },
      data: {
        refundedAmountPaisa: newRefunded,
        status: newRefunded === payment.amountPaisa ? 'REFUNDED' : 'PARTIALLY_REFUNDED',
        version: { increment: 1 },
      },
    });
  } else if (refundRecord.refundType === 'ADVANCE_REFUND') {
    await tx.$queryRaw`
      SELECT id FROM "customer_advance_accounts" WHERE "tenantId" = ${refundRecord.tenantId}::uuid FOR UPDATE
    `;
    const advAcc = await tx.customerAdvanceAccount.findUnique({
      where: { tenantId: refundRecord.tenantId },
    });
    if (!advAcc || advAcc.unappliedBalancePaisa < amountBig) {
      throw new ConflictError(
        `Insufficient unapplied customer advance balance (${advAcc?.unappliedBalancePaisa ?? 0n}) for advance refund (${amountBig}).`,
        undefined,
        'INSUFFICIENT_ADVANCE_BALANCE'
      );
    }

    const newAdvBal = advAcc.unappliedBalancePaisa - amountBig;
    await tx.customerAdvanceAccount.update({
      where: { id: advAcc.id },
      data: { unappliedBalancePaisa: newAdvBal, version: { increment: 1 } },
    });

    await tx.customerAdvanceEntry.create({
      data: {
        advanceAccountId: advAcc.id,
        tenantId: refundRecord.tenantId,
        entryType: 'REFUND',
        paymentId: refundRecord.paymentId,
        refundId: refundRecord.id,
        amountPaisa: amountBig,
        balanceAfterPaisa: newAdvBal,
        description: `Advance refund ${refundRecord.refundNumber}: ${refundRecord.reason}`,
        entryDate: refundRecord.refundDate,
      },
    });
  }
}

export async function processRefund(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  input: RefundInput
) {
  return runWithIdempotency({
    prisma,
    idempotencyKey: input.idempotencyKey,
    scope: 'REFUND_PROCESS',
    actorId: actor.userId,
    requestPayload: input,
    execute: async () => {
      const amountBig = toPaisaBigInt(input.amountPaisa, 'amountPaisa');
      if (amountBig <= 0n) {
        throw new ValidationError('Refund amount must be strictly positive.');
      }

      const refundDate = input.refundDate ?? todayIsoKarachi();

      const created = await prisma.$transaction(async (tx) => {
        let tenantId = input.tenantId;
        if (!tenantId && input.invoiceId) {
          const inv = await tx.invoice.findUnique({ where: { id: input.invoiceId } });
          tenantId = inv?.tenantId;
        }
        if (!tenantId && input.paymentId) {
          const pay = await tx.payment.findUnique({ where: { id: input.paymentId } });
          tenantId = pay?.tenantId;
        }
        if (!tenantId) {
          throw new ValidationError('Unable to resolve tenantId for refund.');
        }

        const tenant = await tx.tenant.findUnique({ where: { id: tenantId } });
        if (!tenant) {
          throw new NotFoundError('Tenant was not found.', 'TENANT_NOT_FOUND');
        }

        const year = Number(refundDate.slice(0, 4));
        const refundNumber = await generateNextDocumentNumber(tx, 'REFUND', year);

        const rec = await tx.refundRecord.create({
          data: {
            refundNumber,
            tenantId: tenant.id,
            accountId: input.accountId,
            refundType: input.refundType,
            status: 'DISBURSED',
            paymentId: input.paymentId ?? null,
            invoiceId: input.invoiceId ?? null,
            amountPaisa: amountBig,
            reason: input.reason.trim(),
            refundDate: isoDateToUtcDate(refundDate),
            actorId: actor.userId,
            actorName: actor.name,
            approvedById: actor.userId,
            approvedByName: actor.name,
            approvedAt: new Date(),
            idempotencyKey: input.idempotencyKey?.trim() || null,
          },
          include: {
            tenant: { select: { id: true, name: true, slug: true } },
            account: { select: { id: true, name: true } },
          },
        });

        await applyDisbursedRefundEffectsTx(tx, actor, rec);

        await recordAuditEvent(tx, {
          actorId: actor.userId,
          actorName: actor.name,
          actorRole: actor.roleCode,
          action: 'REFUND_DISBURSED',
          entity: 'RefundRecord',
          entityId: rec.id,
          eventType: 'billing',
          details: {
            refundNumber,
            tenantId: rec.tenantId,
            accountId: rec.accountId,
            refundType: rec.refundType,
            amountPaisa: serializePaisaDTO(amountBig),
            paymentId: rec.paymentId,
            invoiceId: rec.invoiceId,
          },
          ipAddress: actor.ipAddress,
          correlationId: actor.correlationId,
        });

        return rec;
      });

      return {
        statusCode: 201,
        body: { refund: serializeRefundDto(created) },
      };
    },
  });
}

export async function requestRefundApproval(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  input: RefundInput
) {
  const preview = await previewRefund(prisma, input);
  if (!preview.hasSufficientAccountFunds) {
    throw new ConflictError('Insufficient funds in selected refund account.', undefined, 'INSUFFICIENT_ACCOUNT_BALANCE');
  }
  if (!preview.isAmountWithinEligibleLimit) {
    throw new ValidationError('Requested refund amount exceeds eligible limit.', undefined, 'REFUND_EXCEEDS_LIMIT');
  }

  const refundDate = input.refundDate ?? todayIsoKarachi();
  const amountBig = toPaisaBigInt(input.amountPaisa, 'amountPaisa');

  return prisma.$transaction(async (tx) => {
    const year = Number(refundDate.slice(0, 4));
    const refundNumber = await generateNextDocumentNumber(tx, 'REFUND', year);
    const created = await tx.refundRecord.create({
      data: {
        refundNumber,
        tenantId: preview.tenantId!,
        accountId: input.accountId,
        refundType: input.refundType,
        status: 'PENDING_APPROVAL',
        paymentId: input.paymentId ?? null,
        invoiceId: input.invoiceId ?? null,
        amountPaisa: amountBig,
        reason: input.reason.trim(),
        refundDate: isoDateToUtcDate(refundDate),
        actorId: actor.userId,
        actorName: actor.name,
      },
      include: {
        tenant: { select: { id: true, name: true, slug: true } },
        account: { select: { id: true, name: true } },
      },
    });

    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: 'REFUND_REQUESTED',
      entity: 'RefundRecord',
      entityId: created.id,
      eventType: 'billing',
      details: {
        refundNumber,
        tenantId: created.tenantId,
        amountPaisa: serializePaisaDTO(amountBig),
      },
      ipAddress: actor.ipAddress,
      correlationId: actor.correlationId,
    });

    return serializeRefundDto(created);
  });
}

export async function approvePendingRefund(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  refundId: string
) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "refund_records" WHERE id = ${refundId}::uuid FOR UPDATE`;
    const rec = await tx.refundRecord.findUnique({ where: { id: refundId } });
    if (!rec) {
      throw new NotFoundError('Refund request was not found.', 'REFUND_NOT_FOUND');
    }
    if (rec.status !== 'PENDING_APPROVAL') {
      throw new ConflictError(`Refund is already in status '${rec.status}'.`);
    }
    if (rec.actorId && rec.actorId === actor.userId && actor.roleCode !== 'SUPER_ADMIN') {
      throw new ForbiddenError(
        'Separation of duties: requester cannot self-approve their own refund request.',
        'SELF_APPROVAL_FORBIDDEN'
      );
    }

    const updated = await tx.refundRecord.update({
      where: { id: rec.id },
      data: {
        status: 'DISBURSED',
        approvedById: actor.userId,
        approvedByName: actor.name,
        approvedAt: new Date(),
      },
      include: {
        tenant: { select: { id: true, name: true, slug: true } },
        account: { select: { id: true, name: true } },
      },
    });

    await applyDisbursedRefundEffectsTx(tx, actor, updated);

    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: 'REFUND_APPROVED_DISBURSED',
      entity: 'RefundRecord',
      entityId: updated.id,
      eventType: 'billing',
      details: {
        refundNumber: updated.refundNumber,
        amountPaisa: serializePaisaDTO(updated.amountPaisa),
      },
      ipAddress: actor.ipAddress,
      correlationId: actor.correlationId,
    });

    return serializeRefundDto(updated);
  });
}

export async function rejectPendingRefund(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  refundId: string,
  reason: string
) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "refund_records" WHERE id = ${refundId}::uuid FOR UPDATE`;
    const rec = await tx.refundRecord.findUnique({ where: { id: refundId } });
    if (!rec) {
      throw new NotFoundError('Refund request was not found.', 'REFUND_NOT_FOUND');
    }
    if (rec.status !== 'PENDING_APPROVAL') {
      throw new ConflictError(`Refund is already in status '${rec.status}'.`);
    }

    const updated = await tx.refundRecord.update({
      where: { id: rec.id },
      data: {
        status: 'REJECTED',
        rejectedReason: reason.trim(),
        rejectedAt: new Date(),
      },
      include: {
        tenant: { select: { id: true, name: true, slug: true } },
        account: { select: { id: true, name: true } },
      },
    });

    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: 'REFUND_REJECTED',
      entity: 'RefundRecord',
      entityId: updated.id,
      eventType: 'billing',
      details: { refundNumber: updated.refundNumber, reason: reason.trim() },
      ipAddress: actor.ipAddress,
      correlationId: actor.correlationId,
    });

    return serializeRefundDto(updated);
  });
}
