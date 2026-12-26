import type { PrismaClient } from '@prisma/client';
import { isoDateToUtcDate, todayIsoKarachi, utcDateToIsoDate } from '../../lib/dates.js';
import { serializePaisaDTO } from '../../lib/money.js';
import { ConflictError, NotFoundError } from '../../lib/errors.js';
import type { AuthenticatedActorContext } from '../../types/express.js';
import { recordAuditEvent } from '../audit/audit.service.js';
import { runWithIdempotency } from '../integration/outbox.service.js';
import { generateNextDocumentNumber } from '../billing/sequence.helper.js';

export async function previewPaymentReversal(prisma: PrismaClient, paymentId: string) {
  const payment = await prisma.payment.findUnique({
    where: { id: paymentId },
    include: {
      account: { select: { id: true, name: true, balancePaisa: true } },
      allocations: {
        where: { isReversed: false },
        include: { invoice: { select: { id: true, invoiceNumber: true, paidAmountPaisa: true } } },
      },
      advanceEntries: { where: { entryType: 'DEPOSIT' } },
      reversal: true,
    },
  });

  if (!payment) {
    throw new NotFoundError('Payment was not found.', 'PAYMENT_NOT_FOUND');
  }

  const advDeposited = payment.advanceEntries.reduce((s, e) => s + e.amountPaisa, 0n);
  const advAccount =
    advDeposited > 0n
      ? await prisma.customerAdvanceAccount.findUnique({ where: { tenantId: payment.tenantId } })
      : null;

  const isEligibleStatus = payment.status === 'CLEARED';
  const hasSufficientAccountBalance = payment.account.balancePaisa >= payment.amountPaisa;
  const advanceAvailableEnough =
    advDeposited === 0n || (advAccount?.unappliedBalancePaisa ?? 0n) >= advDeposited;

  return {
    paymentId: payment.id,
    receiptNumber: payment.receiptNumber,
    status: payment.status,
    amountPaisa: serializePaisaDTO(payment.amountPaisa),
    accountId: payment.account.id,
    accountName: payment.account.name,
    isEligibleStatus,
    hasSufficientAccountBalance,
    advanceDepositedPaisa: serializePaisaDTO(advDeposited),
    currentUnappliedAdvancePaisa: serializePaisaDTO(advAccount?.unappliedBalancePaisa ?? 0n),
    advanceAvailableWithoutClawbackConflict: advanceAvailableEnough,
    affectedAllocations: payment.allocations.map((a) => ({
      allocationId: a.id,
      invoiceId: a.invoiceId,
      invoiceNumber: a.invoice.invoiceNumber,
      amountPaisa: serializePaisaDTO(a.amountPaisa - a.unwoundAmountPaisa),
    })),
  };
}

export async function reversePayment(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  paymentId: string,
  input: {
    reason: string;
    reversedDate?: string;
    idempotencyKey?: string;
  }
) {
  return runWithIdempotency({
    prisma,
    idempotencyKey: input.idempotencyKey,
    scope: 'PAYMENT_REVERSE',
    actorId: actor.userId,
    requestPayload: { paymentId, ...input },
    execute: async () => {
      const reversedDate = input.reversedDate ?? todayIsoKarachi();

      const result = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "payments" WHERE id = ${paymentId}::uuid FOR UPDATE`;
        const payment = await tx.payment.findUnique({
          where: { id: paymentId },
          include: {
            tenant: true,
            allocations: { where: { isReversed: false }, orderBy: { createdAt: 'desc' } },
            advanceEntries: { where: { entryType: 'DEPOSIT' } },
            reversal: true,
          },
        });

        if (!payment) {
          throw new NotFoundError('Payment was not found.', 'PAYMENT_NOT_FOUND');
        }
        if (payment.status === 'REVERSED' || payment.reversal) {
          throw new ConflictError(
            `Payment '${payment.receiptNumber}' has already been reversed.`,
            undefined,
            'PAYMENT_ALREADY_REVERSED'
          );
        }
        if (payment.refundedAmountPaisa > 0n || payment.status === 'PARTIALLY_REFUNDED' || payment.status === 'REFUNDED') {
          throw new ConflictError(
            `Payment '${payment.receiptNumber}' has active cash refunds and cannot be reversed cleanly as a full transaction reversal.`,
            undefined,
            'PAYMENT_HAS_REFUNDS'
          );
        }
        if (payment.status !== 'CLEARED') {
          throw new ConflictError(
            `Only CLEARED payments can be reversed (current status: '${payment.status}').`,
            undefined,
            'PAYMENT_NOT_REVERSIBLE'
          );
        }

        await tx.$queryRaw`
          SELECT id FROM "payment_accounts" WHERE id = ${payment.accountId}::uuid FOR UPDATE
        `;
        const account = await tx.paymentAccount.findUniqueOrThrow({
          where: { id: payment.accountId },
        });
        if (account.balancePaisa < payment.amountPaisa) {
          throw new ConflictError(
            `Account '${account.name}' has insufficient balance (${account.balancePaisa} paisa) to reverse payment (${payment.amountPaisa} paisa).`,
            undefined,
            'INSUFFICIENT_ACCOUNT_BALANCE'
          );
        }

        const advDepositAmount = payment.advanceEntries.reduce((s, e) => s + e.amountPaisa, 0n);
        if (advDepositAmount > 0n) {
          await tx.$queryRaw`
            SELECT id FROM "customer_advance_accounts" WHERE "tenantId" = ${payment.tenantId}::uuid FOR UPDATE
          `;
          const advAccount = await tx.customerAdvanceAccount.findUnique({
            where: { tenantId: payment.tenantId },
          });
          const currentAdv = advAccount?.unappliedBalancePaisa ?? 0n;
          if (!advAccount || currentAdv < advDepositAmount) {
            throw new ConflictError(
              `Cannot reverse payment '${payment.receiptNumber}': customer advance deposit of ${advDepositAmount} paisa has already been consumed or refunded (available: ${currentAdv} paisa). Unwind dependent advance allocations first.`,
              { requiredAdvancePaisa: serializePaisaDTO(advDepositAmount), availableAdvancePaisa: serializePaisaDTO(currentAdv) },
              'ADVANCE_ALREADY_UTILIZED'
            );
          }

          const newAdvBalance = currentAdv - advDepositAmount;
          await tx.customerAdvanceAccount.update({
            where: { id: advAccount.id },
            data: { unappliedBalancePaisa: newAdvBalance, version: { increment: 1 } },
          });
          await tx.customerAdvanceEntry.create({
            data: {
              advanceAccountId: advAccount.id,
              tenantId: payment.tenantId,
              entryType: 'REVERSAL_CLAWBACK',
              paymentId: payment.id,
              amountPaisa: advDepositAmount,
              balanceAfterPaisa: newAdvBalance,
              description: `Advance deposit clawed back on payment reversal ${payment.receiptNumber}: ${input.reason.trim()}`,
              entryDate: isoDateToUtcDate(reversedDate),
            },
          });
        }

        const year = Number(reversedDate.slice(0, 4));
        const reversalNumber = await generateNextDocumentNumber(tx, 'REVERSAL', year);

        const reversal = await tx.paymentReversal.create({
          data: {
            paymentId: payment.id,
            tenantId: payment.tenantId,
            accountId: account.id,
            reversalNumber,
            amountPaisa: payment.amountPaisa,
            reason: input.reason.trim(),
            reversedDate: isoDateToUtcDate(reversedDate),
            actorId: actor.userId,
            actorName: actor.name,
          },
        });

        await tx.payment.update({
          where: { id: payment.id },
          data: { status: 'REVERSED', version: { increment: 1 } },
        });

        const newAccountBalance = account.balancePaisa - payment.amountPaisa;
        await tx.paymentAccount.update({
          where: { id: account.id },
          data: { balancePaisa: newAccountBalance, version: { increment: 1 } },
        });

        await tx.accountLedgerEntry.create({
          data: {
            accountId: account.id,
            entryType: 'CREDIT',
            amountPaisa: payment.amountPaisa,
            balanceAfterPaisa: newAccountBalance,
            referenceType: 'REVERSAL',
            referenceId: reversal.id,
            description: `Reversal ${reversalNumber} of payment ${payment.receiptNumber}: ${input.reason.trim()}`,
            postedAt: isoDateToUtcDate(reversedDate),
            actorId: actor.userId,
            actorName: actor.name,
          },
        });

        for (const alloc of payment.allocations) {
          const activeSlice = alloc.amountPaisa - alloc.unwoundAmountPaisa;
          if (activeSlice <= 0n) continue;

          await tx.invoiceAllocation.update({
            where: { id: alloc.id },
            data: {
              isReversed: true,
              unwoundAmountPaisa: alloc.amountPaisa,
              reversedAt: new Date(),
              reversedReason: `Reversed by ${reversalNumber}: ${input.reason.trim()}`,
            },
          });

          await tx.$queryRaw`SELECT id FROM "invoices" WHERE id = ${alloc.invoiceId}::uuid FOR UPDATE`;
          const inv = await tx.invoice.findUniqueOrThrow({ where: { id: alloc.invoiceId } });
          const newPaid = inv.paidAmountPaisa > activeSlice ? inv.paidAmountPaisa - activeSlice : 0n;
          const adjustedCollectible = inv.grossTotalPaisa - inv.creditNotesTotalPaisa;
          const newOutstanding = adjustedCollectible > newPaid ? adjustedCollectible - newPaid : 0n;
          const isOverdue = utcDateToIsoDate(inv.dueDate) < reversedDate;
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
                inv.setupFeeSettledPaisa > alloc.setupFeePaisa
                  ? inv.setupFeeSettledPaisa - alloc.setupFeePaisa
                  : 0n,
              subscriptionSettledPaisa:
                inv.subscriptionSettledPaisa > alloc.subscriptionPaisa
                  ? inv.subscriptionSettledPaisa - alloc.subscriptionPaisa
                  : 0n,
              outstandingPaisa: newOutstanding,
              status: nextStatus,
              version: { increment: 1 },
            },
          });
        }

        await recordAuditEvent(tx, {
          actorId: actor.userId,
          actorName: actor.name,
          actorRole: actor.roleCode,
          action: 'PAYMENT_REVERSED',
          entity: 'PaymentReversal',
          entityId: reversal.id,
          eventType: 'payment',
          details: {
            reversalNumber,
            paymentId: payment.id,
            receiptNumber: payment.receiptNumber,
            tenantId: payment.tenantId,
            amountPaisa: serializePaisaDTO(payment.amountPaisa),
            reason: input.reason.trim(),
          },
          ipAddress: actor.ipAddress,
          correlationId: actor.correlationId,
        });

        return reversal;
      });

      return {
        statusCode: 200,
        body: {
          reversal: {
            id: result.id,
            publicId: result.publicId,
            reversalNumber: result.reversalNumber,
            paymentId: result.paymentId,
            tenantId: result.tenantId,
            accountId: result.accountId,
            amountPaisa: serializePaisaDTO(result.amountPaisa),
            reason: result.reason,
            reversedDate: utcDateToIsoDate(result.reversedDate),
            actorName: result.actorName,
            createdAt: result.createdAt.toISOString(),
          },
        },
      };
    },
  });
}
