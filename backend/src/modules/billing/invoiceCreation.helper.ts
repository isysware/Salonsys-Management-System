import type { Prisma } from '@prisma/client';
import { isoDateToUtcDate, todayIsoKarachi, utcDateToIsoDate } from '../../lib/dates.js';
import { serializePaisaDTO, toPaisaBigInt } from '../../lib/money.js';
import { ConflictError, NotFoundError, ValidationError } from '../../lib/errors.js';
import type { AuthenticatedActorContext } from '../../types/express.js';
import { recordAuditEvent, type PrismaTx } from '../audit/audit.service.js';
import { enqueueOutboxEvent } from '../integration/outbox.service.js';
import { computeFirstInvoiceBreakdown } from './financialMath.js';
import { generateNextDocumentNumber } from './sequence.helper.js';

export function serializeInvoiceSummaryDto(
  inv: {
    id: string;
    publicId: number;
    invoiceNumber: string;
    tenantId: string;
    subscriptionId: string | null;
    purpose: string;
    issueDate: Date;
    dueDate: Date;
    periodStart: Date;
    periodEnd: Date;
    subtotalPaisa: bigint;
    setupDiscountPaisa: bigint;
    subscriptionDiscountPaisa: bigint;
    discountPaisa: bigint;
    setupTaxPaisa: bigint;
    subscriptionTaxPaisa: bigint;
    taxPaisa: bigint;
    extraBranchesPaisa: bigint;
    taxRatePercent: number;
    isTaxInclusive: boolean;
    grossTotalPaisa: bigint;
    creditNotesTotalPaisa: bigint;
    paidAmountPaisa: bigint;
    setupFeeSettledPaisa: bigint;
    subscriptionSettledPaisa: bigint;
    outstandingPaisa: bigint;
    status: string;
    replacesInvoiceId: string | null;
    voidedAt: Date | null;
    voidReason: string | null;
    createdById: string | null;
    createdAt: Date;
    updatedAt: Date;
    tenant?: { id: string; name: string; slug: string; contractPlanCode: string } | null;
    createdBy?: { id: string; name: string } | null;
  },
  asOfDate = todayIsoKarachi()
) {
  const adjustedCollectiblePaisa = inv.grossTotalPaisa - inv.creditNotesTotalPaisa;
  const dueIso = utcDateToIsoDate(inv.dueDate);
  const isOverdue =
    inv.status !== 'VOIDED' &&
    inv.status !== 'PAID' &&
    inv.outstandingPaisa > 0n &&
    dueIso < asOfDate;

  return {
    id: inv.id,
    publicId: inv.publicId,
    invoiceNumber: inv.invoiceNumber,
    tenantId: inv.tenantId,
    tenantName: inv.tenant?.name ?? null,
    tenantSlug: inv.tenant?.slug ?? null,
    subscriptionId: inv.subscriptionId,
    purpose: inv.purpose,
    issueDate: utcDateToIsoDate(inv.issueDate),
    dueDate: dueIso,
    periodStart: utcDateToIsoDate(inv.periodStart),
    periodEnd: utcDateToIsoDate(inv.periodEnd),
    subtotalPaisa: serializePaisaDTO(inv.subtotalPaisa, 'subtotalPaisa'),
    setupDiscountPaisa: serializePaisaDTO(inv.setupDiscountPaisa, 'setupDiscountPaisa'),
    subscriptionDiscountPaisa: serializePaisaDTO(
      inv.subscriptionDiscountPaisa,
      'subscriptionDiscountPaisa'
    ),
    discountPaisa: serializePaisaDTO(inv.discountPaisa, 'discountPaisa'),
    setupTaxPaisa: serializePaisaDTO(inv.setupTaxPaisa, 'setupTaxPaisa'),
    subscriptionTaxPaisa: serializePaisaDTO(inv.subscriptionTaxPaisa, 'subscriptionTaxPaisa'),
    taxPaisa: serializePaisaDTO(inv.taxPaisa, 'taxPaisa'),
    extraBranchesPaisa: serializePaisaDTO(inv.extraBranchesPaisa, 'extraBranchesPaisa'),
    taxRatePercent: inv.taxRatePercent,
    isTaxInclusive: inv.isTaxInclusive,
    grossTotalPaisa: serializePaisaDTO(inv.grossTotalPaisa, 'grossTotalPaisa'),
    creditNotesTotalPaisa: serializePaisaDTO(inv.creditNotesTotalPaisa, 'creditNotesTotalPaisa'),
    adjustedCollectiblePaisa: serializePaisaDTO(
      adjustedCollectiblePaisa > 0n ? adjustedCollectiblePaisa : 0n,
      'adjustedCollectiblePaisa'
    ),
    paidAmountPaisa: serializePaisaDTO(inv.paidAmountPaisa, 'paidAmountPaisa'),
    setupFeeSettledPaisa: serializePaisaDTO(inv.setupFeeSettledPaisa, 'setupFeeSettledPaisa'),
    subscriptionSettledPaisa: serializePaisaDTO(
      inv.subscriptionSettledPaisa,
      'subscriptionSettledPaisa'
    ),
    outstandingPaisa: serializePaisaDTO(inv.outstandingPaisa, 'outstandingPaisa'),
    status: isOverdue && inv.status === 'ISSUED' ? 'OVERDUE' : inv.status,
    storedStatus: inv.status,
    isOverdue,
    replacesInvoiceId: inv.replacesInvoiceId,
    voidedAt: inv.voidedAt?.toISOString() ?? null,
    voidReason: inv.voidReason,
    createdById: inv.createdById,
    createdByName: inv.createdBy?.name ?? null,
    createdAt: inv.createdAt.toISOString(),
    updatedAt: inv.updatedAt.toISOString(),
  };
}

export async function createFirstInvoiceForSubscriptionTx(
  tx: PrismaTx,
  actor: AuthenticatedActorContext,
  subscriptionId: string,
  options?: {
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
  const existingActive = await tx.invoice.findFirst({
    where: {
      subscriptionId,
      purpose: 'FIRST_INVOICE',
      status: { not: 'VOIDED' },
    },
    include: {
      lines: { orderBy: { lineOrder: 'asc' } },
      tenant: { select: { id: true, name: true, slug: true, contractPlanCode: true } },
    },
  });
  if (existingActive) {
    throw new ConflictError(
      `An active initial invoice (${existingActive.invoiceNumber}) already exists for this subscription.`,
      { existingInvoiceId: existingActive.id, invoiceNumber: existingActive.invoiceNumber },
      'FIRST_INVOICE_ALREADY_EXISTS'
    );
  }

  const sub = await tx.subscription.findUnique({
    where: { id: subscriptionId },
    include: {
      tenant: true,
      planVersion: { include: { plan: true } },
      contractSnapshot: true,
    },
  });
  if (!sub) {
    throw new NotFoundError('Subscription was not found.', 'SUBSCRIPTION_NOT_FOUND');
  }

  if (options?.replacesInvoiceId) {
    const replaced = await tx.invoice.findUnique({
      where: { id: options.replacesInvoiceId },
    });
    if (!replaced || replaced.tenantId !== sub.tenantId || replaced.status !== 'VOIDED') {
      throw new ValidationError(
        'replacesInvoiceId must reference a VOIDED invoice belonging to the same tenant.'
      );
    }
  }

  const settings = await tx.systemSettings.findUnique({
    where: { singletonKey: 'DEFAULT' },
  });
  const taxCfg = (settings?.taxAndDiscountsJson ?? {}) as {
    defaultTaxRatePercent?: number;
    isTaxInclusiveDefault?: boolean;
    taxLabel?: string;
  };
  const taxRatePercent =
    typeof taxCfg.defaultTaxRatePercent === 'number' ? taxCfg.defaultTaxRatePercent : 0;
  const isTaxInclusive = Boolean(taxCfg.isTaxInclusiveDefault);
  const taxPolicyName = taxCfg.taxLabel;

  const issueDate = options?.issueDate ?? todayIsoKarachi();
  const dueDate = options?.dueDate ?? issueDate;
  const snapshot = sub.contractSnapshot;

  const agreedMonthlyPricePaisa =
    snapshot?.agreedMonthlyPricePaisa ??
    sub.customBasePricePaisa ??
    sub.planVersion.monthlyPricePaisa;
  const agreedSetupFeePaisa =
    options?.setupFeeWaived
      ? 0n
      : snapshot?.agreedSetupFeePaisa ?? sub.tenant.agreedSetupFeePaisa;
  const extraBranchUnit =
    snapshot?.extraBranchMonthlyPricePaisa ?? sub.tenant.extraBranchPricePaisa;

  const computed = computeFirstInvoiceBreakdown({
    planCode: sub.planCode,
    planName: sub.planVersion.name,
    planVersionId: sub.planVersionId,
    catalogSetupFeePaisa: sub.planVersion.setupFeePaisa,
    catalogMonthlyPricePaisa: sub.planVersion.monthlyPricePaisa,
    catalogAnnualPricePaisa: sub.planVersion.annualPricePaisa,
    agreedSetupFeePaisa,
    agreedMonthlyPricePaisa,
    agreedAnnualPricePaisa:
      sub.customBasePricePaisa === null ? snapshot?.agreedAnnualPricePaisa : agreedMonthlyPricePaisa * 12n,
    setupFeeWaived: options?.setupFeeWaived ?? snapshot?.setupFeeWaived ?? false,
    setupDiscountPaisa:
      options?.setupDiscountPaisa !== undefined
        ? toPaisaBigInt(options.setupDiscountPaisa, 'setupDiscountPaisa')
        : 0n,
    setupDiscountReason: options?.setupDiscountReason,
    subscriptionDiscountPaisa:
      options?.subscriptionDiscountPaisa !== undefined
        ? toPaisaBigInt(options.subscriptionDiscountPaisa, 'subscriptionDiscountPaisa')
        : sub.tenant.discountPaisa,
    subscriptionDiscountReason: options?.subscriptionDiscountReason,
    extraBranchesCount: sub.extraBranches,
    extraBranchUnitPricePaisa: extraBranchUnit,
    billingCycle: sub.billingCycle,
    billingAnchorType: sub.billingAnchorType,
    startDate: utcDateToIsoDate(sub.currentPeriodStart),
    periodEnd: utcDateToIsoDate(sub.currentPeriodEnd),
    issueDate,
    dueDate,
    taxRatePercent,
    isTaxInclusive,
    taxPolicyName,
    actorName: actor.name,
    customFirstPeriodPaisa:
      options?.customFirstPeriodPaisa !== undefined
        ? toPaisaBigInt(options.customFirstPeriodPaisa, 'customFirstPeriodPaisa')
        : undefined,
  });

  const issueYear = Number(issueDate.slice(0, 4));
  const invoiceNumber = await generateNextDocumentNumber(tx, 'INVOICE', issueYear);
  const idempotencyKey =
    options?.idempotencyKey?.trim() ||
    `first-inv:${sub.id}:${options?.replacesInvoiceId ?? 'initial'}`;

  const created = await tx.invoice.create({
    data: {
      invoiceNumber,
      tenantId: sub.tenantId,
      subscriptionId: sub.id,
      purpose: computed.purpose,
      issueDate: isoDateToUtcDate(computed.issueDate),
      dueDate: isoDateToUtcDate(computed.dueDate),
      periodStart: isoDateToUtcDate(computed.periodStart),
      periodEnd: isoDateToUtcDate(computed.periodEnd),
      subtotalPaisa: computed.subtotalPaisa,
      setupDiscountPaisa: computed.setupDiscountPaisa,
      subscriptionDiscountPaisa: computed.subscriptionDiscountPaisa,
      discountPaisa: computed.discountPaisa,
      setupTaxPaisa: computed.setupTaxPaisa,
      subscriptionTaxPaisa: computed.subscriptionTaxPaisa,
      taxPaisa: computed.taxPaisa,
      extraBranchesPaisa: computed.extraBranchesPaisa,
      taxRatePercent: computed.taxRatePercent,
      isTaxInclusive: computed.isTaxInclusive,
      grossTotalPaisa: computed.grossTotalPaisa,
      creditNotesTotalPaisa: 0n,
      paidAmountPaisa: 0n,
      setupFeeSettledPaisa: 0n,
      subscriptionSettledPaisa: 0n,
      outstandingPaisa: computed.grossTotalPaisa,
      status: computed.grossTotalPaisa === 0n ? 'PAID' : 'ISSUED',
      replacesInvoiceId: options?.replacesInvoiceId ?? null,
      pricingSnapshotJson: computed.pricingSnapshot as Prisma.InputJsonValue,
      idempotencyKey,
      createdById: actor.userId,
      lines: {
        create: computed.lines.map((line) => ({
          lineOrder: line.lineOrder,
          description: line.description,
          purpose: line.purpose,
          quantity: line.quantity,
          unitPricePaisa: line.unitPricePaisa,
          subtotalPaisa: line.subtotalPaisa,
          discountPaisa: line.discountPaisa,
          taxPaisa: line.taxPaisa,
          settledPaisa: 0n,
        })),
      },
    },
    include: {
      lines: { orderBy: { lineOrder: 'asc' } },
      tenant: { select: { id: true, name: true, slug: true, contractPlanCode: true } },
      createdBy: { select: { id: true, name: true } },
    },
  });

  await recordAuditEvent(tx, {
    actorId: actor.userId,
    actorName: actor.name,
    actorRole: actor.roleCode,
    action: 'INVOICE_ISSUED',
    entity: 'Invoice',
    entityId: created.id,
    eventType: 'billing',
    details: {
      invoiceNumber: created.invoiceNumber,
      tenantId: created.tenantId,
      subscriptionId: created.subscriptionId,
      purpose: created.purpose,
      grossTotalPaisa: serializePaisaDTO(created.grossTotalPaisa),
    },
    ipAddress: actor.ipAddress,
    correlationId: actor.correlationId,
  });

  return created;
}

/**
 * Synchronizes subscription lifecycle status, period progression, and scheduled plan changes
 * after an invoice is settled (via payment, proof verification, advance consumption, or credit note).
 */
export async function syncSubscriptionAndTenantAfterInvoiceSettlementTx(
  tx: PrismaTx,
  actor: AuthenticatedActorContext,
  tenantId: string,
  settledInvoice: {
    id: string;
    purpose: string;
    subscriptionId: string | null;
    periodStart: Date;
    periodEnd: Date;
    outstandingPaisa: bigint;
    status: string;
  }
) {
  if (settledInvoice.status !== 'PAID' || settledInvoice.outstandingPaisa > 0n) {
    return null;
  }

  const sub = await tx.subscription.findFirst({
    where: {
      ...(settledInvoice.subscriptionId ? { id: settledInvoice.subscriptionId } : { tenantId }),
      status: { in: ['PENDING', 'TRIALING', 'ACTIVE', 'GRACE', 'PAST_DUE'] },
    },
    include: {
      tenant: true,
      contractSnapshot: true,
    },
    orderBy: { createdAt: 'desc' },
  });

  if (!sub) return null;

  const invStartIso = utcDateToIsoDate(settledInvoice.periodStart);
  const invEndIso = utcDateToIsoDate(settledInvoice.periodEnd);
  const subEndIso = utcDateToIsoDate(sub.currentPeriodEnd);

  if (settledInvoice.purpose === 'FIRST_INVOICE' && sub.status === 'PENDING') {
    const updatedSub = await tx.subscription.update({
      where: { id: sub.id },
      data: {
        status: 'ACTIVE',
        graceUntil: null,
        version: { increment: 1 },
      },
    });

    if (sub.tenant.status !== 'ACTIVE') {
      await tx.tenant.update({
        where: { id: tenantId },
        data: { status: 'ACTIVE', version: { increment: 1 } },
      });
      await tx.tenantStatusHistory.create({
        data: {
          tenantId,
          previousStatus: sub.tenant.status,
          newStatus: 'ACTIVE',
          reason: `Activated upon settlement of initial invoice ${settledInvoice.id}`,
          changedById: actor.userId,
          changedByName: actor.name,
        },
      });
    }

    await tx.subscriptionLifecycleHistory.create({
      data: {
        subscriptionId: sub.id,
        tenantId,
        action: 'REACTIVATE',
        previousStatus: sub.status,
        newStatus: 'ACTIVE',
        previousPeriodEnd: sub.currentPeriodEnd,
        newPeriodEnd: sub.currentPeriodEnd,
        reason: `Initial subscription activated on settlement of invoice ${settledInvoice.id}`,
        actorId: actor.userId,
        actorName: actor.name,
      },
    });

    await enqueueOutboxEvent(tx, {
      aggregateType: 'Tenant',
      aggregateId: tenantId,
      eventType: 'entitlements.updated',
      correlationId: actor.correlationId,
      payload: {
        platformTenantId: tenantId,
        subscriptionId: sub.id,
        effectiveSubscriptionStatus: 'ACTIVE',
        effectiveTenantStatus: 'ACTIVE',
        allowedModules: sub.contractSnapshot?.allowedModules ?? [],
      },
    });

    return updatedSub;
  }

  const isNextCycleRenewal =
    (settledInvoice.purpose === 'MONTHLY_RENEWAL' ||
      settledInvoice.purpose === 'ANNUAL_SUBSCRIPTION') &&
    invStartIso >= subEndIso &&
    invEndIso > subEndIso;

  if (isNextCycleRenewal) {
    const pendingScheduled = await tx.subscriptionScheduledChange.findFirst({
      where: { subscriptionId: sub.id, status: 'PENDING', changeKind: 'PLAN_CHANGE' },
      include: { targetPlanVersion: { include: { entitlements: true, quota: true } } },
    });

    let nextPlanCode = sub.planCode;
    let nextPlanVersionId = sub.planVersionId;
    let nextExtraBranches = sub.extraBranches;
    let nextContractMonthly = sub.contractMonthlyPaisa;
    let nextAllowedModules = sub.contractSnapshot?.allowedModules ?? [];

    if (pendingScheduled?.targetPlanVersion && pendingScheduled.targetPlanCode) {
      nextPlanCode = pendingScheduled.targetPlanCode;
      nextPlanVersionId = pendingScheduled.targetPlanVersion.id;
      nextExtraBranches = pendingScheduled.targetExtraBranches ?? sub.extraBranches;
      const baseMonthly =
        pendingScheduled.targetMonthlyPaisa ?? pendingScheduled.targetPlanVersion.monthlyPricePaisa;
      nextContractMonthly =
        baseMonthly +
        BigInt(nextExtraBranches) * pendingScheduled.targetPlanVersion.extraBranchMonthlyPricePaisa;
      nextAllowedModules = pendingScheduled.targetPlanVersion.entitlements
        .filter((e) => e.isEnabled)
        .map((e) => e.featureKey);

      await tx.subscriptionScheduledChange.update({
        where: { id: pendingScheduled.id },
        data: { status: 'APPLIED', appliedAt: new Date() },
      });

      if (sub.contractSnapshot) {
        await tx.subscriptionContractSnapshot.update({
          where: { id: sub.contractSnapshot.id },
          data: {
            planVersionId: nextPlanVersionId,
            planCode: nextPlanCode,
            allowedModules: nextAllowedModules,
            maxBranches:
              pendingScheduled.targetPlanVersion.quota?.maxBranches ??
              pendingScheduled.targetPlanVersion.includedBranches,
            maxStaff: pendingScheduled.targetPlanVersion.quota?.maxStaff ?? 8,
            maxDevices: pendingScheduled.targetPlanVersion.quota?.maxDevices ?? 1,
            agreedMonthlyPricePaisa: baseMonthly,
            agreedAnnualPricePaisa: pendingScheduled.targetPlanVersion.annualPricePaisa,
            extraBranchMonthlyPricePaisa:
              pendingScheduled.targetPlanVersion.extraBranchMonthlyPricePaisa,
          },
        });
      }

      await tx.tenant.update({
        where: { id: tenantId },
        data: {
          contractPlanCode: nextPlanCode,
          contractPlanVersionId: nextPlanVersionId,
          contractMonthlyPaisa: nextContractMonthly,
          extraBranchPricePaisa: pendingScheduled.targetPlanVersion.extraBranchMonthlyPricePaisa,
          version: { increment: 1 },
        },
      });
    }

    const updatedSub = await tx.subscription.update({
      where: { id: sub.id },
      data: {
        status: 'ACTIVE',
        graceUntil: null,
        planCode: nextPlanCode,
        planVersionId: nextPlanVersionId,
        extraBranches: nextExtraBranches,
        contractMonthlyPaisa: nextContractMonthly,
        currentPeriodStart: settledInvoice.periodStart,
        currentPeriodEnd: settledInvoice.periodEnd,
        version: { increment: 1 },
      },
    });

    if (sub.tenant.status !== 'ACTIVE') {
      await tx.tenant.update({
        where: { id: tenantId },
        data: { status: 'ACTIVE', version: { increment: 1 } },
      });
      await tx.tenantStatusHistory.create({
        data: {
          tenantId,
          previousStatus: sub.tenant.status,
          newStatus: 'ACTIVE',
          reason: `Renewal settled (${invStartIso} to ${invEndIso})`,
          changedById: actor.userId,
          changedByName: actor.name,
        },
      });
    }

    await tx.subscriptionLifecycleHistory.create({
      data: {
        subscriptionId: sub.id,
        tenantId,
        action: 'REACTIVATE',
        previousStatus: sub.status,
        newStatus: 'ACTIVE',
        previousPeriodEnd: sub.currentPeriodEnd,
        newPeriodEnd: settledInvoice.periodEnd,
        reason: `Renewal cycle extended on payment of invoice ${settledInvoice.id}`,
        actorId: actor.userId,
        actorName: actor.name,
      },
    });

    await enqueueOutboxEvent(tx, {
      aggregateType: 'Tenant',
      aggregateId: tenantId,
      eventType: 'entitlements.updated',
      correlationId: actor.correlationId,
      payload: {
        platformTenantId: tenantId,
        subscriptionId: sub.id,
        effectiveSubscriptionStatus: 'ACTIVE',
        effectiveTenantStatus: 'ACTIVE',
        periodStart: invStartIso,
        periodEnd: invEndIso,
        allowedModules: nextAllowedModules,
      },
    });

    return updatedSub;
  }

  if (sub.status === 'GRACE' || sub.status === 'PAST_DUE') {
    const openInvoicesCount = await tx.invoice.count({
      where: {
        tenantId,
        status: { not: 'VOIDED' },
        outstandingPaisa: { gt: 0n },
      },
    });
    if (openInvoicesCount === 0) {
      const updatedSub = await tx.subscription.update({
        where: { id: sub.id },
        data: {
          status: 'ACTIVE',
          graceUntil: null,
          version: { increment: 1 },
        },
      });
      if (sub.tenant.status === 'PAST_DUE' || sub.tenant.status === 'TRIAL') {
        await tx.tenant.update({
          where: { id: tenantId },
          data: { status: 'ACTIVE', version: { increment: 1 } },
        });
        await tx.tenantStatusHistory.create({
          data: {
            tenantId,
            previousStatus: sub.tenant.status,
            newStatus: 'ACTIVE',
            reason: `Arrears cleared on settlement of invoice ${settledInvoice.id}`,
            changedById: actor.userId,
            changedByName: actor.name,
          },
        });
      }
      await tx.subscriptionLifecycleHistory.create({
        data: {
          subscriptionId: sub.id,
          tenantId,
          action: 'REACTIVATE',
          previousStatus: sub.status,
          newStatus: 'ACTIVE',
          previousPeriodEnd: sub.currentPeriodEnd,
          newPeriodEnd: sub.currentPeriodEnd,
          reason: `Arrears cleared on settlement of invoice ${settledInvoice.id}`,
          actorId: actor.userId,
          actorName: actor.name,
        },
      });
      await enqueueOutboxEvent(tx, {
        aggregateType: 'Tenant',
        aggregateId: tenantId,
        eventType: 'entitlements.updated',
        correlationId: actor.correlationId,
        payload: {
          platformTenantId: tenantId,
          subscriptionId: sub.id,
          effectiveSubscriptionStatus: 'ACTIVE',
          effectiveTenantStatus: 'ACTIVE',
          allowedModules: sub.contractSnapshot?.allowedModules ?? [],
        },
      });
      return updatedSub;
    }
  }

  return null;
}
