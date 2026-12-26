import {
  PaymentMethod,
  PaymentStatus,
  Prisma,
  type PrismaClient,
} from '@prisma/client';
import { isoDateToUtcDate, todayIsoKarachi, utcDateToIsoDate } from '../../lib/dates.js';
import { serializePaisaDTO, toPaisaBigInt } from '../../lib/money.js';
import { ConflictError, NotFoundError, ValidationError } from '../../lib/errors.js';
import type { AuthenticatedActorContext } from '../../types/express.js';
import { recordAuditEvent, type PrismaTx } from '../audit/audit.service.js';
import { runWithIdempotency } from '../integration/outbox.service.js';
import { computeSetupFirstBreakdown } from '../billing/financialMath.js';
import { syncSubscriptionAndTenantAfterInvoiceSettlementTx } from '../billing/invoiceCreation.helper.js';
import { generateNextDocumentNumber } from '../billing/sequence.helper.js';

export interface ListPaymentsQuery {
  page: number;
  pageSize: number;
  search?: string;
  tenantId?: string;
  accountId?: string;
  status?: PaymentStatus;
  method?: PaymentMethod;
  dateFrom?: string;
  dateTo?: string;
}

export function serializePaymentDto(p: {
  id: string;
  publicId: number;
  receiptNumber: string;
  tenantId: string;
  accountId: string;
  amountPaisa: bigint;
  refundedAmountPaisa: bigint;
  paymentDate: Date;
  method: PaymentMethod;
  referenceNumber: string;
  proofId: string | null;
  status: PaymentStatus;
  isAdvanceDeposit: boolean;
  notes: string | null;
  clearedAt: Date | null;
  createdById: string | null;
  createdAt: Date;
  updatedAt: Date;
  tenant?: { id: string; name: string; slug: string } | null;
  account?: { id: string; name: string; accountType: string } | null;
}) {
  return {
    id: p.id,
    publicId: p.publicId,
    receiptNumber: p.receiptNumber,
    tenantId: p.tenantId,
    tenantName: p.tenant?.name ?? null,
    accountId: p.accountId,
    accountName: p.account?.name ?? null,
    accountType: p.account?.accountType ?? null,
    amountPaisa: serializePaisaDTO(p.amountPaisa, 'amountPaisa'),
    refundedAmountPaisa: serializePaisaDTO(p.refundedAmountPaisa, 'refundedAmountPaisa'),
    netRemainingPaisa: serializePaisaDTO(
      p.amountPaisa - p.refundedAmountPaisa,
      'netRemainingPaisa'
    ),
    paymentDate: utcDateToIsoDate(p.paymentDate),
    method: p.method,
    referenceNumber: p.referenceNumber,
    proofId: p.proofId,
    status: p.status,
    isAdvanceDeposit: p.isAdvanceDeposit,
    notes: p.notes,
    clearedAt: p.clearedAt?.toISOString() ?? null,
    createdById: p.createdById,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}

export async function listPayments(prisma: PrismaClient, query: ListPaymentsQuery) {
  const where: Prisma.PaymentWhereInput = {};
  if (query.tenantId) where.tenantId = query.tenantId;
  if (query.accountId) where.accountId = query.accountId;
  if (query.status) where.status = query.status;
  if (query.method) where.method = query.method;
  if (query.dateFrom || query.dateTo) {
    where.paymentDate = {
      ...(query.dateFrom ? { gte: isoDateToUtcDate(query.dateFrom) } : {}),
      ...(query.dateTo ? { lte: isoDateToUtcDate(query.dateTo) } : {}),
    };
  }
  if (query.search) {
    const q = query.search.trim();
    where.OR = [
      { receiptNumber: { contains: q, mode: 'insensitive' } },
      { referenceNumber: { contains: q, mode: 'insensitive' } },
      { tenant: { name: { contains: q, mode: 'insensitive' } } },
    ];
  }

  const skip = (query.page - 1) * query.pageSize;
  const [total, items] = await prisma.$transaction([
    prisma.payment.count({ where }),
    prisma.payment.findMany({
      where,
      skip,
      take: query.pageSize,
      orderBy: [{ paymentDate: 'desc' }, { createdAt: 'desc' }],
      include: {
        tenant: { select: { id: true, name: true, slug: true } },
        account: { select: { id: true, name: true, accountType: true } },
      },
    }),
  ]);

  return {
    items: items.map(serializePaymentDto),
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    },
  };
}

export async function getPaymentDetail(prisma: PrismaClient, paymentId: string) {
  const p = await prisma.payment.findUnique({
    where: { id: paymentId },
    include: {
      tenant: { select: { id: true, name: true, slug: true } },
      account: { select: { id: true, name: true, accountType: true } },
      createdBy: { select: { id: true, name: true, username: true } },
      proof: true,
      allocations: {
        orderBy: { createdAt: 'asc' },
        include: {
          invoice: { select: { id: true, invoiceNumber: true, purpose: true, status: true } },
        },
      },
      advanceEntries: { orderBy: { createdAt: 'asc' } },
      refunds: { orderBy: { createdAt: 'desc' } },
      reversal: true,
    },
  });
  if (!p) {
    throw new NotFoundError('Payment was not found.', 'PAYMENT_NOT_FOUND');
  }

  return {
    ...serializePaymentDto(p),
    createdBy: p.createdBy,
    allocations: p.allocations.map((a) => ({
      id: a.id,
      invoiceId: a.invoiceId,
      invoiceNumber: a.invoice.invoiceNumber,
      invoicePurpose: a.invoice.purpose,
      sourceType: a.sourceType,
      amountPaisa: serializePaisaDTO(a.amountPaisa),
      unwoundAmountPaisa: serializePaisaDTO(a.unwoundAmountPaisa),
      isReversed: a.isReversed,
      setupFeePaisa: serializePaisaDTO(a.setupFeePaisa),
      subscriptionPaisa: serializePaisaDTO(a.subscriptionPaisa),
      allocatedAt: utcDateToIsoDate(a.allocatedAt),
    })),
    advanceEntries: p.advanceEntries.map((ae) => ({
      id: ae.id,
      entryType: ae.entryType,
      amountPaisa: serializePaisaDTO(ae.amountPaisa),
      balanceAfterPaisa: serializePaisaDTO(ae.balanceAfterPaisa),
      description: ae.description,
      entryDate: utcDateToIsoDate(ae.entryDate),
    })),
    refunds: p.refunds.map((r) => ({
      id: r.id,
      refundNumber: r.refundNumber,
      refundType: r.refundType,
      status: r.status,
      amountPaisa: serializePaisaDTO(r.amountPaisa),
      reason: r.reason,
      refundDate: utcDateToIsoDate(r.refundDate),
    })),
    reversal: p.reversal
      ? {
          id: p.reversal.id,
          reversalNumber: p.reversal.reversalNumber,
          amountPaisa: serializePaisaDTO(p.reversal.amountPaisa),
          reason: p.reversal.reason,
          reversedDate: utcDateToIsoDate(p.reversal.reversedDate),
          actorName: p.reversal.actorName,
        }
      : null,
  };
}

export async function applyClearedFundsAndSyncTx(
  tx: PrismaTx,
  actor: AuthenticatedActorContext,
  params: {
    paymentId: string;
    tenantId: string;
    availableAmountPaisa: bigint;
    paymentDate: string;
    receiptNumber: string;
    explicitAllocations?: Array<{ invoiceId: string; amountPaisa: number }>;
    autoAllocateFifo?: boolean;
    depositSurplusToAdvance?: boolean;
  }
) {
  let remaining = params.availableAmountPaisa;
  const allocationsCreated: Array<{ id: string; invoiceId: string; amountPaisa: number }> = [];

  if (params.explicitAllocations && params.explicitAllocations.length > 0) {
    for (const reqAlloc of params.explicitAllocations) {
      const allocBig = toPaisaBigInt(reqAlloc.amountPaisa, 'allocationAmountPaisa');
      if (allocBig <= 0n) {
        throw new ValidationError('Allocation amount must be strictly positive.');
      }
      if (allocBig > remaining) {
        throw new ValidationError(
          `Requested allocation (${allocBig}) exceeds available payment funds (${remaining}).`,
          undefined,
          'ALLOCATION_EXCEEDS_PAYMENT'
        );
      }

      await tx.$queryRaw`SELECT id FROM "invoices" WHERE id = ${reqAlloc.invoiceId}::uuid FOR UPDATE`;
      const inv = await tx.invoice.findUnique({
        where: { id: reqAlloc.invoiceId },
        include: { lines: true, creditNotes: true },
      });
      if (!inv) {
        throw new NotFoundError(`Invoice '${reqAlloc.invoiceId}' was not found.`, 'INVOICE_NOT_FOUND');
      }
      if (inv.tenantId !== params.tenantId) {
        throw new ConflictError(
          'Cross-tenant payment allocation is strictly prohibited.',
          undefined,
          'CROSS_TENANT_FORBIDDEN'
        );
      }
      if (inv.status === 'VOIDED' || inv.status === 'DRAFT') {
        throw new ConflictError(`Cannot allocate payment to ${inv.status.toLowerCase()} invoice.`);
      }
      if (allocBig > inv.outstandingPaisa) {
        throw new ValidationError(
          `Allocation (${allocBig}) exceeds invoice ${inv.invoiceNumber} outstanding (${inv.outstandingPaisa}).`,
          undefined,
          'ALLOCATION_EXCEEDS_OUTSTANDING'
        );
      }

      const breakdown = computeSetupFirstBreakdown({
        invoiceLines: inv.lines,
        creditNotes: inv.creditNotes,
        isTaxInclusive: inv.isTaxInclusive,
        setupFeeSettledPaisa: inv.setupFeeSettledPaisa,
        subscriptionSettledPaisa: inv.subscriptionSettledPaisa,
        outstandingPaisa: inv.outstandingPaisa,
        allocationAmountPaisa: allocBig,
      });

      const createdAlloc = await tx.invoiceAllocation.create({
        data: {
          invoiceId: inv.id,
          paymentId: params.paymentId,
          tenantId: params.tenantId,
          sourceType: 'CLEARED_PAYMENT',
          amountPaisa: allocBig,
          setupFeePaisa: breakdown.setupFeePaisa,
          subscriptionPaisa: breakdown.subscriptionPaisa,
          extraBranchPaisa: 0n,
          setupFeeNetPaisa: breakdown.setupFeeNetPaisa,
          subscriptionNetPaisa: breakdown.subscriptionNetPaisa,
          setupTaxPaisa: breakdown.setupTaxPaisa,
          subscriptionTaxPaisa: breakdown.subscriptionTaxPaisa,
          allocatedAt: isoDateToUtcDate(params.paymentDate),
        },
      });
      allocationsCreated.push({
        id: createdAlloc.id,
        invoiceId: inv.id,
        amountPaisa: serializePaisaDTO(allocBig),
      });

      const newPaid = inv.paidAmountPaisa + allocBig;
      const newOutstanding = inv.outstandingPaisa - allocBig;
      const newStatus = newOutstanding === 0n ? 'PAID' : 'PARTIALLY_PAID';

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
      });

      remaining -= allocBig;
      await syncSubscriptionAndTenantAfterInvoiceSettlementTx(
        tx,
        actor,
        params.tenantId,
        updatedInv
      );
    }
  } else if (params.autoAllocateFifo) {
    const openInvoices = await tx.invoice.findMany({
      where: {
        tenantId: params.tenantId,
        status: { notIn: ['VOIDED', 'DRAFT', 'PAID'] },
        outstandingPaisa: { gt: 0n },
      },
      include: { lines: true, creditNotes: true },
      orderBy: [{ dueDate: 'asc' }, { issueDate: 'asc' }, { createdAt: 'asc' }],
    });

    for (const inv of openInvoices) {
      if (remaining <= 0n) break;
      await tx.$queryRaw`SELECT id FROM "invoices" WHERE id = ${inv.id}::uuid FOR UPDATE`;

      const allocBig = remaining < inv.outstandingPaisa ? remaining : inv.outstandingPaisa;
      const breakdown = computeSetupFirstBreakdown({
        invoiceLines: inv.lines,
        creditNotes: inv.creditNotes,
        isTaxInclusive: inv.isTaxInclusive,
        setupFeeSettledPaisa: inv.setupFeeSettledPaisa,
        subscriptionSettledPaisa: inv.subscriptionSettledPaisa,
        outstandingPaisa: inv.outstandingPaisa,
        allocationAmountPaisa: allocBig,
      });

      const createdAlloc = await tx.invoiceAllocation.create({
        data: {
          invoiceId: inv.id,
          paymentId: params.paymentId,
          tenantId: params.tenantId,
          sourceType: 'CLEARED_PAYMENT',
          amountPaisa: allocBig,
          setupFeePaisa: breakdown.setupFeePaisa,
          subscriptionPaisa: breakdown.subscriptionPaisa,
          extraBranchPaisa: 0n,
          setupFeeNetPaisa: breakdown.setupFeeNetPaisa,
          subscriptionNetPaisa: breakdown.subscriptionNetPaisa,
          setupTaxPaisa: breakdown.setupTaxPaisa,
          subscriptionTaxPaisa: breakdown.subscriptionTaxPaisa,
          allocatedAt: isoDateToUtcDate(params.paymentDate),
        },
      });
      allocationsCreated.push({
        id: createdAlloc.id,
        invoiceId: inv.id,
        amountPaisa: serializePaisaDTO(allocBig),
      });

      const newPaid = inv.paidAmountPaisa + allocBig;
      const newOutstanding = inv.outstandingPaisa - allocBig;
      const newStatus = newOutstanding === 0n ? 'PAID' : 'PARTIALLY_PAID';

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
      });

      remaining -= allocBig;
      await syncSubscriptionAndTenantAfterInvoiceSettlementTx(
        tx,
        actor,
        params.tenantId,
        updatedInv
      );
    }
  }

  let depositedAdvancePaisa = 0n;
  if (remaining > 0n && (params.depositSurplusToAdvance ?? true)) {
    await tx.$queryRaw`
      INSERT INTO "customer_advance_accounts" ("id", "tenantId", "unappliedBalancePaisa", "version", "createdAt", "updatedAt")
      VALUES (gen_random_uuid(), ${params.tenantId}::uuid, 0, 1, NOW(), NOW())
      ON CONFLICT ("tenantId") DO NOTHING
    `;
    await tx.$queryRaw`
      SELECT id FROM "customer_advance_accounts" WHERE "tenantId" = ${params.tenantId}::uuid FOR UPDATE
    `;
    const advAcc = await tx.customerAdvanceAccount.findUniqueOrThrow({
      where: { tenantId: params.tenantId },
    });
    const newAdvBal = advAcc.unappliedBalancePaisa + remaining;
    await tx.customerAdvanceAccount.update({
      where: { id: advAcc.id },
      data: { unappliedBalancePaisa: newAdvBal, version: { increment: 1 } },
    });
    await tx.customerAdvanceEntry.create({
      data: {
        advanceAccountId: advAcc.id,
        tenantId: params.tenantId,
        entryType: 'DEPOSIT',
        paymentId: params.paymentId,
        amountPaisa: remaining,
        balanceAfterPaisa: newAdvBal,
        description:
          allocationsCreated.length > 0
            ? `Surplus credit from payment ${params.receiptNumber}`
            : `Customer advance Khata deposit (${params.receiptNumber})`,
        entryDate: isoDateToUtcDate(params.paymentDate),
      },
    });
    depositedAdvancePaisa = remaining;
    remaining = 0n;
  }

  return {
    allocationsCreated,
    depositedAdvancePaisa,
    unallocatedRemainingPaisa: remaining,
  };
}

export async function recordPayment(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  input: {
    tenantId: string;
    accountId?: string | null;
    amountPaisa: number;
    paymentDate?: string;
    method: PaymentMethod;
    referenceNumber: string;
    status?: 'CLEARED' | 'PENDING_CLEARANCE';
    isAdvanceDeposit?: boolean;
    allocations?: Array<{ invoiceId: string; amountPaisa: number }>;
    autoAllocateFifo?: boolean;
    notes?: string;
    idempotencyKey?: string;
  }
) {
  return runWithIdempotency({
    prisma,
    idempotencyKey: input.idempotencyKey,
    scope: 'PAYMENT_RECORD',
    actorId: actor.userId,
    requestPayload: input,
    execute: async () => {
      const amountBig = toPaisaBigInt(input.amountPaisa, 'amountPaisa');
      if (amountBig <= 0n) {
        throw new ValidationError('Payment amount must be strictly positive.');
      }

      const paymentStatus = input.status ?? 'CLEARED';
      if (
        paymentStatus === 'PENDING_CLEARANCE' &&
        ((input.allocations && input.allocations.length > 0) || input.autoAllocateFifo)
      ) {
        throw new ValidationError(
          'Pending clearance payments cannot settle invoices until cleared.',
          undefined,
          'PENDING_PAYMENT_CANNOT_ALLOCATE'
        );
      }

      const paymentDate = input.paymentDate ?? todayIsoKarachi();
      const trimmedRef = input.referenceNumber.trim();
      const isAdvanceDeposit =
        Boolean(input.isAdvanceDeposit) &&
        !(input.allocations && input.allocations.length > 0) &&
        !input.autoAllocateFifo;

      const result = await prisma.$transaction(async (tx) => {
        const tenant = await tx.tenant.findUnique({ where: { id: input.tenantId } });
        if (!tenant) {
          throw new NotFoundError('Tenant was not found.', 'TENANT_NOT_FOUND');
        }

        let resolvedAccountId: string | undefined = input.accountId ?? undefined;
        if (!resolvedAccountId && input.method === 'CASH') {
          let cashAcc = await tx.paymentAccount.findFirst({
            where: { accountType: 'CASH', isActive: true },
            select: { id: true },
          });
          if (!cashAcc) {
            cashAcc = await tx.paymentAccount.create({
              data: {
                name: 'Office Cash Drawer',
                accountType: 'CASH',
                accountNumberMasked: 'CASH-DRAWER',
                balancePaisa: 0,
                isActive: true,
              },
              select: { id: true },
            });
          }
          resolvedAccountId = cashAcc.id;
        }
        await tx.$executeRaw`
          SELECT id FROM "payment_accounts" WHERE id = ${resolvedAccountId}::uuid FOR UPDATE
        `;
        const account = await tx.paymentAccount.findUnique({
          where: { id: resolvedAccountId },
        });
        if (!account) {
          throw new NotFoundError('Receiving payment account was not found.', 'ACCOUNT_NOT_FOUND');
        }
        if (!account.isActive) {
          throw new ConflictError(
            `Receiving account '${account.name}' is inactive.`,
            undefined,
            'ACCOUNT_INACTIVE'
          );
        }

        const existingRef = await tx.payment.findFirst({
          where: {
            accountId: resolvedAccountId,
            referenceNumber: trimmedRef,
            status: { not: 'REVERSED' },
          },
        });
        if (existingRef) {
          throw new ConflictError(
            `Active payment reference '${trimmedRef}' already exists on account '${account.name}'.`,
            undefined,
            'DUPLICATE_PAYMENT_REFERENCE'
          );
        }

        const year = Number(paymentDate.slice(0, 4));
        const receiptNumber = await generateNextDocumentNumber(tx, 'RECEIPT', year);

        const createdPayment = await tx.payment.create({
          data: {
            receiptNumber,
            tenantId: tenant.id,
            accountId: account.id,
            amountPaisa: amountBig,
            refundedAmountPaisa: 0n,
            paymentDate: isoDateToUtcDate(paymentDate),
            method: input.method,
            referenceNumber: trimmedRef,
            status: paymentStatus,
            isAdvanceDeposit,
            notes: input.notes?.trim() || null,
            idempotencyKey: input.idempotencyKey?.trim() || null,
            clearedAt: paymentStatus === 'CLEARED' ? new Date() : null,
            createdById: actor.userId,
          },
          include: {
            tenant: { select: { id: true, name: true, slug: true } },
            account: { select: { id: true, name: true, accountType: true } },
          },
        });

        let allocationSummary = {
          allocationsCreated: [] as Array<{ id: string; invoiceId: string; amountPaisa: number }>,
          depositedAdvancePaisa: 0n,
          unallocatedRemainingPaisa: 0n,
        };

        if (paymentStatus === 'CLEARED') {
          const newAccountBalance = account.balancePaisa + amountBig;
          await tx.paymentAccount.update({
            where: { id: account.id },
            data: { balancePaisa: newAccountBalance, version: { increment: 1 } },
          });

          await tx.accountLedgerEntry.create({
            data: {
              accountId: account.id,
              entryType: 'DEBIT',
              amountPaisa: amountBig,
              balanceAfterPaisa: newAccountBalance,
              referenceType: 'PAYMENT',
              referenceId: createdPayment.id,
              description: `Customer receipt ${receiptNumber} (${tenant.name})`,
              postedAt: isoDateToUtcDate(paymentDate),
              actorId: actor.userId,
              actorName: actor.name,
            },
          });

          allocationSummary = await applyClearedFundsAndSyncTx(tx, actor, {
            paymentId: createdPayment.id,
            tenantId: tenant.id,
            availableAmountPaisa: amountBig,
            paymentDate,
            receiptNumber,
            explicitAllocations: isAdvanceDeposit ? undefined : input.allocations,
            autoAllocateFifo: isAdvanceDeposit ? false : Boolean(input.autoAllocateFifo),
            depositSurplusToAdvance: true,
          });
        }

        await recordAuditEvent(tx, {
          actorId: actor.userId,
          actorName: actor.name,
          actorRole: actor.roleCode,
          action: paymentStatus === 'CLEARED' ? 'PAYMENT_RECORDED' : 'PAYMENT_PENDING_RECORDED',
          entity: 'Payment',
          entityId: createdPayment.id,
          eventType: 'payment',
          details: {
            receiptNumber,
            tenantId: tenant.id,
            accountId: account.id,
            amountPaisa: serializePaisaDTO(amountBig),
            method: input.method,
            status: paymentStatus,
            allocationsCount: allocationSummary.allocationsCreated.length,
            depositedAdvancePaisa: serializePaisaDTO(allocationSummary.depositedAdvancePaisa),
          },
          ipAddress: actor.ipAddress,
          correlationId: actor.correlationId,
        });

        return { createdPayment, allocationSummary };
      });

      return {
        statusCode: 201,
        body: {
          payment: serializePaymentDto(result.createdPayment),
          allocations: result.allocationSummary.allocationsCreated,
          depositedAdvancePaisa: serializePaisaDTO(
            result.allocationSummary.depositedAdvancePaisa
          ),
        },
      };
    },
  });
}

export async function clearPendingPayment(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  paymentId: string,
  input: {
    clearanceDate?: string;
    allocations?: Array<{ invoiceId: string; amountPaisa: number }>;
    autoAllocateFifo?: boolean;
  }
) {
  const clearanceDate = input.clearanceDate ?? todayIsoKarachi();

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "payments" WHERE id = ${paymentId}::uuid FOR UPDATE`;
    const payment = await tx.payment.findUnique({
      where: { id: paymentId },
      include: { tenant: true },
    });
    if (!payment) {
      throw new NotFoundError('Payment was not found.', 'PAYMENT_NOT_FOUND');
    }
    if (payment.status !== 'PENDING_CLEARANCE') {
      throw new ConflictError(
        `Only PENDING_CLEARANCE payments can be cleared (current status: ${payment.status}).`
      );
    }

    await tx.$queryRaw`
      SELECT id FROM "payment_accounts" WHERE id = ${payment.accountId}::uuid FOR UPDATE
    `;
    const account = await tx.paymentAccount.findUniqueOrThrow({
      where: { id: payment.accountId },
    });
    if (!account.isActive) {
      throw new ConflictError(`Receiving account '${account.name}' is inactive.`);
    }

    const updatedPayment = await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: 'CLEARED',
        clearedAt: new Date(),
        version: { increment: 1 },
      },
      include: {
        tenant: { select: { id: true, name: true, slug: true } },
        account: { select: { id: true, name: true, accountType: true } },
      },
    });

    const newAccountBalance = account.balancePaisa + payment.amountPaisa;
    await tx.paymentAccount.update({
      where: { id: account.id },
      data: { balancePaisa: newAccountBalance, version: { increment: 1 } },
    });

    await tx.accountLedgerEntry.create({
      data: {
        accountId: account.id,
        entryType: 'DEBIT',
        amountPaisa: payment.amountPaisa,
        balanceAfterPaisa: newAccountBalance,
        referenceType: 'PAYMENT',
        referenceId: payment.id,
        description: `Cleared pending payment ${payment.receiptNumber} (${payment.tenant.name})`,
        postedAt: isoDateToUtcDate(clearanceDate),
        actorId: actor.userId,
        actorName: actor.name,
      },
    });

    const allocSummary = await applyClearedFundsAndSyncTx(tx, actor, {
      paymentId: payment.id,
      tenantId: payment.tenantId,
      availableAmountPaisa: payment.amountPaisa,
      paymentDate: clearanceDate,
      receiptNumber: payment.receiptNumber,
      explicitAllocations: payment.isAdvanceDeposit ? undefined : input.allocations,
      autoAllocateFifo: payment.isAdvanceDeposit ? false : Boolean(input.autoAllocateFifo),
      depositSurplusToAdvance: true,
    });

    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: 'PAYMENT_CLEARED',
      entity: 'Payment',
      entityId: payment.id,
      eventType: 'payment',
      details: {
        receiptNumber: payment.receiptNumber,
        amountPaisa: serializePaisaDTO(payment.amountPaisa),
        allocationsCount: allocSummary.allocationsCreated.length,
        depositedAdvancePaisa: serializePaisaDTO(allocSummary.depositedAdvancePaisa),
      },
      ipAddress: actor.ipAddress,
      correlationId: actor.correlationId,
    });

    return {
      payment: serializePaymentDto(updatedPayment),
      allocations: allocSummary.allocationsCreated,
      depositedAdvancePaisa: serializePaisaDTO(allocSummary.depositedAdvancePaisa),
    };
  });
}
