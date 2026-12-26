import {
  Prisma,
  SetupFeeRecognitionPolicy,
  type PrismaClient,
  type SystemSettings,
} from '@prisma/client';
import { DEFAULT_BASELINE_SYSTEM_SETTINGS } from '../../config/baselineConfig.js';
import { ConflictError, ForbiddenError, ValidationError } from '../../lib/errors.js';
import type { AuthenticatedActorContext } from '../../types/express.js';
import { recordAuditEvent } from '../audit/audit.service.js';
import { hasEffectivePagePermission } from '../rbac/permissionResolver.js';

function formatSettingsDto(row: SystemSettings) {
  return {
    id: row.id,
    singletonKey: row.singletonKey,
    companyProfile: row.companyProfileJson,
    regional: row.regionalJson,
    taxAndDiscounts: row.taxAndDiscountsJson,
    billingDefaults: row.billingDefaultsJson,
    invoicePreferences: row.invoicePreferencesJson,
    paymentPreferences: row.paymentPreferencesJson,
    defaultReceivingAccountId: row.defaultReceivingAccountId,
    setupFeeRecognitionPolicy: row.setupFeeRecognitionPolicy,
    version: row.version,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function getSystemSettings(prisma: PrismaClient) {
  let row = await prisma.systemSettings.findUnique({
    where: { singletonKey: DEFAULT_BASELINE_SYSTEM_SETTINGS.singletonKey },
  });

  if (!row) {
    row = await prisma.systemSettings.create({
      data: {
        singletonKey: DEFAULT_BASELINE_SYSTEM_SETTINGS.singletonKey,
        setupFeeRecognitionPolicy: DEFAULT_BASELINE_SYSTEM_SETTINGS.setupFeeRecognitionPolicy,
        companyProfileJson: DEFAULT_BASELINE_SYSTEM_SETTINGS.companyProfileJson,
        regionalJson: DEFAULT_BASELINE_SYSTEM_SETTINGS.regionalJson,
        taxAndDiscountsJson: DEFAULT_BASELINE_SYSTEM_SETTINGS.taxAndDiscountsJson,
        billingDefaultsJson: DEFAULT_BASELINE_SYSTEM_SETTINGS.billingDefaultsJson,
        invoicePreferencesJson: DEFAULT_BASELINE_SYSTEM_SETTINGS.invoicePreferencesJson,
        paymentPreferencesJson: DEFAULT_BASELINE_SYSTEM_SETTINGS.paymentPreferencesJson,
        defaultReceivingAccountId: null,
      },
    });
  }

  return formatSettingsDto(row);
}

export interface UpdateSystemSettingsInput {
  companyProfile?: Record<string, unknown>;
  regional?: Record<string, unknown>;
  taxAndDiscounts?: Record<string, unknown>;
  billingDefaults?: Record<string, unknown>;
  invoicePreferences?: Record<string, unknown>;
  paymentPreferences?: Record<string, unknown>;
  defaultReceivingAccountId?: string | null;
  setupFeeRecognitionPolicy?: SetupFeeRecognitionPolicy;
  expectedVersion?: number;
  reason?: string;
}

export async function updateSystemSettings(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  input: UpdateSystemSettingsInput
) {
  const existing = await prisma.systemSettings.findUnique({
    where: { singletonKey: DEFAULT_BASELINE_SYSTEM_SETTINGS.singletonKey },
  });

  const current = existing ?? (await getSystemSettingsRow(prisma));

  if (input.expectedVersion !== undefined && current.version !== input.expectedVersion) {
    throw new ConflictError(
      'System settings were modified concurrently by another administrator.',
      { expectedVersion: input.expectedVersion, currentVersion: current.version },
      'SETTINGS_VERSION_CONFLICT'
    );
  }

  // Protected financial/policy configuration checks require ADMIN_SETTINGS.SETTINGS
  const touchesProtectedPolicy =
    input.setupFeeRecognitionPolicy !== undefined ||
    input.defaultReceivingAccountId !== undefined ||
    input.taxAndDiscounts?.maxDiscountPercentAllowed !== undefined ||
    input.billingDefaults?.setupFeeOneTimePolicy !== undefined;

  if (
    touchesProtectedPolicy &&
    !hasEffectivePagePermission(actor.effectivePermissions, 'ADMIN_SETTINGS', 'SETTINGS')
  ) {
    throw new ForbiddenError(
      'Protected settings restriction: ADMIN_SETTINGS.SETTINGS capability is required for policy or default account changes.',
      'PROTECTED_SETTINGS_RESTRICTED'
    );
  }

  if (
    input.defaultReceivingAccountId !== undefined &&
    input.defaultReceivingAccountId !== null
  ) {
    const account = await prisma.paymentAccount.findUnique({
      where: { id: input.defaultReceivingAccountId },
    });
    if (!account || !account.isActive) {
      throw new ValidationError(
        'defaultReceivingAccountId must reference an existing active PaymentAccount or remain null.',
        undefined,
        'INVALID_RECEIVING_ACCOUNT'
      );
    }
  }

  const nextCompanyProfile = {
    ...(current.companyProfileJson as Record<string, unknown>),
    ...(input.companyProfile ?? {}),
  };
  const nextRegional = {
    ...(current.regionalJson as Record<string, unknown>),
    ...(input.regional ?? {}),
  };
  const nextTax = {
    ...(current.taxAndDiscountsJson as Record<string, unknown>),
    ...(input.taxAndDiscounts ?? {}),
  };
  const nextBilling = {
    ...(current.billingDefaultsJson as Record<string, unknown>),
    ...(input.billingDefaults ?? {}),
  };
  const nextInvoice = {
    ...(current.invoicePreferencesJson as Record<string, unknown>),
    ...(input.invoicePreferences ?? {}),
  };
  const nextPayment = {
    ...(current.paymentPreferencesJson as Record<string, unknown>),
    ...(input.paymentPreferences ?? {}),
  };

  const nextDefaultReceivingAccountId =
    input.defaultReceivingAccountId !== undefined
      ? input.defaultReceivingAccountId
      : current.defaultReceivingAccountId;

  const nextPolicy =
    input.setupFeeRecognitionPolicy !== undefined
      ? input.setupFeeRecognitionPolicy
      : current.setupFeeRecognitionPolicy;

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.systemSettings.update({
      where: { id: current.id },
      data: {
        companyProfileJson: nextCompanyProfile as Prisma.InputJsonValue,
        regionalJson: nextRegional as Prisma.InputJsonValue,
        taxAndDiscountsJson: nextTax as Prisma.InputJsonValue,
        billingDefaultsJson: nextBilling as Prisma.InputJsonValue,
        invoicePreferencesJson: nextInvoice as Prisma.InputJsonValue,
        paymentPreferencesJson: nextPayment as Prisma.InputJsonValue,
        defaultReceivingAccountId: nextDefaultReceivingAccountId,
        setupFeeRecognitionPolicy: nextPolicy,
        version: { increment: 1 },
        updatedById: actor.userId,
      },
    });

    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: 'UPDATE_SYSTEM_SETTINGS',
      entity: 'SystemSettings',
      entityId: row.id,
      eventType: 'system',
      details: {
        reason: input.reason ?? null,
        version: row.version,
        defaultReceivingAccountId: row.defaultReceivingAccountId,
        setupFeeRecognitionPolicy: row.setupFeeRecognitionPolicy,
      },
      ipAddress: actor.ipAddress,
      correlationId: actor.correlationId,
    });

    return row;
  });

  return formatSettingsDto(updated);
}

export async function resetSystemSettings(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  reason?: string
) {
  if (actor.roleCode !== 'SUPER_ADMIN' && actor.roleCode !== 'ADMIN') {
    throw new ForbiddenError(
      'Only Super Administrators or System Administrators may reset platform system settings.',
      'PROTECTED_SETTINGS_RESTRICTED'
    );
  }

  const current = await getSystemSettingsRow(prisma);

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.systemSettings.update({
      where: { id: current.id },
      data: {
        setupFeeRecognitionPolicy: DEFAULT_BASELINE_SYSTEM_SETTINGS.setupFeeRecognitionPolicy,
        companyProfileJson: DEFAULT_BASELINE_SYSTEM_SETTINGS.companyProfileJson,
        regionalJson: DEFAULT_BASELINE_SYSTEM_SETTINGS.regionalJson,
        taxAndDiscountsJson: DEFAULT_BASELINE_SYSTEM_SETTINGS.taxAndDiscountsJson,
        billingDefaultsJson: DEFAULT_BASELINE_SYSTEM_SETTINGS.billingDefaultsJson,
        invoicePreferencesJson: DEFAULT_BASELINE_SYSTEM_SETTINGS.invoicePreferencesJson,
        paymentPreferencesJson: DEFAULT_BASELINE_SYSTEM_SETTINGS.paymentPreferencesJson,
        defaultReceivingAccountId: null,
        version: { increment: 1 },
        updatedById: actor.userId,
      },
    });

    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: 'RESET_SYSTEM_SETTINGS',
      entity: 'SystemSettings',
      entityId: row.id,
      eventType: 'system',
      details: {
        reason: reason ?? 'Reset to baseline defaults',
        version: row.version,
      },
      ipAddress: actor.ipAddress,
      correlationId: actor.correlationId,
    });

    return row;
  });

  return formatSettingsDto(updated);
}

async function getSystemSettingsRow(prisma: PrismaClient): Promise<SystemSettings> {
  const existing = await prisma.systemSettings.findUnique({
    where: { singletonKey: DEFAULT_BASELINE_SYSTEM_SETTINGS.singletonKey },
  });
  if (existing) return existing;

  return prisma.systemSettings.create({
    data: {
      singletonKey: DEFAULT_BASELINE_SYSTEM_SETTINGS.singletonKey,
      setupFeeRecognitionPolicy: DEFAULT_BASELINE_SYSTEM_SETTINGS.setupFeeRecognitionPolicy,
      companyProfileJson: DEFAULT_BASELINE_SYSTEM_SETTINGS.companyProfileJson,
      regionalJson: DEFAULT_BASELINE_SYSTEM_SETTINGS.regionalJson,
      taxAndDiscountsJson: DEFAULT_BASELINE_SYSTEM_SETTINGS.taxAndDiscountsJson,
      billingDefaultsJson: DEFAULT_BASELINE_SYSTEM_SETTINGS.billingDefaultsJson,
      invoicePreferencesJson: DEFAULT_BASELINE_SYSTEM_SETTINGS.invoicePreferencesJson,
      paymentPreferencesJson: DEFAULT_BASELINE_SYSTEM_SETTINGS.paymentPreferencesJson,
      defaultReceivingAccountId: null,
    },
  });
}
