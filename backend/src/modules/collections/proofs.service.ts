import { randomUUID } from 'node:crypto';
import { PaymentProofStatus, Prisma, type PrismaClient } from '@prisma/client';
import { todayIsoKarachi } from '../../lib/dates.js';
import { serializePaisaDTO, toPaisaBigInt } from '../../lib/money.js';
import { ConflictError, NotFoundError, ValidationError } from '../../lib/errors.js';
import type { AuthenticatedActorContext } from '../../types/express.js';
import { recordAuditEvent } from '../audit/audit.service.js';
import { generateNextDocumentNumber } from '../billing/sequence.helper.js';
import { applyClearedFundsAndSyncTx, serializePaymentDto } from './payments.service.js';
import { readPrivateProofSlip, storePrivateProofSlip } from './proofStorage.service.js';

export function serializeProofDto(p: {
  id: string;
  publicId: number;
  tenantId: string;
  claimedAmountPaisa: bigint;
  bankName: string;
  referenceNumber: string;
  slipUrl: string;
  storageDriver: string | null;
  mimeType: string | null;
  fileSizeBytes: number | null;
  fileSha256: string | null;
  submittedAt: Date;
  status: PaymentProofStatus;
  verifiedAccountId: string | null;
  verifiedAt: Date | null;
  verifiedByName: string | null;
  rejectionReason: string | null;
  rejectedAt: Date | null;
  tenant?: { id: string; name: string; slug: string } | null;
}) {
  return {
    id: p.id,
    publicId: p.publicId,
    tenantId: p.tenantId,
    tenantName: p.tenant?.name ?? null,
    claimedAmountPaisa: serializePaisaDTO(p.claimedAmountPaisa, 'claimedAmountPaisa'),
    bankName: p.bankName,
    referenceNumber: p.referenceNumber,
    slipUrl: p.slipUrl,
    storageDriver: p.storageDriver,
    mimeType: p.mimeType,
    fileSizeBytes: p.fileSizeBytes,
    fileSha256: p.fileSha256,
    submittedAt: p.submittedAt.toISOString(),
    status: p.status,
    verifiedAccountId: p.verifiedAccountId,
    verifiedAt: p.verifiedAt?.toISOString() ?? null,
    verifiedByName: p.verifiedByName,
    rejectionReason: p.rejectionReason,
    rejectedAt: p.rejectedAt?.toISOString() ?? null,
  };
}

export async function listPaymentProofs(
  prisma: PrismaClient,
  query: { page: number; pageSize: number; status?: PaymentProofStatus; tenantId?: string }
) {
  const where: Prisma.PaymentProofWhereInput = {};
  if (query.status) where.status = query.status;
  if (query.tenantId) where.tenantId = query.tenantId;

  const skip = (query.page - 1) * query.pageSize;
  const [total, items] = await prisma.$transaction([
    prisma.paymentProof.count({ where }),
    prisma.paymentProof.findMany({
      where,
      skip,
      take: query.pageSize,
      orderBy: { submittedAt: 'desc' },
      include: { tenant: { select: { id: true, name: true, slug: true } } },
    }),
  ]);

  return {
    items: items.map(serializeProofDto),
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    },
  };
}

export async function submitPaymentProof(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  input: {
    tenantId: string;
    claimedAmountPaisa: number;
    bankName: string;
    referenceNumber: string;
    fileName: string;
    declaredMimeType?: string;
    contentBase64: string;
  }
) {
  const claimedBig = toPaisaBigInt(input.claimedAmountPaisa, 'claimedAmountPaisa');
  if (claimedBig <= 0n) {
    throw new ValidationError('Claimed payment proof amount must be strictly positive.');
  }

  const tenant = await prisma.tenant.findUnique({ where: { id: input.tenantId } });
  if (!tenant) {
    throw new NotFoundError('Tenant was not found.', 'TENANT_NOT_FOUND');
  }

  const proofId = randomUUID();
  const stored = await storePrivateProofSlip({
    proofId,
    originalFileName: input.fileName,
    declaredMimeType: input.declaredMimeType,
    contentBase64: input.contentBase64,
  });

  const existingDuplicate = await prisma.paymentProof.findFirst({
    where: {
      tenantId: input.tenantId,
      OR: [
        { fileSha256: stored.fileSha256, status: { in: ['PENDING_VERIFICATION', 'VERIFIED'] } },
        {
          referenceNumber: input.referenceNumber.trim(),
          status: { in: ['PENDING_VERIFICATION', 'VERIFIED'] },
        },
      ],
    },
  });
  if (existingDuplicate) {
    throw new ConflictError(
      'Duplicate payment proof detected (matching file hash or active reference number already submitted for this tenant).',
      { existingProofId: existingDuplicate.id },
      'DUPLICATE_PAYMENT_PROOF'
    );
  }

  const slipUrl = `/api/v1/payment-proofs/${proofId}/document`;

  const created = await prisma.$transaction(async (tx) => {
    const row = await tx.paymentProof.create({
      data: {
        id: proofId,
        tenantId: tenant.id,
        claimedAmountPaisa: claimedBig,
        bankName: input.bankName.trim(),
        referenceNumber: input.referenceNumber.trim(),
        slipUrl,
        storageDriver: stored.storageDriver,
        storageKey: stored.storageKey,
        originalFileName: stored.originalFileName,
        mimeType: stored.mimeType,
        fileSizeBytes: stored.fileSizeBytes,
        fileSha256: stored.fileSha256,
        status: 'PENDING_VERIFICATION',
      },
      include: { tenant: { select: { id: true, name: true, slug: true } } },
    });

    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: 'PAYMENT_PROOF_SUBMITTED',
      entity: 'PaymentProof',
      entityId: row.id,
      eventType: 'payment',
      details: {
        tenantId: tenant.id,
        claimedAmountPaisa: serializePaisaDTO(claimedBig),
        referenceNumber: row.referenceNumber,
        fileSha256: stored.fileSha256,
      },
      ipAddress: actor.ipAddress,
      correlationId: actor.correlationId,
    });

    return row;
  });

  return serializeProofDto(created);
}

export async function getPaymentProofDetail(prisma: PrismaClient, proofId: string) {
  const row = await prisma.paymentProof.findUnique({
    where: { id: proofId },
    include: {
      tenant: { select: { id: true, name: true, slug: true } },
      createdPayment: {
        select: { id: true, receiptNumber: true, status: true, amountPaisa: true },
      },
    },
  });
  if (!row) {
    throw new NotFoundError('Payment proof was not found.', 'PAYMENT_PROOF_NOT_FOUND');
  }
  return {
    ...serializeProofDto(row),
    originalFileName: row.originalFileName,
    createdPayment: row.createdPayment
      ? {
          id: row.createdPayment.id,
          receiptNumber: row.createdPayment.receiptNumber,
          status: row.createdPayment.status,
          amountPaisa: serializePaisaDTO(row.createdPayment.amountPaisa),
        }
      : null,
  };
}

export async function getPaymentProofDocumentBuffer(prisma: PrismaClient, proofId: string) {
  const row = await prisma.paymentProof.findUnique({ where: { id: proofId } });
  if (!row) {
    throw new NotFoundError('Payment proof was not found.', 'PAYMENT_PROOF_NOT_FOUND');
  }
  if (!row.storageKey) {
    throw new NotFoundError('Payment proof has no stored binary slip.', 'PROOF_FILE_MISSING');
  }
  const buffer = await readPrivateProofSlip(row.storageKey);
  return {
    buffer,
    mimeType: row.mimeType || 'application/octet-stream',
    fileName: row.originalFileName || row.storageKey,
  };
}

export async function verifyPaymentProof(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  proofId: string,
  input: {
    receivingAccountId: string;
    paymentDate?: string;
    notes?: string;
  }
) {
  const paymentDate = input.paymentDate ?? todayIsoKarachi();

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "payment_proofs" WHERE id = ${proofId}::uuid FOR UPDATE`;
    const proof = await tx.paymentProof.findUnique({
      where: { id: proofId },
      include: { tenant: true },
    });
    if (!proof) {
      throw new NotFoundError('Payment proof was not found.', 'PAYMENT_PROOF_NOT_FOUND');
    }
    if (proof.status !== 'PENDING_VERIFICATION') {
      throw new ConflictError(
        `Payment proof is already ${proof.status} and cannot be verified twice.`,
        undefined,
        'PROOF_ALREADY_PROCESSED'
      );
    }

    await tx.$queryRaw`
      SELECT id FROM "payment_accounts" WHERE id = ${input.receivingAccountId}::uuid FOR UPDATE
    `;
    const account = await tx.paymentAccount.findUnique({
      where: { id: input.receivingAccountId },
    });
    if (!account) {
      throw new NotFoundError('Target payment account was not found.', 'ACCOUNT_NOT_FOUND');
    }
    if (!account.isActive) {
      throw new ConflictError(`Receiving account '${account.name}' is inactive.`, undefined, 'ACCOUNT_INACTIVE');
    }

    const dupRef = await tx.payment.findFirst({
      where: {
        accountId: account.id,
        referenceNumber: proof.referenceNumber,
        status: { not: 'REVERSED' },
      },
    });
    if (dupRef) {
      throw new ConflictError(
        `Reference number '${proof.referenceNumber}' already exists on account '${account.name}'.`,
        undefined,
        'DUPLICATE_PAYMENT_REFERENCE'
      );
    }

    const updatedProof = await tx.paymentProof.update({
      where: { id: proof.id },
      data: {
        status: 'VERIFIED',
        verifiedAccountId: account.id,
        verifiedAt: new Date(),
        verifiedById: actor.userId,
        verifiedByName: actor.name,
      },
      include: { tenant: { select: { id: true, name: true, slug: true } } },
    });

    const year = Number(paymentDate.slice(0, 4));
    const receiptNumber = await generateNextDocumentNumber(tx, 'RECEIPT', year);

    const createdPayment = await tx.payment.create({
      data: {
        receiptNumber,
        tenantId: proof.tenantId,
        accountId: account.id,
        amountPaisa: proof.claimedAmountPaisa,
        refundedAmountPaisa: 0n,
        paymentDate: new Date(`${paymentDate}T00:00:00.000Z`),
        method: 'BANK_TRANSFER',
        referenceNumber: proof.referenceNumber,
        proofId: proof.id,
        status: 'CLEARED',
        isAdvanceDeposit: false,
        notes: input.notes?.trim() || `Verified proof ${proof.referenceNumber}`,
        idempotencyKey: `proof-verify:${proof.id}`,
        clearedAt: new Date(),
        createdById: actor.userId,
      },
      include: {
        tenant: { select: { id: true, name: true, slug: true } },
        account: { select: { id: true, name: true, accountType: true } },
      },
    });

    const newAccBalance = account.balancePaisa + proof.claimedAmountPaisa;
    await tx.paymentAccount.update({
      where: { id: account.id },
      data: { balancePaisa: newAccBalance, version: { increment: 1 } },
    });

    await tx.accountLedgerEntry.create({
      data: {
        accountId: account.id,
        entryType: 'DEBIT',
        amountPaisa: proof.claimedAmountPaisa,
        balanceAfterPaisa: newAccBalance,
        referenceType: 'PAYMENT',
        referenceId: createdPayment.id,
        description: `Verified proof deposit ${receiptNumber} (${proof.tenant.name})`,
        postedAt: new Date(`${paymentDate}T00:00:00.000Z`),
        actorId: actor.userId,
        actorName: actor.name,
      },
    });

    // Allocate using canonical FIFO + SETUP_FIRST breakdown (resolves frontend proof setupFeeSettledPaisa gap).
    const allocSummary = await applyClearedFundsAndSyncTx(tx, actor, {
      paymentId: createdPayment.id,
      tenantId: proof.tenantId,
      availableAmountPaisa: proof.claimedAmountPaisa,
      paymentDate,
      receiptNumber,
      autoAllocateFifo: true,
      depositSurplusToAdvance: true,
    });

    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: 'PAYMENT_PROOF_VERIFIED',
      entity: 'PaymentProof',
      entityId: proof.id,
      eventType: 'payment',
      details: {
        proofId: proof.id,
        paymentId: createdPayment.id,
        receiptNumber,
        accountId: account.id,
        amountPaisa: serializePaisaDTO(proof.claimedAmountPaisa),
        allocationsCount: allocSummary.allocationsCreated.length,
        depositedAdvancePaisa: serializePaisaDTO(allocSummary.depositedAdvancePaisa),
      },
      ipAddress: actor.ipAddress,
      correlationId: actor.correlationId,
    });

    return {
      proof: serializeProofDto(updatedProof),
      payment: serializePaymentDto(createdPayment),
      allocations: allocSummary.allocationsCreated,
      depositedAdvancePaisa: serializePaisaDTO(allocSummary.depositedAdvancePaisa),
    };
  });
}

export async function rejectPaymentProof(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  proofId: string,
  reason: string
) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "payment_proofs" WHERE id = ${proofId}::uuid FOR UPDATE`;
    const proof = await tx.paymentProof.findUnique({ where: { id: proofId } });
    if (!proof) {
      throw new NotFoundError('Payment proof was not found.', 'PAYMENT_PROOF_NOT_FOUND');
    }
    if (proof.status !== 'PENDING_VERIFICATION') {
      throw new ConflictError(
        `Payment proof is already ${proof.status} and cannot be rejected.`,
        undefined,
        'PROOF_ALREADY_PROCESSED'
      );
    }

    const updated = await tx.paymentProof.update({
      where: { id: proof.id },
      data: {
        status: 'REJECTED',
        rejectionReason: reason.trim(),
        rejectedAt: new Date(),
        rejectedById: actor.userId,
      },
      include: { tenant: { select: { id: true, name: true, slug: true } } },
    });

    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: 'PAYMENT_PROOF_REJECTED',
      entity: 'PaymentProof',
      entityId: proof.id,
      eventType: 'payment',
      details: {
        tenantId: proof.tenantId,
        referenceNumber: proof.referenceNumber,
        reason: reason.trim(),
      },
      ipAddress: actor.ipAddress,
      correlationId: actor.correlationId,
    });

    return serializeProofDto(updated);
  });
}
