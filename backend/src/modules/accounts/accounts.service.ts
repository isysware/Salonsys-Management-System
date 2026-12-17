import { AccountLedgerReferenceType, AccountType, Prisma, type PrismaClient } from '@prisma/client';
import { isoDateToUtcDate, todayIsoKarachi, utcDateToIsoDate } from '../../lib/dates.js';
import { serializePaisaDTO, toPaisaBigInt } from '../../lib/money.js';
import { ConflictError, NotFoundError, ValidationError } from '../../lib/errors.js';
import type { AuthenticatedActorContext } from '../../types/express.js';
import { recordAuditEvent } from '../audit/audit.service.js';
import { runWithIdempotency } from '../integration/outbox.service.js';
import { generateNextDocumentNumber } from '../billing/sequence.helper.js';

export function serializePaymentAccountDto(a: {
  id: string;
  publicId: number;
  name: string;
  accountType: AccountType;
  accountNumberMasked: string;
  bankName: string | null;
  openingBalancePaisa: bigint;
  balancePaisa: bigint;
  currency: string;
  isActive: boolean;
  deactivationReason: string | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: a.id,
    publicId: a.publicId,
    name: a.name,
    accountType: a.accountType,
    accountNumberMasked: a.accountNumberMasked,
    bankName: a.bankName,
    openingBalancePaisa: serializePaisaDTO(a.openingBalancePaisa, 'openingBalancePaisa'),
    balancePaisa: serializePaisaDTO(a.balancePaisa, 'balancePaisa'),
    currency: a.currency,
    isActive: a.isActive,
    deactivationReason: a.deactivationReason,
    version: a.version,
    createdAt: a.createdAt.toISOString(),
    updatedAt: a.updatedAt.toISOString(),
  };
}

export async function listPaymentAccounts(
  prisma: PrismaClient,
  query: { accountType?: AccountType; isActive?: boolean }
) {
  const where: Prisma.PaymentAccountWhereInput = {};
  if (query.accountType) where.accountType = query.accountType;
  if (query.isActive !== undefined) where.isActive = query.isActive;

  const accounts = await prisma.paymentAccount.findMany({
    where,
    orderBy: [{ isActive: 'desc' }, { createdAt: 'asc' }],
  });

  const totalLiquidPaisa = accounts
    .filter((a) => a.isActive)
    .reduce((sum, a) => sum + a.balancePaisa, 0n);

  return {
    items: accounts.map(serializePaymentAccountDto),
    summary: {
      totalAccounts: accounts.length,
      activeAccounts: accounts.filter((a) => a.isActive).length,
      totalActiveLiquidPaisa: serializePaisaDTO(totalLiquidPaisa),
    },
  };
}

export async function getPaymentAccountDetail(prisma: PrismaClient, accountId: string) {
  const acc = await prisma.paymentAccount.findUnique({ where: { id: accountId } });
  if (!acc) {
    throw new NotFoundError('Payment account was not found.', 'ACCOUNT_NOT_FOUND');
  }
  const settings = await prisma.systemSettings.findUnique({
    where: { singletonKey: 'DEFAULT' },
  });
  return {
    ...serializePaymentAccountDto(acc),
    isDefaultReceivingAccount: settings?.defaultReceivingAccountId === acc.id,
  };
}

export async function createPaymentAccount(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  input: {
    name: string;
    accountType: AccountType;
    accountNumberMasked: string;
    bankName?: string;
    openingBalancePaisa: number;
  }
) {
  const openingBig = toPaisaBigInt(input.openingBalancePaisa, 'openingBalancePaisa');
  if (openingBig < 0n) {
    throw new ValidationError('Opening balance cannot be negative.');
  }

  const trimmedName = input.name.trim();
  const duplicate = await prisma.paymentAccount.findFirst({
    where: { name: { equals: trimmedName, mode: 'insensitive' } },
  });
  if (duplicate) {
    throw new ConflictError(
      `A payment account named '${trimmedName}' already exists.`,
      undefined,
      'DUPLICATE_ACCOUNT_NAME'
    );
  }

  return prisma.$transaction(async (tx) => {
    const created = await tx.paymentAccount.create({
      data: {
        name: trimmedName,
        accountType: input.accountType,
        accountNumberMasked: input.accountNumberMasked.trim(),
        bankName: input.bankName?.trim() || null,
        openingBalancePaisa: openingBig,
        balancePaisa: openingBig,
        currency: 'PKR',
        isActive: true,
        createdById: actor.userId,
      },
    });

    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: 'PAYMENT_ACCOUNT_CREATED',
      entity: 'PaymentAccount',
      entityId: created.id,
      eventType: 'account',
      details: {
        name: created.name,
        accountType: created.accountType,
        openingBalancePaisa: serializePaisaDTO(created.openingBalancePaisa),
      },
      ipAddress: actor.ipAddress,
      correlationId: actor.correlationId,
    });

    return serializePaymentAccountDto(created);
  });
}

export async function updatePaymentAccount(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  accountId: string,
  input: { name?: string; accountNumberMasked?: string; bankName?: string | null }
) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.paymentAccount.findUnique({ where: { id: accountId } });
    if (!existing) {
      throw new NotFoundError('Payment account was not found.', 'ACCOUNT_NOT_FOUND');
    }

    const nextName = input.name?.trim() ?? existing.name;
    if (nextName.toLowerCase() !== existing.name.toLowerCase()) {
      const dup = await tx.paymentAccount.findFirst({
        where: { id: { not: accountId }, name: { equals: nextName, mode: 'insensitive' } },
      });
      if (dup) {
        throw new ConflictError(`A payment account named '${nextName}' already exists.`);
      }
    }

    const updated = await tx.paymentAccount.update({
      where: { id: accountId },
      data: {
        name: nextName,
        accountNumberMasked: input.accountNumberMasked?.trim() ?? existing.accountNumberMasked,
        bankName:
          input.bankName === null ? null : input.bankName?.trim() ?? existing.bankName,
        version: { increment: 1 },
      },
    });

    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: 'PAYMENT_ACCOUNT_UPDATED',
      entity: 'PaymentAccount',
      entityId: accountId,
      eventType: 'account',
      details: { name: updated.name, accountNumberMasked: updated.accountNumberMasked },
      ipAddress: actor.ipAddress,
      correlationId: actor.correlationId,
    });

    return serializePaymentAccountDto(updated);
  });
}

export async function togglePaymentAccountStatus(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  accountId: string,
  isActive: boolean,
  reason: string
) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "payment_accounts" WHERE id = ${accountId}::uuid FOR UPDATE`;
    const account = await tx.paymentAccount.findUnique({ where: { id: accountId } });
    if (!account) {
      throw new NotFoundError('Payment account was not found.', 'ACCOUNT_NOT_FOUND');
    }
    if (account.isActive === isActive) {
      return serializePaymentAccountDto(account);
    }

    if (!isActive) {
      const settings = await tx.systemSettings.findUnique({
        where: { singletonKey: 'DEFAULT' },
      });
      if (settings?.defaultReceivingAccountId === accountId) {
        throw new ConflictError(
          'Cannot deactivate the active System Settings default receiving account. Reassign defaultReceivingAccountId first.',
          undefined,
          'ACCOUNT_IS_SYSTEM_DEFAULT'
        );
      }

      if (account.accountType === 'BANK') {
        const otherActiveBanks = await tx.paymentAccount.count({
          where: { id: { not: accountId }, accountType: 'BANK', isActive: true },
        });
        if (otherActiveBanks === 0) {
          throw new ConflictError(
            'Cannot deactivate the sole remaining active bank account.',
            undefined,
            'LAST_ACTIVE_BANK_ACCOUNT'
          );
        }
      }
    }

    const updated = await tx.paymentAccount.update({
      where: { id: accountId },
      data: {
        isActive,
        deactivationReason: isActive ? null : reason.trim(),
        version: { increment: 1 },
      },
    });

    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: isActive ? 'PAYMENT_ACCOUNT_ACTIVATED' : 'PAYMENT_ACCOUNT_DEACTIVATED',
      entity: 'PaymentAccount',
      entityId: accountId,
      eventType: 'account',
      details: { name: updated.name, isActive, reason: reason.trim() },
      ipAddress: actor.ipAddress,
      correlationId: actor.correlationId,
    });

    return serializePaymentAccountDto(updated);
  });
}

export async function getPaymentAccountLedger(
  prisma: PrismaClient,
  accountId: string,
  options?: {
    startDate?: string;
    endDate?: string;
    referenceType?: AccountLedgerReferenceType;
  }
) {
  const account = await prisma.paymentAccount.findUnique({ where: { id: accountId } });
  if (!account) {
    throw new NotFoundError('Payment account was not found.', 'ACCOUNT_NOT_FOUND');
  }

  const allEntries = await prisma.accountLedgerEntry.findMany({
    where: { accountId },
    orderBy: [{ postedAt: 'asc' }, { createdAt: 'asc' }],
  });

  let openingBalance = account.openingBalancePaisa;
  let totalDebitsAll = 0n;
  let totalCreditsAll = 0n;

  const filtered: typeof allEntries = [];
  for (const e of allEntries) {
    if (e.entryType === 'DEBIT') {
      totalDebitsAll += e.amountPaisa;
    } else {
      totalCreditsAll += e.amountPaisa;
    }

    const postedIso = utcDateToIsoDate(e.postedAt);
    if (options?.startDate && postedIso < options.startDate) {
      openingBalance += e.entryType === 'DEBIT' ? e.amountPaisa : -e.amountPaisa;
      continue;
    }
    if (options?.endDate && postedIso > options.endDate) {
      continue;
    }
    if (options?.referenceType && e.referenceType !== options.referenceType) {
      continue;
    }
    filtered.push(e);
  }

  let periodDebits = 0n;
  let periodCredits = 0n;
  for (const e of filtered) {
    if (e.entryType === 'DEBIT') periodDebits += e.amountPaisa;
    else periodCredits += e.amountPaisa;
  }

  const canonicalClosingAll = account.openingBalancePaisa + totalDebitsAll - totalCreditsAll;
  const discrepancyPaisa =
    account.balancePaisa >= canonicalClosingAll
      ? account.balancePaisa - canonicalClosingAll
      : canonicalClosingAll - account.balancePaisa;

  return {
    account: serializePaymentAccountDto(account),
    filter: {
      startDate: options?.startDate ?? null,
      endDate: options?.endDate ?? null,
      referenceType: options?.referenceType ?? null,
    },
    summary: {
      openingBalancePaisa: serializePaisaDTO(openingBalance),
      periodDebitsPaisa: serializePaisaDTO(periodDebits),
      periodCreditsPaisa: serializePaisaDTO(periodCredits),
      closingBalancePaisa: serializePaisaDTO(
        openingBalance + periodDebits - periodCredits
      ),
      isReconciled: discrepancyPaisa === 0n,
      discrepancyPaisa: serializePaisaDTO(discrepancyPaisa),
    },
    entries: filtered.map((e) => ({
      id: e.id,
      entryType: e.entryType,
      amountPaisa: serializePaisaDTO(e.amountPaisa),
      balanceAfterPaisa: serializePaisaDTO(e.balanceAfterPaisa),
      referenceType: e.referenceType,
      referenceId: e.referenceId,
      description: e.description,
      postedAt: utcDateToIsoDate(e.postedAt),
      actorName: e.actorName,
      createdAt: e.createdAt.toISOString(),
    })),
  };
}

export async function transferBetweenAccounts(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  input: {
    fromAccountId: string;
    toAccountId: string;
    amountPaisa: number;
    reason: string;
    transferredAt?: string;
    idempotencyKey?: string;
  }
) {
  return runWithIdempotency({
    prisma,
    idempotencyKey: input.idempotencyKey,
    scope: 'INTERNAL_ACCOUNT_TRANSFER',
    actorId: actor.userId,
    requestPayload: input,
    execute: async () => {
      if (input.fromAccountId === input.toAccountId) {
        throw new ValidationError(
          'Source and destination accounts must be distinct.',
          undefined,
          'SAME_ACCOUNT_TRANSFER'
        );
      }
      const amountBig = toPaisaBigInt(input.amountPaisa, 'amountPaisa');
      if (amountBig <= 0n) {
        throw new ValidationError('Transfer amount must be strictly positive.');
      }

      const transferredDate = input.transferredAt ?? todayIsoKarachi();

      const result = await prisma.$transaction(async (tx) => {
        // Lock both accounts in deterministic UUID ascending order to prevent concurrent deadlocks.
        const [firstLockId, secondLockId] =
          input.fromAccountId < input.toAccountId
            ? [input.fromAccountId, input.toAccountId]
            : [input.toAccountId, input.fromAccountId];
        await tx.$queryRaw`SELECT id FROM "payment_accounts" WHERE id = ${firstLockId}::uuid FOR UPDATE`;
        await tx.$queryRaw`SELECT id FROM "payment_accounts" WHERE id = ${secondLockId}::uuid FOR UPDATE`;

        const [fromAcc, toAcc] = await Promise.all([
          tx.paymentAccount.findUnique({ where: { id: input.fromAccountId } }),
          tx.paymentAccount.findUnique({ where: { id: input.toAccountId } }),
        ]);

        if (!fromAcc || !toAcc) {
          throw new NotFoundError('Source or destination payment account was not found.', 'ACCOUNT_NOT_FOUND');
        }
        if (!fromAcc.isActive || !toAcc.isActive) {
          throw new ConflictError(
            'Both source and destination payment accounts must be active.',
            undefined,
            'ACCOUNT_INACTIVE'
          );
        }
        if (fromAcc.balancePaisa < amountBig) {
          throw new ConflictError(
            `Insufficient balance in source account '${fromAcc.name}'. Available: ${fromAcc.balancePaisa} paisa.`,
            undefined,
            'INSUFFICIENT_ACCOUNT_BALANCE'
          );
        }

        const year = Number(transferredDate.slice(0, 4));
        const transferNumber = await generateNextDocumentNumber(tx, 'TRANSFER', year);

        const transfer = await tx.internalAccountTransfer.create({
          data: {
            transferNumber,
            fromAccountId: fromAcc.id,
            toAccountId: toAcc.id,
            amountPaisa: amountBig,
            reason: input.reason.trim(),
            transferredAt: isoDateToUtcDate(transferredDate),
            actorId: actor.userId,
            actorName: actor.name,
            idempotencyKey: input.idempotencyKey?.trim() || null,
          },
        });

        const newFromBalance = fromAcc.balancePaisa - amountBig;
        const newToBalance = toAcc.balancePaisa + amountBig;

        await tx.paymentAccount.update({
          where: { id: fromAcc.id },
          data: { balancePaisa: newFromBalance, version: { increment: 1 } },
        });
        await tx.paymentAccount.update({
          where: { id: toAcc.id },
          data: { balancePaisa: newToBalance, version: { increment: 1 } },
        });

        await tx.accountLedgerEntry.createMany({
          data: [
            {
              accountId: fromAcc.id,
              entryType: 'CREDIT',
              amountPaisa: amountBig,
              balanceAfterPaisa: newFromBalance,
              referenceType: 'TRANSFER',
              referenceId: transfer.id,
              description: `Transfer ${transferNumber} out to ${toAcc.name}: ${input.reason.trim()}`,
              postedAt: isoDateToUtcDate(transferredDate),
              actorId: actor.userId,
              actorName: actor.name,
            },
            {
              accountId: toAcc.id,
              entryType: 'DEBIT',
              amountPaisa: amountBig,
              balanceAfterPaisa: newToBalance,
              referenceType: 'TRANSFER',
              referenceId: transfer.id,
              description: `Transfer ${transferNumber} in from ${fromAcc.name}: ${input.reason.trim()}`,
              postedAt: isoDateToUtcDate(transferredDate),
              actorId: actor.userId,
              actorName: actor.name,
            },
          ],
        });

        await recordAuditEvent(tx, {
          actorId: actor.userId,
          actorName: actor.name,
          actorRole: actor.roleCode,
          action: 'INTERNAL_ACCOUNT_TRANSFER',
          entity: 'InternalAccountTransfer',
          entityId: transfer.id,
          eventType: 'account',
          details: {
            transferNumber,
            fromAccountId: fromAcc.id,
            fromAccountName: fromAcc.name,
            toAccountId: toAcc.id,
            toAccountName: toAcc.name,
            amountPaisa: serializePaisaDTO(amountBig),
            reason: input.reason.trim(),
          },
          ipAddress: actor.ipAddress,
          correlationId: actor.correlationId,
        });

        return { transfer, fromBalance: newFromBalance, toBalance: newToBalance };
      });

      return {
        statusCode: 201,
        body: {
          transfer: {
            id: result.transfer.id,
            publicId: result.transfer.publicId,
            transferNumber: result.transfer.transferNumber,
            fromAccountId: result.transfer.fromAccountId,
            toAccountId: result.transfer.toAccountId,
            amountPaisa: serializePaisaDTO(result.transfer.amountPaisa),
            reason: result.transfer.reason,
            transferredAt: utcDateToIsoDate(result.transfer.transferredAt),
            actorName: result.transfer.actorName,
          },
          fromAccountBalanceAfterPaisa: serializePaisaDTO(result.fromBalance),
          toAccountBalanceAfterPaisa: serializePaisaDTO(result.toBalance),
        },
      };
    },
  });
}

export async function reconcileAllPaymentAccounts(prisma: PrismaClient) {
  const accounts = await prisma.paymentAccount.findMany({ orderBy: { createdAt: 'asc' } });
  const results = [];
  let isAllReconciled = true;
  let totalLiquidPaisa = 0n;

  for (const acc of accounts) {
    const entries = await prisma.accountLedgerEntry.findMany({
      where: { accountId: acc.id },
      select: { entryType: true, amountPaisa: true },
    });
    let debits = 0n;
    let credits = 0n;
    for (const e of entries) {
      if (e.entryType === 'DEBIT') debits += e.amountPaisa;
      else credits += e.amountPaisa;
    }
    const ledgerClosing = acc.openingBalancePaisa + debits - credits;
    const discrepancy =
      acc.balancePaisa >= ledgerClosing
        ? acc.balancePaisa - ledgerClosing
        : ledgerClosing - acc.balancePaisa;
    if (discrepancy !== 0n) {
      isAllReconciled = false;
    }
    if (acc.isActive) {
      totalLiquidPaisa += acc.balancePaisa;
    }
    results.push({
      accountId: acc.id,
      name: acc.name,
      accountType: acc.accountType,
      isActive: acc.isActive,
      storedBalancePaisa: serializePaisaDTO(acc.balancePaisa),
      computedClosingBalancePaisa: serializePaisaDTO(ledgerClosing),
      discrepancyPaisa: serializePaisaDTO(discrepancy),
      isReconciled: discrepancy === 0n,
    });
  }

  return {
    isAllReconciled,
    totalActiveLiquidPaisa: serializePaisaDTO(totalLiquidPaisa),
    accounts: results,
  };
}
