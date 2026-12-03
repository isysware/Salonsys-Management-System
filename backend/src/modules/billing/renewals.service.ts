import { Prisma, type BillingCycle, type PrismaClient } from '@prisma/client';
import {
  addDays,
  calculateDaysBetween,
  isoDateToUtcDate,
  todayIsoKarachi,
  utcDateToIsoDate,
} from '../../lib/dates.js';
import { serializePaisaDTO, toPaisaBigInt } from '../../lib/money.js';
import { ConflictError, NotFoundError, ValidationError } from '../../lib/errors.js';
import type { AuthenticatedActorContext } from '../../types/express.js';
import { recordAuditEvent, type PrismaTx } from '../audit/audit.service.js';
import { runWithIdempotency } from '../integration/outbox.service.js';
import { resolveEffectivePlanVersion } from '../plans/plans.service.js';
import {
  computeRenewalInvoiceBreakdown,
  type ComputedRenewalInvoice,
} from './financialMath.js';
import { serializeInvoiceSummaryDto } from './invoiceCreation.helper.js';
import { generateNextDocumentNumber } from './sequence.helper.js';

export interface RenewalEvalInput {
  subscriptionId: string;
  asOfDate?: string;
  issueDate?: string;
  dueDate?: string;
  billingCycle?: BillingCycle;
  customDiscountPaisa?: number;
  customDiscountReason?: string;
  leadTimeDays?: number;
  ignoreHold?: boolean;
  replacesInvoiceId?: string;
}

const BATCH_ADVISORY_LOCK_KEY = 40829104;

async function evaluateRenewalPlanAndPricing(
  tx: PrismaClient | PrismaTx,
  input: RenewalEvalInput,
  actorName: string
) {
  const asOfDate = input.asOfDate ?? todayIsoKarachi();
  const issueDate = input.issueDate ?? asOfDate;
  const leadTimeDays = input.leadTimeDays ?? 7;

  const sub = await tx.subscription.findUnique({
    where: { id: input.subscriptionId },
    include: {
      tenant: true,
      planVersion: { include: { plan: true } },
      contractSnapshot: true,
      temporaryDiscounts: {
        where: { isActive: true },
        orderBy: { createdAt: 'desc' },
        take: 1,
      },
      scheduledChanges: {
        where: { status: 'PENDING' },
        include: { targetPlanVersion: { include: { plan: true } } },
        orderBy: { createdAt: 'desc' },
        take: 1,
      },
    },
  });

  if (!sub) {
    throw new NotFoundError('Subscription was not found.', 'SUBSCRIPTION_NOT_FOUND');
  }

  const eligibleStatuses = new Set(['ACTIVE', 'TRIALING', 'GRACE', 'PAST_DUE']);
  if (!eligibleStatuses.has(sub.status)) {
    throw new ConflictError(
      `Subscription in status '${sub.status}' is not eligible for renewal billing.`,
      undefined,
      'SUBSCRIPTION_NOT_RENEWABLE'
    );
  }

  if (sub.manualHold && !input.ignoreHold) {
    throw new ConflictError(
      'Subscription is placed on manual administrative hold and cannot be billed for renewal.',
      undefined,
      'SUBSCRIPTION_ON_HOLD'
    );
  }

  const targetCycle = input.billingCycle ?? sub.billingCycle;
  const nextStartIso = utcDateToIsoDate(sub.currentPeriodEnd);

  const pendingChange = sub.scheduledChanges[0] ?? null;
  let effectivePlanVersion = sub.planVersion;
  let effectivePlanCode = sub.planCode;
  let scheduledChangeInput: Parameters<typeof computeRenewalInvoiceBreakdown>[0]['scheduledChange'] =
    null;

  if (pendingChange && pendingChange.changeKind === 'PLAN_CHANGE') {
    let targetVer = pendingChange.targetPlanVersion;
    if (!targetVer && pendingChange.targetPlanCode) {
      const targetPlan = await tx.plan.findUnique({
        where: { code: pendingChange.targetPlanCode },
        include: {
          versions: { include: { plan: true, entitlements: true, quota: true } },
          currentVersion: { include: { plan: true, entitlements: true, quota: true } },
        },
      });
      const resolvedPlanVer =
        (targetPlan ? resolveEffectivePlanVersion(targetPlan.versions, nextStartIso) : null) ??
        targetPlan?.currentVersion ??
        null;
      targetVer = resolvedPlanVer ? { ...resolvedPlanVer, plan: targetPlan! } : null;
    }
    if (targetVer) {
      effectivePlanVersion = { ...targetVer, plan: sub.planVersion.plan };
      effectivePlanCode = pendingChange.targetPlanCode ?? sub.planCode;
      scheduledChangeInput = {
        targetPlanCode: pendingChange.targetPlanCode,
        targetPlanVersionId: targetVer.id,
        targetExtraBranches: pendingChange.targetExtraBranches,
        targetMonthlyPaisa: pendingChange.targetMonthlyPaisa,
        effectivePlanMonthlyPaisa: targetVer.monthlyPricePaisa,
        effectivePlanAnnualPaisa: targetVer.annualPricePaisa,
      };
    }
  }

  const settings = await tx.systemSettings.findUnique({
    where: { singletonKey: 'DEFAULT' },
  });
  const taxCfg = (settings?.taxAndDiscountsJson ?? {}) as {
    defaultTaxRatePercent?: number;
    isTaxInclusiveDefault?: boolean;
  };
  const taxRatePercent =
    typeof taxCfg.defaultTaxRatePercent === 'number' ? taxCfg.defaultTaxRatePercent : 0;
  const isTaxInclusive = Boolean(taxCfg.isTaxInclusiveDefault);

  const activeDisc = sub.temporaryDiscounts[0] ?? null;
  const computed: ComputedRenewalInvoice = computeRenewalInvoiceBreakdown({
    tenantId: sub.tenantId,
    currentPeriodStart: utcDateToIsoDate(sub.currentPeriodStart),
    currentPeriodEnd: nextStartIso,
    billingCycle: targetCycle,
    billingAnchorType: sub.billingAnchorType,
    contractMonthlyPaisa: sub.contractMonthlyPaisa,
    customBasePricePaisa: sub.customBasePricePaisa,
    extraBranches: sub.extraBranches,
    extraBranchUnitPricePaisa:
      sub.contractSnapshot?.extraBranchMonthlyPricePaisa ?? sub.tenant.extraBranchPricePaisa,
    effectivePlanCode,
    effectivePlanName: effectivePlanVersion.name,
    effectivePlanVersionId: effectivePlanVersion.id,
    effectivePlanMonthlyPaisa: effectivePlanVersion.monthlyPricePaisa,
    effectivePlanAnnualPaisa: effectivePlanVersion.annualPricePaisa,
    scheduledChange: scheduledChangeInput,
    activeDiscount: activeDisc
      ? {
          discountType: activeDisc.discountType,
          discountPaisa: activeDisc.discountPaisa,
          percentValue: activeDisc.percentValue,
          startDate: utcDateToIsoDate(activeDisc.startDate),
          endDate: utcDateToIsoDate(activeDisc.endDate),
          reason: activeDisc.reason,
        }
      : null,
    customDiscountPaisa:
      input.customDiscountPaisa !== undefined
        ? toPaisaBigInt(input.customDiscountPaisa, 'customDiscountPaisa')
        : undefined,
    customDiscountReason: input.customDiscountReason,
    issueDate,
    dueDate: input.dueDate,
    taxRatePercent,
    isTaxInclusive,
    actorName,
  });

  const existingRenewal = await tx.invoice.findFirst({
    where: {
      tenantId: sub.tenantId,
      purpose: computed.purpose,
      periodStart: isoDateToUtcDate(computed.periodStart),
      periodEnd: isoDateToUtcDate(computed.periodEnd),
      status: { not: 'VOIDED' },
    },
    include: {
      tenant: { select: { id: true, name: true, slug: true, contractPlanCode: true } },
    },
  });

  const daysUntilRenewal = calculateDaysBetween(asOfDate, computed.periodStart);
  const isWithinLeadTime = computed.periodStart <= asOfDate || daysUntilRenewal <= leadTimeDays;

  return {
    sub,
    computed,
    existingRenewal,
    daysUntilRenewal: computed.periodStart < asOfDate ? -calculateDaysBetween(computed.periodStart, asOfDate) : daysUntilRenewal,
    isWithinLeadTime,
    asOfDate,
  };
}

export async function previewSingleRenewal(
  prisma: PrismaClient,
  input: RenewalEvalInput,
  actorName: string
) {
  const { sub, computed, existingRenewal, daysUntilRenewal, isWithinLeadTime } =
    await evaluateRenewalPlanAndPricing(prisma, input, actorName);

  return {
    subscriptionId: sub.id,
    tenantId: sub.tenantId,
    tenantName: sub.tenant.name,
    billingCycle: computed.billingCycle,
    purpose: computed.purpose,
    periodStart: computed.periodStart,
    periodEnd: computed.periodEnd,
    issueDate: computed.issueDate,
    dueDate: computed.dueDate,
    daysUntilRenewal,
    isWithinLeadTime,
    autoRenew: sub.autoRenew,
    manualHold: sub.manualHold,
    isAlreadyBilled: Boolean(existingRenewal),
    existingInvoice: existingRenewal ? serializeInvoiceSummaryDto(existingRenewal) : null,
    setupFeePaisa: 0,
    baseSubscriptionPaisa: serializePaisaDTO(computed.baseSubscriptionPaisa, 'baseSubscriptionPaisa'),
    extraBranchesCount: computed.extraBranchesCount,
    extraBranchesPaisa: serializePaisaDTO(computed.extraBranchesPaisa, 'extraBranchesPaisa'),
    discountPaisa: serializePaisaDTO(computed.discountPaisa, 'discountPaisa'),
    discountReason: computed.discountReason,
    taxPaisa: serializePaisaDTO(computed.taxPaisa, 'taxPaisa'),
    taxRatePercent: computed.taxRatePercent,
    isTaxInclusive: computed.isTaxInclusive,
    grossTotalPaisa: serializePaisaDTO(computed.grossTotalPaisa, 'grossTotalPaisa'),
    lines: computed.lines.map((l) => ({
      lineOrder: l.lineOrder,
      description: l.description,
      purpose: l.purpose,
      quantity: l.quantity,
      unitPricePaisa: serializePaisaDTO(l.unitPricePaisa),
      subtotalPaisa: serializePaisaDTO(l.subtotalPaisa),
      discountPaisa: serializePaisaDTO(l.discountPaisa),
      taxPaisa: serializePaisaDTO(l.taxPaisa),
    })),
  };
}

export async function createRenewalInvoiceInsideTx(
  tx: PrismaTx,
  actor: AuthenticatedActorContext,
  input: RenewalEvalInput & { idempotencyKey?: string }
) {
  const { sub, computed, existingRenewal } = await evaluateRenewalPlanAndPricing(
    tx,
    input,
    actor.name
  );

  if (existingRenewal) {
    throw new ConflictError(
      `Renewal invoice (${existingRenewal.invoiceNumber}) already generated for ${computed.periodStart} to ${computed.periodEnd}.`,
      { existingInvoiceId: existingRenewal.id, invoiceNumber: existingRenewal.invoiceNumber },
      'RENEWAL_ALREADY_GENERATED'
    );
  }

  if (input.replacesInvoiceId) {
    const replaced = await tx.invoice.findUnique({ where: { id: input.replacesInvoiceId } });
    if (!replaced || replaced.tenantId !== sub.tenantId || replaced.status !== 'VOIDED') {
      throw new ValidationError(
        'replacesInvoiceId must reference a VOIDED invoice belonging to the same tenant.'
      );
    }
  }

  const issueYear = Number(computed.issueDate.slice(0, 4));
  const invoiceNumber = await generateNextDocumentNumber(tx, 'INVOICE', issueYear);
  const idempotencyKey =
    input.idempotencyKey?.trim() ||
    `${computed.naturalDeduplicationKey}:${input.replacesInvoiceId ?? 'std'}`;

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
      setupDiscountPaisa: 0n,
      subscriptionDiscountPaisa: computed.discountPaisa,
      discountPaisa: computed.discountPaisa,
      setupTaxPaisa: 0n,
      subscriptionTaxPaisa: computed.taxPaisa,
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
      replacesInvoiceId: input.replacesInvoiceId ?? null,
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
    action: 'RENEWAL_INVOICE_GENERATED',
    entity: 'Invoice',
    entityId: created.id,
    eventType: 'billing',
    details: {
      invoiceNumber: created.invoiceNumber,
      tenantId: created.tenantId,
      subscriptionId: sub.id,
      periodStart: computed.periodStart,
      periodEnd: computed.periodEnd,
      grossTotalPaisa: serializePaisaDTO(created.grossTotalPaisa),
    },
    ipAddress: actor.ipAddress,
    correlationId: actor.correlationId,
  });

  return created;
}

export async function generateSingleRenewal(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  input: RenewalEvalInput & { idempotencyKey?: string }
) {
  return runWithIdempotency({
    prisma,
    idempotencyKey: input.idempotencyKey,
    scope: 'INVOICE_RENEWAL_SINGLE',
    actorId: actor.userId,
    requestPayload: input,
    execute: async () => {
      const created = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "subscriptions" WHERE id = ${input.subscriptionId}::uuid FOR UPDATE`;
        return createRenewalInvoiceInsideTx(tx, actor, input);
      });

      return {
        statusCode: 201,
        body: { invoice: serializeInvoiceSummaryDto(created) },
      };
    },
  });
}

export async function previewBatchRenewals(
  prisma: PrismaClient,
  params: { asOfDate?: string; leadTimeDays?: number }
) {
  const asOfDate = params.asOfDate ?? todayIsoKarachi();
  const leadTimeDays = params.leadTimeDays ?? 7;
  const horizonEnd = addDays(asOfDate, leadTimeDays);

  const candidates = await prisma.subscription.findMany({
    where: {
      status: { in: ['ACTIVE', 'TRIALING', 'GRACE', 'PAST_DUE', 'SUSPENDED', 'PENDING'] },
    },
    include: { tenant: true },
    orderBy: { currentPeriodEnd: 'asc' },
  });

  const eligible: Array<Record<string, unknown>> = [];
  const excluded: Array<{
    subscriptionId: string;
    tenantId: string;
    tenantName: string;
    reasonCode: string;
    reasonMessage: string;
  }> = [];

  for (const sub of candidates) {
    const endIso = utcDateToIsoDate(sub.currentPeriodEnd);

    if (sub.status === 'PENDING' || sub.status === 'SUSPENDED') {
      excluded.push({
        subscriptionId: sub.id,
        tenantId: sub.tenantId,
        tenantName: sub.tenant.name,
        reasonCode: `STATUS_${sub.status}`,
        reasonMessage: `Subscription status '${sub.status}' is excluded from automated renewal billing.`,
      });
      continue;
    }

    if (sub.manualHold) {
      excluded.push({
        subscriptionId: sub.id,
        tenantId: sub.tenantId,
        tenantName: sub.tenant.name,
        reasonCode: 'MANUAL_HOLD',
        reasonMessage: 'Subscription is on manual administrative hold.',
      });
      continue;
    }

    if (!sub.autoRenew) {
      excluded.push({
        subscriptionId: sub.id,
        tenantId: sub.tenantId,
        tenantName: sub.tenant.name,
        reasonCode: 'AUTO_RENEW_DISABLED',
        reasonMessage: 'Automatic renewal is disabled on subscription.',
      });
      continue;
    }

    if (endIso > horizonEnd) {
      excluded.push({
        subscriptionId: sub.id,
        tenantId: sub.tenantId,
        tenantName: sub.tenant.name,
        reasonCode: 'OUTSIDE_LEAD_TIME',
        reasonMessage: `Period end (${endIso}) falls beyond lead window (${horizonEnd}).`,
      });
      continue;
    }

    try {
      const preview = await previewSingleRenewal(
        prisma,
        { subscriptionId: sub.id, asOfDate, issueDate: asOfDate, leadTimeDays },
        'Batch Preview'
      );
      if (preview.isAlreadyBilled) {
        excluded.push({
          subscriptionId: sub.id,
          tenantId: sub.tenantId,
          tenantName: sub.tenant.name,
          reasonCode: 'ALREADY_BILLED',
          reasonMessage: `Renewal invoice ${preview.existingInvoice?.invoiceNumber ?? ''} already exists.`,
        });
      } else {
        eligible.push(preview);
      }
    } catch (err) {
      excluded.push({
        subscriptionId: sub.id,
        tenantId: sub.tenantId,
        tenantName: sub.tenant.name,
        reasonCode: 'EVALUATION_ERROR',
        reasonMessage: err instanceof Error ? err.message : 'Evaluation failed.',
      });
    }
  }

  return {
    asOfDate,
    leadTimeDays,
    horizonEnd,
    totalEvaluated: candidates.length,
    eligibleCount: eligible.length,
    excludedCount: excluded.length,
    expectedTotalPaisa: eligible.reduce(
      (sum, item) => sum + Number(item.grossTotalPaisa ?? 0),
      0
    ),
    eligible,
    excluded,
  };
}

export async function executeBatchRenewals(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  input: {
    asOfDate?: string;
    leadTimeDays?: number;
    subscriptionIds?: string[];
    idempotencyKey?: string;
  }
) {
  return runWithIdempotency({
    prisma,
    idempotencyKey: input.idempotencyKey,
    scope: 'INVOICE_RENEWAL_BATCH',
    actorId: actor.userId,
    requestPayload: input,
    execute: async () => {
      const asOfDate = input.asOfDate ?? todayIsoKarachi();
      const leadTimeDays = input.leadTimeDays ?? 7;

      const lockAcquired = await prisma.$queryRaw<Array<{ locked: boolean }>>`
        SELECT pg_try_advisory_lock(${BATCH_ADVISORY_LOCK_KEY}) AS locked
      `;
      if (!lockAcquired[0]?.locked) {
        throw new ConflictError(
          'Another batch renewal run is currently in progress. Please retry momentarily.',
          undefined,
          'BATCH_RUN_CONFLICT'
        );
      }

      try {
        const preview = await previewBatchRenewals(prisma, { asOfDate, leadTimeDays });
        const selectedSet = input.subscriptionIds ? new Set(input.subscriptionIds) : null;

        let createdCount = 0;
        let skippedCount = 0;
        let alreadyGeneratedCount = 0;
        let failedCount = 0;

        const outcomes: Array<Record<string, unknown>> = [];

        for (const ex of preview.excluded) {
          if (selectedSet && !selectedSet.has(ex.subscriptionId)) continue;
          if (ex.reasonCode === 'ALREADY_BILLED') {
            alreadyGeneratedCount += 1;
            outcomes.push({
              subscriptionId: ex.subscriptionId,
              tenantId: ex.tenantId,
              tenantName: ex.tenantName,
              outcome: 'ALREADY_GENERATED',
              reasonCode: ex.reasonCode,
              message: ex.reasonMessage,
            });
          } else {
            skippedCount += 1;
            outcomes.push({
              subscriptionId: ex.subscriptionId,
              tenantId: ex.tenantId,
              tenantName: ex.tenantName,
              outcome: 'SKIPPED',
              reasonCode: ex.reasonCode,
              message: ex.reasonMessage,
            });
          }
        }

        const targets = preview.eligible.filter(
          (item) => !selectedSet || selectedSet.has(String(item.subscriptionId))
        );

        for (const item of targets) {
          const subscriptionId = String(item.subscriptionId);
          try {
            const invoice = await prisma.$transaction(async (tx) => {
              await tx.$queryRaw`SELECT id FROM "subscriptions" WHERE id = ${subscriptionId}::uuid FOR UPDATE`;
              return createRenewalInvoiceInsideTx(tx, actor, {
                subscriptionId,
                asOfDate,
                issueDate: asOfDate,
                leadTimeDays,
              });
            });
            createdCount += 1;
            outcomes.push({
              subscriptionId,
              tenantId: invoice.tenantId,
              outcome: 'CREATED',
              invoiceId: invoice.id,
              invoiceNumber: invoice.invoiceNumber,
              grossTotalPaisa: serializePaisaDTO(invoice.grossTotalPaisa),
            });
          } catch (err) {
            if (err instanceof ConflictError && err.code === 'RENEWAL_ALREADY_GENERATED') {
              alreadyGeneratedCount += 1;
              outcomes.push({
                subscriptionId,
                outcome: 'ALREADY_GENERATED',
                message: err.message,
              });
            } else {
              failedCount += 1;
              outcomes.push({
                subscriptionId,
                outcome: 'FAILED',
                code: err instanceof Error ? err.name : 'ERROR',
                message: err instanceof Error ? err.message : 'Batch item generation failed.',
              });
            }
          }
        }

        const batchStatus =
          failedCount === 0
            ? 'COMPLETED'
            : createdCount > 0 || alreadyGeneratedCount > 0 || skippedCount > 0
              ? 'PARTIAL_FAILURE'
              : 'FAILED';

        const batchRun = await prisma.$transaction(async (tx) => {
          const year = Number(asOfDate.slice(0, 4));
          const runKey = await generateNextDocumentNumber(tx, 'BATCH_RUN', year);
          const createdRun = await tx.billingBatchRun.create({
            data: {
              runKey,
              idempotencyKey: input.idempotencyKey?.trim() || null,
              leadTimeDays,
              asOfDate: isoDateToUtcDate(asOfDate),
              status: batchStatus,
              totalEvaluated: outcomes.length,
              createdCount,
              skippedCount,
              alreadyGeneratedCount,
              failedCount,
              outcomesJson: outcomes as Prisma.InputJsonValue,
              triggeredById: actor.userId,
              triggeredByName: actor.name,
            },
          });

          await recordAuditEvent(tx, {
            actorId: actor.userId,
            actorName: actor.name,
            actorRole: actor.roleCode,
            action: 'BATCH_RENEWAL_EXECUTED',
            entity: 'BillingBatchRun',
            entityId: createdRun.id,
            eventType: 'billing',
            details: {
              runKey,
              status: batchStatus,
              totalEvaluated: outcomes.length,
              createdCount,
              skippedCount,
              alreadyGeneratedCount,
              failedCount,
            },
            ipAddress: actor.ipAddress,
            correlationId: actor.correlationId,
          });

          return createdRun;
        });

        return {
          statusCode: 201,
          body: {
            batchRun: {
              id: batchRun.id,
              runKey: batchRun.runKey,
              asOfDate: utcDateToIsoDate(batchRun.asOfDate),
              leadTimeDays: batchRun.leadTimeDays,
              status: batchRun.status,
              totalEvaluated: batchRun.totalEvaluated,
              createdCount: batchRun.createdCount,
              skippedCount: batchRun.skippedCount,
              alreadyGeneratedCount: batchRun.alreadyGeneratedCount,
              failedCount: batchRun.failedCount,
              outcomes,
              createdAt: batchRun.createdAt.toISOString(),
            },
          },
        };
      } finally {
        await prisma.$queryRaw`SELECT pg_advisory_unlock(${BATCH_ADVISORY_LOCK_KEY})`;
      }
    },
  });
}
