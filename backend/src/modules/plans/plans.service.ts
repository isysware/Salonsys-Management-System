import {
  FeatureKey,
  Prisma,
  type Plan,
  type PlanDraftVersion,
  type PlanFeatureEntitlement,
  type PlanPublicationLog,
  type PlanUsageQuota,
  type PlanVersion,
  type PrismaClient,
} from '@prisma/client';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../lib/errors.js';
import {
  isoDateToUtcDate,
  parseISODate,
  todayIsoKarachi,
  utcDateToIsoDate,
} from '../../lib/dates.js';
import { serializePaisaDTO, toPaisaBigInt } from '../../lib/money.js';
import type { AuthenticatedActorContext } from '../../types/express.js';
import { recordAuditEvent } from '../audit/audit.service.js';
import { derivePlanCode, type PlanCode } from '../../lib/planCode.js';
import { assertConnectedDatabase, databaseName } from '../../config/databaseTarget.js';

export const CANONICAL_FEATURE_ORDER: readonly FeatureKey[] = [
  'pos',
  'services',
  'packages',
  'clients',
  'client_khata',
  'appointments',
  'bookings',
  'cash',
  'expenses',
  'attendance',
  'payroll',
  'commission',
  'tips',
  'reports_basic',
  'reports_advanced',
  'inventory',
  'vendors',
  'loyalty',
  'biometrics',
  'branded_sms',
];

const LEGACY_PAGE_EXPANSION: Partial<Record<FeatureKey, string[]>> = {
  pos: ['page.pos.billing', 'report.sales_invoices', 'report.receivables'],
  services: ['page.services.catalogue'],
  packages: ['page.packages.catalogue'],
  clients: ['page.clients.directory'],
  client_khata: ['capability.client_khata'],
  appointments: ['page.appointments.calendar', 'report.appointments'],
  bookings: ['page.bookings'],
  cash: ['page.cash.payment_accounts', 'page.admin.tax_settings', 'page.cash.balance_sheet', 'page.cash.settlement', 'report.debit_credit'],
  expenses: ['page.expenses.manage', 'report.detailed_expenses'],
  attendance: ['page.attendance.settings', 'page.attendance.punches', 'page.attendance.leaves', 'page.attendance.overtime'],
  payroll: ['page.payroll.generate', 'page.payroll.manage', 'page.payroll.allowances', 'page.payroll.loans'],
  commission: ['page.commission.manage', 'report.staff_commission'],
  tips: ['page.tips.manage', 'report.tips_statement'],
  reports_basic: ['report.income_expense', 'report.detailed_expenses', 'report.tax', 'report.debit_credit', 'report.sales_invoices', 'report.receivables'],
  reports_advanced: ['report.operating_profit', 'report.detailed_income', 'report.staff_performance', 'report.staff_salary', 'report.staff_commission', 'report.attendance_overtime', 'report.tips_statement', 'report.cogs'],
  inventory: ['page.inventory.stock', 'page.inventory.purchases', 'page.inventory.adjustments', 'report.inventory_movement'],
  vendors: ['page.vendors.directory', 'page.vendors.ledger'],
  biometrics: ['page.biometrics.devices'],
};

function expandLegacyPageKeys(features: FeatureKey[]): string[] {
  return [...new Set(features.flatMap((feature) => LEGACY_PAGE_EXPANSION[feature] || []))];
}

export type FeatureCatalogEntry = { key: FeatureKey; name: string; category: string; description: string; isCore: boolean; isConfigurable?: boolean; status?: 'implemented' | 'partial' | 'unavailable' };
export const FEATURE_CATALOG_META: readonly FeatureCatalogEntry[] = [
  { key: 'pos', name: 'POS Billing Counter', category: 'POS & Billing', description: 'Quick billing, itemized invoices and receipt printing.', isCore: true, isConfigurable: true, status: 'implemented' },
  { key: 'services', name: 'Service Catalogue', category: 'Services & Packages', description: 'Treatment menu with durations, tags and pricing.', isCore: true, isConfigurable: true, status: 'implemented' },
  { key: 'packages', name: 'Bridal & Groom Packages', category: 'Services & Packages', description: 'Bundled treatments and package pricing.', isCore: false },
  { key: 'clients', name: 'Client Directory', category: 'Clients & Khata', description: 'Customer profiles, history and preferences.', isCore: true },
  { key: 'client_khata', name: 'Client Credit Khata', category: 'Clients & Khata', description: 'Customer credit ledger and settlement tracking.', isCore: true },
  { key: 'appointments', name: 'Appointment Calendar', category: 'Appointments & Bookings', description: 'Stylist calendar and conflict-aware scheduling.', isCore: false },
  { key: 'bookings', name: 'Booking Management', category: 'Appointments & Bookings', description: 'Walk-in, phone and advance booking queues.', isCore: false },
  { key: 'cash', name: 'Cash Drawer Management', category: 'Cash & Expenses', description: 'Opening float, withdrawals and reconciliation.', isCore: false },
  { key: 'expenses', name: 'Expense Tracking', category: 'Cash & Expenses', description: 'Operating expense records and categories.', isCore: true },
  { key: 'attendance', name: 'Staff Attendance', category: 'Staff & Payroll', description: 'Check-in, check-out, leave and shifts.', isCore: false },
  { key: 'payroll', name: 'Staff Payroll Register', category: 'Staff & Payroll', description: 'Salary calculations, advances and payslips.', isCore: false },
  { key: 'commission', name: 'Stylist Commission Matrix', category: 'Commissions & Tips', description: 'Tiered commissions for services and retail.', isCore: false },
  { key: 'tips', name: 'Tip Management', category: 'Commissions & Tips', description: 'Tip recording, pooling and distribution.', isCore: false },
  { key: 'reports_basic', name: 'Basic Sales Reports', category: 'Reports & Analytics', description: 'Daily sales, category revenue and closing statements.', isCore: true },
  { key: 'reports_advanced', name: 'Advanced Financial Analytics', category: 'Reports & Analytics', description: 'P&L, utilization, retention and margin analytics.', isCore: false },
  { key: 'inventory', name: 'Retail & Consumables Inventory', category: 'Inventory & Vendors', description: 'Stock valuation, alerts, barcodes and audits.', isCore: false },
  { key: 'vendors', name: 'Vendor & Supplier Khata', category: 'Inventory & Vendors', description: 'Supplier invoices, credit accounts and payments.', isCore: false },
  { key: 'loyalty', name: 'Customer Loyalty Points', category: 'Loyalty & Engagement', description: 'Points accumulation and redemption at checkout.', isCore: false, isConfigurable: false, status: 'unavailable' },
  { key: 'biometrics', name: 'Biometric Device Sync', category: 'Hardware & Integration', description: 'Fingerprint and facial device synchronization.', isCore: false, isConfigurable: false, status: 'partial' },
  { key: 'branded_sms', name: 'Branded SMS Notifications', category: 'Hardware & Integration', description: 'Appointment, receipt and promotional SMS gateway.', isCore: false, isConfigurable: false, status: 'unavailable' },
] as const;

export const FEATURE_DEPENDENCIES_META: Partial<
  Record<FeatureKey, Array<{ requiredFeature: FeatureKey; reason: string }>>
> = {
  client_khata: [
    {
      requiredFeature: 'clients',
      reason: 'Customer credit khata attaches running ledger balances to client profiles.',
    },
  ],
  appointments: [
    {
      requiredFeature: 'services',
      reason: 'Appointment scheduling selects treatments from the service catalogue.',
    },
  ],
  packages: [
    {
      requiredFeature: 'services',
      reason: 'Bridal & Groom packages bundle standalone treatments from the service catalogue.',
    },
  ],
  commission: [
    {
      requiredFeature: 'pos',
      reason: 'Stylist commissions calculate from billed POS line items.',
    },
  ],
  reports_advanced: [
    {
      requiredFeature: 'reports_basic',
      reason: 'Advanced analytics extends daily sales closing reports.',
    },
  ],
};

export type PlanVersionWithRelations = PlanVersion & {
  entitlements: PlanFeatureEntitlement[];
  quota: PlanUsageQuota | null;
};

export type PlanWithRelations = Plan & {
  currentVersion: PlanVersionWithRelations | null;
  versions: PlanVersionWithRelations[];
  draftVersion: PlanDraftVersion | null;
  publicationLogs?: PlanPublicationLog[];
};

export function serializePlanVersionDto(v: PlanVersionWithRelations) {
  const allowedModules = v.entitlements
    .filter((e) => e.isEnabled)
    .map((e) => e.featureKey)
    .sort(
      (a, b) =>
        CANONICAL_FEATURE_ORDER.indexOf(a) - CANONICAL_FEATURE_ORDER.indexOf(b)
    );

  return {
    id: v.id,
    publicId: v.publicId,
    planId: v.planId,
    planCode: v.planCode,
    versionNumber: v.versionNumber,
    name: v.name,
    description: v.description,
    monthlyPricePaisa: serializePaisaDTO(v.monthlyPricePaisa, 'monthlyPricePaisa'),
    annualPricePaisa: serializePaisaDTO(v.annualPricePaisa, 'annualPricePaisa'),
    setupFeePaisa: serializePaisaDTO(v.setupFeePaisa, 'setupFeePaisa'),
    includedBranches: v.includedBranches,
    extraBranchMonthlyPricePaisa: serializePaisaDTO(
      v.extraBranchMonthlyPricePaisa,
      'extraBranchMonthlyPricePaisa'
    ),
    isPublished: v.isPublished,
    isActive: v.isActive,
    effectiveFrom: utcDateToIsoDate(v.effectiveFrom),
    changeReason: v.changeReason,
    publishedById: v.publishedById,
    publishedAt: v.publishedAt?.toISOString() ?? null,
    registryVersion: v.registryVersion,
    entitlementMode: v.entitlementMode,
    pageEntitlementKeys: Array.isArray(v.pageEntitlementKeys) ? v.pageEntitlementKeys : [],
    createdAt: v.createdAt.toISOString(),
    allowedModules,
    quotas: v.quota
      ? {
          maxBranches: v.quota.maxBranches,
          maxStaff: v.quota.maxStaff,
          maxDevices: v.quota.maxDevices,
          isProvisional: v.quota.isProvisional,
        }
      : null,
  };
}

export function serializePlanDraftDto(d: PlanDraftVersion, planCode: PlanCode) {
  return {
    id: d.id,
    planId: d.planId,
    planCode,
    baseVersionId: d.baseVersionId,
    targetVersionNumber: d.targetVersionNumber,
    name: d.name,
    description: d.description,
    monthlyPricePaisa: serializePaisaDTO(d.monthlyPricePaisa, 'monthlyPricePaisa'),
    annualPricePaisa: serializePaisaDTO(d.annualPricePaisa, 'annualPricePaisa'),
    setupFeePaisa: serializePaisaDTO(d.setupFeePaisa, 'setupFeePaisa'),
    includedBranches: d.includedBranches,
    extraBranchMonthlyPricePaisa: serializePaisaDTO(
      d.extraBranchMonthlyPricePaisa,
      'extraBranchMonthlyPricePaisa'
    ),
    maxBranches: d.maxBranches,
    maxStaff: d.maxStaff,
    maxDevices: d.maxDevices,
    allowedModules: [...d.allowedModules],
    registryVersion: d.registryVersion,
    entitlementMode: d.entitlementMode,
    pageEntitlementKeys: Array.isArray(d.pageEntitlementKeys) ? d.pageEntitlementKeys : [],
    effectiveFrom: utcDateToIsoDate(d.effectiveFrom),
    changeReason: d.changeReason,
    version: d.version,
    updatedById: d.updatedById,
    createdAt: d.createdAt.toISOString(),
    updatedAt: d.updatedAt.toISOString(),
  };
}

/**
 * Resolves effective published plan version on a target ISO calendar date (`effectiveFrom <= asOfDate`).
 */
export function resolveEffectivePlanVersion(
  versions: PlanVersionWithRelations[],
  asOfDate: string
): PlanVersionWithRelations | null {
  const published = versions
    .filter((v) => v.isPublished && v.isActive)
    .sort((a, b) => {
      const dateCmp = utcDateToIsoDate(b.effectiveFrom).localeCompare(
        utcDateToIsoDate(a.effectiveFrom)
      );
      return dateCmp !== 0 ? dateCmp : b.versionNumber - a.versionNumber;
    });

  const effective = published.find((v) => utcDateToIsoDate(v.effectiveFrom) <= asOfDate);
  if (effective) return effective;
  return published.length > 0 ? published[published.length - 1]! : null;
}

function validateAndNormalizeFeatureList(features: FeatureKey[]): FeatureKey[] {
  const seen = new Set<FeatureKey>();
  for (const f of features) {
    if (seen.has(f)) {
      throw new ValidationError(
        `Duplicate feature key '${f}' in entitlements list.`,
        undefined,
        'DUPLICATE_FEATURE_KEY'
      );
    }
    seen.add(f);
  }
  return CANONICAL_FEATURE_ORDER.filter((f) => seen.has(f));
}

function validateSelectableFeatureList(features: FeatureKey[]): FeatureKey[] {
  const unsupported = features.filter((key) => {
    const meta = FEATURE_CATALOG_META.find((item) => item.key === key);
    return !meta || meta.isConfigurable === false || meta.status === 'unavailable' || meta.status === 'partial';
  });
  if (unsupported.length) {
    throw new ValidationError(
      `Unsupported modules cannot be enabled: ${unsupported.join(', ')}`,
      undefined,
      'UNSUPPORTED_PLAN_FEATURE'
    );
  }
  const selected = new Set(features);
  for (const feature of features) {
    for (const dependency of FEATURE_DEPENDENCIES_META[feature] ?? []) {
      if (!selected.has(dependency.requiredFeature)) {
        throw new ValidationError(
          `${feature} requires ${dependency.requiredFeature}. ${dependency.reason}`,
          undefined,
          'PLAN_FEATURE_DEPENDENCY'
        );
      }
    }
  }
  return validateAndNormalizeFeatureList(features);
}

type PageRegistryEntry = { key: string; selectable?: boolean; universal?: boolean; implemented?: boolean; dependencies?: string[] };
let pageRegistryCache: { version: number; entries: PageRegistryEntry[] } | null = null;
async function validatePageEntitlementKeys(registryVersion: number | undefined, keys: string[] | undefined) {
  if (registryVersion === undefined && keys === undefined) return;
  if (registryVersion !== 1) throw new ConflictError('Unsupported page entitlement registry version.', { registryVersion }, 'PLAN_REGISTRY_VERSION_UNSUPPORTED');
  const selected = keys ?? [];
  if (new Set(selected).size !== selected.length) throw new ValidationError('Duplicate page entitlement keys are not allowed.', undefined, 'DUPLICATE_PAGE_ENTITLEMENT_KEY');
  if (!pageRegistryCache) {
    const registryPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../page-entitlement-registry.json');
    pageRegistryCache = JSON.parse(await readFile(registryPath, 'utf8')) as { version: number; entries: PageRegistryEntry[] };
  }
  const byKey = new Map(pageRegistryCache.entries.map((entry) => [entry.key, entry]));
  for (const key of selected) {
    const entry = byKey.get(key);
    if (!entry) throw new ValidationError(`Unknown page entitlement key '${key}'.`, undefined, 'UNKNOWN_PAGE_ENTITLEMENT_KEY');
    if (entry.selectable === false || entry.universal === true || entry.implemented === false) throw new ValidationError(`Page entitlement '${key}' is not selectable.`, undefined, 'UNSELECTABLE_PAGE_ENTITLEMENT');
    for (const dependency of entry.dependencies ?? []) if (!selected.includes(dependency)) throw new ValidationError(`${key} requires ${dependency}.`, undefined, 'PAGE_ENTITLEMENT_DEPENDENCY');
  }
}

function validateEntitlementContract(mode: 'LEGACY_MODULES' | 'PAGE_LEVEL' | undefined, registryVersion: number | undefined, keys: string[] | undefined) {
  const selected = keys ?? [];
  if (selected.length > 0 && !mode) throw new ValidationError('entitlementMode is required when page entitlement keys are supplied.', undefined, 'ENTITLEMENT_MODE_REQUIRED');
  if (mode === 'PAGE_LEVEL' && !Array.isArray(keys)) throw new ValidationError('PAGE_LEVEL plans require an explicit pageEntitlementKeys array.', undefined, 'PAGE_ENTITLEMENT_KEYS_REQUIRED');
  if (mode === 'LEGACY_MODULES' && selected.length > 0) throw new ValidationError('LEGACY_MODULES plans cannot contain page entitlement keys.', undefined, 'LEGACY_PAGE_KEYS_CONTRADICTION');
  if (mode === 'PAGE_LEVEL' && (!registryVersion || registryVersion !== 1)) throw new ConflictError('PAGE_LEVEL plans require a supported registry version.', { registryVersion }, 'PLAN_REGISTRY_VERSION_REQUIRED');
}

function validatePlanDraftRules(params: {
  planCode: PlanCode;
  monthlyPricePaisa: bigint;
  annualPricePaisa: bigint;
  setupFeePaisa: bigint;
  includedBranches: number;
  extraBranchMonthlyPricePaisa: bigint;
  maxBranches: number;
  maxStaff: number;
  maxDevices: number;
}) {
  if (
    params.monthlyPricePaisa < 0n ||
    params.annualPricePaisa < 0n ||
    params.setupFeePaisa < 0n ||
    params.extraBranchMonthlyPricePaisa < 0n
  ) {
    throw new ValidationError(
      'Plan pricing and setup fees must be non-negative integer paisa values.',
      undefined,
      'NEGATIVE_PLAN_PRICE'
    );
  }
  if (params.includedBranches < 1 || params.maxBranches < 1 || params.maxStaff < 1 || params.maxDevices < 1) {
    throw new ValidationError(
      'Branch, staff, and device quotas must be positive integers (>= 1).',
      undefined,
      'INVALID_QUOTA'
    );
  }
  if (params.includedBranches > params.maxBranches) {
    throw new ValidationError(
      'Included branches cannot exceed maximum branch quota.',
      undefined,
      'QUOTA_MISMATCH'
    );
  }
  if (params.planCode === 'BASIC') {
    if (params.includedBranches !== 1 || params.maxBranches !== 1) {
      throw new ValidationError(
        'Basic plan strictly permits a maximum of 1 branch.',
        undefined,
        'BASIC_BRANCH_LIMIT'
      );
    }
    if (params.extraBranchMonthlyPricePaisa !== 0n) {
      throw new ValidationError(
        'Extra branches are strictly disallowed on the Basic plan (extraBranchMonthlyPricePaisa must be 0).',
        undefined,
        'BASIC_EXTRA_BRANCH_DISALLOWED'
      );
    }
  }
}

export async function listPlans(
  prisma: PrismaClient,
  query: { search?: string; isArchived?: boolean; code?: PlanCode; asOfDate?: string }
) {
  const asOfDate = query.asOfDate || todayIsoKarachi();
  parseISODate(asOfDate);

  const where: Prisma.PlanWhereInput = {};
  if (query.isArchived !== undefined) where.isArchived = query.isArchived;
  if (query.code) where.code = query.code;
  if (query.search?.trim()) {
    const q = query.search.trim();
    where.OR = [
      { name: { contains: q, mode: 'insensitive' } },
      { description: { contains: q, mode: 'insensitive' } },
    ];
  }

  const plans = await prisma.plan.findMany({
    where,
    include: {
      currentVersion: { include: { entitlements: true, quota: true } },
      versions: {
        include: { entitlements: true, quota: true },
        orderBy: { versionNumber: 'desc' },
      },
      draftVersion: true,
    },
    orderBy: { code: 'asc' },
  });

  const activeSubCounts = await prisma.subscription.groupBy({
    by: ['planCode'],
    where: { status: { in: ['ACTIVE', 'TRIALING', 'GRACE', 'PAST_DUE', 'PENDING'] } },
    _count: { id: true },
  });
  const countMap = new Map(activeSubCounts.map((c) => [c.planCode, c._count.id]));

  return plans.map((plan) => {
    const effective = resolveEffectivePlanVersion(plan.versions, asOfDate) || plan.currentVersion;
    return {
      id: plan.id,
      publicId: plan.publicId,
      code: plan.code,
      name: plan.name,
      description: plan.description,
      isArchived: plan.isArchived,
      version: plan.version,
      activeSubscriptionsCount: countMap.get(plan.code) ?? 0,
      hasDraft: Boolean(plan.draftVersion),
      versionsCount: plan.versions.length,
      currentVersion: plan.currentVersion ? serializePlanVersionDto(plan.currentVersion) : null,
      effectiveVersion: effective ? serializePlanVersionDto(effective) : null,
      draftVersion: plan.draftVersion ? serializePlanDraftDto(plan.draftVersion, plan.code) : null,
      createdAt: plan.createdAt.toISOString(),
      updatedAt: plan.updatedAt.toISOString(),
    };
  });
}

export async function getPlanByCode(prisma: PrismaClient, planCode: PlanCode, asOfDate?: string) {
  const effectiveDate = asOfDate || todayIsoKarachi();
  parseISODate(effectiveDate);

  const plan = await prisma.plan.findUnique({
    where: { code: planCode },
    include: {
      currentVersion: { include: { entitlements: true, quota: true } },
      versions: {
        include: { entitlements: true, quota: true },
        orderBy: { versionNumber: 'desc' },
      },
      draftVersion: true,
      publicationLogs: {
        orderBy: { publishedAt: 'desc' },
        take: 25,
      },
    },
  });

  if (!plan) {
    throw new NotFoundError(`Plan '${planCode}' was not found.`, 'PLAN_NOT_FOUND');
  }

  const effective = resolveEffectivePlanVersion(plan.versions, effectiveDate) || plan.currentVersion;

  return {
    id: plan.id,
    publicId: plan.publicId,
    code: plan.code,
    name: plan.name,
    description: plan.description,
    isArchived: plan.isArchived,
    version: plan.version,
    currentVersion: plan.currentVersion ? serializePlanVersionDto(plan.currentVersion) : null,
    effectiveVersion: effective ? serializePlanVersionDto(effective) : null,
    versions: plan.versions.map(serializePlanVersionDto),
    draftVersion: plan.draftVersion ? serializePlanDraftDto(plan.draftVersion, plan.code) : null,
    publicationLogs: plan.publicationLogs.map((l) => ({
      ...l,
      effectiveFrom: utcDateToIsoDate(l.effectiveFrom),
      publishedAt: l.publishedAt.toISOString(),
    })),
    createdAt: plan.createdAt.toISOString(),
    updatedAt: plan.updatedAt.toISOString(),
  };
}

export async function getPlanDraftComparison(prisma: PrismaClient, planCode: PlanCode) {
  const plan = await prisma.plan.findUnique({
    where: { code: planCode },
    include: {
      currentVersion: { include: { entitlements: true, quota: true } },
      versions: {
        include: { entitlements: true, quota: true },
        orderBy: { versionNumber: 'desc' },
      },
      draftVersion: true,
    },
  });
  if (!plan) {
    throw new NotFoundError(`Plan '${planCode}' was not found.`, 'PLAN_NOT_FOUND');
  }
  if (!plan.draftVersion) {
    throw new NotFoundError(`No active draft exists for plan '${planCode}'.`, 'PLAN_DRAFT_NOT_FOUND');
  }

  const baseVersion =
    (plan.draftVersion.baseVersionId
      ? plan.versions.find((v) => v.id === plan.draftVersion!.baseVersionId)
      : null) ||
    plan.currentVersion ||
    plan.versions[0];

  if (!baseVersion) {
    throw new NotFoundError(`No base published version found for plan '${planCode}'.`);
  }

  const baseDto = serializePlanVersionDto(baseVersion);
  const draftDto = serializePlanDraftDto(plan.draftVersion, plan.code);
  const baseFeatures = new Set(baseDto.allowedModules);
  const draftFeatures = new Set(draftDto.allowedModules);

  return {
    planCode: plan.code,
    baseVersion: baseDto,
    draftVersion: draftDto,
    diff: {
      monthlyPriceDeltaPaisa: draftDto.monthlyPricePaisa - baseDto.monthlyPricePaisa,
      annualPriceDeltaPaisa: draftDto.annualPricePaisa - baseDto.annualPricePaisa,
      setupFeeDeltaPaisa: draftDto.setupFeePaisa - baseDto.setupFeePaisa,
      extraBranchMonthlyDeltaPaisa:
        draftDto.extraBranchMonthlyPricePaisa - baseDto.extraBranchMonthlyPricePaisa,
      addedFeatures: draftDto.allowedModules.filter((f) => !baseFeatures.has(f)),
      removedFeatures: baseDto.allowedModules.filter((f) => !draftFeatures.has(f)),
      quotasChanged: {
        maxBranches: {
          before: baseDto.quotas?.maxBranches ?? null,
          after: draftDto.maxBranches,
        },
        maxStaff: {
          before: baseDto.quotas?.maxStaff ?? null,
          after: draftDto.maxStaff,
        },
        maxDevices: {
          before: baseDto.quotas?.maxDevices ?? null,
          after: draftDto.maxDevices,
        },
      },
    },
  };
}

export async function createPlanDraft(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  planCode: PlanCode
) {
  const plan = await prisma.plan.findUnique({
    where: { code: planCode },
    include: {
      currentVersion: { include: { entitlements: true, quota: true } },
      versions: {
        include: { entitlements: true, quota: true },
        orderBy: { versionNumber: 'desc' },
      },
      draftVersion: true,
    },
  });

  if (!plan) {
    throw new NotFoundError(`Plan '${planCode}' was not found.`, 'PLAN_NOT_FOUND');
  }
  if (plan.draftVersion) {
    throw new ConflictError(
      `An unpublished draft already exists for plan '${planCode}'.`,
      undefined,
      'PLAN_DRAFT_EXISTS'
    );
  }

  const baseVersion = plan.versions[0] || plan.currentVersion;
  if (!baseVersion) {
    throw new NotFoundError(`Plan '${planCode}' has no published baseline version.`);
  }

  const maxVersionNumber = plan.versions.reduce(
    (max, v) => Math.max(max, v.versionNumber),
    0
  );
  const allowedModules = baseVersion.entitlements
    .filter((e) => e.isEnabled)
    .map((e) => e.featureKey);

  const createdDraft = await prisma.$transaction(async (tx) => {
    const draft = await tx.planDraftVersion.create({
      data: {
        planId: plan.id,
        baseVersionId: baseVersion.id,
        targetVersionNumber: maxVersionNumber + 1,
        name: `${plan.name} v${maxVersionNumber + 1}.0`,
        description: baseVersion.description,
        monthlyPricePaisa: baseVersion.monthlyPricePaisa,
        annualPricePaisa: baseVersion.annualPricePaisa,
        setupFeePaisa: baseVersion.setupFeePaisa,
        includedBranches: baseVersion.includedBranches,
        extraBranchMonthlyPricePaisa: baseVersion.extraBranchMonthlyPricePaisa,
        maxBranches: baseVersion.quota?.maxBranches ?? baseVersion.includedBranches,
        maxStaff: baseVersion.quota?.maxStaff ?? 10,
        maxDevices: baseVersion.quota?.maxDevices ?? 1,
        allowedModules: validateAndNormalizeFeatureList(allowedModules),
        registryVersion: 1,
        // Legacy 20-feature drafts remain publish-compatible. Page-level keys are
        // only persisted when explicitly supplied through the new builder API.
        pageEntitlementKeys: [],
        effectiveFrom: isoDateToUtcDate(todayIsoKarachi()),
        changeReason: '',
        updatedById: actor.userId,
      },
    });

    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: 'PLAN_DRAFT_CREATED',
      entity: 'PlanDraftVersion',
      entityId: draft.id,
      eventType: 'plan',
      details: {
        planCode: plan.code,
        baseVersionId: baseVersion.id,
        targetVersionNumber: draft.targetVersionNumber,
      },
      ipAddress: actor.ipAddress,
      correlationId: actor.correlationId,
    });

    return draft;
  });

  return serializePlanDraftDto(createdDraft, plan.code);
}

export interface CreatePlanInput {
  name: string;
  description: string;
  monthlyPricePaisa: number;
  annualPricePaisa: number;
  setupFeePaisa: number;
  includedBranches: number;
  extraBranchMonthlyPricePaisa: number;
  maxBranches: number;
  maxStaff: number;
  maxDevices: number;
  allowedModules: FeatureKey[];
  entitlementMode?: 'LEGACY_MODULES' | 'PAGE_LEVEL';
  registryVersion?: number;
  pageEntitlementKeys?: string[];
  effectiveFrom?: string;
}

export async function createPlan(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  input: CreatePlanInput
) {
  validateEntitlementContract(input.entitlementMode, input.registryVersion, input.pageEntitlementKeys);
  await validatePageEntitlementKeys(input.registryVersion, input.pageEntitlementKeys);
  const baseCode = derivePlanCode(input.name);
  const effectiveFrom = input.effectiveFrom ?? todayIsoKarachi();
  parseISODate(effectiveFrom);
  const monthly = toPaisaBigInt(input.monthlyPricePaisa, 'monthlyPricePaisa');
  const annual = toPaisaBigInt(input.annualPricePaisa, 'annualPricePaisa');
  const setup = toPaisaBigInt(input.setupFeePaisa, 'setupFeePaisa');
  const extra = toPaisaBigInt(input.extraBranchMonthlyPricePaisa, 'extraBranchMonthlyPricePaisa');
  validatePlanDraftRules({ planCode: baseCode, monthlyPricePaisa: monthly, annualPricePaisa: annual, setupFeePaisa: setup, includedBranches: input.includedBranches, extraBranchMonthlyPricePaisa: extra, maxBranches: input.maxBranches, maxStaff: input.maxStaff, maxDevices: input.maxDevices });
  const normalizedModules = validateSelectableFeatureList(input.allowedModules);
  if (input.registryVersion !== undefined && input.registryVersion !== 1) throw new ConflictError('Unsupported page entitlement registry version.', { registryVersion: input.registryVersion }, 'PLAN_REGISTRY_VERSION_UNSUPPORTED');
  let createdCode = baseCode;
  await prisma.$transaction(async (tx) => {
    // Serialize generated-code allocation across concurrent plan creations.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('salonsys:plan-code-generation'))`;
    let code = baseCode;
    for (let suffix = 2; suffix < 10000; suffix += 1) {
      const taken = await tx.plan.findUnique({ where: { code }, select: { id: true } });
      if (!taken) break;
      const suffixText = `_${suffix}`;
      code = `${baseCode.slice(0, 40 - suffixText.length)}${suffixText}`;
    }
    createdCode = code;
    const plan = await tx.plan.create({ data: { code, name: input.name.trim(), description: input.description.trim() } });
    const draft = await tx.planDraftVersion.create({ data: {
      planId: plan.id, targetVersionNumber: 1, name: input.name.trim(), description: input.description.trim(),
      monthlyPricePaisa: monthly, annualPricePaisa: annual, setupFeePaisa: setup, includedBranches: input.includedBranches,
      extraBranchMonthlyPricePaisa: extra, maxBranches: input.maxBranches, maxStaff: input.maxStaff, maxDevices: input.maxDevices,
      allowedModules: normalizedModules, entitlementMode: input.entitlementMode ?? 'LEGACY_MODULES', registryVersion: input.registryVersion ?? 1, pageEntitlementKeys: input.pageEntitlementKeys ?? [], effectiveFrom: isoDateToUtcDate(effectiveFrom), changeReason: 'Initial draft', updatedById: actor.userId,
    } });
    await recordAuditEvent(tx, { actorId: actor.userId, actorName: actor.name, actorRole: actor.roleCode, action: 'PLAN_DRAFT_CREATED', entity: 'Plan', entityId: plan.id, eventType: 'plan', details: { planCode: code, initialDraft: true, draftId: draft.id }, ipAddress: actor.ipAddress, correlationId: actor.correlationId });
  });
  const created = await prisma.plan.findUniqueOrThrow({ where: { code: createdCode }, include: { currentVersion: { include: { entitlements: true, quota: true } }, versions: { include: { entitlements: true, quota: true }, orderBy: { versionNumber: 'desc' } }, draftVersion: true } });
  return { code: created.code, name: created.name, description: created.description, isArchived: created.isArchived, currentVersion: null, effectiveVersion: null, versions: [], draftVersion: created.draftVersion ? serializePlanDraftDto(created.draftVersion, created.code) : null };
}

/** Creates the initial draft and publishes it through the guarded lifecycle.
 * The idempotency wrapper makes retries safe at the API boundary. */
export async function createAndPublishPlan(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  input: CreatePlanInput & { changeReason?: string },
  idempotencyKey?: string,
) {
  const { runWithIdempotency } = await import('../integration/outbox.service.js');
  return runWithIdempotency({
    prisma,
    idempotencyKey,
    scope: 'plans:create-and-publish',
    actorId: actor.userId,
    requestPayload: input,
    execute: async () => {
      const created = await createPlan(prisma, actor, input);
      const version = await publishPlanDraft(prisma, actor, created.code, {
        effectiveFrom: input.effectiveFrom,
        changeReason: input.changeReason ?? 'Initial plan publication',
      });
      const plan = await getPlanByCode(prisma, created.code);
      return { statusCode: 201, body: { plan, version } };
    },
  });
}

export interface UpdatePlanDraftInput {
  entitlementMode?: 'LEGACY_MODULES' | 'PAGE_LEVEL';
  name?: string;
  description?: string;
  monthlyPricePaisa?: number;
  annualPricePaisa?: number;
  setupFeePaisa?: number;
  includedBranches?: number;
  extraBranchMonthlyPricePaisa?: number;
  maxBranches?: number;
  maxStaff?: number;
  maxDevices?: number;
  allowedModules?: FeatureKey[];
  effectiveFrom?: string;
  changeReason?: string;
  expectedVersion?: number;
  registryVersion?: number;
  pageEntitlementKeys?: string[];
}

export async function updatePlanDraft(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  planCode: PlanCode,
  input: UpdatePlanDraftInput
) {
  validateEntitlementContract(input.entitlementMode ?? undefined, input.registryVersion, input.pageEntitlementKeys);
  await validatePageEntitlementKeys(input.registryVersion, input.pageEntitlementKeys);
  const plan = await prisma.plan.findUnique({
    where: { code: planCode },
    include: { draftVersion: true },
  });
  if (!plan) {
    throw new NotFoundError(`Plan '${planCode}' was not found.`, 'PLAN_NOT_FOUND');
  }
  if (!plan.draftVersion) {
    throw new NotFoundError(`No active draft exists for plan '${planCode}'.`, 'PLAN_DRAFT_NOT_FOUND');
  }

  const existing = plan.draftVersion;
  const nextMode = input.entitlementMode ?? existing.entitlementMode;
  if (input.expectedVersion !== undefined && existing.version !== input.expectedVersion) {
    throw new ConflictError(
      'Plan draft was modified concurrently.',
      { expectedVersion: input.expectedVersion, currentVersion: existing.version },
      'PLAN_DRAFT_CONFLICT'
    );
  }

  const nextMonthly =
    input.monthlyPricePaisa !== undefined
      ? toPaisaBigInt(input.monthlyPricePaisa, 'monthlyPricePaisa')
      : existing.monthlyPricePaisa;
  const nextAnnual =
    input.annualPricePaisa !== undefined
      ? toPaisaBigInt(input.annualPricePaisa, 'annualPricePaisa')
      : existing.annualPricePaisa;
  const nextSetup =
    input.setupFeePaisa !== undefined
      ? toPaisaBigInt(input.setupFeePaisa, 'setupFeePaisa')
      : existing.setupFeePaisa;
  const nextExtraBranch =
    input.extraBranchMonthlyPricePaisa !== undefined
      ? toPaisaBigInt(input.extraBranchMonthlyPricePaisa, 'extraBranchMonthlyPricePaisa')
      : existing.extraBranchMonthlyPricePaisa;
  const nextIncludedBranches = input.includedBranches ?? existing.includedBranches;
  const nextMaxBranches = input.maxBranches ?? existing.maxBranches;
  const nextMaxStaff = input.maxStaff ?? existing.maxStaff;
  const nextMaxDevices = input.maxDevices ?? existing.maxDevices;

  validatePlanDraftRules({
    planCode: plan.code,
    monthlyPricePaisa: nextMonthly,
    annualPricePaisa: nextAnnual,
    setupFeePaisa: nextSetup,
    includedBranches: nextIncludedBranches,
    extraBranchMonthlyPricePaisa: nextExtraBranch,
    maxBranches: nextMaxBranches,
    maxStaff: nextMaxStaff,
    maxDevices: nextMaxDevices,
  });

  const nextFeatures =
    input.allowedModules !== undefined
      ? validateSelectableFeatureList(input.allowedModules)
      : existing.allowedModules;
  const nextPageEntitlementKeys = input.pageEntitlementKeys !== undefined
    ? [...new Set(input.pageEntitlementKeys.filter((key) => typeof key === 'string' && key.trim()).map((key) => key.trim()))]
    : (Array.isArray(existing.pageEntitlementKeys) ? existing.pageEntitlementKeys.filter((key): key is string => typeof key === 'string') : []);
  validateEntitlementContract(nextMode, input.registryVersion ?? existing.registryVersion, nextPageEntitlementKeys);
  if (input.registryVersion !== undefined && input.registryVersion !== 1) {
    throw new ConflictError('Unsupported page entitlement registry version.', { registryVersion: input.registryVersion }, 'PLAN_REGISTRY_VERSION_UNSUPPORTED');
  }

  const nextEffectiveFrom =
    input.effectiveFrom !== undefined
      ? isoDateToUtcDate(input.effectiveFrom)
      : existing.effectiveFrom;

  const updated = await prisma.$transaction(async (tx) => {
    const saved = await tx.planDraftVersion.update({
      where: { id: existing.id },
      data: {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.description !== undefined ? { description: input.description.trim() } : {}),
        monthlyPricePaisa: nextMonthly,
        annualPricePaisa: nextAnnual,
        setupFeePaisa: nextSetup,
        includedBranches: nextIncludedBranches,
        extraBranchMonthlyPricePaisa: nextExtraBranch,
        maxBranches: nextMaxBranches,
        maxStaff: nextMaxStaff,
        maxDevices: nextMaxDevices,
        allowedModules: nextFeatures,
        entitlementMode: nextMode,
        ...(input.registryVersion !== undefined ? { registryVersion: input.registryVersion } : {}),
        pageEntitlementKeys: nextPageEntitlementKeys,
        effectiveFrom: nextEffectiveFrom,
        ...(input.changeReason !== undefined ? { changeReason: input.changeReason.trim() } : {}),
        version: { increment: 1 },
        updatedById: actor.userId,
      },
    });

    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: 'PLAN_DRAFT_UPDATED',
      entity: 'PlanDraftVersion',
      entityId: saved.id,
      eventType: 'plan',
      details: {
        planCode: plan.code,
        before: {
          monthlyPricePaisa: serializePaisaDTO(existing.monthlyPricePaisa),
          annualPricePaisa: serializePaisaDTO(existing.annualPricePaisa),
          setupFeePaisa: serializePaisaDTO(existing.setupFeePaisa),
          maxBranches: existing.maxBranches,
          allowedModulesCount: existing.allowedModules.length,
        },
        after: {
          monthlyPricePaisa: serializePaisaDTO(saved.monthlyPricePaisa),
          annualPricePaisa: serializePaisaDTO(saved.annualPricePaisa),
          setupFeePaisa: serializePaisaDTO(saved.setupFeePaisa),
          maxBranches: saved.maxBranches,
          allowedModulesCount: saved.allowedModules.length,
        },
      },
      ipAddress: actor.ipAddress,
      correlationId: actor.correlationId,
    });

    return saved;
  });

  return serializePlanDraftDto(updated, plan.code);
}

export async function discardPlanDraft(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  planCode: PlanCode
) {
  const plan = await prisma.plan.findUnique({
    where: { code: planCode },
    include: { draftVersion: true },
  });
  if (!plan) {
    throw new NotFoundError(`Plan '${planCode}' was not found.`, 'PLAN_NOT_FOUND');
  }
  if (!plan.draftVersion) {
    throw new NotFoundError(`No active draft exists for plan '${planCode}'.`, 'PLAN_DRAFT_NOT_FOUND');
  }

  const draftId = plan.draftVersion.id;
  await prisma.$transaction(async (tx) => {
    await tx.planDraftVersion.delete({ where: { id: draftId } });
    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: 'PLAN_DRAFT_DISCARDED',
      entity: 'PlanDraftVersion',
      entityId: draftId,
      eventType: 'plan',
      details: { planCode: plan.code, targetVersionNumber: plan.draftVersion!.targetVersionNumber },
      ipAddress: actor.ipAddress,
      correlationId: actor.correlationId,
    });
  });
}

export async function publishPlanDraft(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  planCode: PlanCode,
  input: {
    effectiveFrom?: string;
    changeReason?: string;
    isProvisionalQuotas?: boolean;
  }
) {
  const todayIso = todayIsoKarachi();

  const publishedVersion = await prisma.$transaction(async (tx) => {
    // Row lock on Plan prevents concurrent dual-publication race
    await tx.$queryRaw`SELECT id FROM "plans" WHERE code = ${planCode} FOR UPDATE`;

    const plan = await tx.plan.findUnique({
      where: { code: planCode },
      include: {
        draftVersion: true,
        versions: { orderBy: { versionNumber: 'desc' } },
      },
    });
    if (!plan) {
      throw new NotFoundError(`Plan '${planCode}' was not found.`, 'PLAN_NOT_FOUND');
    }
    if (!plan.draftVersion) {
      throw new ConflictError(
        `Cannot publish version for '${planCode}': no active draft exists.`,
        undefined,
        'PLAN_DRAFT_NOT_FOUND'
      );
    }

    const draft = plan.draftVersion;
    const draftPageKeys = Array.isArray(draft.pageEntitlementKeys) ? draft.pageEntitlementKeys as string[] : [];
    validateEntitlementContract(draft.entitlementMode, draft.registryVersion, draftPageKeys);
    await validatePageEntitlementKeys(draft.registryVersion, draftPageKeys);
    const effectiveFromIso = input.effectiveFrom ?? utcDateToIsoDate(draft.effectiveFrom);
    parseISODate(effectiveFromIso);
    const changeReason = (input.changeReason ?? draft.changeReason).trim();
    if (!changeReason) {
      throw new ValidationError(
        'A mandatory non-empty changeReason is required to publish a plan version.',
        undefined,
        'MISSING_CHANGE_REASON'
      );
    }

    validatePlanDraftRules({
      planCode: plan.code,
      monthlyPricePaisa: draft.monthlyPricePaisa,
      annualPricePaisa: draft.annualPricePaisa,
      setupFeePaisa: draft.setupFeePaisa,
      includedBranches: draft.includedBranches,
      extraBranchMonthlyPricePaisa: draft.extraBranchMonthlyPricePaisa,
      maxBranches: draft.maxBranches,
      maxStaff: draft.maxStaff,
      maxDevices: draft.maxDevices,
    });

    const duplicateDate = plan.versions.find(
      (v) => utcDateToIsoDate(v.effectiveFrom) === effectiveFromIso
    );
    if (duplicateDate) {
      throw new ConflictError(
        `A published plan version for '${plan.code}' already exists with effective date '${effectiveFromIso}' (v${duplicateDate.versionNumber}).`,
        undefined,
        'DUPLICATE_EFFECTIVE_DATE'
      );
    }

    const nextVersionNumber =
      plan.versions.reduce((max, v) => Math.max(max, v.versionNumber), 0) + 1;
    const normalizedFeatures = validateSelectableFeatureList(draft.allowedModules);

    const createdVersion = await tx.planVersion.create({
      data: {
        planId: plan.id,
        planCode: plan.code,
        versionNumber: nextVersionNumber,
        name: draft.name,
        description: draft.description,
        monthlyPricePaisa: draft.monthlyPricePaisa,
        annualPricePaisa: draft.annualPricePaisa,
        setupFeePaisa: draft.setupFeePaisa,
        includedBranches: draft.includedBranches,
        extraBranchMonthlyPricePaisa: draft.extraBranchMonthlyPricePaisa,
        isPublished: true,
        isActive: true,
        effectiveFrom: isoDateToUtcDate(effectiveFromIso),
        changeReason,
        publishedById: actor.userId,
        publishedAt: new Date(),
        registryVersion: draft.registryVersion,
        pageEntitlementKeys: Array.isArray(draft.pageEntitlementKeys) ? draft.pageEntitlementKeys : [],
        entitlementMode: draft.entitlementMode,
      },
    });

    await tx.planFeatureEntitlement.createMany({
      data: normalizedFeatures.map((featureKey) => ({
        planVersionId: createdVersion.id,
        featureKey,
        isEnabled: true,
      })),
    });

    await tx.planUsageQuota.create({
      data: {
        planVersionId: createdVersion.id,
        maxBranches: draft.maxBranches,
        maxStaff: draft.maxStaff,
        maxDevices: draft.maxDevices,
        isProvisional: input.isProvisionalQuotas ?? false,
      },
    });

    await tx.planPublicationLog.create({
      data: {
        planId: plan.id,
        planVersionId: createdVersion.id,
        versionNumber: nextVersionNumber,
        effectiveFrom: isoDateToUtcDate(effectiveFromIso),
        changeReason,
        publishedById: actor.userId,
      },
    });

    await tx.planDraftVersion.delete({ where: { id: draft.id } });

    // Only promote currentVersionId immediately if effectiveFrom <= today;
    // future scheduled versions preserve the active version until their effectiveFrom arrives.
    const shouldPromoteCurrent = effectiveFromIso <= todayIso;
    await tx.plan.update({
      where: { id: plan.id },
      data: {
        ...(shouldPromoteCurrent ? { currentVersionId: createdVersion.id } : {}),
        version: { increment: 1 },
      },
    });

    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: 'PLAN_VERSION_PUBLISHED',
      entity: 'PlanVersion',
      entityId: createdVersion.id,
      eventType: 'plan',
      details: {
        planCode: plan.code,
        versionNumber: nextVersionNumber,
        effectiveFrom: effectiveFromIso,
        changeReason,
        monthlyPricePaisa: serializePaisaDTO(createdVersion.monthlyPricePaisa),
        annualPricePaisa: serializePaisaDTO(createdVersion.annualPricePaisa),
        setupFeePaisa: serializePaisaDTO(createdVersion.setupFeePaisa),
        allowedModules: normalizedFeatures,
        preservesExistingContracts: true,
      },
      ipAddress: actor.ipAddress,
      correlationId: actor.correlationId,
    });

    return tx.planVersion.findUniqueOrThrow({
      where: { id: createdVersion.id },
      include: { entitlements: true, quota: true },
    });
  });

  return serializePlanVersionDto(publishedVersion);
}

export async function setPlanArchiveStatus(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  planCode: PlanCode,
  isArchived: boolean,
  reason?: string
) {
  const existing = await prisma.plan.findUnique({ where: { code: planCode } });
  if (!existing) {
    throw new NotFoundError(`Plan '${planCode}' was not found.`, 'PLAN_NOT_FOUND');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const plan = await tx.plan.update({
      where: { id: existing.id },
      data: { isArchived, version: { increment: 1 } },
    });

    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: isArchived ? 'PLAN_ARCHIVED' : 'PLAN_UNARCHIVED',
      entity: 'Plan',
      entityId: plan.id,
      eventType: 'plan',
      details: {
        planCode: plan.code,
        previousArchived: existing.isArchived,
        isArchived: plan.isArchived,
        reason: reason?.trim() || null,
      },
      ipAddress: actor.ipAddress,
      correlationId: actor.correlationId,
    });

    return plan;
  });

  return {
    id: updated.id,
    code: updated.code,
    name: updated.name,
    isArchived: updated.isArchived,
    version: updated.version,
    updatedAt: updated.updatedAt.toISOString(),
  };
}

export async function deleteDevelopmentPlan(
  prisma: PrismaClient,
  actor: AuthenticatedActorContext,
  planCode: PlanCode,
) {
  if (process.env.NODE_ENV !== 'development' || databaseName(process.env.DATABASE_URL) !== 'salonsys_platform_dev') {
    throw new ConflictError('Plan deletion is available only for the local development database.', undefined, 'DEVELOPMENT_ONLY');
  }
  await assertConnectedDatabase(prisma, 'salonsys_platform_dev');

  const existing = await prisma.plan.findUnique({
    where: { code: planCode },
    include: { versions: { select: { id: true } } },
  });
  if (!existing) throw new NotFoundError(`Plan '${planCode}' was not found.`, 'PLAN_NOT_FOUND');

  const [tenantCount, subscriptionCount] = await Promise.all([
    prisma.tenant.count({ where: { contractPlanCode: planCode } }),
    prisma.subscription.count({ where: { planCode } }),
  ]);
  if (tenantCount || subscriptionCount) {
    throw new ConflictError(
      `Plan '${planCode}' cannot be deleted while ${tenantCount} tenant(s) or ${subscriptionCount} subscription(s) reference it. Archive it or remove the dependent development records first.`,
      { tenantCount, subscriptionCount },
      'PLAN_HAS_DEPENDENCIES',
    );
  }

  return prisma.$transaction(async (tx) => {
    const versionIds = existing.versions.map((version) => version.id);
    await tx.planDraftVersion.deleteMany({ where: { planId: existing.id } });
    await tx.planPublicationLog.deleteMany({ where: { planId: existing.id } });
    if (versionIds.length) {
      await tx.planFeatureEntitlement.deleteMany({ where: { planVersionId: { in: versionIds } } });
      await tx.planUsageQuota.deleteMany({ where: { planVersionId: { in: versionIds } } });
      await tx.planVersion.deleteMany({ where: { id: { in: versionIds } } });
    }
    const removed = await tx.plan.delete({ where: { id: existing.id } });
    await recordAuditEvent(tx, {
      actorId: actor.userId,
      actorName: actor.name,
      actorRole: actor.roleCode,
      action: 'PLAN_DELETED_DEVELOPMENT',
      entity: 'Plan',
      entityId: removed.id,
      eventType: 'plan',
      details: { planCode: removed.code, deletedVersionCount: versionIds.length },
      ipAddress: actor.ipAddress,
      correlationId: actor.correlationId,
    });
    return { code: removed.code, name: removed.name, deletedVersionCount: versionIds.length };
  });
}
