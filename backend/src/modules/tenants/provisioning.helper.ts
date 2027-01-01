import {
  BillingAnchorType,
  BillingCycle,
  Prisma,
  type PrismaClient,
} from '@prisma/client';
import type { PlanCode } from '../../lib/planCode.js';
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../lib/errors.js';
import {
  calculateInitialCoveragePeriod,
  isoDateToUtcDate,
  todayIsoKarachi,
  utcDateToIsoDate,
} from '../../lib/dates.js';
import { serializePaisaDTO, toPaisaBigInt } from '../../lib/money.js';
import type { AuthenticatedActorContext } from '../../types/express.js';
import { recordAuditEvent, type PrismaTx } from '../audit/audit.service.js';
import { enqueueOutboxEvent } from '../integration/outbox.service.js';
import {
  resolveEffectivePlanVersion,
  type PlanVersionWithRelations,
} from '../plans/plans.service.js';
import {
  createFirstInvoiceForSubscriptionTx,
  serializeInvoiceSummaryDto,
} from '../billing/invoiceCreation.helper.js';
import { getEnv } from '../../config/env.js';

export const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export interface BranchInput {
  branchCode?: string;
  name: string;
  isPrimary: boolean;
  address: string;
  city: string;
  phone: string;
  managerName?: string;
}

export interface OwnerInput {
  name: string;
  email: string;
  phone: string;
  city: string;
  proposedUsername?: string;
  cnicMasked?: string;
}

export interface AtomicOnboardInput {
  name: string;
  slug: string;
  timezone?: string;
  notes?: string;
  owner: OwnerInput;
  branches: BranchInput[];
  planCode: PlanCode;
  planVersionId?: string;
  billingCycle: BillingCycle;
  billingAnchorType?: BillingAnchorType;
  startDate?: string;
  periodEnd?: string;
  agreedMonthlyPaisa?: number;
  agreedSetupFeePaisa?: number;
  extraBranchPricePaisa?: number;
  setupFeeWaived?: boolean;
  discountPaisa?: number;
  idempotencyKey?: string;
}

export async function provisionTenantInsideTransaction(
  tx: PrismaTx,
  actor: AuthenticatedActorContext,
  input: AtomicOnboardInput,
  existingOnboardingId?: string
) {
  const slug = input.slug.trim().toLowerCase();
  if (!SLUG_REGEX.test(slug) || slug.length < 3 || slug.length > 80) {
    throw new ValidationError(
      'Slug must be 3–80 lowercase alphanumeric characters separated by single hyphens.',
      undefined,
      'INVALID_SLUG'
    );
  }
  if (getEnv().RESERVED_SUBDOMAINS.split(',').includes(slug)) {
    throw new ConflictError(`The salon slug '${slug}' is reserved for platform routing.`, { field: 'slug' }, 'RESERVED_TENANT_SLUG');
  }

  const existingSlug = await tx.tenant.findUnique({ where: { slug } });
  if (existingSlug) {
    throw new ConflictError(
      `A salon tenant with slug '${slug}' already exists.`,
      { field: 'slug' },
      'DUPLICATE_TENANT_SLUG'
    );
  }

  if (!input.branches || input.branches.length === 0) {
    throw new ValidationError('At least one primary branch is required.', undefined, 'MISSING_BRANCH');
  }
  const primaryBranches = input.branches.filter((b) => b.isPrimary);
  if (primaryBranches.length !== 1) {
    throw new ValidationError(
      `Exactly one primary branch is required (found ${primaryBranches.length}).`,
      undefined,
      'INVALID_PRIMARY_BRANCH'
    );
  }

  const plan = await tx.plan.findUnique({
    where: { code: input.planCode },
    include: {
      versions: {
        include: { entitlements: true, quota: true },
        orderBy: { versionNumber: 'desc' },
      },
      currentVersion: {
        include: { entitlements: true, quota: true },
      },
    },
  });

  if (!plan) {
    throw new NotFoundError(`Plan '${input.planCode}' does not exist.`, 'PLAN_NOT_FOUND');
  }
  if (plan.isArchived) {
    throw new ConflictError(
      `Plan '${plan.name}' is archived and unavailable for new tenant signups.`,
      undefined,
      'PLAN_ARCHIVED'
    );
  }

  const startDate = input.startDate || todayIsoKarachi();
  let selectedVersion: PlanVersionWithRelations | null = null;
  if (input.planVersionId) {
    selectedVersion = plan.versions.find((v) => v.id === input.planVersionId) ?? null;
    if (!selectedVersion) {
      throw new NotFoundError(
        `Plan version '${input.planVersionId}' was not found for plan '${plan.code}'.`,
        'PLAN_VERSION_NOT_FOUND'
      );
    }
  } else {
    selectedVersion =
      resolveEffectivePlanVersion(plan.versions, startDate) || plan.currentVersion;
  }

  if (!selectedVersion || !selectedVersion.isPublished || !selectedVersion.isActive) {
    throw new ValidationError('No active published plan version available for onboarding.');
  }

  const versionEffectiveIso = utcDateToIsoDate(selectedVersion.effectiveFrom);
  if (versionEffectiveIso > startDate) {
    throw new ValidationError(
      `Selected plan version v${selectedVersion.versionNumber} takes effect on ${versionEffectiveIso} and cannot start on ${startDate}.`,
      undefined,
      'PLAN_VERSION_NOT_YET_EFFECTIVE'
    );
  }

  const maxBranches = selectedVersion.quota?.maxBranches ?? selectedVersion.includedBranches;
  if (plan.code === 'BASIC' && input.branches.length > 1) {
    throw new ValidationError(
      'Basic plan strictly permits 1 branch. Extra branches are disallowed.',
      undefined,
      'BASIC_BRANCH_LIMIT'
    );
  }
  if (input.branches.length > maxBranches) {
    throw new ValidationError(
      `Requested ${input.branches.length} branch(es) exceeds plan quota limit (${maxBranches}).`,
      undefined,
      'BRANCH_QUOTA_EXCEEDED'
    );
  }

  const extraBranches = Math.max(0, input.branches.length - selectedVersion.includedBranches);
  const agreedMonthlyBig =
    input.agreedMonthlyPaisa !== undefined
      ? toPaisaBigInt(input.agreedMonthlyPaisa, 'agreedMonthlyPaisa')
      : selectedVersion.monthlyPricePaisa;
  const extraBranchUnitBig =
    input.extraBranchPricePaisa !== undefined
      ? toPaisaBigInt(input.extraBranchPricePaisa, 'extraBranchPricePaisa')
      : selectedVersion.extraBranchMonthlyPricePaisa;
  const setupFeeWaived = Boolean(input.setupFeeWaived);
  const agreedSetupBig = setupFeeWaived
    ? 0n
    : input.agreedSetupFeePaisa !== undefined
      ? toPaisaBigInt(input.agreedSetupFeePaisa, 'agreedSetupFeePaisa')
      : selectedVersion.setupFeePaisa;
  const discountBig =
    input.discountPaisa !== undefined
      ? toPaisaBigInt(input.discountPaisa, 'discountPaisa')
      : 0n;

  if (agreedMonthlyBig < 0n || extraBranchUnitBig < 0n || agreedSetupBig < 0n || discountBig < 0n) {
    throw new ValidationError('Monetary onboarding terms cannot be negative.');
  }

  const totalMonthlyPaisa = agreedMonthlyBig + BigInt(extraBranches) * extraBranchUnitBig;
  const billingAnchorType = input.billingAnchorType ?? 'ANNIVERSARY';
  const coverage = calculateInitialCoveragePeriod({
    startDate,
    billingCycle: input.billingCycle,
    billingAnchorType,
    explicitPeriodEnd: input.periodEnd,
  });

  // Step 3 onboarding does NOT fake payment clearance:
  // Tenant begins in TRIAL & Subscription begins in PENDING until Step 4 billing/payment clears.
  const tenant = await tx.tenant.create({
    data: {
      name: input.name.trim(),
      slug,
      status: 'TRIAL',
      contractPlanCode: plan.code,
      contractPlanVersionId: selectedVersion.id,
      contractMonthlyPaisa: totalMonthlyPaisa,
      extraBranchPricePaisa: extraBranchUnitBig,
      agreedSetupFeePaisa: agreedSetupBig,
      discountPaisa: discountBig,
      currency: 'PKR',
      timezone: input.timezone?.trim() || 'Asia/Karachi',
      setupFulfilled: false,
      notes: input.notes?.trim() || null,
      createdById: actor.userId,
    },
  });

  const owner = await tx.tenantOwner.create({
    data: {
      tenantId: tenant.id,
      name: input.owner.name.trim(),
      email: input.owner.email.trim().toLowerCase(),
      phone: input.owner.phone.trim(),
      city: input.owner.city.trim(),
      proposedUsername: input.owner.proposedUsername?.trim().toLowerCase() || null,
      cnicMasked: input.owner.cnicMasked?.trim() || null,
    },
  });

  const createdBranches = [];
  for (let i = 0; i < input.branches.length; i += 1) {
    const b = input.branches[i]!;
    const createdBranch = await tx.tenantBranch.create({
      data: {
        tenantId: tenant.id,
        branchCode: b.branchCode?.trim() || `BR-${String(i + 1).padStart(2, '0')}`,
        name: b.name.trim(),
        isPrimary: b.isPrimary,
        address: b.address.trim(),
        city: b.city.trim(),
        phone: b.phone.trim(),
        managerName: b.managerName?.trim() || null,
        isActive: true,
      },
    });
    createdBranches.push(createdBranch);
  }

  const allowedModules = selectedVersion.entitlements
    .filter((e) => e.isEnabled)
    .map((e) => e.featureKey);

  const subscription = await tx.subscription.create({
    data: {
      tenantId: tenant.id,
      planCode: plan.code,
      planVersionId: selectedVersion.id,
      status: 'PENDING',
      billingCycle: input.billingCycle,
      billingAnchorType,
      currentPeriodStart: isoDateToUtcDate(coverage.periodStart),
      currentPeriodEnd: isoDateToUtcDate(coverage.periodEnd),
      extraBranches,
      contractMonthlyPaisa: totalMonthlyPaisa,
      customBasePricePaisa: input.agreedMonthlyPaisa !== undefined ? agreedMonthlyBig : null,
      autoRenew: true,
      manualHold: false,
      createdById: actor.userId,
    },
  });

  const snapshot = await tx.subscriptionContractSnapshot.create({
    data: {
      subscriptionId: subscription.id,
      tenantId: tenant.id,
      planVersionId: selectedVersion.id,
      planCode: plan.code,
      allowedModules,
      entitlementMode: selectedVersion.entitlementMode,
      registryVersion: selectedVersion.registryVersion,
      pageEntitlementKeys: selectedVersion.pageEntitlementKeys as Prisma.InputJsonValue,
      maxBranches,
      maxStaff: selectedVersion.quota?.maxStaff ?? 8,
      maxDevices: selectedVersion.quota?.maxDevices ?? 1,
      agreedMonthlyPricePaisa: agreedMonthlyBig,
      agreedAnnualPricePaisa: selectedVersion.annualPricePaisa,
      agreedSetupFeePaisa: agreedSetupBig,
      extraBranchMonthlyPricePaisa: extraBranchUnitBig,
      setupFeeWaived,
    },
  });

  await tx.subscriptionLifecycleHistory.create({
    data: {
      subscriptionId: subscription.id,
      tenantId: tenant.id,
      action: 'REACTIVATE', // Initial baseline contract state entry
      previousStatus: 'PENDING',
      newStatus: 'PENDING',
      previousPeriodEnd: isoDateToUtcDate(coverage.periodEnd),
      newPeriodEnd: isoDateToUtcDate(coverage.periodEnd),
      reason: 'Initial subscription contract created during tenant onboarding (awaiting Step 4 settlement)',
      actorId: actor.userId,
      actorName: actor.name,
    },
  });

  await tx.tenantStatusHistory.create({
    data: {
      tenantId: tenant.id,
      previousStatus: 'TRIAL',
      newStatus: 'TRIAL',
      reason: 'Tenant registered via onboarding workflow',
      changedById: actor.userId,
      changedByName: actor.name,
    },
  });

  await tx.customerAdvanceAccount.create({
    data: {
      tenantId: tenant.id,
      unappliedBalancePaisa: 0n,
    },
  });

  const externalMapping = await tx.externalAppTenantMapping.create({
    data: {
      tenantId: tenant.id,
      externalTenantId: null,
      syncStatus: 'PENDING',
      entitlementVersion: 1,
    },
  });

  await tx.salonDomainMapping.create({
    data: {
      tenantId: tenant.id,
      domain: `${slug}.${getEnv().PUBLIC_BASE_DOMAIN}`,
      domainType: 'SAAS_SUBDOMAIN',
      isPrimary: true,
      verificationStatus: 'PENDING_DNS',
      sslStatus: 'PENDING_ISSUANCE',
      lifecycleStatus: 'ACTIVE',
    },
  });

  const completionHistoryEvent = {
    stage: 6,
    action: 'ONBOARDING_COMPLETED',
    status: 'PENDING_PROVISIONING',
    actorId: actor.userId,
    actorName: actor.name,
    timestamp: new Date().toISOString(),
  };

  let onboardingState;
  if (existingOnboardingId) {
    const existingRow = await tx.tenantOnboardingState.findUniqueOrThrow({
      where: { id: existingOnboardingId },
    });
    const prevHistory = Array.isArray(existingRow.stageHistoryJson)
      ? existingRow.stageHistoryJson
      : [];
    onboardingState = await tx.tenantOnboardingState.update({
      where: { id: existingOnboardingId },
      data: {
        tenantId: tenant.id,
        provisioningStatus: 'PENDING_PROVISIONING',
        currentStage: 6,
        completedStep: 6,
        onboardedById: actor.userId,
        onboardedAt: new Date(),
        failureReason: null,
        stageHistoryJson: [...prevHistory, completionHistoryEvent] as Prisma.InputJsonValue,
      },
    });
  } else {
    onboardingState = await tx.tenantOnboardingState.create({
      data: {
        tenantId: tenant.id,
        provisioningStatus: 'PENDING_PROVISIONING',
        currentStage: 6,
        completedStep: 6,
        idempotencyKey: input.idempotencyKey?.trim() || null,
        onboardedById: actor.userId,
        onboardedAt: new Date(),
        stageHistoryJson: [completionHistoryEvent],
      },
    });
  }

  const outboxEvent = await enqueueOutboxEvent(tx, {
    aggregateType: 'Tenant',
    aggregateId: tenant.id,
    eventType: 'tenant.provisioned',
    correlationId: actor.correlationId,
    payload: {
      platformTenantId: tenant.id,
      slug: tenant.slug,
      name: tenant.name,
      timezone: tenant.timezone,
      currency: tenant.currency,
      subscriptionStatus: subscription.status,
      subscriptionId: subscription.id,
      billingCycle: subscription.billingCycle,
      periodStart: coverage.periodStart,
      periodEnd: coverage.periodEnd,
      planCode: plan.code,
      planVersionId: selectedVersion.id,
      allowedModules,
      entitlementMode: selectedVersion.entitlementMode,
      registryVersion: selectedVersion.registryVersion,
      pageEntitlementKeys: selectedVersion.pageEntitlementKeys,
      quotas: {
        maxBranches,
        maxStaff: snapshot.maxStaff,
        maxDevices: snapshot.maxDevices,
      },
      branches: createdBranches.map((b) => ({
        branchId: b.id,
        branchCode: b.branchCode,
        name: b.name,
        isPrimary: b.isPrimary,
        city: b.city,
      })),
      owner: {
        name: owner.name,
        email: owner.email,
        proposedUsername: owner.proposedUsername,
      },
      requiresStep4BillingSettlement: true,
    },
  });

  const initialInvoice = await createFirstInvoiceForSubscriptionTx(tx, actor, subscription.id, {
    issueDate: startDate,
    dueDate: startDate,
    setupFeeWaived,
    subscriptionDiscountPaisa: input.discountPaisa,
    idempotencyKey: `first-inv:${subscription.id}`,
  });

  await recordAuditEvent(tx, {
    actorId: actor.userId,
    actorName: actor.name,
    actorRole: actor.roleCode,
    action: 'TENANT_ONBOARDED',
    entity: 'Tenant',
    entityId: tenant.id,
    eventType: 'tenant',
    details: {
      slug: tenant.slug,
      planCode: plan.code,
      planVersionNumber: selectedVersion.versionNumber,
      billingCycle: subscription.billingCycle,
      contractMonthlyPaisa: serializePaisaDTO(tenant.contractMonthlyPaisa),
      agreedSetupFeePaisa: serializePaisaDTO(tenant.agreedSetupFeePaisa),
      subscriptionId: subscription.id,
      subscriptionStatus: subscription.status,
      initialInvoiceId: initialInvoice.id,
      initialInvoiceNumber: initialInvoice.invoiceNumber,
      provisioningStatus: onboardingState.provisioningStatus,
      outboxEventId: outboxEvent.id,
    },
    ipAddress: actor.ipAddress,
    correlationId: actor.correlationId,
  });

  return {
    tenant,
    owner,
    branches: createdBranches,
    subscription,
    contractSnapshot: snapshot,
    initialInvoice: serializeInvoiceSummaryDto(initialInvoice),
    onboardingState,
    externalMapping,
    outboxEvent,
  };
}
